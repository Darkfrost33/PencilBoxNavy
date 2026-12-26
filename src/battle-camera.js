import { active, clamp } from './game.js'
import { impactVisible, isHomeTeam } from './recon.js'
import { shotFrame } from './shot-camera.js'
import { DOMAIN_WAVE } from './domain-timing.js'

const smooth = t => t * t * (3 - 2 * t)

function mix(a, b, t) {
  if (t === 0) return a
  if (t === 1) return b
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    height: a.height + (b.height - a.height) * t,
  }
}

// Match the original dock's 30-unit desktop width. Leave more water ahead
// of the ruler, without consulting a target or turning the board under a drag.
export function shipFrame(boat, aspect) {
  const portrait = aspect < 1.18
  const height = portrait ? Math.max(21, 15.8 / aspect) : clamp(30 / aspect, 16.5, 21)
  return {
    x: boat.x + (portrait ? 3.5 : 4.8) * Math.cos(boat.angle),
    y: boat.y + .85,
    z: boat.z - 2.4 * Math.sin(boat.angle),
    height,
  }
}

// During the other team's turn in fog, stay with the home fleet. Neither
// the camera nor its zoom level should give away the enemy's position.
export function playerFrame(g, whole, aspect) {
  const boat = isHomeTeam(g) ? active(g) : g.boats.find(b => isHomeTeam(g, b) && b.hp)
  if (!boat) return whole
  const near = shipFrame(boat, aspect)
  // Ordinary classroom duels already frame both players at the right size.
  // Move in only for distant shots on the larger desks.
  if (g.phase === 'aim' || whole.height <= near.height * 1.16) return whole
  return near
}

// Keep the launch frame fixed throughout the shot. Ease across the water
// only once on handoff, even if the next gun belongs to the same boat.
export class BattleCamera {
  constructor() {
    this.current = this.shot = this.transfer = null
  }
  update(g, base, flight, aspect, dt, { reduced, followShots, locked, switching, overview, expansion, clash, ending }) {
    if (locked && this.current) return this.current
    if (flight) {
      if (this.shot !== flight) {
        this.shot = flight
        this.launch = base
        this.transfer = null
        this.holdOverview = false
      }
      const trackable = isHomeTeam(g)
      const hit = flight.result
      if (!reduced && followShots && trackable) {
        this.current = shotFrame(flight, this.launch, aspect)
        // The clash happens between boats, often outside the impact close-up.
        // Stay wide after it fades to avoid a second pan on turn handoff.
        const returnTime = ending ? ending.elapsed - .06 : expansion
        if (returnTime == null && this.holdOverview) this.current = overview
        if (returnTime > 0) {
          this.holdOverview = true
          const amount = smooth(Math.min(1, returnTime / .36))
          this.current = mix(this.current, overview, amount)
          if (!clash && !ending && expansion < DOMAIN_WAVE && flight.expansion) {
            const b = active(g)
            const close = { x: b.x, y: b.y + .6, z: b.z, height: overview.height * .68 }
            const push = Math.sin(Math.PI * expansion / DOMAIN_WAVE) ** 2
            this.current = mix(this.current, close, .68 * push)
          }
        }
      } else if (hit && impactVisible(g, hit)) {
        // With motion reduced use a static cut at impact. For an incoming
        // blind shot wait until the splash itself is visible.
        const landing = { x: hit.hit.x, y: Math.max(.65, hit.hit.y), z: hit.hit.z, height: base.height }
        this.current = reduced || trackable ? landing : mix(this.current ?? base, landing, 1 - Math.exp(-dt * 9))
      } else this.current = this.launch
      return this.current
    }
    if (this.shot) {
      this.shot = null
      const d = Math.hypot(this.current.x - base.x, this.current.z - base.z)
      this.transfer = { from: this.current, elapsed: 0, duration: .36 + Math.min(.45, d / 145), distance: d }
    }
    if (!this.current || reduced || switching || g.phase === 'snap') {
      this.current = base
      this.transfer = null
    } else if (this.transfer && g.phase === 'aim') {
      const move = this.transfer
      move.elapsed += dt
      const t = smooth(Math.min(1, move.elapsed / move.duration))
      this.current = mix(move.from, base, t)
      if (t === 1) this.transfer = null
      else if (t > 0) this.current.height += 4 * t * (1 - t) * Math.min(40, move.distance * .43)
    } else {
      this.transfer = null
      this.current = mix(this.current, base, 1 - Math.exp(-dt * (g.phase === 'charge' ? 15 : 8)))
    }
    return this.current
  }
}
