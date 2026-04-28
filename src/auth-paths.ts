import * as path from 'path';

export const AUTH_DIR = path.resolve(__dirname, '..', '.auth');

/** Storage state file derived from the app URL's host. */
export function storageStatePath(appUrl: string): string {
  const host = new URL(appUrl).host || 'default';
  return path.join(AUTH_DIR, `${host.replace(/[^a-z0-9.-]/gi, '_')}.json`);
}
