// Run after both builds. Keep the school edition and the two-chapter
// developer campaign in the same throwaway profile to check save isolation.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'
import { AMMO, CLASS } from '../src/roster.js'
import { FLEET } from '../src/fleet.js'
import { makeRoom } from '../src/local-room.js'
import { SHIPS } from '../src/naval.js'
import { campaignKey, INTERNATIONAL, rookie, ROUTE, STAGES } from '../src/season.js'

const html = (folder) => pathToFileURL('build/' + folder + '/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const releaseKey = campaignKey('recess', false)
const debugKey = campaignKey('recess')
const legacy = { cleared: ROUTE.length, levels: [4, 2, 3, 3], trait: 2, hull: 1, ammo: 0 }
const finished = { ...legacy, international: INTERNATIONAL.length }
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
  let key = releaseKey
  const read = (storageKey = key) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
  const closeRestart = () => page.locator('#restartDialog').waitFor({ state: 'detached' })
  const doubleRestart = async () => {
    const before = await read()
    await page.locator('#restartRun').dblclick()
    assert.ok(await page.isVisible('#restartDialog[open]'))
    assert.ok(await page.locator('#keepProgress:focus').count())
    assert.deepEqual(await read(), before)
    const trigger = await page.locator('#restartRun').boundingBox()
    const erase = await page.locator('#eraseProgress').boundingBox()
    assert.ok(trigger.y >= erase.y + erase.height || trigger.x + trigger.width <= erase.x ||
      trigger.x >= erase.x + erase.width, 'erase cannot sit on top of restart')
  }
  const setSave = async (save, storageKey = key) => {
    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [storageKey, save])
    await page.reload()
  }
  const schoolOnly = async () => {
    assert.equal(await page.locator('#developer, #worldCup, #switchChapter, .chapterStamp, #enterCup').count(), 0)
    const copy = await page.locator('#home, #panel').evaluateAll((roots) => roots.map((root) =>
      root.textContent + [...root.querySelectorAll('[title], [aria-label]')].map((el) =>
        [el.title, el.ariaLabel].join(' ')).join(' ')).join(' '))
    for (const id of ['international.title', 'international.erase', 'cup.chapter2', 'cup.skillHint', 'cup.upgrades'])
      for (const value of Object.values(messages[id])) assert.ok(!copy.includes(value), id)
  }
  const snap = async (name) => {
    if (process.env.SCREENSHOTS) await page.screenshot({ path: 'build/cup-' + name + '.png', animations: 'disabled' })
    assert.ok(await page.locator('#panel').evaluate((p) => p.scrollWidth <= p.clientWidth + 1), name)
  }
  await page.goto(html('web'))
  await setSave(finished, debugKey)
  await schoolOnly()
  await click('#arcade')
  await schoolOnly()
  assert.equal(await page.locator('[data-stage]').count(), ROUTE.length)
  assert.equal(await page.locator('[data-stage]:enabled').count(), 1)
  // After the first win the hull is the only editable step. Canceling a
  // draft on an earlier stage must preserve both the save and that selection.
  const fish = FLEET.findIndex((h) => h.id === 'fish')
  const clay = AMMO.findIndex((a) => a.id === 'clay')
  await setSave({ ...rookie(), cleared: 1 })
  await click('#arcade')
  await click('[data-stage="0"]')
  const original = await read()
  await click('#editGear')
  assert.deepEqual(errors, [])
  assert.equal(await page.locator('[data-option]').count(), 2)
  await click(`[data-option="${fish}"]`)
  await click('#previousStep')
  assert.equal(await page.getAttribute('[data-stage="0"]', 'aria-pressed'), 'true')
  assert.deepEqual(await read(), original)
  await click('#editGear')
  assert.equal(await page.getAttribute(`[data-option="${original.hull}"]`, 'aria-pressed'), 'true')
  await click(`[data-option="${fish}"]`)
  await click('#nextStep')
  assert.equal((await read()).ids.hull, 'fish')
  assert.equal((await read()).ids.ammo, 'cube')
  const firstWin = await read()
  await doubleRestart()
  assert.equal(await page.innerText('#restartTitle'), messages['club.erase'].zh)
  await page.keyboard.press('Escape')
  await closeRestart()
  assert.equal(await page.getAttribute('[data-stage="0"]', 'aria-pressed'), 'true')
  assert.ok(await page.locator('#restartRun:focus').count())
  assert.deepEqual(await read(), firstWin)
  await page.reload()
  assert.deepEqual(await read(), firstWin)

  // All school stages can be replayed after graduation, and the same
  // single campaign is shown on the skill, album and reset screens.
  for (const lang of ['zh', 'en']) {
    await page.goto(html('web') + '#lang=' + lang)
    await setSave(legacy)
    await schoolOnly()
    await click('#arcade')
    await schoolOnly()
    assert.equal(await page.innerText('#panelTitle'), messages['club.won'][lang])
    assert.equal(await page.locator('[data-stage]:enabled').count(), ROUTE.length)
    await click('#slot')
    await schoolOnly()
    assert.equal(await page.locator('[data-trait]').count(), ROUTE.length + 1)
    await click('.clubBack')
    await click('#albumEnd')
    await schoolOnly()
    assert.ok(await page.isVisible('.print img'))
    await click('#albumBack')
    await doubleRestart()
    await schoolOnly()
    assert.equal(await page.innerText('#restartTitle'), messages['club.erase'][lang])
    assert.equal(await page.textContent('#restartNote'),
      translate(lang, 'club.eraseNote', { count: ROUTE.length, total: ROUTE.length }))
    await click('#keepProgress')
    await closeRestart()
    assert.deepEqual(await read(), legacy)
    assert.deepEqual(await read(debugKey), finished)
  }

  key = debugKey
  await page.goto(html('debug') + '#lang=zh')
  await setSave(rookie())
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
  await doubleRestart()
  assert.equal(await page.innerText('#restartTitle'), messages['international.erase'].zh)
  await click('#keepProgress')
  await closeRestart()
  assert.deepEqual(await read(), legacy)
  await click('#launchStage')
  assert.ok((await page.textContent('#intro')).includes(translate('zh', 'country.JP')))
  await skipIntro()
  await click('#pause')
  assert.ok((await page.innerText('.summary')).includes(translate('zh', 'international.stage', { number: 1 })))
  assert.equal(await page.locator('#panel').getByText(messages['local.adjust'].zh, { exact: true }).count(), 0)

  // The world fleet and skill are separate choices. Only upgrade points are shared.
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
  // A complete school loadout persists independently of the World Cup fleet.
  await click('[data-stage="2"]')
  await click('#editGear')
  await click(`[data-option="${fish}"]`)
  await click('#nextStep')
  await click(`[data-option="${clay}"]`)
  await click('#nextStep')
  assert.equal(await page.getAttribute('[data-stage="2"]', 'aria-pressed'), 'true')
  assert.equal((await read()).ids.hull, 'fish')
  assert.equal((await read()).ids.ammo, 'clay')
  await page.reload()
  await click('#arcade')
  assert.equal(await page.innerText('#editGear span'), FLEET[fish].name + ' · ' + AMMO[clay].name)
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
  const room = makeRoom('2v2')
  await page.evaluate((room) => localStorage.setItem('pencilbox.local-room.v1', JSON.stringify(room)), room)
  await doubleRestart()
  await click('#eraseProgress')
  await closeRestart()
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('pencilbox.local-room.v1'))), room)
  assert.deepEqual((await read()).ids.stages, [])
  assert.equal((await read()).cupUnlocked, false)
  assert.equal((await read()).cup, undefined)
  assert.equal((await read()).ids.cup, undefined)
  assert.ok(await page.isDisabled('#switchChapter'))
  await click('.clubBack')
  assert.ok(await page.isDisabled('#worldCup'))

  // Win the last Recess duel, view the original picture, then play through
  // all seven stages in order. Developer results must leave the real save alone.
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
    if (i === ROUTE.length - 1)
      assert.ok((await page.innerText('.reward')).includes(messages['international.unlock'].zh))
    await click('#panel .primary')
    if (i === ROUTE.length - 1) await click('#enterCup')
  }
  assert.ok(await page.isVisible('.signatures'))
  assert.deepEqual(await read(), legacy)
  await page.goto(html('debug') + '#lang=en')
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
  await doubleRestart()
  await snap('en-confirm')
  assert.doesNotMatch(await page.innerText('#restartDialog'), /\p{Script=Han}|\bundefined\b/u)
  assert.ok(await page.locator('#restartDialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await page.keyboard.press('Enter')
  await closeRestart()
  assert.deepEqual(await read(), finished)
  await page.reload()
  assert.deepEqual(await read(), finished)
  await click('#worldCup')
  await click('#restartRun')
  await click('#eraseProgress')
  await closeRestart()
  await snap('en-locked')
  await page.reload()
  assert.deepEqual((await read()).ids.stages, [])
  assert.ok(await page.isDisabled('#worldCup'))
  await page.goto(html('web'))
  assert.deepEqual(await read(releaseKey), legacy)
  await schoolOnly()
  assert.deepEqual(errors, [])
  console.log('Release graduation, save isolation, debug Cup gate, loadouts, 3D viewer, seven wins and English layouts passed.')
} finally {
  await browser.close()
}
