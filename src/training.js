import { active, target, createMatch, RAD, bearing, point, lever, leverPoint, AP } from './game.js'
import { HERO } from './roster.js'
export const lessons = [
  { title: '粉笔码头', verb: '移动', mode: 'move', hint: '拖住蓝盒上的黄圈，移到绿色出港圈' },
  { title: '定点试射', verb: '蓄力', mode: 'charge', hint: '按住红钮蓄力，松开发射，击中红船' },
  { title: '绕行靶船', verb: '转向', mode: 'aim', hint: '点红船中间，让尺子对准它' },
  { title: '远近两靶', verb: '调尺', mode: 'ruler', hint: '把黄尺往盒里推，再击中远靶' },
]
const stampKey = 'pencilbox.training.v1'
export function stamps() {
  try {
    return Number(localStorage.getItem(stampKey)) & 15
  } catch {
    return 0
  }
}
const berth = { x: -8, z: -0.8 }
const pier = (x, z, w, d) => ({ kind: 'dock', x, z, w, d, h: 1.42 })
export function practice(index) {
  const g = createMatch([0, 0], false, [HERO, 9])
  g.lesson = { ...lessons[index], index, step: 0 }
  g.supply = null
  g.ground = {
    name: g.lesson.title,
    blocks:
      index === 0
        ? [pier(-3.54, 3.95, 1.28, 4.95), pier(-7.87, 6.36, 9.95, 1.25), pier(-12.18, 3.95, 1.28, 4.95)]
        : [],
  }
  Object.assign(active(g), { x: -8, z: index === 0 ? 3.43 : 0, angle: 0 })
  Object.assign(target(g), { x: index === 3 ? 10 : 6, z: index === 0 ? berth.z : 0, angle: Math.PI })
  if (index === 2) orbit(g, 1)
  if (index === 3) active(g).extensions[0] = 0.85
  return g
}
function orbit(g, sign) {
  const a = sign * 21 * RAD
  Object.assign(target(g), {
    x: active(g).x + 14.6 * Math.cos(a),
    z: active(g).z - 14.6 * Math.sin(a),
    angle: Math.PI + a,
  })
}
export function ready(g, b = active(g)) {
  if (!g.lesson) return true
  switch (g.lesson.index) {
    case 0:
      return Math.hypot(b.x - berth.x, b.z - berth.z) <= 1.12
    case 1:
      return true
    case 2:
      return Math.abs(bearing(b, target(g), 0)) < 7 * RAD
    case 3:
      return g.lesson.step ? b.extensions[0] >= 0.72 : b.extensions[0] <= 0.28
  }
}
export function instruction(g) {
  const l = g.lesson
  if (!l) return ''
  if (g.phase === 'charge') return '松开发射'
  if (!ready(g)) return l.index === 3 && l.step ? '把黄尺往盒外拉，再击中近靶' : l.hint
  if (l.index === 0) return '已出港！按住红钮，松手试射'
  if (l.index === 2) return '对准了！发射，让靶船换位'
  if (l.index === 3) return l.feedback || (l.step ? '伸尺打近靶，试着少用点力' : '收尺打远靶，试着多用点力')
  return l.feedback || l.hint
}
export function lessonShot(g, result) {
  const l = g.lesson
  g.phase = 'aim'
  g.ap = AP
  if ((l.index === 1 || l.index === 3) && !result.damage) {
    l.feedback = result.hit.x < target(g).x ? '差一点，试着再用力些' : '飞过头了，试着轻一点'
    return {}
  }
  if (l.index < 2 || l.step) {
    try {
      localStorage.setItem(stampKey, stamps() | (1 << l.index))
    } catch {}
    return { done: true }
  }
  l.step = 1
  l.feedback = ''
  const from = { ...target(g) }
  if (l.index === 2) orbit(g, -1)
  else target(g).x = 2
  return { travel: { mode: 'move', side: 1, from, pose: { ...target(g) }, cost: 4, orbit: l.index === 2 } }
}
export function lessonUI(g, ui, board) {
  const l = g.lesson
  ui.coach.hidden = !l || !['aim', 'charge'].includes(g.phase)
  ui.coachPoint.hidden = true
  ui.harbor.hidden = true
  if (ui.coach.hidden) return
  ui.lessonTitle.textContent = l.index + 1 + '/4　' + l.verb
  ui.lessonText.textContent = board.voyage?.side === 1 ? '靶船换位中…' : instruction(g)
  if (board.voyage || g.phase !== 'aim') return
  const place = (el, p) => {
    const pos = board.screen(p)
    el.style.left = pos.x + 'px'
    el.style.top = pos.y + 'px'
    el.hidden = false
  }
  if (l.index === 0 && !ready(g))
    place(ui.harbor, { ...point({ ...active(g), ...berth }, -2.1, 0.12), y: 1.25 })
  if (ready(g) || board.ghost) return
  const b = active(g)
  if (l.index === 0) place(ui.coachPoint, { ...point(b, -2.1, 0.12), y: 1.25 })
  if (l.index === 2) place(ui.coachPoint, { ...target(g), y: 0.55 })
  if (l.index === 3) {
    const r = lever(b)
    place(ui.coachPoint, leverPoint(b, 0, r.center, 0.08, r.tilt))
  }
}
