import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { GestureResponderEvent } from 'react-native';

import { todayIso } from '../domain/dates';
import type { Expense } from '../domain/expense';
import { csvFileName, expensesToCsv } from './csv';

function exportsDir(): Directory {
  const dir = new Directory(Paths.cache, 'exports');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Where the share sheet points on an iPad: the place the user touched. */
export type Anchor = { x: number; y: number };

export const anchorOf = (event: GestureResponderEvent): Anchor => ({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY });

const at = (anchor?: Anchor) => (anchor ? { anchor: { ...anchor, width: 1, height: 1 } } : {});

/**
 * Writes the receipts to a CSV file in the cache, which the system may clear once shared, and
 * opens the share sheet on it. Returns false when the device cannot share files.
 */
export async function shareCsv(expenses: readonly Expense[], anchor?: Anchor): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(exportsDir(), csvFileName(todayIso()));
  if (file.exists) file.delete();
  file.create();
  file.write(expensesToCsv(expenses));
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', ...at(anchor) });
  return true;
}

/** A server that stops answering mid-download leaves the button spinning no longer than this. */
const DOWNLOAD_TIMEOUT_MS = 60_000;

/** Downloads a Factur-X PDF into the cache and opens the share sheet on it. */
export async function shareFacturx(url: string, name: string, anchor?: Anchor): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(exportsDir(), `${name.replace(/[^\w.-]+/g, '-')}.pdf`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    await File.downloadFileAsync(url, file, { idempotent: true, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', ...at(anchor) });
  return true;
}
