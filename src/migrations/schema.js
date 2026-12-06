import { DataTypes, literal } from 'sequelize';

export const tableOptions = {
  engine: 'InnoDB',
  charset: 'utf8mb4',
  collate: 'utf8mb4_unicode_ci',
};

export function idColumn() {
  return {
    type: DataTypes.INTEGER.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  };
}

export function required(type) {
  return { type, allowNull: false };
}

export function foreignKey(table, onDelete = 'RESTRICT', allowNull = false) {
  return {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull,
    references: { model: table, key: 'id' },
    onUpdate: 'CASCADE',
    onDelete,
  };
}

export function timestamps() {
  return {
    created_at: { ...required(DataTypes.DATE), defaultValue: literal('CURRENT_TIMESTAMP') },
    updated_at: { ...required(DataTypes.DATE), defaultValue: literal('CURRENT_TIMESTAMP') },
  };
}

export async function createTable(query, name, columns) {
  await query.createTable(name, { id: idColumn(), ...columns, ...timestamps() }, tableOptions);
}

// MySQL commits DDL independently. A retry can encounter indexes from an incomplete migration.
export async function addIndexes(query, table, indexes) {
  const existing = new Set((await query.showIndex(table)).map((index) => index.name));
  for (const { fields, name, ...options } of indexes) {
    if (existing.has(name)) continue;
    await query.addIndex(table, fields, { name, ...options });
  }
}
