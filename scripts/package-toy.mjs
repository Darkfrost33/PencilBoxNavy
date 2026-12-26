import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { zipSync } from 'fflate'

// Package only a fresh release. Never pick up older HTML files, debug tools
// or native launcher metadata from a previous build in the same checkout.
if (process.argv.includes('--dev')) throw new Error('Toy packages require a release build')
const { output } = await import('./build.mjs')
const html = await readFile(output)
const zip = zipSync({ 'index.html': html }, { mtime: new Date(2000, 0, 1), level: 6 })
await mkdir('build/toy', { recursive: true })
await writeFile('build/toy/index.html', html)
await writeFile('build/bilibili-toy.zip', zip)
console.log('Built build/bilibili-toy.zip (' + zip.length + ' bytes)')
