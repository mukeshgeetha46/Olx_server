import bcrypt from 'bcrypt';
import { z } from 'zod';
import { db } from './config/database.js';
import { Category, User } from './models/index.js';
import { withDatabaseLock } from './utils/withDatabaseLock.js';

const starterCategories = {
  Vehicles: ['Cars', 'Motorcycles'],
  Electronics: ['Phones', 'Computers'],
  'Home and Garden': ['Furniture', 'Appliances'],
  'Sports and Hobbies': ['Sports Equipment', 'Musical Instruments'],
};

try {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!z.email().max(320).safeParse(email).success) {
    throw new Error('Set ADMIN_EMAIL to a valid email address.');
  }
  if (!password || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Set ADMIN_PASSWORD to a password with at least 8 characters and at most 72 UTF-8 bytes.');
  }

  await withDatabaseLock(() => db.transaction(async (transaction) => {
    const account = await User.findOne({ where: { email }, transaction });
    if (account && account.role !== 'admin') {
      throw new Error('ADMIN_EMAIL belongs to a regular user. Choose a different email address.');
    }

    if (!account) {
      const existingAdmin = await User.findOne({ where: { role: 'admin' }, transaction });
      if (existingAdmin) throw new Error('An admin already exists. Use its email to rerun the seed.');

      const passwordHash = await bcrypt.hash(password, 12);
      await User.create({ name: 'QuickSell Admin', email, passwordHash, role: 'admin' }, { transaction });
    }

    for (const [name, childNames] of Object.entries(starterCategories)) {
      const [parent] = await Category.findOrCreate({ where: { name, parentId: null }, transaction });
      for (const childName of childNames) {
        await Category.findOrCreate({ where: { name: childName, parentId: parent.id }, transaction });
      }
    }
  }));

  console.log('Admin and starter categories are ready.');
} catch (error) {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
