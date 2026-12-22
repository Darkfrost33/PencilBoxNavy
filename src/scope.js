import { active, isCPU, rivals, RAD } from './game.js'
import { detected } from './recon.js'
import { wind } from './grounds.js'
import { t } from './i18n.js'

export function toggleScope(board, ids) {
  board.scope = !board.scope
  ids.objectHint.hidden = true
  ids.notice.classList.remove('show')
  board.shadows()
}

// Read the range of the opponent nearest the sight line, independently of
// the AI's choice of opponent. Never change aim, power or the active target.
export function sightRange(g, pose, board) {
  let nearest = Infinity, range
  const { x, y } = board.scopeCenter
  for (const other of rivals(g)) {
    if (!detected(g, other)) continue
    const dx = other.x - pose.x, dz = other.z - pose.z
    if (dx * Math.cos(pose.angle) - dz * Math.sin(pose.angle) <= 0) continue
    const p = board.screen({ ...other, y: other.y + other.h * 0.5 })
    const offset = Math.abs(p.x - x)
    if (offset >= nearest || offset > x || Math.abs(p.y - y) > y) continue
    nearest = offset
    range = Math.hypot(dx, dz)
  }
  return range
}

const write = (node, value) => {
  if (node.textContent !== value) node.textContent = value
}
export function syncScope(g, ids, board) {
  const arena = !!g.ground?.arena
  const enabled = arena && !isCPU(g) && (g.phase === 'aim' || g.phase === 'charge')
  if (!enabled) board.scope = false
  const on = board.scope
  ids.rangeTools.hidden = !enabled
  ids.chartBtn.hidden = !g.naval || !enabled
  ids.chartBtn.disabled = !!board.voyage || g.phase !== 'aim'
  ids.powerNote.hidden = !arena
  ids.game.classList.toggle('scoped', on)
  ids.sight.hidden = ids.scopeRig.hidden = !on
  ids.scopeBtn.setAttribute('aria-pressed', String(on))
  write(ids.scopeBtn.querySelector('span'), t(on ? 'scope.exit' : 'scope.enter'))
  if (!enabled) return
  ids.scopeBtn.disabled = !!board.voyage || g.phase !== 'aim'
  if (!on) return
  const boat = active(g)
  const slide = Math.round(boat.extensions[g.gun] * 100)
  const locked = g.phase !== 'aim' || boat.detained || !g.ap
  ids.pullRuler.disabled = locked || slide === 0
  ids.pushRuler.disabled = locked || slide === 100
  write(ids.scopeSlide, t('scope.ruler', { value: slide }))
}

export function renderSight(g, ids, board) {
  if (!board.scope) {
    // Portrait mode rotates the whole chart, including the crosswind.
    const arrow = board.yaw < -1 ? (wind(g) > 0 ? '→' : '←') : (wind(g) > 0 ? '↓' : '↑')
    write(ids.wind, t('scope.wind', { arrow, value: Math.abs(wind(g)).toFixed(1) }))
    return
  }
  const boat = active(g)
  const pose = board.ghost?.mode === 'aim' ? board.ghost.pose : boat
  const degrees = ((90 - pose.angle / RAD) % 360 + 360) % 360
  write(ids.bearingDial, t('scope.heading', { degrees: (Math.round(degrees * 10) % 3600 / 10).toFixed(1) }))
  if (!board.scopeCenter) return
  const d = sightRange(g, pose, board)
  write(ids.scopeRange, d == null ? t('scope.empty') : t('scope.range', { distance: (d * 0.05).toFixed(2) }))
  // Wind acts along world Z. Its direction changes on the sight as the boat turns.
  const drift = wind(g) * Math.cos(pose.angle)
  const arrow = Math.abs(drift) < 0.05 ? '↕' : drift > 0 ? '→' : '←'
  const previous = Number.isFinite(boat.lastPower)
    ? '   ·   ' + t('scope.previous', { power: Math.round(boat.lastPower * 100) }) : ''
  write(ids.scopeWind, t('scope.wind', { arrow, value: Math.abs(drift).toFixed(1) }) + previous)
}
