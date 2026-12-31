import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyBoardTextureRenderer } from '../../src/core/PcbAssemblyBoardTextureRenderer.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { SvgPictureReader } from '../helpers/SvgPictureReader.mjs'

const ENCODER = new TextEncoder()
const MM_PER_MIL = 0.0254

// Every board measures 60 by 40 mm. A pad of the top lies 10 mm east and 5 mm
// south of its north-west corner, one of the bottom 45 mm east and 30 mm south.
const TOP_PAD = '10 5'
const BOTTOM_PAD = '45 30'

/**
 * Builds a CircuitJSON board around the origin, which counts `y` up.
 * @returns {object[]}
 */
function circuitJsonBoard() {
    const pad = (layer, x, y) => ({
        type: 'pcb_smtpad',
        pcb_smtpad_id: 'pad_' + layer,
        shape: 'rect',
        layer,
        x,
        y,
        width: 2,
        height: 1
    })
    const text = (layer) => ({
        type: 'pcb_silkscreen_text',
        pcb_silkscreen_text_id: 'text_' + layer,
        layer,
        text: 'NEUTRAL',
        font_size: 2,
        ccw_rotation: 30,
        anchor_position: { x: 4, y: 6 },
        anchor_alignment: 'center'
    })
    const model = [
        {
            type: 'pcb_board',
            pcb_board_id: 'board_1',
            center: { x: 0, y: 0 },
            width: 60,
            height: 40
        },
        pad('top', -20, 15),
        pad('bottom', 15, -10),
        text('top'),
        text('bottom')
    ]
    model.fileName = 'neutral.circuit.json'
    model.kind = 'pcb'
    model.sourceFormat = 'circuitjson'
    return model
}

/**
 * Builds the same CircuitJSON board as a toolkit that counts `y` down writes it.
 * @returns {object[]}
 */
function circuitJsonBoardOfKicad() {
    const model = circuitJsonBoard().map((row) => ({
        ...row,
        ...(row.y === undefined ? {} : { y: -row.y }),
        ...(row.anchor_position
            ? {
                  anchor_position: {
                      ...row.anchor_position,
                      y: -row.anchor_position.y
                  }
              }
            : {})
    }))
    model.unshift({
        type: 'source_project_metadata',
        software_used_string: 'KiCad'
    })
    return Object.assign(model, {
        fileName: 'neutral.circuit.json',
        kind: 'pcb',
        sourceFormat: 'circuitjson'
    })
}

/**
 * Builds a KiCad board away from the origin of its sheet.
 * @returns {Promise<object>}
 */
function kicadBoard() {
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 100 50) (end 160 90)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        ' (footprint "Fixture:A" (layer "F.Cu") (at 110 55)' +
        ' (pad "1" smd rect (at 0 0) (size 2 1) (layers "F.Cu")))' +
        ' (footprint "Fixture:B" (layer "B.Cu") (at 145 80)' +
        ' (pad "1" smd rect (at 0 0) (size 2 1) (layers "B.Cu"))))'
    return EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        ENCODER.encode(source).buffer
    )
}

/**
 * Builds an Altium board away from the origin.
 * @returns {Promise<object>}
 */
function altiumBoard() {
    const mil = (value) => value / MM_PER_MIL
    const corner = (x, y) => ({ x: mil(x + 30), y: mil(y + 20) })
    const part = (designator, side, place) => ({
        designator,
        footprint: 'NEUTRAL',
        side,
        pads: [
            {
                name: '1',
                ...place,
                layer: side === 'top' ? 1 : 32,
                sizes: [60, 60, 60]
            }
        ]
    })
    return EcadParserService.parseArrayBuffer(
        'neutral.PcbDoc',
        createNativePcbBuffer(
            // Altium counts y up in its files.
            [
                part('U1', 'top', corner(10, 35)),
                part('U2', 'bottom', corner(45, 10))
            ],
            {
                outline: [
                    corner(0, 0),
                    corner(60, 0),
                    corner(60, 40),
                    corner(0, 40)
                ]
            }
        )
    )
}

/**
 * Builds the Gerber files of a board away from the origin.
 * @returns {Promise<object>}
 */
async function gerberBoard() {
    const at = (x, y) => `X${(x + 20) * 1e6}Y${(y + 30) * 1e6}`
    const file = (name, ...lines) => ({
        name,
        buffer: ENCODER.encode(
            ['%FSLAX46Y46*%', '%MOMM*%', ...lines, 'M02*', ''].join('\n')
        ).buffer
    })
    const result = await EcadParserService.parseEntries([
        file(
            'neutral.GKO',
            '%ADD10C,0.05*%',
            'D10*',
            at(0, 0) + 'D02*',
            ...[at(60, 0), at(60, 40), at(0, 40), at(0, 0)].map(
                (point) => point + 'D01*'
            )
        ),
        file('neutral.GTL', '%ADD10R,2X1*%', 'D10*', at(10, 35) + 'D03*'),
        file('neutral.GBL', '%ADD10C,1.5*%', 'D10*', at(45, 10) + 'D03*')
    ])
    return result.documentModel || result.documents[0]
}

const BOARDS = {
    CircuitJSON: circuitJsonBoard,
    'CircuitJSON by KiCad': circuitJsonBoardOfKicad,
    KiCad: kicadBoard,
    Altium: altiumBoard,
    Gerber: gerberBoard
}

/**
 * Renders both pictures of a board and returns the markup that is drawn.
 * @param {object} documentModel Document model.
 * @param {object} [options] Further render options.
 * @returns {Promise<{ pictures: object | null, drawn: Record<string, { markup: string, options: object }> }>}
 */
async function renderPictures(documentModel, options = {}) {
    const drawn = {}
    const pictures = await PcbAssemblyBoardTextureRenderer.render(
        documentModel,
        {
            sceneDescription: await EcadScene3dService.prepare(documentModel, {
                sessionAssets: []
            }),
            svgToPng(markup, drawOptions) {
                drawn[drawOptions.side] = { markup, options: drawOptions }
                return new Uint8Array([1, 2, 3])
            },
            ...options
        }
    )

    return { pictures, drawn }
}

for (const [name, build] of Object.entries(BOARDS)) {
    test(`the pictures of a board from ${name} have its pads in their place`, async () => {
        const { pictures, drawn } = await renderPictures(await build())

        assert.deepEqual(Object.keys(pictures), ['top', 'bottom'])
        for (const [side, own] of [
            ['top', TOP_PAD],
            ['bottom', BOTTOM_PAD]
        ]) {
            const { markup, options } = drawn[side]
            const [, width, height] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/u.exec(
                markup
            )
            assert.equal(Math.round(width * MM_PER_MIL), 60)
            assert.equal(Math.round(height * MM_PER_MIL), 40)
            assert.deepEqual([options.width, options.height], [2048, 1365])

            // The bottom is seen through the board, so both sides agree.
            const centers = SvgPictureReader.padCenters(markup, (mil) =>
                Math.round(mil * MM_PER_MIL)
            )
            assert.ok(centers.includes(own), side + ': ' + centers.join(', '))
            for (const center of centers) {
                assert.ok([TOP_PAD, BOTTOM_PAD].includes(center), center)
            }
        }
    })
}

test('texts read the right way round on both faces', async () => {
    const { drawn } = await renderPictures(circuitJsonBoard())
    const direction = (side) => {
        const [text] = SvgPictureReader.elements(
            drawn[side].markup,
            (attributes, tagName) =>
                tagName === 'text' && /silkscreen/u.test(attributes.class)
        )
        const { matrix } = text
        const place = SvgPictureReader.at(matrix, [
            Number(text.attributes.x),
            Number(text.attributes.y)
        ])
        assert.deepEqual(
            place.map((mil) => Math.round(mil * MM_PER_MIL)),
            [34, 14]
        )
        // Directions of the baseline and of the height, in picture axes.
        return [matrix.slice(0, 2), matrix.slice(2, 4)].map((vector) =>
            vector.map((value) => Math.sign(Math.round(value)))
        )
    }

    // Turned to the left by 30 degrees, letters stand upright.
    assert.deepEqual(direction('top'), [
        [1, -1],
        [1, 1]
    ])
    // Seen through the board the text runs to the west.
    assert.deepEqual(direction('bottom'), [
        [-1, 1],
        [1, 1]
    ])
})

test('texts run from their anchor as on the board, mirrored as their rows state', async () => {
    for (const [layer, stated, isMirrored] of [
        ['top', undefined, false],
        ['top', true, true],
        ['bottom', undefined, true],
        ['bottom', true, true],
        ['bottom', false, false]
    ]) {
        const board = circuitJsonBoard()
        const row = board.find((entry) => entry.text && entry.layer === layer)
        Object.assign(row, {
            anchor_alignment: 'center_left',
            ccw_rotation: 0,
            ...(stated === undefined ? {} : { is_mirrored: stated })
        })
        const { drawn } = await renderPictures(board)
        const [{ attributes, matrix }] = SvgPictureReader.elements(
            drawn[layer].markup,
            (candidate, tagName) =>
                tagName === 'text' &&
                candidate['data-layer'] === layer + '_silkscreen'
        )
        const name = [layer, stated].join(' ')

        // Letters run to the west of a mirrored text. The text itself lies
        // on that side of its anchor too.
        assert.equal(Math.sign(matrix[0]), isMirrored ? -1 : 1, name)
        assert.equal(attributes['text-anchor'], 'start', name)
    }
})

test('pictures are drawn in the colors of a board, without helper marks', async () => {
    const { drawn } = await renderPictures(circuitJsonBoard())

    assert.equal(drawn.top.options.background, '#3f9a76')
    assert.match(drawn.top.markup, /--pcb-board-fill:#3f9a76/u)
    assert.match(drawn.top.markup, /\.pcb-reference[^{]*\{display:none/u)
    assert.doesNotMatch(drawn.top.markup, /<metadata/u)
})

test('pictures have the solder mask color of the board file', async () => {
    for (const [mask, color] of [
        ['#17396b', '#17396b'],
        ['black', '#000000'],
        ['unknown', '#3f9a76']
    ]) {
        const board = circuitJsonBoard()
        board.find((row) => row.type === 'pcb_board').solder_mask_color = mask
        const { drawn } = await renderPictures(board)

        for (const { markup, options } of Object.values(drawn)) {
            assert.equal(options.background, color)
            for (const part of ['canvas', 'pcb-board-fill', 'pcb-board-stroke'])
                assert.ok(markup.includes(`--${part}:${color};`), part)
            assert.match(
                markup,
                new RegExp(`\\.pcb-cutout\\{fill:${color}!`, 'u')
            )
        }
    }
})

test('markup that is wrapped in HTML or not well-formed is still a picture', async () => {
    const { drawn } = await renderPictures(circuitJsonBoard(), {
        renderer: {
            renderPcb: (_documentModel, { side }) =>
                `<section><svg class="pcb-svg pcb-svg--circuitjson pcb-svg--${side}" viewBox="0 0 1 1" data-mark="false""><metadata>{}</metadata><path d="M 0 0"/></svg></section>`
        }
    })

    assert.match(
        drawn.bottom.markup,
        /^<svg [^>]*viewBox="0 0 [^>]*><g class="pcb-svg pcb-svg--circuitjson pcb-svg--bottom" transform="matrix\([^"]*\)"><path d="M 0 0"\/><\/g><style>/u
    )
})

test('metadata of any size changes nothing in the pictures', async () => {
    // Descriptions of large boards take tens of megabytes. A character outside
    // of Latin-1 anywhere in the drawing takes another path in the engine.
    const description = '\u03a9' + '{"net":"NEUTRAL"},'.repeat(700_000)
    const render = async (metadata) => {
        const { pictures, drawn } = await renderPictures(circuitJsonBoard(), {
            renderer: {
                renderPcb: (_documentModel, { side }) =>
                    `<svg class="pcb-svg pcb-svg--circuitjson pcb-svg--${side}">${metadata}<text x="1" y="2">\u03a9</text></svg>`
            }
        })
        assert.deepEqual(Object.keys(pictures), ['top', 'bottom'])
        return [drawn.top.markup, drawn.bottom.markup]
    }

    const plain = await render('')
    const described = await render(`<metadata>${description}</metadata>`)

    assert.match(plain[1], /<text transform="[^"]+" x="1" y="2">\u03a9</u)
    // Compared as a whole, a difference would print megabytes.
    assert.ok(described[0] === plain[0] && described[1] === plain[1])
})

test('the resolution is the longer edge of a picture', async () => {
    for (const [resolution, width] of [
        [600, 600],
        [9, 64],
        [99999, 4096],
        ['unknown', 2048]
    ]) {
        const { drawn } = await renderPictures(circuitJsonBoard(), {
            resolution
        })
        assert.equal(drawn.top.options.width, width)
    }
})

test('note visibility reaches the renderer and the stylesheet', async () => {
    for (const showNotes of [true, false]) {
        const calls = []
        const { drawn } = await renderPictures(circuitJsonBoard(), {
            showNotes,
            renderer: {
                renderPcb(_documentModel, options) {
                    calls.push(options)
                    return '<svg class="pcb-svg"></svg>'
                }
            }
        })
        assert.deepEqual(calls, [
            { side: 'top', showNotes },
            { side: 'bottom', showNotes }
        ])
        assert.equal(/\.pcb-note\{/u.test(drawn.top.markup), !showNotes)
    }
})

test('a face without a PNG picture stays plain', async () => {
    for (const svgToPng of [
        () => {
            throw new Error('unavailable')
        },
        () => 'data:image/svg+xml;base64,PHN2Zy8+',
        () => null,
        // This runtime cannot draw by itself.
        undefined
    ]) {
        const { pictures } = await renderPictures(circuitJsonBoard(), {
            svgToPng
        })
        assert.equal(pictures, null)
    }
})
