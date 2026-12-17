import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { clientOrigin } from './config/auth.js';
import { requireTrustedOrigin, requireUser } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import account, { sessionEntry } from './routes/account.js';
import admin from './routes/admin.js';
import ads from './routes/ads.js';
import chat from './routes/chat.js';
import { httpError } from './utils/http.js';
import { avatarsDir } from './utils/images.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: clientOrigin, credentials: true }));
app.use('/uploads/avatars', requireUser, express.static(avatarsDir, {
  index: false,
  cacheControl: false,
  setHeaders(response) {
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  },
}));
const api = express.Router();
api.use(requireTrustedOrigin);
api.use('/auth', sessionEntry);
api.use(requireUser);
api.use('/admin', admin);
api.use(express.json(), account, ads, chat);
app.use('/api', api);

app.get('/health', (_request, response) => {
  response.status(200).json({
    status: 'UP',
    service: 'quicksell-server'
  });
});
app.use((_request, _response, next) => next(httpError(404, 'Route not found.')));
app.use(errorHandler);

export default app;
