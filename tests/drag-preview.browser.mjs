import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'
import { campaignKey, rookie } from '../src/season.js'

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const lang of ['zh', 'en']) {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(12000)
    const click = (s) => page.locator(s).click()
    const center = async (s) => {
      const target = page.locator(s)
      await target.waitFor({ state: 'visible' })
      const r = await target.boundingBox()
      return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]
    }
    const preview = async (name, start, end, denied = false) => {
      const before = await page.innerText('#ap')
      await page.mouse.move(...start)
      await page.mouse.down()
      await page.mouse.move(...end)
      const text = await page.innerText('#dragCost')
      assert.equal(await page.innerText('#ap'), before)
      assert.equal(await page.isVisible('#cancelTip'), !denied)
      assert.ok(await page.locator('#gestureHint').evaluate(async (hint) => {
        // Nameplates relocate on the next render after a drag.
        await new Promise(requestAnimationFrame)
        const r = hint.getBoundingClientRect()
        const clear = [...document.querySelectorAll('.label:not([hidden])')].every((plate) => {
          const b = plate.getBoundingClientRect()
          return b.bottom <= r.top || b.top >= r.bottom || b.left >= r.right || b.right <= r.left
        })
        return clear && r.left >= 0 && r.right <= innerWidth && r.top >= 0 &&
          r.bottom <= document.querySelector('.dock').getBoundingClientRect().top &&
          hint.scrollWidth <= hint.clientWidth + 1
      }), text)
      if (process.env.SCREENSHOTS) await page.screenshot({ path: 'build/drag-' + lang + '-' + name + '.png' })
      return text
    }
    const launch = async () => {
      await click('#arcade')
      await click('#launchStage')
      await page.waitForSelector('#game:not([inert]) #coachPoint')
    }
    await page.goto(url + '#lang=' + lang)
    await launch()
    const from = await center('#coachPoint')
    const invalid = await preview('denied', from, [314, 6], true)
    assert.ok(invalid.includes(messages['drag.invalid'][lang]))
    assert.match(invalid, /\d+.*60/)
    await page.mouse.up()
    assert.equal(await page.innerText('#ap'), '60')
    const depart = await preview('dock', from, await center('#harbor'))
    assert.ok(depart.includes(messages['drag.depart'][lang]))
    assert.match(depart, /\d+ mm/)
    await page.mouse.up()
    await page.waitForSelector('#fire:enabled')
    const left = Number(await page.innerText('#ap'))
    assert.ok(depart.includes(translate(lang, 'drag.cost', { cost: 60 - left, left })))

    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
      [campaignKey('recess', false), { ...rookie(), cleared: 2 }])
    await page.reload()
    await launch()
    const ruler = await center('#coachPoint')
    assert.match(await preview('ruler', ruler, ruler.map((n) => n + 40)), /\d+%/)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.match(await preview('turn', [160, 227], [314, 566]), /\d+\.\d+°/)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.equal(await page.innerText('#ap'), '60')
    await page.setViewportSize({ width: 1280, height: 720 })
    assert.match(await preview('desktop', [640, 280], [720, 330]), /\d+\.\d+°/)
    await page.mouse.up()
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Bilingual drag budgets, dock, ruler and edge placement passed.')
} finally {
  await browser.close()
}
