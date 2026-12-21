import { Platform } from 'react-native';

import type { Database } from '../db/database';
import { getApiUrl } from '../db/settings';
import { createApi, normalizeBaseUrl, type ExtractionApi } from '../extraction/api';
import { uploadFile } from '../extraction/upload';

/** The client of the extraction API set in settings, or null when its address is not valid. */
export async function apiFor(db: Database): Promise<ExtractionApi | null> {
  const url = normalizeBaseUrl(await getApiUrl(db, Platform.OS));
  return url ? createApi(url, uploadFile) : null;
}
