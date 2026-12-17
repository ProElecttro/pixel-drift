import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { crc32, inflateSync } from 'node:zlib'
import { encodePNG } from '../src/png.js'

async function verifyPNG(blob, width, height, expected) {
  assert.equal(blob.type, 'image/png')
  const png = Buffer.from(await blob.arrayBuffer())
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')

  const chunks = []
  for (let pos = 8; pos < png.length;) {
    const end = pos + 8 + png.readUInt32BE(pos)
    const type = png.toString('ascii', pos + 4, pos + 8)
    assert.equal(png.readUInt32BE(end), crc32(png.subarray(pos + 4, end)), type)
    chunks.push({ type, data: png.subarray(pos + 8, end) })
    pos = end + 4
  }
  const header = chunks.shift()
  assert.equal(header.type, 'IHDR')
  assert.equal(header.data.readUInt32BE(0), width)
  assert.equal(header.data.readUInt32BE(4), height)
  assert.deepEqual([...header.data.subarray(8)], [8, 6, 0, 0, 0])
  assert.deepEqual(chunks.pop(), { type: 'IEND', data: Buffer.alloc(0) })
  assert.ok(chunks.every(chunk => chunk.type === 'IDAT'))

  const rows = inflateSync(Buffer.concat(chunks.map(chunk => chunk.data)))
  const stride = width * 4
  assert.equal(rows.length, height * (stride + 1))
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1)
    assert.equal(rows[start], 0)
    assert.deepEqual(rows.subarray(start + 1, start + 1 + stride), expected.subarray(y * stride, (y + 1) * stride))
  }
}

test('export snapshots the exact RGBA bytes, including transparent and translucent colors', async () => {
  const bytes = new Uint8ClampedArray([0, 255, 3, 77, 0, 51, 83, 11, 1, 9, 32, 10, 124, 0, 71, 83, 255, 0])
  const pixels = bytes.subarray(1, 17)
  const expected = Buffer.from(pixels)
  const exportPromise = encodePNG(2, 2, pixels)
  pixels.fill(0)
  await verifyPNG(await exportPromise, 2, 2, expected)
})

test('larger images use one valid zlib stream across PNG data chunks', async () => {
  const pixels = randomBytes(200 * 160 * 4)
  await verifyPNG(await encodePNG(200, 160, pixels), 200, 160, pixels)
})

test('rejects invalid dimensions and mismatched pixel buffers', async () => {
  await assert.rejects(encodePNG(0, 1, new Uint8Array()), RangeError)
  await assert.rejects(encodePNG(1, 0.5, new Uint8Array(2)), RangeError)
  await assert.rejects(encodePNG(1, 1, new Uint8Array(3)), RangeError)
  await assert.rejects(encodePNG(1, 1, new Uint32Array(4)), TypeError)
})
