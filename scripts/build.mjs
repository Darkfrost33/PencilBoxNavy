import sharp from 'sharp'
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  legalComments: 'inline',
  target: 'es2020',
})
const faces = await sharp('assets/class.png').webp({ quality: 92 }).toBuffer()
const css =
  (await readFile('src/style.css', 'utf8')) +
  '\n' +
  (await readFile('src/v3.css', 'utf8')).replace(
    '__CLASS__',
    'data:image/webp;base64,' + faces.toString('base64'),
  )
const reactions = await sharp('assets/reactions.png').webp({ quality: 94 }).toBuffer()
const arcade = (await readFile('src/arcade.css', 'utf8')).replace(
  '__REACTIONS__',
  'data:image/webp;base64,' + reactions.toString('base64'),
)
const selection = await readFile('src/album.css', 'utf8')
let html = (await readFile('src/index.html', 'utf8'))
  .replace('/*CSS*/', () => css + '\n' + selection + '\n' + arcade)
  .replace('/*JS*/', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
for (const lib of ['three', 'cannon-es']) {
  const license = await readFile('node_modules/' + lib + '/LICENSE', 'utf8')
  html += '\n<!-- ' + lib + '\n' + license + ' -->'
}
await writeFile('课桌海战.html', html)
console.log('Built 课桌海战.html')
