import campaign from '../data/campaign.json' with { type: 'json' }
import practice from '../data/practice.json' with { type: 'json' }
import { checkIds } from '../src/catalog.js'
import { AP, FLEET, combat, createMatchFromSeats, legal } from '../src/game.js'
import { WORLD_ARENAS, mapFor } from '../src/grounds.js'
import { hasImpactEffect } from '../src/impact-skills.js'
import { roster } from '../src/loadouts.js'
import { makeRoom, matchSpec, presets } from '../src/local-room.js'
import { t } from '../src/i18n.js'
import { startMatch } from '../src/matches.js'
import { SHIPS } from '../src/naval.js'
import { CLASS, HERO, MAX_SHIELDS, SKILLS, captain } from '../src/roster.js'
import {
  ROUTE, INTERNATIONAL, availableGear, cupLoadout, previewSeason, rookie, schoolMatch,
  teammates, upgrades, validSeason,
} from '../src/season.js'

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
  for (const key of ['sprintDistance', 'evadeDistance', 'evadeAimMultiplier', 'memoryPause', 'springBonus', 'piercePower']) {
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

function checkWorldCup() {
  const run = previewSeason(ROUTE.length)
  const students = teammates(run)
  const starter = cupLoadout(run)
  if (students.length < 2 || new Set(students).size !== students.length ||
      students.some((id) => CLASS[id].division === 'staff' || CLASS[id].country !== captain.country) ||
      !validSeason({ ...run, cup: starter }))
    throw new Error('Invalid World Cup starter fleet or school teammates')

  const roles = ['main', 'scout', 'support']
  let kits = [starter]
  for (const role of roles) {
    t('naval.role.' + role)
    const choices = SHIPS.filter((ship) => ship.role === role)
    if (choices.length < 2) throw new Error('Missing World Cup ship choices for ' + role)
    kits = kits.flatMap((kit) => choices.map(({ id }) => ({ ...kit, [role]: id })))
  }

  const countries = new Set([captain.country])
  if (INTERNATIONAL.length < 7) throw new Error('World Cup requires at least seven stages')
  for (const [index, stage] of INTERNATIONAL.entries()) {
    const rival = CLASS[stage.pilot]
    if (countries.has(rival.country) || students.includes(stage.pilot))
      throw new Error('Duplicate World Cup delegation at ' + stage.id)
    countries.add(rival.country)
    t('country.' + rival.country)
    t('stage.' + stage.id + '.hint')
    const season = previewSeason(ROUTE.length + index)
    // Check every selectable formation at its authored positions, before the
    // match randomizes its deployment. A lucky random offset must not hide a bad spawn.
    for (const cup of kits) {
      const g = schoolMatch({ ...season, cup }, stage.id)
      const label = [stage.id, cup.main, cup.scout, cup.support].join('/')
      const map = mapFor(g)
      if (!g.naval || !map.noSupplies || map.arena !== stage.arena || g.boats.length !== 6 ||
          g.boats[0].pilot !== HERO || g.boats[1].pilot !== stage.pilot ||
          g.boats[2].pilot !== cup.scoutPilot || g.boats[4].pilot !== cup.supportPilot)
        throw new Error('Invalid World Cup deployment in ' + label)
      for (const [i, boat] of g.boats.entries()) {
        const role = roles[Math.floor(i / 2)]
        const expected = (i % 2 ? stage : cup)[role]
        if (boat.teamSlot !== i % 2 || boat.boss || boat.ship?.id !== expected ||
            boat.ship.role !== role || boat.id !== boat.ship.hull ||
            boat.loads.some((ammo) => ammo !== boat.ship.ammoSlot))
          throw new Error('Invalid ship or armament in ' + label + ', seat ' + i)
      }
      if (g.recon?.charts.length !== 2 || g.recon.charts.some((view) => view.visible.size !== 3))
        throw new Error('World Cup fleets must start out of sight in ' + label)
      checkSpawn(g, label)
    }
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
  for (const [index, stage] of ROUTE.entries()) {
    for (const [hull, spec] of FLEET.entries()) {
      if (spec.unlockAfter > index) continue
      const run = { ...previewSeason(index), hull }
      checkSpawn(startMatch({ kind: 'campaign', stage: stage.id }, run), stage.id)
    }
  }
  checkWorldCup()
  startMatch({ kind: 'home' })
  checkSpawn(startMatch({ kind: 'lineup', lineup: roster(true) }), 'duel')
  checkSpawn(startMatch({ kind: 'practice', spec: practice.squads }), 'squads')
  if (new Set(presets.map((p) => p.id)).size !== presets.length) throw new Error('Duplicate local room preset')
  for (const { id } of presets) {
    t('local.preset.' + id)
    const spec = matchSpec(makeRoom(id))
    checkSpawn(startMatch({ kind: 'local', spec }), id)
  }
  for (const { id, ground, tournament } of WORLD_ARENAS) {
    if (tournament && !INTERNATIONAL.some((stage) => stage.arena === id))
      throw new Error('Unused tournament arena: ' + id)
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
