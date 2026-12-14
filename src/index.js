import { createServer } from 'node:http';
import app from './app.js';
import { db } from './config/database.js';
import { attachChat } from './sockets/chat.js';

const PORT = process.env.PORT || 3000;
const server = createServer(app);

try {
  await db.authenticate();

  attachChat(server, app);

  server.once('error', (error) => {
    console.error(`QuickSell could not listen: ${error.message}`);
    process.exitCode = 1;
    void db.close().catch(console.error);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`QuickSell API listening on port ${PORT}`);
  });

} catch (error) {
  console.error(`QuickSell could not connect to MySQL: ${error.message}`);
  process.exitCode = 1;
  await db.close();
}
