import { AdImage, Report } from '../models/index.js';
import { adImagesDir, discardImage } from './images.js';

export async function deleteAdRecord(ad, transaction) {
  const files = await AdImage.findAll({ where: { adId: ad.id }, attributes: ['filename'], transaction });
  await Report.update({ status: 'resolved' }, { where: { adId: ad.id, status: 'pending' }, transaction });
  await ad.destroy({ transaction });
  return files.map(({ filename }) => filename);
}

export async function discardAdImages(filenames) {
  await Promise.all(filenames.map((filename) => discardImage(adImagesDir, filename)));
}
