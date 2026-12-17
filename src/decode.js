import { gridSize, resample } from './resolution.js'

let gl

function readStraightRGBA(bitmap) {
  if (gl === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    gl = canvas.getContext('webgl2', { antialias: false, depth: false })
  }
  const { width, height } = bitmap
  if (!gl || gl.isContextLost() || Math.max(width, height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) {
    return null
  }

  const texture = gl.createTexture()
  const framebuffer = gl.createFramebuffer()
  try {
    if (!texture || !framebuffer) return null
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    if (gl.getError() !== gl.NO_ERROR ||
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null

    // The first bitmap row is uploaded to y=0 and read back first. No flip or draw pass.
    const bytes = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) return null
    return new Uint8ClampedArray(bytes.buffer)
  } finally {
    gl.deleteFramebuffer(framebuffer)
    gl.deleteTexture(texture)
  }
}

// Canvas 2D uses premultiplied storage, so translucent pixels can lose RGB precision.
function readCanvasRGBA(bitmap, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(bitmap, 0, 0, width, height)
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data
  } catch (cause) {
    throw new Error('Unable to read this image at full resolution. Try a smaller file.', { cause })
  } finally {
    canvas.width = 0
  }
}

export async function decodeSource(blob, choice) {
  let bitmap
  try {
    bitmap = await createImageBitmap(blob, {
      imageOrientation: 'from-image',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
  } catch (cause) {
    throw new Error('Unable to decode this image. Try a PNG, JPEG or WebP file.', { cause })
  }

  try {
    const { width: nativeWidth, height: nativeHeight } = bitmap
    const size = gridSize(nativeWidth, nativeHeight, choice)
    const rgba = nativeWidth * nativeHeight <= 16_777_216 && readStraightRGBA(bitmap)
    const grid = rgba
      ? resample({ width: nativeWidth, height: nativeHeight, rgba }, size)
      : { ...size, rgba: readCanvasRGBA(bitmap, size.width, size.height) }
    return { ...grid, nativeWidth, nativeHeight }
  } finally {
    bitmap.close()
  }
}
