import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbMeasurementActionHandler } from '../../src/ui/PcbMeasurementActionHandler.mjs'
import { PcbMeasurementInteractionController } from '../../src/ui/PcbMeasurementInteractionController.mjs'
import { PcbMeasurementRenderer } from '../../src/ui/PcbMeasurementRenderer.mjs'
import { PcbMeasurementSnapshotExporter } from '../../src/ui/PcbMeasurementSnapshotExporter.mjs'
import { FakePcbDrawing } from '../helpers/FakePcbDrawing.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const KICAD = `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
 (net 0 "")
 (gr_rect (start 100 80) (end 150 115) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 (footprint "BOX" (layer "F.Cu") (at 110 90)
  (property "Reference" "R1" (at 0 -2) (layer "F.SilkS"))
  (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))))`

const DOCUMENTS = {
    'made/board.PcbDoc': () =>
        createNativePcbBuffer(
            [
                {
                    designator: 'U1',
                    footprint: 'BOX',
                    pads: [{ name: '1', x: 300, y: 400 }]
                }
            ],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 2000, y: 0 },
                    { x: 2000, y: 1000 },
                    { x: 0, y: 1000 }
                ]
            }
        ),
    'made/board.kicad_pcb': () => new TextEncoder().encode(KICAD).buffer
}

for (const [fileName, create] of Object.entries(DOCUMENTS)) {
    for (const side of ['top', 'bottom']) {
        test(`a click beside a pad snaps to it on the ${side} of ${fileName}`, () => {
            const documentModel = EcadParserService.parseArrayBuffer(
                fileName,
                create()
            )
            const pad = documentModel.model.find(
                (row) => row.type === 'pcb_smtpad'
            )
            const markup = EcadRendererService.renderPcb(documentModel, {
                side
            })
            const marks = PcbMeasurementRenderer.injectOverlay(
                markup,
                {
                    tool: 'distance',
                    mode: 'distance',
                    start: { x: pad.x, y: pad.y },
                    end: null
                },
                documentModel
            )
            // The handle shows where the pad is drawn.
            const drawn = marks
                .match(
                    /measure-mark="([^"]*)"[^>]*><circle class="pcb-measurement-overlay__handle"/
                )[1]
                .split(' ')
                .map(Number)
            const node = FakePcbDrawing.node(markup)
            const [, , width, height] = node
                .getAttribute('viewBox')
                .split(' ')
                .map(Number)
            const offset = Math.min(width, height) / 400
            const controller = new PcbMeasurementInteractionController({
                documentModel,
                resolvePcbSvgNode: () => node,
                resolveSvgPoint: () => ({
                    x: drawn[0] + offset,
                    y: drawn[1] + offset
                }),
                render: () => {}
            })
            controller.handleToolSelection({
                target: {
                    closest: () => ({ getAttribute: () => 'distance' })
                },
                preventDefault: () => {}
            })
            controller.handleBoardClick({})

            const { start } = controller.snapshot()
            assert.ok(Math.abs(start.x - pad.x) < 1e-6)
            assert.ok(Math.abs(start.y - pad.y) < 1e-6)
        })
    }
}

/**
 * Saves a measured area and waits for the end of it.
 * @param {string} action Action of the pressed button.
 * @param {object} options Dependencies of the action.
 * @returns {Promise<string[][]>} Shown messages.
 */
async function save(action, options) {
    const messages = []
    PcbMeasurementActionHandler.handle(
        { action, bounds: { minX: 1, minY: 1, maxX: 3, maxY: 2 } },
        {
            markup: '<svg class="pcb-svg" viewBox="0 0 9 9"></svg>',
            downloadBytes: () => {},
            showStatus: (...message) => messages.push(message),
            translate: null,
            ...options
        }
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    return messages
}

/**
 * Creates a page whose images fail or load.
 * @param {boolean} loads Whether images load.
 * @returns {object}
 */
function createPage(loads) {
    return {
        defaultView: {
            /** Image that ends as the test wants. */
            Image: class {
                /** @param {string} _url Address of the image. */
                set src(_url) {
                    queueMicrotask(() =>
                        loads ? this.onload() : this.onerror()
                    )
                }
            }
        },
        createElement: () => ({
            getContext: () => ({ drawImage: () => {} }),
            toBlob: (resolve) => resolve(new Blob(['picture']))
        })
    }
}

test('a measured area that cannot be saved tells the user', async (t) => {
    const errors = t.mock.method(console, 'error', () => {})

    assert.deepEqual(
        await save('export-png', { documentRef: createPage(false) }),
        [['The measured area could not be saved as PNG.', 'error']]
    )
    assert.equal(errors.mock.callCount(), 1)
    assert.deepEqual(
        await save('export-svg', {
            translate: (key) =>
                key === 'export.measuredAreaFailed' ? 'Kein {format}.' : key,
            downloadBytes: () => {
                throw new Error('No room')
            }
        }),
        [['Kein SVG.', 'error']]
    )
    assert.deepEqual(await save('export-svg', { markup: '' }), [
        ['The measured area could not be saved as SVG.', 'error']
    ])
})

test('a saved area shows no message', async () => {
    const files = []
    const options = {
        documentRef: createPage(true),
        downloadBytes: (name) => files.push(name)
    }

    assert.deepEqual(await save('export-svg', options), [])
    assert.deepEqual(await save('export-png', options), [])
    assert.deepEqual(
        files.map((name) => name.split('.').at(-1)),
        ['svg', 'png']
    )
})

test('only the PNG source takes its pixel size from the measured area', async (t) => {
    const urls = t.mock.method(URL, 'createObjectURL')
    const detail = '<rect width="2" height="1" stroke-width="0.5"/>'
    for (const dimensions of ['', ' width="100%" height="900"']) {
        const markup = `<svg class="pcb-svg" viewBox="0 0 9 9"${dimensions}>${detail}</svg>`
        const options = {
            documentRef: createPage(true),
            markup,
            bounds: { minX: 1, minY: 2, maxX: 4, maxY: 8 },
            fileBase: 'drawing',
            downloadBytes: () => {}
        }
        assert.equal(
            await PcbMeasurementSnapshotExporter.exportPng(options),
            true
        )
        const image = await urls.mock.calls.at(-1).arguments[0].text()
        const root = image.slice(0, image.indexOf('>'))
        assert.deepEqual(root.match(/\s(?:width|height)="[^"]*"/gu), [
            ' width="800"',
            ' height="1600"'
        ])
        assert.ok(root.includes('viewBox="1 2 3 6"'))
        assert.ok(image.includes(detail))

        let vector = ''
        PcbMeasurementSnapshotExporter.exportSvg({
            ...options,
            downloadBytes: (_name, bytes) => {
                vector = new TextDecoder().decode(bytes)
            }
        })
        assert.ok(vector.includes(`viewBox="1 2 3 6"${dimensions}>${detail}`))
    }
})
