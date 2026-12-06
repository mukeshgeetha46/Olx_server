import { DataTypes } from 'sequelize';
import { addIndexes, createTable, foreignKey, required } from './schema.js';

export async function up(query) {
  await createTable(query, 'ads', {
    title: required(DataTypes.STRING(150)),
    description: required(DataTypes.TEXT),
    price: required(DataTypes.DECIMAL(12, 2).UNSIGNED),
    category_id: foreignKey('categories'),
    location: required(DataTypes.STRING(150)),
    status: {
      ...required(DataTypes.ENUM('pending', 'active', 'sold', 'rejected')),
      defaultValue: 'pending',
    },
    rejection_reason: DataTypes.STRING(500),
    seller_id: foreignKey('users'),
  });

  await addIndexes(query, 'ads', [
    { name: 'ads_category_id_idx', fields: ['category_id'] },
    { name: 'ads_status_idx', fields: ['status'] },
    { name: 'ads_price_idx', fields: ['price'] },
    { name: 'ads_title_description_fulltext', fields: ['title', 'description'], type: 'FULLTEXT' },
  ]);

  await createTable(query, 'ad_images', {
    ad_id: foreignKey('ads', 'CASCADE'),
    filename: { ...required(DataTypes.STRING(255)), unique: true },
    position: required(DataTypes.TINYINT.UNSIGNED),
  });

  await createTable(query, 'favorites', {
    user_id: foreignKey('users', 'CASCADE'),
    ad_id: foreignKey('ads', 'CASCADE'),
  });

  await addIndexes(query, 'favorites', [
    { name: 'favorites_user_ad_unique', fields: ['user_id', 'ad_id'], unique: true },
  ]);
}
