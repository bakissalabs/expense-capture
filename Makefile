# Everything the CI runs, runnable on a laptop: `make setup` once, then `make check`.
# i18n-gates needs uv (https://docs.astral.sh/uv/); its version is pinned here and in CI.

I18N_GATES := i18n-gates@1.1.0

.PHONY: setup check lint typecheck test i18n config e2e

setup:
	npm ci

check: lint typecheck test i18n config

lint:
	npx eslint src eslint.config.js --max-warnings 0

typecheck:
	npx tsc --noEmit

test:
	npx jest --ci

i18n:
	uvx $(I18N_GATES) check

# Resolves app.json and its config plugins, as a native build would.
config:
	npx expo config --type public > /dev/null

# End-to-end flows on a booted simulator or emulator with the app installed: capture,
# correction, sync and export (`.maestro/`). Needs Maestro (https://maestro.dev) and, for the
# sync flow, the invoice-to-facturx API at API_URL, as the device sees it: the iOS simulator
# shares the Mac's network, the Android emulator reaches it at 10.0.2.2.
API_URL ?= http://localhost:8000
DEVICE ?=

e2e:
	MAESTRO_CLI_NO_ANALYTICS=1 maestro $(if $(DEVICE),--device $(DEVICE)) test -e API_URL=$(API_URL) .maestro

