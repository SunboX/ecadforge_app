import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { DocumentRailRenderer } from '../../src/ui/DocumentRailRenderer.mjs'
import { HeroPreviewRenderer } from '../../src/ui/HeroPreviewRenderer.mjs'
import { OklchColor } from '../helpers/OklchColor.mjs'

const TEXT_COLORS = ['#000080', '#800000', '#000000']
const LINE_COLORS = ['#0000ff', '#1f2430']
const SYMBOL_FILL = '#ffffb0'

/**
 * Loads a fake CircuitJSON schematic whose rows state their own colors.
 * @returns {object} Loaded document model.
 */
function loadColoredSchematic() {
    const rows = [
        ...TEXT_COLORS.map((color, index) => ({
            type: 'schematic_text',
            schematic_text_id: 'text_' + index,
            text: 'NOTE_' + index,
            position: { x: 0, y: index * 12 },
            font_size: 10,
            color
        })),
        ...LINE_COLORS.map((color, index) => ({
            type: 'schematic_line',
            schematic_line_id: 'line_' + index,
            x1: 0,
            y1: index * 12,
            x2: 50,
            y2: index * 12,
            color
        })),
        {
            type: 'schematic_rect',
            schematic_rect_id: 'rect_1',
            center: { x: 25, y: 10 },
            width: 60,
            height: 40,
            is_filled: true,
            color: TEXT_COLORS[1],
            fill_color: SYMBOL_FILL
        }
    ]
    return EcadParserService.parseArrayBuffer(
        'colored-sheet.json',
        new TextEncoder().encode(JSON.stringify(rows)).buffer
    )
}

/**
 * Reads how the dark theme derives one kind of authored schematic paint.
 * @param {'stroke' | 'fill'} attribute Paint attribute.
 * @returns {Promise<(color: string) => string>} Paint derivation.
 */
async function readDarkPaint(attribute) {
    const css = await readFile(
        new URL('../../src/styles/41-theme-viewer.css', import.meta.url),
        'utf8'
    )
    const rule = new RegExp(
        String.raw`\[data-theme='dark'\]\s+\.schematic-svg--circuitjson\s+` +
            String.raw`\[${attribute}\]:not\([^)]*\)\s*\{\s*${attribute}:\s*` +
            String.raw`oklch\(\s*from var\(--schematic-authored-${attribute}\)` +
            String.raw`\s*calc\(([\d.]+) - ([\d.]+) \* l\) c h\s*\);`,
        'u'
    ).exec(css)
    assert.ok(rule, 'missing dark rule for authored ' + attribute)
    return (color) =>
        OklchColor.invertLightness(color, Number(rule[1]), Number(rule[2]))
}

/**
 * Reads the canvas color of the dark theme.
 * @returns {Promise<string>} Hex color.
 */
async function readDarkCanvas() {
    const css = await readFile(
        new URL('../../src/styles/40-theme.css', import.meta.url),
        'utf8'
    )
    return /--canvas:\s*(#[0-9a-f]{6});/u.exec(css)[1]
}

/**
 * Verifies dark ink on light paper turns into light ink on a dark canvas.
 */
test('the dark theme keeps authored CircuitJSON schematic colors readable', async () => {
    const canvas = await readDarkCanvas()
    const stroke = await readDarkPaint('stroke')
    const fill = await readDarkPaint('fill')
    const symbolFill = fill(SYMBOL_FILL)

    assert.equal(OklchColor.contrast(TEXT_COLORS[0], canvas) < 1.5, true)
    for (const color of TEXT_COLORS) {
        for (const background of [canvas, symbolFill]) {
            const contrast = OklchColor.contrast(fill(color), background)
            assert.equal(contrast >= 4.5, true, color + ': ' + contrast)
        }
    }
    for (const color of LINE_COLORS) {
        for (const background of [canvas, symbolFill]) {
            const contrast = OklchColor.contrast(stroke(color), background)
            assert.equal(contrast >= 3, true, color + ': ' + contrast)
        }
    }
    // A light symbol body stays the quieter background of its labels.
    assert.equal(OklchColor.contrast(symbolFill, canvas) < 2, true)
})

/**
 * Verifies the drawing offers every color the dark rules derive from, in the
 * viewer and in both previews.
 */
test('CircuitJSON schematics carry their authored colors into every preview', () => {
    const documentModel = loadColoredSchematic()
    const drawings = {
        viewer: EcadRendererService.renderSchematic(documentModel),
        rail: DocumentRailRenderer.renderCard(
            { id: 'doc-1', documentModel },
            'doc-1',
            'schematic'
        ),
        hero: HeroPreviewRenderer.render([documentModel], 'schematic')
    }

    for (const [name, markup] of Object.entries(drawings)) {
        assert.match(
            markup,
            /<svg class="[^"]*\bschematic-svg--circuitjson\b/u,
            name
        )
        for (const [attribute, colors] of [
            ['stroke', [...LINE_COLORS, TEXT_COLORS[1]]],
            ['fill', [...TEXT_COLORS, SYMBOL_FILL]]
        ]) {
            for (const color of colors) {
                assert.equal(
                    markup.includes(` ${attribute}="${color}"`),
                    true,
                    name + ' shows ' + color
                )
                assert.equal(
                    markup.includes(
                        `.schematic-svg--circuitjson [${attribute}="${color}"]` +
                            `{--schematic-authored-${attribute}:${color}}`
                    ),
                    true,
                    name + ' announces ' + color
                )
            }
        }
    }
})
