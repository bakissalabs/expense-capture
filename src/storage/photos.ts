import { Directory, File, Paths } from 'expo-file-system';
import type { ImageSourcePropType } from 'react-native';

import { SAMPLE_PHOTOS } from '../demo/samples';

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

const SAMPLE = 'sample:';

/**
 * The stored path of a bundled demo photo. It is shown from the app bundle, not copied: in
 * an Android release build a bundled image is a resource, not a file that can be copied.
 */
export function samplePhotoPath(name: string): string {
  return `${SAMPLE}${name}`;
}

/** What an `Image` needs to show a stored photo, or null when the photo is unknown. */
export function photoSource(path: string): ImageSourcePropType | null {
  if (path.startsWith(SAMPLE)) return SAMPLE_PHOTOS[path.slice(SAMPLE.length)] ?? null;
  return { uri: new File(Paths.document, path).uri };
}

/**
 * Deletes a captured photo; a photo already gone, or a bundled one, is left alone. Never
 * throws: it runs after the row is gone, or while another error is being reported, and a
 * photo left behind is harmless.
 */
export function deletePhoto(path: string): void {
  if (path.startsWith(SAMPLE)) return;
  try {
    const file = new File(Paths.document, path);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn(error);
  }
}
