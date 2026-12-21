import type { Expense, ExpenseFields, ExpenseSource, ExpenseStatus, SyncError, SyncState } from '../domain/expense';
import type { Extraction } from '../extraction/types';
import type { Database, SqlValue } from './database';

interface ExpenseRow {
  id: string;
  created_at: string;
  updated_at: string;
  photo: string | null;
  source: ExpenseSource;
  status: ExpenseStatus;
  merchant: string;
  number: string;
  issue_date: string;
  currency: string;
  total: string;
  tax_total: string;
  note: string;
  extraction: string | null;
  remote_id: string | null;
  sync: SyncState;
  sync_error: string | null;
}

// A damaged copy must not hide the expense: the fields the user saw are in their columns.
function parseJson<T>(json: string | null): T | null {
  if (json === null) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

function fromRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    photo: row.photo,
    source: row.source,
    status: row.status,
    merchant: row.merchant,
    number: row.number,
    issueDate: row.issue_date,
    currency: row.currency,
    total: row.total,
    taxTotal: row.tax_total,
    note: row.note,
    extraction: parseJson<Extraction>(row.extraction),
    remoteId: row.remote_id,
    sync: row.sync,
    syncError: parseJson<SyncError>(row.sync_error),
  };
}

/** A random identifier: time first, so identifiers sort by creation, then 64 random bits. */
export function newId(now: Date = new Date()): string {
  const random = Array.from({ length: 4 }, () =>
    Math.floor(Math.random() * 0x10000)
      .toString(16)
      .padStart(4, '0'),
  ).join('');
  return `${now.getTime().toString(36)}-${random}`;
}

export interface NewExpense {
  id: string;
  photo: string | null;
  source: ExpenseSource;
  fields: ExpenseFields;
  extraction: Extraction | null;
  /** `upload` to have the API read it; `none` by default. */
  sync?: SyncState;
}

export async function insertExpense(db: Database, input: NewExpense, now = new Date()): Promise<Expense> {
  const at = now.toISOString();
  const f = input.fields;
  await db.runAsync(
    `INSERT INTO expenses (id, created_at, updated_at, photo, source, status, merchant, number,
       issue_date, currency, total, tax_total, note, extraction, sync)
     VALUES (?, ?, ?, ?, ?, 'review', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      at,
      at,
      input.photo,
      input.source,
      f.merchant,
      f.number,
      f.issueDate,
      f.currency,
      f.total,
      f.taxTotal,
      f.note,
      input.extraction ? JSON.stringify(input.extraction) : null,
      input.sync ?? 'none',
    ],
  );
  const created = await getExpense(db, input.id);
  if (!created) throw new Error(`expense ${input.id} was not saved`);
  return created;
}

/** Newest first. */
export async function listExpenses(db: Database): Promise<Expense[]> {
  const rows = await db.getAllAsync<ExpenseRow>(
    'SELECT * FROM expenses ORDER BY created_at DESC, id DESC',
    [],
  );
  return rows.map(fromRow);
}

export async function getExpense(db: Database, id: string): Promise<Expense | null> {
  const row = await db.getFirstAsync<ExpenseRow>('SELECT * FROM expenses WHERE id = ?', [id]);
  return row ? fromRow(row) : null;
}

/**
 * Saves the user's corrections; the extraction is kept as it was read, for comparison.
 * `updated_at` records the user's last change only: sync never moves it.
 */
export async function updateExpense(
  db: Database,
  id: string,
  fields: ExpenseFields,
  status: ExpenseStatus,
  now = new Date(),
): Promise<void> {
  await db.runAsync(
    `UPDATE expenses SET merchant = ?, number = ?, issue_date = ?, currency = ?, total = ?,
       tax_total = ?, note = ?, status = ?, updated_at = ?, sync_error = NULL
     WHERE id = ?`,
    [
      fields.merchant.trim(),
      fields.number.trim(),
      fields.issueDate,
      fields.currency,
      fields.total,
      fields.taxTotal,
      fields.note.trim(),
      status,
      now.toISOString(),
      id,
    ],
  );
}

/** The receipts sync has work for: to send, or followed on the server. Oldest first. */
export async function listToSync(db: Database): Promise<Expense[]> {
  const rows = await db.getAllAsync<ExpenseRow>(
    "SELECT * FROM expenses WHERE sync IN ('upload', 'remote') ORDER BY created_at, id",
    [],
  );
  return rows.map(fromRow);
}

/** What a sync learned about one receipt. Fields left out keep their value. */
export interface SyncUpdate {
  sync: SyncState;
  syncError: SyncError | null;
  remoteId?: string;
  extraction?: Extraction;
  /** Fields read by the server; each is written only where the receipt's is still empty. */
  fields?: ExpenseFields;
  /** Back to `review` when the server refused the user's answer. */
  status?: ExpenseStatus;
  /**
   * The `updated_at` the answer was built from: `status` and `syncError` are written only if
   * the user has not saved since, so a refusal never overrides a newer save.
   */
  answeredAt?: string;
}

export async function applySync(db: Database, id: string, update: SyncUpdate): Promise<void> {
  const sets = ['sync = ?'];
  const params: SqlValue[] = [update.sync];
  const error = update.syncError ? JSON.stringify(update.syncError) : null;
  if (update.answeredAt === undefined) {
    sets.push('sync_error = ?');
    params.push(error);
  }
  if (update.remoteId !== undefined) {
    sets.push('remote_id = ?');
    params.push(update.remoteId);
  }
  if (update.extraction !== undefined) {
    sets.push('extraction = ?');
    params.push(JSON.stringify(update.extraction));
  }
  if (update.status !== undefined && update.answeredAt === undefined) {
    sets.push('status = ?');
    params.push(update.status);
  }
  await db.runAsync(`UPDATE expenses SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  if (update.answeredAt !== undefined) {
    await db.runAsync(
      `UPDATE expenses SET sync_error = ?, status = COALESCE(?, status) WHERE id = ? AND updated_at = ?`,
      [error, update.status ?? null, id, update.answeredAt],
    );
  }
  const f = update.fields;
  if (f) {
    // Field by field, and in SQL rather than in the caller, since the user may save between
    // the read and this write: only what is still empty takes the server's reading. The
    // currency goes with the amount it qualifies, when the server read one.
    await db.runAsync(
      `UPDATE expenses SET
         merchant = CASE WHEN merchant = '' THEN ? ELSE merchant END,
         number = CASE WHEN number = '' THEN ? ELSE number END,
         issue_date = CASE WHEN issue_date = '' THEN ? ELSE issue_date END,
         currency = CASE WHEN total = '' AND ? <> '' THEN ? ELSE currency END,
         total = CASE WHEN total = '' THEN ? ELSE total END,
         tax_total = CASE WHEN tax_total = '' THEN ? ELSE tax_total END
       WHERE id = ? AND status = 'review'`,
      [f.merchant, f.number, f.issueDate, f.total, f.currency, f.total, f.taxTotal, id],
    );
  }
}

export async function deleteExpense(db: Database, id: string): Promise<void> {
  await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
}

export async function countExpenses(db: Database): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM expenses', []);
  return row?.n ?? 0;
}
