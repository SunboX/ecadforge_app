import { Readable, Writable } from 'node:stream'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, FTPError } from 'basic-ftp'

const MAX_ATTEMPTS = 4

/**
 * File operations on the document root over a small pool of FTP connections.
 * Shared hosts answer each command slowly, several connections make the upload
 * of many small modules bearable.
 */
export class FtpReleaseTransport {
    #access
    #timeout
    #connections
    #retryDelay
    #idle = []
    #opened = 0

    /**
     * @param {{ host: string, port?: number, user: string, password: string, secure?: boolean, connections?: number, timeout?: number, retryDelay?: number }} options
     */
    constructor(options) {
        this.#access = {
            host: options.host,
            port: options.port || 21,
            user: options.user,
            password: options.password,
            secure: options.secure === true
        }
        this.#connections = Math.max(1, options.connections || 1)
        this.#timeout = options.timeout ?? 60000
        this.#retryDelay = options.retryDelay ?? 1000
    }

    /**
     * Lists one directory, or returns null when it does not exist.
     * @param {string} directory
     * @returns {Promise<{ name: string, size: number, isDirectory: boolean }[] | null>}
     */
    async list(directory) {
        try {
            const entries = await this.#run((client) => client.list(directory))
            return entries
                .filter((entry) => entry.name !== '.' && entry.name !== '..')
                .map((entry) => ({
                    name: entry.name,
                    size: entry.size,
                    isDirectory: entry.isDirectory
                }))
        } catch (error) {
            if (FtpReleaseTransport.#isRefusal(error)) return null
            throw error
        }
    }

    /**
     * Creates one directory below an existing parent.
     * @param {string} directory
     * @returns {Promise<void>}
     */
    async createDirectory(directory) {
        try {
            await this.#run((client) => client.send('MKD ' + directory))
        } catch (error) {
            if (
                !FtpReleaseTransport.#isRefusal(error) ||
                (await this.list(directory)) === null
            ) {
                throw error
            }
        }
    }

    /**
     * Stores one local file or text under a remote path.
     * @param {string | { text: string }} source Local path or text.
     * @param {string} remotePath
     * @returns {Promise<void>}
     */
    async store(source, remotePath) {
        await this.#run((client) =>
            client.uploadFrom(
                typeof source === 'string'
                    ? source
                    : Readable.from([Buffer.from(source.text)]),
                remotePath
            )
        )
    }

    /**
     * Replaces one remote file in a single step, so readers see the old or the
     * new content but never a part of it.
     * @param {string | { text: string }} source Local path or text.
     * @param {string} remotePath
     * @returns {Promise<void>}
     */
    async replace(source, remotePath) {
        const nextPath = remotePath + '.next'
        await this.store(source, nextPath)
        try {
            await this.#run((client) => client.rename(nextPath, remotePath))
        } catch (error) {
            if (!FtpReleaseTransport.#isRefusal(error)) throw error
            // The host does not rename over existing files. Writing one small
            // file directly is the shortest gap left.
            await this.store(source, remotePath)
            await this.remove(nextPath)
        }
    }

    /**
     * Reads one remote text file, or returns null when it does not exist.
     * @param {string} remotePath
     * @returns {Promise<string | null>}
     */
    async read(remotePath) {
        try {
            return await this.#run(async (client) => {
                const chunks = []
                await client.downloadTo(
                    new Writable({
                        write(chunk, _encoding, done) {
                            chunks.push(chunk)
                            done()
                        }
                    }),
                    remotePath
                )
                return Buffer.concat(chunks).toString('utf8')
            })
        } catch (error) {
            if (FtpReleaseTransport.#isRefusal(error)) return null
            throw error
        }
    }

    /**
     * Removes one file. A file that is already gone is no error.
     * @param {string} remotePath
     * @returns {Promise<void>}
     */
    async remove(remotePath) {
        await this.#ignoreRefusal((client) => client.remove(remotePath))
    }

    /**
     * Removes one directory if it is empty.
     * @param {string} directory
     * @returns {Promise<void>}
     */
    async removeDirectory(directory) {
        await this.#ignoreRefusal((client) => client.send('RMD ' + directory))
    }

    /**
     * Runs one task per item, as many at once as there are connections.
     * @template T
     * @param {T[]} items
     * @param {(item: T) => Promise<void>} task
     * @returns {Promise<void>}
     */
    async forEach(items, task) {
        const queue = items.values()
        await Promise.all(
            Array.from({ length: this.#connections }, async () => {
                for (const item of queue) await task(item)
            })
        )
    }

    /**
     * Closes all connections.
     * @returns {void}
     */
    close() {
        for (const client of this.#idle) client.close()
        this.#idle = []
        this.#opened = 0
    }

    /**
     * Runs one command and ignores the refusal of the server.
     * @param {(client: Client) => Promise<unknown>} command
     * @returns {Promise<void>}
     */
    async #ignoreRefusal(command) {
        try {
            await this.#run(command)
        } catch (error) {
            if (!FtpReleaseTransport.#isRefusal(error)) throw error
        }
    }

    /**
     * Runs one command on a free connection and repeats it on a new connection
     * after a network failure or a temporary error of the server.
     * @template T
     * @param {(client: Client) => Promise<T>} command
     * @returns {Promise<T>}
     */
    async #run(command) {
        for (let attempt = 1; ; attempt += 1) {
            let client = null
            try {
                client = await this.#acquire()
                const result = await command(client)
                this.#idle.push(client)
                return result
            } catch (error) {
                if (client && FtpReleaseTransport.#isRefusal(error)) {
                    this.#idle.push(client)
                    throw error
                }
                if (client) {
                    client.close()
                    this.#opened -= 1
                }
                if (attempt >= MAX_ATTEMPTS || (!client && error.fatal)) {
                    throw error
                }
                await sleep(this.#retryDelay * attempt)
            }
        }
    }

    /**
     * Returns an idle connection or opens one. When the host allows fewer
     * connections than configured, the open ones carry on alone.
     * @returns {Promise<Client>}
     */
    async #acquire() {
        for (;;) {
            const idle = this.#idle.pop()
            if (idle && !idle.closed) return idle
            if (idle) {
                this.#opened -= 1
                continue
            }
            if (this.#opened >= this.#connections) {
                await sleep(20)
                continue
            }
            const client = new Client(this.#timeout)
            this.#opened += 1
            try {
                await client.access(this.#access)
                return client
            } catch (error) {
                client.close()
                this.#opened -= 1
                if (this.#opened > 0) {
                    this.#connections = this.#opened
                    continue
                }
                // Wrong credentials do not get better by trying again.
                error.fatal = error instanceof FTPError && error.code === 530
                throw error
            }
        }
    }

    /**
     * Returns true when the server answered and refused the command for good.
     * @param {unknown} error
     * @returns {boolean}
     */
    static #isRefusal(error) {
        return error instanceof FTPError && error.code >= 500
    }
}
