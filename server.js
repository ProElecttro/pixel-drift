import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
}

const port = Number(process.env.PORT ?? 4173)
createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  const file = pathname === '/' ? 'index.html' : pathname.slice(1)
  const type = types[extname(file)]
  if (type && /^(?:index\.html|(?:assets|src)\/[\w.-]+)$/.test(file)) {
    try {
      const data = await readFile(new URL(file, import.meta.url))
      res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' })
      return res.end(data)
    } catch { /* Fall through to 404 for missing files. */ }
  }
  res.writeHead(404).end('Not found')
}).listen(port, '127.0.0.1', () => console.log(`Pixel Drift at http://127.0.0.1:${port}`))
