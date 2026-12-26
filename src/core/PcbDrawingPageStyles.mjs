import { SvgFadeCss } from './SvgFadeCss.mjs'
import { SvgMarkupScanner } from './SvgMarkupScanner.mjs'

const DRAWING_SELECTOR = /\.(?:pcb|gerber|board)-/u
const VARIABLE_START = /var\(\s*--/gu

// What the drawing itself takes from the page around it. A file has nothing
// around it that a rule could ask for.
const ROOT_PROPERTIES = [
    'color',
    'font-family',
    'background-color',
    'background-image'
]

// The page shows a drawing in a frame. A file ends at the edge of its content.
const NO_FRAME =
    'border:0!important;border-radius:0!important;box-shadow:none!important;'

/**
 * Reads the rules of the page that style PCB drawings. A drawing that leaves
 * the page as a file cannot use the stylesheet of the page.
 */
export class PcbDrawingPageStyles {
    /**
     * Lists the rules of the linked stylesheets that style drawings. Style
     * elements are left out. They hold what the user hides or marks in the
     * current view.
     * @param {{ styleSheets?: Iterable<CSSStyleSheet> } | null | undefined} page Document.
     * @returns {string[]}
     */
    static rules(page) {
        return [...(page?.styleSheets || [])]
            .filter((sheet) => sheet?.href)
            .flatMap((sheet) => PcbDrawingPageStyles.#sheetRules(sheet))
    }

    /**
     * Makes a drawing look outside of the page as it looks on it. The rules
     * of the page stand first, so that what the view hides or marks still
     * wins. Variables are replaced by their values, because they may belong
     * to the page and many programs do not know them.
     * @param {string} svg SVG markup.
     * @param {{ styleSheets?: Iterable<CSSStyleSheet>, defaultView?: Window | null, documentElement?: HTMLElement } | null | undefined} page Document.
     * @param {Element | null | undefined} drawing The drawing on the page.
     * @returns {string}
     */
    static embed(svg, page, drawing) {
        const tag = SvgMarkupScanner.startTag(svg, 'svg')
        const computed = drawing
            ? page?.defaultView?.getComputedStyle?.(drawing)
            : null
        if (!tag || !computed) return svg

        // Values also stand in attributes, which end at a double quote.
        const valueOf = (name) =>
            computed.getPropertyValue(name).trim().replaceAll('"', "'")
        const root = ROOT_PROPERTIES.map((name) => [name, valueOf(name)])
            .filter(([, value]) => value)
            .map(([name, value]) => `${name}:${value}!important;`)
            .join('')
        const css = [
            ...PcbDrawingPageStyles.rules(page),
            `:root{${root}${NO_FRAME}}`
        ]
            .join('\n')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
        const theme = String(page.documentElement?.dataset?.theme || '')
        const startTag = theme
            ? tag.text.replace(
                  '<svg',
                  `<svg data-theme="${theme.replace(/[^\w-]/gu, '')}"`
              )
            : tag.text

        return PcbDrawingPageStyles.#withValues(
            `${startTag}<style>${css}</style>${svg.slice(tag.end)}`,
            valueOf
        )
    }

    /**
     * Lists the drawing rules of one stylesheet and of those it imports.
     * @param {CSSStyleSheet | null | undefined} sheet Stylesheet.
     * @returns {string[]}
     */
    static #sheetRules(sheet) {
        let rules = []
        try {
            rules = [...(sheet?.cssRules || [])]
        } catch {
            // A stylesheet of another origin cannot be read.
            return []
        }

        return rules.flatMap((rule) => {
            if (rule.styleSheet) {
                return PcbDrawingPageStyles.#sheetRules(rule.styleSheet)
            }
            return DRAWING_SELECTOR.test(String(rule.selectorText || ''))
                ? [String(rule.cssText || '')]
                : []
        })
    }

    /**
     * Replaces the variables in styles. One without a value takes its
     * fallback, which may name further variables.
     * @param {string} text CSS text or markup with styles.
     * @param {(name: string) => string} valueOf Returns the value of a variable.
     * @returns {string}
     */
    static #withValues(text, valueOf) {
        let result = ''
        let position = 0
        for (const { index } of text.matchAll(VARIABLE_START)) {
            // One in the fallback of another is replaced along with it.
            if (index < position) continue

            const from = index + 'var('.length
            const end = PcbDrawingPageStyles.#closingBracket(text, from)
            if (end < 0) break

            const [name, ...fallback] = text.slice(from, end).split(',')
            // Every shape has a value of its own, which the rules bring along.
            if (name.trim() === SvgFadeCss.OWN_OPACITY) continue

            result +=
                text.slice(position, index) +
                (valueOf(name.trim()) ||
                    PcbDrawingPageStyles.#withValues(
                        fallback.join(',').trim(),
                        valueOf
                    ))
            position = end + 1
        }

        return result + text.slice(position)
    }

    /**
     * Finds the bracket that closes an open one.
     * @param {string} text CSS text.
     * @param {number} from Index behind the open bracket.
     * @returns {number} Index of the closing bracket, or -1 without one.
     */
    static #closingBracket(text, from) {
        let depth = 1
        for (let index = from; index < text.length; index += 1) {
            if (text[index] === '(') depth += 1
            if (text[index] === ')') depth -= 1
            if (depth === 0) return index
        }

        return -1
    }
}
