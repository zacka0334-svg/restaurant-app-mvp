// npm run demo
// Local demo WITHOUT MongoDB Atlas: starts a MongoDB inside this laptop's
// memory, fills it with the seed data (same as npm run seed), then starts
// the normal server on http://localhost:5000.
// Everything is reset each time this is restarted. Stop it with Ctrl+C.
// For the real database use "npm run dev" with a working MONGO_URI in .env.
const { spawn, spawnSync } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');

async function main() {
  console.log('Starting in-memory MongoDB (the first run downloads MongoDB once, please wait)...');
  const mongo = await MongoMemoryServer.create();

  // seed.js and server.js read MONGO_URI from the environment first,
  // so this overrides the Atlas address in .env for this run only.
  const env = { ...process.env, MONGO_URI: mongo.getUri('restaurant_app') };

  const seeded = spawnSync(process.execPath, ['seed.js'], { cwd: __dirname, env, stdio: 'inherit' });
  if (seeded.status !== 0) {
    await mongo.stop();
    process.exit(1);
  }

  const server = spawn(process.execPath, ['server.js'], { cwd: __dirname, env, stdio: 'inherit' });
  const shutdown = async () => {
    server.kill();
    await mongo.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  server.on('exit', async (code) => {
    await mongo.stop();
    process.exit(code ?? 0);
  });
}

main().catch((error) => {
  console.error('Demo database failed to start:', error.message);
  process.exit(1);
});
