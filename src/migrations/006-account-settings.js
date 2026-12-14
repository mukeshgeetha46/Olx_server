import { DataTypes } from 'sequelize';

export async function up(query) {
  const columns = await query.describeTable('users');
  if (!columns.session_version) await query.addColumn('users', 'session_version', { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 });
  if (!columns.chat_notifications) await query.addColumn('users', 'chat_notifications', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true });
}
