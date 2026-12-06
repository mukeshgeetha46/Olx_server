import jwt from 'jsonwebtoken';
import { jwtSecret } from '../config/auth.js';

const cookieName = 'quicksell_access';
const lifetime = 60 * 60;
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

export function setSession(response, userId) {
  const token = jwt.sign({}, jwtSecret, {
    subject: String(userId),
    algorithm: 'HS256',
    issuer: 'quicksell',
    expiresIn: lifetime,
  });
  response.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetime * 1000 });
}

export function clearSession(response) {
  response.clearCookie(cookieName, cookieOptions);
}

export function readSession(cookieHeader = '') {
  const prefix = `${cookieName}=`;
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  if (!cookie) return null;

  try {
    const { sub } = jwt.verify(cookie.slice(prefix.length), jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'quicksell',
    });
    const id = Number(sub);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}
