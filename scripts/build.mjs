import { checkContent } from './check-content.mjs'
import { gameEdition } from './edition.mjs'
import { pilotCss } from './pilot-art.mjs'
import messages from './localization.mjs'
import sharp from 'sharp'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const debug = process.argv.includes('--dev')
checkContent()
const edition = gameEdition(debug)
const folder = debug ? 'build/debug' : 'build/web'
const name = messages['app.name'].zh
if (!/^[\p{L}\d ，！-]+$/u.test(name)) throw new Error('Invalid game filename')
export const output = folder + '/' + name + '.html'
const result = await build({
  define: edition.define,
  entryPoints: ['src/main.js'],
  bundle: true,
  plugins: [edition.plugin],
  write: false,
  format: 'iife',
  minify: true,
  legalComments: 'inline',
  target: 'es2020',
})
// Resolve component imports before inlining the two portrait atlases.
const styles = await build({
  entryPoints: ['src/styles/index.css'],
  plugins: [edition.plugin],
  bundle: true,
  write: false,
  minify: true,
  external: ['__CLASS__', '__REACTIONS__'],
})
const faces = await sharp('assets/class.png').webp({ quality: 92 }).toBuffer()
const reactions = await sharp('assets/reactions.png').webp({ quality: 94 }).toBuffer()
const css = styles.outputFiles[0].text
  .replace('__CLASS__', 'data:image/webp;base64,' + faces.toString('base64'))
  .replace('__REACTIONS__', 'data:image/webp;base64,' + reactions.toString('base64'))
// Keep art direction in the HTML picture element while packaging one offline file.
async function inlineArt(file, quality, width) {
  let img = sharp('assets/' + file + '.png')
  if (width) img = img.resize({ width, withoutEnlargement: true })
  const data = await img.webp({ quality }).toBuffer()
  return 'data:image/webp;base64,' + data.toString('base64')
}
const [ending, duel, tall, wordmark] = await Promise.all([
  inlineArt('ending', 90), inlineArt('duel', 88), inlineArt('duel-tall', 87), inlineArt('wordmark', 93, 1152),
])
const portraits = await pilotCss()
let html = edition.template(await readFile('src/index.html', 'utf8'))
  .replace('/*CSS*/', () => css + '\n' + portraits)
  .replace('{{app.title}}', messages['app.title'].zh)
  .replace('__ENDING__', ending)
  .replace('__DUEL__', duel)
  .replace('__DUEL_TALL__', tall)
  .replace('__WORDMARK__', wordmark)
  .replace('/*JS*/', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  const notice = await readFile(file, 'utf8')
  if (notice.includes('-->')) throw new Error(`Unsafe HTML comment in ${file}`)
  html += `\n<!-- ${file}\n${notice}-->`
}
await mkdir(folder, { recursive: true })
// Make offline bundles identical across Git checkout line-ending settings.
await writeFile(output, html.replace(/\r\n/g, '\n'))
if (!debug) {
  // Preserve the release filename and keep the native launcher on the web version.
  const { version } = JSON.parse(await readFile('package.json', 'utf8'))
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid desktop version')
  const props = `<Project><PropertyGroup>
    <AssemblyName>${name}</AssemblyName>
    <Version>${version}</Version>
  </PropertyGroup></Project>`
  await writeFile(folder + '/game.props', props)
  const native = Object.fromEntries(['app.title', 'app.startError', 'app.loadError'].map((key) => [key, messages[key]]))
  await writeFile(folder + '/launcher.json', JSON.stringify(native))
}
console.log('Built ' + output)
