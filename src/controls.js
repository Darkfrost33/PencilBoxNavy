import { t } from './i18n.js'
import {
  active,
  inSupply,
  isCPU,
  RAD,
  deckLocal,
  lever,
  leverPoint,
  propose,
  accept,
  restore,
} from './game.js'
import * as audio from './sound.js'

// Follow the exact point of plastic that was grabbed. Project its two possible
// endpoints into the current view, so a sideways mouse movement is ignored.
export function slideAxis(board, b, j, hit) {
  const a = lever(b, j),
    pos = deckLocal(b, hit),
    z = pos.z - a.lip,
    y = pos.y - a.pivotY
  const along = z * Math.cos(a.tilt) - y * Math.sin(a.tilt)
  const height = z * Math.sin(a.tilt) + y * Math.cos(a.tilt)
  const ends = [0, 1].map((value) => {
    const copy = { ...b, extensions: [...b.extensions] }
    copy.extensions[j] = value
    const r = lever(copy, j)
    return board.screen(leverPoint(copy, j, along + r.center - a.center, height, r.tilt))
  })
  return { x: ends[1].x - ends[0].x, y: ends[1].y - ends[0].y }
}
const cursor = (drawing) =>
  'url("data:image/svg+xml,' +
  encodeURIComponent(
    '<svg width="42" height="42" viewBox="0 0 42 42" xmlns="http://www.w3.org/2000/svg"><circle cx="21" cy="21" r="19.8" fill="white" stroke="#152d48" stroke-width="2"/><g stroke-linejoin="round" stroke-width="1.6" stroke="#132d4d">' +
      drawing +
      '</g></svg>',
  ) +
  '") 21 21, crosshair'
const moveCursor = cursor(
  '<path fill="#34adff" d="M21 4L28 12H24V18H30V14L38 21L30 28V24H24V30H28L21 38L14 30H18V24H12V28L4 21L12 14V18H18V12H14Z"/>',
)
const rulerCursor = cursor(
  '<g transform="rotate(-33 21 21)"><rect x="6" y="17" width="30" height="12" fill="#ffbf23" rx="2"/><path d="M11 17v6m5-6v4m5-4v6m5-6v4m5-4v6M12 12h18M16 9l-4 3 4 3m10-6 4 3-4 3" fill="none"/></g>',
)
const turnCursor = cursor(
  '<g stroke="#132d4d" stroke-linejoin="round"><path d="M9 20a12 12 0 0 1 22-6M33 22a12 12 0 0 1-22 6" fill="none" stroke-width="6"/><path d="M9 20a12 12 0 0 1 22-6M33 22a12 12 0 0 1-22 6" fill="none" stroke="#ffb727" stroke-width="3"/><path d="M35 8l-1 12-11-5ZM7 34l1-12 11 5Z" fill="#ffb727" stroke-width="1.6"/></g>',
)
// Capture a screen-space pivot once. The initial pointer bearing is arbitrary:
// only the signed sweep rotates the ship, even across the ±π seam.
export function manualTurn(center, startX, startY) {
  const core = 12
  let lastX = startX - center.x,
    lastY = startY - center.y
  let anchored = Math.hypot(lastX, lastY) >= core,
    dragging = false,
    angle = 0
  return (x, y) => {
    if (!dragging && Math.hypot(x - startX, y - startY) < 3) return 0
    dragging = true
    const dx = x - center.x,
      dy = y - center.y
    if (Math.hypot(dx, dy) < core) {
      anchored = false
      return angle
    }
    if (anchored) {
      // Screen Y points down, while positive ship yaw turns counterclockwise.
      const cross = lastY * dx - lastX * dy
      const dot = lastX * dx + lastY * dy
      // A fast stroke can cross the centre between two pointer events.
      if (dot >= 0 || Math.abs(cross) > core * Math.hypot(dx - lastX, dy - lastY)) {
        angle += Math.atan2(cross, dot)
      }
    }
    lastX = dx
    lastY = dy
    anchored = true
    return Math.abs(angle) < 1e-6 ? 0 : angle
  }
}
export class Controls {
  constructor(ui, board, getGame, blocked, feedback, refresh) {
    Object.assign(this, { ui, board, getGame, blocked, feedback, refresh })
    this.history = []
    const sea = ui.sea
    // Chorded mouse buttons may produce pointermove, not a second pointerdown.
    const abort = (e) => {
      if (!this.pointer || (e.type !== 'contextmenu' && e.button !== 2 && !(e.buttons & 2))) return
      e.preventDefault()
      this.cancel()
      audio.play('click')
      this.feedback(t('drag.undo'), 0.84)
    }
    for (const type of ['mousedown', 'contextmenu', 'pointermove']) window.addEventListener(type, abort, true)
    sea.addEventListener('pointerdown', (e) => this.begin(e))
    sea.addEventListener('pointermove', (e) => this.drag(e))
    sea.addEventListener('pointerup', (e) => {
      if (this.pointer?.id !== e.pointerId) return
      this.drag(e)
      this.commit()
    })
    for (const event of ['pointercancel', 'lostpointercapture'])
      sea.addEventListener(event, (e) => {
        if (this.pointer?.id === e.pointerId) this.cancel()
      })
    sea.onpointerleave = () => (ui.objectHint.hidden = true)
    ui.undo.onclick = () => this.undo()
  }
  canAct() {
    const g = this.getGame()
    return !this.blocked() && !isCPU(g) && g.phase === 'aim' && !this.board.voyage
  }
  reset() {
    this.cancel()
    this.history = []
    this.sync()
  }
  sync() {
    const g = this.getGame()
    this.ui.undo.disabled =
      this.blocked() ||
      !this.history.length ||
      !!this.pointer ||
      !!this.board.voyage ||
      isCPU(g) ||
      g.phase !== 'aim'
    this.ui.objectHint.hidden = true
    if (!this.pointer)
      this.ui.sea.style.cursor =
        this.blocked() || g.phase !== 'aim' || isCPU(g) || this.board.voyage ? 'default' : 'crosshair'
  }
  begin(e) {
    if (e.button !== 0 || e.buttons & 2 || this.pointer || !this.canAct()) return
    const g = this.getGame(),
      b = active(g)
    const hit = !this.board.scope && this.board.hitTest(g.turn, e.clientX, e.clientY)
    const mode = hit?.gun !== undefined ? 'ruler' : hit ? 'move' : 'aim'
    if (g.followUp && (mode !== 'ruler' || hit.gun < g.gun)) {
      this.feedback(t('drag.second'), 1)
      return
    }
    this.ui.notice.classList.remove('show')
    this.ui.cancelTip.hidden = e.pointerType !== 'mouse'
    this.pointer = { id: e.pointerId, mode, hit, x: e.clientX, y: e.clientY }
    if (mode === 'aim') this.pointer.turn = this.board.scope
      ? (x) => (e.clientX - x) * 24 * RAD / Math.max(420, this.board.w)
      : manualTurn(this.board.screen(b), e.clientX, e.clientY)
    if (mode === 'ruler') this.pointer.axis = slideAxis(this.board, b, hit.gun, hit.point)
    this.ui.sea.setPointerCapture(e.pointerId)
    this.ui.sea.style.cursor = mode === 'ruler' ? rulerCursor : mode === 'move' ? moveCursor : turnCursor
    this.board.locked = true
    this.sync()
    audio.play(mode === 'ruler' ? 'wood' : 'key')
    this.drag(e)
  }
  drag(e) {
    const g = this.getGame(),
      x = e.clientX,
      y = e.clientY
    const p = this.pointer
    if (!p) {
      if (e.pointerType === 'mouse' && !this.board.scope && this.canAct()) {
        const hit = this.board.hitTest(g.turn, x, y)
        const ruler = hit?.gun !== undefined
        const hint = this.ui.objectHint
        const locked = g.followUp && (!ruler || hit.gun < g.gun)
        this.ui.sea.style.cursor = locked
          ? 'not-allowed'
          : ruler
            ? rulerCursor
            : hit
              ? moveCursor
              : 'crosshair'
        hint.hidden = !hit
        if (hit) {
          hint.textContent = locked ? t('drag.lock') : ruler ? t('drag.ruler') : t('drag.case')
          hint.className = ruler ? 'adjust' : ''
          hint.style.left = Math.min(innerWidth - 99, x + 22) + 'px'
          hint.style.top = Math.max(6, y - 45) + 'px'
        }
      }
      return
    }
    if (e.pointerId !== p.id) return
    const b = active(g),
      mode = p.mode
    let action
    if (mode === 'ruler') {
      const { gun } = p.hit,
        axis = p.axis
      const change = ((x - p.x) * axis.x + (y - p.y) * axis.y) / Math.max(1, axis.x ** 2 + axis.y ** 2)
      const value = Math.round((b.extensions[gun] + change) * 100) / 100
      action = propose(g, mode, { gun, value })
      const notch = Math.round(action.pose.extensions[gun] * 10)
      if (p.notch !== undefined && notch !== p.notch) audio.play('slide')
      p.notch = notch
    } else if (mode === 'move') {
      const start = p.hit.point,
        pt = this.board.pick(x, y, start.y)
      if (!pt) return
      const moved = Math.hypot(x - p.x, y - p.y) >= 3
      action = propose(g, mode, { dx: moved ? pt.x - start.x : 0, dz: moved ? pt.z - start.z : 0 })
    } else {
      // Pointer coordinates have subpixel noise. Keep full precision while
      // tracking, but avoid a spurious extra AP at an exact cost boundary.
      const angle = (Math.round((p.turn(x, y) / RAD) * 1000) * RAD) / 1000
      action = propose(g, mode, { angle })
    }
    this.board.ghost = action
    const tip = this.ui.dragCost
    const desc =
      mode === 'move'
        ? g.recon
          ? t('world.commitMove')
          : inSupply(g, action.pose)
            ? t('drag.preview', { item: g.supply.label })
            : Math.hypot(action.pose.x - g.start.x, action.pose.z - g.start.z) >= 2 && g.cpu
              ? t('drag.evade')
              : t('drag.move')
        : mode === 'aim'
          ? action.cost
            ? action.pose.angle > b.angle
              ? t('drag.ccw')
              : t('drag.cw')
            : t('drag.turn')
          : action.pose.extensions[action.gun] === b.extensions[action.gun]
            ? t('drag.rulerTip')
            : action.pose.extensions[action.gun] > b.extensions[action.gun]
              ? t('drag.extend')
              : t('drag.retract')
    tip.textContent = action.issue
      ? t('drag.invalid', { issue: action.issue })
      : action.sprint
        ? t('drag.sprint', { action: desc })
        : action.cost > 0 ? t('drag.cost', { action: desc, cost: action.cost }) : desc
    tip.hidden = false
    tip.classList.toggle('denied', !!action.issue)
    const hint = this.ui.gestureHint
    hint.hidden = false
    const gap = mode === 'ruler' || this.ui.cancelTip.hidden ? 48 : 29
    const h = hint.offsetHeight,
      w = hint.offsetWidth
    hint.style.left = Math.max(5, Math.min(innerWidth - w - 5, x - w / 2)) + 'px'
    hint.style.top = Math.min(innerHeight - h - 6, y < gap + h + 6 ? y + gap : y - gap - h) + 'px'
    this.refresh()
  }
  release() {
    const id = this.pointer?.id
    this.pointer = null
    this.board.ghost = null
    this.board.locked = false
    this.ui.gestureHint.hidden = this.ui.dragCost.hidden = this.ui.cancelTip.hidden = true
    if (id !== undefined && this.ui.sea.hasPointerCapture(id)) this.ui.sea.releasePointerCapture(id)
  }
  commit() {
    const a = this.board.ghost
    if (!this.pointer || !a) return this.cancel()
    this.release()
    this.apply(a)
  }
  nudge(mode, direction) {
    if (!this.board.scope || !this.canAct() || this.pointer) return
    const g = this.getGame()
    const args = mode === 'aim' ? { angle: direction * 0.2 * RAD }
      : { value: active(g).extensions[g.gun] + direction * 0.1 }
    this.apply(propose(g, mode, args))
  }
  apply(a) {
    const g = this.getGame()
    if (a.issue) {
      audio.play('deny')
      this.feedback(t('drag.cancel', { issue: a.issue }), 0.9)
    } else if (a.cost > 1e-6 && accept(g, a)) {
      if (a.sprint) this.feedback(t('hud.sprint'), 1.4)
      // Exploring new water is irreversible. Keep ruler and aim undo available.
      if (g.recon && a.mode === 'move') this.history.length = 0
      else this.history.push(a.from)
      this.replicate?.(a)
      if (a.mode !== 'aim') this.board.travel(a, g)
      audio.play(a.mode === 'move' ? 'sail' : a.mode === 'ruler' ? 'click' : 'turn')
    } else if (a.mode === 'aim') this.feedback(t(this.board.scope ? 'scope.drag' : 'drag.turnTip'), 1.3)
    this.board.shadows()
    this.refresh()
  }
  cancel() {
    if (!this.pointer) return
    this.release()
    this.refresh()
  }
  undo() {
    if (!this.canAct() || this.pointer || !this.history.length) return
    const g = this.getGame(),
      state = this.history.pop()
    restore(g, state)
    this.replicate?.(null)
    this.board.shadows()
    audio.play('click')
    this.refresh()
  }
}
