import { createServer } from 'node:net'
import {
    mkdir,
    readFile,
    readdir,
    rename,
    rmdir,
    stat,
    unlink,
    writeFile
} from 'node:fs/promises'
import path from 'node:path'

/**
 * Small FTP server over a scratch directory with the commands a release upload
 * needs. Options reproduce limits of shared hosts.
 */
export class FakeFtpServer {
    #root
    #options
    #server
    #sockets = new Set()
    #logins = 0

    /** Commands with their path in the order they were finished. */
    log = []

    /**
     * @param {string} root
     * @param {{ maxLogins?: number, renameOverwrites?: boolean, onStore?: (path: string, content: Buffer) => Promise<Buffer | null | void> | Buffer | null | void }} [options] `onStore` may return a shorter content or null to drop the connection.
     */
    constructor(root, options = {}) {
        this.#root = root
        this.#options = options
        this.#server = createServer((socket) => this.#serve(socket))
    }

    /**
     * Starts listening on a free port.
     * @returns {Promise<number>}
     */
    async start() {
        await new Promise((resolve) =>
            this.#server.listen(0, '127.0.0.1', resolve)
        )
        return this.#server.address().port
    }

    /**
     * Stops the server and drops its connections.
     * @returns {Promise<void>}
     */
    async stop() {
        for (const socket of this.#sockets) socket.destroy()
        await new Promise((resolve) => this.#server.close(resolve))
    }

    /**
     * Serves one control connection, one command after the other.
     * @param {import('node:net').Socket} socket
     * @returns {void}
     */
    #serve(socket) {
        const session = { socket, data: null, renameFrom: '', loggedIn: false }
        let pending = ''
        let queue = Promise.resolve()
        this.#sockets.add(socket)
        socket.on('error', () => {})
        socket.on('close', () => {
            this.#sockets.delete(socket)
            if (session.loggedIn) this.#logins -= 1
        })
        socket.on('data', (chunk) => {
            pending += chunk
            const lines = pending.split('\r\n')
            pending = lines.pop()
            for (const line of lines) {
                queue = queue.then(() => this.#answer(session, line))
            }
        })
        socket.write('220 ready\r\n')
    }

    /**
     * Runs one command and writes its reply.
     * @param {object} session
     * @param {string} line
     * @returns {Promise<void>}
     */
    async #answer(session, line) {
        const [command, ...rest] = line.split(' ')
        const argument = rest.join(' ')
        let reply
        try {
            reply = await this.#run(session, command.toUpperCase(), argument)
        } catch (error) {
            reply = '550 ' + error.code
        }
        if (reply === null) {
            session.socket.destroy()
            return
        }
        this.log.push(command.toUpperCase() + ' ' + argument)
        if (!session.socket.destroyed) session.socket.write(reply + '\r\n')
    }

    /**
     * Executes one command.
     * @param {object} session
     * @param {string} command
     * @param {string} argument
     * @returns {Promise<string | null>} Reply, or null to drop the connection.
     */
    async #run(session, command, argument) {
        const target = this.#resolve(argument)
        switch (command) {
            case 'USER':
                return '331 password'
            case 'PASS':
                if (this.#logins >= (this.#options.maxLogins ?? Infinity)) {
                    return '421 too many connections'
                }
                this.#logins += 1
                session.loggedIn = true
                return '230 welcome'
            case 'FEAT':
                return '211-Features\r\n MLST size*;type*;\r\n211 End'
            case 'EPSV':
                return this.#openData(session)
            case 'MLSD':
                return this.#send(session, await this.#listing(target))
            case 'RETR':
                return this.#send(session, await readFile(target))
            case 'STOR':
                return this.#store(session, argument, target)
            case 'MKD':
                await mkdir(target)
                return '257 created'
            case 'RMD':
                await rmdir(target)
                return '250 removed'
            case 'DELE':
                await unlink(target)
                return '250 removed'
            case 'RNFR':
                await stat(target)
                session.renameFrom = target
                return '350 go on'
            case 'RNTO':
                return this.#rename(session, target)
            case 'TYPE':
            case 'STRU':
            case 'OPTS':
                return '200 ok'
            default:
                return '502 unknown'
        }
    }

    /**
     * Maps a remote path into the scratch directory.
     * @param {string} remotePath
     * @returns {string}
     */
    #resolve(remotePath) {
        const target = path.join(this.#root, path.posix.join('/', remotePath))
        return target
    }

    /**
     * Opens one passive data port.
     * @param {object} session
     * @returns {Promise<string>}
     */
    async #openData(session) {
        const server = createServer()
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
        session.data = new Promise((resolve) =>
            server.once('connection', (socket) => {
                socket.on('error', () => {})
                server.close()
                resolve(socket)
            })
        )
        return `229 passive (|||${server.address().port}|)`
    }

    /**
     * Sends content over the data port.
     * @param {object} session
     * @param {string | Buffer} content
     * @returns {Promise<string>}
     */
    async #send(session, content) {
        const socket = await session.data
        session.socket.write('150 sending\r\n')
        await new Promise((resolve) => socket.end(content, resolve))
        return '226 done'
    }

    /**
     * Receives one file.
     * @param {object} session
     * @param {string} remotePath
     * @param {string} target
     * @returns {Promise<string | null>}
     */
    async #store(session, remotePath, target) {
        const socket = await session.data
        session.socket.write('150 receiving\r\n')
        const chunks = []
        for await (const chunk of socket) chunks.push(chunk)
        const content = Buffer.concat(chunks)
        const replaced = await this.#options.onStore?.(remotePath, content)
        if (replaced === null) return null
        await writeFile(target, replaced ?? content)
        return '226 done'
    }

    /**
     * Finishes one rename.
     * @param {object} session
     * @param {string} target
     * @returns {Promise<string>}
     */
    async #rename(session, target) {
        const exists = await stat(target).then(
            () => true,
            () => false
        )
        if (exists && this.#options.renameOverwrites === false) {
            return '550 file exists'
        }
        await rename(session.renameFrom, target)
        return '250 renamed'
    }

    /**
     * Builds one machine-readable directory listing.
     * @param {string} directory
     * @returns {Promise<string>}
     */
    async #listing(directory) {
        const entries = await readdir(directory, { withFileTypes: true })
        const lines = await Promise.all(
            entries.map(async (entry) => {
                const { size } = await stat(path.join(directory, entry.name))
                const type = entry.isDirectory() ? 'dir' : 'file'
                return `type=${type};size=${size}; ${entry.name}\r\n`
            })
        )
        return lines.join('')
    }
}
