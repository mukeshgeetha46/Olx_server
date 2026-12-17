import { DataTypes } from 'sequelize';
import { addIndexes, createTable, foreignKey, required } from './schema.js';

export async function up(query) {
  const users = await query.describeTable('users');
  if (!users.listing_credits) {
    await query.addColumn('users', 'listing_credits', { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 });
  }
  await query.sequelize.query(`
    UPDATE users INNER JOIN ads ON ads.seller_id = users.id
    SET users.listing_credits = 0 WHERE users.listing_credits = 1
  `);

  await createTable(query, 'listing_package_payments', {
    user_id: foreignKey('users', 'SET NULL', true),
    package_code: required(DataTypes.STRING(24)),
    credits: required(DataTypes.INTEGER.UNSIGNED),
    amount: required(DataTypes.INTEGER.UNSIGNED),
    reference: required(DataTypes.STRING(40)),
    provider_id: required(DataTypes.STRING(80)),
    checkout_url: required(DataTypes.STRING(500)),
    status: { ...required(DataTypes.STRING(16)), defaultValue: 'pending' },
  });
  await addIndexes(query, 'listing_package_payments', [
    { name: 'package_payment_reference_unique', fields: ['reference'], unique: true },
    { name: 'package_payment_provider_unique', fields: ['provider_id'], unique: true },
    { name: 'package_payment_user_status', fields: ['user_id', 'status', 'package_code'] },
  ]);
}
