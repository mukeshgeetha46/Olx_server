import { DataTypes } from 'sequelize';
import { addIndexes, createTable, foreignKey } from './schema.js';

export async function up(query) {
  const ads = await query.describeTable('ads');
  if (!ads.first_published_at) await query.addColumn('ads', 'first_published_at', { type: DataTypes.DATE, allowNull: true });
  await query.sequelize.query(`
    UPDATE ads SET first_published_at = created_at
    WHERE first_published_at IS NULL AND status IN ('active', 'sold')
  `);

  await createTable(query, 'user_follows', {
    follower_id: foreignKey('users', 'CASCADE'),
    seller_id: foreignKey('users', 'CASCADE'),
  });
  await addIndexes(query, 'user_follows', [
    { name: 'user_follows_pair_unique', fields: ['follower_id', 'seller_id'], unique: true },
    { name: 'user_follows_seller_idx', fields: ['seller_id', 'follower_id'] },
  ]);

  await createTable(query, 'listing_notifications', {
    recipient_id: foreignKey('users', 'CASCADE'),
    ad_id: foreignKey('ads', 'CASCADE'),
    read_at: { type: DataTypes.DATE, allowNull: true },
  });
  await addIndexes(query, 'listing_notifications', [
    { name: 'listing_notifications_pair_unique', fields: ['recipient_id', 'ad_id'], unique: true },
    { name: 'listing_notifications_unread_idx', fields: ['recipient_id', 'read_at', 'id'] },
  ]);
}
