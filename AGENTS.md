This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

```bash
npx expo install <package>  # ALWAYS use instead of npm add: resolves SDK-compatible versions; then pin the exact version
make check                  # lint, types, tests, translations, app config: run before every pull request
npx expo run:ios            # or run:android: local native build
```

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/`: every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Rules

- `ios/` and `android/` are generated (Continuous Native Generation) and never committed. Configure native behavior in `app.json` and config plugins.
- Every user-facing string goes in `src/i18n/messages/en.json` and `fr.json`, as an ICU message; `make check` runs i18n-gates on them.
- Amounts are decimal strings (`12.50`) and dates ISO strings (`2026-12-21`), never floats or `Date` in storage.
- The app calls one server only: the invoice-to-facturx API set in Settings, and only with demo mode off. Builds run locally; OTA updates are configured but never published from here.
- Prefer recommended Expo modules over third-party libraries. Docs: https://docs.expo.dev/versions/latest/index.md
