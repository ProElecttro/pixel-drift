import { rank, match, gather } from './pixels.js'

self.onmessage = ({ data: { source, target, still } }) => {
  try {
    const origins = rank(source)
    // The reference portrait is used only for the separate still print.
    if (still) {
      const print = gather(source, match(origins, still))
      self.postMessage({ print }, [print.buffer])
    }
    if (!target) {
      self.postMessage({ source }, [source.buffer])
      return
    }
    const from = match(origins, target)
    const result = gather(source, from)
    self.postMessage({ source, result, from }, [source.buffer, result.buffer, from.buffer])
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
