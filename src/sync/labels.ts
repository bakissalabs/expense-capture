import type { Expense } from '../domain/expense';
import type { PAStatus } from '../extraction/types';
import type { MessageKey, MessageValues } from '../i18n';

export interface Label {
  key: MessageKey;
  values?: MessageValues;
  /** The platform status the message names, as `status`: put in words by `platformStatus`. */
  platform?: Pick<PAStatus, 'code' | 'name'>;
  /** Something went wrong, or waits for the user. */
  warning: boolean;
}

/** One line on where a receipt stands with the server, or null for one never sent. */
export function syncLabel(expense: Expense): Label | null {
  if (expense.sync === 'none' && !expense.syncError) return null;
  if (expense.syncError?.kind === 'network') return { key: 'sync.offline', warning: true };
  if (expense.syncError?.kind === 'refused') return { key: 'sync.refused', warning: true };
  if (expense.syncError?.kind === 'unsure') return { key: 'sync.unsure', warning: true };
  if (expense.sync === 'upload' || !expense.extraction) return { key: 'sync.upload', warning: false };
  const { status, pa_status: pa } = expense.extraction;
  switch (status) {
    case 'queued':
    case 'extracting':
      return { key: 'sync.reading', warning: false };
    case 'review':
      return { key: 'sync.review', warning: true };
    case 'generating':
    case 'submitting':
      return { key: 'sync.sending', warning: false };
    case 'generated':
      return { key: 'sync.generated', warning: false };
    case 'submitted':
      return pa
        ? { key: 'sync.platform', platform: { code: pa.code, name: pa.name }, warning: pa.code === '210' || pa.code === '213' }
        : { key: 'sync.submitted', warning: false };
    case 'failed':
      return { key: 'sync.failed', warning: true };
    case 'rejected':
      return { key: 'sync.rejected', warning: true };
    case 'submit_failed':
      return { key: 'sync.submitFailed', warning: true };
  }
}
