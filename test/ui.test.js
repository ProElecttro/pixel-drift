import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('control IDs are unique and do not collide with SVG symbols', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
  assert.equal(ids.length, new Set(ids).size)
  for (const [, id] of html.matchAll(/<use href="#([^"]+)"/g)) assert.ok(ids.includes(id))
})

test('all flight buttons map to distinct shader effects', async () => {
  const { flightModes } = await import('../src/points.js')
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const buttons = [...html.matchAll(/data-mode="([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(buttons.filter(name => name !== 'swap').sort(), [...flightModes].sort())
  assert.equal(new Set(buttons).size, 12)
})
