// Compare the shipped simulation at the same seed and display cadence.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function open(lang, width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    let seed = 42
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  })
  const start = Date.UTC(2026, 1, 1)
  await page.clock.install({ time: new Date(start) })
  await page.clock.pauseAt(new Date(start + 1000))
  await page.goto(url + '#lang=' + lang)
  const frame = () => page.clock.fastForward(100)
  const click = (selector) => page.locator(selector).click()
  await frame()
  await click('#custom')
  return { page, frame, click }
}

async function round(fast) {
  const { page, frame, click } = await open('zh', 800, 450)
  await click('#launchLocal')
  await click('#intro')
  await frame()
  assert.ok(await page.isHidden('#cpuSpeed'))
  await page.keyboard.down('Space')
  await page.clock.fastForward(200)
  await page.keyboard.up('Space')

  const turns = []
  let start, end
  for (let i = 1; i <= 500; i++) {
    await frame()
    const state = await page.evaluate(() => ({
      title: document.querySelector('#turnText').textContent,
      human: !document.querySelector('#fire').disabled,
      cpu: !!document.querySelector('.label.current.cpu'),
      ap: document.querySelector('#ap').textContent,
      // The accessible description includes the current shield, debuffs and other effects.
      fleet: [...document.querySelectorAll('.label:not([hidden])')].map((o) => {
        const meter = o.querySelector('[role="meter"]')
        return [meter.ariaValueNow, meter.ariaValueMax, o.ariaLabel]
      }),
    }))
    if (state.title !== turns.at(-1)?.title) turns.push(state)
    if (state.human) {
      end = i
      break
    }
    if (!start && state.cpu) {
      start = i
      assert.ok(await page.isDisabled('#fire'))
      assert.equal(await page.innerText('#cpuSpeed b'), '1×')
      if (fast) {
        await click('#cpuSpeed')
        assert.equal(await page.innerText('#cpuSpeed b'), '3×')
      }
    }
  }
  assert.ok(start && end && turns.some((state) => state.title.includes('2/2')))
  assert.ok(await page.isHidden('#cpuSpeed'))
  await page.keyboard.down('Space')
  await page.clock.fastForward(760)
  const charge = await page.locator('#tip').evaluate((o) => parseFloat(o.style.bottom))
  assert.ok(Math.abs(charge - 50) < 0.1)
  await page.keyboard.up('Space')
  for (let i = 0; i < 100 && await page.isHidden('#cpuSpeed'); i++) await frame()
  assert.equal(await page.innerText('#cpuSpeed b'), fast ? '3×' : '1×')
  await page.close()
  return { turns, frames: end - start }
}

try {
  const normal = await round(false)
  const fast = await round(true)
  assert.deepEqual(fast.turns, normal.turns)
  assert.equal(fast.frames, Math.ceil(normal.frames / 3))

  const { page, frame, click } = await open('en', 320, 568)
  await click('[data-format="1v1"]')
  await page.selectOption('[data-seat="0"] [data-controller]', 'cpu')
  await click('#launchLocal')
  await click('#intro')
  await frame()
  const speed = page.locator('#cpuSpeed')
  assert.equal(await page.innerText('#cpuSpeed strong'), messages['local.spectate'].en)
  assert.ok(await speed.evaluate((o) => o.scrollWidth <= o.clientWidth && o.scrollHeight <= o.clientHeight))
  await speed.press('Enter')
  assert.equal(await speed.getAttribute('aria-pressed'), 'true')
  await speed.press('Space')
  assert.equal(await speed.getAttribute('aria-pressed'), 'false')
  await click('#cpuSpeed')
  await click('#pause')
  const frozen = await page.innerText('#turnText')
  for (let i = 0; i < 30; i++) await frame()
  assert.equal(await page.innerText('#turnText'), frozen)
  await page.keyboard.press('Escape')
  assert.equal(await page.innerText('#cpuSpeed b'), '3×')
  for (let i = 0; i < 600 && await page.isHidden('.scoreSheet'); i++) await frame()
  assert.ok(await page.isVisible('.scoreSheet'))
  assert.ok(await speed.isHidden())
  await page.locator('#panel').getByText(messages['menu.home'].en, { exact: true }).click()
  await click('#custom')
  await click('#launchLocal')
  await click('#intro')
  assert.equal(await page.innerText('#cpuSpeed b'), '1×')
  assert.deepEqual(errors, [])
  console.log('CPU pace passed:', normal.frames, '→', fast.frames, 'frames with identical turns and battle states')
} finally {
  await browser.close()
}
