// Run after npm run build and npm run build:dev. Exercise the production campaign and the
// developer's isolated, simulated wins in a throwaway browser profile.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'
import { CLASS } from '../src/roster.js'
import { SHIPS } from '../src/naval.js'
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
  const click = (selector) => page.locator(selector).click()
  const skipIntro = async () => {
    if (await page.isVisible('#intro')) await page.locator('#intro').dispatchEvent('click')
    await page.waitForSelector('#game:not([inert])')
  }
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
  assert.equal(await page.innerText('.chapterStamp'), messages['cup.chapter1'].zh)
  assert.ok(await page.isDisabled('#switchChapter'))
  assert.equal(await page.locator('[data-stage]').count(), ROUTE.length)
  await setSave(legacy)
  assert.ok(await page.isEnabled('#worldCup'))
  await click('#arcade')
  assert.equal(await page.locator('[data-stage]').count(), ROUTE.length)
  await click('.clubBack')
  await click('#worldCup')
  assert.equal(await page.innerText('.chapterStamp'), messages['cup.chapter2'].zh)
  assert.equal(await page.locator('[data-stage]').count(), INTERNATIONAL.length)
  assert.equal(await page.locator('[data-stage]:enabled').count(), 1)
  assert.equal(await page.locator('.cupCrew').count(), 3)
  assert.equal(await page.locator('.cupFoes > div').count(), 3)
  assert.equal(await page.locator('.cupChart [class^="fleet"]').count(), 3)
  assert.equal(await page.locator('[data-pilot-role="main"]').count(), 0)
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
  assert.ok(await page.locator('[data-ship]').count() >= 2)
  await click('#previousStep')
  await click('#slot')
  assert.equal(await page.locator('[data-trait]').count(), ROUTE.length + 1)
  assert.equal(await page.getAttribute('[data-trait="-1"]', 'aria-pressed'), 'true')
  await click('.clubBack')
  assert.ok(await page.isVisible('.rivalKit'))
  await click('#restartRun')
  await click('.clubBack')
  assert.deepEqual(await read(), legacy)
  await click('#launchStage')
  assert.ok((await page.textContent('#intro')).includes(translate('zh', 'country.JP')))
  await skipIntro()
  await click('#pause')
  assert.ok((await page.innerText('.summary')).includes(translate('zh', 'international.stage', { number: 1 })))
  assert.equal(await page.locator('#panel').getByText(messages['local.adjust'].zh, { exact: true }).count(), 0)

  // The world fleet and skill are separate choices. Only upgrade points are shared.
  const finished = { ...legacy, international: INTERNATIONAL.length }
  await setSave(finished)
  await click('#worldCup')
  const loadout = {}
  for (const role of ['main', 'scout', 'support']) {
    await click(`[data-ship-role="${role}"]`)
    assert.equal(await page.locator('[data-ship]').count(), SHIPS.filter((s) => s.role === role).length)
    const other = page.locator('[data-ship][aria-pressed="false"]').first()
    loadout[role] = await other.getAttribute('data-ship')
    await other.click()
  }
  const students = ROUTE.map((s) => s.pilot).filter((id) => CLASS[id].division !== 'staff')
  for (const role of ['scout', 'support']) {
    await click(`[data-pilot-role="${role}"]`)
    const slots = await page.locator('[data-teammate]').evaluateAll((rows) => rows.map((r) => +r.dataset.teammate))
    assert.deepEqual(slots, students)
    assert.equal(await page.locator('[data-teammate]:disabled').count(), 1)
    const other = page.locator('[data-teammate]:enabled[aria-pressed="false"]').first()
    loadout[role + 'Pilot'] = CLASS[Number(await other.getAttribute('data-teammate'))].id
    await other.click()
  }
  assert.notEqual(loadout.scoutPilot, loadout.supportPilot)
  await click('[data-minus="0"]')
  await click('[data-plus="1"]')
  assert.deepEqual((await read()).levels, [3, 3, 3, 3])
  await click('#slot')
  loadout.trait = CLASS[INTERNATIONAL.at(-1).pilot].id
  await click('[data-trait="' + INTERNATIONAL.at(-1).pilot + '"]')
  await page.reload()
  await click('#arcade')
  assert.equal(await page.locator('.rank i.on').count(), ROUTE.length)
  await click('#slot')
  assert.equal(await page.getAttribute(`[data-trait="${legacy.trait}"]`, 'aria-pressed'), 'true')
  await click('[data-trait="-1"]')
  await click('.clubBack')
  await click('#worldCup')
  assert.equal((await read()).ids.trait, -1)
  assert.deepEqual((await read()).ids.cup, loadout)
  assert.ok((await page.innerText('#slot')).includes(CLASS[INTERNATIONAL.at(-1).pilot].trait))
  for (const role of ['main', 'scout', 'support']) {
    const ship = SHIPS.find((item) => item.id === loadout[role])
    assert.ok((await page.innerText(`[data-ship-role="${role}"]`)).includes(ship.name))
  }
  assert.equal(await page.getAttribute('[data-stage][aria-pressed="true"]', 'data-stage'), String(STAGES.length - 1))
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
  assert.equal((await read()).cup, undefined)
  assert.equal((await read()).ids.cup, undefined)
  assert.ok(await page.isDisabled('#switchChapter'))
  await click('.clubBack')
  assert.ok(await page.isDisabled('#worldCup'))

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
      for (const role of ['main', 'scout', 'support'])
        assert.ok(rival.includes(SHIPS.find((ship) => ship.id === STAGES[i][role]).name))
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
    await skipIntro()
    await click('#pause')
    await page.getByText(messages['dev.win'].zh, { exact: true }).click()
    assert.ok((await page.innerText('.reward')).includes(CLASS[STAGES[i].pilot].trait))
    await click('#panel .primary')
    if (i === ROUTE.length - 1) await click('#enterCup')
  }
  assert.ok(await page.isVisible('.signatures'))
  assert.deepEqual(await read(), legacy)
  await page.goto(html('web') + '#lang=en')
  await setSave(finished)
  await click('#worldCup')
  await click(`[data-stage="${STAGES.length - 2}"]`)
  for (const [width, height] of [[1280, 800], [900, 650], [844, 390], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height })
    await snap('en-' + width)
    assert.doesNotMatch(await page.innerText('#panel'), /\p{Script=Han}|\bundefined\b/u)
  }
  await click('[data-ship-role="support"]')
  await snap('en-support')
  assert.doesNotMatch(await page.innerText('#panel'), /\p{Script=Han}|\bundefined\b/u)
  await click('#previousStep')
  await click('#albumEnd')
  await snap('en-album')
  await click('#albumBack')
  await click('#restartRun')
  await snap('en-confirm')
  await click('#restartRun')
  await snap('en-locked')
  assert.deepEqual(errors, [])
  console.log('Cup gate, team and ship picks, shared points, skill slots, 3D viewer, seven wins and English layouts passed.')
} finally {
  await browser.close()
}
