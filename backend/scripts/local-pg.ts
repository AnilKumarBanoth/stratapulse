import path from 'path';
import fs from 'fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

async function main() {
  const dataDir = path.resolve(process.cwd(), '.pgdata');
  fs.mkdirSync(dataDir, { recursive: true });

  const port = Number(process.env.POSTGRES_PORT || 5432);
  const host = process.env.POSTGRES_HOST || '127.0.0.1';

  const db = new PGlite({ dataDir });
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port,
    host,
    maxConnections: 25,
  });

  await server.start();
  console.log(`Local PostgreSQL wire server listening on ${host}:${port} (data: ${dataDir})`);

  const shutdown = async () => {
    console.log('Stopping local PostgreSQL server...');
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start local PostgreSQL server:', err);
  process.exit(1);
});
