// Run after npm run build and npm run build:dev. Exercise the production campaign and the
// developer's isolated, simulated wins in a throwaway browser profile.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'
import { CLASS } from '../src/roster.js'
import { campaignKey, INTERNATIONAL, ROUTE, STAGES } from '../src/season.js'

const html = (folder) => pathToFileURL('build/' + folder + '/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const key = campaignKey('recess')
const legacy = { cleared: ROUTE.length, levels: [4, 2, 3, 3], trait: 2, hull: 1, ammo: 0 }
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => { errors.push(error.message); console.error(error) })
  page.setDefaultTimeout(10000)
  const click = (selector) => page.locator(selector).dispatchEvent('click')
  const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
  const setSave = async (save) => {
    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [key, save])
    await page.reload()
  }
  const snap = async (name) => {
    if (process.env.SCREENSHOTS) await page.screenshot({ path: 'build/cup-' + name + '.png', animations: 'disabled' })
    assert.ok(await page.locator('#panel').evaluate((p) => p.scrollWidth <= p.clientWidth + 1), name)
  }
  await page.goto(html('web'))
  assert.equal(await page.locator('#developer').count(), 0)
  assert.ok(await page.isDisabled('#worldCup'))
  await click('#arcade')
  assert.ok(await page.isDisabled('#switchChapter'))
  assert.equal(await page.locator('[data-stage]').count(), ROUTE.length)
  await setSave(legacy)
  assert.ok(await page.isEnabled('#worldCup'))
  await click('#worldCup')
  assert.equal(await page.locator('[data-stage]').count(), INTERNATIONAL.length)
  assert.equal(await page.locator('[data-stage]:enabled').count(), 1)
  assert.ok(await page.locator('.rivalKit').evaluate(async (image) => {
    await image.decode()
    return image.naturalWidth > 0
  }))
  assert.deepEqual(await read(), legacy)
  await snap('legacy')
  await click('#switchChapter')
  await click('#albumEnd')
  assert.ok(await page.isVisible('.print img'))
  await snap('class')
  await click('#enterCup')
  await click('#editGear')
  await click('#previousStep')
  assert.ok(await page.isVisible('.rivalKit'))
  await click('#restartRun')
  await click('.clubBack')
  assert.deepEqual(await read(), legacy)
  await click('#launchStage')
  assert.ok((await page.textContent('#intro')).includes(translate('zh', 'country.JP')))
  if (await page.isVisible('#intro')) await click('#intro')
  await click('#pause')
  assert.ok((await page.innerText('.summary')).includes(translate('zh', 'international.stage', { number: 1 })))
  const finished = { ...legacy, international: INTERNATIONAL.length }
  await setSave(finished)
  await click('#worldCup')
  await click('#slot')
  await click('[data-trait="' + INTERNATIONAL.at(-1).pilot + '"]')
  await page.reload()
  await click('#worldCup')
  assert.equal((await read()).ids.trait, 'hank')
  assert.equal(await page.locator('[data-stage]:enabled').count(), INTERNATIONAL.length)
  await snap('complete')
  await click('#albumEnd')
  await snap('album')
  assert.equal(await page.locator('.signatures figure').count(), INTERNATIONAL.length + 1)
  await click('#albumBack')
  await click('#restartRun')
  await click('#restartRun')
  assert.equal((await read()).cleared, 0)
  assert.equal((await read()).international, 0)
  assert.ok(await page.isDisabled('#switchChapter'))

  // Win the last Recess duel, view the original picture, then play through
  // all seven stages in order. Developer results must leave the real save alone.
  await page.goto(html('debug'))
  await setSave(legacy)
  await click('#developer')
  await click(`[data-test-stage="${ROUTE.length - 1}"]`)
  for (let i = ROUTE.length - 1; i < STAGES.length; i++) {
    assert.equal(await page.getAttribute(`[data-stage="${i}"]`, 'aria-pressed'), 'true')
    if (i >= ROUTE.length) {
      const pilot = CLASS[STAGES[i].pilot]
      const rival = await page.innerText('.matchCard')
      assert.ok(rival.includes(translate('zh', 'country.' + pilot.country)))
      assert.ok(rival.includes(translate('zh', 'pilot.' + pilot.id + '.gear')))
      await click('#inspectKit')
      assert.equal(await page.innerText('#gearTitle'), translate('zh', 'pilot.' + pilot.id + '.gear'))
      const viewer = page.locator('#gearViewer canvas')
      assert.ok(await viewer.isVisible())
      if (i === ROUTE.length) {
        const still = await viewer.screenshot()
        await click('#spin')
        assert.ok(!still.equals(await viewer.screenshot()))
        await click('#centerGear')
        await page.keyboard.press('Escape')
      } else await click('#gearViewer div button')
      await viewer.waitFor({ state: 'detached' })
    }
    await click('#launchStage')
    if (await page.isVisible('#intro')) await click('#intro')
    await click('#pause')
    await page.getByText(messages['dev.win'].zh, { exact: true }).dispatchEvent('click')
    await click('#panel .primary')
    if (i === ROUTE.length - 1) await click('#enterCup')
  }
  assert.ok(await page.isVisible('.signatures'))
  assert.deepEqual(await read(), legacy)
  await page.goto(html('web') + '#lang=en')
  await setSave(finished)
  await click('#arcade')
  await click(`[data-stage="${STAGES.length - 2}"]`)
  for (const [width, height] of [[1280, 800], [900, 650], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height })
    await snap('en-' + width)
    assert.doesNotMatch(await page.innerText('#panel'), /\p{Script=Han}|\bundefined\b/u)
  }
  await click('#albumEnd')
  await snap('en-album')
  await click('#albumBack')
  await click('#restartRun')
  await snap('en-confirm')
  await click('#restartRun')
  await snap('en-locked')
  assert.deepEqual(errors, [])
  console.log('International Cup gate, both endings, seven wins, old saves, reset and English layouts passed.')
} finally {
  await browser.close()
}
