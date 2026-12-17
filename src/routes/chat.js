import { Router } from 'express';
import { listConversations, listMessages, listUnreadMessages, markConversationRead, startConversation } from '../controllers/chat.js';
import { validateBody } from '../middleware/validateBody.js';
import { readConversationBody, startConversationBody } from '../validators/chat.js';

const chat = Router();
chat.get('/conversations', listConversations);
chat.post('/conversations', validateBody(startConversationBody), startConversation);
chat.get('/conversations/unread', listUnreadMessages);
chat.get('/conversations/:id/messages', listMessages);
chat.put('/conversations/:id/read', validateBody(readConversationBody), markConversationRead);

export default chat;
