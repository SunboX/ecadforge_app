import assert from 'node:assert/strict'
import test from 'node:test'

import { PcbViewportPreservation } from '../../src/ui/PcbViewportPreservation.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/**
 * Builds a minimal content node with one mutable PCB viewBox.
 * @returns {object}
 */
function createContentNode() {
    const attributes = new Map([['viewBox', '10 20 30 40']])
    return {
        querySelector() {
            return {
                getAttribute(name) {
                    return attributes.get(name) || ''
                },
                setAttribute(name, value) {
                    attributes.set(name, String(value))
                }
            }
        }
    }
}

/**
 * Builds a generic PCB with one mechanical layer.
 * @returns {object}
 */
function createDocumentModel() {
    return {
        kind: 'pcb',
        pcb: {
            layers: [{ name: 'Top Layer', layerId: 1, role: 'copper' }],
            primitiveLayers: [
                { name: 'Mechanical1', layerId: 57, role: 'mechanical' }
            ],
            tracks: [{ x1: 0, y1: 0, x2: 1, y2: 1, width: 1, layerId: 57 }]
        }
    }
}

/**
 * Verifies preserved pan and zoom is restored only while fitted drawing-layer
 * bounds remain unchanged.
 */
test('PcbViewportPreservation resets when drawing visibility changes', () => {
    const contentNode = createContentNode()
    const documentModel = createDocumentModel()
    const hiddenKey = PcbViewportPreservation.boundsKey(documentModel, [
        'Mechanical1'
    ])

    PcbViewportPreservation.capture(contentNode, {
        documentModel,
        side: 'top',
        selectedComponentKey: '',
        boundsKey: hiddenKey
    })
    const changed = PcbViewportPreservation.restore(contentNode, {
        documentModel,
        side: 'top',
        boundsKey: PcbViewportPreservation.boundsKey(documentModel, [])
    })

    assert.equal(changed.restored, false)

    PcbViewportPreservation.capture(contentNode, {
        documentModel,
        side: 'top',
        selectedComponentKey: '',
        boundsKey: hiddenKey
    })
    const unchanged = PcbViewportPreservation.restore(contentNode, {
        documentModel,
        side: 'top',
        boundsKey: hiddenKey
    })

    assert.equal(unchanged.restored, true)
})

/**
 * Verifies that a zoomed section stays at its place on the board when the next
 * drawing lies in another frame.
 */
test('PcbViewportPreservation carries a section to another drawing', () => {
    const documentModel = createDocumentModel()
    const content = FakePage.mount()
    const draw = (viewBox, transform) => {
        content.innerHTML = `<svg class="pcb-svg" viewBox="${viewBox}"><g class="gerber-coordinate-space" transform="${transform}"></g></svg>`
    }
    const shown = () => PcbViewportPreservation.read(content)
    const top = 'translate(0 40) scale(1 -1)'
    const bottom = 'translate(50 30) scale(-1 -1)'
    const context = { documentModel, defaultViewBox: '0 0 50 40' }

    // The board shows x 10 to 18 and y 14 to 20.
    draw('10 20 8 6', top)
    const zoomed = PcbViewportPreservation.section(content, context)
    draw('0 0 60 45', bottom)
    assert.equal(
        PcbViewportPreservation.show(content, zoomed, documentModel),
        true
    )
    assert.equal(shown(), '32 10 8 6')

    // Nothing is calculated, and so no digit changes, in the same frame.
    draw('10.123456789 20 8 6', top)
    const exact = PcbViewportPreservation.section(content, context)
    draw('0 0 50 40', top)
    PcbViewportPreservation.show(content, exact, documentModel)
    assert.equal(shown(), '10.123456789 20 8 6')

    // The whole of one drawing becomes the whole of the next one.
    draw('0 0 50.0 40', top)
    const whole = PcbViewportPreservation.section(content, context)
    draw('0 0 60 45', bottom)
    assert.equal(
        PcbViewportPreservation.show(content, whole, documentModel),
        true
    )
    assert.equal(shown(), '0 0 60 45')

    content.innerHTML = ''
    const none = PcbViewportPreservation.section(content, context)
    assert.equal(none, null)
    assert.equal(
        PcbViewportPreservation.show(content, none, documentModel),
        false
    )
})
