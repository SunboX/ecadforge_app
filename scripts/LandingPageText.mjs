import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const source = new URL('../src/', import.meta.url)
const languages = new URL('i18n/', source)
const section = /<script data-landing-text>[\s\S]*?<\/script>/u

/** Generate the small subset of the dictionaries visible on the start screen. */
export class LandingPageText {
    /**
     * Insert the initial labels before the application starts loading. The full
     * dictionary and all later language changes remain the responsibility of I18n.
     * @param {string} html App shell.
     * @returns {Promise<string>}
     */
    static async apply(html) {
        if (!section.test(html)) throw new Error('Missing start screen labels')
        const keys = new Set(['home.git'])
        for (const [, key] of html.matchAll(/data-i18n="([^"]+)"/gu)) {
            if (
                /^(?:home\.|locale\.|legal\.|view\.|sidebar\.help$|analytics\.settings$|app\.openFolder$)/u.test(
                    key
                )
            ) {
                keys.add(key)
            }
        }
        const labels = {}
        for (const name of (await readdir(languages)).sort()) {
            if (!name.endsWith('.json')) continue
            const dictionary = JSON.parse(
                await readFile(new URL(name, languages), 'utf8')
            )
            labels[name.slice(0, -5)] = Object.fromEntries(
                [...keys].map((key) => [key, dictionary[key]])
            )
        }
        const result = await build({
            write: false,
            bundle: true,
            minify: true,
            charset: 'utf8',
            target: 'esnext',
            entryPoints: [
                fileURLToPath(new URL('landing-text.mjs', import.meta.url))
            ],
            define: { LANDING_LABELS: JSON.stringify(labels) }
        })
        const code = result.outputFiles[0].text.trim()
        return html.replace(
            section,
            () => '<script data-landing-text>' + code + '</script>'
        )
    }
}
