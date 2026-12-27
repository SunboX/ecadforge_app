import path from 'node:path'
import {
    mkdir,
    readFile,
    readdir,
    realpath,
    rm,
    writeFile
} from 'node:fs/promises'
import { build, transform } from 'esbuild'
import { StaticModuleDownloads } from './StaticModuleDownloads.mjs'
import { StaticReleaseRewriter } from './StaticReleaseRewriter.mjs'

const IMPORT_MAP = /[ \t]*<script type="importmap">([\s\S]*?)<\/script>\n?/
const INLINE_SCRIPT = /<script data-inline src="([^"]+)"><\/script>/g
const BUNDLED_EXTENSIONS = new Set(['.mjs', '.js', '.css'])
const CHUNK_DIRECTORY = 'chunks'
const TARGET_CHUNK_BYTES = 1024 * 1024
// Limit how much of a startup download a slow connection has to repeat.
const STARTUP_CHUNK_BYTES = 384 * 1024

/**
 * Joins the modules and styles of one built release into a few files. A page
 * that needs hundreds of files does not start when one request fails.
 *
 * Modules are resolved as the browser does it, from the import map and the
 * URLs in the release, so the bundled release runs the same files as the
 * unbundled app of the local server.
 */
export class StaticModuleBundler {
    #releaseRoot
    #basePath
    #version
    #files
    #importMap = {}
    #startup = new Map()

    /**
     * @param {{ releaseRoot: string, basePath: string, version: string, files: string[] }} options Release tree whose asset paths already begin with the base path.
     */
    constructor({ releaseRoot, basePath, version, files }) {
        this.#releaseRoot = releaseRoot
        this.#basePath = basePath
        this.#version = version
        this.#files = new Set(files)
    }

    /**
     * Bundles one release tree in place.
     * @param {string} releaseRoot
     * @param {string} version
     * @returns {Promise<{ entries: string[], chunks: string[] }>} Written modules and styles.
     */
    static async bundle(releaseRoot, version) {
        return new StaticModuleBundler({
            // The bundler reports files by their real path.
            releaseRoot: await realpath(releaseRoot),
            basePath: StaticReleaseRewriter.releaseBasePath(
                StaticReleaseRewriter.pendingReleaseId
            ),
            version,
            files: await StaticReleaseRewriter.listFiles(releaseRoot)
        }).#run()
    }

    /**
     * Bundles everything the pages load and removes the single files.
     * @returns {Promise<{ entries: string[], chunks: string[] }>}
     */
    async #run() {
        const { entries, kept } = await this.#readPages()
        const scanned = new Set()
        const splits = new Set()
        let result
        let downloads

        // Workers and modules that are loaded by their URL become known only
        // from the modules that load them.
        for (;;) {
            const known = entries.size
            result = await this.#build([...entries, ...splits])
            const inputs = Object.keys(result.metafile.inputs)
                .map((input) => this.#fileOfInput(input))
                .filter((file) => !scanned.has(file))
            for (const file of inputs) scanned.add(file)
            const found = await Promise.all(
                inputs.map((file) => this.#findLoadedFiles(file))
            )
            for (const { modules, directories } of found) {
                for (const file of modules) entries.add(file)
                for (const directory of directories) kept.add(directory)
            }
            if (known !== entries.size) continue

            // An extra entry makes esbuild share the modules below it in a
            // separate chunk. The browser only needs the shared code, not
            // the extra entry that re-exports it.
            downloads = new StaticModuleDownloads(result.metafile)
            const startup = new Set()
            for (const entries of this.#startup.values()) {
                for (const entry of entries.keys()) {
                    downloads.staticModules(entry, startup)
                }
            }
            const previous = splits.size
            for (const [file, output] of Object.entries(
                result.metafile.outputs
            )) {
                const initial = startup.has(file)
                if (!initial && !file.startsWith(CHUNK_DIRECTORY + '/'))
                    continue
                const limit = initial ? STARTUP_CHUNK_BYTES : TARGET_CHUNK_BYTES
                if (output.bytes <= limit || !file.endsWith('.mjs')) continue
                const split = StaticModuleBundler.#splitPoint(
                    result.metafile,
                    output
                )
                if (split) splits.add(this.#fileOfInput(split))
            }
            if (splits.size === previous) break
        }

        await this.#writeStartupModules(downloads)
        const written = await this.#write(
            downloads,
            result.outputFiles.filter((output) => {
                const file = StaticModuleBundler.#withoutSecondExtension(
                    this.#relativePath(output.path)
                ).replace(/\.map$/, '')
                return !splits.has(file) || entries.has(file)
            })
        )
        await this.#removeSingleFiles(written, kept)
        return {
            entries: [...entries].sort(),
            chunks: written
                .filter(
                    (file) =>
                        file.startsWith(CHUNK_DIRECTORY + '/') &&
                        !file.endsWith('.map')
                )
                .sort()
        }
    }

    /**
     * Finds the static dependency tree closest to half a large download.
     * Count cycles only once and leave indivisible modules together. Both
     * parts must be substantial to justify another request on the shared host.
     * @param {import('esbuild').Metafile} graph
     * @param {import('esbuild').Metafile['outputs'][string]} chunk
     * @returns {string | undefined} An internal module, never a public or lazy entry.
     */
    static #splitPoint(graph, chunk) {
        const entries = new Set(
            Object.values(graph.outputs).map((out) => out.entryPoint)
        )
        let best
        let distance = chunk.bytes / 4
        for (const file of Object.keys(chunk.inputs)) {
            if (entries.has(file) || !/\.m?js$/.test(file)) continue
            const seen = new Set([file])
            let bytes = 0
            for (const name of seen) {
                bytes += chunk.inputs[name].bytesInOutput
                for (const dependency of graph.inputs[name].imports) {
                    if (
                        dependency.kind === 'import-statement' &&
                        chunk.inputs[dependency.path]
                    ) {
                        seen.add(dependency.path)
                    }
                }
            }
            const difference = Math.abs(bytes - chunk.bytes / 2)
            if (difference < distance) {
                best = file
                distance = difference
            }
        }
        return best
    }

    /**
     * Collects the modules and styles of all pages. Takes the import map out
     * of them, because no bundled module names a package anymore, and puts the
     * inline scripts in.
     * @returns {Promise<{ entries: Set<string>, kept: Set<string> }>} Files to bundle, and files or directories that stay as they are.
     */
    async #readPages() {
        const entries = new Set()
        const kept = new Set()

        for (const page of this.#files) {
            if (!/^[^/]+\.html$/.test(page)) continue
            const pagePath = path.join(this.#releaseRoot, page)
            const source = await readFile(pagePath, 'utf8')
            const importMap = source.match(IMPORT_MAP)
            if (importMap) {
                Object.assign(this.#importMap, JSON.parse(importMap[1]).imports)
            }
            const html = await this.#inlineScripts(
                source.replace(IMPORT_MAP, '')
            )
            if (html !== source) await writeFile(pagePath, html)
            for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
                const url = tag.match(/\s(?:src|href)="([^"]+)"/)?.[1] || ''
                const file = this.#fileOfUrl(url)
                if (!file || !BUNDLED_EXTENSIONS.has(path.posix.extname(file)))
                    continue
                const isClassicScript =
                    tag.startsWith('<script') && !/type="module"/.test(tag)
                ;(isClassicScript ? kept : entries).add(file)
                if (
                    tag.includes('data-startup') &&
                    tag.includes('type="module"')
                ) {
                    if (!this.#startup.has(pagePath))
                        this.#startup.set(pagePath, new Map())
                    const output =
                        StaticModuleBundler.#outputName(file) + '.mjs'
                    this.#startup.get(pagePath).set(output, url)
                }
            }
        }

        return { entries, kept }
    }

    /**
     * Writes the scripts marked with `data-inline` into the page, for scripts
     * that must work when other files do not arrive.
     * @param {string} html
     * @returns {Promise<string>}
     */
    async #inlineScripts(html) {
        const codes = new Map()
        for (const [, url] of html.matchAll(INLINE_SCRIPT)) {
            const file = this.#fileOfUrl(url)
            if (!this.#files.has(file)) {
                throw new Error('The release has no file for ' + url)
            }
            const { code } = await transform(
                await readFile(path.join(this.#releaseRoot, file), 'utf8'),
                { minify: true, legalComments: 'none', target: 'esnext' }
            )
            codes.set(url, code.trim())
        }
        return html.replace(
            INLINE_SCRIPT,
            (_tag, url) => `<script>${codes.get(url)}</script>`
        )
    }

    /**
     * Runs the bundler without writing files.
     * @param {string[]} entries Release files that keep their address.
     * @returns {Promise<import('esbuild').BuildResult>}
     */
    #build(entries) {
        return build({
            absWorkingDir: this.#releaseRoot,
            entryPoints: entries.map((file) => ({
                in: path.join(this.#releaseRoot, file),
                out: StaticModuleBundler.#outputName(file)
            })),
            outdir: this.#releaseRoot,
            outExtension: { '.js': '.mjs' },
            chunkNames: CHUNK_DIRECTORY + '/[hash]',
            bundle: true,
            splitting: true,
            format: 'esm',
            platform: 'browser',
            target: 'esnext',
            minify: true,
            // Error classes name their errors after themselves.
            keepNames: true,
            sourcemap: 'linked',
            metafile: true,
            write: false,
            // Only the Node side of shared worker modules names these.
            external: ['node:*'],
            logLevel: 'silent',
            plugins: [
                {
                    name: 'release-files',
                    setup: (bundler) => this.#resolveInRelease(bundler)
                }
            ]
        })
    }

    /**
     * Makes the bundler load modules from the release the way a browser does.
     * @param {import('esbuild').PluginBuild} bundler
     * @returns {void}
     */
    #resolveInRelease(bundler) {
        bundler.onResolve(
            { filter: /.*/ },
            ({ path: name, importer, kind }) => {
                if (
                    kind === 'entry-point' ||
                    name.startsWith('node:') ||
                    (kind === 'url-token' && name.startsWith('data:'))
                )
                    return null
                const file = this.#resolveModule(
                    name,
                    this.#relativePath(importer)
                )
                if (!this.#files.has(file)) {
                    return {
                        errors: [
                            { text: 'The release has no file for ' + name }
                        ]
                    }
                }
                return { path: path.join(this.#releaseRoot, file) }
            }
        )
        bundler.onLoad({ filter: /\.m?js$/ }, async ({ path: filePath }) => ({
            contents: (await readFile(filePath, 'utf8')).replace(
                /\bimport\.meta\.url\b/g,
                // A module keeps its own address, whatever file holds it.
                () =>
                    `new URL(${JSON.stringify(this.#urlOfFile(this.#relativePath(filePath)))},globalThis.location.href).href`
            ),
            loader: 'js'
        }))
    }

    /**
     * Resolves one module name to a release file.
     * @param {string} name Package name, URL path, or relative path.
     * @param {string} importer Release file that names the module.
     * @returns {string} Release file, or an empty text outside of the release.
     */
    #resolveModule(name, importer) {
        const prefix = Object.keys(this.#importMap)
            .filter((key) => key.endsWith('/') && name.startsWith(key))
            .sort((left, right) => right.length - left.length)[0]
        const target =
            this.#importMap[name] ||
            (prefix && this.#importMap[prefix] + name.slice(prefix.length)) ||
            name
        if (!/^\.{0,2}\//.test(target)) return ''
        return this.#fileOfUrl(
            new URL(
                target,
                'https://release.invalid' + this.#urlOfFile(importer)
            ).pathname
        )
    }

    /**
     * Finds what one module loads by its URL while the app runs.
     * @param {string} file Release file.
     * @returns {Promise<{ modules: string[], directories: string[] }>}
     */
    async #findLoadedFiles(file) {
        if (!/\.m?js$/.test(file)) return { modules: [], directories: [] }
        // Without comments, and with one form of quotes and spaces.
        const { code } = await transform(
            await readFile(path.join(this.#releaseRoot, file), 'utf8'),
            { minifyWhitespace: true, legalComments: 'none', target: 'esnext' }
        )
        const modules = []
        const directories = []

        for (const [, name] of code.matchAll(
            /new URL\("(\.{1,2}\/[^"?]+\.m?js)[^"]*",/g
        )) {
            modules.push(this.#resolveModule(name, file))
        }
        for (const [literal, before, name] of code.matchAll(
            /(\bfrom|\bimport\(?|)"(\/[^"?]+)[^"]*"\)?/g
        )) {
            if (!name.startsWith(this.#basePath + '/')) continue
            const isBundled =
                before && (!before.endsWith('(') || literal.endsWith(')'))
            if (isBundled) continue
            const target = name.slice(this.#basePath.length + 1)
            if (target.endsWith('/')) directories.push(target)
            else if (/\.m?js$/.test(target)) modules.push(target)
        }

        const missing = modules.find((name) => !this.#files.has(name))
        if (missing !== undefined) {
            throw new Error(
                `${file} loads a module that the release does not have: ${missing}`
            )
        }
        return { modules, directories }
    }

    /**
     * Lists the exact static graph. Defer entry scripts until the guard has
     * finished the downloads, before the browser can issue all the imports
     * at once. Unmarked scripts and pages retain normal native loading.
     * @param {StaticModuleDownloads} downloads
     * @returns {Promise<void>}
     */
    async #writeStartupModules(downloads) {
        for (const [page, entries] of this.#startup) {
            const files = new Set()
            for (const entry of entries.keys()) {
                for (const file of downloads.staticModules(entry)) {
                    files.add(
                        entries.get(file) ||
                            this.#basePath +
                                '/' +
                                StaticModuleBundler.#withoutSecondExtension(
                                    file
                                )
                    )
                }
            }
            if (!files.size) continue
            const json = JSON.stringify([...files]).replaceAll('<', '\\u003c')
            let manifest =
                '<script data-startup-modules type="application/json">' +
                json +
                '</script>'
            // Keep the worker's dependencies separate. Only a 3D board
            // waiting for remote STEP files has a use for them.
            const reader = downloads
                .largeEntryModules(
                    'node_modules/trislate/src/api/step-importer.mjs'
                )
                .map((file) => this.#basePath + '/' + file)
                .filter((url) => !files.has(url))
            if (reader.length) {
                manifest +=
                    '\n        <script data-step-modules type="application/json">' +
                    JSON.stringify(reader).replaceAll('<', '\\u003c') +
                    '</script>'
            }
            const html = (await readFile(page, 'utf8')).replace(
                /<script\b[^>]*>/g,
                (tag) =>
                    tag.includes('data-startup') &&
                    tag.includes('type="module"')
                        ? tag.replace(/\ssrc="/, ' data-src="')
                        : tag
            )
            await writeFile(
                page,
                html.replace(
                    /<head>(?:\s*<meta charset=[^>]+>)?/i,
                    (head) => head + '\n        ' + manifest
                )
            )
        }
    }

    /**
     * Writes the bundled files into the release.
     * @param {StaticModuleDownloads} downloads
     * @param {import('esbuild').OutputFile[]} outputs
     * @returns {Promise<string[]>} Written release files.
     */
    async #write(downloads, outputs) {
        return Promise.all(
            outputs.map(async (output) => {
                const file = StaticModuleBundler.#withoutSecondExtension(
                    this.#relativePath(output.path)
                )
                const target = path.join(this.#releaseRoot, file)
                await mkdir(path.dirname(target), { recursive: true })
                await writeFile(
                    target,
                    StaticModuleBundler.#withoutSecondExtension(
                        downloads.orderImports(
                            this.#relativePath(output.path),
                            output.text
                        )
                    )
                )
                return file
            })
        )
    }

    /**
     * Removes the modules and styles that the bundled files replace.
     * @param {string[]} written Bundled files.
     * @param {Set<string>} kept Files and directories that are loaded as they are.
     * @returns {Promise<void>}
     */
    async #removeSingleFiles(written, kept) {
        const needed = new Set([...written, ...kept])
        const directories = [...kept].filter((name) => name.endsWith('/'))
        await Promise.all(
            [...this.#files]
                .filter(
                    (file) =>
                        BUNDLED_EXTENSIONS.has(path.posix.extname(file)) &&
                        !needed.has(file) &&
                        !directories.some((name) => file.startsWith(name))
                )
                .map((file) => rm(path.join(this.#releaseRoot, file)))
        )
        await StaticModuleBundler.#removeEmptyDirectories(this.#releaseRoot)
    }

    /**
     * Removes the directories below one directory that hold no file.
     * @param {string} directory
     * @returns {Promise<boolean>} Whether the directory is empty.
     */
    static async #removeEmptyDirectories(directory) {
        const entries = await readdir(directory, { withFileTypes: true })
        const empty = await Promise.all(
            entries.map(async (entry) => {
                if (!entry.isDirectory()) return false
                const child = path.join(directory, entry.name)
                const isEmpty =
                    await StaticModuleBundler.#removeEmptyDirectories(child)
                if (isEmpty) await rm(child, { recursive: true })
                return isEmpty
            })
        )
        return empty.every(Boolean)
    }

    /**
     * Names the output of one entry. The bundler adds `.mjs` to every module
     * and `.css` to every style, so `.js` files get a second extension.
     * @param {string} file
     * @returns {string}
     */
    static #outputName(file) {
        return file.replace(/\.(?:mjs|css)$/, '')
    }

    /**
     * Takes the second extension of `.js` files off again.
     * @param {string} text File name or source with file names.
     * @returns {string}
     */
    static #withoutSecondExtension(text) {
        return text.replaceAll('.js.mjs', '.js')
    }

    /**
     * Returns the release file of one path the bundler reports.
     * @param {string} input Path relative to the release.
     * @returns {string}
     */
    #fileOfInput(input) {
        return input.split(path.sep).join('/')
    }

    /**
     * Returns the release file of one absolute path.
     * @param {string} filePath
     * @returns {string}
     */
    #relativePath(filePath) {
        return path
            .relative(this.#releaseRoot, filePath)
            .split(path.sep)
            .join('/')
    }

    /**
     * Returns the release file of one URL path.
     * @param {string} url
     * @returns {string} Release file, or an empty text outside of the release.
     */
    #fileOfUrl(url) {
        return url.startsWith(this.#basePath + '/')
            ? url.slice(this.#basePath.length + 1).split(/[?#]/)[0]
            : ''
    }

    /**
     * Returns the versioned URL path of one release file.
     * @param {string} file
     * @returns {string}
     */
    #urlOfFile(file) {
        return `${this.#basePath}/${file}?v=${encodeURIComponent(this.#version)}`
    }
}
