import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { AppUpdateNoticeController } from '../../src/ui/AppUpdateNoticeController.mjs'

/**
 * Minimal page node with attributes and events.
 */
class FakeNode extends EventTarget {
    /** @type {Map<string, string>} */
    attributes = new Map([['hidden', '']])

    /**
     * Sets one attribute.
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.attributes.set(name, value)
    }

    /**
     * Removes one attribute.
     * @param {string} name Attribute name.
     * @returns {void}
     */
    removeAttribute(name) {
        this.attributes.delete(name)
    }
}

/**
 * Reads one source file of the browser app.
 * @param {string} path Path below `src/`.
 * @returns {Promise<string>}
 */
async function readSource(path) {
    return readFile(new URL('../../src/' + path, import.meta.url), 'utf8')
}

test('the notice appears, leaves again, and passes the click on', () => {
    const nodes = {
        '#appUpdate': new FakeNode(),
        '#appUpdateReload': new FakeNode()
    }
    const notice = new AppUpdateNoticeController({
        querySelector: (selector) => nodes[selector] || null
    })
    let clicks = 0
    notice.bindReload(() => (clicks += 1))
    const isHidden = () => nodes['#appUpdate'].attributes.has('hidden')

    notice.setAvailable(true)
    assert.equal(isHidden(), false)
    nodes['#appUpdateReload'].dispatchEvent(new Event('click'))
    assert.equal(clicks, 1)

    notice.setAvailable(false)
    assert.equal(isHidden(), true)
})

test('a page without the notice still works', () => {
    const notice = new AppUpdateNoticeController({ querySelector: () => null })

    notice.bindReload(() => {})
    notice.setAvailable(true)
    notice.setAvailable(false)
})

test('the notice is hidden at first inside a live region that is always there', async () => {
    const html = (await readSource('index.html')).replace(/\s+/gu, ' ')

    assert.match(
        html,
        /<span class="app-update" role="status"> <span class="app-update__notice" id="appUpdate" hidden>/u
    )
    assert.match(html, /<button [^>]*id="appUpdateReload" type="button"/u)
})

test('the hidden notice takes no place although its style sets a display', async () => {
    const css = await readSource('styles/21-app-update.css')

    assert.match(css, /\.app-update__notice\[hidden\] \{\s*display: none;/u)
    assert.match(
        await readSource('style.css'),
        /@import '\.\/styles\/21-app-update\.css';/u
    )
})

test('version polling announces the same update only once', () => {
    let count = 0
    const node = new FakeNode()
    const notice = new AppUpdateNoticeController(
        { querySelector: () => node },
        () => count++
    )
    for (const available of [false, true, true, true, false, false, true]) {
        notice.setAvailable(available)
    }
    assert.equal(count, 2)
})
