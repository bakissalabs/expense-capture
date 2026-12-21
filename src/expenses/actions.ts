import type { Database } from '../db/database';
import { countExpenses, deleteExpense, insertExpense, newId } from '../db/expenses';
import { getDemoMode } from '../db/settings';
import { emptyFields, fieldsFromExtraction, type Expense } from '../domain/expense';
import { demoExtraction, RECORDED } from '../extraction/demo';
import { deletePhoto, keepPhoto, samplePhotoPath } from '../storage/photos';

/**
 * Saves a photo from the camera as a new expense. In demo mode its fields come from the next
 * demo receipt's ground truth; otherwise they stay empty and the photo waits to be sent to the
 * extraction API.
 */
export async function captureExpense(db: Database, cameraUri: string): Promise<Expense> {
  const id = newId();
  const photo = await keepPhoto(cameraUri, id);
  try {
    const demo = await getDemoMode(db);
    const extraction = demo ? demoExtraction(await countExpenses(db)) : null;
    return await insertExpense(db, {
      id,
      photo,
      source: 'camera',
      fields: extraction ? fieldsFromExtraction(extraction) : emptyFields(),
      extraction,
      sync: demo ? 'none' : 'upload',
    });
  } catch (error) {
    deletePhoto(photo);
    throw error;
  }
}

/**
 * Adds one of the bundled demo receipts, in turn. In demo mode its fields are the invoice's
 * ground truth; otherwise the extraction API reads the invoice from its own full photo.
 */
export async function addSampleExpense(db: Database): Promise<Expense> {
  const entry = RECORDED[(await countExpenses(db)) % RECORDED.length];
  if (!entry) throw new Error('no demo receipt');
  const demo = await getDemoMode(db);
  return insertExpense(db, {
    id: newId(),
    photo: samplePhotoPath(entry.photo),
    source: 'sample',
    fields: demo ? fieldsFromExtraction(entry.extraction) : emptyFields(),
    extraction: demo ? entry.extraction : null,
    sync: demo ? 'none' : 'upload',
  });
}

/** Deletes the expense, then its photo: a photo left behind is harmless, a row without one is not. */
export async function removeExpense(db: Database, expense: Expense): Promise<void> {
  await deleteExpense(db, expense.id);
  if (expense.photo) deletePhoto(expense.photo);
}
