/**
 * @jest-environment node
 */
import { migrate } from '../db/database';
import { getExpense, insertExpense, listToSync, updateExpense } from '../db/expenses';
import { setDemoMode } from '../db/settings';
import { fieldsFromExtraction, shownStatus, type Expense, type ExpenseFields } from '../domain/expense';
import { addSampleExpense } from '../expenses/actions';
import { expensesToCsv } from '../export/csv';
import { ApiError, NetworkError, type ExtractionApi, type ReviewAnswer } from '../extraction/api';
import { RECORDED } from '../extraction/demo';
import type { Extraction } from '../extraction/types';
import { allowResend, isMoving, isSettled, reviewAnswer, syncAll, syncExpense } from '../sync/sync';
import { memoryDatabase } from '../testing/sqljs';

jest.mock('../storage/photos', () => ({
  keepPhoto: async (_uri: string, id: string) => `receipts/${id}.jpg`,
  deletePhoto: () => undefined,
  samplePhotoPath: (name: string) => `sample:${name}`,
}));

const fileUri = (path: string) => `file:///doc/${path}`;
const INV_088 = RECORDED.find((r) => r.datasetId === 'INV-088')!.extraction;

/** What the server returns for INV-088 once read: the ground truth, sent for review. */
function read(status: Extraction['status'] = 'review', extra: Partial<Extraction> = {}): Extraction {
  return { ...structuredClone(INV_088), id: 'r1', status, provider: 'local', model: 'qwen4', ...extra };
}

/** A server that answers from a script, and records what it was asked. */
function fakeApi(script: Partial<Record<keyof ExtractionApi, (...args: never[]) => unknown>> = {}) {
  const calls: { name: string; args: unknown[] }[] = [];
  const handler = (name: keyof ExtractionApi) =>
    jest.fn(async (...args: unknown[]) => {
      calls.push({ name, args });
      const answer = script[name];
      if (!answer) throw new Error(`unexpected ${name}`);
      return (answer as (...a: unknown[]) => unknown)(...args);
    });
  const api = {
    // Asked before every send, so not counted in `calls`.
    health: script.health ?? (async () => ({ dataset: '1.1.0' })),
    extractPhoto: handler('extractPhoto'),
    extractDataset: handler('extractDataset'),
    get: handler('get'),
    review: handler('review'),
    facturxUrl: () => null,
  } as unknown as ExtractionApi;
  return { api, calls };
}

async function apiModeDb() {
  const db = await memoryDatabase();
  await migrate(db);
  await setDemoMode(db, false);
  return db;
}

/** INV-088 is the second sample: add two and keep the second. */
async function sample088(db: Awaited<ReturnType<typeof apiModeDb>>): Promise<Expense> {
  await addSampleExpense(db);
  const expense = await addSampleExpense(db);
  expect(expense).toMatchObject({ sync: 'upload', merchant: '', extraction: null, photo: 'sample:INV-088.jpg' });
  return expense;
}

const confirmAs = (db: Awaited<ReturnType<typeof apiModeDb>>, id: string, fields: ExpenseFields) =>
  updateExpense(db, id, fields, 'confirmed', new Date(Date.now() + 1000));

describe('sending a receipt', () => {
  it('has the server read a sample from its dataset, then fills the fields it read', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api, calls } = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => read() });

    await syncExpense(db, api, expense, fileUri);
    expect(calls).toEqual([{ name: 'extractDataset', args: ['INV-088'] }]);
    const sent = (await getExpense(db, expense.id))!;
    expect(sent).toMatchObject({ sync: 'remote', remoteId: 'r1', merchant: '', syncError: null });
    expect(isMoving(sent)).toBe(true);

    await syncExpense(db, api, sent, fileUri);
    const filled = (await getExpense(db, expense.id))!;
    expect(filled).toMatchObject({ sync: 'remote', merchant: 'Cabinet Termanon SA', total: '157.17', status: 'review' });
    expect(filled.extraction).toMatchObject({ status: 'review', model: 'qwen4' });
    expect(isMoving(filled)).toBe(false);
  });

  it('uploads a camera photo from its file', async () => {
    const db = await apiModeDb();
    const expense = await insertExpense(db, {
      id: 'cam',
      photo: 'receipts/cam.jpg',
      source: 'camera',
      fields: fieldsFromExtraction(read()),
      extraction: null,
      sync: 'upload',
    });
    const { api, calls } = fakeApi({ extractPhoto: () => read('queued', { fields: null }) });
    await syncExpense(db, api, expense, fileUri);
    expect(calls).toEqual([{ name: 'extractPhoto', args: ['file:///doc/receipts/cam.jpg'] }]);
  });

  it('never overwrites fields the user saved', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api } = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => read('generated') });
    await syncExpense(db, api, expense, fileUri);
    await updateExpense(
      db,
      expense.id,
      { merchant: 'Typed by hand', number: '', issueDate: '', currency: 'EUR', total: '', taxTotal: '', note: '' },
      'review',
      new Date(Date.now() + 1000),
    );
    await syncExpense(db, api, expense, fileUri);
    // The fields left empty take what the server read.
    expect(await getExpense(db, expense.id)).toMatchObject({ merchant: 'Typed by hand', total: '157.17', sync: 'done' });
  });

  it('keeps the currency the user saved when the server read no total either', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const noTotal = read('review');
    noTotal.fields!.totals.grand_total = '';
    const { api } = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => noTotal });
    await syncExpense(db, api, expense, fileUri);
    await updateExpense(
      db,
      expense.id,
      { merchant: '', number: '', issueDate: '', currency: 'USD', total: '', taxTotal: '', note: '' },
      'review',
      new Date(Date.now() + 1000),
    );
    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ currency: 'USD', total: '', merchant: 'Cabinet Termanon SA' });
  });

  it('sends a receipt once, however many syncs ask at the same time', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api, calls } = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => read('queued', { fields: null }) });
    await Promise.all([syncExpense(db, api, expense, fileUri), syncExpense(db, api, expense, fileUri), syncAll(db, api, fileUri)]);
    // A stale copy, still marked to send, must not send it again either.
    await syncExpense(db, api, expense, fileUri);
    expect(calls.filter((c) => c.args[0] === 'INV-088')).toHaveLength(1);
  });

  it('runs one more pass when asked during one, shared by every call made meanwhile', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { api, calls } = fakeApi({
      extractDataset: async () => {
        await gate;
        return read('queued', { fields: null });
      },
      get: () => read('queued', { fields: null }),
    });
    const first = syncExpense(db, api, expense, fileUri);
    const more = [syncExpense(db, api, expense, fileUri), syncExpense(db, api, expense, fileUri)];
    expect(more[0]).toBe(more[1]);
    release();
    await Promise.all([first, ...more]);
    expect(calls.map((c) => c.name)).toEqual(['extractDataset', 'get']);
  });

  it('runs a full pass after a partial one when every receipt is asked for', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api, calls } = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => read('queued', { fields: null }) });
    const partial = syncAll(db, api, fileUri, () => false);
    expect(syncAll(db, api, fileUri, () => false)).toBe(partial);
    await syncAll(db, api, fileUri);
    // Both samples, after the partial pass that sent none.
    expect(calls.map((c) => c.args[0]).sort()).toEqual(['INV-003', 'INV-088']);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'remote' });
  });

  it('keeps a receipt to send when the server cannot be reached, and sends it later', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const offline = fakeApi({
      extractDataset: () => {
        throw new NetworkError('Network request failed');
      },
    });
    await syncExpense(db, offline.api, expense, fileUri);
    const waiting = (await getExpense(db, expense.id))!;
    expect(waiting).toMatchObject({ sync: 'upload', syncError: { kind: 'network' } });
    expect(isMoving(waiting)).toBe(false);
    expect((await listToSync(db)).map((e) => e.id)).toContain(expense.id);

    const online = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => read('queued', { fields: null }) });
    await syncAll(db, online.api, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'remote', syncError: null });
  });

  it('treats a server error as worth retrying, and a refusal at sending as final', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const down = fakeApi({
      extractDataset: () => {
        throw new ApiError(503, '');
      },
    });
    await syncExpense(db, down.api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'upload', syncError: { kind: 'network' } });

    for (const status of [408, 429]) {
      const busy = fakeApi({
        extractDataset: () => {
          throw new ApiError(status, 'try later');
        },
      });
      await syncExpense(db, busy.api, expense, fileUri);
      expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'upload', syncError: { kind: 'network' } });
    }

    const refuses = fakeApi({
      extractDataset: () => {
        throw new ApiError(404, 'no invoice INV-088');
      },
    });
    await syncExpense(db, refuses.api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({
      sync: 'none',
      syncError: { kind: 'refused', detail: 'no invoice INV-088' },
    });
  });

  it('never sends again on its own a photo whose send had no answer in time', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const slow = fakeApi({
      extractDataset: () => {
        throw new NetworkError('Aborted', true);
      },
    });
    await syncExpense(db, slow.api, expense, fileUri);
    const unsure = (await getExpense(db, expense.id))!;
    expect(unsure).toMatchObject({ sync: 'upload', syncError: { kind: 'unsure' } });
    expect(isMoving(unsure)).toBe(false);

    const online = fakeApi({ extractDataset: () => read('queued', { fields: null }), get: () => read('queued', { fields: null }) });
    await syncExpense(db, online.api, expense, fileUri);
    expect(online.calls.filter((c) => c.args[0] === 'INV-088')).toEqual([]);

    await allowResend(db, unsure);
    await syncExpense(db, online.api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'remote', remoteId: 'r1', syncError: null });
  });

  it.each([
    ['does not answer', new NetworkError(new Error('timeout'), true)],
    ['answers that the page does not exist', new ApiError(404, 'Not Found')],
    ['is not an invoice-to-facturx server', new ApiError(200, 'not an invoice-to-facturx server')],
  ])('sends nothing to a server that %s, and sends at the next sync', async (_, error) => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const silent = fakeApi({
      health: () => {
        throw error;
      },
    });
    await syncExpense(db, silent.api, expense, fileUri);
    expect(silent.calls).toEqual([]);
    const waiting = (await getExpense(db, expense.id))!;
    expect(waiting).toMatchObject({ sync: 'upload', syncError: { kind: 'network' } });

    const online = fakeApi({ extractDataset: () => read('queued', { fields: null }) });
    await syncAll(db, online.api, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'remote', remoteId: 'r1', syncError: null });
  });

  it('stores an answer outside the contract on the receipt, and syncs the others', async () => {
    const db = await apiModeDb();
    const first = await addSampleExpense(db);
    const second = await addSampleExpense(db);
    const { api } = fakeApi({
      extractDataset: (datasetId: never) => {
        if (datasetId === 'INV-003') throw new Error('abc: unknown status');
        return read('queued', { fields: null });
      },
    });
    await syncAll(db, api, fileUri);
    expect(await getExpense(db, first.id)).toMatchObject({ sync: 'none', syncError: { kind: 'refused', detail: 'abc: unknown status' } });
    expect(await getExpense(db, second.id)).toMatchObject({ sync: 'remote', remoteId: 'r1' });
  });

  it('stops following a receipt once the platform closes it', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const cashed = { code: '212', name: 'Cashed', at: '2026-12-21T10:00:00+01:00' };
    const { api } = fakeApi({ extractDataset: () => read('submitted', { pa_status: cashed }) });
    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'done' });
    expect((await listToSync(db)).map((e) => e.id)).not.toContain(expense.id);
  });
});

describe('answering a review', () => {
  async function readForReview() {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api } = fakeApi({ extractDataset: () => read() });
    await syncExpense(db, api, expense, fileUri);
    return { db, expense: (await getExpense(db, expense.id))! };
  }

  it('approves when the user confirms what the server read', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, { ...expense, note: 'Lunch with a client' });
    const answers: ReviewAnswer[] = [];
    const { api } = fakeApi({
      get: () => read(),
      review: (_id: never, answer: never) => {
        answers.push(answer);
        return read('generating');
      },
    });
    await syncExpense(db, api, expense, fileUri);
    expect(answers).toEqual([{ action: 'approve', reviewer: 'expense-capture app', note: 'Lunch with a client' }]);
    expect(await getExpense(db, expense.id)).toMatchObject({ status: 'confirmed', sync: 'remote', extraction: { status: 'generating' } });
  });

  it("corrects the whole invoice with the user's fields", async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, { ...expense, merchant: 'Cabinet Termanon', number: '2026/0682-B' });
    const answer = reviewAnswer((await getExpense(db, expense.id))!)!;
    expect(answer.action).toBe('correct');
    expect(answer.fields).toMatchObject({ number: '2026/0682-B', seller: { name: 'Cabinet Termanon', siren: INV_088.fields!.seller.siren } });
    expect(answer.fields!.lines).toEqual(INV_088.fields!.lines);
  });

  it('moves the amount due with the total when no deposit was paid', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, { ...expense, total: '57.17' });
    const answer = reviewAnswer((await getExpense(db, expense.id))!)!;
    expect(answer.fields!.totals).toMatchObject({ grand_total: '57.17', amount_due: '57.17', tax_total: '8.19' });
  });

  it('leaves the VAT the server read when the user empties it, and keeps the note within the limit', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, { ...expense, taxTotal: '', note: 'x'.repeat(1200) });
    const answer = reviewAnswer((await getExpense(db, expense.id))!)!;
    expect(answer.action).toBe('approve');
    expect(answer.note).toHaveLength(1000);

    await confirmAs(db, expense.id, { ...expense, note: `${'x'.repeat(999)}🧾` });
    expect(Array.from(reviewAnswer((await getExpense(db, expense.id))!)!.note!)).toHaveLength(1000);

    await confirmAs(db, expense.id, { ...expense, taxTotal: '', merchant: 'Cabinet Termanon' });
    const correction = reviewAnswer((await getExpense(db, expense.id))!)!;
    expect(correction.fields!.totals.tax_total).toBe('8.19');
  });

  it('corrects a currency the server read but the app could not show', async () => {
    const { db, expense } = await readForReview();
    const extraction = read('review');
    extraction.fields!.currency = '$';
    await confirmAs(db, expense.id, expense);
    const answer = reviewAnswer({ ...(await getExpense(db, expense.id))!, extraction })!;
    expect(answer.action).toBe('correct');
    expect(answer.fields!.currency).toBe('EUR');
  });

  it('keeps the confirmation when the server is too busy to take the answer', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, expense);
    const { api } = fakeApi({
      get: () => read(),
      review: () => {
        throw new ApiError(429, 'slow down');
      },
    });
    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ status: 'confirmed', syncError: { kind: 'network' } });
  });

  it('sends nothing before the user confirms, or for a receipt not in review', async () => {
    const { db, expense } = await readForReview();
    expect(reviewAnswer(expense)).toBeNull();
    await confirmAs(db, expense.id, expense);
    const confirmed = (await getExpense(db, expense.id))!;
    expect(reviewAnswer({ ...confirmed, extraction: read('submitted') })).toBeNull();
  });

  it("shows the server's refusal until the user saves the receipt again", async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, { ...expense, total: '57.17' });
    const { api } = fakeApi({
      get: () => read(),
      review: () => {
        throw new ApiError(422, '148.98 + 8.19 = 157.17, not 57.17');
      },
    });
    await syncExpense(db, api, expense, fileUri);
    const refused = { kind: 'refused', detail: '148.98 + 8.19 = 157.17, not 57.17' };
    expect(await getExpense(db, expense.id)).toMatchObject({ status: 'review', sync: 'remote', syncError: refused, total: '57.17' });

    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ syncError: refused });

    await updateExpense(db, expense.id, { ...expense, total: '157.17' }, 'review', new Date(Date.now() + 2000));
    expect(await getExpense(db, expense.id)).toMatchObject({ syncError: null });
  });

  it('keeps what the user saved while the answer was on its way', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, { ...expense, total: '57.17' });
    const { api } = fakeApi({
      get: () => read(),
      review: async () => {
        await updateExpense(db, expense.id, { ...expense, total: '157.17' }, 'confirmed', new Date(Date.now() + 5000));
        throw new ApiError(422, '148.98 + 8.19 = 157.17, not 57.17');
      },
    });
    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ status: 'confirmed', syncError: null, total: '157.17' });
  });

  it('takes the decision someone made first on the server', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, expense);
    let gets = 0;
    const { api } = fakeApi({
      get: () => (gets++ === 0 ? read() : read('rejected')),
      review: () => {
        throw new ApiError(409, 'not waiting for review');
      },
    });
    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'done', syncError: null, extraction: { status: 'rejected' } });
  });

  it('keeps following the receipt when the answer cannot be sent', async () => {
    const { db, expense } = await readForReview();
    await confirmAs(db, expense.id, expense);
    const { api } = fakeApi({
      get: () => read(),
      review: () => {
        throw new NetworkError('timeout');
      },
    });
    await syncExpense(db, api, expense, fileUri);
    expect(await getExpense(db, expense.id)).toMatchObject({ sync: 'remote', status: 'confirmed', syncError: { kind: 'network' } });
  });
});

describe('isMoving', () => {
  it('follows the platform until it closes the invoice, not a review waiting for a person', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const at = '2026-12-21T10:00:00+01:00';
    const remote = { ...expense, sync: 'remote' as const };
    expect(isMoving({ ...remote, extraction: read('submitted', { pa_status: { code: '205', name: 'Approved', at } }) })).toBe(true);
    expect(isMoving({ ...remote, extraction: read('review') })).toBe(false);
    expect(isMoving({ ...remote, sync: 'done', extraction: read('submitted') })).toBe(false);
  });
});

describe('isSettled', () => {
  it('waits for people and for the platform, not for what is over', () => {
    const at = '2026-12-21T10:00:00+01:00';
    expect(isSettled(read('review'))).toBe(false);
    expect(isSettled(read('submit_failed'))).toBe(false);
    expect(isSettled(read('submitted', { pa_status: { code: '205', name: 'Approved', at } }))).toBe(false);
    expect(isSettled(read('submitted', { pa_status: { code: '210', name: 'Refused', at } }))).toBe(true);
    expect(isSettled(read('generated'))).toBe(true);
    expect(isSettled(read('failed'))).toBe(true);
  });
});

describe('shownStatus', () => {
  it('shows a receipt the server accepted with no review as accepted, not as one to check', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api } = fakeApi({ extractDataset: () => read('generated') });
    await syncExpense(db, api, expense, fileUri);
    const synced = (await getExpense(db, expense.id))!;
    expect(synced.status).toBe('review');
    expect(shownStatus(synced)).toBe('accepted');
    expect(expensesToCsv([synced]).split('\r\n')[1]).toContain(',accepted,');
    // Still on its way, or refused on the server: nothing to call accepted.
    expect(shownStatus({ ...synced, extraction: read('review') })).toBe('review');
    expect(shownStatus({ ...synced, extraction: read('rejected') })).toBe('review');
    expect(shownStatus({ ...synced, extraction: read('submitted') })).toBe('accepted');
    expect(shownStatus({ ...synced, extraction: read('generating') })).toBe('review');
    const refused = { code: '210', name: 'Refused', at: '2026-12-21T10:00:00+01:00' };
    expect(shownStatus({ ...synced, extraction: read('submitted', { pa_status: refused }) })).toBe('review');
  });

  it('keeps it to check once a field differs from what the server accepted', async () => {
    const db = await apiModeDb();
    const expense = await sample088(db);
    const { api } = fakeApi({ extractDataset: () => read('generated') });
    await syncExpense(db, api, expense, fileUri);
    const synced = (await getExpense(db, expense.id))!;
    expect(shownStatus({ ...synced, total: '1.00' })).toBe('review');
    expect(shownStatus({ ...synced, status: 'confirmed' })).toBe('confirmed');
  });

  it('never calls a demo receipt accepted: its fields are the ground truth', () => {
    const demo = { ...fieldsFromExtraction(INV_088), status: 'review' as const, sync: 'none' as const, extraction: read('generated') };
    expect(shownStatus(demo as Expense)).toBe('review');
  });
});

