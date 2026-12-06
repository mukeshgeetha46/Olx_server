import { readdir } from 'node:fs/promises';
import { DataTypes, QueryTypes } from 'sequelize';
import { db } from '../config/database.js';
import { withDatabaseLock } from '../utils/withDatabaseLock.js';
import { tableOptions } from './schema.js';

try {
  await withDatabaseLock(async () => {
    const query = db.getQueryInterface();
    await query.createTable('schema_migrations', {
      name: { type: DataTypes.STRING(255), primaryKey: true, allowNull: false },
    }, tableOptions);

    const rows = await db.query('SELECT name FROM schema_migrations', { type: QueryTypes.SELECT });
    const appliedNames = new Set(rows.map(({ name }) => name));
    const filenames = await readdir(new URL('./', import.meta.url));
    const pending = filenames.filter((name) => /^\d{3}-[\w-]+\.js$/.test(name) && !appliedNames.has(name));

    for (const name of pending.sort()) {
      const { up } = await import(new URL(name, import.meta.url).href);
      await up(query);
      await query.bulkInsert('schema_migrations', [{ name }]);
      console.log(`Applied ${name}`);
    }

    if (pending.length === 0) console.log('All migrations are already applied.');
  });
} catch (error) {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
