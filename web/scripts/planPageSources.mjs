/**
 * What the APK's plan viewer page is made of (José 29/12), hashed: the page in `app/src/chat/plan/generated/` carries
 * this hash, and `planPageFresh.test.ts` compares it, so a viewer change never ships without its page.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCES = ['web/src/plan', 'shared/src/plan', 'shared/tokens.json', 'web/tailwind.config.js', 'web/plan-viewer.html', 'web/vite.plan.config.ts'];
const IGNORED = /\.test\.tsx?$/;

function filesOf(entry) {
  const full = path.join(ROOT, entry);
  if (!statSync(full).isDirectory()) return [entry];
  return readdirSync(full).sort().flatMap((name) => filesOf(path.join(entry, name)));
}

export function planSourcesHash() {
  const hash = createHash('sha256');
  for (const file of SOURCES.flatMap(filesOf).filter((name) => !IGNORED.test(name))) {
    hash.update(file.split(path.sep).join('/'));
    hash.update(readFileSync(path.join(ROOT, file)));
  }
  return hash.digest('hex').slice(0, 16);
}
