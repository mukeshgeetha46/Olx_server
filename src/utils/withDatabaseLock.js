import { db } from '../config/database.js';

export async function withDatabaseLock(work) {
  const connection = await db.connectionManager.getConnection();
  // MySQL advisory locks belong to the connection that acquired them.
  const client = connection.promise();
  const lockNameSql = "SHA2(CONCAT('quicksell:', DATABASE()), 256)";

  try {
    const [[{ acquired }]] = await client.query(`SELECT GET_LOCK(${lockNameSql}, 30) AS acquired`);
    if (acquired !== 1) throw new Error('Timed out waiting for the QuickSell database setup lock.');

    try {
      return await work();
    } finally {
      await client.query(`SELECT RELEASE_LOCK(${lockNameSql})`);
    }
  } finally {
    await db.connectionManager.releaseConnection(connection);
  }
}
