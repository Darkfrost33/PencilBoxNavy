import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } })
  const issues = []
  page.on('pageerror', (e) => {
    issues.push(e)
    console.error(e)
  })
  page.setDefaultTimeout(4500)
  const start = new Date(2026, 0, 1)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  const frame = (ms) => page.clock.fastForward(ms)
  const click = (s) => page.locator(s).dispatchEvent('click')
  const snap = async (name) => {
    await page.waitForTimeout(220)
    await page.screenshot({ path: 'qa/' + name + '.jpg', quality: 94 })
  }
  await page.goto(pathToFileURL('课桌海战.html').href)
  await frame(70)
  await click('#duo')
  for (let i = 0; i < 5; i++) await click('#nextStep')
  await click('#mapPicker')
  await click('#mapPicker')
  assert.match(await page.innerText('#mapPicker'), /课本防线/)
  await snap('map-selector')
  await click('#nextStep')
  for (let arc of [0, 1]) {
    await click('#intro')
    await frame(100)
    assert.equal(await page.getAttribute('#controls', 'data-map'), '课本防线')
    await page.mouse.click(632.82, 358)
    for (let i = 0; i < 9; i++) await frame(100)
    if (arc === 1) await click('#arc')
    await page.keyboard.down('Space')
    await frame(978)
    await page.keyboard.up('Space')
    for (let i = 0; i < 60; i++) {
      await frame(100)
      if (i === 9 && arc) await snap('over-wall')
      if (await page.locator('#burst').isVisible()) break
    }
    const msg = await page.innerText('#burst')
    console.log(
      'Map, arc, result',
      await page.getAttribute('#controls', 'data-map'),
      await page.innerText('#arc'),
      msg,
    )
    assert.match(msg, arc ? /一击击沉/ : /掩体挡住了/)
    await snap(arc ? 'lob' : 'blocked')
    if (arc === 0) {
      for (let i = 0; i < 14; i++) await frame(100)
      assert.equal(await page.innerText('#turnText'), '红方行动')
      await page.mouse.move(863, 170)
      await page.mouse.down()
      await page.mouse.move(942, 198)
      await page.mouse.up()
      for (let i = 0; i < 5; i++) await frame(100)
      await snap('crimson')
      await click('#pause')
      await page.getByText('重新开始本局').dispatchEvent('click')
    }
  }
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
