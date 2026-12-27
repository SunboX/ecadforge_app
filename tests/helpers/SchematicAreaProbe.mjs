import assert from 'node:assert/strict'

const NUMBER = '([^"]+)'
const BOX =
    '" x="' +
    NUMBER +
    '" y="' +
    NUMBER +
    '" width="' +
    NUMBER +
    '" height="' +
    NUMBER +
    '"'

/**
 * Reads click areas and selection frames from rendered schematic markup the way
 * a reader of the sheet meets them.
 */
export class SchematicAreaProbe {
    /**
     * Finds the component that a click at one point selects. Later areas lie on
     * top of earlier ones.
     * @param {string} markup Rendered schematic markup.
     * @param {number} x Horizontal position.
     * @param {number} y Vertical position.
     * @returns {string} Component key, or an empty string beside all areas.
     */
    static pick(markup, x, y) {
        return (
            SchematicAreaProbe.#boxes(
                markup,
                'schematic-symbol-hit-target',
                'schematic-symbol-hit-target__area'
            ).findLast(
                (box) =>
                    x >= box.x &&
                    x <= box.x + box.width &&
                    y >= box.y &&
                    y <= box.y + box.height
            )?.key || ''
        )
    }

    /**
     * Asserts that a click anywhere within the given extent selects a component.
     * @param {string} markup Rendered schematic markup.
     * @param {string} key Component key.
     * @param {number[]} extent Left, upper, right and lower edge.
     * @returns {void}
     */
    static assertCovered(markup, key, [left, top, right, bottom]) {
        for (const shareX of [0, 0.25, 0.5, 0.75, 1]) {
            for (const shareY of [0, 0.25, 0.5, 0.75, 1]) {
                const x = left + (right - left) * shareX
                const y = top + (bottom - top) * shareY

                assert.equal(
                    SchematicAreaProbe.pick(markup, x, y),
                    key,
                    `Expected ${key} at ${x}, ${y}.`
                )
            }
        }
    }

    /**
     * Lists the selection frames in drawing order.
     * @param {string} markup Rendered schematic markup.
     * @returns {{ key: string, x: number, y: number, width: number, height: number }[]}
     */
    static frames(markup) {
        return SchematicAreaProbe.#boxes(
            markup,
            'schematic-symbol-highlight',
            'schematic-symbol-highlight__fill'
        )
    }

    /**
     * Asserts that one selection frame surrounds the given extent closely.
     * @param {{ x: number, y: number, width: number, height: number }} frame Selection frame.
     * @param {number[]} extent Left, upper, right and lower edge.
     * @param {number} [margin] Largest distance to the extent.
     * @returns {void}
     */
    static assertFramed(frame, [left, top, right, bottom], margin = 4) {
        for (const distance of [
            left - frame.x,
            top - frame.y,
            frame.x + frame.width - right,
            frame.y + frame.height - bottom
        ]) {
            assert.ok(
                distance >= 0 && distance <= margin,
                `Expected a frame around ${[left, top, right, bottom]}, got ${JSON.stringify(frame)}.`
            )
        }
    }

    /**
     * Lists the rectangles of one kind of component group in drawing order.
     * @param {string} markup Rendered schematic markup.
     * @param {string} groupClass Class of the group.
     * @param {string} rectClass Class of its rectangle.
     * @returns {{ key: string, x: number, y: number, width: number, height: number }[]}
     */
    static #boxes(markup, groupClass, rectClass) {
        const pattern = new RegExp(
            '<g class="' +
                groupClass +
                '" data-schematic-component-key="([^"]*)"(?: data-schematic-sheet-file="[^"]+")?><rect class="' +
                rectClass +
                BOX,
            'g'
        )

        return [...markup.matchAll(pattern)].map(([, key, ...numbers]) => {
            const [x, y, width, height] = numbers.map(Number)

            return { key, x, y, width, height }
        })
    }
}
