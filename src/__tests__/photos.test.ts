import { SAMPLE_PHOTOS } from '../demo/samples';
import { deletePhoto, photoSource, samplePhotoPath } from '../storage/photos';

describe('sample photos', () => {
  it('are shown from the app bundle', () => {
    expect(photoSource(samplePhotoPath('INV-003.jpg'))).toBe(SAMPLE_PHOTOS['INV-003.jpg']);
    expect(photoSource(samplePhotoPath('missing.jpg'))).toBeNull();
  });

  it('are never deleted', () => {
    expect(() => deletePhoto(samplePhotoPath('INV-003.jpg'))).not.toThrow();
  });
});
