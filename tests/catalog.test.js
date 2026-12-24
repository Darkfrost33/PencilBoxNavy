import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from '../data/roster.json' with { type: 'json' }
import campaign from '../data/campaign.json' with { type: 'json' }
import { checkIds, indexById } from '../src/catalog.js'
import {
  CLASS, HERO, SKILLS, AMMO, captain, captainPerk,
  defaultSkin, compileAmmo, portrait, expression,
} from '../src/roster.js'
import { editions } from '../src/editions.js'
import { rookie, compileRoute, ROUTE, STAGES, schoolMatch, readSeason, saveSeason, validSeason } from '../src/season.js'
import { roster, lastRoster, saveRoster } from '../src/loadouts.js'
import { pilotCss } from '../scripts/pilot-art.mjs'
import { checkCombat, checkContent, checkSkills } from '../scripts/check-content.mjs'
import combat from '../data/combat.json' with { type: 'json' }

test('offline builds catch unknown effects and invalid balance settings before play', () => {
  checkContent()
  checkSkills([{ id: 'variant', effect: 'prank' }])
  assert.throws(() => checkSkills([{ id: 'typo' }]), /Unknown effect/)
  assert.throws(() => checkSkills([{ id: 'vip', shields: -1 }]), /shield/)
  assert.throws(() => checkCombat({ ...combat, paintDamage: undefined }), /paintDamage/)
  assert.throws(() => checkCombat({ ...combat, springLimit: 1.5 }), /springLimit/)
  assert.throws(() => checkCombat({ ...combat, clayPenalty: 1000 }), /AP/)
})

function storage(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const records = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => records.get(key), setItem: (key, value) => records.set(key, value) },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })
  return records
}

test('stable IDs bind pilot metadata, skill, sprite and finish independently', () => {
  assert.equal(HERO, CLASS.length)
  assert.equal(defaultSkin(HERO), -1)
  for (const [slot, pilot] of CLASS.entries()) {
    assert.match(pilot.country, /^[A-Z]{2}$/)
    assert.ok(pilot.division && pilot.name && pilot.role && pilot.loss)
    const skill = SKILLS[indexById(SKILLS, pilot.skillId)]
    assert.equal(pilot.skill, skill.effect ?? skill.id)
    assert.equal(pilot.trigger, skill.trigger)
    assert.equal(editions[defaultSkin(slot)]?.id, pilot.edition ?? undefined)
    const source = typeof pilot.portrait === 'number' ? '--col:' + (pilot.portrait % 4) : pilot.portrait
    assert.ok(portrait(slot).includes(source))
    const perk = captainPerk(slot)
    assert.equal(perk.skillId, pilot.skillId)
    assert.equal(perk.country, captain.country)
    assert.equal(perk.division, captain.division)
  }
  assert.throws(() => checkIds([CLASS[0], CLASS[0]], 'pilot'), /duplicate/)
  assert.throws(() => indexById(CLASS, 'missing'), /Unknown/)
})

test('standalone pilot art is embedded once, independent of the legacy atlas', async () => {
  const calls = []
  const css = await pilotCss(
    [{ portrait: 1 }, { portrait: 'new-pilot', reaction: 'defeated' }, { portrait: 'new-pilot' }],
    async (id) => {
      calls.push(id)
      return Buffer.from(id)
    },
  )
  assert.deepEqual(calls, ['new-pilot', 'defeated'])
  assert.ok(css.includes('[data-pilot-art="new-pilot"]'))
  assert.ok(css.includes('data:image/webp;base64,'))
  assert.ok(expression('defeated').includes('data-pilot-art="defeated"'))
  await assert.rejects(pilotCss([{ portrait: '../escape' }]), /Invalid portrait/)
  await assert.rejects(pilotCss([{ portrait: 12 }]), /Invalid portrait/)
})

test('campaign recipes resolve all opponents, bosses and ground overrides by ID', () => {
  const reversed = compileRoute([...campaign.stages].reverse())
  assert.deepEqual(reversed, [...ROUTE].reverse())
  for (const stage of campaign.stages) {
    const g = schoolMatch(rookie(), stage.id)
    assert.equal(g.campaignId, campaign.id)
    assert.equal(g.stageId, stage.id)
    assert.equal(g.aimError, stage.aimError ?? 1)
    assert.equal(g.boats[1].boss?.id, stage.boss?.id)
    const rivals = [stage, ...(stage.challengers ?? [])]
    assert.equal(g.boats.length, 1 + rivals.length)
    for (const [i, spec] of rivals.entries()) {
      const b = g.boats[i + 1]
      assert.equal(b.perk.id, spec.pilot)
      assert.equal(b.id, spec.hull)
      assert.equal(AMMO[b.loads[0]].id, spec.ammo)
    }
  }
  const stage = campaign.stages[0]
  assert.throws(() => compileRoute([{ ...stage, ammo: 'unknown' }]), /Unknown/)
  assert.throws(() => compileRoute([{ ...stage, duel: {} }]), /positions/)
  assert.throws(() => compileRoute([{ ...stage, aimError: -1 }]), /stats/)
})

test('malformed ammo fails before a projectile or preview can be created', () => {
  const spread = data.ammo.find((round) => round.spread)
  assert.throws(() => compileAmmo({ ...spread, colors: [] }), /colors/)
  assert.throws(() => compileAmmo({ ...spread, size: [1, 2] }), /dimensions/)
  assert.throws(() => compileAmmo({ ...spread, mass: 0 }), /stats/)
})

test('school recon is opt-in, validated and independent of world fleet rules', (t) => {
  const index = campaign.stages.findIndex(({ id }) => id === 'gust')
  const stage = campaign.stages[index]
  const original = STAGES[index]
  const options = { sight: 2, shellSight: 1.5, flareShots: 2 }
  const compile = (recon) => compileRoute([{ ...stage, recon }])[0]
  assert.equal(schoolMatch(rookie(), index).recon, undefined)
  for (const bad of [null, {}, { ...options, sight: 0 }, { ...options, shellSight: NaN }, { ...options, flareShots: 1.2 }])
    assert.throws(() => compile(bad), /recon/)
  STAGES[index] = compile(options)
  t.after(() => { STAGES[index] = original })
  const g = schoolMatch(rookie(), index, () => 0.42)
  assert.equal(g.naval, undefined)
  assert.equal(g.recon.seed, 0.42)
  assert.equal(g.recon.charts.length, 2)
  assert.ok(g.recon.charts.every((chart) => chart.visible.size === 1))
  assert.ok(g.boats.every((boat) => !boat.ship))
})

test('legacy season is readable, new saves prefer IDs, and reset removes locked skins', (t) => {
  const records = storage(t)
  const key = 'pencilbox.arcade.v1'
  const legacy = { cleared: 1, levels: [0, 0, 0, 0], hull: 2, ammo: 0, trait: 9 }
  records.set(key, JSON.stringify(legacy))
  assert.deepEqual(readSeason(), { ...legacy, international: 0 })
  const pick = { ...legacy, international: 0, skin: defaultSkin(legacy.trait) }
  assert.ok(saveSeason(pick))
  const written = JSON.parse(records.get(key))
  assert.equal(written.ids.trait, CLASS[pick.trait].id)
  records.set(key, JSON.stringify({ ...written, hull: 0, trait: 0, skin: 0 }))
  assert.deepEqual(readSeason(), pick)
  Object.assign(pick, rookie())
  assert.ok(validSeason(pick))
  assert.equal(pick.skin, null)
})

test('local lineup IDs override obsolete numeric slots, preserving default and empty skins', (t) => {
  const records = storage(t)
  const pick = { ...roster(true), map: 1, skins: [null, -1] }
  assert.ok(saveRoster(pick))
  const key = 'pencilbox.lineup.v1.solo'
  const written = JSON.parse(records.get(key))
  assert.deepEqual(written.ids.pilots, pick.pilots.map((slot) => CLASS[slot].id))
  records.set(key, JSON.stringify({ ...written, pilots: [1, 0], map: 0 }))
  assert.deepEqual(lastRoster(true), pick)
})
