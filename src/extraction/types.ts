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

/** The API's `ExtractedInvoice`, without the line and allowance details the app ignores. */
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

/** What an extractor returns for one photo: the fields read and why a person must check them. */
export interface Extraction {
  id: string;
  status: ExtractionStatus;
  review_reasons: string[];
  fields: ExtractedInvoice | null;
}
