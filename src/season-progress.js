import campaign from '../data/campaign.json' with { type: 'json' }
import combat from '../data/combat.json' with { type: 'json' }
import { checkIds, indexById, savedSlot } from './catalog.js'
import { MAPS } from './grounds.js'
import { resolveSeat, FLEET } from './game.js'
import { CLASS, AMMO, captain, defaultSkin } from './roster.js'
import { compileCup } from './world-cup.js'
import { SHIPS } from './naval.js'
import { validateRecon } from './recon.js'
import { t } from './i18n.js'

export const { upgrades } = campaign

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
      ...(stage.recon === undefined ? {} : { recon: validateRecon(stage.recon) }),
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
export const INTERNATIONAL = !import.meta.schoolOnly ? compileCup(campaign.international.stages) : []
export const STAGES = checkIds([...ROUTE, ...INTERNATIONAL], 'stage')
export const bosses = Object.fromEntries(STAGES.flatMap((row, i) => row.boss ? [[i, row.boss]] : []))
// Indexes address today's schedule. Awards and replays follow stage IDs, even
// when a new match is inserted before one the player has already beaten.
export const totalCleared = (s) => s.cleared + (s.international ?? 0)
export const cupUnlocked = (s) => !import.meta.schoolOnly && (s.cleared === ROUTE.length || s.cupUnlocked === true)
export function stageCleared(s, index) {
  if (!STAGES[index]) return false
  if (s.completed) return s.completed.includes(STAGES[index].id)
  return index < ROUTE.length ? index < s.cleared : index - ROUTE.length < (s.international ?? 0)
}
export function stageAvailable(s, index) {
  const cup = index >= ROUTE.length
  return !!STAGES[index] && (!cup || cupUnlocked(s)) && (stageCleared(s, index) || index === nextStage(s, cup))
}
export function nextStage(s, cup) {
  return STAGES.findIndex((_, i) =>
    (cup === undefined || cup === (i >= ROUTE.length)) && !stageCleared(s, i))
}
export const stageNumber = (index) => index + 1 - (index >= ROUTE.length ? ROUTE.length : 0)
export const chapterId = (index) => !import.meta.schoolOnly && index >= ROUTE.length ? campaign.international.id : campaign.id

const starter = {
  hull: indexById(FLEET, campaign.starter.hull),
  ammo: indexById(AMMO, campaign.starter.ammo),
}
export function rookie() {
  return { cleared: 0, international: 0, levels: [0, 0, 0, 0], trait: -1, skin: null, ...starter }
}
export function resetSeason(s) {
  delete s.cup
  delete s.completed
  delete s.cupUnlocked
  Object.assign(s, rookie())
}
// Used by the developer console and offline content validation only.
export function previewSeason(stage) {
  return { ...rookie(), cleared: Math.min(stage, ROUTE.length), international: Math.max(0, stage - ROUTE.length) }
}
// The loadout editor indexes the full catalog even when a shelf is filtered.
export function availableGear(cleared) {
  const ids = (list) => list.flatMap((item, i) => (item.unlockAfter <= cleared ? [i] : []))
  return { types: ids(FLEET), ammo: ids(AMMO) }
}
export const prizeAt = (cleared) =>
  [...FLEET, ...AMMO]
    .filter((o) => o.unlockAfter === cleared)
    .map((o) => o.name)
    .join(t('season.separator'))
const defeated = (s, stages) => stages.filter((_, i) => stageCleared(s, i))
export const unlocked = (s) => [...new Set(defeated(s, STAGES).map((x) => x.pilot))]
export const unlockedSkins = (s) => [...new Set(unlocked(s).map(defaultSkin).filter((id) => id !== -1))]
export const balance = (s) => totalCleared(s) - s.levels.reduce((a, b) => a + b, 0)
export function teammates(s) {
  return [...new Set(defeated(s, ROUTE).map((row) => row.pilot))]
    .filter((i) => CLASS[i].division !== 'staff')
}
export function cupReferences(kit, convert) {
  return {
    main: kit.main, scout: kit.scout, support: kit.support,
    scoutPilot: convert(CLASS, kit.scoutPilot), supportPilot: convert(CLASS, kit.supportPilot),
    trait: convert(CLASS, kit.trait),
  }
}
const defaults = !import.meta.schoolOnly ? cupReferences({ ...campaign.international.starter, trait: -1 }, savedSlot) : null
export const cupLoadout = (s) => ({ ...(s.cup ?? defaults) })
export function validCup(s) {
  const { cup } = s
  if (cup === undefined) return true
  if (!cup || !cupUnlocked(s)) return false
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
    (s.international === undefined || range(s.international, cupUnlocked(s) ? INTERNATIONAL.length : 0)) &&
    (s.completed === undefined || (Array.isArray(s.completed) && s.completed.length === totalCleared(s) &&
      defeated(s, ROUTE).length === s.cleared && defeated(s, STAGES).length === totalCleared(s))) &&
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

export const completedIds = (s) => defeated(s, STAGES).map(({ id }) => id)

export function restoreProgress(stages, access) {
  if (!Array.isArray(stages) || typeof access !== 'boolean') return null
  const won = new Set(stages)
  const count = (list) => list.filter(({ id }) => won.has(id)).length
  const s = { cleared: count(ROUTE), international: count(INTERNATIONAL) }
  // Unknown or duplicate IDs need an explicit migration before this file can be saved.
  if (stages.length !== totalCleared(s) || (access && (import.meta.schoolOnly || !s.cleared)) ||
      (!access && cupUnlocked(s))) return null
  if (access && s.cleared < ROUTE.length) s.cupUnlocked = true
  // The normal in-memory form is two counts. Keep exact membership if the
  // current schedule has gaps after an insertion or reorder.
  if (completedIds(s).some((id) => !won.has(id))) s.completed = stages
  return s
}
