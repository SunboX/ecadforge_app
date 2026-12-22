const XML_ATTRIBUTE_NAME = /^[A-Za-z_][\w.:-]*$/u

/**
 * Draws SVG pictures as PNG in the browser.
 */
export class PcbBoardArtworkRasterizer {
    /**
     * Returns whether the runtime can draw pictures.
     * @returns {boolean}
     */
    static isAvailable() {
        return [
            globalThis.document,
            globalThis.Image,
            globalThis.Blob,
            globalThis.URL?.createObjectURL,
            globalThis.DOMParser,
            globalThis.XMLSerializer
        ].every((part) => typeof part !== 'undefined')
    }

    /**
     * Draws one picture on a filled ground.
     * @param {string} markup SVG markup.
     * @param {{ width: number, height: number, background: string }} options Pixel size and ground color.
     * @returns {Promise<string>} PNG data URI.
     */
    static async draw(markup, options) {
        const objectUrl = URL.createObjectURL(
            new Blob([PcbBoardArtworkRasterizer.#wellFormed(markup)], {
                type: 'image/svg+xml;charset=utf-8'
            })
        )
        try {
            const image = await PcbBoardArtworkRasterizer.#load(objectUrl)
            const canvas = document.createElement('canvas')
            canvas.width = options.width
            canvas.height = options.height
            const context = canvas.getContext('2d')
            if (!context) throw new Error('No canvas context.')
            // Viewers show transparent parts of an opaque picture black.
            context.fillStyle = options.background
            context.fillRect(0, 0, options.width, options.height)
            context.drawImage(image, 0, 0, options.width, options.height)
            return canvas.toDataURL('image/png')
        } finally {
            URL.revokeObjectURL(objectUrl)
        }
    }

    /**
     * Writes a drawing as XML. The page reads the markup of the renderers as
     * HTML, which forgives doubled attributes and stray quotes. A picture file
     * has to be well-formed XML.
     * @param {string} markup SVG markup.
     * @returns {string}
     */
    static #wellFormed(markup) {
        const svg = new DOMParser()
            .parseFromString(markup, 'text/html')
            .querySelector('svg')
        if (!svg) throw new Error('No drawing.')

        for (const element of [svg, ...svg.querySelectorAll('*')]) {
            for (const { name } of [...element.attributes]) {
                if (!XML_ATTRIBUTE_NAME.test(name)) {
                    element.removeAttribute(name)
                }
            }
        }

        return new XMLSerializer().serializeToString(svg)
    }

    /**
     * Loads one picture.
     * @param {string} url Picture URL.
     * @returns {Promise<HTMLImageElement>}
     */
    static #load(url) {
        return new Promise((resolve, reject) => {
            const image = new Image()
            image.onload = () => resolve(image)
            image.onerror = () => reject(new Error('Unreadable picture.'))
            image.src = url
        })
    }
}
