import { Sequelize } from 'sequelize';
import { readFileSync } from 'node:fs';
import './env.js';

for (const name of ['DB_HOST', 'DB_USER', 'DB_NAME']) {
  if (!process.env[name]?.trim()) {
    throw new Error(`Set ${name} in server/.env or the process environment.`);
  }
}

if (process.env.DB_PASSWORD === undefined) {
  throw new Error('Set DB_PASSWORD in server/.env or the process environment.');
}

export const db = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    dialect: 'mysql',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    logging: false,

    define: {
      underscored: true,
    },

    dialectOptions: {
      charset: 'utf8mb4',

      ...(process.env.DB_SSL === 'true'
        ? {
          ssl: {
            ca: readFileSync(process.env.DB_SSL_CA),
            rejectUnauthorized: true,
          },
        }
        : {}),
    },
  },
);
