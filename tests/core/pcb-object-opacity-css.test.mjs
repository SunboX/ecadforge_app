import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbObjectOpacityCssRenderer } from '../../src/core/PcbObjectOpacityCssRenderer.mjs'
import { PcbObjectSelectors } from '../../src/core/PcbObjectSelectors.mjs'
import { PcbObjectVisibilityModel } from '../../src/core/PcbObjectVisibilityModel.mjs'

const CATEGORIES = PcbObjectVisibilityModel.resolveObjectCategories().map(
    ({ key }) => key
)
// One class of the drawing, and one class or attribute of the shape.
const PLAIN =
    /^\.pcb-svg(?:--[a-z]+)? (?:\.[\w-]+|\[[\w-]+(?:~?='[\w-]+')?\])$/u

test('selectors of all sliders weigh the same', () => {
    for (const category of CATEGORIES) {
        const [known, ...others] = PcbObjectSelectors.of(category)
        for (const selector of known) assert.match(selector, PLAIN, category)
        // Shapes without names belong to one category, so no other rule counts.
        for (const selector of others.flat()) {
            assert.ok(selector.endsWith(':not([data-pcb-objects])'), selector)
        }
    }
    assert.match(PcbObjectSelectors.KEEPOUTS, PLAIN)
})

test('programs that do not know a condition still know a rule', () => {
    const rules = PcbObjectOpacityCssRenderer.render(['page'], {
        keepouts: 30,
        silkscreen: 60,
        pads: 80
    })
    const lists = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/gu)].map(
        ([, selectors]) => selectors
    )

    // One unknown selector makes such a program drop the whole rule.
    for (const list of lists.filter((list) => /:where|:not/u.test(list))) {
        assert.ok(
            list
                .split(/, (?=\.pcb-svg)/u)
                .every((selector) => /:where|:not/u.test(selector)),
            list
        )
    }
    assert.ok(lists.some((list) => !/:where|:not/u.test(list)))
})

test('a hole in a faded pad has a rule of its own only if both are lowered', () => {
    const inGroup = (opacities) =>
        PcbObjectOpacityCssRenderer.render([], opacities)
            .split('}')
            .filter((rule) => / :where\(\.pcb-svg/u.test(rule))

    assert.deepEqual(inGroup({ holes: 40 }), [])
    assert.deepEqual(inGroup({ holes: 40, tracks: 50 }), [])
    assert.deepEqual(inGroup({ holes: 0, pads: 50 }), [])
    assert.deepEqual(inGroup({ holes: 40, pads: 0 }), [])
    // The pad keeps 80 %, and half of that are the 40 % of the hole.
    const [rule] = inGroup({ holes: 40, pads: 80 })
    assert.match(rule, /fill-opacity: 0\.5 !important/u)
    // The pad is paler than the hole has to be, so the hole loses no more.
    const [paler] = inGroup({ holes: 40, pads: 20 })
    assert.match(paler, /fill-opacity: 1 !important/u)
    // Another program drops these rules only.
    assert.ok(
        PcbObjectOpacityCssRenderer.render([], {
            holes: 40,
            pads: 80
        }).includes(PcbObjectOpacityCssRenderer.render([], { holes: 40 }))
    )
})

test('the lowest slider has the last rule, and an unknown one has none', () => {
    const rules = PcbObjectOpacityCssRenderer.render(['zones', 'unknown'], {
        keepouts: 30,
        pads: 60,
        tracks: 100
    })
    const places = ['pads', 'keepouts', 'zones'].map((category) =>
        rules.indexOf(`[data-pcb-objects~='${category}']`)
    )

    assert.ok(places[0] >= 0)
    assert.deepEqual(
        places,
        [...places].sort((first, second) => first - second)
    )
    assert.doesNotMatch(rules, /undefined|unknown|tracks/u)
    assert.match(rules, /\.pcb-zone \{ opacity: 0 !important; \}$/u)
    assert.equal(PcbObjectOpacityCssRenderer.render(), '')
})

test('a moving slider gets rules at any value, and others below 100 percent', () => {
    const rules = PcbObjectOpacityCssRenderer.renderPreview(
        [],
        { tracks: 100, unknown: 50 },
        { pads: 100, vias: 40 }
    )

    assert.ok(rules.includes("[data-pcb-objects~='tracks']"))
    assert.ok(rules.includes("[data-pcb-objects~='vias']"))
    assert.doesNotMatch(rules, /~='pads'|unknown|undefined/u)
})
