# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-23

First release. Android: a signed APK on the release page, with a build provenance attestation.
iOS: build it from the source.

### Added

- Receipt capture with the camera, kept on the phone in SQLite, usable offline.
- Manual correction of merchant, date, total, VAT, currency, number and note, typed the way the
  device's region writes them.
- Demo mode, on by default: five sample invoices, no server and no network.
- Sync with the invoice-to-facturx API (`v0.1.1`): the server reads the photo, asks for a
  review when in doubt, refuses an invoice whose sums do not add up, makes the Factur-X and
  sends it to an e-invoicing platform. The app follows the platform's statuses and shares the
  Factur-X PDF.
- CSV export of every receipt with its status.
- English and French, including the app language picked in Android 13+ settings; dark mode.

### Known issues

- A network cut right after a receipt is sent can send the invoice twice, until
  invoice-to-facturx accepts an idempotency key.
- The app cannot correct every field the server checks: a misread SIREN, IBAN or VAT breakdown
  means a new photo, or a correction in the server's review page.

[0.1.0]: https://github.com/bakissalabs/expense-capture/releases/tag/v0.1.0
