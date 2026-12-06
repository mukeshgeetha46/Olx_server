import { db } from '../config/database.js';
import { Ad, Report } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { entityId } from '../validators/ads.js';

export async function reportAd(request, response) {
  const adId = entityId.parse(request.params.id);
  const reporterId = request.user.id;
  const report = await db.transaction(async (transaction) => {
    const ad = await Ad.findByPk(adId, { transaction, lock: transaction.LOCK.UPDATE });
    if (ad?.status !== 'active') throw httpError(404, 'Active ad not found.');
    if (ad.sellerId === reporterId) throw httpError(403, 'You can only report ads posted by other users.');

    const pending = await Report.findOne({ where: { adId, reporterId, status: 'pending' }, transaction });
    if (pending) throw httpError(409, 'You have already reported this ad. Your report is pending.');

    return Report.create({ adId, adTitle: ad.title, reporterId, reason: request.input.reason }, { transaction });
  });
  return respond(response, { id: report.id, status: report.status }, 'Report submitted.', 201);
}
