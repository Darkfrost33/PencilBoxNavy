import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const root = new URL('../src/styles/', import.meta.url)
const entry = await readFile(new URL('index.css', root), 'utf8')
const imports = [...entry.matchAll(/@import\s+['"]\.\/([^'"]+)['"]/g)].map(([, name]) => name)
const files = (await readdir(root)).filter((name) => name.endsWith('.css') && name !== 'index.css')
assert.deepEqual(imports.toSorted(), files.sort(), 'Import each component once from styles/index.css')
const styles = await Promise.all(imports.map(async (name) => [name, await readFile(new URL(name, root), 'utf8')]))

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 568, height: 320 } })
  const duplicates = await page.evaluate((styles) => {
    const origins = new Map()
    const duplicates = []
    // Use the browser's normalized selectors and media queries. Only commas
    // outside functions and attribute selectors start another selector.
    function inspect(rules, file, condition = '') {
      for (const rule of rules) {
        if (rule instanceof CSSGroupingRule) {
          inspect(rule.cssRules, file, condition + ' ' + rule.conditionText)
        } else if (rule instanceof CSSStyleRule) {
          let depth = 0, selector = ''
          for (const ch of rule.selectorText + ',') {
            if (ch === '(' || ch === '[') depth++
            if (ch === ')' || ch === ']') depth--
            if (ch !== ',' || depth) {
              selector += ch
              continue
            }
            const key = (condition + ' ' + selector.trim()).trim()
            if (origins.has(key)) duplicates.push([key, origins.get(key), file])
            origins.set(key, file)
            selector = ''
          }
        }
      }
    }
    document.adoptedStyleSheets = styles.map(([file, source]) => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(source)
      inspect(sheet.cssRules, file)
      return sheet
    })
    return duplicates
  }, styles)
  assert.deepEqual(duplicates, [], 'Keep a single rule per selector and media condition')

  // Small charts and the control bar both use "dock". A global width or
  // landscape transform on the HUD must never resize or move the SVG pier.
  await page.evaluate(() => {
    document.body.innerHTML = `
      <main id="game"><div id="controls"><div class="dock"></div></div></main>
      <svg class="miniMap"><rect class="dock" width="12" height="51" transform="translate(7 8)"/></svg>`
  })
  const pier = await page.locator('rect.dock').evaluate((el) => {
    const matrix = new DOMMatrix(getComputedStyle(el).transform)
    return [el.getBBox().width, matrix.e, matrix.f]
  })
  assert.deepEqual(pier, [12, 7, 8])
  assert.ok(await page.locator('#controls .dock').evaluate((el) => el.offsetWidth > 300))
} finally {
  await browser.close()
}
