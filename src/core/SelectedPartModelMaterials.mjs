import { PcbScene3dModelMaterialFiles } from 'pcb-scene3d-viewer/scene3d'
import { EcadFormatRegistry } from './ecad/EcadFormatRegistry.mjs'
import { SelectedPartModelAssets } from './SelectedPartModelAssets.mjs'

const LINE_FEED = 0x0a
const STATEMENT = /^(\s*mtllib\s+)([^#]*[^#\s])(.*)$/su

/**
 * Packs the material files of OBJ models. All of them lie beside their model
 * in an exported archive, whatever folder they come from.
 */
export class SelectedPartModelMaterials {
    /** @type {object[]} */
    #files

    /** Archive names by file, for models that share one. @type {Map<object, string>} */
    #names = new Map()

    /** Names in use. Some file systems do not tell upper from lower case. @type {Set<string>} */
    #used = new Set()

    /**
     * @param {object[]} sessionAssets Files of the session.
     */
    constructor(sessionAssets) {
        this.#files = sessionAssets.filter((asset) =>
            [asset?.relativePath, asset?.name].some(
                (name) =>
                    EcadFormatRegistry.resolveCompanionFormat(name) === 'mtl'
            )
        )
    }

    /**
     * Finds the material files that an OBJ model names. The model is only
     * changed where the name of a file in the archive is not the stated one.
     * @param {object} asset File of the model.
     * @param {Uint8Array} bytes Content of the model.
     * @returns {Promise<{ bytes: Uint8Array, materials: { name: string, bytes: Uint8Array }[], missing: string[] }>}
     */
    async pack(asset, bytes) {
        const model = {
            name: asset.name,
            relativePath: asset.relativePath,
            relatedFiles: this.#files
        }
        const found = new Map()
        const missing = []
        const pieces = []
        let kept = 0

        for (const line of SelectedPartModelMaterials.#statements(bytes)) {
            const { stated, files } = SelectedPartModelMaterials.#resolve(
                model,
                line.names
            )
            const names = stated.map((name, index) => {
                if (!files[index]) {
                    missing.push(name)
                    return name
                }
                const packed = this.#archiveName(files[index], name)
                found.set(files[index], packed)
                return packed
            })
            if (names.every((name, index) => name === stated[index])) continue

            pieces.push(
                bytes.subarray(kept, line.start),
                new TextEncoder().encode(
                    line.before + names.join(' ') + line.after
                )
            )
            kept = line.end
        }

        const materials = []
        for (const [file, name] of found) {
            materials.push({
                name,
                bytes: await SelectedPartModelAssets.bytes(file)
            })
        }
        return {
            bytes: pieces.length
                ? SelectedPartModelMaterials.#join([
                      ...pieces,
                      bytes.subarray(kept)
                  ])
                : bytes,
            materials,
            missing
        }
    }

    /**
     * Lists the material files beside every copy of their model in the archive.
     * @param {{ path: string }[]} entries Files of the archive.
     * @param {{ name: string, materials?: { name: string, bytes: Uint8Array }[] }[]} models Packaged models.
     * @returns {{ path: string, bytes: Uint8Array, contentType: string }[]}
     */
    static entries(entries, models) {
        const added = new Map()
        for (const { name, materials = [] } of models) {
            for (const { path } of entries) {
                if (SelectedPartModelAssets.baseName(path) !== name) continue
                const folder = path.slice(0, -name.length)
                for (const material of materials) {
                    added.set(folder + material.name, {
                        path: folder + material.name,
                        bytes: material.bytes,
                        contentType: 'model/mtl'
                    })
                }
            }
        }
        return [...added.values()]
    }

    /**
     * Lists the lines that name material files. The rest of the model stays
     * undecoded, since models are large and their encoding is unknown.
     * @param {Uint8Array} bytes Content of the model.
     * @returns {{ start: number, end: number, before: string, names: string, after: string }[]}
     */
    static #statements(bytes) {
        const decoder = new TextDecoder()
        const statements = []
        for (let start = 0; start < bytes.length; ) {
            const next = bytes.indexOf(LINE_FEED, start)
            const end = next < 0 ? bytes.length : next
            if (SelectedPartModelMaterials.#hasKeyword(bytes, start, end)) {
                const [, before, names, after] =
                    STATEMENT.exec(
                        decoder.decode(bytes.subarray(start, end))
                    ) || []
                if (names) statements.push({ start, end, before, names, after })
            }
            start = end + 1
        }
        return statements
    }

    /**
     * Tells quickly whether the first word of a line can be `mtllib`.
     * @param {Uint8Array} bytes Content of the model.
     * @param {number} start Start of the line.
     * @param {number} end End of the line.
     * @returns {boolean}
     */
    static #hasKeyword(bytes, start, end) {
        let index = start
        while (index < end && bytes[index] <= 0x20) index += 1
        return bytes[index] === 0x6d && bytes[index + 1] === 0x74
    }

    /**
     * Finds the files of one statement. A name can contain spaces, or the
     * spaces separate several names.
     * @param {object} model Model with the files of the session.
     * @param {string} names Stated names.
     * @returns {{ stated: string[], files: (object | null)[] }}
     */
    static #resolve(model, names) {
        const whole = names.replace(/^(['"])(.*)\1$/u, '$2')
        const file = PcbScene3dModelMaterialFiles.find(model, whole)
        const stated = file ? [whole] : whole.split(/\s+/u)
        return {
            stated,
            files: file
                ? [file]
                : stated.map((name) =>
                      PcbScene3dModelMaterialFiles.find(model, name)
                  )
        }
    }

    /**
     * Returns the name of a file in the archive.
     * @param {object} file Material file.
     * @param {string} stated Name that the model states.
     * @returns {string}
     */
    #archiveName(file, stated) {
        const known = this.#names.get(file)
        if (known) return known

        const base = SelectedPartModelAssets.baseName(stated).replace(
            /[<>:"|?*\u0000-\u001f]+/gu,
            '-'
        )
        const stem = base.replace(/\.mtl$/iu, '')
        let name = base
        for (let index = 2; this.#used.has(name.toLowerCase()); index += 1) {
            name = stem + '-' + index + '.mtl'
        }
        this.#used.add(name.toLowerCase())
        this.#names.set(file, name)
        return name
    }

    /**
     * Joins pieces of a file.
     * @param {Uint8Array[]} pieces Pieces in order.
     * @returns {Uint8Array}
     */
    static #join(pieces) {
        const joined = new Uint8Array(
            pieces.reduce((sum, piece) => sum + piece.length, 0)
        )
        let offset = 0
        for (const piece of pieces) {
            joined.set(piece, offset)
            offset += piece.length
        }
        return joined
    }
}
