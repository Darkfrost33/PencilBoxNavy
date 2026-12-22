import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 } })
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
  await page.goto(pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href + '#lang=zh')
  await page.evaluate(() => localStorage.setItem('pencilbox.arcade.v1', JSON.stringify({
    cleared: 12, hull: 0, ammo: 0, levels: [3, 3, 3, 3], trait: -1,
  })))
  await page.reload()
  await click('#worldCup')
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
  await shot('opening')
  await click('#chartBtn')
  assert.equal(await page.innerText('.rangeCard .selected th'), '10%')
  assert.equal(await page.locator('.rangeCard .selected td').count(), 6)
  assert.equal(await page.innerText('.rangeCard .selected td:nth-child(6)'), '8.3')
  await shot('chart')
  await page.keyboard.press('Escape')
  await click('#scopeBtn')
  await page.waitForFunction((text) => document.getElementById('scopeRange').textContent === text, messages['scope.empty'].zh)
  await shot('scope')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('#pushRuler')
  await click('#chartBtn')
  assert.equal(await page.innerText('.rangeCard .selected th'), '20%')
  assert.ok(await page.locator('.rangeCard').evaluate((n) => n.scrollWidth === n.clientWidth))
  await shot('chart-phone')
  await click('#close')
  assert.ok(await page.isVisible('#sight'))
  await click('#pullRuler')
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
  assert.ok(await page.isHidden('#chartBtn'))
  await shot('contact')
  await click('#pause')
  assert.deepEqual(errors, [])
  console.log('World Cup fog, mobile range card, scope, manual illumination and CPU handoff passed.')
} finally {
  await browser.close()
}
