// Counting sort on 16-bit luma. Equal brightness is resolved by input order.
// Alpha affects only the ranking, never the stored RGBA values.
export function rank(rgba) {
  const count = new Uint32Array(65536)
  const keys = new Uint16Array(rgba.length / 4)
  const indices = new Uint32Array(keys.length)
  for (let i = 0, p = 0; i < keys.length; i++, p += 4) {
    const value = 54 * rgba[p] + 183 * rgba[p + 1] + 19 * rgba[p + 2]
    const key = (value * rgba[p + 3] / 255) | 0
    keys[i] = key
    count[key]++
  }
  for (let i = 0, offset = 0; i < count.length; i++) {
    const size = count[i]
    count[i] = offset
    offset += size
  }
  for (let i = 0; i < indices.length; i++) indices[count[keys[i]]++] = i
  return indices
}

// Both ranks are permutations of the same grid. Their composition is bijective.
export function match(origins, target) {
  if (origins.length * 4 !== target.length) throw new RangeError('Grid size mismatch')
  const destinations = rank(target)
  const from = new Uint32Array(origins.length)
  for (let i = 0; i < from.length; i++) from[destinations[i]] = origins[i]
  return from
}

export function gather(source, from) {
  const input = new Uint32Array(source.buffer, source.byteOffset, from.length)
  const output = new Uint32Array(from.length)
  for (let i = 0; i < output.length; i++) output[i] = input[from[i]]
  return new Uint8ClampedArray(output.buffer)
}

// A column at a time, put each pixel in its final cell, updating the location
// of the displaced pixel. Record the exchanges so seeking back just undoes them.
export function makeSwaps(from, width, height) {
  const locations = from.slice()
  const neededBy = new Uint32Array(from.length)
  for (let i = 0; i < from.length; i++) neededBy[from[i]] = i
  for (let x = 0; x < width; x++) {
    for (let i = x; i < from.length; i += width) {
      const partner = locations[i]
      const displacedTo = neededBy[i]
      locations[displacedTo] = partner
      neededBy[partner] = displacedTo
    }
  }
  const data = new Uint32Array(from.length)
  let step = 0
  function exchange(k) {
    const cell = (k % height) * width + Math.floor(k / height)
    const other = locations[cell]
    const value = data[cell]
    data[cell] = data[other]
    data[other] = value
  }
  return {
    data,
    seek(progress) {
      const end = Math.round(progress * data.length)
      while (step < end) exchange(step++)
      while (step > end) exchange(--step)
    },
  }
}
