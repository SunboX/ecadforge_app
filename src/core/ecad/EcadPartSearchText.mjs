/** Links inside a text, such as a datasheet or the page of a shop. */
const LINK_PATTERN = /(?:[a-z][a-z0-9+.-]{0,20}:\/\/|\bwww\.)[^\s<>"'()]*/gu

/** Scheme and host in front of the path of a link. */
const LINK_ORIGIN_PATTERN = /^(?:[a-z][a-z0-9+.-]*:\/\/)?[^\\/?#]*/u

/**
 * Paths that start at a variable, a drive, a network share, the home folder,
 * or a relative folder. A slash alone proves nothing: part names such as
 * `RES/0603/4.7K/1%` use it between parameters.
 */
const ROOTED_PATH_PATTERN =
    /^(?:(?:\$\{[^}]*\}|\$\([^)]*\)|[a-z]:|~|\.{1,2})[\\/]|\\\\)/u

/**
 * Names of 3D model, design, and library files, with or without the folders
 * in front of them.
 */
const FILE_PATTERN =
    /\.(?:step|stp|stepz|stpz|wrl|wrz|vrml|iges|igs|stl|obj|gltf|glb|3mf|3ds|3dm|x_t|x_b|sldprt|sat|kicad_[a-z]+|schdoc|pcbdoc|schlib|pcblib|intlib)$/u

/** File extension at the end of a name. Numbers such as `2.54` have none. */
const EXTENSION_PATTERN = /\.(?:[a-z][a-z0-9_]{0,9}|3mf|3ds|3dm)$/u

/** Prefix of CircuitJSON type names such as `simple_resistor`. */
const TYPE_PREFIX_PATTERN = /^simple_(?=[a-z_]+$)/u

/**
 * Reduces parameter values to the text that tells one part from another.
 *
 * The folders of a model library or the address of a shop are the same for
 * every part, so a search in them finds all parts at once. Only the name at
 * the end of a path or link describes the part. The same goes for the prefix
 * that nearly every CircuitJSON type name starts with.
 */
export class EcadPartSearchText {
    /**
     * Returns the searchable text of one parameter value or query term.
     * @param {unknown} value Parameter value or query term.
     * @returns {string} Lowercase text, empty when nothing describes a part.
     */
    static normalize(value) {
        const text = String(value ?? '')
            .toLowerCase()
            .replace(LINK_PATTERN, EcadPartSearchText.#linkName)
            .trim()
            .replace(TYPE_PREFIX_PATTERN, '')

        return ROOTED_PATH_PATTERN.test(text) || FILE_PATTERN.test(text)
            ? EcadPartSearchText.#fileName(
                  text.replace(ROOTED_PATH_PATTERN, '')
              )
            : text
    }

    /**
     * Returns the name at the end of a link, without host and parameters.
     * @param {string} link Lowercase link.
     * @returns {string}
     */
    static #linkName(link) {
        const path = link
            .replace(LINK_ORIGIN_PATTERN, '')
            .replace(/[?#].*$/u, '')
            // Punctuation of the sentence around the link.
            .replace(/[.,;:]+$/u, '')
        return EcadPartSearchText.#fileName(path)
    }

    /**
     * Returns the last name of a path without its file extension.
     * @param {string} path Lowercase path.
     * @returns {string}
     */
    static #fileName(path) {
        const name = path.split(/[\\/]/u).filter(Boolean).at(-1) || ''
        return name.replace(EXTENSION_PATTERN, '')
    }
}
