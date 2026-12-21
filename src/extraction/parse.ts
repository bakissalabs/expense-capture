import type { Extraction, ExtractionStatus, Mark, PAStatus } from './types';

export const STATUSES: readonly ExtractionStatus[] = [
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

const optionalString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

function paStatus(value: unknown, id: string): PAStatus | null {
  if (value === null || value === undefined) return null;
  const p = value as Record<string, unknown>;
  if (typeof p.code !== 'string' || typeof p.name !== 'string' || typeof p.at !== 'string') {
    throw new Error(`${id}: pa_status needs code, name and at`);
  }
  return { code: p.code, name: p.name, at: p.at };
}

/**
 * Checks the JSON of an extraction, recorded or sent by the API, so a bad file or an API of
 * another version fails loudly instead of showing an empty expense. Unknown keys are dropped,
 * except inside `fields`, which is kept whole: a correction sends it back.
 */
export function parseExtraction(entry: unknown): Extraction {
  const e = (entry ?? {}) as Record<string, unknown>;
  if (typeof e.id !== 'string' || e.id === '') throw new Error('id is required');
  if (!STATUSES.includes(e.status as ExtractionStatus)) throw new Error(`${e.id}: unknown status`);
  if (!Array.isArray(e.review_reasons) || e.review_reasons.some((r) => typeof r !== 'string')) {
    throw new Error(`${e.id}: review_reasons must be a list of strings`);
  }
  const fields = (e.fields ?? null) as Record<string, unknown> | null;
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
  const extraction: Extraction = {
    id: e.id,
    status: e.status as ExtractionStatus,
    review_reasons: e.review_reasons as string[],
    fields: fields as Extraction['fields'],
  };
  if ('pa_status' in e) extraction.pa_status = paStatus(e.pa_status, e.id);
  if (typeof e.provider === 'string') extraction.provider = e.provider;
  if (typeof e.model === 'string') extraction.model = e.model;
  if ('facturx_url' in e) extraction.facturx_url = optionalString(e.facturx_url) ?? null;
  if ('error' in e) extraction.error = optionalString(e.error) ?? null;
  return extraction;
}
