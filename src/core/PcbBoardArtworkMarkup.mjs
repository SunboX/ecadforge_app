// Attribute values are skipped as a whole, stray quotes one by one.
const SVG_START_TAG = /<svg\b(?:=\s*"[^"]*"|=\s*'[^']*'|[^>])*?>/u
const TEXT_START_TAG = /<text\b(?:=\s*"[^"]*"|=\s*'[^']*'|[^>])*?>/gu
// XML knows no way to write these.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu

/**
 * Turns a drawn PCB view into a picture of its own that covers the board.
 */
export class PcbBoardArtworkMarkup {
    /**
     * Places the content of a view in a picture that covers exactly the board.
     * @param {string} markup Rendered view, also when it is wrapped in HTML.
     * @param {{ widthMil: number, heightMil: number, matrix: number[], textFlip: number[] }} frame Frame of `EcadPcbPictureFrame`.
     * @param {{ width: number, height: number, css?: string }} options Pixel size and stylesheet of the picture.
     * @returns {string} SVG markup, empty when the view holds no drawing.
     */
    static compose(markup, frame, options) {
        const text = String(markup || '').replace(CONTROL_CHARACTERS, '')
        const startTag = SVG_START_TAG.exec(text)
        const end = text.lastIndexOf('</svg>')
        if (!startTag || end < startTag.index) return ''

        const className =
            /\sclass="([^"]*)"/u.exec(startTag[0])?.[1] || 'pcb-svg'
        const content = PcbBoardArtworkMarkup.#flipTexts(
            text
                .slice(startTag.index + startTag[0].length, end)
                .replace(/<metadata\b[\s\S]*?<\/metadata>/gu, ''),
            frame.textFlip
        )

        return (
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
            options.width +
            '" height="' +
            options.height +
            '" viewBox="0 0 ' +
            frame.widthMil +
            ' ' +
            frame.heightMil +
            '" preserveAspectRatio="none">' +
            // The group carries the classes of the view for the stylesheet.
            '<g class="' +
            className +
            '" transform="matrix(' +
            frame.matrix.join(' ') +
            ')">' +
            content +
            '</g><style>' +
            // Markup characters have no use in the rules of a drawing.
            String(options.css || '').replace(/[<&]/gu, '') +
            '</style></svg>'
        )
    }

    /**
     * Mirrors texts where they stand, so that they read the right way round in
     * a drawing that is turned over as a whole. A mirrored text runs to the
     * other side of its anchor, so the anchor changes its end along with it.
     * @param {string} content SVG content.
     * @param {number[]} flip Factors for both axes.
     * @returns {string}
     */
    static #flipTexts(content, flip) {
        if (flip[0] === 1 && flip[1] === 1) return content

        return content.replace(TEXT_START_TAG, (tag) => {
            const x = Number(/\sx="([^"]*)"/u.exec(tag)?.[1]) || 0
            const y = Number(/\sy="([^"]*)"/u.exec(tag)?.[1]) || 0
            const transform = /\stransform="([^"]*)"/u.exec(tag)?.[1] || ''
            const flipped =
                `${transform} translate(${x} ${y}) ` +
                `scale(${flip.join(' ')}) translate(${-x} ${-y})`

            return (
                flip[0] === 1
                    ? tag
                    : tag.replace(
                          /\stext-anchor="(start|end)"/u,
                          (_, anchor) =>
                              ` text-anchor="${anchor === 'start' ? 'end' : 'start'}"`
                      )
            )
                .replace(/\stransform="[^"]*"/u, '')
                .replace(/^<text/u, `<text transform="${flipped.trim()}"`)
        })
    }
}
