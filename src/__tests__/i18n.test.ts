import { createI18n, type MessageKey } from '../i18n';
import { LOCALES, pickLocale } from '../i18n/locales';
import en from '../i18n/messages/en.json';
import app from '../../app.json';

const SAMPLE_VALUES = { count: 3, text: '57,17', version: '1.0.0', order: 'dayFirst', receipts: '3 invoices', toCheck: '1 to check',
  url: 'http://localhost:8000', status: '205 Approved', model: 'qwen4 (local)', reasons: 'amount', detail: 'checks fail', dataset: '1.1.0',
  role: 'seller', value: 'FR00', siren: '223385121', expected: 'FR29223385121', due: '2026-10-15', issued: '2026-09-15',
  line: 2, rate: '20', computed: '10.00', read: '12.00', total: '12.00',
};

describe('i18n', () => {
  it('formats every message in every locale', () => {
    for (const locale of LOCALES) {
      const { t } = createI18n(locale);
      for (const key of Object.keys(en) as MessageKey[]) {
        expect(t(key, SAMPLE_VALUES)).not.toBe('');
      }
    }
  });

  it('uses the plural forms of each language', () => {
    expect(createI18n('en').t('list.count', { count: 1 })).toBe('1 invoice');
    expect(createI18n('en').t('list.count', { count: 2 })).toBe('2 invoices');
    expect(createI18n('fr').t('list.count', { count: 0 })).toBe('0 facture');
    expect(createI18n('fr').t('list.count', { count: 2 })).toBe('2 factures');
    expect(createI18n('fr').t('list.count', { count: 1_000_000 })).toMatch(/^1\s000\s000 de factures$/);
  });

  it('writes the date pattern in the order of the region, in the words of the language', () => {
    expect(createI18n('en').t('expense.datePlaceholder', { order: 'monthFirst' })).toBe('MM/DD/YYYY');
    expect(createI18n('en').t('expense.datePlaceholder', { order: 'dayFirst' })).toBe('DD/MM/YYYY');
    expect(createI18n('fr').t('expense.datePlaceholder', { order: 'dayFirst' })).toBe('JJ/MM/AAAA');
  });

  it('follows the first preferred language the app has', () => {
    expect(pickLocale(['fr-CA', 'en-US'])).toBe('fr');
    expect(pickLocale(['de-DE', 'en-GB'])).toBe('en');
    expect(pickLocale(['de-DE'])).toBe('en');
    expect(pickLocale([])).toBe('en');
  });
});

describe('on an engine without Intl.PluralRules, like Hermes', () => {
  const native = Intl.PluralRules;

  afterEach(() => {
    Object.defineProperty(Intl, 'PluralRules', { value: native, configurable: true, writable: true });
  });

  it('still picks the CLDR plural form of every locale', () => {
    Object.defineProperty(Intl, 'PluralRules', { value: undefined, configurable: true, writable: true });
    jest.isolateModules(() => {
      // A fresh copy of the module, loaded after PluralRules is gone: only require() does that here.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { createI18n: isolated } = require('../i18n') as typeof import('../i18n');
      expect(Intl.PluralRules).not.toBe(native);
      expect(isolated('fr').t('list.count', { count: 1 })).toBe('1 facture');
      expect(isolated('fr').t('list.count', { count: 1_000_000 })).toMatch(/de factures$/);
      expect(isolated('en').t('list.count', { count: 0 })).toBe('0 invoices');
    });
  });

  it('declares to the system every language it has, so Android lists it per app', () => {
    const plugin = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-localization');
    expect(plugin?.[1]).toEqual({ supportedLocales: [...LOCALES] });
  });
});
