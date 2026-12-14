import { Op, QueryTypes, col, literal, where as sqlWhere } from 'sequelize';
import { db } from '../config/database.js';
import { Ad, Conversation, Message, User } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { sessionMatches } from '../utils/session.js';
import { entityId } from '../validators/ads.js';
import { historyQuery } from '../validators/chat.js';

const accountFields = ['id', 'name'];
const conversationIncludes = [
  { association: 'ad', attributes: ['id', 'title', 'price', 'sellerId', 'status'], required: true,
    include: [{ association: 'seller', attributes: accountFields }] },
  { association: 'buyer', attributes: accountFields },
];
const unreadPredicate = `message.sender_id <> $userId AND (
  (Conversation.buyer_id = $userId AND message.id > COALESCE(Conversation.buyer_read_message_id, 0))
  OR (ad.seller_id = $userId AND message.id > COALESCE(Conversation.seller_read_message_id, 0))
)`;

function overview(conversation, userId) {
  const { id, buyerId, ad, buyer, updatedAt } = conversation;
  const peer = buyerId === userId ? ad.seller : buyer;
  return {
    id,
    ad: { id: ad.id, title: ad.title, price: String(ad.price), status: ad.status },
    peer: { id: peer.id, name: peer.name },
    updatedAt,
  };
}

function messageData({ id, conversationId, senderId, body, createdAt }) {
  return { id, conversationId, senderId, body, createdAt };
}

export async function listConversations(request, response) {
  const id = request.user.id;
  const conversations = await Conversation.findAll({
    where: { [Op.or]: [{ buyerId: id }, sqlWhere(col('ad.seller_id'), { [Op.eq]: id })] },
    attributes: { include: [[literal(`(
      SELECT COUNT(*) FROM messages AS message
      WHERE message.conversation_id = Conversation.id AND ${unreadPredicate}
    )`), 'unreadCount']] },
    include: conversationIncludes,
    order: [['updatedAt', 'DESC'], ['id', 'DESC']],
    bind: { userId: id },
  });
  return respond(response.set('Cache-Control', 'private, no-store'), conversations.map((conversation) => ({
    ...overview(conversation, id),
    unreadCount: Number(conversation.get('unreadCount')),
  })));
}

export async function listUnreadMessages(request, response) {
  const rows = await db.query(`
    SELECT message.id, message.conversation_id AS conversationId, sender.name AS senderName,
           ad.title AS adTitle, LEFT(message.body, 160) AS preview, message.created_at AS createdAt, COUNT(*) OVER () AS unreadCount
    FROM messages AS message
    INNER JOIN conversations AS Conversation ON Conversation.id = message.conversation_id
    INNER JOIN ads AS ad ON ad.id = Conversation.ad_id
    INNER JOIN users AS sender ON sender.id = message.sender_id
    WHERE ${unreadPredicate}
    ORDER BY message.id DESC
    LIMIT 20
  `, { bind: { userId: request.user.id }, type: QueryTypes.SELECT });
  return respond(response.set('Cache-Control', 'private, no-store'), {
    count: Number(rows[0]?.unreadCount ?? 0),
    messages: rows.map(({ unreadCount, ...message }) => message),
  });
}

export async function markConversationRead(request, response) {
  const conversationId = entityId.parse(request.params.id);
  const { messageId } = request.input;
  const userId = request.user.id;
  const conversation = await Conversation.findByPk(conversationId, {
    attributes: ['id', 'buyerId'], include: [{ association: 'ad', attributes: ['sellerId'], required: true }],
  });
  if (!conversation || (conversation.buyerId !== userId && conversation.ad.sellerId !== userId)) {
    throw httpError(404, 'Conversation not found.');
  }
  const message = await Message.findOne({ where: { id: messageId, conversationId }, attributes: ['id'] });
  if (!message) throw httpError(404, 'Message not found.');

  const field = conversation.buyerId === userId ? 'buyerReadMessageId' : 'sellerReadMessageId';
  await Conversation.update({ [field]: messageId }, {
    where: { id: conversationId, [field]: { [Op.or]: [null, { [Op.lt]: messageId }] } },
    silent: true,
  });
  return respond(response, null);
}

export async function startConversation(request, response) {
  const { adId } = request.input;
  const buyerId = request.user.id;
  const [conversation, created] = await db.transaction(async (transaction) => {
    const ad = await Ad.findByPk(adId, { transaction, lock: transaction.LOCK.UPDATE });
    if (ad?.status !== 'active') throw httpError(404, 'Active ad not found.');
    if (ad.sellerId === buyerId) throw httpError(403, 'You can only chat on ads posted by other users.');
    return Conversation.findOrCreate({ where: { adId, buyerId }, transaction });
  });
  return respond(response, { id: conversation.id }, 'Conversation opened.', created ? 201 : 200);
}

export async function listMessages(request, response) {
  const conversationId = entityId.parse(request.params.id);
  const { before } = historyQuery.parse(request.query);
  const userId = request.user.id;
  const conversation = await Conversation.findByPk(conversationId, { include: conversationIncludes });
  if (!conversation || (conversation.buyerId !== userId && conversation.ad.sellerId !== userId)) {
    throw httpError(404, 'Conversation not found.');
  }

  const pageSize = 50;
  const messages = await Message.findAll({
    where: { conversationId, ...(before ? { id: { [Op.lt]: before } } : {}) },
    order: [['id', 'DESC']],
    limit: pageSize + 1,
  });
  return respond(response.set('Cache-Control', 'private, no-store'), {
    conversation: overview(conversation, userId),
    messages: messages.slice(0, pageSize).reverse().map(messageData),
    before: messages.length > pageSize ? messages[pageSize - 1].id : null,
  });
}

export async function storeMessage(session, { conversationId, body }) {
  const userId = session.id;
  const reference = await Conversation.findByPk(conversationId, { attributes: ['adId'] });
  if (!reference) throw httpError(404, 'Conversation not found.');

  return db.transaction(async (transaction) => {
    // Lock the ad before its conversation, as ad deletion also locks the ad first.
    const ad = await Ad.findByPk(reference.adId, { transaction, lock: transaction.LOCK.UPDATE });
    const conversation = ad && await Conversation.findByPk(conversationId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!conversation || (conversation.buyerId !== userId && ad.sellerId !== userId)) {
      throw httpError(404, 'Conversation not found.');
    }

    const recipients = await User.findAll({
      where: { id: [conversation.buyerId, ad.sellerId], isBlocked: false }, attributes: ['id', 'sessionVersion'], transaction,
    });
    if (!recipients.some((user) => sessionMatches(session, user))) throw httpError(403, 'Please sign in again to chat.');

    const message = await Message.create({ conversationId, senderId: userId, body }, { transaction });
    conversation.changed('updatedAt', true);
    await conversation.save({ fields: ['updatedAt'], transaction });
    return { message: messageData(message), recipients };
  });
}
