import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../../', import.meta.url)

/**
 * Reads the rules of all app stylesheets.
 * @returns {Promise<{ file: string, selectors: string[], body: string }[]>}
 */
async function readRules() {
    const folder = new URL('src/styles/', root)
    const files = (await readdir(folder)).filter((name) =>
        name.endsWith('.css')
    )
    const rules = []
    for (const file of files) {
        const css = await readFile(new URL(file, folder), 'utf8')
        const plain = css.replace(/\/\*[\s\S]*?\*\//g, '')
        for (const match of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            rules.push({
                file,
                selectors: match[1].split(',').map((part) => part.trim()),
                body: match[2]
            })
        }
    }
    return rules
}

test('pointer focus does not add a frame in the app or standalone pages', async () => {
    const rules = await readRules()
    const rings = rules.filter(
        (rule) =>
            rule.selectors.some((selector) => selector.includes(':focus')) &&
            /outline:\s*(?!none|0)[0-9.]+px|outline-offset:|box-shadow:\s*(?:inset\s+)?0 0 [0-9]+px/u.test(
                rule.body
            )
    )
    assert.deepEqual(rings, [])
    assert.ok(
        rules.some(
            (rule) =>
                rule.selectors.includes(':focus') &&
                /outline: none/.test(rule.body)
        )
    )
})

/**
 * Verifies the visible open buttons show the focus of their hidden inputs.
 */
test('the open buttons show the keyboard focus of their file inputs', async () => {
    const rules = await readRules()
    const html = await readFile(new URL('src/index.html', root), 'utf8')
    const plain = html.replace(/<!--[\s\S]*?-->/g, '')

    for (const selector of [
        '.file-pill:has(+ .sr-only:focus-visible)',
        "body:has(#fileInput:focus-visible) #dropZone [for='fileInput']",
        "body:has(#folderInput:focus-visible) #dropZone [for='folderInput']"
    ]) {
        assert.ok(
            rules.some(
                (rule) =>
                    rule.selectors.includes(selector) &&
                    /box-shadow: inset 0 -2px currentColor/.test(rule.body)
            ),
            selector
        )
    }
    const inputs = [...plain.matchAll(/<input\b[^>]*class="sr-only"[^>]*>/g)]
    assert.equal(inputs.length, 2)
    for (const input of inputs) {
        const id = input[0].match(/\bid="([^"]+)"/)[1]
        const before = plain.slice(0, input.index)
        const label = before.slice(before.lastIndexOf('<label'))
        assert.match(label, /<\/label>\s*$/)
        assert.match(label, /class="file-pill/)
        assert.ok(label.includes('for="' + id + '"'), id)
    }
})

test('keyboard focus uses a bottom line on actions, icons and search fields', async () => {
    const css = await readFile(new URL('src/styles/66-focus.css', root), 'utf8')
    for (const selector of [
        'button:not(.view-tab, [data-view-chip]):focus-visible',
        '.theme-switch:has(input:focus-visible)',
        '.viewer-sidebar__search:has(input:focus-visible)',
        '.bom-panel__search:has(input:focus-visible)'
    ]) {
        assert.ok(css.includes(selector), selector)
        const block = css.split(selector)[1].split('}')[0]
        assert.match(block, /box-shadow: inset 0 -2px/u)
        assert.doesNotMatch(
            block,
            /\b(?:padding|margin|transform|font-weight):/u
        )
    }
    assert.match(css, /@media \(forced-colors: active\)/u)
})

/**
 * Selection marks the tab edge without resizing it. Focus marks the label.
 */
test('switching a view changes the tab marker without moving the label', async () => {
    const rules = await readRules()
    for (const [tab, state] of [
        ['#viewTabs .view-tab', 'aria-selected'],
        ['#heroViewChips button', 'aria-pressed']
    ]) {
        const active = rules.find((rule) =>
            rule.selectors.includes(`${tab}[${state}='true']`)
        )
        assert.ok(active, tab)
        assert.match(active.body, /box-shadow:\s*inset/)
        assert.doesNotMatch(
            active.body,
            /\b(?:font[\w-]*|padding|margin|transform|gap):/
        )
        const focus = rules.find((rule) =>
            rule.selectors.some((selector) =>
                selector.endsWith(tab + ':focus-visible > span')
            )
        )
        assert.ok(focus, tab)
        assert.match(focus.body, /text-decoration:\s*underline 2px;/)
    }
})
