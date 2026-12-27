import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ViewerSidebarInteractionInspectorRenderer } from '../../src/ui/ViewerSidebarInteractionInspectorRenderer.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakeObjectRows } from '../helpers/FakeObjectRows.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeSliderBoards } from '../helpers/FakeSliderBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const NO_PART = 0xffff

/**
 * Places on the top of the made-up boards, in millimeters or by the name of the
 * object there, and what a click on them lists.
 */
const CLICKS = {
    KiCad: [
        [[106, 90], 'Pad', 'Component'],
        [[108, 90], 'Component'],
        [[140, 86], 'Track'],
        [[146, 90], 'Via'],
        [[152, 90], 'Pad', 'Component']
    ],
    Altium: [
        [[5.08, 10.16], 'Pad'],
        [[11.43, 25.146], 'Track'],
        [[38.1, 20.32], 'Via'],
        [[38.1, 10.16], 'Pad']
    ],
    Gerber: [
        [[10, 5], 'Track'],
        [[28, 5], 'Pad'],
        [[24, 24], 'Pad', 'Pad', 'Drill hole'],
        [[36, 4], 'Drill hole']
    ],
    CircuitJSON: [
        ['R1 pad', 'Pad'],
        ['R1 drilled pad', 'Pad'],
        ['R1 bare hole', 'Drill hole'],
        ['top track', 'Track'],
        ['via', 'Via']
    ]
}

/** A part whose two pads are connected to nothing. */
const UNCONNECTED = {
    'made/board.kicad_pcb': FakePartDocuments.board([
        FakePartDocuments.footprint({
            reference: 'R1',
            pads: [
                ['1', -1, 0, 0, 1, 0.5],
                ['2', 1, 0, 0, 1, 0.5]
            ]
        })
    ])
}

/**
 * Opens a made-up board.
 * @param {{ [path: string]: string | Uint8Array }} files Contents by path.
 * @param {object} [options] Options of the views.
 * @returns {Promise<FakeBoardApp>}
 */
const openBoard = async (files, options) =>
    new FakeBoardApp(await FakeViewerPage.open(files), options)

/**
 * Returns the names of the marked rows.
 * @param {FakeBoardApp} app Operated app.
 * @returns {string[]}
 */
const marked = (app) =>
    app.viewer.rail
        .querySelectorAll('.viewer-sidebar__interaction-row.is-selected strong')
        .map((name) => name.textContent)

/**
 * Lists objects as the sidebar does.
 * @param {object[]} candidates Objects.
 * @param {(key: string) => string} [translate] Texts of a language.
 * @returns {string[]} Names of the rows.
 */
const namesOf = (candidates, translate = null) =>
    [
        ...ViewerSidebarInteractionInspectorRenderer.render(
            {
                activeDocumentId: 'made',
                pcbInteractionPreview: { documentId: 'made', candidates }
            },
            translate
        ).matchAll(/<strong>(.*?)<\/strong>/gu)
    ].map(([, name]) => name)

for (const [format, places] of Object.entries(CLICKS)) {
    test(`The sidebar tells what was clicked: ${format}`, async () => {
        const app = await openBoard(FakeSliderBoards.files(format))
        for (const [place, ...names] of places) {
            const [x, y] = Array.isArray(place)
                ? place
                : FakeObjectRows.objects().find(({ name }) => name === place)
                      .place
            assert.deepEqual(app.click(x, y), names, `${place}`)
            assert.deepEqual(marked(app), names.slice(0, 1), `${place}`)
        }
    })
}

test('The sidebar tells apart the holes and slots of a Gerber package', async () => {
    const app = await openBoard(FakeGerberPackage.round('Excellon'))
    assert.deepEqual(app.click(20, 7.3), ['Slot'])
})

test('Drilled pads of a CircuitJSON board are pads, also without a part', async () => {
    const hole = { layers: ['top', 'bottom'], y: 0 }
    const app = await openBoard({
        'made/board.json': JSON.stringify([
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center: { x: 0, y: 0 },
                width: 40,
                height: 20,
                thickness: 1.6
            },
            {
                ...hole,
                type: 'pcb_plated_hole',
                pcb_plated_hole_id: 'round',
                shape: 'circle',
                x: -10,
                outer_diameter: 3,
                hole_diameter: 1
            },
            {
                ...hole,
                type: 'pcb_plated_hole',
                pcb_plated_hole_id: 'square',
                shape: 'circular_hole_with_rect_pad',
                hole_shape: 'circle',
                pad_shape: 'rect',
                x: 0,
                hole_diameter: 1,
                rect_pad_width: 3,
                rect_pad_height: 3
            },
            {
                type: 'pcb_hole',
                pcb_hole_id: 'bare',
                hole_shape: 'circle',
                hole_diameter: 3,
                x: 10,
                y: 0
            }
        ])
    })
    for (const [x, name] of [
        [-10, 'Pad'],
        [0, 'Pad'],
        [10, 'Drill hole']
    ]) {
        assert.deepEqual(app.click(x, 0), [name])
        assert.deepEqual(
            app
                .selectArea([x - 1, -1], [x + 1, 1])
                .map(({ kind }) => kind)
                .filter((kind) => kind !== 'Board'),
            [name]
        )
    }
})

test('A click on a pad without a net marks the pad, not its part', async () => {
    const app = await openBoard(UNCONNECTED)
    assert.deepEqual(app.click(59, 60), ['Pad', 'Component'])
    assert.deepEqual(marked(app), ['Pad'])
})

test('The view follows the pointer from a pad without a net to its part', async () => {
    const app = await openBoard(UNCONNECTED)
    app.viewer.content
        .querySelector('[data-pcb-hover-focus-toggle]')
        .dispatch('click')
    const [onPad, onPart, onPadAgain] = [59, 60, 59].map((x) => {
        app.point('mousemove', x, 60)
        return app.drawing.getAttribute('viewBox')
    })
    assert.notEqual(onPart, onPad)
    assert.equal(onPadAgain, onPad)
})

test('The sidebar names clicked objects in the language of the page', async () => {
    const texts = JSON.parse(
        await readFile(new URL('../../src/i18n/de.json', import.meta.url))
    )
    const translate = (key) => texts[key]
    const app = await openBoard(FakeSliderBoards.files('KiCad'), { translate })

    assert.deepEqual(app.click(106, 90), ['Pad', 'Komponente'])
    assert.deepEqual(app.click(140, 86), ['Leiterbahn'])
    assert.deepEqual(
        app.selectArea([137.9, 99.9], [138.1, 100.1]).map(({ kind }) => kind),
        ['Platine', 'Zone']
    )
    assert.deepEqual(
        namesOf([{ kind: 'cutout' }, { kind: 'keepout' }], translate),
        ['Ausschnitt', 'Sperrfläche']
    )
})

test('Lines of an Altium board are tracks only where they are copper', async () => {
    const line = (layer, y) =>
        FakeNativePcbDrawings.track({ layer, owner: NO_PART, width: 20 }, [
            [200, y],
            [800, y]
        ])
    const app = await openBoard({
        'made/board.PcbDoc': new Uint8Array(
            createNativePcbBuffer([], {
                outline: [
                    { x: 0, y: 0 },
                    { x: 1000, y: 0 },
                    { x: 1000, y: 1000 },
                    { x: 0, y: 1000 }
                ],
                layerNames: {
                    1: 'Component Side',
                    32: 'Solder Side',
                    56: 'Keep-Out Layer',
                    57: 'Border'
                },
                records: {
                    Tracks6: [
                        line(1, 100),
                        line(32, 200),
                        line(56, 300),
                        line(57, 400),
                        FakeNativePcbDrawings.keepout(line(1, 500))
                    ]
                }
            })
        )
    })
    // Altium counts upwards, in thousandths of an inch.
    const listed = () =>
        [100, 200, 300, 400, 500].map((y) =>
            app.click(12.7, (1000 - y) * 0.0254).join(' ')
        )

    assert.deepEqual(listed(), ['Track', '', '', '', ''])
    app.turn('bottom')
    assert.deepEqual(listed(), ['', 'Track', '', '', ''])
})

test('Every kind of object has a name, and rare ones keep their own words', () => {
    assert.deepEqual(
        namesOf(
            [
                'board',
                'courtyard',
                'cutout',
                'dimension',
                'fabrication',
                'keepout',
                'note',
                'silkscreen',
                'silkscreen_text',
                'copper-text',
                'solder_mask',
                'solder-paste',
                'zone',
                'panel',
                'breakout_point'
            ].map((kind) => ({ kind }))
        ),
        [
            'Board',
            'Courtyard',
            'Cutout',
            'Dimension',
            'Fabrication',
            'Keepout',
            'Note',
            'Silkscreen',
            'Text',
            'Text',
            'Solder mask',
            'Solder paste',
            'Zone',
            'panel',
            'breakout point'
        ]
    )
})
