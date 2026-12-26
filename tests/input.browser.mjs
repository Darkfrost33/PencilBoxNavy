// Use real key, pointer and multi-touch events in a fresh offline match.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey, previewSeason } from '../src/season.js'

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', hasTouch: true })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(12000)
  const { keyboard, mouse } = page
  const click = (selector) => page.locator(selector).click()
  const box = (selector) => page.locator(selector).boundingBox()
  const charging = () => page.isVisible('#fire.charging')
  const ready = () => page.waitForSelector('#game:not([inert]) #fire:enabled')
  const start = async (lang) => {
    await page.goto(url + '#lang=' + lang)
    await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
      [campaignKey('recess', false), previewSeason(7)])
    await page.reload()
    await click('#arcade')
    await click('#launchStage')
    await ready()
  }
  const canceled = async (reason) => {
    assert.ok(await page.isVisible('#fire:enabled:not(.charging,.canceling)'), reason)
    assert.ok(await page.isHidden('#power'))
    assert.equal(await page.innerText('#ap'), '60')
    assert.ok(await page.isHidden('#cpuSpeed'))
  }
  const keyboardCancel = async (code = 'Space') => {
    await keyboard.down(code)
    assert.ok(await charging())
    await keyboard.press('Escape')
    await keyboard.up(code)
    await canceled()
  }
  await start('zh')
  await page.focus('#help')
  await keyboard.press('Tab')
  assert.ok(await page.isVisible('#pause:focus'))
  await keyboard.press('Space')
  assert.ok(await page.isVisible('#overlay'))
  await keyboard.press('Escape')
  await click('#view')
  await keyboardCancel()
  assert.equal(await page.getAttribute('#view', 'aria-pressed'), 'true')
  await page.focus('#arc')
  for (const [key, value] of [['ArrowRight', '1'], ['ArrowLeft', '0'], ['ArrowLeft', '-1']]) {
    await keyboard.press(key)
    assert.equal(await page.inputValue('#arc'), value)
  }
  const arc = await box('#arc')
  const mid = [arc.x + arc.width / 2 + 1, arc.y + arc.height / 2]
  await keyboard.press('End')
  await mouse.click(...mid)
  assert.equal(await page.inputValue('#arc'), '0')
  await keyboardCancel()
  await mouse.move(...mid)
  await mouse.down({ button: 'right' })
  await mouse.move(200, 200)
  await mouse.up({ button: 'right' })
  await keyboardCancel()
  await page.focus('#arc')
  await keyboard.press('Tab')
  assert.ok(await page.isVisible('#fire:focus'))
  await keyboardCancel()
  await keyboardCancel('Enter')

  const fire = await box('#fire')
  const center = [fire.x + fire.width / 2, fire.y + fire.height / 2]
  for (const reason of ['outside', 'right', 'Escape', 'blur', 'lost']) {
    await mouse.move(...center)
    await mouse.down()
    assert.ok(await charging())
    if (reason === 'outside') {
      await mouse.move(center[0], fire.y - 5)
      assert.equal(await page.innerText('#fire strong'), messages['hud.release'].zh)
      await mouse.move(center[0], fire.y - 70)
      assert.equal(await page.innerText('#fire strong'), messages['hud.cancelCharge'].zh)
    } else if (reason === 'right') {
      await mouse.down({ button: 'right' })
      await mouse.up({ button: 'right' })
    } else if (reason === 'Escape') await keyboard.press('Escape')
    else if (reason === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    else {
      // Release the actual mouse capture and let Chrome deliver lostpointercapture.
      await mouse.move(center[0] - 1, center[1])
      await page.locator('#fire').evaluate((button) => button.releasePointerCapture(1))
      await mouse.move(center[0] + 1, center[1])
    }
    await mouse.up()
    await canceled(reason)
    assert.equal(await page.getAttribute('#view', 'aria-pressed'), 'true')
  }

  await page.setViewportSize({ width: 844, height: 390 })
  await start('en')
  // The landscape dock scales the button. The visible edges must stay aligned
  // with the original cancel bounds even when the English label changes.
  for (const [width, height] of [[844, 390], [667, 375]]) {
    await page.setViewportSize({ width, height })
    await page.locator('#fire').hover()
    const before = await box('#fire')
    const right = before.x + before.width
    const y = before.y + before.height / 2
    const stable = async () => {
      const current = await box('#fire')
      assert.ok(Math.abs(current.width - before.width) < 1, `Fire width at ${width}px`)
      assert.ok(Math.abs(current.x - before.x) < 1, `Fire position at ${width}px`)
    }
    await mouse.down()
    assert.ok(await charging())
    await stable()
    await mouse.move(right + 8, y)
    assert.ok(await page.isVisible('#fire.charging:not(.canceling)'))
    await mouse.move(right + 12, y)
    assert.ok(await page.isVisible('#fire.canceling'))
    await stable()
    await mouse.up()
    await canceled()
    await stable()
    assert.equal(await page.locator('#fire').evaluate((el) => el.style.width), '')
  }
  await page.setViewportSize({ width: 320, height: 568 })
  const client = await page.context().newCDPSession(page)
  const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
  const r = await box('#fire')
  const finger = { id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 }
  const away = { ...finger, y: r.y - 64 }
  const second = { ...away, id: 2, x: finger.x + 20 }
  await touch('touchStart', finger)
  await touch('touchStart', finger, { ...finger, id: 2, x: finger.x + 20 })
  await touch('touchMove', finger, second)
  await touch('touchEnd', second)
  assert.ok(await charging())
  assert.equal(await page.innerText('#fire strong'), messages['hud.release'].en)
  await touch('touchCancel')
  await canceled()
  await touch('touchStart', finger)
  await touch('touchMove', away)
  await page.waitForSelector('#fire.canceling')
  assert.equal(await page.innerText('#fire strong'), messages['hud.cancelCharge'].en)
  assert.ok(await page.locator('#fire').evaluate((el) => el.scrollWidth <= el.clientWidth))
  if (process.env.SCREENSHOTS) await page.screenshot({ path: 'build/input-cancel.png' })
  await touch('touchEnd')
  await canceled()
  await touch('touchStart', finger)
  await touch('touchMove', away)
  await page.waitForSelector('#fire.canceling')
  await touch('touchMove', finger)
  await page.waitForSelector('#fire.charging:not(.canceling)')
  assert.equal(await page.innerText('#fire strong'), messages['hud.release'].en)
  await touch('touchEnd')
  await page.waitForSelector('#cpuSpeed:visible', { timeout: 30000 })
  assert.deepEqual(errors, [])
  console.log('Keyboard focus, slider, canceled shots and multi-touch release passed.')
} finally {
  await browser.close()
}
