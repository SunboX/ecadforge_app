import { zipSync } from 'fflate'

const END_RECORD_BYTES = 22
const ZIP64_END_RECORD_BYTES = 56
const ZIP64_LOCATOR_BYTES = 20
const ZIP64_PLACEHOLDER = 0xffffffff

/**
 * Builds fake ZIP archives with a directory entry that announces ZIP64 sizes
 * but does not store them. A reader that keeps looking for the missing field
 * never reaches an end.
 */
export class FakeZip64Archives {
    /**
     * Builds an archive whose only directory lacks the announced sizes.
     * @param {Record<string, Uint8Array>} files Archive members.
     * @returns {Uint8Array} Archive bytes.
     */
    static withoutSizes(files) {
        const { members, directory, entryCount } =
            FakeZip64Archives.#split(files)
        return FakeZip64Archives.#join([
            members,
            FakeZip64Archives.#directoryWithoutSizes(
                directory,
                entryCount,
                members.byteLength,
                0
            )
        ])
    }

    /**
     * Builds a valid archive whose comment holds a second directory that lacks
     * the announced sizes. Readers that check the comment length use the first
     * directory, readers that take the last end record use the second one.
     * @param {Record<string, Uint8Array>} files Archive members.
     * @returns {Uint8Array} Archive bytes.
     */
    static withoutSizesInComment(files) {
        const { archive, directory, entryCount } =
            FakeZip64Archives.#split(files)
        const comment = FakeZip64Archives.#directoryWithoutSizes(
            directory,
            entryCount,
            archive.byteLength,
            1
        )
        const combined = FakeZip64Archives.#join([archive, comment])
        new DataView(combined.buffer).setUint16(
            archive.byteLength - 2,
            comment.byteLength,
            true
        )
        return combined
    }

    /**
     * Builds one valid archive and separates its members from its directory.
     * @param {Record<string, Uint8Array>} files Archive members.
     * @returns {{ archive: Uint8Array, members: Uint8Array, directory: Uint8Array, entryCount: number }} Archive parts.
     */
    static #split(files) {
        const archive = zipSync(files)
        const endOffset = archive.byteLength - END_RECORD_BYTES
        const view = new DataView(
            archive.buffer,
            archive.byteOffset,
            archive.byteLength
        )
        const directoryOffset = view.getUint32(endOffset + 16, true)
        return {
            archive,
            members: archive.slice(0, directoryOffset),
            directory: archive.slice(directoryOffset, endOffset),
            entryCount: view.getUint16(endOffset + 10, true)
        }
    }

    /**
     * Copies a directory, replaces the first compressed size by the ZIP64
     * placeholder, and appends the ZIP64 end records.
     * @param {Uint8Array} directory Valid directory entries.
     * @param {number} entryCount Number of entries.
     * @param {number} offset Position of the directory in the archive.
     * @param {number} commentLength Comment length of the last end record.
     * @returns {Uint8Array} Directory and end records.
     */
    static #directoryWithoutSizes(
        directory,
        entryCount,
        offset,
        commentLength
    ) {
        const entries = directory.slice()
        new DataView(entries.buffer).setUint32(20, ZIP64_PLACEHOLDER, true)

        const zip64End = new DataView(new ArrayBuffer(ZIP64_END_RECORD_BYTES))
        zip64End.setUint32(0, 0x06064b50, true)
        zip64End.setUint32(4, ZIP64_END_RECORD_BYTES - 12, true)
        zip64End.setUint32(24, entryCount, true)
        zip64End.setUint32(32, entryCount, true)
        zip64End.setUint32(40, entries.byteLength, true)
        zip64End.setUint32(48, offset, true)

        const locator = new DataView(new ArrayBuffer(ZIP64_LOCATOR_BYTES))
        locator.setUint32(0, 0x07064b50, true)
        locator.setUint32(8, offset + entries.byteLength, true)
        locator.setUint32(16, 1, true)

        const end = new DataView(new ArrayBuffer(END_RECORD_BYTES))
        end.setUint32(0, 0x06054b50, true)
        end.setUint16(8, entryCount, true)
        end.setUint16(10, entryCount, true)
        end.setUint32(12, entries.byteLength, true)
        end.setUint32(16, ZIP64_PLACEHOLDER, true)
        end.setUint16(20, commentLength, true)

        return FakeZip64Archives.#join([
            entries,
            new Uint8Array(zip64End.buffer),
            new Uint8Array(locator.buffer),
            new Uint8Array(end.buffer)
        ])
    }

    /**
     * Joins byte ranges in their given order.
     * @param {Uint8Array[]} parts Byte ranges.
     * @returns {Uint8Array} Joined bytes.
     */
    static #join(parts) {
        const joined = new Uint8Array(
            parts.reduce((total, part) => total + part.byteLength, 0)
        )
        let offset = 0
        for (const part of parts) {
            joined.set(part, offset)
            offset += part.byteLength
        }
        return joined
    }
}
