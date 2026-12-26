import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

// Follow resolved imports (including re-exports) using the game's bundler.
const { metafile: { inputs } } = await build({
  entryPoints: ['src/main.js'], bundle: true, write: false, metafile: true,
  platform: 'node', format: 'esm', packages: 'external',
})

function visit(file, inspect, visited = new Set(), parents = []) {
  if (parents.includes(file)) assert.fail('Circular import: ' + [...parents, file].join(' → '))
  if (visited.has(file)) return
  visited.add(file)
  inspect(file, parents)
  for (const { path } of inputs[file]?.imports ?? []) visit(path, inspect, visited, [...parents, file])
}

test('application modules have no circular imports', () => {
  visit('src/main.js', () => {})
})

test('match creation and simulation stay independent of browser views and network transport', () => {
  const browser = /^(?:three|peerjs)(?:\/|$)|^src\/(?:ui\/|rendering\/|styles\/|(?:main|scene|hud|sound|controls|network|runtime\/game-loop)\.js$)/
  for (const entry of ['src/matches.js', 'src/runtime/battle-session.js']) {
    assert.ok(inputs[entry])
    visit(entry, (file, parents) => assert.doesNotMatch(file, browser, [...parents, file].join(' → ')))
  }
})

test('the app has no remote transport, shared-device room or tournament dependencies', () => {
  visit('src/main.js', file => assert.doesNotMatch(file,
    /^(?:peerjs|(?:src|data)\/(?:network|match-sync|world-|tournament|international|naval|arena|cup-|local-|loadouts))/))
})
