function checkDimensions(width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new RangeError('Width and height must be positive whole numbers.')
  }
}

// Limits apply to the working grid, so a large original can use a smaller preset.
export function gridSize(nativeWidth, nativeHeight, choice = null) {
  checkDimensions(nativeWidth, nativeHeight)
  let width = nativeWidth
  let height = nativeHeight
  if (typeof choice === 'number') {
    if (nativeWidth >= nativeHeight) {
      width = choice
      height = Math.max(1, Math.round(nativeHeight * choice / nativeWidth))
    } else {
      height = choice
      width = Math.max(1, Math.round(nativeWidth * choice / nativeHeight))
    }
  } else if (choice !== null) {
    width = choice.width
    height = choice.height
  }
  checkDimensions(width, height)
  if (Math.max(width, height) > 16_384 || width * height > 16_777_216) {
    throw new RangeError('Choose a resolution up to 16,777,216 pixels and 16,384 pixels per side.')
  }
  return { width, height }
}

export function resample(source, size) {
  const { width, height } = gridSize(source.width, source.height, size)
  const { rgba } = source
  if (!(rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array) ||
      rgba.length !== source.width * source.height * 4) {
    throw new RangeError('Expected four RGBA bytes per source pixel.')
  }
  if (width === source.width && height === source.height) return source

  // DataView copies four bytes at once even if the input starts at an odd offset.
  const input = new DataView(rgba.buffer, rgba.byteOffset, rgba.byteLength)
  const output = new DataView(new ArrayBuffer(width * height * 4))
  const columns = new Uint32Array(width)
  for (let x = 0; x < width; x++) {
    columns[x] = Math.floor((x + 0.5) * source.width / width)
  }
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y + 0.5) * source.height / height) * source.width
    for (let x = 0; x < width; x++) {
      output.setUint32((y * width + x) * 4, input.getUint32((row + columns[x]) * 4))
    }
  }
  return { width, height, rgba: new Uint8ClampedArray(output.buffer) }
}
