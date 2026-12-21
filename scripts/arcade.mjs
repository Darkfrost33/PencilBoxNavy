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
  page.setDefaultTimeout(4000)
  const start = new Date(2026, 0, 1)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  const frame = (ms) => page.clock.fastForward(ms)
  const click = (s) => page.locator(s).dispatchEvent('click')
  const snap = async (name) => {
    await page.waitForTimeout(300)
    await page.screenshot({ path: 'qa/' + name + '.jpg', quality: 92 })
  }
  const load = async () => {
    await page.goto(pathToFileURL('课桌海战.html').href)
    await frame(60)
    await click('#arcade')
  }
  const fight = async () => {
    await click('#launchStage')
    await click('#intro')
    await frame(100)
  }
  await load()
  assert.equal(await page.locator('[data-stage]').count(), 12)
  assert.equal(await page.locator('[data-stage]:disabled').count(), 11)
  assert.ok(await page.locator('#slot').isDisabled())
  await snap('rookie')
  await fight()
  await page.mouse.click(638.44, 362.41)
  for (let i = 0; i < 7; i++) await frame(100)
  await page.keyboard.down('Space')
  await frame(779)
  await page.keyboard.up('Space')
  for (let i = 0; i < 68; i++) {
    await frame(100)
    if (await page.locator('#panelTitle').isVisible()) break
  }
  console.log('Battle result', await page.innerText('#panel'))
  await snap('reward')
  assert.match(await page.innerText('.reward'), /弹珠大王|擦边好手/)
  assert.equal(await page.locator('.defeat .face').getAttribute('style'), '--col:1;--row:2')
  await click('#panel .primary')
  await click('[data-plus="0"]')
  await click('#slot')
  await click('[data-trait="9"]')
  await click('[data-kit="ammo"]')
  await snap('second')
  await load()
  assert.match(await page.innerText('#slot'), /擦边好手/)
  assert.equal(await page.locator('.rank .on').count(), 1)
  await fight()
  assert.equal(await page.innerText('.label:not(.red) .nameplate b'), '106 /106')
  assert.equal(await page.getAttribute('#ammo', 'data-type'), '1')
  console.log('Stage one victory, reaction CG, upgrade, equipped perk and saved run passed')
  // Exercise every selectable stage with a legitimate completed save fixture in this disposable profile.
  await page.evaluate(() =>
    localStorage.setItem(
      'pencilbox.arcade.v1',
      JSON.stringify({ cleared: 12, levels: [2, 4, 2, 4], trait: 2, hull: 0, ammo: 0 }),
    ),
  )
  await load()
  await click('#slot')
  assert.equal(await page.locator('[data-trait]').count(), 13)
  await snap('library')
  await click('[data-trait="11"]')
  await snap('complete')
  for (const [level, type] of [
    [2, 1],
    [4, 2],
    [6, 3],
    [8, 0],
    [10, 1],
    [11, 3],
  ]) {
    await load()
    await click('[data-stage="' + level + '"]')
    for (
      let j = 0;
      j < 4 && !(await page.innerText('[data-kit="hull"]')).includes(['飞星', '烈日', '飞鱼', '双子'][type]);
      j++
    )
      await click('[data-kit="hull"]')
    await fight()
    await snap('level' + level)
    const area = await page.locator('.label:not(.red)').boundingBox()
    const x = area.x + area.width / 2,
      y = area.y + area.height + 62
    let found = false,
      grab
    for (let dy = 0; dy < 170 && !found; dy += 20)
      for (let dx = -30; dx <= 40; dx += 35) {
        await page.mouse.move(x + dx, y + dy)
        if (
          (await page.locator('#objectHint').isVisible()) &&
          (await page.innerText('#objectHint')) === '移动笔盒'
        ) {
          found = true
          grab = [x + dx, y + dy]
          break
        }
      }
    assert.ok(found, 'box hit test for ' + level)
    await page.mouse.down()
    await page.mouse.move(grab[0] + (level === 11 ? 20 : 64), grab[1] - 23)
    await frame(70)
    await snap('motion' + type)
    if (await page.locator('#dragCost').evaluate((el) => el.classList.contains('denied'))) {
      await page.mouse.up()
      assert.equal(await page.innerText('#ap'), '6')
      await page.mouse.move(...grab)
      await page.mouse.down()
      await page.mouse.move(grab[0] + 9, grab[1] + 47)
      await frame(75)
    }
    assert.equal(await page.locator('#dragCost').evaluate((el) => el.classList.contains('denied')), false)
    await page.mouse.up()
    await frame(106)
    await snap('foam' + type)
    for (let i = 0; i < 4; i++) await frame(95)
    await snap('ship' + type)
    assert.equal(await page.innerText('#fire strong'), '航行中')
    console.log('Stage', level + 1, 'ship', type)
  }
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [800, 510],
  ]) {
    await page.setViewportSize({ width, height })
    await load()
    await snap('club' + width)
    assert.ok(
      await page
        .locator('#panel')
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth),
    )
    await fight()
    await snap('map' + width)
  }
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
