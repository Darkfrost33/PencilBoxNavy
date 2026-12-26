import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import { campaignKey } from '../src/season.js'
import samples from './season-samples.json' with { type: 'json' }

const files = unzipSync(await readFile('build/bilibili-toy.zip'))
assert.ok(files['index.html']?.length < 1_000_000, 'Uncompressed Toy entry must be under 1 MB')
const html = Buffer.from(files['index.html']).toString()
const script = '<script src="game.js"></script>'
assert.ok(html.includes(script) && files['game.js']?.length)
assert.ok(!html.includes('data:image/webp;base64,'))

// Restore inline artwork before inserting the script so string literals in
// the game itself are never treated as filenames or replacement patterns.
const names = new Set(['index.html', 'game.js'])
const inline = html.replace(/(?<=["'(])[\w.-]+\.webp(?=["')])/g, name => {
  assert.ok(files[name]?.length, 'Missing Toy image ' + name)
  names.add(name)
  return 'data:image/webp;base64,' + Buffer.from(files[name]).toString('base64')
}).replace(script, () => '<script>' + Buffer.from(files['game.js']).toString().replaceAll('</script', '<\\/script') + '</script>')
assert.deepEqual(Object.keys(files).sort(), [...names].sort())
assert.deepEqual((await readdir('build/toy')).sort(), [...names].sort())
for (const name of names) assert.ok(Buffer.from(files[name]).equals(await readFile('build/toy/' + name)), name)
assert.ok(Buffer.from(inline).equals(await readFile('build/web/' + messages['app.name'].zh + '.html')))
assert.equal(inline.match(/PeerJS|RTCPeerConnection|worldCup|launchLocal|squadTrial|__(?:ENDING|SHOWDOWN(?:_WIDE)?|WORDMARK)__|\/\*JS\*\//i)?.[0], undefined)

// Serve the actual archive under a nested path. Block all other requests so
// a missing image, library or room service cannot be masked by a live network.
const entry = 'https://game.test/toy/example/index.html'
const resources = new Map([...names].map(name => [new URL(name, entry).href, {
  contentType: name === 'index.html' ? 'text/html; charset=utf-8' :
    name === 'game.js' ? 'text/javascript; charset=utf-8' : 'image/webp',
  body: Buffer.from(files[name]),
}]))
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.routeWebSocket('**/*', socket => {
    errors.push(socket.url())
    return socket.close()
  })
  page.setDefaultTimeout(10000)
  await page.route('**/*', route => {
    const resource = resources.get(route.request().url())
    if (resource) return route.fulfill(resource)
    errors.push(route.request().url())
    return route.abort()
  })
  const checkArt = async (scope, wide) => {
    await scope.locator('#home').waitFor()
    for (const selector of ['#home img.coverArt', '#homeLogo img']) {
      const image = scope.locator(selector)
      assert.equal(await image.count(), 1)
      const [url, width, height] = await image.evaluate(async img => {
        await img.decode()
        return [img.currentSrc, img.naturalWidth, img.naturalHeight]
      })
      assert.equal(resources.get(url)?.contentType, 'image/webp')
      assert.ok(height > 0)
      if (selector === '#home img.coverArt' && !wide) assert.equal(width, height)
      else assert.ok(width > height)
    }
    assert.ok(await scope.locator('#homeSound svg').isVisible())
  }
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
  await checkArt(page, true)
  assert.equal(await page.textContent('#turnText'), '')
  assert.equal((await page.innerText('#home .homeContent')).trim(), messages['home.arcade'].zh)
  await page.click('#arcade')
  await page.waitForSelector('.starter')
  await page.keyboard.press('Escape')
  await checkHome()
  assert.deepEqual(await page.locator('#home button').evaluateAll(nodes => nodes.map(n => n.id).sort()),
    ['arcade', 'homeSound', 'language'])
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
    if (!i) {
      await page.click('#help')
      await page.waitForSelector('.spread')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#overlay', { state: 'hidden' })
    }
    await page.click('#pause')
    await page.locator('#panel').getByText(messages['menu.home'].zh, { exact: true }).click()
    await checkHome()
  }

  // An embedded game may have no storage access. It must still be playable.
  await page.setViewportSize({ width: 390, height: 680 })
  await page.setContent(`<body style="margin:0"><iframe sandbox="allow-scripts" src="${entry}"
    style="border:none;width:100vw;height:100vh"></iframe></body>`)
  const game = page.frameLocator('iframe')
  await checkArt(game, false)
  await game.locator('#arcade').click()
  assert.equal(await game.locator('.clubHeading span').innerText(), messages['club.local'].zh)
  assert.equal(await game.locator('[data-stage]:enabled').count(), 1)
  await game.locator('#launchStage').click()
  await game.locator('#coachPoint').waitFor()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
