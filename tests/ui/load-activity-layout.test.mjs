import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

/**
 * Reads one stylesheet with single spaces only.
 * @param {string} name File name below `src/styles/`.
 * @returns {Promise<string>}
 */
async function readStyles(name) {
    const text = await readFile(
        new URL('../../src/styles/' + name, import.meta.url),
        'utf8'
    )
    return text.replace(/\s+/gu, ' ')
}

/**
 * Returns the declarations of one rule.
 * @param {string} css Stylesheet.
 * @param {string} selector Selector of the rule.
 * @returns {string}
 */
function rule(css, selector) {
    const start = css.indexOf(selector + ' {')
    assert.notEqual(start, -1, selector)
    return css.slice(start, css.indexOf('}', start))
}

/**
 * Reads a length in rem.
 * @param {string} declarations Declarations of a rule.
 * @param {string} property Property name.
 * @returns {number}
 */
function rem(declarations, property) {
    return Number(
        new RegExp('(?:^|[ {;])' + property + ': ([\\d.]+)rem', 'u').exec(
            declarations
        )[1]
    )
}

test('a running step does not change the height of the tabs or the 3D toolbar', async () => {
    const activity = await readStyles('21-load-activity.css')
    const tab = rule(await readStyles('20-viewer.css'), '.view-tab')
    const button = rule(
        await readStyles('31-scene3d-controls-toggle.css'),
        '.scene-3d__controls-toggle'
    )
    const place =
        ':is(.view-tabs__activity, .scene-3d__toolbar, .viewer-main) > .load-activity'
    const box = rule(activity, place)
    const bar = rule(activity, '.load-activity__bar')

    // A label above the bar and a detail below it, with a gap between each.
    const text = rem(box, 'font-size') * /line-height: ([\d.]+)/u.exec(box)[1]
    const height = 2 * text + rem(bar, 'height') + 2 * rem(box, 'gap')
    assert.ok(height < rem(tab, 'min-height'), height + 'rem')
    assert.ok(height < rem(button, 'min-height'), height + 'rem')

    assert.match(
        rule(activity, place + ' > .load-activity__bar'),
        /margin-block: 0;/u
    )

    // Neither the texts nor the names of the tabs may wrap to a second line.
    const texts = rule(
        activity,
        place + ' > :is([data-load-label], [data-load-detail])'
    )
    assert.match(texts, /white-space: nowrap;/u)
    assert.match(tab, /flex: none;/u)
    assert.match(tab, /white-space: nowrap;/u)
})

test('a narrow 3D view shows the running step without a toolbar line of its own', async () => {
    const activity = await readStyles('21-load-activity.css')

    assert.match(
        rule(activity, '.scene-3d'),
        /container: scene-3d \/ inline-size;/u
    )
    const narrow = activity.slice(
        activity.indexOf('@container scene-3d (max-width: 38rem)')
    )
    const box = rule(narrow, '.scene-3d__toolbar .load-activity')
    assert.match(rule(narrow, '.scene-3d__toolbar'), /position: relative;/u)
    assert.match(box, /position: absolute;/u)
    // It lies over the view, which still has to take clicks and drags.
    assert.match(box, /pointer-events: none;/u)
})

test('a drawing that is shown early does not move on a narrow window', async () => {
    const activity = await readStyles('21-load-activity.css')
    const sidebar = await readStyles('24-viewer-sidebar-responsive.css')

    // The running step lies over the drawing instead of pushing it down.
    assert.match(
        rule(activity, '.viewer-main'),
        /container: viewer-main \/ inline-size;/u
    )
    const narrow = activity.slice(
        activity.indexOf('@container viewer-main (max-width: 49rem)')
    )
    const box = rule(
        narrow,
        ':is(.viewer-main, .pcb-view__toolbar) > .load-activity'
    )
    assert.match(rule(narrow, '.pcb-view__toolbar'), /position: relative;/u)
    assert.match(box, /position: absolute;/u)
    assert.match(box, /pointer-events: none;/u)

    // The sidebar below takes its room before it has something to list.
    const phone = sidebar.slice(sidebar.indexOf('@media (max-width: 860px)'))
    assert.match(rule(phone, '.document-rail:empty'), /min-height: 12rem;/u)
})

test('the bar does not call the app ready while a step is running', async () => {
    const activity = await readStyles('21-load-activity.css')
    const page = (
        await readFile(new URL('../../src/index.html', import.meta.url), 'utf8')
    ).replace(/\s+/gu, ' ')

    assert.match(
        rule(
            activity,
            '.view-tabs__activity:has(.load-activity:not([hidden])) + .view-tabs__status'
        ),
        /display: none;/u
    )
    // The rule needs both elements right behind each other.
    assert.match(
        page,
        /<div class="view-tabs__activity">.*?<\/div> <\/div> <span class="view-tabs__status"/u
    )
})

test('the browser can move the filled part of the bar without the page', async () => {
    const activity = await readStyles('21-load-activity.css')
    const page = (
        await readFile(new URL('../../src/index.html', import.meta.url), 'utf8')
    ).replace(/\s+/gu, ' ')

    // It is as wide as the bar and gets scaled from its left end.
    const fill = rule(activity, '.load-activity__fill')
    assert.match(fill, /display: block;/u)
    assert.match(fill, /transform: scaleX\(0\);/u)
    assert.match(fill, /transform-origin: 0 50%;/u)
    assert.match(rule(activity, '.load-activity__bar'), /overflow: hidden;/u)

    // Screen readers get the native element instead of the drawn bar.
    assert.match(page, /<progress class="sr-only" aria-label="[^"]+" ?>/u)
    assert.match(
        page,
        /<span class="load-activity__bar" aria-hidden="true"> <span class="load-activity__fill" data-load-fill ?>/u
    )
})

test('a load on the landing page is shown right below the opening controls', async () => {
    const page = (
        await readFile(new URL('../../src/index.html', import.meta.url), 'utf8')
    ).replace(/\s+/gu, ' ')

    // The indicator moves in beside the message, above the sample projects.
    assert.match(
        page,
        /<\/form> <div class="start-notice"> <p id="landingStatusMessage"[^>]*><\/p> <\/div> <div class="start-examples">/u
    )
    // One notice is enough while the indicator tells the same.
    assert.match(
        rule(
            await readStyles('64-start.css'),
            "#dropZone .start-notice:has(> .load-activity:not([hidden])) > .dropzone__status[data-status='loading']"
        ),
        /display: none;/u
    )
})

test('a waiting load moves without the page and without turns for those who asked for less motion', async () => {
    const activity = await readStyles('21-load-activity.css')
    const start = await readStyles('64-start.css')
    const stripe = '.load-activity[data-waiting] .load-activity__bar::after'
    const notice = '#dropZone .start-notice > .load-activity'

    assert.match(rule(activity, stripe), /animation: [^;]+ infinite;/u)
    assert.match(
        rule(start, notice + '::before'),
        /animation: [^;]+ infinite;/u
    )

    // Browsers animate only these two while the page is busy.
    const keyframes = [
        ...(activity + start).matchAll(
            /@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})* \}/gu
        )
    ]
    assert.equal(keyframes.length, 4)
    for (const [text] of keyframes)
        for (const [, property] of text.matchAll(/([\w-]+): [^;]+;/gu))
            assert.ok(['transform', 'opacity'].includes(property), text)

    const calm = (css) =>
        css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    assert.match(rule(calm(activity), stripe), /load-activity-breathe/u)
    assert.match(
        rule(calm(start), notice + '::before'),
        /load-activity-breathe/u
    )
    assert.match(rule(calm(start), notice + '::after'), /animation: none;/u)
})
