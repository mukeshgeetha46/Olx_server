import { Server } from 'socket.io';
import { ZodError } from 'zod';
import { clientOrigin } from '../config/auth.js';
import { storeMessage } from '../controllers/chat.js';
import { User } from '../models/index.js';
import { readSession, sessionMatches } from '../utils/session.js';
import { sendMessageBody } from '../validators/chat.js';

const room = (id) => `user:${id}`;

export function attachChat(server, app) {
  const io = new Server(server, {
    cors: { origin: clientOrigin, credentials: true },
    allowRequest: (request, callback) => callback(null, request.headers.origin === clientOrigin),
    maxHttpBufferSize: 16 * 1024,
  });

  if (app) app.locals.notifyNewListing = (recipientIds) => {
    if (recipientIds.length) io.to(recipientIds.map(room)).emit('listing:published');
  };

  io.use(async (socket, next) => {
    try {
      const session = readSession(socket.request.headers.cookie);
      const user = session && await User.findByPk(session.id, { attributes: ['id', 'isBlocked', 'sessionVersion'] });
      if (!sessionMatches(session, user)) return next(new Error('Please sign in to chat.'));
      if (user.isBlocked) return next(new Error('This account is blocked.'));
      socket.data.userId = user.id;
      return next();
    } catch (error) {
      console.error('Chat authentication failed:', error.name);
      return next(new Error('Chat is temporarily unavailable.'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(room(userId));
    socket.on('chat:send', async (payload, acknowledge) => {
      if (typeof acknowledge !== 'function') return;
      const session = readSession(socket.request.headers.cookie);
      if (session?.id !== userId) {
        acknowledge({ success: false, data: null, message: 'Please sign in to chat.' });
        socket.disconnect();
        return;
      }

      let delivery;
      try {
        delivery = await storeMessage(session, sendMessageBody.parse(payload));
      } catch (error) {
        const message = error instanceof ZodError ? error.issues[0]?.message : (
          error.status ? error.message : 'Could not send the message. Try again.'
        );
        if (!(error instanceof ZodError) && !error.status) console.error('Chat send failed:', error.name);
        acknowledge({ success: false, data: null, message });
        if (error.status === 403) socket.disconnect();
        return;
      }

      const { message, recipients } = delivery;
      acknowledge({ success: true, data: message, message: 'Message sent.' });
      for (const user of recipients) {
        for (const socketId of io.sockets.adapter.rooms.get(room(user.id)) ?? []) {
          const recipient = io.sockets.sockets.get(socketId);
          if (!recipient) continue;
          if (sessionMatches(readSession(recipient.request.headers.cookie), user)) recipient.emit('chat:message', message);
          else recipient.disconnect();
        }
      }
    });
  });

  return io;
}
