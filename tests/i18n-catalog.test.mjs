import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { AppControllerMessages } from '../src/AppControllerMessages.mjs'
import { GitSourceError } from '../src/GitSourceError.mjs'
import { UiText } from '../src/ui/UiText.mjs'

const root = new URL('../', import.meta.url)
const sourceRoot = new URL('src/', root)
const catalogRoot = new URL('src/i18n/', root)

// Source files that look up messages mention one of these names.
const TRANSLATION_LOOKUP = /\btranslate\b|\bUiText\b|\blabelKey\b|\bI18n/

/**
 * Loads every locale catalog shipped in src/i18n.
 * @returns {Promise<Map<string, Record<string, unknown>>>}
 */
async function loadCatalogs() {
    const fileNames = (await readdir(catalogRoot))
        .filter((fileName) => fileName.endsWith('.json'))
        .sort()
    const catalogs = new Map()
    for (const fileName of fileNames) {
        const raw = await readFile(new URL(fileName, catalogRoot), 'utf8')
        catalogs.set(fileName.replace(/\.json$/, ''), JSON.parse(raw))
    }
    return catalogs
}

/**
 * Returns the English fallback messages the app uses when a key is missing.
 * @returns {Record<string, string>}
 */
function fallbackMessages() {
    return {
        ...UiText.fallbackMessages(),
        ...AppControllerMessages.fallbackMessages(),
        ...GitSourceError.messages()
    }
}

/**
 * Returns the sorted placeholder names of one message.
 * @param {unknown} message Message text.
 * @returns {string[]}
 */
function placeholderNames(message) {
    return [...String(message).matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
}

/**
 * Lists source files below one directory, skipping the locale catalogs.
 * @param {URL} directory Directory to walk.
 * @returns {Promise<URL[]>}
 */
async function listSourceFiles(directory) {
    const files = []
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (entry.name === 'i18n') continue
            files.push(
                ...(await listSourceFiles(new URL(entry.name + '/', directory)))
            )
        } else if (/\.(mjs|html)$/.test(entry.name)) {
            files.push(new URL(entry.name, directory))
        }
    }
    return files
}

/**
 * Collects message keys that source files name literally.
 * @param {Set<string>} groups Message key groups, such as "sidebar".
 * @returns {Promise<Map<string, string>>} Key to the first file naming it.
 */
async function collectSourceKeys(groups) {
    const groupPattern = [...groups].join('|')
    const literalPattern = new RegExp(
        '[\'"`]((?:' + groupPattern + ')\\.[A-Za-z][\\w-]*)[\'"`]',
        'g'
    )
    const attributePattern = /data-i18n(?:-attr)?="([^"]+)"/g
    const keys = new Map()
    const remember = (key, file) => {
        if (!keys.has(key)) keys.set(key, file.href.slice(root.href.length))
    }
    for (const file of await listSourceFiles(sourceRoot)) {
        const text = await readFile(file, 'utf8')
        if (file.pathname.endsWith('.html')) {
            for (const match of text.matchAll(attributePattern)) {
                // Attribute lists look like "aria-label:key,title:key".
                for (const part of match[1].split(',')) {
                    remember(part.split(':').pop().trim(), file)
                }
            }
            continue
        }
        if (!TRANSLATION_LOOKUP.test(text)) continue
        for (const match of text.matchAll(literalPattern)) {
            remember(match[1], file)
        }
    }
    return keys
}

test('every locale catalog lists every fallback message', async () => {
    const catalogs = await loadCatalogs()
    const fallback = fallbackMessages()

    assert.ok(catalogs.size >= 7, 'expected the shipped locale catalogs')
    for (const [locale, messages] of catalogs) {
        const missing = Object.keys(fallback).filter(
            (key) => !Object.hasOwn(messages, key)
        )
        assert.deepEqual(missing, [], locale + ' lacks fallback keys')
    }
})

test('locale catalogs share one key set of non-empty strings', async () => {
    const catalogs = await loadCatalogs()
    const englishKeys = Object.keys(catalogs.get('en')).sort()

    for (const [locale, messages] of catalogs) {
        assert.deepEqual(Object.keys(messages).sort(), englishKeys, locale)
        for (const [key, value] of Object.entries(messages)) {
            assert.equal(typeof value, 'string', locale + ' ' + key)
            assert.notEqual(value.trim(), '', locale + ' ' + key)
        }
    }
})

test('English catalog matches the English fallback messages', async () => {
    const english = (await loadCatalogs()).get('en')

    for (const [key, value] of Object.entries(fallbackMessages())) {
        assert.equal(english[key], value, key)
    }
})

test('translations keep the placeholders of the English messages', async () => {
    const catalogs = await loadCatalogs()
    const english = catalogs.get('en')

    for (const [locale, messages] of catalogs) {
        for (const [key, value] of Object.entries(english)) {
            assert.deepEqual(
                placeholderNames(messages[key]),
                placeholderNames(value),
                locale + ' ' + key
            )
        }
    }
})

test('every message key named in the source exists in the catalogs', async () => {
    const english = (await loadCatalogs()).get('en')
    const groups = new Set(Object.keys(english).map((key) => key.split('.')[0]))
    const sourceKeys = await collectSourceKeys(groups)
    const unknown = [...sourceKeys]
        .filter(([key]) => !Object.hasOwn(english, key))
        .map(([key, file]) => key + ' in ' + file)

    assert.ok(sourceKeys.size > 100, 'expected message keys in the source')
    assert.deepEqual(unknown, [])
})

test('German catalog spells PCB tool labels with umlauts', async () => {
    const german = (await loadCatalogs()).get('de')

    assert.equal(german['pcbView.traceLengths'], 'Leiterbahnlängen')
    assert.equal(german['sidebar.openDocuments'], 'Geöffnete Dokumente')
    assert.equal(
        german['export.doneWithWarningsOther'],
        '{fileName} mit {count} Warnungen exportiert'
    )
})
