import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { UiIcon } from '../../src/UiIcon.mjs'

const source = new URL('../../src/', import.meta.url)
const html = await readFile(new URL('index.html', source), 'utf8')

/**
 * Inspect only resource references, not namespace URLs or attribution links.
 * @param {string} svg An icon, symbol or decoded mask.
 * @param {string} name Identifier for diagnostics.
 */
function checkArtwork(svg, name) {
    assert.match(svg, /<(?:path|rect|circle|polygon|polyline|line)\b/u, name)
    assert.doesNotMatch(svg, /@import|<(?:script|foreignObject)\b/iu, name)
    for (const [, url] of svg.matchAll(
        /(?:\b(?:href|src)\s*=\s*|url\(\s*)["']?([^"')\s>]+)/giu
    )) {
        assert.ok(url.startsWith('#'), name + ' loads ' + url)
    }
}

test('browser icons are local assets with self-contained artwork', async () => {
    const origin = 'https://app.invalid'
    const icons = [
        ...html.matchAll(/<link\b(?=[^>]*\brel=["'][^"']*\bicon\b)[^>]*>/giu)
    ]
    assert.ok(icons.length, 'Missing browser icon')
    for (const [link] of icons) {
        const href = link.match(/\bhref\s*=\s*["']([^"']+)["']/iu)?.[1]
        assert.ok(href, link)
        const asset = new URL(href, origin)
        assert.equal(asset.origin, origin, link)
        const file = new URL('.' + asset.pathname, source)
        const bytes = await readFile(file)
        assert.ok(bytes.length, link)
        if (asset.pathname.endsWith('.svg')) {
            checkArtwork(bytes.toString('utf8'), href)
        }
    }
})

test('every static and runtime control resolves its icon inside the document', () => {
    const sprite = html.match(
        /<svg\b[^>]*\bid="ui-icon-sprite"[^>]*>([\s\S]*?)<\/svg>/u
    )?.[1]
    assert.ok(sprite, 'Missing inline sprite')
    const ids = new Set()
    for (const [, id, artwork] of sprite.matchAll(
        /<symbol\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/gu
    )) {
        checkArtwork(artwork, id)
        ids.add(id)
    }
    assert.ok(ids.size, 'Empty sprite')
    const generated = Array.from(ids, (id) =>
        UiIcon.render(id.slice('ui-icon-'.length))
    )
    for (const markup of [html, ...generated]) {
        const uses = [...markup.matchAll(/<use\b[^>]*>/giu)]
        assert.ok(uses.length, 'Missing SVG reference')
        for (const [use] of uses) {
            const refs = [...use.matchAll(/\bhref\s*=\s*["']([^"']+)["']/giu)]
            assert.ok(refs.length, use)
            for (const [, url] of refs) {
                assert.ok(url.startsWith('#') && ids.has(url.slice(1)), use)
            }
        }
    }
})

test('the app and standalone dialog resolve CSS icon masks from embedded SVG', async () => {
    // Bundle each entry independently. A mask from the app cannot supply a
    // missing definition on a standalone page.
    const { outputFiles } = await build({
        absWorkingDir: fileURLToPath(source),
        entryPoints: ['style.css', 'styles/51-legal-dialog.css'],
        bundle: true,
        write: false,
        outdir: 'out'
    })
    for (const { path, text } of outputFiles) {
        const variables = new Set()
        for (const [, property, value] of text.matchAll(
            /(?:^|[;{])\s*(--icon-mask-[\w-]+|(?:-webkit-)?mask(?:-image)?)\s*:\s*([^;}]+)/gimu
        )) {
            if (property.startsWith('--')) {
                variables.add(property)
                assert.match(value, /^url\(/u, property)
            }
            for (const [, url] of value.matchAll(
                /url\(\s*["']?([^"')\s]+)/giu
            )) {
                assert.match(url, /^data:image\/svg\+xml,/u, property)
                checkArtwork(
                    decodeURIComponent(url.slice(url.indexOf(',') + 1)),
                    property
                )
            }
        }
        const references = [...text.matchAll(/var\(\s*(--icon-mask-[\w-]+)/gu)]
        assert.ok(references.length, 'No icon masks in ' + path)
        for (const [, name] of references) {
            assert.ok(variables.has(name), path + ' lacks ' + name)
        }
    }
})
