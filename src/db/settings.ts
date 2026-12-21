import type { Database } from './database';

/**
 * Demo mode fills a new expense from a recorded extraction instead of reading the photo, so
 * the app works with no server and no network. It is on until the user turns it off.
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
