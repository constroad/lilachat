import { realpathSync } from 'node:fs';

/** Torre names each release folder `AAAAMMDD-HHMMSS-<sha>` (specs/DEPLOY.spec.md §3.3). */
const RELEASE_FOLDER = /^\d{8}-\d{6}-([0-9a-f]{7,40})$/;

/**
 * The commit this server was deployed from, read from the release folder it runs in; null in a development
 * checkout. `/api/health` reports it so `ota-publish` can wait for the deploy of the commit it publishes
 * (three uploads lost to a restart mid-upload on 16/12/2026).
 */
export function releaseShaOf(dir: string): string | null {
  for (const segment of dir.split(/[\\/]/).reverse()) {
    const match = RELEASE_FOLDER.exec(segment);
    if (match) return match[1]!;
  }
  return null;
}

/** The same, for the folder of a running module: through its real path, since `current/` is a link. */
export function releaseShaOfModule(dir: string): string | null {
  try {
    return releaseShaOf(realpathSync(dir));
  } catch {
    return releaseShaOf(dir);
  }
}
