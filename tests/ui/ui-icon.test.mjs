import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { UiIconSprite } from '../../scripts/UiIconSprite.mjs'
import { UiIcon } from '../../src/UiIcon.mjs'

const html = await readFile(
    new URL('../../src/index.html', import.meta.url),
    'utf8'
)
const sprite =
    html.match(
        /<body[^>]*>\s*<!-- UI icons -->\s*<!-- prettier-ignore -->\s*([\s\S]*?)\s*<!-- \/UI icons -->/u
    )?.[1] || ''
const names = [...sprite.matchAll(/<symbol id="ui-icon-([^"]+)"/gu)].map(
    (match) => match[1]
)

test('the checked-in icon sprite matches the selected outlines and includes their license', async () => {
    assert.equal(
        sprite,
        await UiIconSprite.build(),
        'Run npm run sync:icons after changing the icon set.'
    )
    assert.match(
        sprite,
        /width="0" height="0" style="position: absolute" aria-hidden="true"/u
    )
    assert.match(sprite, /MIT License[\s\S]*Copyright[\s\S]*Paweł Kuna/u)
    const masks = await readFile(
        new URL('../../src/styles/01-icon-masks.css', import.meta.url),
        'utf8'
    )
    assert.equal(masks, await UiIconSprite.buildMasks())
    const legal = await readFile(
        new URL('../../src/styles/51-legal-dialog.css', import.meta.url),
        'utf8'
    )
    assert.ok(legal.startsWith(await UiIconSprite.buildMasks(['x'])))
    assert.match(legal, /mask: var\(--icon-mask-x\)/u)
    assert.equal(new Set(names).size, names.length)
    assert.equal([...html.matchAll(/<symbol\b/gu)].length, names.length)
    assert.doesNotMatch(sprite, /(?:<script|<image|<foreignObject|\shref=)/iu)
})

test('static actions and rendered controls refer to the same local symbols', () => {
    const icons = [
        ...html.matchAll(
            /<svg\b[^>]*data-icon="([^"]+)"[^>]*>[\s\S]*?<\/svg>/gu
        )
    ]
    assert.ok(icons.length)
    for (const [svg, name] of icons) {
        assert.ok(names.includes(name), name)
        assert.match(svg, /aria-hidden="true"/u)
        const reference = 'href="#ui-icon-' + name + '"'
        assert.ok(svg.includes(reference), name)
        assert.ok(UiIcon.render(name).includes(reference), name)
    }
    for (const name of [
        'arrow-up',
        'arrow-down',
        'selector',
        'search',
        'eye',
        'eye-off',
        'check'
    ]) {
        assert.ok(names.includes(name), name)
    }
})

test('an icon does not add an accessible name or accept markup as an attribute', () => {
    const svg = UiIcon.render('arrow-up', 'icon bom-table__sort-indicator', 18)
    assert.match(svg, /aria-hidden="true"/u)
    assert.match(svg, /width="18" height="18"/u)
    assert.throws(() => UiIcon.render('bad"name'), TypeError)
    assert.throws(() => UiIcon.render('eye', 'invalid"class'), TypeError)
    assert.throws(() => UiIcon.render('eye', 'icon', -1), TypeError)
})
