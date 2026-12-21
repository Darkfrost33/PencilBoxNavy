import sharp from 'sharp'
import { readFile, writeFile } from 'node:fs/promises'
const html = await readFile('src/index.html', 'utf8')
const logo = html.match(/<svg viewBox[^]*?<\/svg>/)[0]
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">' +
  '<rect width="256" height="256" rx="55" fill="#ffc948"/>' +
  logo.replace('<svg ', '<svg x="7" y="7" width="242" height="242" ') +
  '</svg>'
const png = await sharp(Buffer.from(svg)).png().toBuffer()
const header = Buffer.alloc(22)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
header.writeUInt16LE(1, 10)
header.writeUInt16LE(32, 12)
header.writeUInt32LE(png.length, 14)
header.writeUInt32LE(header.length, 18)
await writeFile('desktop/boat.ico', Buffer.concat([header, png]))
