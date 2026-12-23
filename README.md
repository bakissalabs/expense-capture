# expense-capture

An Expo app, *Invoice Scan* on the phone, that photographs invoices and keeps them there. The
[invoice-to-facturx](https://github.com/bakissalabs/invoice-to-facturx) API reads them; you
check and correct the fields, then confirm, and the invoice goes on to Factur-X and an
e-invoicing platform. Without a server, a demo mode fills the fields from sample invoices.

Technical demo, not expense software, no warranty of any kind. The app is in no store.

## Try it

**1. Watch it.** The demo video (2 min 14 s, no sound),
[`expense-capture-demo.mp4`](https://github.com/bakissalabs/expense-capture/releases/download/v0.1.0/expense-capture-demo.mp4),
attached to the `v0.1.0` release: the server's reading, a review, the Factur-X, the sending to
the platform, the CSV export and a photo. Its script is in
[`docs/demo-video.md`](docs/demo-video.md).

**2. On an Android phone, with the APK.** Each release carries a signed APK, built from the
tagged commit by this repository's [release workflow](.github/workflows/release.yml), which
also attests where it was built. Download `expense-capture-v0.1.0.apk` from the
[releases](https://github.com/bakissalabs/expense-capture/releases), then check its provenance
with the [GitHub CLI](https://cli.github.com/) before installing it:

```sh
gh attestation verify expense-capture-v0.1.0.apk --repo bakissalabs/expense-capture \
  --signer-workflow bakissalabs/expense-capture/.github/workflows/release.yml \
  --source-ref refs/tags/v0.1.0
```

It fails unless the file was built by this repository's release workflow, from the tag. Then install the
APK: open it on the phone and allow installs from that app when Android asks, or over USB with
`adb install expense-capture-v0.1.0.apk`. It runs on Android 7 or later, phones and x86_64
emulators. The app opens in demo mode, with no server: *Add a sample invoice*, or photograph
any invoice and get the next sample's fields. Every release is signed with
the same demo key; `apksigner verify --print-certs` must show its certificate's SHA-256:
`c2c1d4d455af6ab16e11dd4910b9ef3ea6eca337c1de1243831e7c57542a2d70`.

**3. On iOS, and the whole chain, from the source.** No iOS build is distributed. With Xcode,
run the app in the simulator (or on your own iPhone, signed with your team):

```sh
make setup
npx expo run:ios
```

For the server side, run the [invoice-to-facturx](https://github.com/bakissalabs/invoice-to-facturx)
API on the same Mac (`make up` in its repository: the API and a mock e-invoicing platform on
port 8000), then turn demo mode off in Settings, as
[The extraction server](#the-extraction-server) explains, which also says what a phone needs
to reach it.

`eas.json` keeps the EAS build profiles (`preview` builds an APK); it has no `submit` profile,
since nothing goes to a store.

### Known limits

Sending is retried after a network error. If the connection drops right after an invoice was
sent, before the server's answer arrives, the app cannot tell whether it arrived and sends it
again, so the server can create the invoice twice. This holds until invoice-to-facturx accepts
an idempotency key (planned for its `v0.1.2`). A send that simply got no answer in time is not
retried on its own: it waits for *Send again*.

The app corrects the merchant, date, total, VAT, currency, number and note. If the server misread
another field it checks (a SIREN, an IBAN, the VAT breakdown), it keeps refusing the invoice: take
the photo again, or correct the field in the server's own review page.

## Quick start

Needs Node 22.13 or later, and [uv](https://docs.astral.sh/uv/) for the translation check.
Native builds need Xcode (iOS) or Android Studio with JDK 17 (Android).

```sh
make setup        # npm ci
make check        # lint, types, tests, translations, app config
npx expo run:ios  # or run:android: generates the native projects, builds, starts the app
make e2e          # Maestro flows on the running simulator or emulator, see below
```

`ios/` and `android/` are generated from `app.json` by `npx expo prebuild` and never committed.
Change native settings in `app.json` or a config plugin, then run prebuild again.

## What it does

- **Capture**: the camera takes the photo, which moves from the camera cache into the app's
  document folder, so the system cannot clear it.
- **Correct**: merchant, date, total paid, VAT, currency, number and a note. Dates and amounts
  are typed the way the device's region writes them (`21/12/2026` and `12,50` in France,
  `12/21/2026` and `12.50` in the United States) and stored as `2026-12-21` and `12.50`.
  *Save for later* keeps a half-filled invoice; *Confirm* needs the merchant, the date and the
  total.
- **Offline first**: everything is in SQLite on the device and works with no network. A photo
  taken offline waits, and goes to the server at the next sync.
- **Extraction and sync**, with demo mode off: the photo goes to the API set in Settings, which
  reads it with its model (a local one by default) and runs its checks. The invoice shows
  *Being read by the server*, then fills in with what the model read and the model's name. When
  the server asks for a check (a handwritten correction, a failed check), confirming the
  invoice answers it: an approval if you changed nothing, otherwise a correction of the whole
  invoice with your fields, which the server checks again and may refuse, with its reason
  shown on the invoice. The list then follows the invoice to its Factur-X and through the
  platform's lifecycle statuses (XP Z12-013), and the invoice can share its Factur-X PDF. Sync
  runs when the list opens, every 5 seconds while the server reads or sends an invoice, every
  30 while only the platform has something left to do, and on *Sync now* or a pull. While a
  invoice waits for review, a field you left empty takes what the server read; one you filled
  in is never overwritten. An invoice the server accepted with no review shows *Accepted by
  the server* rather than *To check*, as long as its fields are still the ones it read. The
  server's review reasons, refusals and platform statuses are shown in the app's language;
  a wording the app does not know is shown as the server wrote it.
- **CSV export**: *Export CSV* shares every invoice as a CSV file (UTF-8 with a byte order mark,
  ISO dates, amounts with a dot, fixed English column names, the server's status per invoice).
  A cell that a spreadsheet would run as a formula is prefixed with `'`.
- **Demo mode**, on by default, in Settings: *Add a sample invoice* adds one of five bundled
  invoice photos, and a photo from the camera gets the next sample's fields in turn, with a
  notice saying so. One sample carries a handwritten correction of the amount due, which the
  app flags for review.
- **English and French**, following the device language, or the one picked for the app in
  Android 13+ settings; **dark mode**, following the system.

### What demo mode shows

The samples are invoices of the invoice-to-facturx dataset (MIT): their photos, reduced, and
**their ground truth**, in the shape of the API's `Extraction`. Demo mode shows what each
invoice says, not what a model read from the photo: no model runs, and a model's reading can
differ. To see a real reading, turn demo mode off: the API then reads the same sample invoice
from its own full photo. `scripts/demo-samples.mjs` rewrites the samples from a running API.
The fields keep the API's names (`seller.name`, `totals.grand_total`, `marks`), so a sample
and a real extraction are the same JSON.

## The extraction server

Run the [invoice-to-facturx](https://github.com/bakissalabs/invoice-to-facturx) API (`v0.1.1`)
with its own instructions (`make up` starts it with its platform mock). Then, in Settings, turn
demo mode off, type the server's address and tap *Save and test*. The default address reaches
the Mac running the simulator: `http://localhost:8000` from the iOS simulator,
`http://10.0.2.2:8000` from the Android emulator. `make up` publishes the API on the Mac's
loopback address only: for a phone, publish it on the local network too (a Compose override
with `ports: !override ["8000:8000"]`), then use the Mac's address on that network.

The server reads with a local model by default, so no photo leaves your network. By default it
answers from its recorded model answers, which cover the sample invoices only: to read a new
photo, start it with `EXTRACT_LLM_MODE=live` and its local model running.
Plain HTTP is allowed for this: on iOS to local network addresses only
(`NSAllowsLocalNetworking`), on Android to any address (`usesCleartextTraffic`), since a local
server's address is not known in advance. Use HTTPS for a server outside your network.

## End-to-end tests

[Maestro](https://maestro.dev) flows in `.maestro/` drive the release build on a simulator or
emulator: `capture` (demo mode, camera), `correction` (an invalid amount, a handwritten
correction), `sync` (two samples read by the API, one sent on its own, one corrected after
review, both up to the platform's last status) and `export` (the CSV share sheet).

```sh
make e2e API_URL=http://localhost:8000                    # iOS simulator
make e2e API_URL=http://10.0.2.2:8000 DEVICE=emulator-5554  # Android emulator
```

They drive the build already on the device, which may be an old one. Add `APP=` with the path
of the `.apk` or simulator `.app`, and `DEVICE=`, to install it there first; the run stops if
the install fails.

## Updates

`expo-updates` is set up for over-the-air updates of the JavaScript: the runtime version
follows the app version (`appVersion` policy), so an update only reaches builds of the same
version, and each build asks its channel (`production` in `app.json`; `preview` and
`production` profiles in `eas.json`). The update server's address and project ID come from
`eas init` and `eas update:configure`; until then the app checks for nothing. No update is
published from this repository.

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
| Network | One typed client for the API contract, every extraction it returns checked against it; a timeout on each call; no answer and a refusal told apart, so only the first is retried | `src/extraction/api.ts` |
| Sync | One invoice at a time, re-read under a lock before it moves, its server ID stored before anything else; the server checked before a send, and one that got no answer in time waits for the user rather than going again on its own | `src/sync/sync.ts` |
| Tests | Jest with jest-expo and Testing Library; the SQL runs on a real SQLite (sql.js); Maestro for the flows on devices | `src/__tests__/`, `.maestro/` |
| CI | `make check` on Ubuntu, no third-party action | `.github/workflows/ci.yml` |
| Updates | expo-updates, runtime version from the app version, one channel per build profile | `app.json`, `eas.json` |

Layout:

```text
src/app/          screens: list, capture, invoice, settings
src/domain/       amounts, dates, validation, the form; no React, no Expo
src/db/           schema, migrations, queries, settings
src/extraction/   the API client, its types and the demo extractor
src/sync/         sending invoices, following them, answering reviews
src/export/       CSV and sharing
src/demo/         sample invoices and their photos (assets/demo/)
src/i18n/         locales, messages, native permission strings
.maestro/         end-to-end flows
```

## License

MIT, see [LICENSE](LICENSE).
