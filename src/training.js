import { t } from './i18n.js'
import { active, target, point, lever, leverPoint, inSupply, FIRST_SUPPLY_ROUND } from './game.js'

// Advice follows the live match and disappears as soon as the action is clear.
export function ready(g) {
  return g.turn !== 0 || g.ground?.exit == null || g.round > 1 || !!g.ground.departed
}
export function coach(g, ui, board) {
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
    mark(ui.harbor, handle({ ...b, x: -8.65, z: 0 }))
  } else if (g.ground.exit != null && g.round === 1) {
    title = t('coach.practice')
    tip = t('coach.fire')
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
  } else if (g.lastHint) {
    title = t('coach.landing')
    tip = g.lastHint
  } else return
  ui.lessonTitle.textContent = title
  ui.lessonText.textContent = tip
  note.hidden = false
}
export function learn(g, r) {
  if (g.local || g.turn || !g.ground) return
  const foe = target(g),
    b = active(g)
  const along = (r.hit.x - foe.x) * Math.cos(b.angle) - (r.hit.z - foe.z) * Math.sin(b.angle)
  g.lastHint =
    r.opening?.damage || r.damage || r.lost || r.blocked
      ? ''
      : r.part === 'cover'
        ? t('coach.blocked')
        : Math.abs(along) < 1.1
          ? t('coach.missed')
          : along < 0
            ? t('coach.short')
            : t('coach.long')
}
