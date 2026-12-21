import { parseExtraction } from './parse';
import type { ExtractedInvoice, Extraction } from './types';

/** The server answered with an error: the request was understood and refused. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** The API's own explanation, in English, as it sent it. */
    readonly detail: string,
  ) {
    super(`HTTP ${status}: ${detail}`);
    this.name = 'ApiError';
  }
}

/** No answer: no network, the server is down, or it took too long. Worth trying again later. */
export class NetworkError extends Error {
  constructor(
    cause: unknown,
    /**
     * The request went out and the answer did not come in time: the server may have acted on
     * it. Sending it again could do the same thing twice.
     */
    readonly timedOut = false,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'NetworkError';
  }
}

/** What a multipart upload of a file returns; `expo-file-system` in the app, a fake in tests. */
export type Upload = (
  url: string,
  fileUri: string,
  options: { fieldName: string; mimeType: string; signal: AbortSignal },
) => Promise<{ status: number; body: string }>;

/** A reviewer's answer to an extraction waiting for review: the API's `ReviewAnswer`. */
export interface ReviewAnswer {
  action: 'approve' | 'correct' | 'reject';
  reviewer: string;
  fields?: ExtractedInvoice;
  note?: string;
}

export interface ExtractionApi {
  /** The dataset version the server serves; fails when nothing answers at the address. */
  health(): Promise<{ dataset: string }>;
  /** Sends a JPEG to be read. The extraction comes back queued: follow it with `get`. */
  extractPhoto(fileUri: string): Promise<Extraction>;
  /** Has the server read one invoice of its own dataset (`INV-003`), from its full photo. */
  extractDataset(datasetId: string): Promise<Extraction>;
  get(id: string): Promise<Extraction>;
  review(id: string, answer: ReviewAnswer): Promise<Extraction>;
  /** Where the Factur-X can be downloaded, once there is one. */
  facturxUrl(extraction: Extraction): string | null;
}

const TIMEOUT_MS = 20_000;
// A photo over a slow mobile link; the reading itself happens after the answer.
const UPLOAD_TIMEOUT_MS = 120_000;

/**
 * The address typed in settings, without its trailing slash, or null when it is not an
 * http(s) address.
 */
export function normalizeBaseUrl(input: string): string | null {
  const url = input.trim().replace(/\/+$/, '');
  const match = /^https?:\/\/[^\s/?#:@]+(?::(\d{1,5}))?(\/[^\s?#]*)?$/i.exec(url);
  if (!match) return null;
  const port = match[1];
  return port === undefined || (Number(port) >= 1 && Number(port) <= 65535) ? url : null;
}

function detailOf(body: string): string {
  try {
    const detail = (JSON.parse(body) as { detail?: unknown }).detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      // FastAPI's validation errors: a list of { loc, msg }.
      return detail.map((d: { msg?: unknown }) => String(d.msg ?? '')).filter(Boolean).join('; ');
    }
  } catch {
    // Not JSON: a proxy's error page, say. Its text is no use to the user.
  }
  return '';
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  try {
    return await run(controller.signal);
  } catch (error) {
    throw error instanceof ApiError ? error : new NetworkError(error, timedOut);
  } finally {
    clearTimeout(timer);
  }
}

function read(status: number, body: string): unknown {
  if (status < 200 || status >= 300) throw new ApiError(status, detailOf(body));
  return JSON.parse(body) as unknown;
}

/** The client of the invoice-to-facturx API (`openapi.json`, version 0.1.1) at `baseUrl`. */
export function createApi(baseUrl: string, upload: Upload, fetcher: typeof fetch = fetch): ExtractionApi {
  const request = (path: string, init: RequestInit = {}) =>
    withTimeout(TIMEOUT_MS, async (signal) => {
      const response = await fetcher(baseUrl + path, {
        ...init,
        signal,
        headers: { Accept: 'application/json', ...init.headers },
      });
      return read(response.status, await response.text());
    });
  const id = (value: string) => encodeURIComponent(value);

  return {
    async health() {
      const body = (await request('/health')) as { dataset?: unknown };
      if (typeof body.dataset !== 'string') throw new ApiError(200, 'not an invoice-to-facturx server');
      return { dataset: body.dataset };
    },
    async extractPhoto(fileUri) {
      const answer = await withTimeout(UPLOAD_TIMEOUT_MS, async (signal) => {
        const result = await upload(`${baseUrl}/extractions`, fileUri, {
          fieldName: 'photo',
          mimeType: 'image/jpeg',
          signal,
        });
        return read(result.status, result.body);
      });
      return parseExtraction(answer);
    },
    async extractDataset(datasetId) {
      return parseExtraction(
        await request('/extractions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `dataset_id=${encodeURIComponent(datasetId)}`,
        }),
      );
    },
    async get(extractionId) {
      return parseExtraction(await request(`/extractions/${id(extractionId)}`));
    },
    async review(extractionId, answer) {
      return parseExtraction(
        await request(`/extractions/${id(extractionId)}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(answer),
        }),
      );
    },
    facturxUrl(extraction) {
      // A path on this server only: `@host/…` appended to the base would point elsewhere.
      const path = extraction.facturx_url;
      return path && /^\/[\w\-./]*$/.test(path) ? baseUrl + path : null;
    },
  };
}
