import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { OklchColor } from '../helpers/OklchColor.mjs'

/**
 * Reads one source file of the browser app.
 * @param {string} path Path below `src/`.
 * @returns {Promise<string>}
 */
async function readSource(path) {
    return readFile(new URL('../../src/' + path, import.meta.url), 'utf8')
}

/**
 * Reads the declarations of one style rule.
 * @param {string} css Stylesheet text.
 * @param {string} selector Complete selector of the rule.
 * @returns {Record<string, string>}
 */
function readRule(css, selector) {
    const start = css.indexOf('\n' + selector + ' {')
    assert.notEqual(start, -1, 'missing rule ' + selector)
    const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
    return Object.fromEntries(
        body
            .split(';')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
                const colon = line.indexOf(':')
                return [line.slice(0, colon), line.slice(colon + 1).trim()]
            })
    )
}

/**
 * Reads the markup of the message box and what surrounds it.
 * @returns {Promise<{ before: string, box: string, after: string }>}
 */
async function readBoxMarkup() {
    const html = (await readSource('index.html')).replace(/\s+/gu, ' ')
    const start = html.indexOf('<div class="viewer-status"')
    assert.notEqual(start, -1, 'missing message box')
    const end = html.indexOf('</div>', start) + '</div>'.length
    return {
        before: html.slice(0, start).trimEnd(),
        box: html.slice(start, end),
        after: html.slice(end).trimStart()
    }
}

test('the message over the document is a live region that is always there', async () => {
    const { box } = await readBoxMarkup()
    const region = /<p[^>]*id="viewerStatusMessage"[^>]*>(.*?)<\/p>/u.exec(box)

    assert.match(region[0], /role="status"/u)
    assert.match(region[0], /aria-live="polite"/u)
    // Screen readers miss a message in a region that appears together with it.
    assert.equal(region[1], '')
    assert.doesNotMatch(region[0], /\bhidden\b/u)
    assert.doesNotMatch(/^<div[^>]*>/u.exec(box)[0], /\bhidden\b|aria-hidden/u)

    const css = await readSource('styles/21-viewer-status.css')
    for (const selector of ['.viewer-status', '.viewer-status__message']) {
        const rule = readRule(css, selector)
        assert.notEqual(rule.display, 'none', selector)
        assert.equal(rule.visibility, undefined, selector)
    }
})

test('the empty message box cannot be seen or reached', async () => {
    const { box } = await readBoxMarkup()
    const button = /<button[^>]*id="viewerStatusDismiss"[^>]*>/u.exec(box)[0]
    assert.match(button, / hidden( |>)/u)

    const empty = readRule(
        await readSource('styles/21-viewer-status.css'),
        '.viewer-status'
    )
    for (const property of ['padding', 'border', 'background', 'box-shadow']) {
        assert.equal(empty[property], undefined, property)
    }
})

test('the message box can be closed with a labelled button', async () => {
    const { box } = await readBoxMarkup()
    const button = /<button[^>]*id="viewerStatusDismiss"[^>]*>/u.exec(box)
    const english = JSON.parse(await readSource('i18n/en.json'))

    assert.match(button[0], /type="button"/u)
    assert.match(
        button[0],
        /data-i18n-attr="aria-label:viewStatus\.dismiss,title:viewStatus\.dismiss"/u
    )
    assert.equal(
        /aria-label="([^"]+)"/u.exec(button[0])[1],
        english['viewStatus.dismiss']
    )
    // The label of the button is not part of the announced message.
    assert.ok(button.index > box.indexOf('</p>'))
})

test('the message box lies outside the panels it covers', async () => {
    const { before, after } = await readBoxMarkup()

    // A panel filters its backdrop and would become the frame of the box.
    assert.match(before, /<\/nav>$/u)
    assert.match(after, /^<section class="panel viewer-stage"/u)
})

test('the message box fits on narrow screens', async () => {
    const css = await readSource('styles/21-viewer-status.css')
    const box = readRule(css, '.viewer-status')
    const message = readRule(css, '.viewer-status__message')

    assert.equal(box.position, 'fixed')
    assert.equal(box.left, '1rem')
    assert.equal(box.right, '1rem')
    assert.equal(box.width, 'fit-content')
    assert.match(box['max-width'], /^\d+rem$/u)
    assert.equal(box['min-width'], undefined)
    // Long file names break, and long messages scroll inside the box.
    assert.equal(message['overflow-wrap'], 'anywhere')
    assert.equal(message['overflow-y'], 'auto')
    assert.match(message['max-height'], /^\d+vh$/u)
})

test('analytics consent keeps the green accept action and a neutral decline action', async () => {
    const privacy = await readSource('styles/49-privacy-controls.css')
    const shell = await readSource('styles/60-foundations.css')
    const accept = '.analytics-consent__actions [data-analytics-accept]'
    const decline =
        '.app-shell .analytics-consent__actions [data-analytics-decline]'

    assert.equal(readRule(privacy, accept).color, '#fff')
    for (const [state, green] of [
        ['', '#15803d'],
        [':hover', '#166534']
    ]) {
        const rule = readRule(privacy, accept + state)
        assert.equal(rule.background, green)
        assert.equal(rule['border-color'], green)
    }
    assert.equal(readRule(shell, decline).background, 'var(--surface)')
    assert.equal(
        readRule(shell, decline + ':hover').background,
        'var(--accent-soft)'
    )
    // A shell-wide color override would mask the accept action in both themes.
    assert.doesNotMatch(
        shell,
        /\.analytics-consent__actions button(?::hover)?\s*\{[^}]*(?:background|color)\s*:/u
    )
})

test('the message box covers the viewer but not the consent request', async () => {
    const css = await readSource('styles/21-viewer-status.css')
    const level = Number(readRule(css, '.viewer-status')['z-index'])
    const consent = readRule(
        await readSource('styles/49-privacy-controls.css'),
        '.analytics-consent'
    )
    const viewerLevels = (
        await Promise.all(
            [
                '24-viewer-sidebar.css',
                '25-kicad-pcb.css',
                '26-viewer-interaction-gate.css',
                '30-scene3d.css'
            ].map((file) => readSource('styles/' + file))
        )
    ).flatMap((viewerCss) =>
        [...viewerCss.matchAll(/z-index:\s*(\d+)/gu)].map((match) =>
            Number(match[1])
        )
    )

    assert.ok(viewerLevels.length > 0)
    assert.ok(level > Math.max(...viewerLevels))
    assert.ok(level < Number(consent['z-index']))

    // Both sit at the lower edge, so the message makes way for the request.
    assert.equal(readRule(css, '.viewer-status').bottom, consent.bottom)
    const moved = readRule(
        css,
        'body:has(.analytics-consent:not([hidden])) .viewer-status'
    )
    assert.equal(moved.top, '1rem')
    assert.equal(moved.bottom, 'auto')
})

test('messages are readable in the light and the dark theme', async () => {
    const light = await readSource('styles/21-viewer-status.css')
    const dark = await readSource('styles/41-theme-viewer.css')
    const palette = readRule(
        await readSource('styles/40-theme.css'),
        ":root[data-theme='dark']"
    )
    const info = '.viewer-status[data-status]'
    const error = ".viewer-status[data-status='error']"
    const rules = {
        'light info': readRule(light, info),
        'light error': readRule(light, error),
        'dark info': readRule(dark, "[data-theme='dark'] " + info),
        'dark error': readRule(dark, "[data-theme='dark'] " + error)
    }

    for (const [name, rule] of Object.entries(rules)) {
        const [color, background] = [rule.color, rule.background].map((value) =>
            value.replace(
                /^var\((--[a-z-]+)\)$/u,
                (_match, variable) => palette[variable]
            )
        )
        // Only opaque colors keep the drawing below from shining through.
        assert.match(color, /^#[0-9a-f]{6}$/u, name)
        assert.match(background, /^#[0-9a-f]{6}$/u, name)
        const contrast = OklchColor.contrast(color, background)
        assert.ok(contrast >= 4.5, name + ': ' + contrast)
    }
    assert.notEqual(rules['light info'].color, rules['light error'].color)
    assert.notEqual(rules['dark info'].color, rules['dark error'].color)
})
