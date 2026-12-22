import campaign from '../data/campaign.json' with { type: 'json' }
import combat from '../data/combat.json' with { type: 'json' }
import { checkIds, indexById, savedId, savedSlot } from './catalog.js'
import { setupGround, layout, MAPS } from './grounds.js'
import { createMatchFromSeats, resolveSeat, prepareTurn, RAD, FLEET } from './game.js'
import { CLASS, AMMO, HERO, captain, captainPerk, defaultSkin } from './roster.js'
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
export const bosses = Object.fromEntries(ROUTE.flatMap((row, i) => row.boss ? [[i, row.boss]] : []))
// Keep the original campaign's storage key. Another division must never overwrite it.
export const campaignKey = (id) => id === 'recess' ? 'pencilbox.arcade.v1' : 'pencilbox.arcade.v1.' + id
const key = campaignKey(campaign.id)
const starter = {
  hull: indexById(FLEET, campaign.starter.hull),
  ammo: indexById(AMMO, campaign.starter.ammo),
}
export function rookie() {
  return { cleared: 0, levels: [0, 0, 0, 0], trait: -1, skin: null, ...starter }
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
export const unlocked = (s) => [...new Set(ROUTE.slice(0, s.cleared).map((x) => x.pilot))]
export const unlockedSkins = (s) => [...new Set(unlocked(s).map(defaultSkin).filter((id) => id !== -1))]
export const balance = (s) => s.cleared - s.levels.reduce((a, b) => a + b, 0)
export function validSeason(s) {
  const range = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
  return (
    !!s &&
    range(s.cleared, ROUTE.length) &&
    range(s.hull, FLEET.length - 1) &&
    range(s.ammo, AMMO.length - 1) &&
    Array.isArray(s.levels) &&
    s.levels.length === 4 &&
    s.levels.every((n) => range(n, upgrades.limit)) &&
    balance(s) >= 0 &&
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
      Object.assign(s, references(ids, savedSlot))
    }
    if (validSeason(s)) {
      const gear = availableGear(s.cleared)
      if (!gear.types.includes(s.hull)) s.hull = starter.hull
      if (!gear.ammo.includes(s.ammo)) s.ammo = starter.ammo
      return s
    }
  } catch {}
  return rookie()
}
export function graduate(s, g) {
  // No reward for a loss, duplicate result or rematch of a cleared stage.
  if (
    !validSeason(s) ||
    g.phase !== 'over' ||
    g.turn !== 0 ||
    g.boats.some((b, i) => i > 0 && b.hp > 0) ||
    !g.boats[0].hp ||
    g.stage !== s.cleared ||
    g.campaignId !== campaign.id ||
    g.stageId !== ROUTE[g.stage]?.id ||
    g.stage >= ROUTE.length
  )
    return false
  s.cleared++
  return true
}
export function schoolMatch(s, stage = s.cleared) {
  if (typeof stage === 'string') stage = indexById(ROUTE, stage)
  const rival = ROUTE[stage]
  if (!rival) throw new Error('Unknown stage: ' + stage)
  const seats = [{ pilot: HERO, hull: s.hull, ammo: s.ammo }, rival, ...rival.challengers]
  const g = createMatchFromSeats({ seats, map: rival.map })
  g.campaignId = campaign.id
  g.stageId = rival.id
  g.stage = stage
  g.aimError = rival.aimError
  if (rival.ground) g.ground = layout(rival.map, rival.ground)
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
  const [life, hit, movement, turn] = s.levels
  const perk = (hero.perk = captainPerk(s.trait))
  hero.skin = s.skin ?? defaultSkin(s.trait)
  hero.shield = perk.shields ?? 0
  hero.hp = hero.max = hero.hp + life * upgrades.hp
  hero.speed *= 1 + movement * upgrades.move
  hero.turn *= 1 + turn * upgrades.turn
  perk.hit = 1 + hit * upgrades.hit
  foe.hp = foe.max = Math.round(foe.hp * rival.rivalHealth) + rival.extraHp
  return prepareTurn(setupGround(g))
}
