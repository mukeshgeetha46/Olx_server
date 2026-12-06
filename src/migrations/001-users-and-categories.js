import { DataTypes } from 'sequelize';
import { createTable, foreignKey, required } from './schema.js';

export async function up(query) {
  await createTable(query, 'users', {
    name: required(DataTypes.STRING(100)),
    email: { ...required(DataTypes.STRING(320)), unique: true },
    password_hash: required(DataTypes.STRING(60)),
    phone: DataTypes.STRING(32),
    avatar: DataTypes.STRING(255),
    role: { ...required(DataTypes.ENUM('user', 'admin')), defaultValue: 'user' },
    is_blocked: { ...required(DataTypes.BOOLEAN), defaultValue: false },
  });

  await createTable(query, 'categories', {
    name: required(DataTypes.STRING(100)),
    parent_id: foreignKey('categories', 'RESTRICT', true),
  });
}
