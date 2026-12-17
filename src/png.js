const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  }
  return value
})

function chunk(type, data = new Uint8Array()) {
  const bytes = new Uint8Array(data.length + 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(new TextEncoder().encode(type), 4)
  bytes.set(data, 8)

  // The PNG checksum covers the four type bytes and the chunk payload.
  let crc = 0xffffffff
  for (let i = 4; i < bytes.length - 4; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8)
  }
  view.setUint32(bytes.length - 4, ~crc)
  return bytes
}

/** Preserve straight RGBA bytes, including RGB values at zero alpha. */
export async function encodePNG(width, height, rgba) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 0x7fffffff)) {
    throw new RangeError('Invalid PNG dimensions')
  }
  if (!(rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array)) {
    throw new TypeError('Expected an array of RGBA bytes')
  }
  const stride = width * 4
  if (rgba.length !== height * stride) {
    throw new RangeError('Pixel count does not match PNG dimensions')
  }

  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header.set([8, 6], 8) // 8 bits per channel, RGBA

  // Snapshot before the first await. Each scanline starts with filter byte 0.
  const rows = new Uint8Array(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    rows.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(rows)
      controller.close()
    },
  }).pipeThrough(new CompressionStream('deflate'))

  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header)]
  const reader = stream.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(chunk('IDAT', value))
  }
  parts.push(chunk('IEND'))
  return new Blob(parts, { type: 'image/png' })
}
