import { active, isCPU } from '../core/state.js'
import { accept, restore } from '../core/actions.js'
import { applyBounce, applyImpact } from '../core/combat.js'
import { chargeDomain, domainShot } from '../core/domain.js'
import { commitPosition, finishShot, ready } from '../core/turns.js'
import { advance } from '../effects.js'
import { period } from '../guard.js'
import { launch } from '../physics.js'
import { homeChart, observeFleet, detected } from '../recon.js'
import { ComputerTurn } from './computer.js'
import { startMovement, advanceMovement, displayState } from './movement.js'

const SNAP_TIME = 0.085

function recoveryTime(flight, reduced) {
  const hit = flight.result
  if (flight.sinking && !reduced) return hit.fall ? 2.46 : 1.97
  if (hit.part === 'relay') return 1.55
  return hit.damage > 12 ? 0.98 : 0.88
}

// One owner for a live match, including the short-lived state between turns.
// Rendering is optional. Advancing this clock alone resolves AI, fog, physical
// contacts, secondary barrels, and the handoff to the next surviving seat.
export class BattleSession {
  constructor(state, { random = Math.random, reduced = false, closeups = false, events = {} } = {}) {
    Object.assign(this, { state, random, reduced, closeups, events })
    this.stats = state.boats.map(() => ({ shots: 0, hits: 0 }))
    this.history = []
    this.voyage = this.flight = this.computer = null
    this.scored = false
    this.snapTime = 0
  }

  get cpuTurn() { return this.state.phase !== 'over' && isCPU(this.state) }
  get display() { return displayState(this.state, this.voyage) }
  get kick() { return Math.min(1, this.snapTime / SNAP_TIME) ** 2 }

  setCloseups(enabled) {
    this.closeups = enabled
    if (!enabled && this.flight) {
      this.flight.fxAge = undefined
      this.flight.cinema = null
    }
  }

  setShim(value) {
    const g = this.state
    if (g.phase !== 'aim' || this.cpuTurn || this.voyage) return false
    if (!Number.isFinite(value) || Math.abs(value) > 1) return false
    active(g).shims[g.gun] = value
    return true
  }

  apply(action) {
    const g = this.state
    if (this.cpuTurn || this.voyage || !accept(g, action)) return false
    if (g.recon && action.mode === 'move') this.history.length = 0
    else this.history.push(action.from)
    if (action.mode !== 'aim') this.travel(action)
    return true
  }

  undo() {
    if (this.state.phase !== 'aim' || this.cpuTurn || this.voyage || !this.history.length) return false
    restore(this.state, this.history.pop())
    return true
  }

  travel(action) {
    this.voyage = startMovement(this.state, action, this.reduced)
    this.events.travel?.(this.voyage, action)
  }

  startCharge() {
    const g = this.state
    if (g.phase !== 'aim' || this.voyage || !ready(g)) return false
    g.phase = 'charge'
    this.events.charge?.()
    return true
  }

  cancelCharge() {
    if (this.state.phase !== 'charge' || this.cpuTurn) return false
    this.state.phase = 'aim'
    return true
  }

  // Recorded demonstrations can fire directly from aim.
  shoot(power, seed) {
    const g = this.state
    if (this.voyage || !['aim', 'charge'].includes(g.phase) || !ready(g)) return false
    if (!Number.isFinite(power) || power < 0 || power > 1) return false
    g.shotSeed = seed ?? this.random()
    const b = active(g), before = b.shield
    b.lastPower = this.power = power
    const pickup = commitPosition(g)
    g.domain = domainShot(g, power)
    this.history.length = 0
    this.stats[g.turn].shots++
    this.snapTime = 0
    g.phase = 'snap'
    this.events.shot?.({ pickup, gained: b.shield - before })
    return true
  }

  update(dt) {
    const { state: g, events } = this
    if (g.phase === 'over') return
    const visible = homeChart(g)?.visible
    if (g.phase === 'aim' || g.phase === 'charge') g.shieldTime = (g.shieldTime + dt) % period
    if (this.voyage) {
      if (advanceMovement(this.voyage, dt)) {
        this.voyage = null
        events.travel?.(null)
        events.change?.()
      }
    } else if (this.cpuTurn && (g.phase === 'aim' || g.phase === 'charge')) {
      this.computer ??= new ComputerTurn(g, this.random)
      this.computer.update(this, dt)
    }
    if (g.phase === 'snap') {
      this.snapTime += dt
      if (this.snapTime >= SNAP_TIME) {
        g.phase = 'flight'
        this.flight = launch(g, this.power, this.closeups && !g.recon)
        events.launch?.(this.flight)
      }
    } else if (g.phase === 'flight') this.advanceFlight(dt)
    if (visible && g.boats.some(b => detected(g, b) !== visible.has(b.side))) events.change?.()
  }

  advanceFlight(dt) {
    const { state: g, flight: f, events } = this
    // Ink keeps moving through hit stop. Advancing it from draws would let the
    // monitor refresh rate, paused frames or the camera change its duration.
    if (f.blackFlash) f.blackFlash.age += dt
    const hadContact = !!f.result
    const result = advance(f, dt, !this.closeups, g.recon ? shell => observeFleet(g, shell) : null)
    g.shieldTime = (f.startClock + f.elapsed) % period
    const first = f.rabbit?.first
    if (first?.damage && !first.applied) applyBounce(g, first)
    events.flight?.(f, hadContact, result)
    if (!result) return
    if (!this.scored) {
      this.scored = true
      const victim = g.boats[result.victim], before = victim.hp
      applyImpact(g, result)
      const participants = chargeDomain(g, result)
      if (participants) f.expansion = { participants, time: f.elapsed }
      if (victim.hp <= 0) {
        const sunk = [result, ...(result.others || [])].filter(hit => !g.boats[hit.victim].hp)
        f.sinking = true
        f.sunk = sunk.map(hit => hit.victim)
        f.sinkAge = 0
        const critical = sunk.find(hit => hit.part === 'ruler' || hit.launcher)
        if (critical) f.blackFlash = { hit: critical.hit, age: 0, origin: f.ball.initPosition }
      }
      // A confirmed drop happens after the ruler physics, well past the first impact.
      // Reuse the normal impact freeze whenever one has already started.
      if (result.fall && this.closeups && !this.reduced) f.stop = 0.17
      else if (f.blackFlash && !this.reduced && f.fxAge === undefined) f.stop = 0.09
      if (result.opening?.damage || result.damage || result.lost || result.others?.some(r => r.damage))
        this.stats[g.turn].hits++
      events.impact?.(result, before)
    }
    const age = f.elapsed - f.impactTime - (f.fallen ? 0.82 : 0)
    if (f.sinking) f.sinkAge = age
    events.score?.(f, age)
    if (age > recoveryTime(f, this.reduced)) this.finish()
  }

  finish() {
    const { state: g, flight, events } = this
    if (flight.relay) g.props[flight.relay.id].spent = true
    finishShot(g)
    this.history.length = 0
    this.scored = false
    this.computer = null
    if (g.phase !== 'over') this.flight = null
    events.handoff?.(flight)
  }
}
