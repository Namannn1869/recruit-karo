const env = require('./config/env');
const { connectDatabase } = require('./config/db');
const { ensureDefaults } = require('./services/configService');
const { seedIfEmpty } = require('./seed/seedData');
const { createApp } = require('./app');

async function startServer() {
  const dbInfo = await connectDatabase();
  await ensureDefaults();
  await seedIfEmpty();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(
      `[Server] API running on http://localhost:${env.port} (${dbInfo.isInMemory ? 'In-Memory MongoDB' : 'MongoDB'})`
    );
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
