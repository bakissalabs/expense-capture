import type { Expense, ExpenseFields, ExpenseSource, ExpenseStatus } from '../domain/expense';
import type { Extraction } from '../extraction/types';
import type { Database } from './database';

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
}

function parseExtraction(json: string | null): Extraction | null {
  if (json === null) return null;
  try {
    return JSON.parse(json) as Extraction;
  } catch {
    // A damaged copy must not hide the expense: the fields the user saw are in their columns.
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
    extraction: parseExtraction(row.extraction),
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
}

export async function insertExpense(db: Database, input: NewExpense, now = new Date()): Promise<Expense> {
  const at = now.toISOString();
  const f = input.fields;
  await db.runAsync(
    `INSERT INTO expenses (id, created_at, updated_at, photo, source, status, merchant, number,
       issue_date, currency, total, tax_total, note, extraction)
     VALUES (?, ?, ?, ?, ?, 'review', ?, ?, ?, ?, ?, ?, ?, ?)`,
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

/** Saves the user's corrections; the extraction is kept as it was read, for comparison. */
export async function updateExpense(
  db: Database,
  id: string,
  fields: ExpenseFields,
  status: ExpenseStatus,
  now = new Date(),
): Promise<void> {
  await db.runAsync(
    `UPDATE expenses SET merchant = ?, number = ?, issue_date = ?, currency = ?, total = ?,
       tax_total = ?, note = ?, status = ?, updated_at = ?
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

export async function deleteExpense(db: Database, id: string): Promise<void> {
  await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
}

export async function countExpenses(db: Database): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM expenses', []);
  return row?.n ?? 0;
}
