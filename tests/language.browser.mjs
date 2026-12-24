// Run against the actual offline bundle in a fresh Chrome profile.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.on('pageerror', (error) => { errors.push(error.message); console.error(error) })
  page.setDefaultTimeout(10000)
  const click = (id) => page.locator(id).click()
  const ready = (lang) => page.waitForSelector('html[lang="' + lang + '"] #home:not([hidden])')
  const check = async (screen) => {
    const text = await page.evaluate(() => {
      const root = document.body.cloneNode(true)
      root.querySelectorAll('script,#language').forEach((el) => el.remove())
      return root.textContent + [...root.querySelectorAll('*')].map((el) =>
        [el.title, el.ariaLabel, el.alt, el.placeholder].join(' ')).join(' ')
    })
    assert.doesNotMatch(text, /\p{Script=Han}|\{\{|\bundefined\b/u, screen)
    if (process.env.SCREENSHOTS) await page.screenshot({ path: 'build/' + screen + '.png' })
  }
  const checkRules = async (lang) => {
    await click('#rules')
    const spreads = new Set()
    for (;;) {
      const spread = await page.innerText('.spread')
      assert.ok(!spreads.has(spread), 'Next must turn the page')
      spreads.add(spread)
      for (const id of ['international.title', 'international.locked', 'cup.chapter2'])
        assert.ok(!spread.includes(messages[id][lang]), id)
      if (lang === 'en') await check(spreads.size === 1 ? 'rules' : 'rules-' + spreads.size)
      if (await page.textContent('#nextLeaf') === messages['book.close'][lang]) break
      await click('#nextLeaf')
    }
    assert.ok((await page.innerText('.spread')).includes(messages['book.winTip'][lang]))
    await click('#close')
  }
  await page.goto(url)
  await ready('zh-CN')
  assert.equal(await page.title(), messages['app.title'].zh)
  await checkRules('zh')
  await click('#language')
  await ready('en')
  assert.equal(await page.title(), messages['app.title'].en)
  await page.reload()
  await ready('en')
  await check('home')
  await checkRules('en')
  await click('#online')
  await check('room')
  await click('#roomExit')
  await click('#arcade')
  await check('campaign')
  await click('.clubBack')
  await click('#solo')
  await check('pilots')
  await click('#nextStep')
  await check('cases')
  await click('#nextStep')
  await check('ammo')
  await click('#mapPicker')
  await check('maps')
  await click('.atlases .clubBack')
  await click('#nextStep')
  await page.waitForSelector('#intro', { state: 'hidden' })
  await check('match')
  await click('.label[data-pilot="0"] .pilot')
  await check('traits')
  await click('.closeCard')
  await click('#pause')
  await check('pause')
  await page.getByText(messages['menu.home'].en, { exact: true }).click()
  await ready('en')
  await click('#language')
  await ready('zh-CN')
  await click('#solo')
  assert.equal(await page.innerText('#panelTitle'), messages['pick.pilot'].zh)
  assert.equal(await page.isVisible('#reuse'), true)
  const debug = pathToFileURL('build/debug/' + messages['app.name'].zh + '.html').href
  await page.goto(debug + '#lang=en')
  await ready('en')
  await click('#developer')
  await check('console')
  await click('#squadTrial')
  await page.waitForSelector('.label.mine')
  await check('squads')
  const members = [1, 2, 3].flatMap((number) => ['blue', 'red'].map((color) =>
    translate('en', 'hud.member', { number, team: translate('en', 'seat.' + color) })))
  const seats = await page.locator('.label:not([hidden])').evaluateAll((labels) =>
    labels.map((el) => [el.ariaLabel, el.querySelector('.pilot').ariaLabel]))
  assert.equal(seats.length, members.length)
  seats.forEach(([status, pilot], i) => {
    assert.ok(status.startsWith(members[i] + ' '), status)
    assert.ok(pilot.includes(members[i]), pilot)
  })
  await page.keyboard.down('Space')
  await page.waitForSelector('#fire.charging')
  await page.keyboard.up('Space')
  await page.waitForFunction((opponent) => document.getElementById('turnText').textContent.includes(opponent), members[1], { timeout: 25000 })
  await click('#pause')
  await page.getByText(messages['menu.restart'].en, { exact: true }).click()
  await page.waitForSelector('.label.mine')
  assert.equal(await page.locator('#fire').isDisabled(), false)
  await click('#pause')
  await page.getByText(messages['home.developer'].en, { exact: true }).filter({visible:true}).click()
  await click('[data-test-stage="9"]')
  await check('boss')
  await click('#launchStage')
  await page.waitForSelector('#intro', { state: 'hidden' })
  await click('#pause')
  await page.getByText(messages['dev.win'].en, { exact: true }).click()
  await check('victory')
  assert.deepEqual(errors, [])
  console.log('Bilingual UI, offline reload, saved loadout, campaign and team trial passed')
} finally {
  await browser.close()
}
