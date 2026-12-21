/** The file name of the database, in the app's private storage. */
export const DATABASE_NAME = 'expenses.db';

export type SqlValue = string | number | null;

/**
 * The subset of expo-sqlite's `SQLiteDatabase` the app uses. Tests run the same SQL on
 * sql.js through this interface, so the queries are checked against a real SQLite.
 */
export interface Database {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
}

/**
 * Schema migrations, applied in order. `PRAGMA user_version` holds how many have run, so a
 * new install and an upgraded one end with the same schema. Never edit a shipped entry:
 * add a new one.
 */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE expenses (
     id TEXT PRIMARY KEY NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     photo TEXT,
     source TEXT NOT NULL CHECK (source IN ('camera', 'sample')),
     status TEXT NOT NULL CHECK (status IN ('review', 'confirmed')),
     merchant TEXT NOT NULL DEFAULT '',
     number TEXT NOT NULL DEFAULT '',
     issue_date TEXT NOT NULL DEFAULT '',
     currency TEXT NOT NULL DEFAULT 'EUR',
     total TEXT NOT NULL DEFAULT '',
     tax_total TEXT NOT NULL DEFAULT '',
     note TEXT NOT NULL DEFAULT '',
     extraction TEXT
   );
   CREATE INDEX expenses_by_creation ON expenses (created_at DESC);
   CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
  // Sync with the extraction API: where the receipt stands on the server, and the last
  // reason it could not be sent.
  `ALTER TABLE expenses ADD COLUMN remote_id TEXT;
   ALTER TABLE expenses ADD COLUMN sync TEXT NOT NULL DEFAULT 'none'
     CHECK (sync IN ('none', 'upload', 'remote', 'done'));
   ALTER TABLE expenses ADD COLUMN sync_error TEXT;
   CREATE INDEX expenses_to_sync ON expenses (sync) WHERE sync IN ('upload', 'remote');`,
];

/** Brings the schema up to date; safe to run on every launch. */
export async function migrate(db: Database): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const current = row?.user_version ?? 0;
  if (current > MIGRATIONS.length) {
    throw new Error(`database schema ${current} is newer than this app (${MIGRATIONS.length})`);
  }
  for (let version = current; version < MIGRATIONS.length; version++) {
    // A migration and its version bump commit together, or not at all.
    try {
      await db.execAsync(
        `BEGIN; ${MIGRATIONS[version]}; PRAGMA user_version = ${version + 1}; COMMIT;`,
      );
    } catch (error) {
      await db.execAsync('ROLLBACK').catch(() => undefined);
      throw error;
    }
  }
}
