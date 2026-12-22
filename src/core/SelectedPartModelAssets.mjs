/**
 * Finds the files of 3D models among the files of a session and reads them.
 */
export class SelectedPartModelAssets {
    /**
     * Finds the file that one model reference names. Files in different folders
     * can share a name, so the one whose path agrees furthest from its end is
     * the right one.
     * @param {object} reference Model reference.
     * @param {object[]} assets Files.
     * @returns {object | null}
     */
    static find(reference, assets) {
        const paths = SelectedPartModelAssets.#paths(reference)
        let best = null
        let most = 0

        for (const asset of assets) {
            for (const path of SelectedPartModelAssets.#paths(asset)) {
                for (const wanted of paths) {
                    const count = SelectedPartModelAssets.#sharedEnd(
                        wanted,
                        path
                    )
                    if (count > most) {
                        best = asset
                        most = count
                    }
                }
            }
        }
        return best
    }

    /**
     * Reads the bytes of a file.
     * @param {object} asset File of the session or of the document.
     * @returns {Promise<Uint8Array>}
     */
    static async bytes(asset) {
        if (asset?.bytes) {
            return SelectedPartModelAssets.#toUint8Array(asset.bytes)
        }
        if (asset?.file?.arrayBuffer) {
            return SelectedPartModelAssets.#toUint8Array(
                await asset.file.arrayBuffer()
            )
        }
        if (asset?.file) {
            return SelectedPartModelAssets.#toUint8Array(asset.file)
        }

        const text = [asset?.text, asset?.content].find(
            (value) => typeof value === 'string'
        )
        return SelectedPartModelAssets.#toUint8Array(text)
    }

    /**
     * Normalizes a path for comparisons.
     * @param {unknown} value Raw path.
     * @returns {string}
     */
    static normalize(value) {
        return String(value || '')
            .replace(/\\/gu, '/')
            .replace(/^\$\{KIPRJMOD\}\//iu, '')
            .replace(/^\.\//u, '')
            .toLowerCase()
    }

    /**
     * Returns the last segment of a path.
     * @param {unknown} value Raw path.
     * @returns {string}
     */
    static baseName(value) {
        return (
            String(value || '')
                .replace(/\\/gu, '/')
                .split('/')
                .filter(Boolean)
                .at(-1) || ''
        )
    }

    /**
     * Lists the paths and names of a reference or a file, split into segments.
     * @param {object} source Model reference or file.
     * @returns {string[][]}
     */
    static #paths(source) {
        return [
            source?.relativePath,
            source?.path,
            source?.modelPath,
            source?.sourceUrl,
            source?.name,
            source?.modelName,
            source?.fileName
        ]
            .map((value) =>
                SelectedPartModelAssets.normalize(value)
                    .split('/')
                    .filter(Boolean)
            )
            .filter((segments) => segments.length)
    }

    /**
     * Counts the segments that two paths share, seen from their ends.
     * @param {string[]} left First path.
     * @param {string[]} right Second path.
     * @returns {number}
     */
    static #sharedEnd(left, right) {
        let count = 0
        while (
            count < Math.min(left.length, right.length) &&
            left.at(-1 - count) === right.at(-1 - count)
        ) {
            count += 1
        }
        return count
    }

    /**
     * Converts common binary inputs into bytes.
     * @param {unknown} value Candidate value.
     * @returns {Uint8Array}
     */
    static #toUint8Array(value) {
        if (value instanceof Uint8Array || value instanceof ArrayBuffer) {
            return new Uint8Array(value)
        }
        if (ArrayBuffer.isView(value)) {
            return new Uint8Array(
                value.buffer,
                value.byteOffset,
                value.byteLength
            )
        }
        return typeof value === 'string'
            ? new TextEncoder().encode(value)
            : new Uint8Array(0)
    }
}
