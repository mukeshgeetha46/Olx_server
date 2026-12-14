import { Op, col, fn, where as sqlWhere } from 'sequelize';
import { db } from '../config/database.js';
import { Ad, Report, User } from '../models/index.js';
import { adCardFields, adData, categoryInclude, imageInclude } from '../utils/adData.js';
import { httpError, respond } from '../utils/http.js';
import { deleteAdRecord, discardAdImages } from '../utils/removeAd.js';
import { entityId } from '../validators/ads.js';
import { adStatuses, adminAdsQuery, adminUsersQuery } from '../validators/admin.js';
import { recordNewListing } from './listingNotifications.js';

const newest = [['createdAt', 'DESC'], ['id', 'DESC']];

export async function dashboard(_request, response) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const categoryCount = fn('COUNT', col('Ad.id'));
  const [totalUsers, newUsers, groups, pendingReports, categories] = await Promise.all([
    User.count(),
    User.count({ where: { createdAt: { [Op.gte]: weekAgo } } }),
    Ad.count({ group: ['status'] }),
    Report.count({ where: { status: 'pending' } }),
    Ad.findAll({
      attributes: ['categoryId', [categoryCount, 'count']],
      where: { status: 'active' },
      include: [{ association: 'category', attributes: ['name'], required: true }],
      group: ['Ad.category_id', 'category.id', 'category.name'],
      order: [[categoryCount, 'DESC'], [col('category.name'), 'ASC'], ['categoryId', 'ASC']],
      limit: 5,
      raw: true,
      nest: true,
    }),
  ]);
  const adsByStatus = Object.fromEntries(adStatuses.map((status) => [status, 0]));
  for (const { status, count } of groups) adsByStatus[status] = Number(count);
  const totalAds = Object.values(adsByStatus).reduce((total, count) => total + count, 0);
  const activeAdsByCategory = categories.map(({ categoryId, category, count }) => ({
    id: categoryId, name: category.name, count: Number(count),
  }));
  return respond(response, { totalUsers, newUsers, totalAds, adsByStatus, pendingReports, activeAdsByCategory });
}

export async function listAdminAds(request, response) {
  const { status } = adminAdsQuery.parse(request.query);
  const ads = await Ad.findAll({
    where: status === 'all' ? undefined : { status },
    attributes: [...adCardFields, 'rejectionReason'],
    include: [categoryInclude, imageInclude, { association: 'seller', attributes: ['id', 'name'] }],
    order: newest,
  });
  return respond(response, ads.map((ad) => ({
    ...adData(ad), seller: ad.seller, rejectionReason: ad.rejectionReason,
  })));
}

export async function moderateAd(request, response) {
  const id = entityId.parse(request.params.id);
  const { status, reason } = request.input;
  const recipientIds = await db.transaction(async (transaction) => {
    const ad = await Ad.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!ad) throw httpError(404, 'Ad not found.');
    if (ad.status !== 'pending') throw httpError(409, 'Only pending ads can be moderated.');
    const firstPublication = status === 'active' && !ad.firstPublishedAt;
    await ad.update({
      status, rejectionReason: reason ?? null,
      ...(firstPublication ? { firstPublishedAt: new Date() } : {}),
    }, { transaction });
    return firstPublication ? recordNewListing(ad, transaction) : [];
  });
  request.app.locals.notifyNewListing?.(recipientIds);
  return respond(response, { id, status }, status === 'active' ? 'Ad approved.' : 'Ad rejected.');
}

export async function deleteAdminAd(request, response) {
  const id = entityId.parse(request.params.id);
  const filenames = await db.transaction(async (transaction) => {
    const ad = await Ad.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!ad) throw httpError(404, 'Ad not found.');
    return deleteAdRecord(ad, transaction);
  });
  await discardAdImages(filenames);
  return respond(response, null, 'Ad deleted.');
}

export async function listUsers(request, response) {
  const { q } = adminUsersQuery.parse(request.query);
  const matches = q && ['User.name', 'User.email'].map((field) => sqlWhere(fn('LOCATE', q, col(field)), { [Op.gt]: 0 }));
  const users = await User.findAll({
    where: matches ? { [Op.or]: matches } : undefined,
    attributes: ['id', 'name', 'email', 'role', 'isBlocked', 'avatar'],
    order: newest,
  });
  return respond(response, users.map((user) => {
    const { avatar, ...account } = user.get({ plain: true });
    return { ...account, avatarUrl: avatar ? `/uploads/avatars/${encodeURIComponent(avatar)}` : null };
  }));
}

export async function setUserBlocked(request, response) {
  const id = entityId.parse(request.params.id);
  const { isBlocked } = request.input;
  if (id === request.user.id && isBlocked) throw httpError(403, 'You cannot block your own account.');
  await db.transaction(async (transaction) => {
    const user = await User.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user) throw httpError(404, 'User not found.');
    await user.update({ isBlocked }, { transaction });
  });
  return respond(response, { id, isBlocked }, isBlocked ? 'User blocked.' : 'User unblocked.');
}

export async function listReports(_request, response) {
  const reports = await Report.findAll({
    attributes: ['id', 'adId', 'adTitle', 'reason', 'status', 'createdAt'],
    include: [{ association: 'reporter', attributes: ['id', 'name'] }],
    order: [['status', 'ASC'], ...newest],
  });
  return respond(response, reports);
}

export async function closeReport(request, response) {
  const id = entityId.parse(request.params.id);
  const { status } = request.input;
  await db.transaction(async (transaction) => {
    const report = await Report.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!report) throw httpError(404, 'Report not found.');
    if (report.status === status) return;
    if (report.status !== 'pending') throw httpError(409, 'Only pending reports can change status.');
    await report.update({ status }, { transaction });
  });
  return respond(response, { id, status }, status === 'resolved' ? 'Report resolved.' : 'Report dismissed.');
}

export async function removeReportedAd(request, response) {
  const id = entityId.parse(request.params.id);
  const report = await Report.findByPk(id, { attributes: ['adId'] });
  if (!report) throw httpError(404, 'Report not found.');
  if (!report.adId) throw httpError(404, 'The reported ad has already been removed.');
  const filenames = await db.transaction(async (transaction) => {
    const ad = await Ad.findByPk(report.adId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!ad) throw httpError(404, 'The reported ad has already been removed.');
    return deleteAdRecord(ad, transaction);
  });
  await discardAdImages(filenames);
  return respond(response, null, 'Reported ad removed.');
}
