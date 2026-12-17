import assert from 'node:assert/strict'
import test from 'node:test'
import { gridSize, resample } from '../src/resolution.js'

test('original and custom grids preserve the requested dimensions', () => {
  assert.deepEqual(gridSize(13, 9, null), { width: 13, height: 9 })
  assert.deepEqual(gridSize(9, 13, { width: 20, height: 8 }), { width: 20, height: 8 })
})

test('a preset sets the long edge exactly and rounds the short edge to at least one', () => {
  assert.deepEqual(gridSize(8, 5, 4), { width: 4, height: 3 })
  assert.deepEqual(gridSize(5, 8, 12), { width: 8, height: 12 })
  assert.deepEqual(gridSize(4, 4, 29), { width: 29, height: 29 })
  assert.deepEqual(gridSize(1, 40_000, 512), { width: 1, height: 512 })
})

test('limits apply to the chosen grid while all dimensions must be positive safe integers', () => {
  const max = { width: 16_384, height: 1024 }
  assert.deepEqual(gridSize(32_768, 2048, 16_384), max)
  assert.deepEqual(gridSize(40_000, 40_000, max), max)
  assert.throws(() => gridSize(4096, 4097, null), RangeError)
  assert.throws(() => gridSize(1, 1, 4097), RangeError)
  assert.throws(() => gridSize(1, 1, { width: 1, height: 16_385 }), RangeError)
  for (const value of [0, -1, 0.5, NaN, Infinity, 2 ** 53, '256']) {
    assert.throws(() => gridSize(value, 7, 3), RangeError)
    assert.throws(() => gridSize(7, 7, value), RangeError)
    assert.throws(() => gridSize(7, 7, { width: 4, height: value }), RangeError)
  }
})

test('an unchanged grid reuses the original object after validating the buffer', () => {
  const size = { width: 2, height: 1 }
  const source = { ...size, rgba: new Uint8ClampedArray(8) }
  assert.equal(resample(source, size), source)
  assert.throws(() => resample({ ...size, rgba: source.rgba.subarray(1) }, size), RangeError)
})

test('downsampling selects source cells at output pixel centers on both axes', () => {
  const rgba = Uint8ClampedArray.from({ length: 4 * 3 * 4 }, (_, i) => i)
  const result = resample({ width: 4, height: 3, rgba }, { width: 2, height: 1 })
  assert.deepEqual(result, {
    width: 2, height: 1, rgba: new Uint8ClampedArray([20, 21, 22, 23, 28, 29, 30, 31]),
  })
})

test('upsampling duplicates all four bytes of unaligned transparent and translucent pixels', () => {
  const a = [27, 38, 81, 0]
  const b = [59, 15, 4, 90]
  const rgba = new Uint8ClampedArray([255, ...a, ...b, 255]).subarray(1, 9)
  const result = resample({ width: 1, height: 2, rgba }, { width: 2, height: 3 })
  assert.deepEqual(result.rgba, new Uint8ClampedArray([...a, ...a, ...b, ...b, ...b, ...b]))
  assert.deepEqual([...rgba], [...a, ...b])
})
