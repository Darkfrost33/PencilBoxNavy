// Use only the public controls of the release bundle and a clean browser profile.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import messages from '../scripts/localization.mjs'
import roster from '../data/roster.json' with { type: 'json' }
import hulls from '../data/fleet.json' with { type: 'json' }

const url = pathToFileURL('build/web/' + messages['app.name'].zh + '.html').href + '#lang=en'
const en = (key) => messages[key].en
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 840 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => { errors.push(error.message); console.error(error) })
  page.setDefaultTimeout(15000)
  const click = (selector) => page.locator(selector).click()
  const action = (key) => page.locator('#panel').getByText(en(key), { exact: true }).click()
  const seat = (i, field) => page.locator(`[data-seat="${i}"] [data-${field}]`)
  const rows = page.locator('.lineupRow')
  const labels = page.locator('#labels .label:not([hidden])')
  const mapName = () => page.innerText('#roomMap b')
  const ready = () => page.waitForSelector('#game.localMatch:not([inert]) #fire:enabled')
  const shoot = async () => {
    await page.keyboard.down('Space')
    await page.waitForSelector('#fire.charging')
    await page.keyboard.up('Space')
    await page.waitForSelector('.label.current.red', { timeout: 30000 })
  }
  const edit = async (field, index, name, player = 0) => {
    const button = page.locator(`[data-seat="${player}"] [data-edit="${field}"]`)
    await button.click()
    if (field === 'pilot' && !await page.locator(`[data-option="${index}"]`).count())
      await click('.shelfPager button:last-child')
    await click(`[data-option="${index}"]`)
    if (field === 'hull') await page.selectOption('.finishes select', '-1')
    await click('#nextStep')
    assert.equal(await button.getAttribute('title'), name)
  }

  await page.goto(url)
  await page.waitForSelector('html[lang="en"] #custom')
  await click('#custom')
  assert.doesNotMatch(await page.innerText('#panel'), /\p{Script=Han}|\{\{|\bundefined\b/u)
  assert.equal(await page.getAttribute('[data-format="3v3"]', 'aria-pressed'), 'true')
  assert.equal(await rows.count(), 6)
  assert.equal(await page.locator('[data-controller="cpu"]').count(), 5)
  assert.equal(await seat(0, 'controller').inputValue(), 'local')
  assert.ok(await page.isDisabled('[data-add="blue"]'))
  await click('#launchLocal')
  await ready()
  assert.equal(await labels.count(), 6)
  assert.equal(await page.locator('.label.cpu:not([hidden])').count(), 5)
  await shoot()
  assert.ok(await page.isDisabled('#fire:not(.spectating)'))
  assert.ok((await page.getAttribute('.label.current.cpu', 'aria-label')).includes(en('local.cpu')))

  // Regroup a paused match, discard the draft and restart with the original six seats.
  await click('#pause')
  await action('local.adjust')
  await click('#newTeam')
  assert.equal(await page.locator('[data-squad]').count(), 3)
  await click('[data-format="ffa"]')
  assert.ok(await page.isDisabled('#newTeam'))
  await click('[data-format="1v1"]')
  await click('#localBack')
  await action('menu.restart')
  await ready()
  assert.equal(await labels.count(), 6)
  assert.equal(await page.locator('.label.current').getAttribute('data-team'), '0')

  // Exercise both validation messages while rebuilding the teams in a different order.
  await click('#pause')
  await action('local.adjust')
  assert.equal(await page.innerText('#launchLocal'), en('local.replace'))
  await click('[data-format="1v1"]')
  await seat(1, 'team-select').selectOption('blue')
  assert.ok(await page.isDisabled('#launchLocal'))
  assert.equal(await page.innerText('.roomLaunch [role="status"]'), en('local.minTeams'))
  await seat(1, 'remove').click()
  assert.equal(await page.innerText('.roomLaunch [role="status"]'), en('local.minPlayers'))
  await click('#newTeam')
  await click('[data-add="blue"]')
  await seat(2, 'team-select').selectOption('teal')
  await click('#newTeam')
  await seat(1, 'controller').selectOption('local')
  assert.equal(await page.innerText('[data-seat="2"] .turnNumber'), '4')
  assert.equal(await page.innerText('[data-seat="3"] .turnNumber'), '3')
  const pilot = roster.pilots.findIndex((p) => p.id === 'zhao')
  const guest = roster.pilots.findIndex((p) => p.id === 'rin')
  const hull = hulls.findIndex((h) => h.id === 'fish')
  const ammo = roster.ammo.findIndex((a) => a.id === 'clay')
  await edit('pilot', pilot, en('pilot.zhao.name'))
  await edit('pilot', guest, en('pilot.rin.name'), 1)
  await edit('hull', hull, en('hull.fish.name'))
  await edit('ammo', ammo, en('ammo.clay.name'))
  await click('#roomMap')
  await click('[data-room-map="atlas"]')
  assert.equal(await mapName(), en('arena.atlas.name'))
  await click('#launchLocal')
  await ready()
  assert.ok(await page.isVisible('#scopeBtn'))
  assert.deepEqual(await labels.evaluateAll((nodes) => nodes.map((el) => el.dataset.team)), ['0', '1', '2', '5'])
  assert.equal(await labels.first().getAttribute('data-pilot'), String(pilot))
  assert.equal(await labels.nth(1).getAttribute('data-pilot'), String(guest))
  assert.equal(await labels.first().getAttribute('data-hull'), String(hulls[hull].art))
  assert.equal(await page.getAttribute('#ammo', 'data-type'), String(ammo))
  await shoot()
  assert.ok(await page.isEnabled('#fire'))
  assert.ok((await page.getAttribute('.label.current:not(.cpu)', 'aria-label')).includes(en('local.human')))

  // Reopen the room from disk and verify both editing order and individual equipment.
  await page.reload()
  await click('#custom')
  assert.equal(await rows.count(), 4)
  assert.equal(await mapName(), en('arena.atlas.name'))
  assert.equal(await seat(2, 'team-select').inputValue(), 'teal')
  assert.equal(await seat(1, 'controller').inputValue(), 'local')
  assert.equal(await page.getAttribute('[data-seat="1"] [data-edit="pilot"]', 'title'), en('pilot.rin.name'))
  assert.deepEqual(await page.locator('[data-seat="0"] .kitItem span').allTextContents(),
    [en('pilot.zhao.name'), en('hull.fish.name'), en('ammo.clay.name')])
  await click('[data-seat="0"] [data-edit="hull"]')
  assert.equal(await page.inputValue('.finishes select'), '-1')
  await click('#previousStep')

  // Both players are now AI. The match must advance without a manual shot.
  await click('[data-format="1v1"]')
  await click('#roomMap')
  await click('[data-room-map="playground"]')
  for (const i of [0, 1]) await seat(i, 'controller').selectOption('cpu')
  assert.equal(await page.innerText('#launchLocal'), en('local.watch'))
  await click('#launchLocal')
  await page.waitForSelector('#game:not([inert]) #fire.spectating:disabled')
  assert.equal(await page.innerText('#fire strong'), en('local.spectate'))
  await page.waitForSelector('.label.current.red.cpu', { timeout: 30000 })
  assert.ok(await page.isDisabled('#fire'))
  await click('#pause')
  await action('menu.home')
  await page.waitForSelector('#home:not([hidden])')
  assert.deepEqual(errors, [])
  console.log('Local 3v3, team editing, equipment, mixed turns, restart, saved room and spectator mode passed')
} finally {
  await browser.close()
}
