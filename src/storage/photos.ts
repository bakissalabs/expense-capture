import { Directory, File, Paths } from 'expo-file-system';
import type { ImageSourcePropType } from 'react-native';

import { SAMPLE_PHOTOS } from '../demo/samples';
import { samplePhotoName } from './samples';

export { samplePhotoPath } from './samples';

const FOLDER = 'receipts';

function receipts(): Directory {
  const dir = new Directory(Paths.document, FOLDER);
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/**
 * Moves a photo out of the camera's cache, which the system may clear, into the document
 * directory. Returns the path to store: relative, because the absolute path of the app's
 * container changes between installs and updates on iOS.
 */
export async function keepPhoto(sourceUri: string, id: string): Promise<string> {
  const destination = new File(receipts(), `${id}.jpg`);
  await new File(sourceUri).move(destination, { overwrite: true });
  return `${FOLDER}/${id}.jpg`;
}

/** What an `Image` needs to show a stored photo, or null when the photo is unknown. */
export function photoSource(path: string): ImageSourcePropType | null {
  const sample = samplePhotoName(path);
  if (sample !== null) return SAMPLE_PHOTOS[sample] ?? null;
  return { uri: photoUri(path) };
}

/** The file URI of a captured photo, from its stored path. */
export function photoUri(path: string): string {
  return new File(Paths.document, path).uri;
}

/**
 * Deletes a captured photo; a photo already gone, or a bundled one, is left alone. Never
 * throws: it runs after the row is gone, or while another error is being reported, and a
 * photo left behind is harmless.
 */
export function deletePhoto(path: string): void {
  if (samplePhotoName(path) !== null) return;
  try {
    const file = new File(Paths.document, path);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn(error);
  }
}
