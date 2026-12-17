import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { rank, match, gather, makeSwaps } from '../src/pixels.js'

const colors = bytes => new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
const sorted = arr => arr.slice().sort()

test('moving toward a reversed grayscale ramp moves whole pixels', () => {
  const image = new Uint8ClampedArray([0,0,0,255, 255,0,0,255, 0,255,0,255, 255,255,255,255])
  const target = new Uint8ClampedArray([255,255,255,255, 128,128,128,255, 80,80,80,255, 0,0,0,255])
  const from = match(rank(image), target)
  assert.deepEqual([...from], [3, 2, 1, 0])
  assert.deepEqual(colors(gather(image, from)), colors(image).slice().reverse())
})

test('equal keys are stable and transparent pixels retain hidden RGB', () => {
  const pixels = new Uint8ClampedArray([22,23,24,0, 22,23,24,0, 255,255,255,0, 51,12,23,255])
  assert.deepEqual(gather(pixels, match(rank(pixels), pixels)), pixels)
  assert.throws(() => match(rank(pixels), pixels.subarray(4)), RangeError)
})

for (const [width, height] of [[1,1], [8,1], [1,9], [64,43], [37,71], [256,257]]) {
  test(`bijection and reversible swaps on ${width} × ${height} RGBA`, () => {
    const source = new Uint8ClampedArray(randomBytes(width * height * 4))
    const target = new Uint8ClampedArray(randomBytes(source.length))
    const from = match(rank(source), target)
    assert.ok(sorted(from).every((idx, i) => idx === i))
    const result = gather(source, from)
    const initial = colors(source)
    const palette = sorted(initial)
    assert.deepEqual(sorted(colors(result)), palette)
    const swaps = makeSwaps(from, width, height)
    swaps.data.set(initial)
    for (const t of [0.1, 0.84, 0.27, 1, 0.999, 0, 0.5, 1, 0]) {
      swaps.seek(t)
      assert.deepEqual(sorted(swaps.data), palette)
      if (t === 1) assert.deepEqual(swaps.data, colors(result))
      if (t === 0) assert.deepEqual(swaps.data, initial)
    }
  })
}
