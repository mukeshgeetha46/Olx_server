import { DataTypes } from 'sequelize';

export async function up(query) {
  const columns = await query.describeTable('ads');
  const coordinate = { type: DataTypes.DECIMAL(6, 3), allowNull: true };
  for (const name of ['location_latitude', 'location_longitude']) {
    if (!columns[name]) await query.addColumn('ads', name, coordinate);
  }
}
