// Check hit areas as well as visibility. A covered button can be "visible" to
// Playwright, and click() by itself may scroll a missing action back on screen.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey, previewSeason, ROUTE } from '../src/season.js'

const url = (folder, lang) => pathToFileURL('build/' + folder + '/' + messages['app.name'].zh + '.html').href + '#lang=' + lang
const menuSizes = [[1366, 768], [320, 480], [568, 320], [390, 844], [667, 375], [768, 960], [960, 960]]
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const lang of ['zh', 'en']) {
    const page = await browser.newPage({ viewport: { width: 667, height: 375 }, hasTouch: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(10000)
    const tap = (selector) => page.locator(selector).tap()
    const check = async (name, actions, surface = '#panel') => {
      const problems = await page.locator(surface).evaluate(async (panel, actions) => {
        await Promise.all(panel.getAnimations().map((animation) => animation.finished))
        const issues = []
        if (panel.scrollWidth > panel.clientWidth + 1) issues.push('horizontal scroll')
        if (panel.id === 'home') {
          // Let <picture> switch sources after a rotation before decoding the current frame.
          await new Promise(requestAnimationFrame)
          const art = panel.querySelector('.coverArt img')
          const logo = panel.querySelector('#homeLogo img')
          await Promise.all([art.decode(), logo.decode()])
          const portrait = innerWidth / innerHeight <= .8
          if (portrait ? art.naturalHeight <= art.naturalWidth : art.naturalWidth <= art.naturalHeight)
            issues.push('wrong cover orientation')
          if (!logo.naturalWidth || !logo.naturalHeight) issues.push('missing wordmark')
          const english = document.documentElement.lang === 'en'
          if (!!logo.offsetWidth === english || !!panel.querySelector('#homeLogo span').offsetWidth !== english)
            issues.push('wrong title language')
          // Square screens fade out below the desk. All editions must fill the top and sides.
          const edge = art.getBoundingClientRect()
          if (getComputedStyle(art).objectFit !== 'cover' || Math.abs(edge.left) > 1 ||
            Math.abs(edge.right - innerWidth) > 1 || Math.abs(edge.top) > 1 ||
            edge.bottom < innerHeight * .5 || ((portrait || innerWidth / innerHeight > 1.4) && edge.bottom < innerHeight - 1))
            issues.push('cover leaves a gap')
          for (const layer of [art, art.parentElement]) {
            const css = getComputedStyle(layer)
            if (css.rotate !== 'none' || css.transform !== 'none') issues.push('tilted cover')
          }
        }
        for (const selector of actions) {
          const button = panel.querySelector(selector)
          const rect = button.getBoundingClientRect()
          if (panel.id === 'home' && (button.scrollWidth > button.clientWidth + 1 ||
              button.scrollHeight > button.clientHeight + 1)) issues.push(selector + ' text overflow')
          for (const fraction of [.2, .5, .8]) {
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height * fraction)
            if (!button.contains(hit)) issues.push(selector + ' covered at ' + fraction)
          }
        }
        return issues
      }, actions)
      const id = [lang, page.viewportSize().width, name].join('-')
      if (process.env.SCREENSHOTS) await page.screenshot({ path: 'build/layout-' + id + '.png' })
      assert.deepEqual(problems, [], id)
    }
    await page.goto(url('web', lang))
    await tap('#arcade')
    assert.equal(await page.locator('#switchChapter, .chapterStamp').count(), 0)
    for (const width of [667, 844]) {
      await page.setViewportSize({ width, height: width === 667 ? 375 : 390 })
      await check('briefing', ['.clubBack', '#launchStage', '.firstPrize', '.tactic'])
    }
    await tap('.clubBack')
    await page.setViewportSize({ width: 390, height: 844 })
    const loadLastStage = async (development) => {
      await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
        [campaignKey('recess', development), previewSeason(ROUTE.length - 1)])
      await page.reload()
    }
    await loadLastStage(false)
    await tap('#arcade')
    await tap('#editGear')
    const footer = ['#previousStep', '#nextStep']
    await page.setViewportSize({ width: 320, height: 568 })
    await check('hulls', [...footer, '.finishes button:last-child', '.finishes select', '.skills'])
    await page.locator('.finishes button:first-child').focus()
    await page.keyboard.press('Tab')
    assert.ok(await page.locator('.finishes select:focus-visible').count())
    const skin = await page.inputValue('.finishes select')
    await tap('.finishes button:last-child')
    assert.notEqual(await page.inputValue('.finishes select'), skin)
    await tap('.finishes button:first-child')
    assert.equal(await page.inputValue('.finishes select'), skin)
    await tap('#nextStep')
    await check('ammo', footer)
    await tap('#nextStep')
    await tap('.clubBack')
    const menuButtons = ['#arcade', '#rules', '#language', '#homeSound']
    const absent = '#worldCup, #custom, #solo, #duo, #online, #mapPicker, #enterCup, #lobby'
    assert.equal(await page.locator(absent + ', #developer').count(), 0)
    assert.equal(await page.getAttribute('#homeLogo', 'aria-label'), messages['app.name'][lang])
    for (const [width, height] of menuSizes) {
      await page.setViewportSize({ width, height })
      await check('menu', menuButtons, '#home')
      if (height < 375 || width === 320) continue
      await tap('#arcade')
      await page.locator('#slot').focus()
      await page.keyboard.press('Tab')
      assert.ok(await page.locator('#editGear:focus-visible').count())
      await check('gear', ['#editGear', '#launchStage', '.clubBack'])
      await tap('.clubBack')
    }
    await page.goto(url('debug', lang))
    await loadLastStage(true)
    assert.equal(await page.locator(absent).count(), 0)
    for (const [width, height] of menuSizes) {
      await page.setViewportSize({ width, height })
      await check('debug-menu', [...menuButtons, '#developer'], '#home')
      const dev = await page.locator('#developer').boundingBox()
      for (const selector of ['#language', '.mast']) {
        const other = await page.locator(selector).boundingBox()
        assert.ok(dev.x + dev.width <= other.x || other.x + other.width <= dev.x ||
          dev.y + dev.height <= other.y || other.y + other.height <= dev.y,
        'Developer button overlaps ' + selector + ' at ' + width)
      }
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Bilingual campaign and loadout controls passed on portrait and landscape screens')
} finally {
  await browser.close()
}
