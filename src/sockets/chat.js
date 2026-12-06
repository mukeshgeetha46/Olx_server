import { Server } from 'socket.io';
import { ZodError } from 'zod';
import { clientOrigin } from '../config/auth.js';
import { storeMessage } from '../controllers/chat.js';
import { User } from '../models/index.js';
import { readSession } from '../utils/session.js';
import { sendMessageBody } from '../validators/chat.js';

const room = (id) => `user:${id}`;

export function attachChat(server) {
  const io = new Server(server, {
    cors: { origin: clientOrigin, credentials: true },
    allowRequest: (request, callback) => callback(null, request.headers.origin === clientOrigin),
    maxHttpBufferSize: 16 * 1024,
  });

  io.use(async (socket, next) => {
    try {
      const id = readSession(socket.request.headers.cookie);
      const user = id && await User.findByPk(id, { attributes: ['id', 'isBlocked'] });
      if (!user) return next(new Error('Please sign in to chat.'));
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
      if (readSession(socket.request.headers.cookie) !== userId) {
        acknowledge({ success: false, data: null, message: 'Please sign in to chat.' });
        socket.disconnect();
        return;
      }

      let delivery;
      try {
        delivery = await storeMessage(userId, sendMessageBody.parse(payload));
      } catch (error) {
        const message = error instanceof ZodError ? error.issues[0]?.message : (
          error.status ? error.message : 'Could not send the message. Try again.'
        );
        if (!(error instanceof ZodError) && !error.status) console.error('Chat send failed:', error.name);
        acknowledge({ success: false, data: null, message });
        if (error.status === 403) socket.disconnect();
        return;
      }

      const { message, recipientIds } = delivery;
      acknowledge({ success: true, data: message, message: 'Message sent.' });
      for (const id of recipientIds) {
        for (const socketId of io.sockets.adapter.rooms.get(room(id)) ?? []) {
          const recipient = io.sockets.sockets.get(socketId);
          if (!recipient) continue;
          if (readSession(recipient.request.headers.cookie) === id) recipient.emit('chat:message', message);
          else recipient.disconnect();
        }
      }
    });
  });

  return io;
}
