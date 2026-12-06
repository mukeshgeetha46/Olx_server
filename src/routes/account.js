import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { login, logout, me, register, updateProfile } from '../controllers/account.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validateBody.js';
import { httpError } from '../utils/http.js';
import { maxImageSize } from '../utils/images.js';
import { loginBody, profileBody, registerBody } from '../validators/account.js';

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

account.use(['/auth', '/users/me'], (_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});
account.post('/auth/register', credentialsLimiter, validateBody(registerBody), register);
account.post('/auth/login', credentialsLimiter, validateBody(loginBody), login);
account.post('/auth/logout', logout);
account.get('/auth/me', requireUser, me);
account.patch('/users/me', requireUser, avatar, validateBody(profileBody), updateProfile);

export default account;
