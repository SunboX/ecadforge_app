/** How long the pointer or the focus rests on a tab, in milliseconds. */
const REST = 70

/**
 * Tells which view somebody is about to open. The pointer reaches a tab some
 * time before the click, and that time is long enough to prepare a lot.
 */
export class ViewTabIntent {
    /**
     * Watches the tabs of a page. Pointers and the keyboard often only pass a
     * tab, so they have to rest on it. Pressing it counts at once.
     * @param {HTMLElement | null} tabsNode Node with all tabs.
     * @param {(viewName: string) => void} callback Gets the view.
     * @param {Window | typeof globalThis} [windowObject] Page with the timers.
     * @returns {void}
     */
    static bind(tabsNode, callback, windowObject = globalThis) {
        let timer
        const cancel = () => windowObject.clearTimeout(timer)
        const rest = (event) => {
            cancel()
            const viewName = ViewTabIntent.#resolveView(event)
            // A finger touches a tab right before it presses it.
            if (!viewName || event.pointerType === 'touch') return
            timer = windowObject.setTimeout(() => callback(viewName), REST)
        }
        const press = (event) => {
            cancel()
            const viewName = ViewTabIntent.#resolveView(event)
            if (viewName && !event.button) callback(viewName)
        }
        tabsNode?.addEventListener('pointerover', rest)
        tabsNode?.addEventListener('focusin', rest)
        tabsNode?.addEventListener('pointerleave', cancel)
        tabsNode?.addEventListener('focusout', cancel)
        tabsNode?.addEventListener('pointerdown', press)
    }

    /**
     * Resolves the view of the tab that an event belongs to.
     * @param {{ target?: any }} event Event on a tab or inside of it.
     * @returns {string}
     */
    static #resolveView(event) {
        return String(
            event.target
                ?.closest?.('[data-view]')
                ?.getAttribute?.('data-view') || ''
        )
    }
}
