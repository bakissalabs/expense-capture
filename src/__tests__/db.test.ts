/**
 * @jest-environment node
 */
import { migrate, MIGRATIONS } from '../db/database';
import { countExpenses, deleteExpense, getExpense, insertExpense, listExpenses, newId, updateExpense } from '../db/expenses';
import { getApiUrl, getDemoMode, setApiUrl, setDemoMode } from '../db/settings';
import { emptyFields, fieldsFromExtraction } from '../domain/expense';
import { RECORDED } from '../extraction/demo';
import { memoryDatabase } from '../testing/sqljs';

async function freshDb() {
  const db = await memoryDatabase();
  await migrate(db);
  return db;
}

describe('migrations', () => {
  it('runs once and records the schema version', async () => {
    const db = await freshDb();
    await migrate(db);
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
    expect(row?.user_version).toBe(MIGRATIONS.length);
  });

  it('upgrades a database of the first version, keeping its receipts out of sync', async () => {
    const db = await memoryDatabase();
    await db.execAsync(`${MIGRATIONS[0]}; PRAGMA user_version = 1;`);
    await db.runAsync(
      `INSERT INTO expenses (id, created_at, updated_at, source, status) VALUES ('old', '2026-12-01', '2026-12-01', 'camera', 'review')`,
      [],
    );
    await migrate(db);
    expect(await getExpense(db, 'old')).toMatchObject({ sync: 'none', remoteId: null, syncError: null });
  });

  it('refuses a database from a newer app', async () => {
    const db = await memoryDatabase();
    await db.execAsync(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    await expect(migrate(db)).rejects.toThrow('newer than this app');
  });
});

describe('expenses', () => {
  it('saves, lists newest first, corrects and deletes', async () => {
    const db = await freshDb();
    const recorded = RECORDED[0]!.extraction;
    const first = await insertExpense(
      db,
      { id: 'a', photo: 'receipts/a.jpg', source: 'sample', fields: fieldsFromExtraction(recorded), extraction: recorded },
      new Date('2026-12-20T10:00:00Z'),
    );
    expect(first).toMatchObject({ status: 'review', merchant: recorded.fields!.seller.name, extraction: recorded });

    await insertExpense(
      db,
      { id: 'b', photo: null, source: 'camera', fields: emptyFields(), extraction: null },
      new Date('2026-12-21T10:00:00Z'),
    );
    expect((await listExpenses(db)).map((e) => e.id)).toEqual(['b', 'a']);
    expect(await countExpenses(db)).toBe(2);

    await updateExpense(
      db,
      'b',
      { ...emptyFields(), merchant: '  Café du Port ', issueDate: '2026-12-21', total: '12.50' },
      'confirmed',
    );
    expect(await getExpense(db, 'b')).toMatchObject({ merchant: 'Café du Port', total: '12.50', status: 'confirmed', extraction: null });

    await deleteExpense(db, 'a');
    expect(await getExpense(db, 'a')).toBeNull();
  });

  it('keeps an expense readable when its stored extraction is damaged', async () => {
    const db = await freshDb();
    await insertExpense(db, { id: 'x', photo: null, source: 'camera', fields: emptyFields(), extraction: null });
    await db.runAsync("UPDATE expenses SET extraction = '{oops' WHERE id = 'x'", []);
    expect((await getExpense(db, 'x'))?.extraction).toBeNull();
  });

  it('rejects an unknown status', async () => {
    const db = await freshDb();
    await insertExpense(db, { id: 'x', photo: null, source: 'camera', fields: emptyFields(), extraction: null });
    await expect(updateExpense(db, 'x', emptyFields(), 'done' as never)).rejects.toThrow(/CHECK/);
  });

  it('makes identifiers that sort by creation time', () => {
    const early = newId(new Date('2026-01-01T00:00:00Z'));
    const late = newId(new Date('2026-12-01T00:00:00Z'));
    expect(early < late).toBe(true);
    expect(newId()).not.toBe(newId());
  });
});

describe('settings', () => {
  it('has demo mode on until turned off', async () => {
    const db = await freshDb();
    expect(await getDemoMode(db)).toBe(true);
    await setDemoMode(db, false);
    expect(await getDemoMode(db)).toBe(false);
    await setDemoMode(db, true);
    expect(await getDemoMode(db)).toBe(true);
  });
});

describe('API address', () => {
  it('defaults to the machine running the simulator, then keeps what the user set', async () => {
    const db = await freshDb();
    expect(await getApiUrl(db, 'ios')).toBe('http://localhost:8000');
    expect(await getApiUrl(db, 'android')).toBe('http://10.0.2.2:8000');
    await setApiUrl(db, 'http://192.168.1.20:8000');
    await setApiUrl(db, 'http://192.168.1.21:8000');
    expect(await getApiUrl(db, 'android')).toBe('http://192.168.1.21:8000');
  });
});
