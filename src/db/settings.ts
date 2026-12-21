import type { Database } from './database';

/**
 * Demo mode fills a new expense from the ground truth of a demo receipt instead of reading the
 * photo, so the app works with no server and no network. It is on until the user turns it off;
 * off, photos go to the extraction API.
 */
export async function getDemoMode(db: Database): Promise<boolean> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'demo_mode'",
    [],
  );
  return row?.value !== 'off';
}

export async function setDemoMode(db: Database, on: boolean): Promise<void> {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('demo_mode', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [on ? 'on' : 'off'],
  );
}

/**
 * Where the extraction API runs. The defaults reach the developer's machine from a simulator:
 * the iOS simulator shares its network, the Android emulator sees it at 10.0.2.2.
 */
export function defaultApiUrl(os: string): string {
  return os === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
}

export async function getApiUrl(db: Database, os: string): Promise<string> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'api_url'", []);
  return row?.value ?? defaultApiUrl(os);
}

/** Stores an address already checked by `normalizeBaseUrl`. */
export async function setApiUrl(db: Database, url: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('api_url', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [url],
  );
}
