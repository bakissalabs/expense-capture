# expense-capture

An Expo app that photographs receipts and invoices and keeps them on the phone, offline. You
check and correct the fields, then confirm. A demo mode fills the fields from recorded
extractions, so the app works with no server at all.

Work in progress: no release yet. Technical demo, not expense software, no warranty of any kind.

## Quick start

Needs Node 22.13 or later, and [uv](https://docs.astral.sh/uv/) for the translation check.
Native builds need Xcode (iOS) or Android Studio with JDK 17 (Android).

```sh
make setup        # npm ci
make check        # lint, types, tests, translations, app config
npx expo run:ios  # or run:android: generates the native projects, builds, starts the app
```

`ios/` and `android/` are generated from `app.json` by `npx expo prebuild` and never committed.
Change native settings in `app.json` or a config plugin, then run prebuild again.

## What it does

- **Capture**: the camera takes the photo, which moves from the camera cache into the app's
  document folder, so the system cannot clear it.
- **Correct**: merchant, date, total paid, VAT, currency, number and a note. Dates and amounts
  are typed the way the device's region writes them (`21/12/2026` and `12,50` in France,
  `12/21/2026` and `12.50` in the United States) and stored as `2026-12-21` and `12.50`.
  *Save for later* keeps a half-filled receipt; *Confirm* needs the merchant, the date and the
  total.
- **Offline list**: everything is in SQLite on the device. Nothing is sent anywhere, and the app
  makes no network call.
- **Demo mode**, on by default, in Settings: *Add a sample receipt* adds one of five bundled
  invoice photos, shown from the app bundle, with its recorded extraction, and a photo from
  the camera gets the next recorded extraction in turn, with a notice saying so. Without demo
  mode, a new photo comes with empty fields to fill in. One sample carries a handwritten
  correction of the amount due, which the app flags for review.
- **English and French**, following the device language; **dark mode**, following the system.

The samples come from the dataset of
[invoice-to-facturx](https://github.com/bakissalabs/invoice-to-facturx) (MIT): its photos,
reduced, and its ground truth in the shape of the API's `Extraction`. The fields keep the API's
names (`seller.name`, `totals.grand_total`, `marks`), so a recorded extraction and a live one
are the same JSON.

## The foundation

What a new Expo app needs before its first feature, set up here and worth copying.

| Concern | Choice | Where |
|---|---|---|
| SDK | Expo SDK 58, React Native 0.88, every version pinned exactly | `package.json` |
| Navigation | Expo Router: one file per screen | `src/app/` |
| Native projects | Continuous Native Generation: generated, never committed | `app.json`, `.gitignore` |
| Storage | expo-sqlite; migrations counted by `PRAGMA user_version`, each in a transaction | `src/db/database.ts` |
| Files | expo-file-system; paths stored relative to the document folder, which moves between installs on iOS | `src/storage/photos.ts` |
| Money | Decimal strings, never floats; one parser for every way an amount is typed or printed | `src/domain/money.ts` |
| Translations | ICU messages with intl-messageformat; checked by [i18n-gates](https://github.com/bakissalabs/i18n-gates) for missing keys, placeholders and CLDR plural forms (French needs `many`); Hermes has no `Intl.PluralRules`, so a FormatJS polyfill adds it; the system permission text is translated too | `src/i18n/`, `i18n-gates.toml` |
| Theme | Light and dark palettes, text contrast 4.5:1 or more on every background | `src/theme/` |
| Large text | No fixed heights on text: buttons and fields grow with the font; from 150 % the list stacks its rows and scrolls its buttons; tablets get two columns | `src/ui/`, `src/app/` |
| Tests | Jest with jest-expo and Testing Library; the SQL runs on a real SQLite (sql.js) | `src/__tests__/` |
| CI | `make check` on Ubuntu, no third-party action | `.github/workflows/ci.yml` |

Layout:

```text
src/app/          screens: list, capture, receipt, settings
src/domain/       amounts, dates, validation, the form; no React, no Expo
src/db/           schema, migrations, queries, settings
src/extraction/   the API types and the demo extractor
src/demo/         recorded extractions and their photos (assets/demo/)
src/i18n/         locales, messages, native permission strings
```

## License

MIT, see [LICENSE](LICENSE).
