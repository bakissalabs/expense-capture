import initSqlJs from 'sql.js';

import type { Database, SqlValue } from '../db/database';

/** An in-memory SQLite behind the app's `Database` interface, to run the real queries in tests. */
export async function memoryDatabase(): Promise<Database> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const all = <T>(source: string, params: SqlValue[]): T[] => {
    const statement = db.prepare(source);
    try {
      statement.bind(params);
      const rows: T[] = [];
      while (statement.step()) rows.push(statement.getAsObject() as T);
      return rows;
    } finally {
      statement.free();
    }
  };
  return {
    execAsync: async (source) => {
      db.exec(source);
    },
    runAsync: async (source, params) => {
      db.run(source, params);
    },
    getAllAsync: async <T,>(source: string, params: SqlValue[]) => all<T>(source, params),
    getFirstAsync: async <T,>(source: string, params: SqlValue[]) => all<T>(source, params)[0] ?? null,
  };
}
