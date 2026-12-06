import { createServer } from 'node:http';
import app from './app.js';
import { db } from './config/database.js';
import { attachChat } from './sockets/chat.js';

try {
  await db.authenticate();
  const server = createServer(app);
  attachChat(server);
  server.once('error', (error) => {
    console.error(`QuickSell could not listen: ${error.message}`);
    process.exitCode = 1;
    void db.close().catch(console.error);
  });
  server.listen(3000, 'localhost', () => {
    console.log('QuickSell API listening at http://localhost:3000');
  });
} catch (error) {
  console.error(`QuickSell could not connect to MySQL: ${error.message}`);
  process.exitCode = 1;
  await db.close();
}
