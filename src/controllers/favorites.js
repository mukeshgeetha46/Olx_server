import { db } from '../config/database.js';
import { Ad, Favorite } from '../models/index.js';
import { adCardFields, adData, categoryInclude, imageInclude } from '../utils/adData.js';
import { httpError, respond } from '../utils/http.js';
import { entityId } from '../validators/ads.js';

export async function listFavorites(request, response) {
  const favorites = await Favorite.findAll({
    where: { userId: request.user.id },
    include: [{
      association: 'ad', where: { status: 'active' }, required: true,
      attributes: adCardFields, include: [categoryInclude, imageInclude],
    }],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
  });
  return respond(response.set('Cache-Control', 'private, no-store'), { ads: favorites.map(({ ad }) => adData(ad)) });
}

export async function getFavorite(request, response) {
  const adId = entityId.parse(request.params.id);
  const favorite = await Favorite.findOne({
    where: { userId: request.user.id, adId },
    attributes: ['id'],
    include: [{ association: 'ad', attributes: [], required: true, where: { status: 'active' } }],
  });
  return respond(response.set('Cache-Control', 'private, no-store'), { favorite: Boolean(favorite) });
}

export async function addFavorite(request, response) {
  const adId = entityId.parse(request.params.id);
  await db.transaction(async (transaction) => {
    const ad = await Ad.findByPk(adId, { attributes: ['id', 'status'], transaction, lock: transaction.LOCK.UPDATE });
    if (ad?.status !== 'active') throw httpError(404, 'Active ad not found.');
    await Favorite.findOrCreate({ where: { userId: request.user.id, adId }, transaction });
  });
  return respond(response, { favorite: true }, 'Ad saved to favorites.');
}

export async function removeFavorite(request, response) {
  const adId = entityId.parse(request.params.id);
  await Favorite.destroy({ where: { userId: request.user.id, adId } });
  return respond(response, { favorite: false }, 'Ad removed from favorites.');
}
