import sharp from 'sharp'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const debug = process.argv.includes('--dev')
const folder = debug ? 'build/debug' : 'build/web'
export const output = folder + '/课桌海战.html'
const result = await build({
  define: { __DEV__: JSON.stringify(debug) },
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
const ending = await sharp('assets/ending.png').webp({ quality: 90 }).toBuffer()
const selection = (await readFile('src/album.css', 'utf8')) + '\n' + (await readFile('src/book.css', 'utf8'))
let html = (await readFile('src/index.html', 'utf8'))
  .replace(/<button id="developer">[^<]*<\/button>/, (button) => (debug ? button : ''))
  .replace('/*CSS*/', () => css + '\n' + selection + '\n' + arcade)
  .replace('__ENDING__', () => 'data:image/webp;base64,' + ending.toString('base64'))
  .replace('/*JS*/', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  const notice = await readFile(file, 'utf8')
  if (notice.includes('-->')) throw new Error(`Unsafe HTML comment in ${file}`)
  html += `\n<!-- ${file}\n${notice}-->`
}
await mkdir(folder, { recursive: true })
// Make offline bundles identical across Git checkout line-ending settings.
await writeFile(output, html.replace(/\r\n/g, '\n'))
console.log('Built ' + output)
