import { existsSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function isMain(meta) {
  // Older Node versions resolve symlinks in import.meta.url but not in argv[1].
  if (meta.main !== undefined) return meta.main;
  const entry = process.argv[1];
  return entry && existsSync(entry) && pathToFileURL(realpathSync(entry)).href === meta.url;
}
