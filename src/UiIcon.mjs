/** Renders decorative UI symbols. The surrounding control supplies its name. */
export class UiIcon {
    /**
     * @param {string} name Identifier in the local sprite.
     * @param {string} [classes] Component layout classes.
     * @param {number} [size] Fallback size in CSS pixels.
     * @returns {string} Inline SVG referencing the shared symbol.
     */
    static render(name, classes = 'icon', size = 20) {
        if (
            typeof name !== 'string' ||
            !/^[a-z0-9-]+$/u.test(name) ||
            typeof classes !== 'string' ||
            !/^[\w -]*$/u.test(classes) ||
            !Number.isFinite(size) ||
            size <= 0
        ) {
            throw new TypeError('Invalid UI icon parameters')
        }
        return (
            '<svg class="' +
            classes +
            '" viewBox="0 0 24 24" aria-hidden="true" data-icon="' +
            name +
            '" width="' +
            size +
            '" height="' +
            size +
            '"><use href="#ui-icon-' +
            name +
            '"></use></svg>'
        )
    }
}
