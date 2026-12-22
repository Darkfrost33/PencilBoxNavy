import { period } from './guard.js'
import { AP, combat, ended, active, accept, propose, restore, prepareTurn } from './game.js'
import { MAX_SHIELDS, SHIELD_PAIR } from './roster.js'

const valid = (n, max) => Number.isInteger(n) && n >= 0 && n < max
const bounded = (n, max = 1) => Number.isFinite(n) && Math.abs(n) <= max
const unit = (n) => bounded(n) && n >= 0

const parts = ['painted', 'spent', 'stuck', 'detained', 'sprinted', 'evaded']
const checkpoint = (b) => ({
  hp: b.hp,
  shield: b.shield,
  offset: b.offset,
  flags: parts.map((k) => !!b[k]),
  disabled: b.disabled,
  extensions: b.extensions,
  shims: b.shims,
  springEnd: b.springEnd || 0,
  springCount: b.springCount || 0,
  resupply: b.resupply || 0,
  lastPickup: b.lastPickup || null,
})
function validBoat(b, state) {
  if (
    !state ||
    !valid(state.hp, b.max + 1) ||
    !valid(state.shield, MAX_SHIELDS + 1) ||
    state.shield > b.shield + SHIELD_PAIR ||
    !unit(state.offset) ||
    !valid(state.springCount, combat.springLimit + 1) ||
    ![-1, 0, 1].includes(state.springEnd) ||
    !valid(state.resupply, 1e6) ||
    ![null, 'shield', 'repair'].includes(state.lastPickup)
  )
    return false
  const check = (a, n, f) => Array.isArray(a) && a.length === n && a.every(f)
  if (
    !check(state.extensions, b.guns.length, unit) ||
    !check(state.shims, b.guns.length, (n) => bounded(n)) ||
    !check(state.flags, parts.length, (x) => typeof x === 'boolean') ||
    !Array.isArray(state.disabled) ||
    state.disabled.length >= b.guns.length ||
    !state.disabled.every((j) => valid(j, b.guns.length))
  )
    return false
  return true
}
function restoreBoat(b, state) {
  for (const k of [
    'hp',
    'shield',
    'offset',
    'extensions',
    'shims',
    'disabled',
    'springEnd',
    'springCount',
    'resupply',
    'lastPickup',
  ])
    b[k] = state[k]
  parts.forEach((k, i) => (b[k] = state.flags[i]))
}

export class Duel {
  constructor(side, send, fail) {
    this.side = side
    this.send = send
    this.fail = fail
    this.queue = []
    this.serial = 0
  }
  receive(m) {
    if (
      !m ||
      !['act', 'undo', 'fire', 'state'].includes(m.type) ||
      (m.type === 'state' && !this.side) ||
      this.queue.length >= 160
    )
      return this.fail()
    this.queue.push(m)
  }
  action(a) {
    const { pose, from, gun, mode } = a
    this.send({
      type: 'act',
      serial: this.serial,
      mode,
      gun,
      value: pose.extensions[gun],
      angle: pose.angle - from.angle,
      dx: pose.x - from.x,
      dz: pose.z - from.z,
    })
  }
  undo() {
    this.send({ type: 'undo', serial: this.serial })
  }
  fire(g, p) {
    this.send({
      type: 'fire',
      serial: this.serial,
      p,
      seed: g.shotSeed,
      clock: g.shieldTime,
      shim: active(g).shims[g.gun],
    })
  }
  // Replay only committed steps, in order, after any earlier animation.
  pump(g, controls, board, shoot, refresh) {
    if (g.phase !== 'aim' || board.voyage || !this.queue.length) return
    const m = this.queue.shift()
    if (g.turn === this.side || m.from !== g.turn || m.serial !== this.serial) return this.fail()
    if (m.type === 'act') {
      if (
        !['move', 'aim', 'ruler'].includes(m.mode) ||
        !valid(m.gun, active(g).guns.length) ||
        !unit(m.value) ||
        // A light hull can afford a continuous turn beyond half a circle.
        // propose() still checks the full sweep against stamina and obstacles.
        !bounded(m.angle, 2 * Math.PI) ||
        !bounded(m.dx, 10) ||
        !bounded(m.dz, 10)
      )
        return this.fail()
      const a = propose(g, m.mode, m)
      if (a.cost <= 0 || !accept(g, a)) return this.fail()
      controls.history.push(a.from)
      if (a.mode !== 'aim') board.travel(a)
    } else if (m.type === 'undo' && controls.history.length) {
      restore(g, controls.history.pop())
    } else if (
      m.type === 'fire' &&
      unit(m.p) &&
      unit(m.seed) &&
      bounded(m.shim) &&
      bounded(m.clock, period) &&
      m.clock >= 0
    ) {
      active(g).shims[g.gun] = m.shim
      g.shieldTime = m.clock
      shoot(m.p, m.seed)
    } else return this.fail()
    if (!this.side) this.send(m, m.from)
    board.shadows()
    refresh()
  }
  // The guest waits at the end of the animation for a host checkpoint.
  // Frame rates, hit stops and optional close-ups can differ on each device.
  settle(g) {
    if (!this.side) {
      this.out = new Set(g.boats.filter((b) => !b.hp).map((b) => b.side))
      this.send({
        type: 'state',
        serial: this.serial,
        turn: g.turn,
        foe: g.foe,
        lastHit: g.lastHit ?? null,
        gun: g.gun,
        round: g.round,
        follow: !!g.followUp,
        ap: g.ap,
        boats: g.boats.map(checkpoint),
        props: g.props.map((o) => !!o.spent),
      })
    } else {
      const m = this.queue.shift()
      if (
        m?.type !== 'state' ||
        m.serial !== this.serial ||
        !valid(m.turn, g.boats.length) ||
        !valid(m.foe, g.boats.length) ||
        (m.lastHit !== null && !valid(m.lastHit, g.boats.length)) ||
        !valid(m.gun, g.boats[m.turn].guns.length) ||
        !valid(m.round, 1e6) ||
        !valid(m.ap, AP + 1) ||
        typeof m.follow !== 'boolean' ||
        !Array.isArray(m.boats) ||
        m.boats.length !== g.boats.length ||
        !Array.isArray(m.props) ||
        m.props.length !== g.props.length ||
        !g.boats.every((b, i) => validBoat(b, m.boats[i]))
      )
        return this.fail()
      // Do not partially apply a checkpoint if a later seat failed validation.
      g.boats.forEach((b, i) => restoreBoat(b, m.boats[i]))
      g.props.forEach((o, i) => (o.spent = !!m.props[i]))
      Object.assign(g, {
        turn: m.turn,
        foe: m.foe,
        lastHit: m.lastHit,
        gun: m.gun,
        round: m.round,
        ap: m.ap,
        followUp: m.follow,
      })
      g.phase = ended(g) ? 'over' : 'aim'
      if (g.phase === 'aim' && !g.followUp) prepareTurn(g)
    }
    this.serial++
    return true
  }
}
