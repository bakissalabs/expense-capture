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
# APP, the .apk or simulator .app to test, is installed first, and the run stops if that
# fails: without it, the flows drive whatever build the device already has, old or not. It
# needs DEVICE, so that the build is installed on the very device Maestro drives.
API_URL ?= http://localhost:8000
DEVICE ?=
APP ?=

e2e:
ifneq ($(APP),)
	$(if $(DEVICE),,$(error APP needs DEVICE, the device to install it on))
	$(if $(filter %.apk,$(APP)),adb -s $(DEVICE) install -r,xcrun simctl install $(DEVICE)) "$(APP)"
endif
	MAESTRO_CLI_NO_ANALYTICS=1 maestro $(if $(DEVICE),--device $(DEVICE)) test -e API_URL=$(API_URL) .maestro

