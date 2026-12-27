import assert from 'node:assert/strict'
import test from 'node:test'
import { DemoFileDownload } from '../src/DemoFileDownload.mjs'

const url = '/demo/generated/part.bin'
const etag = '"first"'

/** Deliver three bytes of a six-byte file, then break the connection. */
function interruptedResponse() {
    let sent = false
    const body = new ReadableStream(
        {
            pull(controller) {
                if (sent) throw new TypeError('Connection reset')
                sent = true
                controller.enqueue(Uint8Array.of(0, 255, 2))
            }
        },
        { highWaterMark: 0 }
    )
    return new Response(body, {
        headers: {
            'Accept-Ranges': 'bytes',
            'Content-Length': '6',
            ETag: etag
        }
    })
}

/** Make a partial reply with a selectable range and file revision. */
function suffix(range = 'bytes 3-5/6', revision = etag) {
    return new Response(Uint8Array.of(3, 4, 5), {
        status: 206,
        headers: {
            'Content-Range': range,
            'Content-Length': '3',
            ETag: revision
        }
    })
}

test('an interrupted demo resumes at the first unread byte of the same file', async () => {
    const requests = []
    const result = await DemoFileDownload.read(async (path, options) => {
        const headers = new Headers(options?.headers)
        requests.push([
            path,
            options?.method ?? 'GET',
            headers.get('Range'),
            headers.get('If-Range')
        ])
        return requests.length === 1 ? interruptedResponse() : suffix()
    }, url)

    assert.deepEqual(requests, [
        [url, 'GET', null, null],
        [url, 'GET', 'bytes=3-', etag]
    ])
    assert.deepEqual(result, Uint8Array.of(0, 255, 2, 3, 4, 5).buffer)
})

test('a full response replaces all bytes collected before the interruption', async () => {
    let calls = 0
    const replacement = Uint8Array.of(8, 7, 6, 5)
    const result = await DemoFileDownload.read(async () => {
        if (++calls === 1) return interruptedResponse()
        return new Response(replacement, {
            headers: { 'Content-Length': '4', ETag: '"second"' }
        })
    }, url)

    assert.equal(calls, 2)
    assert.deepEqual(result, replacement.buffer)
})

for (const [reason, range, revision] of [
    ['overlapping bytes', 'bytes 2-4/6', etag],
    ['a different total length', 'bytes 3-5/7', etag],
    ['a different revision', 'bytes 3-5/6', '"second"']
]) {
    test('a resumed demo rejects ' + reason, async () => {
        let calls = 0
        await assert.rejects(
            DemoFileDownload.read(async () => {
                if (++calls === 1) return interruptedResponse()
                return suffix(range, revision)
            }, url)
        )
        assert.ok(calls >= 2)
    })
}

test('a failed initial request can recover without range support', async () => {
    let calls = 0
    const result = await DemoFileDownload.read(async () => {
        if (++calls === 1) throw new TypeError('Connection reset')
        return new Response(Uint8Array.of(5, 6))
    }, url)
    assert.equal(calls, 2)
    assert.deepEqual(result, Uint8Array.of(5, 6).buffer)
})

test('a missing demo reports the caller’s error without retrying', async () => {
    let calls = 0
    await assert.rejects(
        DemoFileDownload.read(
            async () => {
                calls++
                return new Response(null, { status: 404 })
            },
            url,
            { httpError: (status) => new Error('Missing demo ' + status) }
        ),
        /Missing demo 404/
    )
    assert.equal(calls, 1)
})

test('cancelling an active download prevents another request', async () => {
    const controller = new AbortController()
    let calls = 0
    const result = await DemoFileDownload.read(
        async () => {
            calls++
            controller.abort()
            throw controller.signal.reason
        },
        url,
        { signal: controller.signal }
    )
    assert.equal(result, null)
    assert.equal(calls, 1)
})

test('a temporary server failure preserves the pending range', async () => {
    let calls = 0
    const result = await DemoFileDownload.read(async (path, options) => {
        if (++calls === 1) return interruptedResponse()
        assert.equal(new Headers(options.headers).get('Range'), 'bytes=3-')
        return calls === 2 ? new Response(null, { status: 503 }) : suffix()
    }, url)
    assert.equal(calls, 3)
    assert.deepEqual(result, Uint8Array.of(0, 255, 2, 3, 4, 5).buffer)
})
