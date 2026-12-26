// The departure lesson and final twin-gun encounter correspond to the
// reference layouts in docs/harbor.jpg and docs/twin.jpg.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { translate } from '../src/i18n.js'
import { campaignKey, rookie, ROUTE } from '../src/season.js'

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, reducedMotion: 'reduce', hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Let the resize event reach the WebGL renderer before measuring DOM anchors.
  const frame = () => page.evaluate(() =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const checkPlates = async (count, screen) => {
    const plates = page.locator('#labels .label:visible')
    assert.equal(await plates.count(), count, screen)
    const issues = await plates.evaluateAll((labels) => {
      const problems = []
      const large = innerWidth >= 1200 && innerHeight >= 600
      const minFace = large ? (labels.length === 2 ? 56 : 48) : 40
      const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      for (const label of labels) {
        const button = label.querySelector(':scope > button.pilot')
        const meter = label.querySelector('.hp[role="meter"]')
        const energy = label.querySelector('.domainMeter[role="meter"]')
        const face = button.querySelector('.face')
        if (label.children.length !== 4 || !label.querySelector(':scope > .skillPop'))
          problems.push('extra text beside the portrait')
        // The face is zoomed and cropped by the button. Check the visible area of both.
        const a = button.getBoundingClientRect(), b = face.getBoundingClientRect()
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (!visible(face) || getComputedStyle(face).backgroundImage === 'none' || Math.min(width, height) < minFace)
          problems.push('portrait ' + width + ' × ' + height)
        if (!button.contains(document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2)))
          problems.push('portrait covered')
        const bar = meter.getBoundingClientRect()
        // The portrait rises above the paper, but its lower edge and the
        // whole rail must share one backing in both horizontal and stacked layouts.
        const box = label.getBoundingClientRect(), paper = getComputedStyle(label, '::before')
        const paperTop = box.bottom - parseFloat(paper.height)
        const inside = (r) => r.left >= box.left - .5 && r.right <= box.right + .5 &&
          r.top >= box.top - .5 && r.bottom <= box.bottom + .5
        if (paper.content === 'none' || paper.display === 'none' || paper.visibility !== 'visible' ||
            !+paper.opacity || paper.backgroundImage === 'none' || Math.abs(parseFloat(paper.width) - box.width) > .5 ||
            !inside(a) || !inside(bar) || !(a.bottom > paperTop && bar.top >= paperTop))
          problems.push('detached backing ' + label.ariaLabel)
        const fill = meter.querySelector('div').getBoundingClientRect()
        if (Math.abs(fill.width - meter.clientWidth) > 1 || fill.height < 1)
          problems.push('incomplete HP fill ' + label.ariaLabel)
        const rail = energy.getBoundingClientRect()
        if (!visible(energy) || !inside(rail) || rail.top < bar.bottom + 1 ||
            Math.abs(rail.left - bar.left) > .5 || Math.abs(rail.width - bar.width) > .5 ||
            rail.height < 5 || rail.height > bar.height / 2 || energy.innerText)
          problems.push('misaligned domain meter ' + label.ariaLabel)
        if (!energy.ariaLabel || energy.ariaValueNow !== '0' || energy.ariaValueMin !== '0' ||
            energy.ariaValueMax !== '100' || energy.firstElementChild.offsetWidth)
          problems.push('domain meter must start empty ' + label.ariaLabel)
        const shield = label.querySelector(':scope > span.shieldBuff[aria-hidden="true"]')
        const shielded = label.classList.contains('shielded')
        if (label.querySelector('.barrier') || !shield || shield.hidden === shielded || visible(shield) !== shielded)
          problems.push('shield visibility ' + label.ariaLabel)
        else if (shielded) {
          const icon = shield.querySelector('svg'), number = shield.querySelector('b')
          const badge = shield.getBoundingClientRect()
          if (!icon || !visible(icon) || !icon.getBoundingClientRect().width || !number || !visible(number) ||
              !/^×[1-4]$/.test(number.innerText) || !label.ariaLabel.includes(number.innerText))
            problems.push('shield icon or count ' + label.ariaLabel)
          const overlaps = (r) => badge.left < r.right && badge.right > r.left && badge.top < r.bottom && badge.bottom > r.top
          if (!inside(badge) || badge.width >= bar.width || badge.height >= a.height ||
              overlaps(a) || overlaps(bar) || overlaps(rail))
            problems.push('shield too large, clipped or covering HP ' + label.ariaLabel)
        }
        const max = Number(meter.ariaValueMax)
        const segments = Math.round(max / 10)
        const ticks = getComputedStyle(meter, '::after')
        if (!visible(meter) || bar.width < (labels.length === 2 ? 80 : 60) || bar.height < 12)
          problems.push('bar ' + bar.width + ' × ' + bar.height)
        if (!(max > 0) || +meter.ariaValueNow !== max || !meter.ariaLabel ||
            +getComputedStyle(meter).getPropertyValue('--segments') !== segments ||
            ticks.backgroundImage === 'none' || !(Math.abs(parseFloat(ticks.backgroundSize) - 100 / segments) < .01))
          problems.push('meter ' + label.ariaLabel)
      }
      return problems
    })
    assert.deepEqual(issues, [], screen)
  }
  const check = () => page.evaluate(() => {
    const rect = (s) => document.querySelector(s).getBoundingClientRect()
    const problems = []
    const boxes = ['.turn', 'header nav', '.dock', '#view', '.label.team0', '.label.team1']
    if (innerWidth > 690 && innerHeight > 500) {
      boxes.push('header .logo')
      const middle = rect('.turn')
      if (Math.abs(middle.left + middle.width / 2 - innerWidth / 2) > 1) problems.push('turn not centered')
      if (rect('header .logo').left >= middle.left || rect('header nav').left < middle.right)
        problems.push('header order')
      if (![...document.querySelectorAll('.number span')].every((el) => el.offsetWidth)) problems.push('stars')
      if (rect('#view').left < rect('.dock').right) problems.push('view position')
    }
    if (!document.querySelector('#harbor').hidden) boxes.push('#harbor', '#coach', '#coachPoint')
    for (const [i, s] of boxes.entries()) {
      const a = rect(s)
      if (!a.width || a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight)
        problems.push(s + ' outside screen')
      for (const other of boxes.slice(0, i)) {
        const b = rect(other)
        if (a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left)
          problems.push(s + ' over ' + other)
      }
    }
    if (innerWidth >= 550) {
      const order = ['.energy', '#undo', '#ammo', '#rig', '#fire'].map(rect)
      if (order.some((r, i) => i && (r.left < order[i - 1].right || r.top >= order[i - 1].bottom)))
        problems.push('control strip order')
    }
    return problems
  })
  for (const lang of ['zh', 'en']) {
    const checkCard = async (pilot, hp) => {
      const dialog = page.getByRole('dialog', { name: pilot, exact: true })
      assert.ok(await dialog.isVisible(), pilot)
      assert.equal(await dialog.locator('#traitName').innerText(), pilot)
      const durability = messages['stat.hp'][lang] + ' ' + hp + ' / ' + hp
      assert.ok(await dialog.getByText(durability, { exact: true }).isVisible(), durability)
      assert.ok((await dialog.ariaSnapshot()).includes(durability), durability)
    }
    await page.goto(url + '#lang=' + lang)
    const last = ROUTE.length - 1
    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
      [campaignKey('recess', false), { ...rookie(), cleared: last }])
    for (const [stage, w, h] of [[0, 1300, 800], [last, 1200, 760]]) {
      await page.setViewportSize({ width: w, height: h })
      await page.reload()
      await frame()
      await page.click('#arcade')
      await page.click(`[data-stage="${stage}"]`)
      await page.click('#launchStage')
      await page.click('#intro')
      await frame()
      const portrait = page.locator('.label.team0 .pilot')
      const before = await portrait.boundingBox()
      await page.click('#view')
      await frame()
      const after = await portrait.boundingBox()
      assert.ok(Math.hypot(before.x - after.x, before.y - after.y) > 8, 'portrait follows the boat')
      await page.click('#view')
      const sizes = [[w, h], [1024, 625], [960, 540], [691, 501], [320, 568], [390, 844], [568, 320], [667, 375], [844, 390]]
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        await frame()
        const screen = `${lang} stage ${stage} at ${width}×${height}`
        await checkPlates(2, screen)
        assert.deepEqual(await check(), [], screen)
      }
      await portrait.click()
      assert.ok(await page.isVisible('#traits[open]'))
      await checkCard(messages['pilot.captain.name'][lang], 100)
      await page.keyboard.press('Escape')
      if (stage === last) {
        await page.setViewportSize({ width: 320, height: 568 })
        await frame()
        const rival = page.locator('.label.team1')
        const side = messages['seat.red'][lang], pilot = messages['pilot.yan.name'][lang]
        const health = translate(lang, 'hud.health', {
          side, boat: messages['hull.twins.name'][lang], hp: 153, max: 153,
          status: [translate(lang, 'hud.shields', { count: 2 }), messages['boss.stay.name'][lang]].join(' · '),
        })
        assert.ok(await rival.and(page.getByRole('group', { name: health, exact: true })).isVisible(), health)
        assert.equal(await rival.locator('.shieldBuff:visible b').innerText(), '×2')
        await rival.getByRole('button', { name: translate(lang, 'hud.pilot', { side, pilot }), exact: true }).tap()
        await checkCard(pilot, 153)
        const shields = translate(lang, 'trait.shields', { count: 2 })
        assert.ok(await page.locator('#traits .currentStatus').filter({ hasText: shields }).isVisible())
        await page.keyboard.press('Escape')
      }
    }
    await page.reload()
    await page.click('#arcade')
    await page.click('[data-stage="8"]')
    await page.click('#launchStage')
    await page.click('#intro')
    for (const [width, height] of [[1300, 800], [320, 568], [390, 844], [568, 320], [667, 375]]) {
      await page.setViewportSize({ width, height })
      await frame()
      await checkPlates(4, `${lang} four-way at ${width}×${height}`)
    }
    const energy = page.locator('.label.team0 .domainMeter')
    assert.equal(await energy.getAttribute('aria-label'), messages['hud.domainEnergy'][lang])
    await page.keyboard.press('Space')
    await page.waitForFunction(() => +document.querySelector('.label.team0 .domainMeter').ariaValueNow > 0)
    assert.ok(await energy.evaluate(meter => {
      const fraction = meter.ariaValueNow / meter.ariaValueMax
      return fraction < 1 && Math.abs(meter.clientWidth * fraction - meter.firstElementChild.offsetWidth) < 1
    }), 'the rail shows the fraction earned on a shot')
  }
  assert.deepEqual(errors, [])
  console.log('Bilingual battle layout, attached portraits and control order passed.')
} finally {
  await browser.close()
}
