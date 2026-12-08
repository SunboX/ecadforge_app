/** Maintains one import estimate from the initial file reads through normalization. */
export class ImportActivityProgress {
    #job
    #readShare

    /** @param {object} activity Indicator. @param {boolean} reading Whether this import also reads local files. */
    constructor(activity, reading = false) {
        this.#job = activity.start(
            reading ? 'progress.reading' : 'progress.parsing'
        )
        this.#readShare = reading ? 0.08 : 0
    }

    /** @param {string} key Phase. @param {number} [completed] Items done. @param {number} [total] Item count. @param {string} [detail] File or asset. @param {number} [portion] Fraction of the entire read or parse. */
    update(key, completed, total, detail, portion) {
        let fraction
        if (key === 'progress.reading')
            fraction = this.#readShare * (portion ?? 0)
        else if (key === 'progress.preparingView') fraction = 0.96
        else
            fraction =
                this.#readShare + (0.96 - this.#readShare) * (portion ?? 0)
        this.#job.update(key, completed, total, detail, fraction)
    }

    /** @param {object} row File or format batch event from the parser. */
    report(row) {
        this.update(row.key, row.completed, row.total, row.detail, row.fraction)
    }

    /** Marks successful delivery of the document collection. */
    complete() {
        this.#job.update('progress.importDone', undefined, undefined, '', 1)
    }

    /** Closes the import after delivery or cancellation. */
    finish() {
        this.#job.finish()
    }
}
