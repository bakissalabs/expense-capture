const SAMPLE = 'sample:';

/**
 * The stored path of a bundled demo photo. It is shown from the app bundle, not copied: in
 * an Android release build a bundled image is a resource, not a file that can be copied.
 */
export function samplePhotoPath(name: string): string {
  return `${SAMPLE}${name}`;
}

/** The name of the bundled photo a stored path points to, or null for a captured photo. */
export function samplePhotoName(path: string): string | null {
  return path.startsWith(SAMPLE) ? path.slice(SAMPLE.length) : null;
}
