import './polyfills';

import { useLocales } from 'expo-localization';
import { IntlMessageFormat } from 'intl-messageformat';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import en from './messages/en.json';
import fr from './messages/fr.json';
import { pickLocale, type Locale } from './locales';

export type MessageKey = keyof typeof en;
export type MessageValues = Record<string, string | number>;

const CATALOGS: Record<Locale, Record<MessageKey, string>> = { en, fr };

export interface I18n {
  /** The language of the messages. */
  locale: Locale;
  /**
   * The locale for numbers and dates: the device's own tag when it is in the same language
   * (`en-GB` writes dates day first), the message language otherwise.
   */
  formatLocale: string;
  t: (key: MessageKey, values?: MessageValues) => string;
}

/** Builds the translator for one locale; formatters are compiled once per message. */
export function createI18n(locale: Locale, formatLocale: string = locale): I18n {
  const cache = new Map<MessageKey, IntlMessageFormat>();
  const t = (key: MessageKey, values?: MessageValues): string => {
    let format = cache.get(key);
    if (!format) {
      format = new IntlMessageFormat(CATALOGS[locale][key], locale);
      cache.set(key, format);
    }
    return String(format.format(values));
  };
  return { locale, formatLocale, t };
}

const I18nContext = createContext<I18n>(createI18n('en'));

/** Follows the device language, and switches when the user changes it in the system settings. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const locales = useLocales();
  const value = useMemo(() => {
    const locale = pickLocale(locales.map((l) => l.languageTag));
    const device = locales.find((l) => l.languageCode === locale)?.languageTag ?? locale;
    return createI18n(locale, device);
  }, [locales]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}
