import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const FILE = '32-viewer-small-windows.css'

/**
 * Reads one stylesheet with single spaces and without comments.
 * @param {string} name File name below `src/`.
 * @returns {Promise<string>}
 */
async function readStyles(name) {
    const text = await readFile(
        new URL('../../src/' + name, import.meta.url),
        'utf8'
    )
    return text.replace(/\/\*.*?\*\//gsu, ' ').replace(/\s+/gu, ' ')
}

/**
 * Returns the rules of one media query, or those outside of all queries.
 * @param {string} css Stylesheet.
 * @param {string} [query] Condition of the media query.
 * @returns {string}
 */
function block(css, query = '') {
    if (!query)
        return css.replace(/@media [^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/gu, '')
    const start = css.indexOf('@media ' + query + ' {')
    assert.notEqual(start, -1, query)
    return /^@media [^{]*\{((?:[^{}]*\{[^}]*\})*)/u.exec(css.slice(start))[1]
}

/**
 * Returns the declarations of the rule whose selector ends as given.
 * @param {string} css Rules.
 * @param {string} ending End of the selector.
 * @returns {string}
 */
function rule(css, ending) {
    const found = [...css.matchAll(/([^{}]+)\{([^}]*)\}/gu)].find(
        ([, selector]) => selector.trim().endsWith(ending)
    )
    assert.ok(found, ending)
    return found[2]
}

test('the page grows and scrolls where the window leaves the drawing too little room', async () => {
    const css = await readStyles('styles/' + FILE)
    const shell = rule(block(css), '.app-shell')

    assert.match(shell, /(?:^| )height: auto;/u)
    assert.match(shell, /min-height: calc\(100vh - 1\.55rem\);/u)

    // The least height is that of a small window minus a strip to scroll at.
    assert.match(
        block(css),
        /--viewer-drawing-min-height: clamp\( ?18rem, 100vh - 4\.5rem, 28rem ?\);/u
    )
    const main = rule(block(css, '(min-width: 761px)'), '.viewer-main')
    assert.match(main, /min-height: var\(--viewer-drawing-min-height\);/u)
})

test('long lists scroll inside of the design area and do not stretch the page', async () => {
    const css = await readStyles('styles/' + FILE)

    assert.match(
        rule(block(css, '(min-width: 761px)'), '.viewer-main'),
        /contain: size;/u
    )
    // Below the drawing the sidebar has its own limit of the height.
    assert.match(
        rule(block(css, '(min-width: 861px)'), '.document-rail'),
        /contain: size;/u
    )
    assert.doesNotMatch(block(css, '(max-width: 860px)'), /contain: size;/u)
})

test('a phone held sideways shows the whole drawing', async () => {
    const css = await readStyles('styles/' + FILE)
    const phone = block(css, '(max-width: 760px) and (max-height: 40rem)')

    assert.match(
        rule(phone, '.viewer-main'),
        /min-height: var\(--viewer-drawing-min-height\);/u
    )
    assert.match(
        rule(phone, ':is(.schematic-svg, .pcb-svg)'),
        /min-height: 0;/u
    )
    assert.match(
        rule(phone, ':not(.is-viewer-fullscreen) .scene-3d__viewport'),
        /height: var\(--viewer-drawing-min-height\); min-height: 0;/u
    )
    assert.match(
        rule(phone, '.is-viewer-fullscreen .scene-3d__viewport'),
        /height: min\(360px, 100vh - 9\.5rem\); min-height: 0;/u
    )
})

test('fullscreen keeps the height of the window', async () => {
    const css = await readStyles('styles/' + FILE)
    const sized = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].filter(
        ([, selector]) =>
            /\.(?:app-shell|viewer-main|document-rail)$/u.test(selector.trim())
    )

    assert.ok(sized.length >= 4)
    for (const [, selector] of sized) {
        assert.match(selector, /:not\( ?\.is-viewer-fullscreen ?\)/u)
    }
})

test('the rules for small windows come after the layout they change', async () => {
    const imports = [
        ...(await readStyles('style.css')).matchAll(/styles\/([^']+)'/gu)
    ].map((match) => match[1])

    for (const earlier of [
        '10-layout.css',
        '20-viewer.css',
        '24-viewer-sidebar-responsive.css',
        '30-scene3d.css'
    ]) {
        assert.ok(imports.indexOf(earlier) < imports.indexOf(FILE), earlier)
    }
})
