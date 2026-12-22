import { readFileSync } from 'node:fs'

// One record per line. Accept UTF-8 exports with a BOM, CRLF and CSV quoting.
export function parseSheet(source) {
  const [header, ...lines] = source.replace(/^\uFEFF/, '').split(/\r?\n/)
  const cells = (line, row) => {
    const fields = []
    const cell = /(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/y
    while (cell.lastIndex < line.length) {
      const match = cell.exec(line)
      if (!match) throw new Error('Invalid CSV quoting on row ' + row)
      fields.push(match[1]?.replaceAll('""', '"') ?? match[2])
    }
    if (line.endsWith(',')) fields.push('')
    return fields
  }
  if (cells(header, 1).join(',') !== 'key,zh,en') throw new Error('Expected CSV header key,zh,en')
  const messages = Object.create(null)
  for (const [i, line] of lines.entries()) {
    if (!line) continue
    const fields = cells(line, i + 2)
    const [key, zh, en] = fields
    const fail = (reason) => {
      throw new Error('Localization row ' + (i + 2) + ' (' + key + ') ' + reason)
    }
    if (!/^[a-zA-Z][\w.-]*$/.test(key) || key in messages) fail('invalid or duplicate key')
    if (fields.length !== 3 || !zh?.trim() || !en?.trim()) fail('requires both languages')
    if (/\p{Script=Han}/u.test(en)) fail('contains untranslated text')
    // Localized values also appear inside double-quoted attributes and HTML fragments.
    if (/[<>&"]/.test(zh + en)) fail('use plain text and typographic quotes')
    const names = (str) => {
      if (/[{}]/.test(str.replace(/\{\w+\}/g, ''))) fail('invalid placeholder')
      return (str.match(/\{\w+\}/g) ?? []).sort().join()
    }
    if (names(en) !== names(zh)) fail('mismatched placeholders')
    messages[key] = { zh, en }
  }
  return messages
}

const sheet = new URL('../data/localization.csv', import.meta.url)
export default parseSheet(readFileSync(sheet, 'utf8'))
