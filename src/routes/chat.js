import { Router } from 'express';
import { listConversations, listMessages, listUnreadMessages, markConversationRead, startConversation } from '../controllers/chat.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validateBody.js';
import { readConversationBody, startConversationBody } from '../validators/chat.js';

const chat = Router();
chat.get('/conversations', requireUser, listConversations);
chat.post('/conversations', requireUser, validateBody(startConversationBody), startConversation);
chat.get('/conversations/unread', requireUser, listUnreadMessages);
chat.get('/conversations/:id/messages', requireUser, listMessages);
chat.put('/conversations/:id/read', requireUser, validateBody(readConversationBody), markConversationRead);

export default chat;
