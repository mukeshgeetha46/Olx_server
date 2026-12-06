import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { httpError } from './http.js';

export const maxImageSize = 5 * 1024 * 1024;
export const avatarsDir = fileURLToPath(new URL('../../uploads/avatars/', import.meta.url));
export const adImagesDir = fileURLToPath(new URL('../../uploads/ads/', import.meta.url));

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff]);

function imageExtension({ buffer, mimetype }) {
  if (mimetype === 'image/png' && buffer.subarray(0, 8).equals(png)) return 'png';
  if (mimetype === 'image/jpeg' && buffer.subarray(0, 3).equals(jpeg)) return 'jpg';
  if (mimetype === 'image/webp' && buffer.subarray(0, 4).toString() === 'RIFF' &&
      buffer.subarray(8, 12).toString() === 'WEBP') return 'webp';
  throw httpError(400, 'Choose a JPG, PNG, or WebP image.');
}

export async function saveImage(directory, file) {
  if (file.size > maxImageSize) throw httpError(413, 'Each image must be 5 MB or smaller.');
  const filename = `${randomUUID()}.${imageExtension(file)}`;
  await mkdir(directory, { recursive: true });
  const path = join(directory, filename);
  try {
    await writeFile(path, file.buffer, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') await discardImage(directory, filename);
    throw error;
  }
  return filename;
}

export async function discardImage(directory, filename) {
  if (!/^[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(filename ?? '')) return;
  try {
    await unlink(join(directory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Image cleanup failed:', error.message);
  }
}
