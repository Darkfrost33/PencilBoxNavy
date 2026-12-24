import { active, isCPU } from '../core/state.js'
import { accept, restore } from '../core/actions.js'
import { applyBounce, applyImpact } from '../core/combat.js'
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
  constructor(state, { random = Math.random, reduced = false, closeups = false, duel = null, events = {} } = {}) {
    Object.assign(this, { state, random, reduced, closeups, duel, events })
    this.stats = state.boats.map(() => ({ shots: 0, hits: 0 }))
    this.history = []
    this.voyage = this.flight = this.computer = null
    this.scored = false
    this.snapTime = 0
  }

  get remote() { return !!this.duel && this.state.turn !== this.duel.side }
  get cpuTurn() { return !this.duel && this.state.phase !== 'over' && isCPU(this.state) }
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
    if (g.phase !== 'aim' || this.remote || this.cpuTurn || this.voyage) return false
    if (!Number.isFinite(value) || Math.abs(value) > 1) return false
    active(g).shims[g.gun] = value
    return true
  }

  apply(action) {
    const g = this.state
    if (this.remote || this.cpuTurn || this.voyage || !accept(g, action)) return false
    if (g.recon && action.mode === 'move') this.history.length = 0
    else this.history.push(action.from)
    this.duel?.action(action)
    if (action.mode !== 'aim') this.travel(action)
    return true
  }

  undo() {
    if (this.state.phase !== 'aim' || this.remote || this.cpuTurn || this.voyage || !this.history.length) return false
    restore(this.state, this.history.pop())
    this.duel?.undo()
    return true
  }

  travel(action) {
    this.voyage = startMovement(this.state, action, this.reduced)
    this.events.travel?.(this.voyage, action)
  }

  startCharge() {
    const g = this.state
    if (g.phase !== 'aim' || this.voyage || this.remote || !ready(g)) return false
    g.phase = 'charge'
    this.events.charge?.()
    return true
  }

  cancelCharge() {
    if (this.state.phase !== 'charge' || this.cpuTurn) return false
    this.state.phase = 'aim'
    return true
  }

  // Peers and recorded demonstrations can fire directly from aim.
  shoot(power, seed) {
    const g = this.state
    if (this.voyage || !['aim', 'charge'].includes(g.phase) || !ready(g)) return false
    if (!Number.isFinite(power) || power < 0 || power > 1) return false
    g.shotSeed = seed ?? this.random()
    if (!this.remote) this.duel?.fire(g, power)
    const b = active(g), previous = b.lastPower, before = b.shield
    b.lastPower = this.power = power
    const pickup = commitPosition(g)
    this.history.length = 0
    this.stats[g.turn].shots++
    this.snapTime = 0
    g.phase = 'snap'
    this.events.shot?.({ previous, power, pickup, gained: b.shield - before })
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
    const hadContact = !!f.result
    const result = advance(f, dt, !this.closeups || g.naval, g.recon ? shell => observeFleet(g, shell) : null)
    g.shieldTime = (f.startClock + f.elapsed) % period
    const first = f.rabbit?.first
    if (first?.damage && !first.applied) applyBounce(g, first)
    events.flight?.(f, hadContact, result)
    if (!result) return
    if (!this.scored) {
      this.scored = true
      const victim = g.boats[result.victim], before = victim.hp
      applyImpact(g, result)
      if (victim.hp <= 0) {
        f.sinking = true
        f.sunk = [result, ...(result.others || [])].filter(r => !g.boats[r.victim].hp).map(r => r.victim)
        f.sinkAge = 0
      }
      if (result.fall && this.closeups && !g.naval) f.stop = 0.17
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
    const { state: g, flight, duel, events } = this
    if (duel?.side && !duel.queue.length) {
      events.wait?.()
      return
    }
    if (flight.relay) g.props[flight.relay.id].spent = true
    finishShot(g)
    if (duel && !duel.settle(g)) return
    this.history.length = 0
    this.scored = false
    this.computer = null
    if (g.phase !== 'over') this.flight = null
    events.handoff?.(flight)
  }
}
