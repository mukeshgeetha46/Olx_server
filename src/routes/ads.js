import { Router } from 'express';
import multer from 'multer';
import { createAd, deleteAd, getAd, getAdImage, listAds, listInterestedBuyers, listMyAds, listPurchases, markAdSold, updateAd } from '../controllers/ads.js';
import { listCategories } from '../controllers/categories.js';
import { addFavorite, getFavorite, listFavorites, removeFavorite } from '../controllers/favorites.js';
import { reportAd } from '../controllers/reports.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validateBody.js';
import { maxImageSize } from '../utils/images.js';
import { createAdBody, markSoldBody, reportBody, updateAdBody } from '../validators/ads.js';

const ads = Router();
const images = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageSize + 1, files: 5, fields: 6, fieldSize: 48 * 1024, parts: 12 },
}).array('images', 5);

ads.get('/categories', listCategories);
ads.get('/ads', listAds);
ads.get('/ads/mine', requireUser, listMyAds);
ads.get('/ads/:id', getAd);
ads.get('/ad-images/:id', getAdImage);
ads.post('/ads', requireUser, images, validateBody(createAdBody), createAd);
ads.patch('/ads/:id', requireUser, images, validateBody(updateAdBody), updateAd);
ads.get('/ads/:id/interested-buyers', requireUser, listInterestedBuyers);
ads.patch('/ads/:id/sold', requireUser, validateBody(markSoldBody), markAdSold);
ads.delete('/ads/:id', requireUser, deleteAd);
ads.get('/favorites', requireUser, listFavorites);
ads.get('/purchases', requireUser, listPurchases);
ads.get('/ads/:id/favorite', requireUser, getFavorite);
ads.put('/ads/:id/favorite', requireUser, addFavorite);
ads.delete('/ads/:id/favorite', requireUser, removeFavorite);
ads.post('/ads/:id/reports', requireUser, validateBody(reportBody), reportAd);

export default ads;
