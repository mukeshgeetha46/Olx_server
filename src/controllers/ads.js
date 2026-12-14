import { Op, col, fn, literal, where as sqlWhere } from 'sequelize';
import { db } from '../config/database.js';
import { Ad, AdImage, AdSale, Category, Conversation, User } from '../models/index.js';
import { adCardFields, adData, categoryInclude, imageInclude } from '../utils/adData.js';
import { httpError, respond } from '../utils/http.js';
import { adImagesDir, discardImage, saveImage } from '../utils/images.js';
import { deleteAdRecord, discardAdImages } from '../utils/removeAd.js';
import { readSession, sessionMatches } from '../utils/session.js';
import { adQuery, entityId } from '../validators/ads.js';
import { locateSavedPlace, verifyLocation } from './locations.js';

const pageSize = 20;
const sorts = {
  newest: [['createdAt', 'DESC'], ['id', 'DESC']],
  'price-asc': [['price', 'ASC'], ['id', 'DESC']],
  'price-desc': [['price', 'DESC'], ['id', 'DESC']],
};
const sellerInclude = { association: 'seller', attributes: ['id', 'name', 'avatar', 'createdAt'] };

export async function listAds(request, response) {
  const { q, categoryId, minPrice, maxPrice, location, sort, page } = adQuery.parse(request.query);
  const filters = { status: 'active' };
  const text = [];
  if (q) {
    text.push({ [Op.or]: [
      sqlWhere(literal('MATCH (`Ad`.`title`, `Ad`.`description`) AGAINST ($keyword IN NATURAL LANGUAGE MODE)'), { [Op.gt]: 0 }),
      sqlWhere(fn('LOCATE', q, col('Ad.title')), { [Op.gt]: 0 }),
      sqlWhere(fn('LOCATE', q, col('Ad.description')), { [Op.gt]: 0 }),
    ] });
  }
  if (location) text.push(sqlWhere(fn('LOCATE', location, col('Ad.location')), { [Op.gt]: 0 }));
  if (text.length) filters[Op.and] = text;

  if (categoryId !== undefined) {
    const matches = await Category.findAll({
      where: { [Op.or]: [{ id: categoryId }, { parentId: categoryId }] }, attributes: ['id'], raw: true,
    });
    filters.categoryId = { [Op.in]: matches.map(({ id }) => id) };
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    filters.price = {};
    if (minPrice !== undefined) filters.price[Op.gte] = minPrice;
    if (maxPrice !== undefined) filters.price[Op.lte] = maxPrice;
  }

  const { count, rows } = await Ad.findAndCountAll({
    where: filters,
    attributes: adCardFields,
    include: [categoryInclude, imageInclude],
    order: sorts[sort],
    limit: pageSize,
    offset: (page - 1) * pageSize,
    ...(q ? { bind: { keyword: q } } : {}),
  });
  return respond(response, { ads: rows.map((ad) => adData(ad)), page, pageSize, total: count, totalPages: Math.ceil(count / pageSize) });
}

export async function listMyAds(request, response) {
  const ads = await Ad.findAll({
    where: { sellerId: request.user.id },
    attributes: [...adCardFields, 'rejectionReason'],
    include: [categoryInclude, imageInclude],
    order: sorts.newest,
  });
  return respond(response.set('Cache-Control', 'private, no-store'), {
    ads: ads.map((ad) => ({ ...adData(ad), rejectionReason: ad.status === 'rejected' ? ad.rejectionReason : null })),
  });
}

async function canView(ad, cookieHeader) {
  if (ad.status === 'active') return true;
  const session = readSession(cookieHeader);
  if (!session) return false;
  const viewer = await User.findByPk(session.id, { attributes: ['id', 'role', 'isBlocked', 'sessionVersion'] });
  if (!sessionMatches(session, viewer) || viewer.isBlocked) return false;
  if (viewer.id === ad.sellerId || viewer.role === 'admin') return true;
  return ad.status === 'sold' && Boolean(await AdSale.findOne({
    where: { adId: ad.id, buyerId: viewer.id }, attributes: ['id'],
  }));
}

export async function getAd(request, response) {
  const ad = await Ad.findByPk(entityId.parse(request.params.id), { include: [categoryInclude, imageInclude, sellerInclude] });
  if (!ad || !(await canView(ad, request.headers.cookie))) throw httpError(404, 'Ad not found.');
  return respond(response.set('Cache-Control', 'private, no-store'), adData(ad, true));
}

export async function getAdMapLocation(request, response) {
  const ad = await Ad.findByPk(entityId.parse(request.params.id), {
    attributes: ['id', 'status', 'sellerId', 'location', 'locationLatitude', 'locationLongitude'],
  });
  if (!ad || !(await canView(ad, request.headers.cookie))) throw httpError(404, 'Ad not found.');
  const point = ad.locationLatitude != null && ad.locationLongitude != null
    ? { latitude: Number(ad.locationLatitude), longitude: Number(ad.locationLongitude) }
    : await locateSavedPlace(ad.location);
  return respond(response.set('Cache-Control', 'private, no-store'), point);
}

export async function getAdImage(request, response, next) {
  const image = await AdImage.findByPk(entityId.parse(request.params.id), {
    include: [{ association: 'ad', attributes: ['id', 'status', 'sellerId'] }],
  });
  if (!image?.ad || !(await canView(image.ad, request.headers.cookie))) throw httpError(404, 'Image not found.');

  response.set({ 'Cache-Control': 'private, no-store', 'Cross-Origin-Resource-Policy': 'same-site' });
  response.sendFile(image.filename, { root: adImagesDir, cacheControl: false }, (error) => {
    if (error) next(error.status === 404 ? httpError(404, 'Image not found.') : error);
  });
}

async function requireCategory(id, transaction) {
  const category = await Category.findByPk(id, { transaction, lock: transaction.LOCK.SHARE });
  if (!category) throw httpError(400, 'Choose an existing category.');
}

async function ownedAd(id, userId, transaction) {
  const ad = await Ad.findByPk(id, transaction ? { transaction, lock: transaction.LOCK.UPDATE } : undefined);
  if (!ad) throw httpError(404, 'Ad not found.');
  if (ad.sellerId !== userId) throw httpError(403, 'You can only change your own ads.');
  return ad;
}

async function appendImages(adId, files, start, saved, transaction) {
  for (const [index, file] of files.entries()) {
    const filename = await saveImage(adImagesDir, file);
    saved.push(filename);
    await AdImage.create({ adId, filename, position: start + index }, { transaction });
  }
}

export async function createAd(request, response) {
  const { locationToken, ...fields } = request.input;
  const point = verifyLocation(fields.location, locationToken, request.user.id);
  const saved = [];
  let ad;
  try {
    ad = await db.transaction(async (transaction) => {
      await requireCategory(fields.categoryId, transaction);
      const created = await Ad.create({ ...fields, ...point, sellerId: request.user.id }, { transaction });
      await appendImages(created.id, request.files ?? [], 0, saved, transaction);
      return created;
    });
  } catch (error) {
    await Promise.all(saved.map((filename) => discardImage(adImagesDir, filename)));
    throw error;
  }
  return respond(response, { id: ad.id, status: ad.status }, 'Ad submitted for review.', 201);
}

export async function updateAd(request, response) {
  const id = entityId.parse(request.params.id);
  const { keepImageIds, locationToken, ...fields } = request.input;
  const files = request.files ?? [];
  if (!Object.keys(fields).length && keepImageIds === undefined && !files.length) throw httpError(400, 'Provide an ad update.');

  const saved = [];
  const removed = [];
  let updated;
  try {
    updated = await db.transaction(async (transaction) => {
      const ad = await ownedAd(id, request.user.id, transaction);
      const point = fields.location !== undefined && (locationToken || fields.location !== ad.location)
        ? verifyLocation(fields.location, locationToken, request.user.id) : {};
      if (fields.categoryId !== undefined) await requireCategory(fields.categoryId, transaction);
      const existing = await AdImage.findAll({ where: { adId: id }, order: imageInclude.order, transaction });
      const kept = keepImageIds === undefined ? existing : existing.filter((image) => keepImageIds.includes(image.id));
      if (keepImageIds && kept.length !== keepImageIds.length) throw httpError(400, 'Choose images that belong to this ad.');
      if (kept.length + files.length > 5) throw httpError(400, 'An ad can have up to five images.');

      for (const image of existing) {
        if (kept.includes(image)) continue;
        removed.push(image.filename);
        await image.destroy({ transaction });
      }
      for (const [position, image] of kept.entries()) await image.update({ position }, { transaction });
      await appendImages(id, files, kept.length, saved, transaction);
      const status = ad.status === 'sold' ? 'sold' : 'pending';
      return ad.update({ ...fields, ...point, status, rejectionReason: null }, { transaction });
    });
  } catch (error) {
    await Promise.all(saved.map((filename) => discardImage(adImagesDir, filename)));
    throw error;
  }
  await Promise.all(removed.map((filename) => discardImage(adImagesDir, filename)));
  return respond(response, { id, status: updated.status }, updated.status === 'pending' ? 'Ad submitted for review.' : 'Ad updated.');
}

export async function deleteAd(request, response) {
  const id = entityId.parse(request.params.id);
  const images = await db.transaction(async (transaction) => {
    const ad = await ownedAd(id, request.user.id, transaction);
    return deleteAdRecord(ad, transaction);
  });
  await discardAdImages(images);
  return respond(response, null, 'Ad deleted.');
}

function interestedConversations(adId, buyerId, transaction) {
  return Conversation.findAll({
    attributes: ['id'],
    where: {
      adId,
      ...(buyerId === undefined ? {} : { buyerId }),
      [Op.and]: literal(`EXISTS (
        SELECT 1 FROM messages AS inquiry
        WHERE inquiry.conversation_id = Conversation.id AND inquiry.sender_id = Conversation.buyer_id
      )`),
    },
    include: [{ association: 'buyer', attributes: ['id', 'name'], where: { isBlocked: false } }],
    order: [['updatedAt', 'DESC'], ['id', 'DESC']],
    transaction,
  });
}

export async function listInterestedBuyers(request, response) {
  const id = entityId.parse(request.params.id);
  const ad = await ownedAd(id, request.user.id);
  if (ad.status !== 'active') throw httpError(409, 'Only an active ad can be marked as sold.');
  const conversations = await interestedConversations(id);
  return respond(response.set('Cache-Control', 'private, no-store'), conversations.map(({ buyer }) => buyer));
}

export async function listPurchases(request, response) {
  const sales = await AdSale.findAll({
    where: { buyerId: request.user.id },
    attributes: ['id', 'adId', 'adTitle', 'listedPrice', 'location', 'createdAt'],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
  });
  return respond(response.set('Cache-Control', 'private, no-store'), sales);
}

export async function markAdSold(request, response) {
  const id = entityId.parse(request.params.id);
  const { buyerId } = request.input;
  await db.transaction(async (transaction) => {
    const ad = await ownedAd(id, request.user.id, transaction);
    if (ad.status === 'sold') {
      if (buyerId === undefined) return;
      const sale = await AdSale.findOne({ where: { adId: id }, attributes: ['buyerId'], transaction });
      if ((sale?.buyerId ?? null) !== buyerId) throw httpError(409, 'This ad has already been marked as sold.');
      return;
    }
    if (ad.status !== 'active') throw httpError(409, 'Only an active ad can be marked as sold.');
    if (buyerId != null && (buyerId === ad.sellerId || !(await interestedConversations(id, buyerId, transaction)).length)) {
      throw httpError(400, 'Choose a buyer who sent a message about this ad.');
    }
    await AdSale.create({
      adId: id, buyerId: buyerId ?? null, adTitle: ad.title, listedPrice: ad.price, location: ad.location,
    }, { transaction });
    await ad.update({ status: 'sold' }, { transaction });
  });
  return respond(response, { id, status: 'sold' }, 'Ad marked as sold.');
}
