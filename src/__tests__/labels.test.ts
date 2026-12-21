import { emptyFields, type Expense } from '../domain/expense';
import { syncLabel } from '../sync/labels';

const base: Expense = {
  ...emptyFields(),
  id: 'a',
  createdAt: '2026-12-21T10:00:00Z',
  updatedAt: '2026-12-21T10:00:00Z',
  photo: null,
  source: 'camera',
  status: 'review',
  extraction: null,
  remoteId: null,
  sync: 'none',
  syncError: null,
};
const read = (status: NonNullable<Expense['extraction']>['status'], pa?: { code: string; name: string }) => ({
  ...base,
  sync: 'remote' as const,
  extraction: { id: 'r', status, review_reasons: [], fields: null, pa_status: pa ? { ...pa, at: '' } : null },
});

describe('syncLabel', () => {
  it('says nothing for a receipt never sent', () => {
    expect(syncLabel(base)).toBeNull();
  });

  it('puts what went wrong first', () => {
    expect(syncLabel({ ...base, sync: 'upload', syncError: { kind: 'network' } })).toMatchObject({ key: 'sync.offline', warning: true });
    expect(syncLabel({ ...read('review'), syncError: { kind: 'refused', detail: 'x' } })).toMatchObject({ key: 'sync.refused' });
  });

  it('follows the extraction, then the platform', () => {
    expect(syncLabel({ ...base, sync: 'upload' })?.key).toBe('sync.upload');
    expect(syncLabel(read('extracting'))?.key).toBe('sync.reading');
    expect(syncLabel(read('review'))).toMatchObject({ key: 'sync.review', warning: true });
    expect(syncLabel(read('submitting'))?.key).toBe('sync.sending');
    expect(syncLabel(read('submitted'))?.key).toBe('sync.submitted');
    expect(syncLabel(read('submitted', { code: '211', name: 'Payment sent' }))).toEqual({
      key: 'sync.platform',
      platform: { code: '211', name: 'Payment sent' },
      warning: false,
    });
    expect(syncLabel(read('submitted', { code: '210', name: 'Refused' }))?.warning).toBe(true);
  });
});
