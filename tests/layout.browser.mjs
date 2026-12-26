// Check hit areas as well as visibility. A covered button can be "visible" to
// Playwright, and click() by itself may scroll a missing action back on screen.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey, previewSeason, ROUTE } from '../src/season.js'

const url = (folder, lang) => pathToFileURL('build/' + folder + '/' + messages['app.name'].zh + '.html').href + '#lang=' + lang
const menuSizes = [[1366, 768], [320, 480], [568, 320], [390, 844], [667, 375], [768, 960], [960, 960], [1024, 768], [844, 390]]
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
          const art = panel.querySelector('img.coverArt')
          const logo = panel.querySelector('#homeLogo img')
          // A viewport resize can replace picture's selected source on the next frame.
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          await Promise.all([art.decode(), logo.decode()])
          if (!logo.naturalWidth || !logo.naturalHeight) issues.push('missing wordmark')
          const english = document.documentElement.lang === 'en'
          if (!!logo.offsetWidth === english || !!panel.querySelector('#homeLogo span').offsetWidth !== english)
            issues.push('wrong title language')
          const css = getComputedStyle(art)
          const edge = art.getBoundingClientRect()
          const wide = matchMedia('(min-aspect-ratio: 9/10)').matches
          if (css.objectFit !== 'cover' || Math.abs(art.naturalWidth / art.naturalHeight - (wide ? 16 / 9 : 1)) > .01)
            issues.push('wrong cover composition')
          const onScreen = rect => rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.top >= -1 &&
            rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1
          if (!onScreen(edge) || css.visibility !== 'visible' || Number(css.opacity) === 0)
            issues.push('cover hidden')
          // Project the eyes and hand signs from each drawing through object-fit.
          const points = wide ? [[.19, .46], [.32, .38], [.645, .188], [.69, .24], [.71, .39]]
            : [[.26, .62], [.46, .54], [.655, .178], [.66, .21], [.62, .39]]
          const scale = Math.max(edge.width / art.naturalWidth, edge.height / art.naturalHeight)
          const [ax, ay] = css.objectPosition.split(' ').map(value => parseFloat(value) / 100)
          const visible = points.map(([u, v]) => ({
            x: edge.left + edge.width * ax + (u - ax) * art.naturalWidth * scale,
            y: edge.top + edge.height * ay + (v - ay) * art.naturalHeight * scale,
          }))
          const inside = rect => ({ x, y }) => x > rect.left && x < rect.right && y > rect.top && y < rect.bottom
          // Hit testing includes the slanted clipping edges of the illustration.
          art.style.pointerEvents = 'auto'
          if (!visible.every(({ x, y }) => document.elementsFromPoint(x, y).includes(art))) issues.push('character cropped')
          art.style.removeProperty('pointer-events')
          for (const selector of ['#homeLogo', '#arcade']) {
            const rect = panel.querySelector(selector).getBoundingClientRect()
            if (!onScreen(rect)) issues.push(selector + ' off screen')
            if (Math.abs(rect.left + rect.width / 2 - innerWidth / 2) > 1) issues.push(selector + ' off centre')
            if (visible.some(inside(rect))) issues.push(selector + ' obscures a character')
          }
          const title = panel.querySelector('#homeLogo').getBoundingClientRect()
          const tools = panel.querySelector('.homeTools').getBoundingClientRect()
          const action = panel.querySelector('#arcade').getBoundingClientRect()
          if (title.bottom > innerHeight / 3) issues.push('title below the top third')
          if (title.right > tools.left && title.top < tools.bottom) issues.push('title overlaps tools')
          if (title.bottom >= action.top) issues.push('title overlaps action')
          if (action.top < innerHeight * 2 / 3) issues.push('action above the bottom third')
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
    const menuButtons = ['#arcade', '#language', '#homeSound']
    const absent = '#worldCup, #custom, #solo, #duo, #online, #mapPicker, #enterCup, #lobby, #rules, #home .ribbon'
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
      for (const selector of ['#language', '#homeLogo']) {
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
