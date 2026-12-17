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

export function setSession(response, userId, version = 0) {
  const token = jwt.sign({ version }, jwtSecret, {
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
    const { sub, exp, version = 0 } = jwt.verify(cookie.slice(prefix.length), jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'quicksell',
    });
    const id = Number(sub);
    return Number.isSafeInteger(id) && id > 0 && Number.isSafeInteger(exp) && Number.isSafeInteger(version) && version >= 0
      ? { id, version } : null;
  } catch {
    return null;
  }
}

export function sessionMatches(session, user) {
  return Boolean(session && user && session.id === user.id && session.version === user.sessionVersion);
}
