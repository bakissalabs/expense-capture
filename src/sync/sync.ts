import type { Database } from '../db/database';
import { applySync, getExpense, listToSync, type SyncUpdate } from '../db/expenses';
import { fieldsFromExtraction, type Expense, type SyncError } from '../domain/expense';
import { ApiError, NetworkError, type ExtractionApi, type ReviewAnswer } from '../extraction/api';
import { recordedByPhoto } from '../extraction/demo';
import type { ExtractedInvoice, Extraction, ExtractionStatus } from '../extraction/types';
import { samplePhotoName } from '../storage/samples';

/** How the app signs its answers in the extraction's journal on the server. */
export const REVIEWER = 'expense-capture app';

// XP Z12-013 lifecycle codes after which nothing more happens: refused, cashed, rejected.
const FINAL_PA_CODES = new Set(['210', '212', '213']);
const MOVING: readonly ExtractionStatus[] = ['queued', 'extracting', 'generating', 'submitting'];

/**
 * Nothing more will happen on the server without someone acting: failed, rejected, generated
 * with no platform to send it to, or sent and closed by the platform. `review` and
 * `submit_failed` wait for a person, who may act from the server's own front: they are
 * followed.
 */
export function isSettled(extraction: Extraction): boolean {
  switch (extraction.status) {
    case 'failed':
    case 'rejected':
    case 'generated':
      return true;
    case 'submitted':
      return extraction.pa_status != null && FINAL_PA_CODES.has(extraction.pa_status.code);
    default:
      return false;
  }
}

/**
 * The server is still reading or sending the receipt, or the platform is still moving it
 * through its lifecycle: worth asking again in a few seconds while it is on screen.
 */
export function isMoving(expense: Expense): boolean {
  if (expense.sync === 'upload') return expense.syncError === null;
  const extraction = expense.extraction;
  if (expense.sync !== 'remote' || !extraction) return false;
  return MOVING.includes(extraction.status) || (extraction.status === 'submitted' && !isSettled(extraction));
}

/** The longest note the API takes. */
export const NOTE_MAX = 1000;

/**
 * The answer to send for an extraction waiting for review, once the user has confirmed the
 * receipt: an approval when they changed nothing the server reads, otherwise a correction of
 * the whole invoice with their fields in it. The server runs its checks on a correction and
 * refuses one that fails them.
 */
export function reviewAnswer(expense: Expense): ReviewAnswer | null {
  const extraction = expense.extraction;
  if (expense.status !== 'confirmed' || extraction?.status !== 'review' || !extraction.fields) return null;
  const read = fieldsFromExtraction(extraction);
  // The note field stops at NOTE_MAX; a note saved before that limit is cut on whole
  // characters, never inside an emoji.
  const note = Array.from(expense.note).slice(0, NOTE_MAX).join('');
  const same =
    expense.merchant === read.merchant &&
    expense.number === read.number &&
    expense.issueDate === read.issueDate &&
    // The raw reading: a code the app could not use was shown as EUR, which corrects it.
    expense.currency === extraction.fields.currency &&
    expense.total === read.total &&
    (expense.taxTotal === read.taxTotal || expense.taxTotal === '');
  if (same) return { action: 'approve', reviewer: REVIEWER, note };
  // JSON, not structuredClone: Hermes has no structuredClone.
  const invoice = JSON.parse(JSON.stringify(extraction.fields)) as ExtractedInvoice;
  invoice.seller.name = expense.merchant;
  invoice.number = expense.number;
  invoice.issue_date = expense.issueDate;
  invoice.currency = expense.currency;
  // The amount due follows the total when they were the same: no deposit was paid.
  if (invoice.totals.amount_due === invoice.totals.grand_total) invoice.totals.amount_due = expense.total;
  invoice.totals.grand_total = expense.total;
  // An empty VAT field says nothing about the invoice's VAT: the server keeps what it read.
  if (expense.taxTotal !== '') invoice.totals.tax_total = expense.taxTotal;
  return { action: 'correct', reviewer: REVIEWER, fields: invoice, note };
}

/** Turns a file path stored for a receipt into a URI the upload can read. */
export type FileUri = (storedPath: string) => string;

/**
 * A server error, a timeout or a rate limit says nothing about the receipt: tried again later,
 * like with no network.
 */
const retryable = (error: ApiError) => error.status >= 500 || error.status === 408 || error.status === 429;

function failure(error: unknown): SyncError {
  if (error instanceof NetworkError) return { kind: 'network' };
  if (error instanceof ApiError) return retryable(error) ? { kind: 'network' } : { kind: 'refused', detail: error.detail };
  // An answer that is not what the contract says, a photo gone from disk: stored on the
  // receipt like a refusal, so one bad receipt never stops the others.
  return { kind: 'refused', detail: error instanceof Error ? error.message : String(error) };
}

async function send(api: ExtractionApi, expense: Expense, fileUri: FileUri): Promise<Extraction> {
  const name = expense.photo ? samplePhotoName(expense.photo) : null;
  const sample = name ? recordedByPhoto(name) : undefined;
  // A demo receipt is an invoice of the server's dataset: it reads it from its full photo.
  if (sample) return api.extractDataset(sample.datasetId);
  // No detail: the receipt shows its own message, in the user's language, which does not say
  // who refused it.
  if (!expense.photo || name) throw new ApiError(422, '');
  return api.extractPhoto(fileUri(expense.photo));
}

async function sync(db: Database, api: ExtractionApi, id: string, fileUri: FileUri): Promise<void> {
  // Read here, under the lock: a caller's copy may predate a send that already went out.
  const expense = await getExpense(db, id);
  if (!expense) return;
  let update: SyncUpdate;
  let state = expense.sync;
  // Sent again only once the user has checked the server does not have it.
  if (state === 'upload' && expense.syncError?.kind === 'unsure') return;
  try {
    let extraction: Extraction;
    if (state === 'upload') {
      try {
        extraction = await send(api, expense, fileUri);
      } catch (error) {
        if (error instanceof NetworkError && error.timedOut) {
          await applySync(db, expense.id, { sync: 'upload', syncError: { kind: 'unsure' } });
          return;
        }
        throw error;
      }
      // Stored at once: sending it again would make a second extraction on the server.
      await applySync(db, expense.id, { sync: 'remote', syncError: null, remoteId: extraction.id, extraction });
      state = 'remote';
    } else if (expense.remoteId) {
      extraction = await api.get(expense.remoteId);
    } else {
      return;
    }
    // Read again: the user may have confirmed the receipt while the request was out.
    const current = (await getExpense(db, expense.id)) ?? expense;
    // A refused answer stays shown until the user saves the receipt again.
    let syncError: SyncError | null =
      current.syncError?.kind === 'refused' && extraction.status === 'review' ? current.syncError : null;
    let status: Expense['status'] | undefined;
    const answer = reviewAnswer({ ...current, extraction });
    if (answer) {
      try {
        extraction = await api.review(extraction.id, answer);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          // Someone answered first, on the server's own front: take what they decided.
          extraction = await api.get(extraction.id);
        } else if (error instanceof ApiError && !retryable(error)) {
          // Refused: the user must look at the receipt again.
          syncError = { kind: 'refused', detail: error.detail };
          status = 'review';
        } else {
          throw error;
        }
      }
    }
    update = {
      sync: isSettled(extraction) ? 'done' : 'remote',
      syncError,
      extraction,
      status,
      fields: extraction.fields ? fieldsFromExtraction(extraction) : undefined,
      answeredAt: current.updatedAt,
    };
  } catch (error) {
    const reason = failure(error);
    const nothingToFollow =
      reason.kind === 'refused' && (state === 'upload' || (error instanceof ApiError && error.status === 404));
    // Refused at sending, or gone from the server: the receipt stays here, to fill in by hand.
    update = { sync: nothingToFollow ? 'none' : state, syncError: reason };
  }
  await applySync(db, expense.id, update);
}

const inFlight = new Map<string, Promise<void>>();
const again = new Map<string, Promise<void>>();

/**
 * Moves one receipt forward: sends it, or reads where it stands on the server, fills the
 * fields still empty while it waits for review, and sends the user's answer to a review. Never
 * throws for the server's sake: what went wrong is stored on the receipt. A receipt already
 * being synced is not sent a second time: the call waits for the first one.
 */
export function syncExpense(db: Database, api: ExtractionApi, expense: Expense, fileUri: FileUri): Promise<void> {
  const id = expense.id;
  const start = (): Promise<void> => {
    const run = sync(db, api, id, fileUri).finally(() => inFlight.delete(id));
    inFlight.set(id, run);
    return run;
  };
  const pending = inFlight.get(id);
  if (!pending) return start();
  // The pass under way may have read the receipt before the change that asks for this one
  // (a confirmation): one more pass follows it, shared by every call made meanwhile.
  let next = again.get(id);
  if (!next) {
    next = pending
      .catch(() => undefined)
      .then(() => {
        again.delete(id);
        // A call made between the end of that pass and now may have started one already.
        return inFlight.get(id) ?? start();
      });
    again.set(id, next);
  }
  return next;
}

let running: { pass: Promise<void>; full: boolean } | null = null;
let fullAfter: Promise<void> | null = null;

/**
 * Syncs every receipt that has something to send or to follow, or only those `only` keeps,
 * one at a time. A second call while one runs waits for it instead of sending the same
 * receipts twice; one that asks for every receipt while a partial pass runs gets a full pass
 * after it.
 */
export function syncAll(
  db: Database,
  api: ExtractionApi,
  fileUri: FileUri,
  only?: (expense: Expense) => boolean,
): Promise<void> {
  if (running && (running.full || only)) return running.pass;
  if (running) {
    fullAfter ??= running.pass.then(() => {
      fullAfter = null;
      return syncAll(db, api, fileUri);
    });
    return fullAfter;
  }
  const pass = (async () => {
    try {
      const expenses = await listToSync(db);
      for (const expense of only ? expenses.filter(only) : expenses) {
        // Storing the outcome failed too (the database): log it and go on with the others.
        await syncExpense(db, api, expense, fileUri).catch((error: unknown) => console.warn(error));
      }
    } finally {
      running = null;
    }
  })();
  running = { pass, full: !only };
  return pass;
}

/** The user checked the server: a photo whose send had no answer may go out again. */
export async function allowResend(db: Database, expense: Expense): Promise<void> {
  if (expense.sync === 'upload' && expense.syncError?.kind === 'unsure') {
    await applySync(db, expense.id, { sync: 'upload', syncError: null });
  }
}
