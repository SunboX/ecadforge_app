import { EcadLoadEstimate } from '../core/ecad/EcadLoadEstimate.mjs'

/** Share of the loading time that reading the files takes. */
const READ_SHARE = 0.02

/**
 * Joins all steps of a load into one progress bar: reading the files, parsing
 * them, and showing what they hold.
 */
export class ImportActivityProgress {
    #job
    #readShare

    /** @param {import('./LoadActivityIndicator.mjs').LoadActivityIndicator} activity Indicator. @param {boolean} [reading] Whether this load also reads local files. */
    constructor(activity, reading = false) {
        this.#job = activity.start(
            reading ? 'progress.reading' : 'progress.parsing'
        )
        this.#readShare = reading ? READ_SHARE : 0
    }

    /**
     * Takes over how many files are read.
     * @param {{ completed: number, total: number, detail?: string, bytesRead: number, bytes: number }} row Files and their size.
     * @returns {void}
     */
    read({ completed, total, detail, bytesRead, bytes }) {
        const share = bytes ? bytesRead / bytes : completed / total
        this.#job.update(
            'progress.reading',
            completed,
            total,
            detail,
            this.#readShare * share,
            {
                stepEnd: this.#readShare,
                rest: EcadLoadEstimate.duration(bytes)
            }
        )
    }

    /**
     * Takes over a row of the parser. A row without a fraction only names the
     * step.
     * @param {{ key: string, fraction?: number, stepEnd?: number, rest?: number, completed?: number, total?: number, detail?: string }} row Progress of the parser.
     * @returns {void}
     */
    report({ key, fraction, stepEnd, rest, completed, total, detail }) {
        if (fraction === undefined) {
            this.#job.update(key, completed, total, detail)
            return
        }
        this.#job.update(
            key,
            completed,
            total,
            detail,
            this.#afterReading(fraction),
            { stepEnd: this.#afterReading(stepEnd), rest }
        )
    }

    /**
     * Returns the place in the whole load for a place in its part after reading.
     * @param {number} share Share of that part, from 0 to 1.
     * @returns {number}
     */
    #afterReading(share) {
        return this.#readShare + (1 - this.#readShare) * share
    }

    /** Fills the bar with the next picture, which has to show the documents. */
    complete() {
        this.#job.update('progress.importDone', undefined, undefined, '', 1)
    }

    /** Closes the load after its end or its failure. */
    finish() {
        this.#job.finish()
    }
}
