// Run against the actual offline bundle in a fresh Chrome profile.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey, previewSeason } from '../src/season.js'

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
    await click('#help')
    const spreads = new Set()
    for (;;) {
      const spread = await page.innerText('.spread')
      assert.ok(!spreads.has(spread), 'Next must turn the page')
      spreads.add(spread)
      if (lang === 'en') await check(spreads.size === 1 ? 'rules' : 'rules-' + spreads.size)
      if (await page.textContent('#nextLeaf') === messages['book.close'][lang]) break
      await click('#nextLeaf')
    }
    const domainPages = ['domain.expand', 'book.domainTip', 'domain.clash', 'book.clashTip']
    assert.ok([...spreads].some(spread => domainPages.every(key => spread.includes(messages[key][lang]))))
    assert.ok((await page.innerText('.spread')).includes(messages['book.winTip'][lang]))
    await click('#close')
  }
  await page.goto(url)
  await ready('zh-CN')
  assert.equal(await page.title(), messages['app.title'].zh)
  await click('#arcade')
  await click('#launchStage')
  assert.equal(await page.textContent('#intro .ringing'), messages['intro.fight'].zh)
  await click('#intro')
  await checkRules('zh')
  await click('#pause')
  await page.getByText(messages['menu.home'].zh, { exact: true }).click()
  await ready('zh-CN')
  await click('#language')
  await ready('en')
  assert.equal(await page.title(), messages['app.title'].en)
  await page.reload()
  await ready('en')
  await check('home')
  assert.equal(await page.textContent('#arcade'), messages['home.arcade'].en)
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
    [campaignKey('recess', false), previewSeason(7)])
  await page.reload()
  await click('#arcade')
  await check('campaign')
  await click('#editGear')
  await check('cases')
  await click('#nextStep')
  await check('ammo')
  await click('#nextStep')
  await click('#launchStage')
  await page.waitForSelector('#intro', { state: 'hidden' })
  await check('match')
  await checkRules('en')
  await click('.label.team0 .pilot')
  await check('traits')
  await click('.closeCard')
  await click('#pause')
  await check('pause')
  await page.getByText(messages['menu.home'].en, { exact: true }).click()
  await ready('en')
  await click('#language')
  await ready('zh-CN')
  await click('#arcade')
  assert.equal(await page.getAttribute('[data-stage="7"]', 'aria-pressed'), 'true')
  const debug = pathToFileURL('build/debug/' + messages['app.name'].zh + '.html').href
  await page.goto(debug + '#lang=en')
  await ready('en')
  await click('#developer')
  await check('console')
  assert.equal(await page.locator('[data-test-stage]').count(), 12)
  assert.equal(await page.locator('#squadTrial, #worldCup, #online').count(), 0)
  await click('[data-test-stage="9"]')
  await check('boss')
  await click('#launchStage')
  assert.equal(await page.textContent('#intro .ringing'), messages['intro.fight'].en)
  await page.waitForSelector('#intro', { state: 'hidden' })
  await click('#pause')
  await page.getByText(messages['dev.win'].en, { exact: true }).click()
  await check('victory')
  assert.deepEqual(errors, [])
  console.log('Bilingual UI, offline reload, saved loadout, campaign and developer tools passed')
} finally {
  await browser.close()
}
