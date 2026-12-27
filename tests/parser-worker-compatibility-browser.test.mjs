import assert from 'node:assert/strict'
import test from 'node:test'
import { ServerProcess } from './helpers/ServerProcess.mjs'

test(
    'installed KiCad parser falls back when module worker options are unavailable',
    { skip: !process.env.WORKER_BROWSER_MODULE, timeout: 30_000 },
    async (t) => {
        const { chromium } = await import(process.env.WORKER_BROWSER_MODULE)
        const server = await ServerProcess.startApp(t)
        let browser
        try {
            browser = await chromium.launch({
                headless: true,
                executablePath: process.env.WORKER_BROWSER_EXECUTABLE
            })
            const page = await browser.newPage()
            const errors = []
            page.on('pageerror', (error) => errors.push(error.message))
            await page.addInitScript(() => {
                const NativeWorker = globalThis.Worker
                globalThis.Worker = class extends NativeWorker {
                    /** Models a host that ignores WorkerOptions.type. */
                    constructor(url) {
                        super(url)
                    }
                }
            })
            await page.goto(server.address + '/')
            const result = await page.evaluate(async () => {
                const { Parser } =
                    await import('/node_modules/kicad-toolkit/src/parser.mjs')
                const input = {
                    fileName: 'fake.kicad_sch',
                    data: '(kicad_sch (version 20230121) (generator "fake") (uuid "00000000-0000-0000-0000-000000000001") (paper "A4") (lib_symbols))'
                }
                const document = await Parser.parseAsync(input, {
                    worker: 'auto'
                })
                let explicitFailure = null
                try {
                    await Parser.parseAsync(input, { worker: true })
                } catch (error) {
                    explicitFailure = error.code
                }
                return {
                    schema: document.schema,
                    format: document.source.format,
                    fileName: document.source.fileName,
                    explicitFailure
                }
            })
            assert.deepEqual(result, {
                schema: 'ecad-toolkit.document.v1',
                format: 'kicad',
                fileName: 'fake.kicad_sch',
                explicitFailure: 'ERR_WORKER_REQUEST'
            })
            assert.deepEqual(errors, [])
        } finally {
            await browser?.close()
        }
    }
)
