import type { PAStatus } from '../extraction/types';
import type { I18n, MessageKey } from '../i18n';

/**
 * The API words its review reasons and refusals in English, with the values it found in them
 * (invoice-to-facturx 0.1.1, `agent/checks.py` and `api.py`). Each known wording maps to a
 * message, its values passed through as written; the first match wins, so a narrow pattern
 * goes before a broad one.
 */
// Python's repr: single quotes, or double ones around a text that holds a single quote.
// A refused correction joins its checks with `; `: no capture crosses one.
const QUOTED = `['"]([^;]*)['"]`;
const PATTERNS: readonly { re: RegExp; key: MessageKey; values: readonly string[] }[] = [
  { re: new RegExp(`^(seller|buyer) country ${QUOTED} is no ISO 3166 code$`), key: 'server.country', values: ['role', 'value'] },
  { re: new RegExp(`^(seller|buyer) SIREN ${QUOTED} fails its check digit$`), key: 'server.siren', values: ['role', 'value'] },
  {
    re: new RegExp(`^(seller|buyer) VAT number ${QUOTED} does not match SIREN (\\S+) \\(expected (\\S+)\\)$`),
    key: 'server.vatId',
    values: ['role', 'value', 'siren', 'expected'],
  },
  { re: /^dates must be YYYY-MM-DD$/, key: 'server.dateFormat', values: [] },
  { re: /^due date ([^\s;]+) is before ([^\s;]+)$/, key: 'server.dueDate', values: ['due', 'issued'] },
  { re: /^line (\d+): no French VAT rate ([^\s;]+) %$/, key: 'server.lineVatRate', values: ['line', 'rate'] },
  { re: /^line (\d+): [^;]* = ([^\s;]+), not ([^\s;]+)$/, key: 'server.lineAmount', values: ['line', 'computed', 'read'] },
  { re: /^lines add up to ([^\s;]+), total excluding VAT of lines is ([^\s;]+)$/, key: 'server.lineTotal', values: ['computed', 'read'] },
  { re: /^discounts add up to ([^\s;]+), total says ([^\s;]+)$/, key: 'server.allowanceTotal', values: ['computed', 'read'] },
  { re: /^VAT breakdown has rates ([^;]*), lines and discounts use ([^;]*)$/, key: 'server.vatRates', values: ['read', 'computed'] },
  { re: /^VAT ([^\s;]+) %: base ([^\s;]+), lines minus discounts give ([^\s;]+)$/, key: 'server.vatBase', values: ['rate', 'read', 'computed'] },
  { re: /^VAT ([^\s;]+) %: [^;]* = ([^\s;]+), not ([^\s;]+)$/, key: 'server.vatAmount', values: ['rate', 'computed', 'read'] },
  { re: /^VAT adds up to ([^\s;]+), not ([^\s;]+)$/, key: 'server.taxTotal', values: ['computed', 'read'] },
  { re: /^[^\s;]+ - [^\s;]+ = ([^\s;]+), not ([^\s;]+)$/, key: 'server.taxBasis', values: ['computed', 'read'] },
  { re: /^[^\s;]+ \+ [^\s;]+ = ([^\s;]+), not ([^\s;]+)$/, key: 'server.grandTotal', values: ['computed', 'read'] },
  { re: /^amount due ([^\s;]+) differs from the total ([^\s;]+)$/, key: 'server.amountDue', values: ['due', 'total'] },
  { re: /^no invoice line was read$/, key: 'server.noLines', values: [] },
  { re: /^no invoice number was read$/, key: 'server.noNumber', values: [] },
  { re: new RegExp(`^invoice number ${QUOTED} has characters or a length BR-FR-01/02 refuse$`), key: 'server.number', values: ['value'] },
  { re: new RegExp(`^IBAN ${QUOTED} fails its check digits$`), key: 'server.iban', values: ['value'] },
  { re: new RegExp(`^currency ${QUOTED}, not EUR$`), key: 'server.currency', values: ['value'] },
  { re: new RegExp(`^handwritten correction on the paper: ${QUOTED}$`), key: 'server.handwritten', values: ['value'] },
  { re: /^checks still fail on the fields read: correct them, or reject the invoice$/, key: 'server.stillFailing', values: [] },
  { re: /^photo must be JPEG or PNG$/, key: 'server.photoType', values: [] },
  { re: /^photo must be 1 byte to 15 MB$/, key: 'server.photoSize', values: [] },
  { re: /^no extraction [^\s;]+$/, key: 'server.notFound', values: [] },
];

/** Refusals whose detail is the server's own error text, `; ` included. */
const WHOLE: readonly { re: RegExp; key: MessageKey }[] = [
  { re: /^the corrected fields are not an invoice: ([\s\S]*)$/, key: 'server.notInvoice' },
  { re: /^the corrected fields do not make a Factur-X: ([\s\S]*)$/, key: 'server.notFacturx' },
];

// Python's repr of a decimal in a list of rates: `Decimal('5.5')` is shown `5.5`.
const plain = (value: string) => value.replace(/Decimal\('([^']*)'\)/g, '$1');

function one(text: string, t: I18n['t']): string | null {
  for (const { re, key, values } of PATTERNS) {
    const match = re.exec(text);
    if (!match) continue;
    const named: Record<string, string> = {};
    values.forEach((name, i) => {
      named[name] = plain(match[i + 1] ?? '');
    });
    return t(key, named);
  }
  return null;
}

/**
 * A review reason or a refusal from the server, in the app's language. A refused correction
 * lists every failed check, joined with `; `: each is put in the app's language. A wording the
 * app does not know is shown as the server wrote it, marked as such, rather than hidden.
 */
export function serverText(text: string, t: I18n['t']): string {
  // A pydantic or generator error may hold `; ` itself: taken whole.
  const whole = WHOLE.find(({ re }) => re.test(text));
  if (whole) return t(whole.key, { detail: whole.re.exec(text)?.[1] ?? '' });
  const parts = text.split('; ').map((part) => one(part, t));
  if (parts.every((part) => part !== null)) return parts.join('; ');
  return t('server.untranslated', { text });
}

/** XP Z12-013 lifecycle codes the app has a name for: 200 to 213. */
const PA_KEYS: Record<string, MessageKey> = {
  '200': 'pa.200',
  '201': 'pa.201',
  '202': 'pa.202',
  '203': 'pa.203',
  '204': 'pa.204',
  '205': 'pa.205',
  '206': 'pa.206',
  '207': 'pa.207',
  '208': 'pa.208',
  '209': 'pa.209',
  '210': 'pa.210',
  '211': 'pa.211',
  '212': 'pa.212',
  '213': 'pa.213',
};

/** A platform status as its code and name, the name in the app's language when it has one. */
export function platformStatus(pa: Pick<PAStatus, 'code' | 'name'>, t: I18n['t']): string {
  const key = PA_KEYS[pa.code];
  return `${pa.code} ${key ? t(key) : pa.name}`;
}
