import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import messages, { parseSheet } from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'

test('spreadsheet exports accept UTF-8 BOM, quoted fields, commas and CRLF', () => {
  const rows = parseSheet('\uFEFF"key","zh","en"\r\nsample,"one, two","two, one"\r\n')
  assert.equal(rows.sample.zh, 'one, two')
  assert.equal(rows.sample.en, 'two, one')
})
test('invalid spreadsheet cells fail with the offending row before release', () => {
  const invalid = [
    'missing,hello,', 'short,word', 'key,hi,hi\nkey,bye,bye',
    'extra,hello,word,extra', 'broken,"hello,word',
    'markup,<tag>,plain', 'params,{name},{lable}', 'syntax,{},{name}',
  ]
  for (const row of invalid) assert.throws(() => parseSheet('key,zh,en\n' + row), /row [23]/)
  assert.throws(() => translate('en', 'missing.key'), /Unknown localization key/)
  assert.throws(() => translate('en', 'hud.round'), /Missing round/)
  assert.equal(translate('invalid', 'app.name'), messages['app.name'].zh)
})
test('all shipped messages render in both languages with matching arguments', () => {
  for (const [key, row] of Object.entries(messages)) {
    const args = Object.fromEntries([...row.zh.matchAll(/\{(\w+)\}/g)].map((m) => [m[1], 42]))
    for (const lang of ['zh', 'en']) {
      assert.doesNotMatch(translate(lang, key, args), /\{|\}|\bundefined\b/, key)
    }
  }
})
test('source code is free of Han literals and static text keys exist in the sheet', () => {
  for (const dir of ['src', 'scripts', 'desktop', 'tests']) {
    for (const name of readdirSync(dir)) {
      if (!/\.(m?js|html|css|cs|csproj|ps1)$/.test(name)) continue
      const path = dir + '/' + name
      const text = readFileSync(path, 'utf8')
      assert.ok(!/\p{Script=Han}/u.test(text), 'Move text into the sheet in ' + path)
      if (dir !== 'src') continue
      for (const [, key] of text.matchAll(/(?:\b(?:t|tr)\('([\w.-]+)'(?=\s*[,)]))/g)) {
        assert.ok(messages[key], path + ' uses unknown key ' + key)
      }
      for (const [, key] of text.matchAll(/\{\{([\w.-]+)\}\}/g)) {
        assert.ok(messages[key], path + ' uses unknown placeholder ' + key)
      }
    }
  }
})
