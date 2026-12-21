import type { Extraction, ExtractionStatus } from '../extraction/types';
import { isIsoDate } from './dates';
import { isAmount } from './money';

/**
 * `review`: the fields come from an extraction, or are still empty, and nobody has checked
 * them yet. `confirmed`: the user has checked and saved them.
 */
export type ExpenseStatus = 'review' | 'confirmed';

/** Where the photo came from: the camera, or one of the bundled demo receipts. */
export type ExpenseSource = 'camera' | 'sample';

/**
 * Where the receipt stands with the extraction API. `none`: never sent (demo mode, or typed by
 * hand). `upload`: waiting to be sent. `remote`: on the server, followed until it settles.
 * `done`: settled on the server, nothing left to follow.
 */
export type SyncState = 'none' | 'upload' | 'remote' | 'done';

/** Why the last sync of a receipt did not go through. */
export type SyncError =
  /** No answer from the server: retried on the next sync. */
  | { kind: 'network' }
  /**
   * The photo went out but no answer came in time: the server may have it already. Not sent
   * again until the user says so, since each send makes an invoice on the server.
   */
  | { kind: 'unsure' }
  /** The server refused, with its reason (in English, as the API words it). */
  | { kind: 'refused'; detail: string };

export interface Expense {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Path of the photo relative to the app's document directory, which moves between installs. */
  photo: string | null;
  source: ExpenseSource;
  status: ExpenseStatus;
  merchant: string;
  number: string;
  /** ISO date, or empty while unknown. */
  issueDate: string;
  currency: string;
  /** Normalized amount (`12.50`), or empty while unknown. */
  total: string;
  taxTotal: string;
  note: string;
  /** The extraction the fields were filled from, kept as returned; null when typed by hand. */
  extraction: Extraction | null;
  /** The extraction's identifier on the server, once sent. */
  remoteId: string | null;
  sync: SyncState;
  syncError: SyncError | null;
}

/** The fields the user can correct. */
export type ExpenseFields = Pick<
  Expense,
  'merchant' | 'number' | 'issueDate' | 'currency' | 'total' | 'taxTotal' | 'note'
>;

export type FieldError = 'required' | 'amount' | 'date' | 'currency' | 'taxAboveTotal';

/** Checks fields before they are confirmed; an empty result means they can be saved. */
export function validateFields(fields: ExpenseFields): Partial<Record<keyof ExpenseFields, FieldError>> {
  const errors: Partial<Record<keyof ExpenseFields, FieldError>> = {};
  if (fields.merchant.trim() === '') errors.merchant = 'required';
  if (fields.issueDate === '') errors.issueDate = 'required';
  else if (!isIsoDate(fields.issueDate)) errors.issueDate = 'date';
  if (!/^[A-Z]{3}$/.test(fields.currency)) errors.currency = 'currency';
  if (fields.total === '') errors.total = 'required';
  else if (!isAmount(fields.total)) errors.total = 'amount';
  if (fields.taxTotal !== '') {
    if (!isAmount(fields.taxTotal)) errors.taxTotal = 'amount';
    else if (isAmount(fields.total) && Math.abs(Number(fields.taxTotal)) > Math.abs(Number(fields.total))) {
      errors.taxTotal = 'taxAboveTotal';
    }
  }
  return errors;
}

/** Empty fields, for a photo nothing has read yet. */
export function emptyFields(currency = 'EUR'): ExpenseFields {
  return { merchant: '', number: '', issueDate: '', currency, total: '', taxTotal: '', note: '' };
}

/** A currency as a model wrote it, as a three-letter code; euros when it is not one. */
function currencyCode(read: string): string {
  const code = read.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : 'EUR';
}

/** The fields an expense report needs, taken from what the extraction read. */
export function fieldsFromExtraction(extraction: Extraction): ExpenseFields {
  const invoice = extraction.fields;
  if (!invoice) return emptyFields();
  return {
    merchant: invoice.seller.name,
    number: invoice.number,
    issueDate: isIsoDate(invoice.issue_date) ? invoice.issue_date : '',
    // Checked here: it is shown, compared and exported as a three-letter code.
    currency: currencyCode(invoice.currency),
    // What was paid is the grand total; amount_due can be lower after a deposit.
    total: isAmount(invoice.totals.grand_total) ? invoice.totals.grand_total : '',
    taxTotal: isAmount(invoice.totals.tax_total) ? invoice.totals.tax_total : '',
    note: '',
  };
}

/** Handwritten corrections on the paper: the printed amount may not be what was paid. */
export function corrections(extraction: Extraction | null): string[] {
  return extraction?.fields?.marks.filter((m) => m.kind === 'correction').map((m) => m.text) ?? [];
}

/**
 * Where an invoice stands once it passed the server's checks and its Factur-X is made, with no
 * review or after one. `generating` is left out: the Factur-X may still fail.
 */
const ACCEPTED: readonly ExtractionStatus[] = ['generated', 'submitting', 'submitted', 'submit_failed'];

// XP Z12-013: refused or rejected by the platform, which overrides the server's acceptance.
const PLATFORM_REFUSED = new Set(['210', '213']);

/**
 * The receipt's fields are still what the server read: nothing the server reads was changed
 * here. The currency is compared with the raw reading, which a code the app could not use
 * shows as EUR; an empty VAT field changes nothing on the server.
 */
export function matchesReading(expense: ExpenseFields, extraction: Extraction): boolean {
  if (!extraction.fields) return false;
  const read = fieldsFromExtraction(extraction);
  return (
    expense.merchant === read.merchant &&
    expense.number === read.number &&
    expense.issueDate === read.issueDate &&
    expense.currency === extraction.fields.currency &&
    expense.total === read.total &&
    (expense.taxTotal === read.taxTotal || expense.taxTotal === '')
  );
}

/**
 * `accepted`: still unchecked here, but the server's checks passed on these very fields and it
 * made the Factur-X, which the platform has not refused. Not one to check: shown apart from `review`, and kept apart from
 * `confirmed`, which only the user says. Demo receipts never are: their fields are the ground
 * truth, not a reading.
 */
export type ShownStatus = ExpenseStatus | 'accepted';

export function shownStatus(expense: Expense): ShownStatus {
  const extraction = expense.extraction;
  if (
    expense.status === 'review' &&
    expense.sync !== 'none' &&
    extraction &&
    ACCEPTED.includes(extraction.status) &&
    !(extraction.pa_status && PLATFORM_REFUSED.has(extraction.pa_status.code)) &&
    matchesReading(expense, extraction)
  ) {
    return 'accepted';
  }
  return expense.status;
}
