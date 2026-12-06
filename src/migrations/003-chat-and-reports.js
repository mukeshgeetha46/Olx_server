import { DataTypes } from 'sequelize';
import { addIndexes, createTable, foreignKey, required } from './schema.js';

export async function up(query) {
  await createTable(query, 'conversations', {
    ad_id: foreignKey('ads', 'CASCADE'),
    buyer_id: foreignKey('users'),
  });

  await addIndexes(query, 'conversations', [
    { name: 'conversations_ad_buyer_unique', fields: ['ad_id', 'buyer_id'], unique: true },
  ]);

  await createTable(query, 'messages', {
    conversation_id: foreignKey('conversations', 'CASCADE'),
    sender_id: foreignKey('users'),
    body: required(DataTypes.TEXT),
  });

  await createTable(query, 'reports', {
    ad_id: foreignKey('ads', 'SET NULL', true),
    ad_title: required(DataTypes.STRING(150)),
    reporter_id: foreignKey('users'),
    reason: required(DataTypes.STRING(500)),
    status: {
      ...required(DataTypes.ENUM('pending', 'resolved', 'dismissed')),
      defaultValue: 'pending',
    },
  });

  await addIndexes(query, 'reports', [
    { name: 'reports_status_idx', fields: ['status'] },
  ]);
}
