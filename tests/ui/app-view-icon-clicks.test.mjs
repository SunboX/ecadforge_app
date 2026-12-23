import assert from 'node:assert/strict'
import test from 'node:test'
import { AppView } from '../../src/ui/AppView.mjs'

/**
 * Page that hands its events to the delegated listeners of the app view.
 */
class FakePage {
    /** @type {Map<string, ((event: any) => void)[]>} */
    #listeners = new Map()

    /**
     * Registers one listener.
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, [
            ...(this.#listeners.get(type) || []),
            listener
        ])
    }

    /**
     * Fires one event on a target.
     * @param {string} type Event type.
     * @param {unknown} target Event target.
     * @returns {boolean} Whether the default action was prevented.
     */
    fire(type, target) {
        let prevented = false
        for (const listener of this.#listeners.get(type) || []) {
            listener({ target, preventDefault: () => (prevented = true) })
        }
        return prevented
    }

    /**
     * The page has none of the nodes the app view looks for.
     * @returns {null}
     */
    querySelector() {
        return null
    }
}

/**
 * Creates a shape inside the icon of a control. It is an SVG element, so it is
 * no instance of HTMLElement, but it knows the elements around it.
 * @param {string} selector Selector that finds the control.
 * @param {object} control Control around the icon.
 * @returns {{ closest: (selector: string) => object | null }}
 */
function iconShape(selector, control) {
    return { closest: (asked) => (asked === selector ? control : null) }
}

test('a click on the icon of a sample button opens the sample', () => {
    const page = new FakePage()
    const opened = []
    new AppView(page).bindDemoSelection((demoId) => opened.push(demoId))

    const shape = iconShape('[data-demo-id]', { dataset: { demoId: 'kicad' } })
    assert.equal(page.fire('click', shape), true)
    assert.equal(page.fire('click', iconShape('main', {})), false)
    assert.equal(page.fire('click', null), false)

    assert.deepEqual(opened, ['kicad'])
})

test('a click on the icon of an open button counts as local opening', () => {
    const page = new FakePage()
    let count = 0
    new AppView(page).bindLocalOpen(() => (count += 1))

    // The label opens the picker itself, so its default action must remain.
    assert.equal(page.fire('click', iconShape('[data-local-open]', {})), false)
    page.fire('click', iconShape('main', {}))

    assert.equal(count, 1)
})

test('the model search box reports its new state', () => {
    const page = new FakePage()
    const states = []
    new AppView(page).bindModelSearchPreferenceChange((on) => states.push(on))

    page.fire(
        'change',
        iconShape('[data-scene-3d-model-search]', { checked: true })
    )
    page.fire('change', iconShape('main', {}))

    assert.deepEqual(states, [true])
})
