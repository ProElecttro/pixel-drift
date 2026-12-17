import { decodeSource } from './decode.js'

async function readBlob(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Unable to open image. Please try another file.')
  return response.blob()
}

async function cropReference(blob, width, height, strict = false) {
  const image = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  try {
    if (strict && (image.width !== width || image.height !== height)) return null
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const scale = Math.max(width / image.width, height / image.height)
    const w = image.width * scale
    const h = image.height * scale
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
    return ctx.getImageData(0, 0, width, height).data
  } finally {
    image.close()
    canvas.width = 0
  }
}

export async function arrange(images, settings) {
  const [input, targetBlob, portrait] = await Promise.all([
    readBlob(images.source), readBlob(images.target), readBlob('assets/portrait.webp'),
  ])
  const { rgba: source, ...grid } = await decodeSource(input, settings.size)
  const { width, height } = grid
  const target = await cropReference(targetBlob, width, height, settings.strict)
  const still = await cropReference(portrait, width, height)

  // Transfer ownership so full-resolution buffers need not be copied.
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  try {
    return await new Promise((resolve, reject) => {
      let print
      worker.onerror = () => reject(new Error('Unable to map the pixels. Try a smaller source image.'))
      worker.onmessage = ({ data }) => {
        if (data.error) reject(new Error(data.error))
        else if (data.print) print = data.print
        else resolve({ ...data, ...grid, print })
      }
      const buffers = [source.buffer, still.buffer]
      if (target) buffers.push(target.buffer)
      worker.postMessage({ source, target, still }, buffers)
    })
  } finally {
    worker.terminate()
  }
}

export function paint(canvas, { width, height }, bytes) {
  if (canvas.height > height) canvas.height = height
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  canvas.getContext('2d').putImageData(new ImageData(bytes, width, height), 0, 0)
}
