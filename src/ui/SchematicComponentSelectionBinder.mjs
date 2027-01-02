import { SvgDragClickGuard } from './SvgDragClickGuard.mjs'
import { TouchTapSelectionGuard } from './TouchTapSelectionGuard.mjs'

/**
 * Binds schematic SVG component and net selection clicks.
 */
export class SchematicComponentSelectionBinder {
    /**
     * Emits component and net selections for schematic hits, or empty values
     * for schematic background hits.
     * @param {SVGElement | null} svgNode Rendered schematic SVG.
     * @param {string} documentId Active document id.
     * @param {((change: { documentId: string, componentKey: string, source: string }, options: { isFollowed: boolean }) => void) | null} componentCallback Component selection callback. The options tell whether the net selection of the same click follows at once.
     * @param {((change: { documentId: string, netName: string, source: string }) => void) | null} [netCallback] Net selection callback.
     * @param {((sheetFile: string) => void) | null} [sheetCallback] Open a linked sheet.
     * @returns {() => void} Function that removes the bound listeners.
     */
    static bind(
        svgNode,
        documentId,
        componentCallback,
        netCallback = null,
        sheetCallback = null
    ) {
        if (
            !svgNode ||
            (!componentCallback && !netCallback && !sheetCallback) ||
            !documentId
        ) {
            return () => {}
        }

        const touchTapGuard = new TouchTapSelectionGuard({
            readState: () => String(svgNode.getAttribute?.('viewBox') || '')
        })
        const dragClickGuard = new SvgDragClickGuard(() => svgNode)
        const handleMouseDown = dragClickGuard.handleMouseDown
        const handleClick = (event) => {
            if (dragClickGuard.shouldSuppressClick(event)) {
                return
            }

            SchematicComponentSelectionBinder.#emitSelection(
                event,
                documentId,
                componentCallback,
                netCallback,
                sheetCallback
            )
        }
        const handleTouchStart = (event) => {
            touchTapGuard.start(event)
        }
        const handleTouchMove = (event) => {
            touchTapGuard.move(event)
        }
        const handleTouchEnd = (event) => {
            const tap = touchTapGuard.end(event)
            if (!tap) {
                return
            }

            SchematicComponentSelectionBinder.#emitSelection(
                { target: tap.target, isTrusted: event.isTrusted },
                documentId,
                componentCallback,
                netCallback,
                sheetCallback
            )
        }
        const handleTouchCancel = () => {
            touchTapGuard.reset()
        }

        svgNode.addEventListener('mousedown', handleMouseDown)
        svgNode.addEventListener('click', handleClick)
        svgNode.addEventListener('touchstart', handleTouchStart)
        svgNode.addEventListener('touchmove', handleTouchMove)
        svgNode.addEventListener('touchend', handleTouchEnd)
        svgNode.addEventListener('touchcancel', handleTouchCancel)

        return () => {
            svgNode.removeEventListener('mousedown', handleMouseDown)
            svgNode.removeEventListener('click', handleClick)
            svgNode.removeEventListener('touchstart', handleTouchStart)
            svgNode.removeEventListener('touchmove', handleTouchMove)
            svgNode.removeEventListener('touchend', handleTouchEnd)
            svgNode.removeEventListener('touchcancel', handleTouchCancel)
            dragClickGuard.reset()
            touchTapGuard.reset()
        }
    }

    /**
     * Emits schematic component and net selection changes from one hit target.
     * @param {{ target?: any, isTrusted?: boolean, pointerType?: string, sourceCapabilities?: { firesTouchEvents?: boolean } }} event Selection event.
     * @param {string} documentId Active document id.
     * @param {((change: { documentId: string, componentKey: string, source: string }, options: { isFollowed: boolean }) => void) | null} componentCallback Component selection callback.
     * @param {((change: { documentId: string, netName: string, source: string }) => void) | null} netCallback Net selection callback.
     * @param {((sheetFile: string) => void) | null} sheetCallback Open a linked sheet.
     * @returns {void}
     */
    static #emitSelection(
        event,
        documentId,
        componentCallback,
        netCallback,
        sheetCallback
    ) {
        const netNode = event.target?.closest?.('[data-schematic-net-name]')
        const componentNode = event.target?.closest?.(
            '[data-schematic-component-key]'
        )
        const sheetFile = componentNode?.getAttribute?.(
            'data-schematic-sheet-file'
        )
        // Report only an accepted gesture, before the callbacks replace the
        // SVG. A compatibility click following a touch tap adds no second cue.
        if (
            event.isTrusted &&
            event.pointerType !== 'touch' &&
            !event.sourceCapabilities?.firesTouchEvents
        ) {
            const kind = sheetFile
                ? sheetCallback && 'sheet'
                : componentNode && componentCallback
                  ? 'component'
                  : netNode && netCallback && 'net'
            if (kind) {
                event.target.dispatchEvent(
                    new CustomEvent('schematic-object-select', {
                        bubbles: true,
                        detail: kind
                    })
                )
            }
        }
        if (sheetFile) {
            sheetCallback?.(sheetFile)
            return
        }
        if (typeof componentCallback === 'function') {
            componentCallback(
                {
                    documentId,
                    componentKey:
                        componentNode?.getAttribute?.(
                            'data-schematic-component-key'
                        ) || '',
                    source: 'schematic'
                },
                { isFollowed: typeof netCallback === 'function' }
            )
        }
        if (typeof netCallback === 'function') {
            netCallback({
                documentId,
                netName:
                    netNode?.getAttribute?.('data-schematic-net-name') || '',
                source: 'schematic'
            })
        }
    }
}
