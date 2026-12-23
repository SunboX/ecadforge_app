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

/**
 * Checks whether a rule draws a focus ring for one of its selectors.
 * @param {{ selectors: string[], body: string }} rule CSS rule.
 * @param {(selector: string) => boolean} matches Selector check.
 * @returns {boolean}
 */
function drawsRing(rule, matches) {
    return (
        /outline:\s*\d+px solid/.test(rule.body) && rule.selectors.some(matches)
    )
}

/**
 * Verifies focus rings stay visible in both themes.
 */
test('focus rings are drawn in full color', async () => {
    const rules = await readRules()
    const faint = rules
        .filter((rule) =>
            /outline(?:-color)?:[^;]*(?:rgba\(|\/\s*\d|transparent)/.test(
                rule.body
            )
        )
        .map((rule) => rule.file + ' ' + rule.selectors.join(', '))

    assert.deepEqual(faint, [])
    const ringColors = rules.filter((rule) => /--focus-ring:/.test(rule.body))
    assert.deepEqual(ringColors.map((rule) => rule.selectors.join()).sort(), [
        ':root',
        ":root[data-theme='dark']"
    ])
})

/**
 * Verifies the visible open buttons show the focus of their hidden inputs.
 */
test('the open buttons show the keyboard focus of their file inputs', async () => {
    const rules = await readRules()
    const html = await readFile(new URL('src/index.html', root), 'utf8')
    const plain = html.replace(/<!--[\s\S]*?-->/g, '')

    assert.ok(
        rules.some((rule) =>
            drawsRing(
                rule,
                (selector) =>
                    selector === '.file-pill:has(+ .sr-only:focus-visible)'
            )
        )
    )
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

/**
 * Verifies a control without its own outline has a surrounding or own ring.
 */
test('controls that remove their outline show the focus another way', async () => {
    const rules = await readRules()
    const bare = rules
        .filter((rule) => /outline:\s*(?:0|none)\b/.test(rule.body))
        .flatMap((rule) => rule.selectors)

    assert.ok(bare.length > 0)
    for (const selector of bare) {
        const owner = selector.split(/[\s:]/)[0]
        assert.ok(
            rules.some((rule) =>
                drawsRing(
                    rule,
                    (candidate) =>
                        candidate.startsWith(owner) &&
                        /:focus-(?:within|visible)/.test(candidate)
                )
            ),
            selector
        )
    }
})

/**
 * Verifies rings of controls in clipping areas stay inside of the control.
 */
test('rings of the viewer controls are drawn inside', async () => {
    const rules = (await readRules()).filter(
        (rule) => rule.file === '33-focus-rings.css'
    )

    assert.ok(rules.length > 1)
    for (const rule of rules) {
        assert.match(
            rule.body,
            /outline-offset:\s*-\d+px/,
            rule.selectors.join(', ')
        )
    }
})
