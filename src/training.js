import { active, target, point, lever, leverPoint, inSupply, FIRST_SUPPLY_ROUND } from './game.js'

// Advice follows the live match and disappears as soon as the action is clear.
export function ready(g) {
  return g.turn !== 0 || g.ground?.exit == null || g.round > 1 || !!g.ground.departed
}
export function coach(g, ui, board) {
  const note = ui.coach
  note.hidden = ui.coachPoint.hidden = ui.harbor.hidden = true
  if (!g.ground || g.turn || g.round > 3 || g.phase !== 'aim' || board.voyage || board.ghost) return
  const b = active(g)
  const mark = (el, p) => {
    const pos = board.screen(p)
    el.style.left = pos.x + 'px'
    el.style.top = pos.y + 'px'
    el.hidden = false
  }
  let title, tip
  if (!ready(g)) {
    title = '出港'
    tip = b.lid === null ? '拖住盒边黄圈，驶出粉笔码头' : '拖住盒盖黄圈，往出港圈移动'
    const x = b.lid === null ? -0.12 : -b.w
    const handle = (boat) => ({ ...point(boat, x, 0.28), y: b.h + (b.lid === null ? 0 : 0.36) })
    mark(ui.coachPoint, handle(b))
    mark(ui.harbor, handle({ ...b, x: -8.65, z: 0 }))
  } else if (g.stage === 0 && g.round === 1) {
    title = '试射'
    tip = '按住红钮蓄力，松开发射'
  } else if (g.ground.orbit && b.angle === g.start.angle && !g.followUp) {
    title = '转向'
    tip = g.round === 1 ? '按住黄圈，绕自己的船画弧' : '飞燕换位了，绕船画弧调整船头'
    mark(ui.coachPoint, { x: 0, z: 0, y: 0 })
  } else if (g.ground.long && b.extensions[g.gun] > 0.53) {
    title = '推尺'
    tip = '沿黄尺往盒里推，飞得更远'
    const r = lever(b, g.gun)
    mark(ui.coachPoint, leverPoint(b, g.gun, r.center, 0.08, r.tilt))
  } else if (g.ground.supplyLesson && g.supply && g.round === FIRST_SUPPLY_ROUND) {
    const s = g.supply
    title = '补给'
    const action = s.kind === 'repair' ? '开炮修补船身' : '开炮拿两面盾'
    tip = inSupply(g) ? action : '拖笔盒进圈，' + action
    mark(ui.coachPoint, { ...s, y: s.y + 0.73 })
  } else if (g.ground.arcLesson && b.shims[g.gun] < 0.5) {
    title = '垫高'
    tip = '把滑块往右拖，抬高支点越过书堆'
    const bar = ui.arc.getBoundingClientRect()
    ui.coachPoint.style.left = bar.right - 13 + 'px'
    ui.coachPoint.style.top = bar.top + bar.height / 2 + 'px'
    ui.coachPoint.hidden = false
  } else if (g.lastHint) {
    title = '落点'
    tip = g.lastHint
  } else return
  ui.lessonTitle.textContent = title
  ui.lessonText.textContent = tip
  note.hidden = false
}
export function learn(g, r) {
  if (g.turn || !g.ground) return
  const t = target(g),
    b = active(g)
  const along = (r.hit.x - t.x) * Math.cos(b.angle) - (r.hit.z - t.z) * Math.sin(b.angle)
  g.lastHint =
    r.opening?.damage || r.damage || r.lost || r.blocked
      ? ''
      : r.part === 'cover'
        ? '被挡住了，试着再垫高或绕开'
        : Math.abs(along) < 1.1
          ? '偏了一点，离船远些画弧能微调'
          : along < 0
            ? '试着多蓄一会儿力'
            : '飞过头了，下一炮轻一些'
}
