import {
  active,
  inSupply,
  clamp,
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
// Clockwise is positive screen travel. Neither the tap location nor
// the opponent participates, so no tap can reveal a firing solution.
export function manualTurn(pixels, width) {
  const distance = Math.max(0, Math.abs(pixels) - 3)
  return -Math.sign(pixels) * Math.min(180, distance * clamp(360 / width, 0.24, 0.68)) * RAD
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
      this.feedback('已取消 · 体力不变', 0.84)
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
    const hit = this.board.hitTest(g.turn, e.clientX, e.clientY)
    const mode = hit?.gun !== undefined ? 'ruler' : hit ? 'move' : 'aim'
    if (g.followUp && (mode !== 'ruler' || hit.gun < g.gun)) {
      this.feedback('请拖动第二把尺子', 1)
      return
    }
    this.ui.notice.classList.remove('show')
    this.ui.cancelTip.hidden = e.pointerType !== 'mouse'
    this.pointer = { id: e.pointerId, mode, hit, x: e.clientX, y: e.clientY }
    if (mode === 'ruler') this.pointer.axis = slideAxis(this.board, b, hit.gun, hit.point)
    this.ui.sea.setPointerCapture(e.pointerId)
    this.ui.sea.style.cursor = mode === 'ruler' ? rulerCursor : mode === 'move' ? moveCursor : 'ew-resize'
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
      if (e.pointerType === 'mouse' && this.canAct()) {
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
          hint.textContent = locked ? '已锁定' : ruler ? '推拉尺子' : '移动笔盒'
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
      const angle = manualTurn(x - p.x, this.board.w)
      action = propose(g, mode, { angle })
      // Keep the last legal pose on the desk, but reject the whole gesture if released in red.
      if (!action.issue) p.lastPose = action.pose
      else action.pose = p.lastPose || b
      this.board.shadows()
    }
    this.board.ghost = action
    const tip = this.ui.dragCost
    const desc =
      mode === 'move'
        ? inSupply(g, action.pose)
          ? '预览' + g.supply.label
          : Math.hypot(action.pose.x - g.start.x, action.pose.z - g.start.z) >= 2 && g.cpu
            ? '机动避瞄'
            : '移动'
        : mode === 'aim'
          ? action.cost
            ? x < p.x
              ? '↶ 左转'
              : '右转 ↷'
            : '左右拖动转向'
          : action.pose.extensions[action.gun] === b.extensions[action.gun]
            ? '收进远射 · 伸出重击'
            : action.pose.extensions[action.gun] > b.extensions[action.gun]
              ? '伸尺 · 重击'
              : '收尺 · 远射'
    tip.textContent = action.issue
      ? action.issue + ' · 松手取消'
      : action.sprint
        ? desc + ' · 冲刺免费'
        : desc + (action.cost > 0 ? '  −' + action.cost + ' 点' : '')
    tip.hidden = false
    tip.classList.toggle('denied', !!action.issue)
    tip.style.left = Math.min(innerWidth - 103, Math.max(103, x)) + 'px'
    tip.style.top = Math.max(37, y - (mode === 'ruler' ? 72 : 48)) + 'px'
    this.refresh()
  }
  release() {
    const id = this.pointer?.id
    this.pointer = null
    if (this.board.ghost?.mode === 'aim') this.board.shadows()
    this.board.ghost = null
    this.board.locked = false
    this.ui.dragCost.hidden = this.ui.cancelTip.hidden = true
    if (id !== undefined && this.ui.sea.hasPointerCapture(id)) this.ui.sea.releasePointerCapture(id)
  }
  commit() {
    const g = this.getGame(),
      a = this.board.ghost
    if (!this.pointer || !a) return this.cancel()
    this.release()
    if (a.issue) {
      audio.play('deny')
      this.feedback(a.issue + '，已取消', 0.9)
    } else if (a.cost > 1e-6 && accept(g, a)) {
      if (a.sprint) this.feedback('接力冲刺 · 体力已返还', 1.4)
      this.history.push(a.from)
      this.replicate?.(a)
      if (a.mode !== 'aim') this.board.travel(a)
      audio.play(a.mode === 'move' ? 'sail' : a.mode === 'ruler' ? 'click' : 'turn')
    } else if (a.mode === 'aim') this.feedback('按住桌面，左右拖动转向', 1.3)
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
