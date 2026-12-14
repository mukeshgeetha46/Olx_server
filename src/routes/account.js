import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { changePassword, deleteAccount, login, logout, logoutAll, me, register, saveNotifications, updateProfile } from '../controllers/account.js';
import { followUser, getPublicProfile, listFollowers, listFollowing, unfollowUser } from '../controllers/follows.js';
import { listListingNotifications, markListingNotificationRead } from '../controllers/listingNotifications.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validateBody.js';
import { httpError } from '../utils/http.js';
import { maxImageSize } from '../utils/images.js';
import { loginBody, notificationBody, passwordChangeBody, profileBody, registerBody, removeAccountBody } from '../validators/account.js';

const account = Router();
const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, _response, next) => next(httpError(429, 'Too many attempts. Try again in 15 minutes.')),
});
const avatar = multer({
  storage: multer.memoryStorage(),
  // Busboy emits its limit event at the limit itself. Accept files of exactly 5 MB.
  limits: { fileSize: maxImageSize + 1, files: 1, fields: 2, fieldSize: 1024, parts: 4 },
}).single('avatar');
const settingsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (request) => String(request.user.id),
  handler: (_request, _response, next) => next(httpError(429, 'Too many attempts. Try again in 15 minutes.')),
});

account.use(['/auth', '/users/me'], (_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});
account.post('/auth/register', credentialsLimiter, validateBody(registerBody), register);
account.post('/auth/login', credentialsLimiter, validateBody(loginBody), login);
account.post('/auth/logout', logout);
account.post('/auth/logout-all', requireUser, logoutAll);
account.get('/auth/me', requireUser, me);
account.patch('/users/me', requireUser, avatar, validateBody(profileBody), updateProfile);
account.patch('/users/me/password', requireUser, settingsLimiter, validateBody(passwordChangeBody), changePassword);
account.patch('/users/me/notifications', requireUser, validateBody(notificationBody), saveNotifications);
account.delete('/users/me', requireUser, settingsLimiter, validateBody(removeAccountBody), deleteAccount);
account.get('/users/me/followers', requireUser, listFollowers);
account.get('/users/me/following', requireUser, listFollowing);
account.get('/users/:id/public', getPublicProfile);
account.put('/users/:id/follow', requireUser, followUser);
account.delete('/users/:id/follow', requireUser, unfollowUser);
account.get('/notifications/listings', requireUser, listListingNotifications);
account.put('/notifications/listings/:id/read', requireUser, markListingNotificationRead);

export default account;
