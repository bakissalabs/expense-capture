import type { Extraction } from '../extraction/types';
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
