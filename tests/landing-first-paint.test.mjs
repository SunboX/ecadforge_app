import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { LandingPageText } from '../scripts/LandingPageText.mjs'

const page = await readFile(
    new URL('../src/index.html', import.meta.url),
    'utf8'
)

test('the initial page includes current labels before the app starts', async () => {
    assert.equal(
        await LandingPageText.apply(page),
        page,
        'Run npm run sync:structured-data'
    )
    assert.ok(
        page.indexOf('data-landing-text') < page.indexOf('src="/main.mjs"')
    )
})

test('the first paint respects stored and browser languages without fetching a dictionary', async () => {
    const script = page.match(
        /<script data-landing-text>([\s\S]*?)<\/script>/u
    )[1]
    for (const [saved, language, expected] of [
        ['de', 'en-US', 'de'],
        [null, 'pt-PT', 'pt-BR'],
        [null, 'fr-FR', 'fr'],
        ['invalid', 'unknown', 'en']
    ]) {
        const labels = JSON.parse(
            await readFile(
                new URL('../src/i18n/' + expected + '.json', import.meta.url),
                'utf8'
            )
        )
        const nodes = [
            'home.open',
            'view.schematic',
            'view.threeD',
            'legal.terms'
        ].map((i18n) => ({ dataset: { i18n } }))
        const elements = { localeSelect: {}, githubUrlInput: {} }
        const document = {
            documentElement: {},
            getElementById: (id) => elements[id],
            querySelectorAll: () => nodes
        }
        runInNewContext(script, {
            document,
            navigator: { language },
            localStorage: { getItem: () => saved }
        })
        assert.equal(document.documentElement.lang, expected)
        assert.equal(elements.localeSelect.value, expected)
        assert.equal(elements.githubUrlInput.placeholder, labels['home.git'])
        for (const node of nodes) {
            assert.equal(node.textContent, labels[node.dataset.i18n])
        }
    }
})

test('the viewer reserves no space before an empty document has rendered', async () => {
    const css = await readFile(
        new URL('../src/styles/64-start.css', import.meta.url),
        'utf8'
    )
    assert.match(
        css,
        /body:not\(\.is-viewer-mode\) #viewerStage\s*,[^{]*\{\s*display: none;/u
    )
})
