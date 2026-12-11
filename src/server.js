require('dotenv').config();
const app = require('./app');
const { connectDB, disconnectDB, seedDatabaseIfEmpty } = require('./db');
const { connectRedis, disconnectRedis } = require('./redis');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  const dbConnected = await connectDB();
  if (dbConnected) {
    await seedDatabaseIfEmpty();
  }

  await connectRedis();

  const server = app.listen(PORT, () => {
    console.log(`[Server] AI Customer Support Desk running on port ${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`[Server] ${signal} received, shutting down cleanly...`);
    server.close(async () => {
      await Promise.all([disconnectDB(), disconnectRedis()]);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
