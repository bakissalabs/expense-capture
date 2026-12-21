import recorded from '../demo/extractions.json';
import type { Extraction, ExtractionStatus, Mark } from './types';

const STATUSES: readonly ExtractionStatus[] = [
  'queued',
  'extracting',
  'review',
  'generating',
  'generated',
  'submitting',
  'submitted',
  'rejected',
  'failed',
  'submit_failed',
];
const MARK_KINDS: readonly Mark['kind'][] = ['note', 'amount', 'correction', 'stamp'];

/** A recorded extraction, with the name of the photo it was read from in `assets/demo/`. */
export interface RecordedExtraction {
  photo: string;
  extraction: Extraction;
}

/**
 * Checks the JSON shape of a recorded extraction, so a bad edit of the file fails the tests
 * instead of showing an empty expense.
 */
export function parseRecorded(entry: unknown): RecordedExtraction {
  const e = entry as Record<string, unknown>;
  const fields = e.fields as Record<string, unknown> | null;
  if (typeof e.id !== 'string' || typeof e.photo !== 'string') throw new Error('id and photo are required');
  if (!STATUSES.includes(e.status as ExtractionStatus)) throw new Error(`${e.id}: unknown status`);
  if (!Array.isArray(e.review_reasons)) throw new Error(`${e.id}: review_reasons must be a list`);
  if (fields !== null) {
    const seller = fields.seller as Record<string, unknown> | undefined;
    const totals = fields.totals as Record<string, unknown> | undefined;
    if (typeof seller?.name !== 'string' || typeof totals?.grand_total !== 'string') {
      throw new Error(`${e.id}: seller.name and totals.grand_total are required`);
    }
    const marks = fields.marks;
    if (!Array.isArray(marks) || marks.some((m: { kind?: unknown }) => !MARK_KINDS.includes(m.kind as Mark['kind']))) {
      throw new Error(`${e.id}: marks must be a list of known kinds`);
    }
  }
  return {
    photo: e.photo,
    extraction: {
      id: e.id,
      status: e.status as ExtractionStatus,
      review_reasons: e.review_reasons as string[],
      fields: fields as Extraction['fields'],
    },
  };
}

/** The extractions recorded from the invoice-to-facturx sample dataset. */
export const RECORDED: readonly RecordedExtraction[] = recorded.extractions.map(parseRecorded);

/**
 * Demo mode has no model to read the photo: each capture gets the next recorded extraction
 * in turn, so successive captures show different receipts.
 */
export function demoExtraction(captureIndex: number): Extraction {
  const entry = RECORDED[Math.abs(captureIndex) % RECORDED.length];
  if (!entry) throw new Error('no recorded extraction');
  return entry.extraction;
}
