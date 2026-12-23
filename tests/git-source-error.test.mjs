import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { AppController } from '../src/AppController.mjs'
import { AppControllerMessages } from '../src/AppControllerMessages.mjs'
import { GitHubSourceLoader } from '../src/GitHubSourceLoader.mjs'
import { GitSourceError } from '../src/GitSourceError.mjs'
import { AppState } from '../src/core/AppState.mjs'

/**
 * Creates a language service from one shipped language file.
 * @param {string} locale Locale name.
 * @returns {Promise<{ translate: (key: string) => string }>}
 */
async function createLanguage(locale) {
    const file = new URL('../src/i18n/' + locale + '.json', import.meta.url)
    const messages = JSON.parse(await readFile(file, 'utf8'))
    return { translate: (key) => messages[key] || key }
}

/**
 * Verifies the English text stays the message of the error.
 */
test('GitSourceError carries its English text, key and values', () => {
    const error = new GitSourceError('fileHttp', {
        provider: 'GitLab',
        status: 404
    })

    assert.ok(error instanceof Error)
    assert.equal(
        error.message,
        'GitLab returned HTTP 404 for the requested ECAD file.'
    )
    assert.equal(error.messageKey, 'git.error.fileHttp')
    assert.deepEqual(error.messageValues, { provider: 'GitLab', status: 404 })
})

/**
 * Verifies the page shows errors in its language and falls back to English.
 */
test('error texts follow the language of the page', async () => {
    const german = await createLanguage('de')
    const error = new GitSourceError('noDesign', { provider: 'GitHub' })

    assert.equal(
        AppControllerMessages.getErrorMessage(error, german),
        'Dieser GitHub-Ordner enthält keine unterstützte ECAD-Datei.'
    )
    assert.equal(AppControllerMessages.getErrorMessage(error), error.message)
    assert.equal(
        AppControllerMessages.getErrorMessage(error, {
            translate: (key) => key
        }),
        error.message
    )
    assert.equal(
        AppControllerMessages.getErrorMessage(new Error('Broken row'), german),
        'Broken row'
    )
    assert.equal(
        AppControllerMessages.getErrorMessage('Fertiger Text', german),
        'Fertiger Text'
    )
    assert.equal(
        AppControllerMessages.getErrorMessage(null, german),
        'Unknown parser error.'
    )
})

/**
 * Verifies a wrong Git address is explained in the language of the page.
 */
test('a wrong Git address is reported in the language of the page', async () => {
    const state = new AppState()
    let openAddress = async (_url) => {}
    const controller = new AppController({
        view: {
            bindFileSelection() {},
            bindDrop() {},
            bindGitHubOpen: (callback) => (openAddress = callback),
            bindViewChange() {},
            hasLocaleSelect: () => false,
            setStatus() {},
            setVersion() {},
            render() {}
        },
        state,
        parser: { parseEntries: async () => null },
        githubSourceLoader: new GitHubSourceLoader({
            fetcher: async () => ({ ok: false, status: 404 })
        }),
        i18n: await createLanguage('de')
    })

    await controller.init()

    await openAddress('https://example.org/board')
    assert.equal(state.getSnapshot().parseStatus, 'error')
    assert.match(
        state.getSnapshot().statusMessage,
        /^Unterstützt werden nur Blob- und Tree-URLs/
    )

    await openAddress('https://github.com/acme/demo/tree/main/hardware')
    assert.equal(
        state.getSnapshot().statusMessage,
        'GitHub hat für den angeforderten GitHub-Ordner HTTP 404 zurückgegeben.'
    )
})
