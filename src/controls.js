import {
  active,
  target,
  isCPU,
  bearing,
  local,
  lever,
  leverPoint,
  pivot,
  propose,
  accept,
  restore,
} from './game.js'
import * as audio from './sound.js'

// Follow the exact point of plastic that was grabbed. Project its two possible
// endpoints into the current view, so a sideways mouse movement is ignored.
export function slideAxis(board, b, j, hit) {
  const a = lever(b, j),
    z = local(b, hit).z - a.lip,
    y = hit.y - pivot(b, j).y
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
export class Controls {
  constructor(ui, board, getGame, blocked, feedback, refresh) {
    Object.assign(this, { ui, board, getGame, blocked, feedback, refresh })
    this.history = []
    const sea = ui.sea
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
      !this.history.length || !!this.pointer || !!this.board.voyage || isCPU(g) || g.phase !== 'aim'
    if (!this.pointer)
      this.ui.sea.style.cursor = g.phase !== 'aim' || isCPU(g) || this.board.voyage ? 'default' : 'crosshair'
  }
  begin(e) {
    if (e.button !== 0 || this.pointer || !this.canAct()) return
    const g = this.getGame(),
      b = active(g)
    const hit = this.board.hitTest(g.turn, e.clientX, e.clientY)
    const mode = hit?.gun !== undefined ? 'ruler' : hit ? 'move' : 'aim'
    if (g.gun && (mode !== 'ruler' || hit.gun < g.gun)) {
      this.feedback('请拖动第二把尺子', 1)
      return
    }
    this.ui.notice.classList.remove('show')
    this.pointer = { id: e.pointerId, mode, hit, x: e.clientX, y: e.clientY }
    if (mode === 'ruler') this.pointer.axis = slideAxis(this.board, b, hit.gun, hit.point)
    this.ui.sea.setPointerCapture(e.pointerId)
    this.ui.sea.style.cursor = mode === 'aim' ? 'crosshair' : 'grabbing'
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
        this.ui.sea.style.cursor = hit?.gun !== undefined ? 'grab' : hit ? 'move' : 'crosshair'
        this.ui.sea.title =
          hit?.gun !== undefined ? '沿尺子推拉 · 收进远射，伸出重击' : hit ? '拖动铅笔盒' : '点桌面转向'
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
      const pt = this.board.hitTest(target(g).side, x, y)?.point || this.board.pick(x, y)
      if (!pt) return
      action = propose(g, mode, {
        angle: Math.hypot(pt.x - b.x, pt.z - b.z) < 1 ? 0 : bearing(b, pt, b.guns[0]),
      })
    }
    this.board.ghost = action
    const tip = this.ui.dragCost
    const desc =
      mode === 'move'
        ? '移动'
        : mode === 'aim'
          ? '转向'
          : action.pose.extensions[action.gun] === b.extensions[action.gun]
            ? '收进远射 · 伸出重击'
            : action.pose.extensions[action.gun] > b.extensions[action.gun]
              ? '伸尺 · 重击'
              : '收尺 · 远射'
    tip.textContent = action.issue
      ? action.issue + ' · 松手取消'
      : desc + (action.cost > 0 ? '  −' + Number(action.cost.toFixed(2)) + ' 点' : '')
    tip.hidden = false
    tip.classList.toggle('denied', !!action.issue)
    tip.style.left = Math.min(innerWidth - 103, Math.max(103, x)) + 'px'
    tip.style.top = Math.max(37, y - (mode === 'ruler' ? 72 : 48)) + 'px'
    this.refresh()
  }
  release() {
    const id = this.pointer?.id
    this.pointer = null
    this.board.ghost = null
    this.board.locked = false
    this.ui.dragCost.hidden = true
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
      this.history.push(a.from)
      this.board.travel(a)
      audio.play(a.mode === 'move' ? 'sail' : a.mode === 'ruler' ? 'click' : 'turn')
    }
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
    this.board.shadows()
    audio.play('click')
    this.refresh()
  }
}
