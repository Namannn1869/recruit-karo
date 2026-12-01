const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;

/**
 * Connect to MongoDB via Mongoose.
 * In development/test, can use or fall back to mongodb-memory-server if local MongoDB is not running.
 */
async function connectDatabase(options = {}) {
  const forceMemory = options.useMemory || env.useInMemoryDb;

  if (!forceMemory) {
    try {
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 2500,
      });
      return { uri: env.mongoUri, isInMemory: false };
    } catch (err) {
      if (!env.allowMemoryFallback || env.nodeEnv === 'production') {
        throw err;
      }
      console.warn(
        `[DB] Primary MongoDB unavailable (${err.message}). Starting embedded MongoDB memory server for local development...`
      );
    }
  }

  process.env.MONGOMS_VERSION = process.env.MONGOMS_VERSION || '5.0.28';
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create();
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  return { uri: memUri, isInMemory: true };
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
