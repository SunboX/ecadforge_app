import { SvgAffineMatrix } from './SvgAffineMatrix.mjs'
import { SvgArcBoundsResolver } from './SvgArcBoundsResolver.mjs'
import { SvgBounds } from './SvgBounds.mjs'

/**
 * Resolves the bounds of SVG path data below a transform.
 */
export class SvgPathBoundsResolver {
    /** Number of parameters per path command. */
    static #PARAMETERS = {
        a: 7,
        c: 6,
        h: 1,
        l: 2,
        m: 2,
        q: 4,
        s: 4,
        t: 2,
        v: 1,
        z: 0
    }

    /**
     * Resolves the bounds of all drawn segments. Curves count with their
     * control points, arcs with their exact extent.
     * @param {string | null} text Path data.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} matrix Transform of the path.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static resolve(text, matrix) {
        const state = {
            matrix,
            current: { x: 0, y: 0 },
            start: { x: 0, y: 0 },
            control: null,
            previous: '',
            bounds: null
        }

        for (const [, command, parameters] of String(text ?? '').matchAll(
            /([AaCcHhLlMmQqSsTtVvZz])([^AaCcHhLlMmQqSsTtVvZz]*)/g
        )) {
            SvgPathBoundsResolver.#addCommand(
                state,
                command,
                SvgPathBoundsResolver.#numbers(parameters)
            )
        }

        return state.bounds
    }

    /**
     * Reads the numbers of one command.
     * @param {string} text Parameter text.
     * @returns {number[]}
     */
    static #numbers(text) {
        return (
            text.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []
        ).map(Number)
    }

    /**
     * Adds one command with all its repetitions.
     * @param {object} state Path state.
     * @param {string} command Path command.
     * @param {number[]} numbers Parameters of all repetitions.
     * @returns {void}
     */
    static #addCommand(state, command, numbers) {
        let kind = command.toLowerCase()
        const isRelative = command === kind
        if (kind === 'z') {
            SvgPathBoundsResolver.#addSegment(state, kind, [state.start])
            return
        }

        const count = SvgPathBoundsResolver.#PARAMETERS[kind]
        for (let index = 0; index + count <= numbers.length; index += count) {
            SvgPathBoundsResolver.#addRepetition(
                state,
                kind,
                isRelative,
                numbers.slice(index, index + count)
            )
            // Further pairs after a move are lines.
            if (kind === 'm') kind = 'l'
        }
    }

    /**
     * Adds one repetition of a command.
     * @param {object} state Path state.
     * @param {string} kind Lowercase command.
     * @param {boolean} isRelative Whether the parameters are relative.
     * @param {number[]} values Parameters.
     * @returns {void}
     */
    static #addRepetition(state, kind, isRelative, values) {
        const { current } = state
        const origin = isRelative ? current : { x: 0, y: 0 }
        const point = (index) => ({
            x: origin.x + values[index],
            y: origin.y + values[index + 1]
        })
        const add = (points) =>
            SvgPathBoundsResolver.#addSegment(state, kind, points)

        if (kind === 'm') {
            state.current = point(0)
            state.start = state.current
            state.previous = kind
        } else if (kind === 'h') {
            add([{ x: origin.x + values[0], y: current.y }])
        } else if (kind === 'v') {
            add([{ x: current.x, y: origin.y + values[0] }])
        } else if (kind === 'l') {
            add([point(0)])
        } else if (kind === 'c') {
            add([point(0), point(2), point(4)])
        } else if (kind === 's') {
            const first = SvgPathBoundsResolver.#smoothControl(state, 'cs')
            add([first, point(0), point(2)])
        } else if (kind === 'q') {
            add([point(0), point(2)])
        } else if (kind === 't') {
            const control = SvgPathBoundsResolver.#smoothControl(state, 'qt')
            add([control, point(0)])
        } else if (kind === 'a') {
            const end = point(5)
            state.bounds = SvgBounds.merge(
                state.bounds,
                SvgArcBoundsResolver.resolve(
                    current,
                    ...values.slice(0, 5),
                    end,
                    state.matrix
                )
            )
            add([end])
        }
    }

    /**
     * Adds the points of one segment and moves on to its end.
     * @param {object} state Path state.
     * @param {string} kind Lowercase command.
     * @param {{ x: number, y: number }[]} points Control points and the end.
     * @returns {void}
     */
    static #addSegment(state, kind, points) {
        state.bounds = SvgBounds.withPoints(
            state.bounds,
            [state.current, ...points].map((point) =>
                SvgAffineMatrix.point(state.matrix, point)
            )
        )
        state.control = points.at(-2) ?? null
        state.current = points.at(-1)
        state.previous = kind
    }

    /**
     * Resolves the control point that a smooth curve takes from the curve
     * before it.
     * @param {object} state Path state.
     * @param {string} kinds Commands that pass a control point on.
     * @returns {{ x: number, y: number }}
     */
    static #smoothControl({ current, control, previous }, kinds) {
        if (!control || !previous || !kinds.includes(previous)) return current

        return {
            x: current.x * 2 - control.x,
            y: current.y * 2 - control.y
        }
    }
}
