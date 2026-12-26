import { mkdir, writeFile } from 'node:fs/promises'
import { zipSync } from 'fflate'

// Package only a fresh release. Never pick up older HTML files, debug tools
// or native launcher metadata from a previous build in the same checkout.
if (process.argv.includes('--dev')) throw new Error('Toy packages require a release build')
const { template, script } = await import('./build.mjs')
// Toy checks the uncompressed entry separately from the size of the ZIP.
// Keep references relative so nested hosts and local previews work alike.
const images = {}
let image = 0
const html = template
  .replace('<script>/*JS*/</script>', '<script src="game.js"></script>')
  .replace(/data:image\/webp;base64,([A-Za-z0-9+/]+=*)/g, (_, data) => {
    const file = 'art-' + ++image + '.webp'
    images[file] = Buffer.from(data, 'base64')
    return file
  })
const files = { 'index.html': Buffer.from(html), 'game.js': Buffer.from(script), ...images }
if (files['index.html'].length >= 1_000_000) throw new Error('Toy index.html must be below 1 MB')
const zip = zipSync(files, { mtime: new Date(2000, 0, 1), level: 6 })
await mkdir('build/toy', { recursive: true })
await Promise.all(Object.entries(files).map(([name, data]) => writeFile('build/toy/' + name, data)))
await writeFile('build/bilibili-toy.zip', zip)
console.log('Built build/bilibili-toy.zip (' + zip.length + ' bytes)')
