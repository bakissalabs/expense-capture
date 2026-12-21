/** The languages the app is translated into; the first is the source and the fallback. */
export const LOCALES = ['en', 'fr'] as const;

export type Locale = (typeof LOCALES)[number];

/**
 * Picks the first of the user's preferred languages the app has, or English. Takes BCP 47
 * tags (`fr-CA`, `en-GB`) in the user's order of preference.
 */
export function pickLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const language = tag.split('-')[0]?.toLowerCase();
    const match = LOCALES.find((l) => l === language);
    if (match) return match;
  }
  return LOCALES[0];
}
