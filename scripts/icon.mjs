import { chromium } from 'playwright-core'
import { readFile, writeFile } from 'node:fs/promises'
const html = await readFile('src/index.html', 'utf8')
const logo = html.match(/<svg viewBox[^]*?<\/svg>/)[0]
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 256, height: 256 } })
  await page.setContent(
    '<style>body{margin:0;background:transparent}svg{background:#ffc948;border-radius:55px;padding:7px;width:242px;height:242px}</style>' +
      logo,
  )
  const png = await page.screenshot({ omitBackground: true })
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(png.length, 14)
  header.writeUInt32LE(header.length, 18)
  await writeFile('desktop/boat.ico', Buffer.concat([header, png]))
} finally {
  await browser.close()
}
