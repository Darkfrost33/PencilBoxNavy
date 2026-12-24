// Exercise two copies of the actual bundle without connecting to the public
// lobby. Only signalling and ICE configuration change. Chrome still creates
// the WebRTC data channel that carries gear, actions and authoritative results.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--allow-loopback-in-peer-connection',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
const peers = new Map()
const errors = []
async function player(language, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(15000)
  await page.addInitScript(() => {
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(config) { super({ ...config, iceServers: [] }) }
    }
  })
  await page.route(/^https?:/, (route) => route.fulfill({
    body: 'guest-' + language, headers: { 'Access-Control-Allow-Origin': '*' },
  }))
  await page.routeWebSocket(/.*/, (socket) => {
    const src = new URL(socket.url()).searchParams.get('id')
    peers.set(src, socket)
    socket.onMessage((data) => {
      const m = JSON.parse(data)
      // Both peers are here. Don't depend on multicast name resolution
      // between isolated browser profiles or on access to a LAN.
      if (m.type === 'CANDIDATE') {
        const ice = m.payload.candidate
        ice.candidate = ice.candidate.replace(/[a-z0-9-]+\.local/ig, '127.0.0.1')
      }
      if (m.dst) peers.get(m.dst)?.send(JSON.stringify({ ...m, src }))
    })
    socket.send(JSON.stringify({ type: 'OPEN' }))
  })
  await page.goto(url + '#lang=' + language)
  await page.click('#online')
  return page
}
try {
  const host = await player('zh', 1120, 700)
  const guest = await player('en', 390, 844)
  await host.click('#host')
  await host.waitForSelector('#roomStart:disabled')
  await guest.fill('#roomInput', await host.innerText('#roomNumber'))
  await guest.click('#join')
  await host.click('#roomStart:enabled')
  await guest.click('#previousStep')
  await guest.waitForSelector('#leaveRoom[open]')
  await guest.keyboard.press('Escape')
  await guest.waitForSelector('#leaveRoom', { state: 'detached' })
  const pages = [host, guest]
  await Promise.all(pages.map(async (page) => {
    for (let i = 0; i < 3; i++) await page.click('#nextStep')
    await page.waitForSelector('#game:not([inert])')
  }))
  const handoff = async (player, other) => {
    await player.waitForSelector('#fire:enabled')
    await other.waitForSelector('#fire:disabled')
    for (const p of pages) assert.ok(await p.isHidden('#cpuSpeed'))
  }
  await handoff(host, guest)
  await host.keyboard.down('Space')
  await host.waitForSelector('#fire.charging')
  await host.keyboard.press('Escape')
  await host.keyboard.up('Space')
  await handoff(host, guest)
  const hp = async (p) => {
    const fleet = await p.locator('.label:not([hidden]) [role="meter"]').evaluateAll((bars) =>
      bars.map((bar) => [bar.ariaValueNow, bar.ariaValueMax]))
    assert.equal(fleet.length, 2)
    assert.ok(fleet.every(([hp, max]) => hp && max && +hp <= +max))
    return fleet
  }
  for (const [current, next] of [[host, guest], [guest, host]]) {
    await current.keyboard.down('Space')
    await current.waitForSelector('#fire.charging')
    await current.keyboard.up('Space')
    await handoff(next, current)
    await current.locator('#fire strong').filter({
      hasText: messages['hud.remote'][current === host ? 'zh' : 'en'],
    }).waitFor()
    assert.deepEqual(await hp(host), await hp(guest))
  }
  for (const p of pages) assert.equal(await p.innerText('#round'), '02')

  // A guest leaving mid-drag resets the host before the mouse is released.
  const trigger = host.locator('#fire')
  const rect = await trigger.boundingBox()
  const x = rect.x + rect.width / 2
  await host.mouse.move(x, rect.y + rect.height / 2)
  await host.mouse.down()
  await host.mouse.move(x, rect.y - 70)
  await host.waitForSelector('#fire.canceling')
  await guest.click('#pause')
  await guest.locator('#panel').getByText(messages['menu.home'].en, { exact: true }).click()
  await host.waitForSelector('#roomExit')
  assert.equal(await trigger.evaluate((el) => el.hasPointerCapture(1)), false)
  await host.mouse.up()
  await host.click('#roomExit')
  await host.click('#solo')
  for (let i = 0; i < 3; i++) await host.click('#nextStep')
  await host.waitForSelector('#game:not([inert]) #fire:enabled')
  await host.keyboard.down('Space')
  assert.ok(await host.isVisible('#fire.charging:not(.canceling)'))
  assert.equal(await trigger.evaluate((el) => el.style.width), '')
  assert.equal(await host.textContent('#chargeHint'), '')
  assert.equal(await host.innerText('#fire strong'), messages['hud.release'].zh)
  await host.keyboard.press('Escape')
  await host.keyboard.up('Space')
  assert.deepEqual(errors, [])
  console.log('Bilingual local WebRTC room, exit cancellation, two handoffs, no CPU controls and mid-charge exit passed.')
} finally {
  await browser.close()
}
