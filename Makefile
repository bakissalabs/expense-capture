# Everything the CI runs, runnable on a laptop: `make setup` once, then `make check`.
# i18n-gates needs uv (https://docs.astral.sh/uv/); its version is pinned here and in CI.

I18N_GATES := i18n-gates@1.1.0

.PHONY: setup check lint typecheck test i18n config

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
