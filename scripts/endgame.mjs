import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [power, label, file] of [
    [0.12, '落空', 'miss'],
    [0.56, '擦边', 'graze'],
    [0.67, '命中船身', 'hull'],
    [0.59, '尺子飞出船外', 'out'],
    [0.69, '尺子跌入盒内', 'in'],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1120, height: 700 } })
    const errors = []
    page.on('pageerror', (error) => errors.push(error))
    const start = new Date(2026, 0, 1)
    await page.clock.install({ time: start })
    await page.clock.pauseAt(new Date(+start + 1000))
    await page.goto(pathToFileURL('课桌海战.html').href)
    const frame = (ms) => page.clock.fastForward(ms)
    await frame(48)
    await page.locator('#duo').dispatchEvent('click')
    for (let i = 0; i < 6; i++) await page.locator('#nextStep').dispatchEvent('click')
    await page.locator('#intro').dispatchEvent('click')
    await frame(100)
    const isKill = file === 'in' || file === 'out'
    if (isKill) {
      // Desk position of a point ten world units along the 23° bearing.
      await page.mouse.click(632.82, 358)
      for (let i = 0; i < 12; i++) await frame(100)
    }
    await frame(100)
    const anchors = () =>
      page
        .locator('.label')
        .evaluateAll((items) => items.map((o) => [o.style.left, o.style.top, o.style.opacity]))
    const base = await anchors()
    await page.keyboard.down('Space')
    await frame(Math.round((power * 1320) / 0.85))
    await page.keyboard.up('Space')
    let captured = false,
      capturedAt = -1,
      changed = false
    for (let i = 0; i < 72; i++) {
      await frame(100)
      const still = await anchors()
      if (file === 'miss' || i < 3) assert.deepEqual(still, base)
      // The target badge can be pinned against the pause button. The current
      // player's badge fades once tracking zoom exceeds five percent.
      if (still[0][2] === '0' && base[0][2] === '1') changed = true
      if (isKill && i === 8) assert.ok(changed, 'tracking begins before impact')
      if (isKill && i === 10) await page.screenshot({ path: 'qa/impact-' + file + '.jpg', quality: 92 })
      if (!captured && (await page.locator('#burst').isVisible())) {
        const msg = await page.locator('#burst').textContent()
        console.log(file, i, msg, changed)
        assert.ok(msg.includes(isKill ? '一击击沉' : label))
        await frame(125)
        await new Promise((resolve) => setTimeout(resolve, 500))
        await page.screenshot({ path: 'qa/' + file + '.jpg', quality: 91 })
        captured = true
        capturedAt = i
      }
      if (isKill && capturedAt >= 0 && i === capturedAt + 6)
        await page.screenshot({ path: 'qa/sink-' + file + '.jpg', quality: 94 })
      if (
        (await page.locator('#panelTitle').isVisible()) ||
        (!isKill && (await page.innerText('#turnText')).includes('红方行动'))
      )
        break
    }
    assert.deepEqual(errors, [])
    assert.ok(captured)
    if (!isKill) {
      assert.equal(await page.innerText('#turnText'), '红方行动')
      console.log(label + '，换手通过')
      await page.close()
      continue
    }
    assert.ok(changed)
    assert.equal(await page.locator('#panelTitle').textContent({ timeout: 2000 }), '蓝方获胜！')
    assert.ok((await page.locator('#panel').textContent()).includes(label))
    await frame(250)
    await new Promise((resolve) => setTimeout(resolve, 350))
    await page.screenshot({ path: 'qa/win.jpg', quality: 91 })
    await page.getByText('再来一局').dispatchEvent('click')
    await frame(100)
    assert.equal(await page.locator('#turnText').textContent(), '蓝方行动')
    assert.equal(await page.locator('.red .nameplate b').textContent(), '130 /130')
    console.log(label + '，胜负判定和重开通过')
    await page.close()
  }
} finally {
  await browser.close()
}
