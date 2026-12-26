// Play the first campaign match using only the controls in the release bundle.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import messages from '../scripts/localization.mjs'
import { campaignKey, ROUTE } from '../src/season.js'

// Fit two separated, parallel strokes across most of the shot. Their slope
// depends on the camera, and a projectile may obscure the middle of one.
function hasSpeedLines(rgb, width, height) {
  const white = (x, y) => rgb[3 * (y * width + x)] > 120
  const span = Math.round(width * .65)
  const starts = []
  for (const x of [0, width - 1])
    for (let y = 0; y < height; y++) if (white(x, y)) starts.push([x, y])
  for (let rise = 1 - height; rise < height; rise++) {
    let first
    for (const [x, y] of starts) {
      const direction = x ? -1 : 1
      if (!white(x + direction * span, y + direction * rise)) continue
      let hits = 0
      for (let i = 1; i < 24; i++) {
        const u = x + direction * Math.round(span * i / 24)
        const v = y + direction * Math.round(rise * i / 24)
        if (white(u, v) || white(u, v - 1) || white(u, v + 1)) hits++
      }
      if (hits < 21) continue
      const intercept = y - rise * x / span
      first ??= intercept
      if (Math.abs(intercept - first) > height * .04) return true
    }
  }
  return false
}

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const click = (selector) => page.locator(selector).click()
  const frame = async (count = 1) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(100)
  }
  const center = async (selector) => {
    const r = await page.locator(selector).boundingBox()
    return [r.x + r.width / 2, r.y + r.height / 2]
  }
  const depart = async () => {
    const destination = await center('#harbor')
    await page.mouse.move(...await center('#coachPoint'))
    await page.mouse.down()
    await page.mouse.move(...destination, { steps: 5 })
    await page.mouse.up()
    await frame(16)
    assert.ok(await page.isEnabled('#fire'))
    assert.ok(await page.isHidden('#harbor'))
  }
  const winDock = async (expectImpact) => {
    await depart()
    assert.match(await page.innerText('#lessonText'), /65%/)
    await page.keyboard.down('Space')
    await page.clock.fastForward(988)
    assert.equal(await page.innerText('#powerNote'), '65%')
    assert.ok(await page.isHidden('#lastMark'))
    await page.keyboard.up('Space')
    let contact = false
    for (let n = 0; n < 60 && await page.isHidden('.reward'); n++) {
      await frame()
      assert.ok(await page.isHidden('#sea.impactFrame'))
      if (contact || !await page.isVisible('.label .hp[aria-valuenow="0"]')) continue
      contact = true
      await page.clock.fastForward(40)
      assert.ok(await page.isHidden('#sea.impactFrame'))
      await page.clock.fastForward(40)
      assert.equal(await page.isVisible('#sea.impactFrame'), expectImpact)
      if (!expectImpact) continue
      // A screenshot includes the HUD. A canvas-only check would miss a
      // misplaced overlay, and a pure black frame must not pass either.
      const { data: rgb, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      let black = 0, white = 0, colour = 0
      for (let i = 0; i < rgb.length; i += 3) {
        const [r, g, b] = [rgb[i], rgb[i + 1], rgb[i + 2]]
        if (Math.max(r, g, b) < 15) black++
        if (Math.min(r, g, b) > 240) white++
        if (Math.max(r, g, b) - Math.min(r, g, b) > 8) colour++
      }
      const pixels = rgb.length / 3
      assert.ok(black > pixels * .85 && white > pixels * .025 && colour < pixels * .001)
      assert.ok(hasSpeedLines(rgb, info.width, info.height), 'Expected long parallel strokes from the screen edges')
      await page.clock.fastForward(65)
      assert.ok(await page.isVisible('#sea.impactFrame'))
      await page.clock.fastForward(25)
      assert.ok(await page.isHidden('#sea.impactFrame'))
    }
    assert.ok(contact)
    assert.ok(await page.isVisible('.reward'))
  }
  const viewport = async (width, height, hint) => {
    await page.setViewportSize({ width, height })
    // The native resize event can arrive after the mocked frame clock.
    // Wait for the WebGL surface before measuring the projected drag targets.
    await page.locator(`#sea[width="${width}"][height="${height}"]`).waitFor()
    await frame(6)
    const problems = await page.evaluate((hint) => {
      const box = (s) => document.querySelector(s).getBoundingClientRect()
      const problems = []
      const note = box(hint)
      const nav = box('header nav')
      if (!note.width || note.left < -1 || note.right > innerWidth + 1 || note.bottom > box('.dock').top + 1)
        problems.push(hint)
      for (const label of document.querySelectorAll('.label:not([hidden])')) {
        const bar = label.querySelector('.hp').getBoundingClientRect()
        const bounds = label.getBoundingClientRect()
        if (bar.left < bounds.left - 1 || bar.right > bounds.right + 1) problems.push(label.innerText)
        if (bounds.top < nav.bottom && bounds.bottom > nav.top && bounds.right > nav.left && bounds.left < nav.right)
          problems.push('nameplate over navigation')
      }
      return problems
    }, hint)
    assert.deepEqual(problems, [], width + ' × ' + height + ' ' + problems.join(', '))
  }
  const start = Date.UTC(2026, 0, 1)
  await page.clock.install({ time: new Date(start) })
  await page.clock.pauseAt(new Date(start + 1000))
  await page.goto(url + '#lang=zh')
  await frame()
  await click('#arcade')
  assert.equal(await page.locator('[data-stage]:enabled').count(), 1)
  await click('#launchStage')
  await click('#intro')
  await viewport(667, 375, '#coach')
  await viewport(390, 844, '#coach')
  assert.ok(await page.isDisabled('#fire'))
  await depart()
  await click('#undo')
  await frame(6)
  assert.ok(await page.isDisabled('#fire'))
  assert.equal(await page.innerText('#ap'), '60')
  await viewport(1280, 720, '#coach')
  await winDock(false)
  const key = campaignKey('recess', false)
  const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
  const firstWin = await read()
  assert.deepEqual(firstWin.ids.stages, ['dock'])
  await click('#panel .primary')
  await click('[data-plus="0"]')
  await click('#slot')
  const earned = page.locator('[data-trait]:not([data-trait="-1"])')
  const trait = await earned.getAttribute('data-trait')
  await earned.click()
  await page.reload()
  await frame()
  await click('#arcade')
  assert.equal(await page.locator('[data-stage]:enabled').count(), 2)
  assert.equal(await page.locator('.rank .on').count(), 1)
  await click('#slot')
  assert.equal(await page.getAttribute(`[data-trait="${trait}"]`, 'aria-pressed'), 'true')

  // A save with a gap in the schedule lets us earn the final reward with
  // the same deterministic shot, through the normal release victory screen.
  firstWin.ids.stages = ROUTE.filter((stage) => stage.id !== 'dock').map((stage) => stage.id)
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [key, firstWin])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.reload()
  await frame()
  await click('#arcade')
  await click('#launchStage')
  await click('#intro')
  await viewport(1280, 720, '#coach')
  await winDock(true)
  const completed = await read()
  assert.deepEqual(completed.ids.stages, ROUTE.map((stage) => stage.id))
  assert.equal(completed.cupUnlocked, false)
  assert.equal(await page.innerText('#panelTitle'), messages['result.graduate'].zh)
  await click('#panel .primary')
  assert.ok(await page.isVisible('.print img'))
  assert.equal(await page.locator('#enterCup').count(), 0)
  await click('#albumBack')
  assert.equal(await page.innerText('#panelTitle'), messages['club.won'].zh)
  assert.equal(await page.locator('#switchChapter').count(), 0)

  await page.goto(url + '#lang=en')
  await page.reload()
  await frame()
  await click('#arcade')
  await click('[data-stage="8"]')
  await click('#launchStage')
  await click('#intro')
  for (const [w, h] of [[320, 568], [390, 844], [667, 375], [844, 390]]) {
    await viewport(w, h, '#notice')
    assert.ok(await page.isVisible('#notice.show'))
  }
  assert.deepEqual(errors, [])
  console.log('Dock, undo, first and final rewards, graduation, loadout persistence and compact battle HUD passed.')
} finally {
  await browser.close()
}
