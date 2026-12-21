import { dateForInput, parseDate } from './dates';
import { validateFields, type ExpenseFields, type FieldError } from './expense';
import { amountForInput, parseAmount } from './money';

/** What the user sees and types: dates and amounts in the format of their locale. */
export type ExpenseForm = ExpenseFields;

export type FormErrors = Partial<Record<keyof ExpenseFields, FieldError>>;

export function formFromFields(fields: ExpenseFields, locale: string): ExpenseForm {
  return {
    ...fields,
    issueDate: dateForInput(fields.issueDate, locale),
    total: amountForInput(fields.total, locale),
    taxTotal: amountForInput(fields.taxTotal, locale),
  };
}

/**
 * Reads the form back into stored fields. `confirm` also requires the fields an expense
 * report needs; saving for later only refuses what cannot be read, so a half-filled receipt
 * can wait.
 */
export function fieldsFromForm(
  form: ExpenseForm,
  locale: string,
  mode: 'confirm' | 'later',
): { fields: ExpenseFields; errors: FormErrors } {
  const errors: FormErrors = {};
  const read = (key: 'issueDate' | 'total' | 'taxTotal'): string => {
    const text = form[key].trim();
    if (text === '') return '';
    const value = key === 'issueDate' ? parseDate(text, locale) : parseAmount(text);
    if (value === null) errors[key] = key === 'issueDate' ? 'date' : 'amount';
    return value ?? '';
  };
  const fields: ExpenseFields = {
    merchant: form.merchant.trim(),
    number: form.number.trim(),
    issueDate: read('issueDate'),
    currency: form.currency.trim().toUpperCase(),
    total: read('total'),
    taxTotal: read('taxTotal'),
    note: form.note.trim(),
  };
  if (mode === 'confirm') {
    for (const [key, error] of Object.entries(validateFields(fields))) {
      const k = key as keyof ExpenseFields;
      errors[k] ??= error;
    }
  } else if (fields.currency !== '' && !/^[A-Z]{3}$/.test(fields.currency)) {
    errors.currency = 'currency';
  }
  if (fields.currency === '') fields.currency = 'EUR';
  return { fields, errors };
}
