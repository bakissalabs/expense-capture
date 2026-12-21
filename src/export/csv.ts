import { shownStatus, type Expense } from '../domain/expense';

/**
 * The columns of the export, a machine format: names in English whatever the app language,
 * ISO dates and amounts with a dot, the way they are stored.
 */
export const CSV_COLUMNS = [
  'date',
  'merchant',
  'number',
  'currency',
  'total',
  'vat',
  'status',
  'note',
  'extraction_id',
  'extraction_status',
  'platform_status',
] as const;

// A spreadsheet runs a cell that starts with one of these as a formula: a merchant name read
// from a photo must never become one.
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string): string {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * The receipts as CSV (RFC 4180, CRLF line ends), oldest first, with a byte order mark so a
 * spreadsheet reads the accents as UTF-8. Amounts are not passed through `cell`'s formula
 * guard: they are checked decimals, and a refund starts with a minus.
 */
export function expensesToCsv(expenses: readonly Expense[]): string {
  const rows = [...expenses]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((e) =>
      [
        e.issueDate,
        cell(e.merchant),
        cell(e.number),
        // Currency and identifier come from the server, unchecked: guarded like the names.
        cell(e.currency),
        e.total,
        e.taxTotal,
        shownStatus(e),
        cell(e.note),
        cell(e.remoteId ?? ''),
        e.sync === 'none' ? '' : (e.extraction?.status ?? ''),
        e.extraction?.pa_status ? cell(`${e.extraction.pa_status.code} ${e.extraction.pa_status.name}`) : '',
      ].join(','),
    );
  return `\uFEFF${[CSV_COLUMNS.join(','), ...rows].join('\r\n')}\r\n`;
}

/** The file name of an export made on `day` (ISO date). */
export function csvFileName(day: string): string {
  return `expenses-${day}.csv`;
}
