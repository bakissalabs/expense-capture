import recorded from '../demo/extractions.json';
import { parseExtraction } from './parse';
import type { Extraction } from './types';

/**
 * A demo receipt: the ground truth of one invoice of the invoice-to-facturx dataset, in the
 * shape of the API's `Extraction`, and the name of its photo in `assets/demo/`. It is what the
 * invoice says, not what a model read.
 */
export interface RecordedExtraction {
  photo: string;
  /** The invoice's identifier in the dataset (`INV-003`), which the API can extract by itself. */
  datasetId: string;
  extraction: Extraction;
}

/** Checks one entry of `extractions.json`, so a bad edit fails the tests. */
export function parseRecorded(entry: unknown): RecordedExtraction {
  const e = (entry ?? {}) as Record<string, unknown>;
  const extraction = parseExtraction(entry);
  if (typeof e.photo !== 'string' || !/^INV-\d+\.jpg$/.test(e.photo)) {
    throw new Error(`${extraction.id}: photo is required, named after its invoice`);
  }
  return { photo: e.photo, datasetId: e.photo.replace(/\.jpg$/, ''), extraction };
}

/** The demo receipts, from the invoice-to-facturx sample dataset. */
export const RECORDED: readonly RecordedExtraction[] = recorded.extractions.map(parseRecorded);

/**
 * Demo mode has no model to read the photo: each capture gets the next demo receipt's ground
 * truth in turn, so successive captures show different receipts.
 */
export function demoExtraction(captureIndex: number): Extraction {
  const entry = RECORDED[Math.abs(captureIndex) % RECORDED.length];
  if (!entry) throw new Error('no recorded extraction');
  return entry.extraction;
}

/** The demo receipt of a bundled photo, from its stored name (`INV-003.jpg`). */
export function recordedByPhoto(photo: string): RecordedExtraction | undefined {
  return RECORDED.find((r) => r.photo === photo);
}
