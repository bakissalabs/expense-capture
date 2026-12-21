import { File, UploadType } from 'expo-file-system';

import type { Upload } from './api';

/** Multipart upload through expo-file-system, which streams the file from disk. */
export const uploadFile: Upload = async (url, fileUri, { fieldName, mimeType, signal }) => {
  const result = await new File(fileUri).upload(url, {
    uploadType: UploadType.MULTIPART,
    fieldName,
    mimeType,
    signal,
    // The answer is needed now: a background session outlives the screen waiting for it.
    sessionType: 'foreground',
    headers: { Accept: 'application/json' },
  });
  return { status: result.status, body: result.body };
};
