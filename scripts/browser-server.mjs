import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, migrate } from '../src/data/database.mjs';
import { seed } from '../src/data/seed.mjs';
import { application } from '../src/server.mjs';

const directory = mkdtempSync(join(tmpdir(), 'rehub-browser-'));
const path = join(directory, 'demo.sqlite');
const db = openDatabase(path);
migrate(db);
await seed(db);
db.close();
const server = application({ path, log: () => {} });
server.listen(Number(process.env.BROWSER_PORT ?? 3101), '127.0.0.1');
process.once('SIGTERM', () => server.close());
process.once('SIGINT', () => server.close());
server.on('close', () => rmSync(directory, { recursive: true, force: true }));
