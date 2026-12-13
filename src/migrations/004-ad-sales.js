import { DataTypes } from 'sequelize';
import { addIndexes, createTable, foreignKey, required } from './schema.js';

export async function up(query) {
  await createTable(query, 'ad_sales', {
    ad_id: foreignKey('ads', 'SET NULL', true),
    buyer_id: foreignKey('users', 'CASCADE', true),
    ad_title: required(DataTypes.STRING(150)),
    listed_price: required(DataTypes.DECIMAL(12, 2).UNSIGNED),
    location: required(DataTypes.STRING(150)),
  });

  await addIndexes(query, 'ad_sales', [
    { name: 'ad_sales_ad_unique', fields: ['ad_id'], unique: true },
    { name: 'ad_sales_buyer_created_idx', fields: ['buyer_id', 'created_at', 'id'] },
  ]);
}
