import { active, clamp, AP_UNIT, RAD } from '../core/state.js'
import { accept, propose } from '../core/actions.js'
import { estimate } from '../core/aim.js'
import { cpuPlan, cpuArc, cpuRuler } from '../tactics.js'
import { isHomeTeam } from '../recon.js'

function nextAction(g, plan, random) {
  if (plan.stage === 'move') return plan.move
  const boat = active(g)
  if (plan.stage === 'aim') {
    const limit = boat.turn * RAD * g.ap / AP_UNIT
    return propose(g, 'aim', { angle: clamp(plan.angle, -limit, limit) })
  }
  const value = cpuRuler(g, random)
  boat.shims[g.gun] = cpuArc(g)
  const old = boat.extensions[g.gun], span = g.ap / AP_UNIT
  return propose(g, 'ruler', { value: clamp(value, old - span, old + span) })
}

export class ComputerTurn {
  constructor(g, random) {
    Object.assign(this, cpuPlan(g, random))
    this.stage = g.followUp ? 'ruler' : 'move'
    this.wait = 0.48
    this.clock = 0
  }

  update(session, dt) {
    const { state: g, events, random } = session
    if ((this.wait -= dt) > 0) return
    if (this.stage === 'charge') {
      this.clock += dt
      if (this.clock > 0.15 + this.force * 0.62) session.shoot(this.force)
      return
    }
    if (!this.action) {
      const a = this.action = nextAction(g, this, random)
      if (a.mode !== 'aim' && !a.issue && a.effort > 0.015) {
        if (isHomeTeam(g)) events.preview?.(a)
        this.wait = 0.31
        return
      }
    }
    if (accept(g, this.action)) session.travel(this.action)
    this.action = null
    events.preview?.(null)
    this.wait = 0.18
    if (this.stage === 'ruler') {
      this.stage = 'charge'
      this.force = estimate(g, random)
      session.startCharge()
    } else {
      this.stage = this.stage === 'move' ? 'aim' : 'ruler'
      events.change?.()
    }
  }
}
