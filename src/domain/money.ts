/**
 * Amounts are kept as decimal strings ("1234.56"), never as floats, so that what the user
 * typed, what the database holds and what the extraction API returns (its `Num` pattern,
 * `^-?[0-9]+(\.[0-9]+)?$`) are the same value.
 */

const SPACES = /[\s\u00a0\u202f']/g;
const CURRENCY_SIGNS = /[€$£¥]|EUR|USD|GBP|CHF/gi;

/**
 * Reads an amount as people type it or as receipts print it: `12,50`, `1 234,56 €`,
 * `1.234,56`, `1,234.56`, `-3.5`. Returns the normalized value with two decimals, or null
 * when the text is not an amount.
 *
 * With both separators, the last one is the decimal mark. With one separator, it is the
 * decimal mark when one or two digits follow it, a thousands separator otherwise
 * (`1.234` is one thousand two hundred thirty-four).
 */
export function parseAmount(input: string): string | null {
  let text = input.replace(SPACES, '').replace(CURRENCY_SIGNS, '');
  let negative = false;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }
  if (!/^[0-9.,]+$/.test(text) || !/[0-9]/.test(text)) return null;

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  let integer = text;
  let fraction = '';
  if (lastComma >= 0 && lastDot >= 0) {
    const mark = Math.max(lastComma, lastDot);
    integer = text.slice(0, mark);
    fraction = text.slice(mark + 1);
    const thousands = mark === lastComma ? '.' : ',';
    if (integer.includes(mark === lastComma ? ',' : '.')) return null;
    integer = integer.split(thousands).join('');
  } else if (lastComma >= 0 || lastDot >= 0) {
    const sep = lastComma >= 0 ? ',' : '.';
    const parts = text.split(sep);
    const tail = parts[parts.length - 1] ?? '';
    if (parts.length === 2 && tail.length >= 1 && tail.length <= 2) {
      integer = parts[0] ?? '';
      fraction = tail;
    } else {
      // Thousands groups: every group after the first has exactly three digits.
      if (parts.slice(1).some((p) => p.length !== 3) || (parts[0] ?? '') === '') return null;
      integer = parts.join('');
    }
  }
  if (integer === '') integer = '0';
  if (!/^[0-9]+$/.test(integer) || !/^[0-9]*$/.test(fraction) || fraction.length > 2) {
    return null;
  }
  integer = integer.replace(/^0+(?=[0-9])/, '');
  const value = `${integer}.${fraction.padEnd(2, '0')}`;
  return negative && value !== '0.00' ? `-${value}` : value;
}

/** True for a value in the normalized form `parseAmount` returns, or the API's `Num`. */
export function isAmount(value: string): boolean {
  return /^-?[0-9]+(\.[0-9]+)?$/.test(value);
}

/** Formats a normalized amount for display, in the user's locale and the expense currency. */
export function formatAmount(value: string, currency: string, locale: string): string {
  if (!isAmount(value)) return '';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(Number(value));
  } catch {
    // An unknown currency code: show the number and the code rather than nothing.
    return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(Number(value))} ${currency}`;
  }
}

/** Formats a normalized amount for an input field, with the locale's decimal mark. */
export function amountForInput(value: string, locale: string): string {
  if (!isAmount(value)) return '';
  // Not formatToParts: Hermes on iOS does not implement it.
  const decimal = new Intl.NumberFormat(locale).format(1.5).replace(/[0-9]/g, '');
  return decimal ? value.replace('.', decimal) : value;
}

/** Sums normalized amounts in cents, so that 0.1 + 0.2 is 0.30. */
export function sumAmounts(values: readonly string[]): string {
  let cents = 0;
  for (const value of values) {
    if (!isAmount(value)) continue;
    const [int = '0', frac = ''] = value.replace('-', '').split('.');
    const abs = Number(int) * 100 + Number(frac.padEnd(2, '0').slice(0, 2));
    cents += value.startsWith('-') ? -abs : abs;
  }
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
