import { readFile, writeFile } from 'node:fs/promises'

// Include runtime dependencies even if the bundler removes some of their code.
const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'))
let notices = `# Third-party notices

The web game and the HTML embedded in the Windows app use the following
runtime dependency tree. Some modules may be omitted by the bundler.
Windows builds also ship with Windows-NOTICES.txt for .NET and WebView2.

Regenerate this file with \`node scripts/notices.mjs\` after updating dependencies.
`
for (const [path, pkg] of Object.entries(packages)) {
  if (!path || pkg.dev || pkg.devOptional) continue
  const name = path.split('node_modules/').at(-1)
  const license = await readFile(`${path}/LICENSE`, 'utf8')
  notices += `\n## ${name} ${pkg.version} (${pkg.license})\n\n~~~text\n${license.trim()}\n~~~\n`
}
await writeFile('THIRD_PARTY_NOTICES.md', notices.replace(/[ \t]*\r?\n/g, '\n'))
