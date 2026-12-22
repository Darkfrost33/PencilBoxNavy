import campaign from '../data/campaign.json' with { type: 'json' }
import practice from '../data/practice.json' with { type: 'json' }
import { checkIds } from '../src/catalog.js'
import { AP, FLEET, combat, createMatchFromSeats, legal } from '../src/game.js'
import { ARENAS, mapFor } from '../src/grounds.js'
import { hasImpactEffect } from '../src/impact-skills.js'
import { roster } from '../src/loadouts.js'
import { makeRoom, matchSpec, presets } from '../src/local-room.js'
import { t } from '../src/i18n.js'
import { startMatch } from '../src/matches.js'
import { MAX_SHIELDS, SKILLS } from '../src/roster.js'
import { ROUTE, INTERNATIONAL, STAGES, availableGear, previewSeason, rookie, upgrades } from '../src/season.js'

// These operate during setup, movement, charging or flight, before impact dispatch.
const otherEffects = new Set(['vip', 'sprint', 'memory', 'pierce', 'skip'])
export function checkSkills(skills) {
  for (const { id, effect = id, shields = 0 } of skills) {
    if (!hasImpactEffect(effect) && !otherEffects.has(effect))
      throw new Error('Unknown effect for skill ' + id + ': ' + effect)
    if (!Number.isInteger(shields) || shields < 0 || shields > MAX_SHIELDS)
      throw new Error('Invalid starting shield count for ' + id)
  }
}

export function checkCombat(values) {
  for (const key of ['paintDamage', 'clayPenalty', 'snackHeal', 'spareHeal', 'tapeHeal', 'springLimit']) {
    if (!Number.isInteger(values[key]) || values[key] < 0) throw new Error('Invalid combat value: ' + key)
  }
  for (const key of ['sprintDistance', 'memoryPause', 'springBonus', 'piercePower']) {
    if (!Number.isFinite(values[key]) || values[key] < 0) throw new Error('Invalid combat value: ' + key)
  }
  if (values.clayPenalty > AP || values.piercePower > 1) throw new Error('Combat value exceeds AP or charge limit')
}

function checkSpawn(g, label) {
  for (const boat of g.boats) {
    const issue = legal(boat, g.boats.filter((other) => boat !== other), mapFor(g), g.props)
    if (issue || !Number.isInteger(boat.hp) || boat.hp <= 0)
      throw new Error('Invalid spawn in ' + label + ', seat ' + boat.side + ' (' + boat.id + ') ' + issue)
  }
}

// Exercise the same constructors as the browser, before producing any offline files.
export function checkContent() {
  checkSkills(SKILLS)
  checkCombat(combat)
  checkIds([campaign, campaign.international], 'campaign')
  const player = rookie(), gear = availableGear(0)
  if (!ROUTE.length || !INTERNATIONAL.length || !gear.types.includes(player.hull) || !gear.ammo.includes(player.ammo))
    throw new Error('Missing campaign stages or locked starter equipment')
  if (!Number.isInteger(upgrades.limit) || upgrades.limit < 0 || !Number.isInteger(upgrades.hp) ||
      !['hp', 'hit', 'move', 'turn'].every((k) => Number.isFinite(upgrades[k]) && upgrades[k] >= 0))
    throw new Error('Invalid campaign upgrades')
  for (const [index, stage] of STAGES.entries()) {
    for (const [hull, spec] of FLEET.entries()) {
      if (spec.unlockAfter > index) continue
      const run = { ...previewSeason(index), hull }
      checkSpawn(startMatch({ kind: 'campaign', stage: stage.id }, run), stage.id)
    }
  }
  startMatch({ kind: 'home' })
  checkSpawn(startMatch({ kind: 'lineup', lineup: roster(true) }), 'duel')
  checkSpawn(startMatch({ kind: 'practice', spec: practice.squads }), 'squads')
  if (new Set(presets.map((p) => p.id)).size !== presets.length) throw new Error('Duplicate local room preset')
  for (const { id } of presets) {
    t('local.preset.' + id)
    const spec = matchSpec(makeRoom(id))
    checkSpawn(startMatch({ kind: 'local', spec }), id)
  }
  for (const { id, ground } of ARENAS) {
    for (const count of Object.keys(ground.starts)) {
      for (const hull of FLEET.keys()) {
        const seats = Array.from({ length: Number(count) }, () => ({ hull, pilot: 0, ammo: 0 }))
        checkSpawn(createMatchFromSeats({ seats, arena: id }), id)
      }
    }
  }
  for (const spec of [practice.world, practice.worldSquads])
    checkSpawn(startMatch({ kind: 'practice', spec }), spec.arena)
  for (const shot of checkIds(practice.shots, 'practice shot')) {
    checkSpawn(startMatch({ kind: 'shot', shot }), shot.id)
  }
}
