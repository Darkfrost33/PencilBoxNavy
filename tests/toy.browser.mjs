import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey } from '../src/season.js'
import samples from './season-samples.json' with { type: 'json' }

const files = unzipSync(await readFile('build/bilibili-toy.zip'))
assert.deepEqual(Object.keys(files), ['index.html'])
const html = Buffer.from(files['index.html'])
assert.ok(html.equals(await readFile('build/toy/index.html')))
assert.ok(html.equals(await readFile('build/web/' + messages['app.name'].zh + '.html')))
assert.equal(html.toString().match(/PeerJS|RTCPeerConnection|worldCup|launchLocal|squadTrial|__(?:ENDING|SHOWDOWN|WORDMARK)__|\/\*JS\*\//i)?.[0], undefined)

// Serve the actual archive under a nested path. Block all other requests so
// a missing image, library or room service cannot be masked by a live network.
const entry = 'https://game.test/toy/example/index.html'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('websocket', socket => errors.push(socket.url()))
  page.setDefaultTimeout(10000)
  await page.route('**/*', route => {
    if (route.request().url() === entry) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    errors.push(route.request().url())
    return route.abort()
  })
  await page.goto(entry)
  const key = campaignKey('recess', false)
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  const checkHome = async () => {
    assert.ok(await page.locator('#game').evaluate(game => game.hidden))
    assert.ok(await page.locator('#home').evaluate(home => !home.hidden && !home.inert))
    assert.ok(await page.isHidden('#overlay'))
  }
  assert.equal(await read(), null)
  assert.equal(await page.title(), messages['app.title'].zh)
  await checkHome()
  const cover = page.locator('#home img.coverArt')
  assert.equal(await cover.count(), 1)
  assert.ok(await cover.evaluate(async img => {
    await img.decode()
    return img.currentSrc.startsWith('data:image/') && img.naturalWidth > 0 && img.naturalWidth === img.naturalHeight
  }))
  assert.equal(await page.textContent('#turnText'), '')
  await page.click('#rules')
  await page.waitForSelector('.spread')
  await page.keyboard.press('Escape')
  await checkHome()
  await page.click('#arcade')
  await page.waitForSelector('.starter')
  await page.keyboard.press('Escape')
  await checkHome()
  assert.deepEqual(await page.locator('#home button').evaluateAll(nodes => nodes.map(n => n.id).sort()),
    ['arcade', 'homeSound', 'language', 'rules'])
  await page.click('#homeSound')
  assert.equal(await page.getAttribute('#homeSound', 'aria-label'), messages['home.unmute'].zh)
  await page.evaluate(([key, profile]) => localStorage.setItem(key, JSON.stringify(profile)), [key, samples.equipped])
  await page.reload()
  await page.click('#arcade')
  await page.click('#editGear')
  assert.equal(await page.locator('.pick[aria-pressed=true]').getAttribute('data-option'), '3')
  await page.click('[data-option="0"]')
  await page.click('#nextStep')
  await page.click('[data-option="0"]')
  assert.deepEqual(await read(), samples.equipped)
  await page.click('#nextStep')
  const saved = await read()
  assert.deepEqual(saved.ids, { ...samples.equipped.ids, hull: 'star', ammo: 'cube' })
  await page.reload()
  await page.click('#arcade')
  await page.click('#restartRun')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#restartDialog', { state: 'detached' })
  assert.deepEqual(await read(), saved)
  await page.click('#restartRun')
  await page.click('#eraseProgress')
  await page.waitForSelector('.starter')
  assert.deepEqual(await read(), samples.newGame)

  // Closing the match must leave the cover usable and the next launch playable.
  for (let i = 0; i < 2; i++) {
    if (i) await page.click('#arcade')
    await page.click('#launchStage')
    await page.click('#intro')
    await page.waitForSelector('#coachPoint')
    assert.ok(await page.isHidden('#home'))
    await page.click('#pause')
    await page.locator('#panel').getByText(messages['menu.home'].zh, { exact: true }).click()
    await checkHome()
  }

  // An embedded game may have no storage access. It must still be playable.
  await page.setViewportSize({ width: 390, height: 680 })
  await page.setContent(`<body style="margin:0"><iframe sandbox="allow-scripts" src="${entry}"
    style="border:none;width:100vw;height:100vh"></iframe></body>`)
  const game = page.frameLocator('iframe')
  await game.locator('#arcade').click()
  assert.equal(await game.locator('.clubHeading span').innerText(), messages['club.local'].zh)
  assert.equal(await game.locator('[data-stage]:enabled').count(), 1)
  await game.locator('#launchStage').click()
  await game.locator('#coachPoint').waitFor()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
