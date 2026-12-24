import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey, previewSeason, ROUTE } from '../src/season.js'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 }, hasTouch: true })
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(15000)
  const click = (s) => page.locator(s).click()
  const shot = async (name) => {
    if (process.env.SCREENSHOTS) await page.screenshot({
      path: 'build/cup-' + name + '.jpg', quality: 94, animations: 'disabled',
    })
  }
  const now = new Date('2026-02-01T00:00:00Z')
  await page.clock.install({ time: now })
  await page.goto(pathToFileURL('build/debug/' + messages['app.name'].zh + '.html').href + '#lang=zh')
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
    [campaignKey('recess'), { ...previewSeason(ROUTE.length), levels: [3, 3, 3, 3] }])
  await page.reload()
  await click('#worldCup')
  assert.ok((await page.innerText('.cupFog')).includes(messages['stage.sumi.hint'].zh))
  assert.equal(await page.locator('.cupChart [class^="fleet"]').count(), 3)
  await shot('lineup')
  // Centre the spawn jitter for this click only. Aim and charge via native inputs.
  await page.locator('#launchStage').evaluate((button) => button.addEventListener('click', () => {
    const original = Math.random
    Math.random = () => .5
    setTimeout(() => { Math.random = original }, 0)
  }, { capture: true, once: true }))
  await click('#launchStage')
  await page.waitForSelector('#game.naval:not([inert]) #fire:enabled')
  const count = () => page.locator('.label:not([hidden])').count()
  assert.equal(await count(), 3)
  assert.ok(await page.isHidden('#supply'))
  assert.equal(await page.locator('#chartBtn, .rangeCard').count(), 0)
  await shot('opening')
  await click('#scopeBtn')
  await page.waitForFunction((text) => document.getElementById('scopeRange').textContent === text, messages['scope.empty'].zh)
  await shot('scope')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.match(await page.innerText('#scopeSlide'), /10%/)
  for (const [selector, slide] of [['#pushRuler', '20%'], ['#pullRuler', '10%']]) {
    await page.locator(selector).tap()
    await page.waitForSelector('#scopeBtn:enabled')
    assert.ok((await page.innerText('#scopeSlide')).endsWith(slide))
    assert.ok(await page.isVisible('#sight'))
    assert.equal(await page.innerText('#scopeRange'), messages['scope.empty'].zh)
    assert.equal(await page.locator('#chartBtn, .rangeCard').count(), 0)
  }
  await shot('scope-phone')
  await page.setViewportSize({ width: 1360, height: 820 })
  await page.mouse.move(940, 450)
  await page.mouse.down()
  await page.mouse.move(600, 450, { steps: 3 })
  await page.mouse.up()
  await page.waitForFunction(() => document.getElementById('bearingDial').textContent.includes('81.0'))
  await page.clock.pauseAt(new Date(now.getTime() + 60000))
  await page.keyboard.down('Space')
  await page.clock.fastForward(1370)
  await page.keyboard.up('Space')
  await page.clock.resume()
  // A near miss illuminates one flagship for the allied team. The AI gets
  // the next turn while the flare is still active.
  await page.waitForFunction(() => document.querySelectorAll('.label:not([hidden])').length > 3)
  await page.waitForFunction((name) => document.getElementById('turnText').textContent.includes(name),
    messages['country.JP'].zh)
  assert.equal(await count(), 4)
  assert.ok(await page.isHidden('#rangeTools'))
  await shot('contact')
  await click('#pause')
  assert.deepEqual(errors, [])
  console.log('World Cup fog, mobile scope controls, manual illumination and CPU handoff passed.')
} finally {
  await browser.close()
}
