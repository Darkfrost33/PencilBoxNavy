import { checkContent } from './check-content.mjs'
import { pilotCss } from './pilot-art.mjs'
import messages from './localization.mjs'
import sharp from 'sharp'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
const debug = process.argv.includes('--dev')
checkContent()
const folder = debug ? 'build/debug' : 'build/web'
const name = messages['app.name'].zh
if (!/^[\p{L}\d -]+$/u.test(name)) throw new Error('Invalid game filename')
export const output = folder + '/' + name + '.html'
// Room IDs depend on the simulation and catalog order, never on the selected language.
const ruleFiles = async (folder) => (await readdir(folder))
  .filter(name => name.endsWith('.js')).sort().map(name => folder + '/' + name)
const rules = [
  ...await ruleFiles('src/core'), ...await ruleFiles('src/physics'),
  'src/runtime/battle-session.js', 'src/runtime/movement.js', 'src/recon-field.js',
  'src/game.js', 'src/physics.js', 'src/guard.js', 'src/roster.js', 'src/match-sync.js',
  'src/fleet.js', 'src/impact-skills.js', 'src/grounds.js', 'src/formations.js', 'src/network.js',
  'src/naval.js', 'src/recon.js', 'data/naval.json',
  'src/matches.js', 'src/catalog.js', 'src/loadouts.js', 'src/ballistics.js',
  'data/roster.json', 'data/combat.json', 'data/fleet.json', 'data/maps.json', 'data/formations.json', 'data/arenas.json',
]
const version = createHash('sha256')
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
version.update(lock.packages['node_modules/cannon-es'].version)
for (const file of rules) version.update((await readFile(file, 'utf8')).replaceAll('\r\n', '\n'))
const matchVersion = version.digest('hex').slice(0, 16)
const result = await build({
  define: { __DEV__: JSON.stringify(debug), __MATCH_VERSION__: JSON.stringify(matchVersion) },
  entryPoints: ['src/main.js'],
  bundle: true,
  plugins: [{
    name: 'localization',
    setup(builder) {
      builder.onLoad({ filter: /[\\/]scripts[\\/]localization\.mjs$/ }, () => ({
        contents: JSON.stringify(messages),
        loader: 'json',
      }))
    },
  }],
  write: false,
  format: 'iife',
  minify: true,
  legalComments: 'inline',
  target: 'es2020',
})
// Resolve component imports before inlining the two portrait atlases.
const styles = await build({
  entryPoints: ['src/styles/index.css'],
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
const ending = await sharp('assets/ending.png').webp({ quality: 90 }).toBuffer()
const portraits = await pilotCss()
let html = (await readFile('src/index.html', 'utf8'))
  .replace(/<button id="developer">[^<]*<\/button>/, (button) => (debug ? button : ''))
  .replace('/*CSS*/', () => css + '\n' + portraits)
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
