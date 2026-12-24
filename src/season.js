import { indexById } from './catalog.js'
import { setupGround, layout } from './grounds.js'
import { createMatchFromSeats, prepareTurn, RAD } from './game.js'
import { HERO, captainPerk, defaultSkin } from './roster.js'
import { cupMatch } from './world-cup.js'
import { startRecon } from './recon.js'
import { t } from './i18n.js'
import {
  ROUTE, STAGES, chapterId, cupLoadout, cupUnlocked, nextStage, stageAvailable, upgrades, validCup, validSeason,
} from './season-progress.js'

export * from './season-progress.js'
export { campaignKey, readSeason, saveSeason, seasonSessionOnly } from './season-store.js'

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

export function campaignWon(g) {
  if (g.phase !== 'over') return false
  if (g.naval) {
    if (import.meta.schoolOnly) return false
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
    !STAGES[g.stage] ||
    (g.naval && !cupUnlocked(s)) ||
    !!g.naval !== (g.stage >= ROUTE.length) ||
    g.stage !== nextStage(s, !!g.naval) ||
    g.campaignId !== chapterId(g.stage) ||
    g.stageId !== STAGES[g.stage].id
  )
    return false
  s.completed?.push(g.stageId)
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

export function schoolMatch(s, stage = nextStage(s), random) {
  if (typeof stage === 'string') stage = indexById(STAGES, stage)
  const rival = STAGES[stage]
  if (!rival) throw new Error('Unknown stage: ' + stage)
  if (!import.meta.schoolOnly && stage >= ROUTE.length) {
    if (!stageAvailable(s, stage)) throw new Error('Locked stage: ' + rival.id)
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
  prepareTurn(setupGround(g))
  return rival.recon ? startRecon(g, random?.() ?? 0, rival.recon) : g
}
