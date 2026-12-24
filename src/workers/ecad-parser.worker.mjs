import { EcadParserService } from '../core/ecad/EcadParserService.mjs'
import { EarlyDrawingBuilder } from './EarlyDrawingBuilder.mjs'

globalThis.addEventListener('message', async (event) => {
    const payload = event?.data || {}
    if (payload.type !== 'parse:file' && payload.type !== 'parse:entries') {
        return
    }

    try {
        const options = { worker: false, transferResult: true }
        if (payload.reportProgress) {
            options.onProgress = (progress) =>
                globalThis.postMessage({
                    type: 'parser:progress',
                    requestId: payload.requestId,
                    progress
                })
        }
        if (payload.firstDrawing) {
            options.firstDocument = new EarlyDrawingBuilder(
                payload.firstDrawing,
                (drawing) =>
                    globalThis.postMessage({
                        type: 'parser:drawing',
                        requestId: String(payload.requestId || ''),
                        drawing
                    })
            ).firstDocument
        }
        const result =
            payload.type === 'parse:entries'
                ? await EcadParserService.parseEntries(
                      payload.entries || [],
                      options
                  )
                : await EcadParserService.parseEntries(
                      [
                          {
                              name: String(payload.fileName || 'document'),
                              buffer: payload.buffer
                          }
                      ],
                      options
                  )

        globalThis.postMessage({
            type: 'parser:success',
            requestId: String(payload.requestId || ''),
            ...result
        })
    } catch (error) {
        globalThis.postMessage({
            type: 'parser:error',
            requestId: String(payload.requestId || ''),
            message:
                error instanceof Error ? error.message : 'Parser worker failed.'
        })
    }
})
