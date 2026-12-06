import { Router } from 'express';
import { listConversations, listMessages, startConversation } from '../controllers/chat.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validateBody.js';
import { startConversationBody } from '../validators/chat.js';

const chat = Router();
chat.get('/conversations', requireUser, listConversations);
chat.post('/conversations', requireUser, validateBody(startConversationBody), startConversation);
chat.get('/conversations/:id/messages', requireUser, listMessages);

export default chat;
