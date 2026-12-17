// The local server uses source files directly. Hosting needs a static directory.
import { cp, mkdir } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
for (const path of ['index.html', 'assets', 'src']) {
  await cp(path, 'dist/' + path, { recursive: true })
}
