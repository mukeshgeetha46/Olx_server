import { clientOrigin } from '../config/auth.js';
import { User } from '../models/index.js';
import { httpError } from '../utils/http.js';
import { clearSession, readSession, sessionMatches } from '../utils/session.js';

export function requireTrustedOrigin(request, _response, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  if (request.get('origin') !== clientOrigin) return next(httpError(403, 'Request origin is not allowed.'));
  return next();
}

export async function requireUser(request, response, next) {
  response.set('Cache-Control', 'private, no-store');
  const session = readSession(request.headers.cookie);
  const user = session ? await User.findByPk(session.id) : null;
  if (!sessionMatches(session, user) || user.isBlocked) {
    clearSession(response);
    return next(user?.isBlocked ? httpError(403, 'This account is blocked.') : httpError(401, 'Please sign in.'));
  }

  request.user = user;
  return next();
}

export function requireAdmin(request, _response, next) {
  if (request.user?.role !== 'admin') return next(httpError(403, 'Admin access required.'));
  return next();
}
