import { t } from './i18n.js'
import { active, target, point, lever, leverPoint, inSupply, FIRST_SUPPLY_ROUND, bearing, RAD, ready } from './game.js'
import { loadAt } from './roster.js'

// A fixed starting exercise for the starter kit, never a ballistic prediction.
export function dockTip(g) {
  const b = active(g)
  if (g.stageId === 'dock' && g.round === 1 && g.turn === 0 && g.ground?.departed &&
    !g.followUp && !b.perk.skill && b.id === 'star' && loadAt(b, g.gun).id === 'cube' &&
    b.extensions[g.gun] === .5 && b.shims[g.gun] === 0 &&
    Math.hypot(b.x - g.start.x, b.z - target(g).z) <= .4 &&
    Math.abs(bearing(b, target(g), b.guns[g.gun])) <= 1.5 * RAD)
    return t('coach.firstShot', { power: 65 })
  return t('coach.fire')
}
export function coach(g, ui, board, lastHint) {
  const note = ui.coach
  note.hidden = ui.coachPoint.hidden = ui.harbor.hidden = true
  if (g.local || !g.ground || g.turn || g.round > 3 || g.phase !== 'aim' || board.voyage || board.ghost) return
  const b = active(g)
  const mark = (el, p) => {
    const pos = board.screen(p)
    el.style.left = pos.x + 'px'
    el.style.top = pos.y + 'px'
    el.hidden = false
  }
  let title, tip
  if (!ready(g)) {
    title = t('hud.depart')
    tip = b.lid === null ? t('coach.dragSide') : t('coach.dragLid')
    const x = b.lid === null ? -0.12 : -b.w
    const handle = (boat) => ({ ...point(boat, x, 0.28), y: b.h + (b.lid === null ? 0 : 0.36) })
    mark(ui.coachPoint, handle(b))
    mark(ui.harbor, handle({ ...b, x: g.start.x, z: target(g).z }))
  } else if (g.ground.exit != null && g.round === 1) {
    title = t('coach.practice')
    tip = dockTip(g)
  } else if (g.ground.orbit && b.angle === g.start.angle && !g.followUp) {
    title = t('coach.turn')
    tip = g.round === 1 ? t('coach.turnStart') : t('coach.turnAgain')
    mark(ui.coachPoint, { x: 0, z: 0, y: 0 })
  } else if (g.ground.long && b.extensions[g.gun] > 0.53) {
    title = t('coach.ruler')
    tip = t('coach.far')
    const r = lever(b, g.gun)
    mark(ui.coachPoint, leverPoint(b, g.gun, r.center, 0.08, r.tilt))
  } else if (g.ground.supplyLesson && g.supply && g.round === FIRST_SUPPLY_ROUND) {
    const s = g.supply
    title = t('coach.supply')
    const action = s.kind === 'repair' ? t('coach.repair') : t('coach.shield')
    tip = inSupply(g) ? action : t('coach.collect', { action })
    mark(ui.coachPoint, { ...s, y: s.y + 0.73 })
  } else if (g.ground.arcLesson && b.shims[g.gun] < 0.5) {
    title = t('coach.raise')
    tip = t('coach.raiseTip')
    const bar = ui.arc.getBoundingClientRect()
    ui.coachPoint.style.left = bar.right - 13 + 'px'
    ui.coachPoint.style.top = bar.top + bar.height / 2 + 'px'
    ui.coachPoint.hidden = false
  } else if (lastHint) {
    title = t('coach.landing')
    tip = lastHint
  } else return
  ui.lessonTitle.textContent = title
  ui.lessonText.textContent = tip
  note.hidden = false
}
export function landingHint(g, r) {
  if (g.local || g.turn || !g.ground) return
  const foe = target(g),
    b = active(g)
  const along = (r.hit.x - foe.x) * Math.cos(b.angle) - (r.hit.z - foe.z) * Math.sin(b.angle)
  if (r.opening?.damage || r.damage || r.lost || r.blocked) return ''
  if (r.part === 'cover') return t('coach.blocked')
  if (Math.abs(along) < 1.1) return t('coach.missed')
  return t(along < 0 ? 'coach.short' : 'coach.long')
}
