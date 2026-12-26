import campaign from '../data/campaign.json' with { type: 'json' }
import combat from '../data/combat.json' with { type: 'json' }
import { checkIds, indexById } from './catalog.js'
import { MAPS } from './grounds.js'
import { resolveSeat, FLEET } from './game.js'
import { AMMO, captain, defaultSkin } from './roster.js'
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
export const bosses = Object.fromEntries(ROUTE.flatMap((row, i) => row.boss ? [[i, row.boss]] : []))
// Indexes address today's schedule. Awards and replays follow stage IDs, even
// when a new match is inserted before one the player has already beaten.
export const campaignId = campaign.id
export function stageCleared(s, index) {
  if (!ROUTE[index]) return false
  return s.completed ? s.completed.includes(ROUTE[index].id) : index < s.cleared
}
export function stageAvailable(s, index) {
  return !!ROUTE[index] && (stageCleared(s, index) || index === nextStage(s))
}
export const nextStage = (s) => ROUTE.findIndex((_, i) => !stageCleared(s, i))
export const stageNumber = (index) => index + 1

const starter = {
  hull: indexById(FLEET, campaign.starter.hull),
  ammo: indexById(AMMO, campaign.starter.ammo),
}
export function rookie() {
  return { cleared: 0, levels: [0, 0, 0, 0], trait: -1, skin: null, ...starter }
}
export function resetSeason(s) {
  delete s.completed
  Object.assign(s, rookie())
}
// Used by the developer console and offline content validation only.
export function previewSeason(stage) {
  return { ...rookie(), cleared: Math.min(stage, ROUTE.length) }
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
const defeated = (s) => ROUTE.filter((_, i) => stageCleared(s, i))
export const unlocked = (s) => [...new Set(defeated(s).map((x) => x.pilot))]
export const unlockedSkins = (s) => [...new Set(unlocked(s).map(defaultSkin).filter((id) => id !== -1))]
export const balance = (s) => s.cleared - s.levels.reduce((a, b) => a + b, 0)
export function validSeason(s) {
  const range = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
  return (
    !!s &&
    range(s.cleared, ROUTE.length) &&
    (s.completed === undefined || (Array.isArray(s.completed) && s.completed.length === s.cleared &&
      defeated(s).length === s.cleared)) &&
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

export const completedIds = (s) => defeated(s).map(({ id }) => id)

export function restoreProgress(stages) {
  if (!Array.isArray(stages)) return null
  const won = new Set(stages)
  const s = { cleared: ROUTE.filter(({ id }) => won.has(id)).length }
  // Unknown or duplicate IDs need an explicit migration before this file can be saved.
  if (stages.length !== s.cleared) return null
  // Keep exact membership if an insertion or reorder left gaps in the schedule.
  if (completedIds(s).some((id) => !won.has(id))) s.completed = stages
  return s
}
