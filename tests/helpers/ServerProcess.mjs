import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'

const appServerPath = fileURLToPath(
    new URL('../../src/server.mjs', import.meta.url)
)
// Only ends the wait for a server that hangs. The time of a start depends on the
// load of the computer: beside other test runs, a server of three lines took 12 s.
const startLimit = 60_000

/**
 * Web server in a process of its own, for the time of one test.
 *
 * It listens on 127.0.0.1 only, takes the port the system picks in that moment,
 * and states it. A test must not look up a free port for it beforehand: the port
 * can be free on 127.0.0.1 while a connection of another program uses it on a
 * second address of the computer, and some systems then refuse a server that
 * listens on all addresses.
 */
export class ServerProcess {
    /** @type {import('node:child_process').ChildProcess} */
    #child
    #output = ''
    #address = ''

    /**
     * @param {import('node:child_process').ChildProcess} child
     */
    constructor(child) {
        this.#child = child
        for (const stream of [child.stdout, child.stderr]) {
            stream.on('data', (chunk) => {
                this.#output += String(chunk)
            })
        }
    }

    /**
     * Starts the local server of the app.
     * @param {import('node:test').TestContext} t Test that stops the server at its end.
     * @param {Record<string, string>} [env] Further environment variables.
     * @returns {Promise<ServerProcess>}
     */
    static async startApp(t, env = {}) {
        return await ServerProcess.#start(
            t,
            spawn(process.execPath, [appServerPath], {
                env: {
                    ...process.env,
                    ECAD_FORGE_HOST: '127.0.0.1',
                    PORT: '0',
                    ...env
                },
                stdio: ['ignore', 'pipe', 'pipe']
            }),
            /Server listening on (http:\/\/\S+)\s/
        )
    }

    /**
     * Starts the web server that is part of PHP.
     * @param {import('node:test').TestContext} t Test that stops the server at its end.
     * @param {{ cwd: string | URL, router?: string, env?: Record<string, string> }} options
     * Served directory, script that answers every request, and further environment variables.
     * @returns {Promise<ServerProcess>}
     */
    static async startPhp(t, { cwd, router, env = {} }) {
        return await ServerProcess.#start(
            t,
            spawn('php', ['-S', '127.0.0.1:0', ...(router ? [router] : [])], {
                cwd,
                env: { ...process.env, ...env },
                stdio: ['ignore', 'pipe', 'pipe']
            }),
            /Development Server \((http:\/\/\S+)\) started/
        )
    }

    /**
     * Waits for a started server and stops it after the test.
     * @param {import('node:test').TestContext} t
     * @param {import('node:child_process').ChildProcess} child
     * @param {RegExp} announcement Message with the address of the server.
     * @returns {Promise<ServerProcess>}
     */
    static async #start(t, child, announcement) {
        const server = new ServerProcess(child)
        t.after(() => server.#stop())
        await server.#waitForAddress(announcement)
        return server
    }

    /**
     * Address of the server without a slash at its end.
     * @returns {string}
     */
    get address() {
        return this.#address
    }

    /**
     * Sends one request. Test reports leave out the cause of a failed request,
     * so the message states it together with the output of the server.
     * @param {string} path Path and query.
     * @param {RequestInit} [init]
     * @returns {Promise<Response>}
     */
    async fetch(path, init) {
        try {
            return await fetch(this.#address + path, init)
        } catch (error) {
            throw new Error(
                this.#describe(
                    error.message + ': ' + (error.cause?.message ?? 'no cause')
                ),
                { cause: error }
            )
        }
    }

    /**
     * Waits until the server states its address, or fails when it ends before.
     * @param {RegExp} announcement
     * @returns {Promise<void>}
     */
    async #waitForAddress(announcement) {
        const child = this.#child
        await new Promise((resolve, reject) => {
            const settle = (error) => {
                clearTimeout(timer)
                child.stdout.off('data', look)
                child.stderr.off('data', look)
                child.off('error', settle)
                child.off('close', end)
                if (error) reject(error)
                else resolve()
            }
            const fail = (reason) =>
                settle(new Error(this.#describe('Server ' + reason)))
            const look = () => {
                const address = this.#output.match(announcement)?.[1]
                if (!address) return
                this.#address = address
                settle()
            }
            const end = (code, signal) =>
                fail(`ended before listening (code=${code}, signal=${signal})`)
            const timer = setTimeout(
                () => fail(`did not listen within ${startLimit} ms`),
                startLimit
            )

            child.stdout.on('data', look)
            child.stderr.on('data', look)
            child.once('error', settle)
            // Unlike `exit`, `close` comes after the last output.
            child.once('close', end)
        })
    }

    /**
     * Adds the output of the server to a message.
     * @param {string} message
     * @returns {string}
     */
    #describe(message) {
        return [message, this.#output.trim()].filter(Boolean).join('\n')
    }

    /**
     * Stops the server if it is still running.
     * @returns {Promise<void>}
     */
    async #stop() {
        if (this.#child.exitCode !== null || this.#child.signalCode !== null) {
            return
        }
        this.#child.kill('SIGTERM')
        await once(this.#child, 'exit')
    }
}
