import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import samples from './season-samples.json' with { type: 'json' }
import { gameEdition } from '../scripts/edition.mjs'

// Use the production data, flags and translation filters without writing a game.
const { define, plugin } = gameEdition(false)
const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from './src/season.js'
      export { startMatch } from './src/matches.js'
      export { clubhouse } from './src/club.js'
      export { renderResults } from './src/ui/results.js'
      export { t } from './src/i18n.js'
      export { CLASS } from './src/roster.js'
    `,
  },
  define, plugins: [plugin], bundle: true, write: false, format: 'esm',
})
const {
  ROUTE, balance, campaignKey, graduate, nextStage, previewSeason,
  readSeason, resetSeason, rookie, saveSeason, schoolMatch, stageAvailable, unlocked,
  startMatch, clubhouse, renderResults, t, CLASS: releasePilots,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('only the classroom roster, campaign and associated translations are shipped', () => {
  assert.equal(releasePilots.length, 12)
  assert.throws(() => startMatch({ kind: 'shot', shot: { hull: 'star', map: 'playground' } }), /Unknown match type/)
  assert.deepEqual(new Set(ROUTE.map(s => s.pilot)), new Set(releasePilots.keys()))
  for (const id of ['cup.chapter2', 'international.unlock', 'stage.sumi.hint', 'dev.world', 'home.online',
    'home.solo', 'home.duo', 'home.custom', 'home.developer'])
    assert.throws(() => t(id), /Unknown localization key/)
})

function win(run) {
  const g = schoolMatch(run)
  for (const opponent of g.boats.slice(1)) opponent.hp = 0
  g.phase = 'over'
  assert.ok(graduate(run, g))
  assert.ok(!graduate(run, g))
  return g
}

test('release ends after the Recess Cup and keeps all rewards separate from development saves', (context) => {
  const key = campaignKey('recess')
  const debug = campaignKey('recess', true)
  assert.equal(key, 'pencilbox.arcade.release')
  assert.notEqual(key, debug)
  const data = new Map([[debug, 'development profile']])
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) },
  })
  context.after(() => previous ? Object.defineProperty(globalThis, 'localStorage', previous) : delete globalThis.localStorage)
  assert.equal(ROUTE.length, 12)
  for (const [name, clears] of [['newGame', 0], ['equipped', 7], ['graduated', 12]]) {
    const raw = JSON.stringify(samples[name])
    data.set(key, raw)
    const profile = readSeason()
    assert.equal(profile.cleared, clears)
    assert.equal(data.get(key), raw)
    assert.ok(saveSeason(profile))
    assert.deepEqual(JSON.parse(data.get(key)), samples[name])
  }
  data.delete(key)
  const s = readSeason()
  assert.deepEqual(s, rookie())
  for (const stage of ROUTE) {
    assert.equal(win(s).stageId, stage.id)
    assert.ok(saveSeason(s))
    assert.deepEqual(readSeason(), s)
  }
  assert.equal(balance(s), 12)
  assert.equal(unlocked(s).length, 12)
  assert.equal(nextStage(s), -1)
  assert.ok(ROUTE.every((_, index) => stageAvailable(s, index)))
  assert.ok(!stageAvailable(s, ROUTE.length))
  assert.throws(() => schoolMatch(s, ROUTE.length), /Unknown stage/)
  s.trait = ROUTE.at(-1).pilot
  s.levels = [3, 3, 3, 3]
  assert.ok(saveSeason(s))
  assert.deepEqual(readSeason(), s)
  resetSeason(s)
  assert.ok(saveSeason(s))
  assert.deepEqual(readSeason(), rookie())
  assert.equal(data.get(debug), 'development profile')
})

test('the final win leads to the class photo and a single campaign with replay and skill selection', () => {
  const run = previewSeason(ROUTE.length - 1)
  const g = win(run)
  const buttons = { '#slot': {}, '#albumEnd': {}, h2: {} }
  const panel = {
    innerHTML: '',
    querySelector: (selector) => buttons[selector],
    querySelectorAll: () => [],
    insertAdjacentHTML(_, html) { this.innerHTML += html },
  }
  const actions = []
  let albums = 0
  const showEnding = () => { albums++ }
  renderResults({
    ids: { panel }, g, run, session: {}, result: { reward: true, storedRun: true, summary: '' },
  }, (label, click) => actions.push({ label, click }), { showEnding })
  assert.equal(buttons.h2.textContent, t('result.graduate'))
  assert.equal(actions[0].label, t('result.photo'))
  actions[0].click()
  assert.equal(albums, 1)
  clubhouse(panel, {}, run, assert.fail, assert.fail, false, showEnding)
  assert.doesNotMatch(panel.innerHTML, /switchChapter|chapterStamp/)
  assert.ok(panel.innerHTML.includes(t('club.album')))
  assert.ok(panel.innerHTML.includes(t('club.replay')))
  buttons['#albumEnd'].onclick()
  assert.equal(albums, 2)
  buttons['#slot'].onclick()
  assert.ok(panel.innerHTML.includes(t('club.equip')))
  assert.ok(panel.innerHTML.includes(t('club.one')))
  assert.equal(panel.innerHTML.match(/data-trait=/g).length, ROUTE.length + 1)
})
