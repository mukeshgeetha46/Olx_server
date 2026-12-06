import './env.js';

export const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret?.trim()) throw new Error('Set JWT_SECRET in server/.env or the process environment.');

let clientUrl;
try {
  clientUrl = new URL(process.env.CLIENT_URL);
  if (!['http:', 'https:'].includes(clientUrl.protocol)) throw new Error();
} catch {
  throw new Error('Set CLIENT_URL to your frontend HTTP or HTTPS URL in server/.env.');
}

export const clientOrigin = clientUrl.origin;
