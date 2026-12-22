import campaign from '../data/campaign.json' with { type: 'json' }
import combat from '../data/combat.json' with { type: 'json' }
import { checkIds, indexById, savedId, savedSlot } from './catalog.js'
import { setupGround, layout, MAPS } from './grounds.js'
import { createMatchFromSeats, resolveSeat, prepareTurn, RAD, FLEET } from './game.js'
import { CLASS, AMMO, HERO, captain, captainPerk, defaultSkin } from './roster.js'
import { compileCup, cupMatch } from './world-cup.js'
import { SHIPS } from './naval.js'
import { editions } from './editions.js'
import { t } from './i18n.js'

export const { upgrades } = campaign
export const contest = (g) =>
  g.boats[1].boss?.id === 'doubleCheck'
    ? t('season.exam')
    : g.boats[1].boss
      ? t('season.boss')
      : g.boats.length === 4
        ? t('season.four')
        : g.boats.length === 3
          ? t('season.three')
          : ''

// A stage owns its opponents, optional board overrides and boss. Resolve IDs
// once so the existing controls, physics and album can keep using slots.
export function compileRoute(stages) {
  return checkIds(stages, 'stage').map((stage) => {
    const { id, duel, ground, boss, challengers = [], rivalHealth = 1, extraHp = 0, aimError = 1 } = stage
    if (stage.pilot === captain.id) throw new Error('Captain cannot be a rival in ' + id)
    if (![aimError, extraHp, rivalHealth].every(Number.isFinite) || aimError < 0 || extraHp < 0 || rivalHealth <= 0)
      throw new Error('Invalid rival stats for ' + id)
    if (duel && !['span', 'left', 'right', 'bearing', 'enemy'].every((key) => Number.isFinite(duel[key])))
      throw new Error('Invalid opening positions for ' + id)
    const recipe = ground && { ...ground }
    if (ground?.nameKey) recipe.name = t(ground.nameKey)
    if (ground?.hintKey) recipe.hint = t(ground.hintKey)
    return {
      id,
      ...resolveSeat(stage),
      ...duel,
      map: indexById(MAPS, stage.map),
      arena: stage.arena,
      challengers: challengers.map(resolveSeat),
      rivalHealth,
      extraHp,
      aimError,
      ground: recipe,
      boss: boss && {
        ...boss,
        name: t('boss.' + boss.id + '.name'),
        desc: t('boss.' + boss.id + '.desc', {
          ...combat,
          ...boss,
          bonusPct: Math.round(((boss.secondShot ?? 1) - 1) * 100),
        }),
      },
    }
  })
}
export const ROUTE = compileRoute(campaign.stages)
export const INTERNATIONAL = compileCup(campaign.international.stages)
export const STAGES = checkIds([...ROUTE, ...INTERNATIONAL], 'stage')
export const bosses = Object.fromEntries(STAGES.flatMap((row, i) => row.boss ? [[i, row.boss]] : []))
// Match requests use a single stage index. Save files and the two albums keep
// chapter-local counts so that 12/12 still means a completed Recess Cup.
export const totalCleared = (s) => s.cleared + (s.international ?? 0)
export const stageNumber = (index) => index + 1 - (index >= ROUTE.length ? ROUTE.length : 0)
const chapterId = (index) => index >= ROUTE.length ? campaign.international.id : campaign.id
// Keep the original campaign's storage key. Another division must never overwrite it.
export const campaignKey = (id) => id === 'recess' ? 'pencilbox.arcade.v1' : 'pencilbox.arcade.v1.' + id
const key = campaignKey(campaign.id)
const starter = {
  hull: indexById(FLEET, campaign.starter.hull),
  ammo: indexById(AMMO, campaign.starter.ammo),
}
export function rookie() {
  return { cleared: 0, international: 0, levels: [0, 0, 0, 0], trait: -1, skin: null, ...starter }
}
// Used by the developer console and offline content validation only.
export function previewSeason(stage) {
  return { ...rookie(), cleared: Math.min(stage, ROUTE.length), international: Math.max(0, stage - ROUTE.length) }
}
// Preserve the original indices in saves even when the shelves are filtered.
export function availableGear(cleared) {
  const ids = (list) => list.flatMap((item, i) => (item.unlockAfter <= cleared ? [i] : []))
  return { types: ids(FLEET), ammo: ids(AMMO) }
}
export const prizeAt = (cleared) =>
  [...FLEET, ...AMMO]
    .filter((o) => o.unlockAfter === cleared)
    .map((o) => o.name)
    .join(t('season.separator'))
export const unlocked = (s) => [...new Set(STAGES.slice(0, totalCleared(s)).map((x) => x.pilot))]
export const unlockedSkins = (s) => [...new Set(unlocked(s).map(defaultSkin).filter((id) => id !== -1))]
export const balance = (s) => totalCleared(s) - s.levels.reduce((a, b) => a + b, 0)
export function teammates(s) {
  return [...new Set(ROUTE.slice(0, s.cleared).map((row) => row.pilot))]
    .filter((i) => CLASS[i].division !== 'staff')
}
function cupReferences(kit, convert) {
  return {
    ...kit, scoutPilot: convert(CLASS, kit.scoutPilot), supportPilot: convert(CLASS, kit.supportPilot),
    trait: convert(CLASS, kit.trait),
  }
}
const defaults = cupReferences({ ...campaign.international.starter, trait: -1 }, savedSlot)
export const cupLoadout = (s) => ({ ...(s.cup ?? defaults) })
function validCup(s) {
  const { cup } = s
  if (cup === undefined) return true
  if (!cup || s.cleared !== ROUTE.length) return false
  const eligible = teammates(s)
  return ['main', 'scout', 'support'].every((role) => SHIPS.some((ship) => ship.role === role && ship.id === cup[role])) &&
    eligible.includes(cup.scoutPilot) && eligible.includes(cup.supportPilot) && cup.scoutPilot !== cup.supportPilot &&
    (cup.trait === -1 || unlocked(s).includes(cup.trait))
}
export function validSeason(s) {
  const range = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
  return (
    !!s &&
    range(s.cleared, ROUTE.length) &&
    (s.international === undefined || range(s.international, s.cleared === ROUTE.length ? INTERNATIONAL.length : 0)) &&
    range(s.hull, FLEET.length - 1) &&
    range(s.ammo, AMMO.length - 1) &&
    Array.isArray(s.levels) &&
    s.levels.length === 4 &&
    s.levels.every((n) => range(n, upgrades.limit)) &&
    balance(s) >= 0 && validCup(s) &&
    (s.skin == null || s.skin === -1 || unlockedSkins(s).includes(s.skin)) &&
    (s.trait === -1 || unlocked(s).includes(s.trait))
  )
}
function references(s, convert) {
  const fields = {
    hull: convert(FLEET, s.hull),
    ammo: convert(AMMO, s.ammo),
    trait: convert(CLASS, s.trait),
  }
  if ('skin' in s) fields.skin = convert(editions, s.skin)
  if (s.cup) fields.cup = cupReferences(s.cup, convert)
  return fields
}
export function saveSeason(s) {
  if (!validSeason(s)) throw new Error(t('season.invalid'))
  try {
    // Leave an unchanged legacy save byte-for-byte intact until the next edit.
    if (localStorage.getItem(key) !== JSON.stringify(s)) {
      const ids = { campaign: campaign.id, ...references(s, savedId) }
      localStorage.setItem(key, JSON.stringify({ ...s, ids }))
    }
    return true
  } catch {
    return false
  }
}
export function readSeason() {
  try {
    const { ids, ...s } = JSON.parse(localStorage.getItem(key)) ?? {}
    if (ids) {
      if (ids.campaign !== campaign.id) return rookie()
      const { cup, ...base } = ids
      Object.assign(s, references(base, savedSlot))
      if (cup) {
        try { s.cup = cupReferences(cup, savedSlot) } catch { delete s.cup }
      }
    }
    // A removed variant invalidates the fleet, not the earned campaign progress.
    if (s.cup !== undefined && Number.isInteger(s.cleared) && !validCup(s)) delete s.cup
    if (validSeason(s)) {
      const gear = availableGear(s.cleared)
      if (!gear.types.includes(s.hull)) s.hull = starter.hull
      if (!gear.ammo.includes(s.ammo)) s.ammo = starter.ammo
      return s
    }
  } catch {}
  return rookie()
}
export function campaignWon(g) {
  if (g.phase !== 'over') return false
  if (g.naval) {
    const home = g.boats[0].team
    return g.boats.length === 6 && g.boats[g.turn]?.team === home &&
      g.boats.some((b) => b.hp > 0 && b.team === home) && !g.boats.some((b) => b.hp > 0 && b.team !== home)
  }
  return g.turn === 0 && g.boats[0].hp > 0 && !g.boats.some((b, i) => i > 0 && b.hp > 0)
}
export function graduate(s, g) {
  // No reward for a loss, duplicate result or rematch of a cleared stage.
  if (
    !validSeason(s) ||
    !campaignWon(g) ||
    !!g.naval !== (g.stage >= ROUTE.length) ||
    g.stage !== totalCleared(s) ||
    g.campaignId !== chapterId(g.stage) ||
    g.stageId !== STAGES[g.stage]?.id ||
    g.stage >= STAGES.length
  )
    return false
  if (g.stage >= ROUTE.length) s.international = (s.international ?? 0) + 1
  else s.cleared++
  return true
}
function upgradeHero(s, hero) {
  const [life, hit, movement, turn] = s.levels
  hero.hp = hero.max = hero.hp + life * upgrades.hp
  hero.speed *= 1 + movement * upgrades.move
  hero.turn *= 1 + turn * upgrades.turn
  hero.perk.hit = (hero.perk.hit ?? 1) * (1 + hit * upgrades.hit)
}

export function schoolMatch(s, stage = totalCleared(s), random) {
  if (typeof stage === 'string') stage = indexById(STAGES, stage)
  const rival = STAGES[stage]
  if (!rival) throw new Error('Unknown stage: ' + stage)
  if (stage >= ROUTE.length && (s.cleared !== ROUTE.length || stage > totalCleared(s)))
    throw new Error('Locked stage: ' + rival.id)
  if (stage >= ROUTE.length) {
    if (!validCup(s)) throw new Error('Invalid World Cup loadout')
    const g = cupMatch(rival, cupLoadout(s), random)
    Object.assign(g, { campaignId: chapterId(stage), stageId: rival.id, stage, aimError: rival.aimError })
    upgradeHero(s, g.boats[0])
    return g
  }
  const seats = [{ pilot: HERO, hull: s.hull, ammo: s.ammo }, rival, ...rival.challengers]
  const g = createMatchFromSeats({ seats, map: rival.map, arena: rival.arena })
  g.campaignId = chapterId(stage)
  g.stageId = rival.id
  g.stage = stage
  g.aimError = rival.aimError
  if (rival.ground) g.ground = layout(rival.map, { ...g.ground, ...rival.ground })
  const [hero, foe] = g.boats
  if (g.boats.length === 2 && rival.span != null) {
    Object.assign(hero, { x: -rival.span, z: rival.left, angle: rival.bearing * RAD })
    Object.assign(foe, { x: rival.span, z: rival.right, angle: rival.enemy * RAD })
  }
  if (rival.boss) {
    foe.boss = rival.boss
    foe.hp += foe.boss.bonus
    foe.shield = foe.boss.shields ?? foe.shield
  }
  if (g.ground?.long) hero.extensions.fill(0.94)
  const perk = (hero.perk = captainPerk(s.trait))
  hero.skin = s.skin ?? defaultSkin(s.trait)
  hero.shield = perk.shields ?? 0
  upgradeHero(s, hero)
  foe.hp = foe.max = Math.round(foe.hp * rival.rivalHealth) + rival.extraHp
  return prepareTurn(setupGround(g))
}
