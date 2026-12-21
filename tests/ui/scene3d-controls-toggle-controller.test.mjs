import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene3dControlsToggleController } from '../../src/ui/Scene3dControlsToggleController.mjs'

const COLLAPSED_CLASS = 'is-scene-3d-controls-collapsed'

/**
 * Creates a stage with the two buttons of a 3D view.
 * @returns {{ documentRef: object, isCollapsed: () => boolean, press: (action: string) => void, clickElsewhere: () => void, focused: string[] }}
 */
function createStage() {
    const classes = new Set()
    const listeners = []
    const focused = []
    const button = (action) => ({
        closest: () => button(action),
        getAttribute: () => action,
        focus: () => focused.push(action)
    })
    const stage = {
        classList: {
            toggle: (name, force) =>
                force ? classes.add(name) : classes.delete(name)
        },
        addEventListener: (type, listener) => {
            assert.equal(type, 'click')
            listeners.push(listener)
        },
        querySelector: (selector) =>
            button(/action="(?<action>\w+)"/u.exec(selector).groups.action)
    }
    const click = (target) =>
        listeners.forEach((listener) => listener({ target }))

    return {
        documentRef: {
            querySelector: (selector) =>
                selector === '#viewerStage' ? stage : null
        },
        isCollapsed: () => classes.has(COLLAPSED_CLASS),
        press: (action) => click(button(action)),
        clickElsewhere: () => click({ closest: () => null }),
        focused
    }
}

/**
 * Creates a browser storage that keeps its values between visits.
 * @returns {Storage}
 */
function createStorage() {
    const values = new Map()
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    }
}

test('the 3D sidebar is shown until its button hides it', () => {
    const stage = createStage()
    new Scene3dControlsToggleController(stage.documentRef, {
        storage: createStorage()
    })

    assert.equal(stage.isCollapsed(), false)
    stage.clickElsewhere()
    assert.equal(stage.isCollapsed(), false)
    stage.press('hide')
    assert.equal(stage.isCollapsed(), true)
    stage.press('show')
    assert.equal(stage.isCollapsed(), false)
})

test('the button that takes the place of the pressed one gets the focus', () => {
    const stage = createStage()
    new Scene3dControlsToggleController(stage.documentRef)

    stage.press('hide')
    stage.press('show')
    assert.deepEqual(stage.focused, ['show', 'hide'])
})

test('a later visit starts with the last choice', () => {
    const storage = createStorage()
    const firstVisit = createStage()
    new Scene3dControlsToggleController(firstVisit.documentRef, { storage })
    firstVisit.press('hide')

    const secondVisit = createStage()
    new Scene3dControlsToggleController(secondVisit.documentRef, { storage })
    assert.equal(secondVisit.isCollapsed(), true)
    secondVisit.press('show')

    const thirdVisit = createStage()
    new Scene3dControlsToggleController(thirdVisit.documentRef, { storage })
    assert.equal(thirdVisit.isCollapsed(), false)
})

test('the 3D sidebar can be hidden without a usable browser storage', () => {
    const refuse = () => {
        throw new Error('storage is blocked')
    }
    for (const storage of [null, { getItem: refuse, setItem: refuse }]) {
        const stage = createStage()
        new Scene3dControlsToggleController(stage.documentRef, { storage })

        assert.equal(stage.isCollapsed(), false)
        stage.press('hide')
        assert.equal(stage.isCollapsed(), true)
    }
})

test('a page without a viewer stage is left alone', () => {
    assert.doesNotThrow(
        () => new Scene3dControlsToggleController({ querySelector: () => null })
    )
})
