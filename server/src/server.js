import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

async function start() {
  const dbResult = await connectDatabase(env.MONGODB_URI);

  if (!dbResult.connected) {
    console.warn(
      `[db] Initial MongoDB connection failed (${dbResult.error}). Server will start, but DB-backed endpoints require MongoDB.`
    );
  } else {
    console.log(`[db] Connected to MongoDB (${dbResult.status})`);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[server] DeployDiff API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] Received ${signal}, shutting down...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
