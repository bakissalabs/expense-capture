/**
 * The photos of the recorded extractions, bundled with the app. Metro needs a literal
 * `require` for each asset, so this map is written out by hand; a test checks it matches
 * `extractions.json`.
 */
export const SAMPLE_PHOTOS: Readonly<Record<string, number>> = {
  'INV-003.jpg': require('../../assets/demo/INV-003.jpg'),
  'INV-011.jpg': require('../../assets/demo/INV-011.jpg'),
  'INV-052.jpg': require('../../assets/demo/INV-052.jpg'),
  'INV-081.jpg': require('../../assets/demo/INV-081.jpg'),
  'INV-088.jpg': require('../../assets/demo/INV-088.jpg'),
};
