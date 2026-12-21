/**
 * The part of the invoice-to-facturx API contract (`openapi.json`, version 0.1.1) the app
 * reads. Field names and shapes follow the API so that a recorded extraction and a live one
 * are the same JSON.
 */

/** A decimal number as a string, the API's `Num`: `^-?[0-9]+(\.[0-9]+)?$`. */
export type Num = string;

export interface Party {
  name: string;
  siren: string;
  vat_id: string;
  street: string;
  postcode: string;
  city: string;
  country: string;
}

/** Something written or stamped on the paper after printing. */
export interface Mark {
  kind: 'note' | 'amount' | 'correction' | 'stamp';
  text: string;
}

export interface VatBreakdown {
  rate: Num;
  taxable_amount: Num;
  tax_amount: Num;
}

export interface Totals {
  line_total: Num;
  allowance_total: Num;
  tax_basis: Num;
  tax_total: Num;
  grand_total: Num;
  amount_due: Num;
}

/**
 * The API's `ExtractedInvoice`. The app reads none of the lines and allowances, but keeps them
 * as returned: a correction sends the whole invoice back.
 */
export interface ExtractedInvoice {
  number: string;
  issue_date: string;
  due_date: string;
  currency: string;
  seller: Party;
  buyer: Party;
  iban: string;
  payment_terms: string;
  vat: VatBreakdown[];
  totals: Totals;
  marks: Mark[];
  lines?: unknown[];
  allowances?: unknown[];
}

/** The API's extraction `Status`. */
export type ExtractionStatus =
  | 'queued'
  | 'extracting'
  | 'review'
  | 'generating'
  | 'generated'
  | 'submitting'
  | 'submitted'
  | 'rejected'
  | 'failed'
  | 'submit_failed';

/** The last lifecycle status the e-invoicing platform (PA) sent for the invoice. */
export interface PAStatus {
  /** XP Z12-013 status code, e.g. `205`. */
  code: string;
  name: string;
  at: string;
}

/**
 * What an extractor returns for one photo: the fields read and why a person must check them.
 * The API sends more; a recorded extraction has only the first four fields.
 */
export interface Extraction {
  id: string;
  status: ExtractionStatus;
  review_reasons: string[];
  fields: ExtractedInvoice | null;
  pa_status?: PAStatus | null;
  /** `local` or `claude`. */
  provider?: string;
  model?: string;
  /** Path of the Factur-X on the API, once generated. */
  facturx_url?: string | null;
  error?: string | null;
}
