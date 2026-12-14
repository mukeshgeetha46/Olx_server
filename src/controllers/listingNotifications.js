import { QueryTypes } from 'sequelize';
import { db } from '../config/database.js';
import { ListingNotification } from '../models/index.js';
import { respond } from '../utils/http.js';
import { entityId } from '../validators/ads.js';

export async function recordNewListing(ad, transaction) {
  await db.query(`
    INSERT INTO listing_notifications (recipient_id, ad_id)
    SELECT follows.follower_id, $adId
    FROM user_follows AS follows
    INNER JOIN users AS follower ON follower.id = follows.follower_id AND follower.is_blocked = FALSE
    WHERE follows.seller_id = $sellerId
  `, { bind: { adId: ad.id, sellerId: ad.sellerId }, transaction });
  const notifications = await ListingNotification.findAll({
    where: { adId: ad.id }, attributes: ['recipientId'], transaction, raw: true,
  });
  return notifications.map(({ recipientId }) => recipientId);
}

export async function listListingNotifications(request, response) {
  const rows = await db.query(`
    SELECT notification.id, notification.ad_id AS adId, notification.created_at AS createdAt,
           ad.title AS adTitle, seller.name AS sellerName, COUNT(*) OVER () AS unreadCount
    FROM listing_notifications AS notification
    INNER JOIN ads AS ad ON ad.id = notification.ad_id AND ad.status = 'active'
    INNER JOIN users AS seller ON seller.id = ad.seller_id
    WHERE notification.recipient_id = $userId AND notification.read_at IS NULL
    ORDER BY notification.created_at DESC, notification.id DESC
    LIMIT 20
  `, { bind: { userId: request.user.id }, type: QueryTypes.SELECT });
  return respond(response.set('Cache-Control', 'private, no-store'), {
    count: Number(rows[0]?.unreadCount ?? 0),
    listings: rows.map(({ unreadCount, ...listing }) => listing),
  });
}

export async function markListingNotificationRead(request, response) {
  const id = entityId.parse(request.params.id);
  await ListingNotification.update({ readAt: new Date() }, {
    where: { id, recipientId: request.user.id, readAt: null },
  });
  return respond(response, null);
}
