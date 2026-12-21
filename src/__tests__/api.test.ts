import { ApiError, createApi, NetworkError, normalizeBaseUrl, type Upload } from '../extraction/api';
import type { Extraction } from '../extraction/types';

const EXTRACTION = {
  id: 'abc123',
  created_at: '2026-12-21T10:00:00+01:00',
  status: 'queued',
  review_reasons: [],
  fields: null,
  pa_status: null,
  provider: 'local',
  model: 'qwen4',
  facturx_url: null,
  error: null,
  events: [],
};

function respond(status: number, body: unknown) {
  return { status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) } as Response;
}

function fakeFetch(...answers: Response[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const answer = answers.shift();
    if (!answer) throw new TypeError('Network request failed');
    return answer;
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

const noUpload: Upload = async () => {
  throw new Error('no upload expected');
};

describe('normalizeBaseUrl', () => {
  it('keeps http(s) addresses, without their trailing slash', () => {
    expect(normalizeBaseUrl(' http://192.168.1.20:8000/ ')).toBe('http://192.168.1.20:8000');
    expect(normalizeBaseUrl('https://api.example.com/facturx')).toBe('https://api.example.com/facturx');
    expect(normalizeBaseUrl('http://[::1]:8000')).toBeNull(); // IPv6 literals are not supported
  });

  it('refuses what is not one', () => {
    for (const bad of [
      '',
      'localhost:8000',
      'ftp://host',
      'http://',
      'http://host?x=1',
      'http://a b',
      'http://10.0.2.2:801000',
      'http://host:0',
      'http://user@host',
    ]) {
      expect(normalizeBaseUrl(bad)).toBeNull();
    }
  });
});

describe('the API client', () => {
  it('asks the server to read one invoice of its dataset, as a form', async () => {
    const { fetcher, calls } = fakeFetch(respond(202, EXTRACTION));
    const extraction = await createApi('http://api', noUpload, fetcher).extractDataset('INV-003');
    expect(extraction).toEqual({
      id: 'abc123',
      status: 'queued',
      review_reasons: [],
      fields: null,
      pa_status: null,
      provider: 'local',
      model: 'qwen4',
      facturx_url: null,
      error: null,
    });
    expect(calls[0]).toMatchObject({ url: 'http://api/extractions', init: { method: 'POST', body: 'dataset_id=INV-003' } });
  });

  it('uploads a photo as multipart, under the field the API reads', async () => {
    const upload = jest.fn<ReturnType<Upload>, Parameters<Upload>>(async () => ({ status: 202, body: JSON.stringify(EXTRACTION) }));
    await createApi('http://api', upload).extractPhoto('file:///doc/receipts/a.jpg');
    expect(upload).toHaveBeenCalledWith(
      'http://api/extractions',
      'file:///doc/receipts/a.jpg',
      expect.objectContaining({ fieldName: 'photo', mimeType: 'image/jpeg' }),
    );
  });

  it('sends a review answer as JSON, to the escaped identifier', async () => {
    const { fetcher, calls } = fakeFetch(respond(202, { ...EXTRACTION, status: 'generating' }));
    const answer = { action: 'approve', reviewer: 'app' } as const;
    expect((await createApi('http://api', noUpload, fetcher).review('a/b', answer)).status).toBe('generating');
    expect(calls[0]!.url).toBe('http://api/extractions/a%2Fb/review');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual(answer);
  });

  it("reports the server's reason when it refuses", async () => {
    const { fetcher } = fakeFetch(
      respond(422, { detail: '148.98 + 8.19 = 157.17, not 57.17' }),
      respond(422, { detail: [{ loc: ['body'], msg: 'field required' }, { msg: 'bad action' }] }),
      respond(502, '<html>Bad gateway</html>'),
    );
    const api = createApi('http://api', noUpload, fetcher);
    await expect(api.get('x')).rejects.toEqual(new ApiError(422, '148.98 + 8.19 = 157.17, not 57.17'));
    await expect(api.get('x')).rejects.toMatchObject({ status: 422, detail: 'field required; bad action' });
    await expect(api.get('x')).rejects.toMatchObject({ status: 502, detail: '' });
  });

  it('tells no answer from a refusal', async () => {
    const { fetcher } = fakeFetch();
    await expect(createApi('http://api', noUpload, fetcher).health()).rejects.toBeInstanceOf(NetworkError);
  });

  it('refuses an answer that is not an extraction', async () => {
    const { fetcher } = fakeFetch(respond(200, { ...EXTRACTION, status: 'done' }), respond(200, { status: 'ok' }));
    const api = createApi('http://api', noUpload, fetcher);
    await expect(api.get('abc123')).rejects.toThrow('unknown status');
    await expect(api.health()).rejects.toThrow('not an invoice-to-facturx server');
  });

  it('builds the Factur-X address on its own server only', () => {
    const api = createApi('http://api:8000', noUpload);
    const base: Extraction = { id: 'x', status: 'submitted', review_reasons: [], fields: null };
    expect(api.facturxUrl({ ...base, facturx_url: '/extractions/x/facturx' })).toBe('http://api:8000/extractions/x/facturx');
    expect(api.facturxUrl({ ...base, facturx_url: '@evil.example/x.pdf' })).toBeNull();
    expect(api.facturxUrl({ ...base, facturx_url: '//evil.example/x.pdf' })).toBe('http://api:8000//evil.example/x.pdf');
    expect(api.facturxUrl({ ...base, facturx_url: null })).toBeNull();
  });
});
