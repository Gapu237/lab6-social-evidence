import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const assetsDir = fileURLToPath(new URL('../dist/assets/', import.meta.url));
const files = await readdir(assetsDir);
const forbiddenNames = ['R2_SECRET_ACCESS_KEY', 'PUSHER_SECRET', 'FIREBASE_PRIVATE_KEY', 'AWS_SECRET_ACCESS_KEY', 'GOOGLE_APPLICATION_CREDENTIALS'];
for (const file of files) {
  const content = await readFile(join(assetsDir, file), 'utf8');
  const found = forbiddenNames.find((name) => content.includes(name));
  if (found) throw new Error(`Private backend configuration name found in client asset: ${found}`);
}
console.log(`Client bundle secret-name scan passed (${files.length} assets).`);
