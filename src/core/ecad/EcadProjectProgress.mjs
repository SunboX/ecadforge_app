import { EcadLoadEstimate } from './EcadLoadEstimate.mjs'

/** Milliseconds between two rows that only count documents. */
const PAUSE = 50

/** Share of a load that counts as done in the usual time, until enough is done to tell how fast the computer is. */
const CAUTION = 0.1

/**
 * Joins what the toolkits of a load tell and the steps of the app into one
 * progress, until the view is finished. Every step counts with the time that it
 * usually takes.
 *
 * @typedef {{ key: string, fraction: number, stepEnd: number, rest: number, completed?: number, total?: number, detail?: string }} LoadRow
 * Step of a load. `fraction` is the share of the loading time that is over,
 * `stepEnd` the share when the running step ends, and `rest` the milliseconds
 * until the view is finished. A load that turns out to take longer can state a
 * smaller share than before.
 */
export class EcadProjectProgress {
    /** @type {(row: LoadRow) => void} */
    #onProgress

    /** @type {() => number} */
    #now

    #start = 0

    /** @type {Map<string, { name: string, buffer: ArrayBuffer }[]>} Source files by format. */
    #projects

    /** @type {Map<string, { completed: number, stepEnd: number, total: number }>} Work of the toolkits in usual milliseconds, by format. */
    #works = new Map()

    /** @type {Map<string, number>} Elements of the finished documents, by format. */
    #elements = new Map()

    #finishedFormats = 0

    /** @type {{ outline: { sourceFormat: string, kind: string }, share: number, isDone: boolean, duration?: number } | null} Drawing of the document that comes first, with the share of its project that it is, and its usual milliseconds once it is measured. */
    #drawing = null

    #lastCount = -PAUSE

    /** Whether a toolkit has named the step that a document is in. */
    #knowsSteps = false

    /**
     * Announces a load.
     * @param {Record<string, { name: string, buffer: ArrayBuffer }[]>} projects Source files by format.
     * @param {(row: LoadRow) => void} onProgress Gets the rows.
     * @param {() => number} [now] Clock in milliseconds.
     */
    constructor(projects, onProgress, now = () => performance.now()) {
        this.#onProgress = onProgress
        this.#now = now
        this.#start = now()
        this.#projects = new Map(
            Object.entries(projects).filter(([, entries]) => entries.length)
        )
        for (const [format, entries] of this.#projects) {
            const total = EcadLoadEstimate.duration(
                EcadProjectProgress.#size(entries)
            )
            this.#works.set(format, { completed: 0, stepEnd: 0, total })
        }
        this.#reportFormats()
    }

    /**
     * Counts the first drawing of the viewer as a step of the load.
     * @param {{ select: (outlines: object[]) => string, onNativeModel: (native: object, fileName: string, sourceNets?: object[]) => void } | undefined} viewer Viewer that may get a model early.
     * @returns {{ select: (outlines: object[]) => string, onNativeModel: (native: object, fileName: string, sourceNets?: object[]) => void } | undefined}
     */
    follow(viewer) {
        if (!viewer) return undefined

        return {
            select: (outlines) => {
                const fileName = viewer.select(outlines)
                this.#expectDrawing(fileName, outlines)

                return fileName
            },
            onNativeModel: (native, fileName, sourceNets) =>
                this.#draw(fileName, () =>
                    viewer.onNativeModel(native, fileName, sourceNets)
                )
        }
    }

    /**
     * Takes over a row of a toolkit.
     * @param {string} format Source format of the toolkit.
     * @param {{ stage: string, completed?: number, total?: number, detail?: string, document?: { phase: string, completed?: number, total?: number }, work?: { completed: number, stepEnd: number, total: number } }} row Progress of the toolkit.
     * @returns {void}
     */
    update(format, row) {
        if (row.stage !== 'project') return
        if (row.work) this.#works.set(format, row.work)

        const { completed, stepEnd } = this.#works.get(format)
        const name = EcadProjectProgress.#fileName(row.detail)
        if (row.document) {
            this.#knowsSteps = true
            // The number of the document, unless it is the only one or the
            // toolkit is through with all of them.
            const place =
                row.total > 1 && row.completed < row.total
                    ? row.completed + 1 + ' / ' + row.total
                    : ''
            this.#report(
                {
                    key: 'progress.' + row.document.phase,
                    completed: row.document.completed,
                    total: row.document.total,
                    detail: [name, place].filter(Boolean).join(' · ')
                },
                stepEnd - completed
            )
            return
        }

        // How many documents are read says nothing new beside their steps.
        if (this.#works.size > 1 || this.#knowsSteps) return
        const now = this.#now()
        if (now - this.#lastCount < PAUSE) return
        this.#lastCount = now
        this.#report(
            {
                key: 'progress.parsing',
                completed: row.completed,
                total: row.total,
                detail: name
            },
            stepEnd - completed
        )
    }

    /**
     * Notes that a toolkit is done.
     * @param {string} format Source format of the toolkit.
     * @returns {void}
     */
    finish(format) {
        const { total } = this.#works.get(format)
        this.#works.set(format, { completed: total, stepEnd: total, total })
        this.#finishedFormats++
        this.#reportFormats()
    }

    /**
     * Notes that all documents are read. What is left is to show them, and
     * their size tells how long that takes.
     * @param {{ source: { format: string }, model: object[] }[]} documents Finished documents.
     * @returns {void}
     */
    complete(documents) {
        for (const { source, model } of documents) {
            const elements = this.#elements.get(source.format) || 0
            this.#elements.set(source.format, elements + model.length)
        }
        if (this.#drawing) this.#drawing.isDone = true
        this.#report({ key: 'progress.preparingView' }, Infinity)
    }

    /**
     * Counts the formats of a load with files of several ones.
     * @returns {void}
     */
    #reportFormats() {
        if (this.#works.size < 2) return

        this.#report(
            {
                key: 'progress.formats',
                completed: this.#finishedFormats,
                total: this.#works.size
            },
            0
        )
    }

    /**
     * Notes which document gets a drawing first, and which part of its project
     * it is. A document out of an archive counts like all others in there.
     * @param {string} fileName Name of the document, or an empty text for none.
     * @param {object[]} outlines Outlines of all documents.
     * @returns {void}
     */
    #expectDrawing(fileName, outlines) {
        const outline =
            fileName && outlines.find((row) => row.fileName === fileName)
        if (!outline) return

        const entries = this.#projects.get(outline.sourceFormat) || []
        const entry = entries.find(({ name }) => name === fileName)
        const share = entry
            ? EcadProjectProgress.#size([entry]) /
              EcadProjectProgress.#size(entries)
            : 1 / outlines.length
        this.#drawing = { outline, share, isDone: false }
    }

    /**
     * Lets the viewer draw the first document. The time that it takes tells how
     * much there is to see, and so how long the page will take to show it.
     * @param {string} fileName Name of the document.
     * @param {() => void} draw Function of the viewer.
     * @returns {void}
     */
    #draw(fileName, draw) {
        this.#report(
            {
                key: 'progress.drawing',
                detail: EcadProjectProgress.#fileName(fileName)
            },
            this.#drawingDuration()
        )
        const slowness = this.#slowness()
        const start = this.#now()
        draw()
        if (!this.#drawing) return
        this.#drawing.duration = (this.#now() - start) / slowness
        this.#drawing.isDone = true
    }

    /**
     * Returns how long the first drawing usually takes.
     * @returns {number} Milliseconds, or 0 without a drawing.
     */
    #drawingDuration() {
        if (!this.#drawing) return 0

        const { outline, share, duration } = this.#drawing
        const total = this.#works.get(outline.sourceFormat)?.total || 0

        return duration ?? EcadLoadEstimate.drawing(outline, total * share)
    }

    /**
     * Adds up the work that is done, and all work until the view is finished.
     * @returns {{ completed: number, duration: number }} Usual milliseconds.
     */
    #work() {
        const { outline, isDone } = this.#drawing || {}
        const drawing = this.#drawingDuration()
        let completed = isDone ? drawing : 0
        let duration = drawing
        for (const [format, work] of this.#works) {
            completed += work.completed
            duration +=
                work.total +
                EcadLoadEstimate.view(format, {
                    duration: work.total,
                    drawing: format === outline?.sourceFormat ? drawing : 0,
                    elements: this.#elements.get(format) || 0
                })
        }

        return { completed, duration }
    }

    /**
     * Compares the time so far with the time that the work usually takes.
     * @returns {number} 2 for a load that takes twice as long.
     */
    #slowness() {
        const { completed, duration } = this.#work()
        const caution = CAUTION * duration

        return (this.#now() - this.#start + caution) / (completed + caution)
    }

    /**
     * Passes a row on with its place in the load.
     * @param {{ key: string, completed?: number, total?: number, detail?: string }} row Running step.
     * @param {number} step Usual milliseconds that the running step still takes.
     * @returns {void}
     */
    #report(row, step) {
        const { completed, duration } = this.#work()
        // No toolkit reads any of the files.
        if (!duration) return

        this.#onProgress({
            ...row,
            fraction: completed / duration,
            stepEnd: Math.min(1, (completed + step) / duration),
            rest: (duration - completed) * this.#slowness()
        })
    }

    /**
     * Adds up the size of files.
     * @param {{ buffer?: ArrayBuffer }[]} entries Files.
     * @returns {number} Bytes, at least one for each file.
     */
    static #size(entries) {
        return entries.reduce(
            (sum, { buffer }) => sum + Math.max(1, buffer?.byteLength || 0),
            0
        )
    }

    /**
     * Returns the name of a file without its folders.
     * @param {string} [path] Name with folders.
     * @returns {string}
     */
    static #fileName(path = '') {
        return path.split(/[\\/]/).at(-1)
    }
}
