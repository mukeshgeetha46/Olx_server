import { z } from 'zod';
import { entityId } from './ads.js';

export const startConversationBody = z.strictObject({ adId: entityId });
export const historyQuery = z.strictObject({ before: entityId.optional() });
export const readConversationBody = z.strictObject({ messageId: entityId });
export const sendMessageBody = z.strictObject({
  conversationId: entityId,
  body: z.string().trim().min(1, 'Enter a message.').max(2000, 'Keep the message to 2,000 characters or fewer.'),
});
