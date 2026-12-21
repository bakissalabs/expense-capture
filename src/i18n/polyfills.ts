// Hermes has no Intl.PluralRules, which every ICU plural message needs. The polyfill installs
// itself only where the engine lacks it, so Node (tests) keeps its own; the locale data must
// follow the polyfill and cover every locale in LOCALES.
import '@formatjs/intl-pluralrules/polyfill.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/fr.js';
