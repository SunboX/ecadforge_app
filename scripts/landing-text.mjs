import { LocalePreference } from '../src/LocalePreference.mjs'

// This runs at the end of the app shell, before loading the viewer module tree.
// The generator supplies only labels that contribute to the initial layout.
const locale = LocalePreference.read()
const labels = LANDING_LABELS[locale]
if (labels) {
    document.documentElement.lang = locale
    document.getElementById('localeSelect').value = locale
    document.getElementById('githubUrlInput').placeholder = labels['home.git']
    for (const node of document.querySelectorAll('[data-i18n]')) {
        const label = labels[node.dataset.i18n]
        if (label) node.textContent = label
    }
}
