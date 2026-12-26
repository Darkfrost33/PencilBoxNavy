import { Body, World } from 'cannon-es'
import { t as tr } from './i18n.js'
import { gravity, damping, descendingArc } from './ballistics.js'
import { wind } from './grounds.js'
import { HEAVY } from './effects.js'
import { loadAt } from './roster.js'
import { workingGuns } from './fleet.js'
import { active, clamp, combat, rivals, target } from './core/state.js'
import { deckLocal, lever, muzzle } from './core/geometry.js'
import { velocity } from './core/aim.js'
import { applyBounce } from './core/combat.js'
import { addBoat, addTerrain, makeGuard, moveGuard, mountRotation, rigid, vec } from './physics/bodies.js'
import { assess, detonate } from './physics/contacts.js'
import { correction, guideShot } from './physics/guidance.js'
export { assess }

export class Flight {
  constructor(g, power) {
    // Model post-bounce health, paint and healing on private copies. The
    // prediction pass and a slow client must never score damage in the match.
    if (loadAt(active(g), g.gun).bounce)
      g = { ...g, boats: g.boats.map((b) => ({ ...b, extensions: [...b.extensions] })) }
    this.world = new World({ gravity: vec(0, -gravity, 0), allowSleep: true })
    this.trackLandings = !!g.recon
    const world = this.world,
      b = active(g),
      t = target(g)
    this.acc = 0
    this.elapsed = 0
    // Keep each fast shot's travel per substep shorter than the smallest
    // pellet, so thin rulers and moving shield plates still register contacts.
    const step = 1 / 180
    this.step = step
    world.solver.iterations = 14
    Object.assign(world.defaultContactMaterial, {
      friction: 0.53,
      restitution: 0.115,
      contactEquationRelaxation: 4,
    })
    this.pierce = addTerrain(world, g, b, power)
    this.campaign = g.stage !== undefined
    // Friendly fire is off for every contact path: hulls, shields, splashes,
    // bouncing shots, spreads and loose desk items all use the same opponents.
    this.opponents = rivals(g)
    this.startClock = g.shieldTime || 0
    this.breaks = []
    this.plates = this.opponents.flatMap((boat) =>
      Array.from({ length: boat.shield }, (_, i) => makeGuard(world, boat, i)),
    )
    this.racks = new Map(this.opponents.map((boat) => [boat, addBoat(world, boat)]))
    this.rulers = this.racks.get(t)
    const ammo = loadAt(b, g.gun)
    this.ammo = b.loads[g.gun]
    this.wind = wind(g)
    this.heading = b.angle
    this.target = t
    this.contacts = []
    this.count = ammo.spread?.length || 1
    const v = velocity(power, b, g.gun)
    const release = muzzle(b, g.gun)
    // Allow one secondary bounce after the longest possible free flight.
    this.timeout = 5
    const seed = g.shotSeed ?? Math.random()
    this.balls = (ammo.spread || [0]).map((offset) => {
      const a = b.angle + offset
      const ball = rigid(
        world,
        release,
        mountRotation(b, lever(b, g.gun).lift),
        ammo.sticky ? ammo.size[0] / 2 : ammo.size,
        ammo.mass,
      )
      ball.collisionFilterGroup = 2
      ball.collisionFilterMask = ~2
      ball.velocity.set(v.flat * Math.cos(a), v.up, -v.flat * Math.sin(a))
      ball.angularVelocity.set(-3.5 * Math.sin(a), 1.05, -3.5 * Math.cos(a))
      ball.angularDamping = 0.59
      ball.linearDamping = damping
      ball.addEventListener('collide', ({ body, contact }) => {
        if (ball.done || this.result || this.elapsed < (ball.freeUntil || 0)) return
        const offset = body === contact.bi ? contact.ri : contact.rj
        const hit = body.position.vadd(offset)
        if (body.part === 'shield') {
          if (body.broken) return
          body.broken = true
          body.collisionFilterMask = 0
          this.breaks.push({ victim: body.boat.side, index: body.slot, hit, time: this.elapsed + step })
          this.record(
            {
              part: 'shield',
              hit,
              victim: body.boat.side,
              damage: 0,
              blocked: true,
              slip: '',
              fall: '',
              text: tr('hit.blocked'),
            },
            ball,
          )
          return
        }
        if (body.prop && !this.relay && !this.rabbit) {
          this.relay = {
            body,
            id: body.prop.id,
            ball,
            heading: a,
            start: this.elapsed + step,
            hit,
            speed: clamp(Math.hypot(ball.velocity.x, ball.velocity.z) * 0.96, 8, 14),
          }
          ball.done = true
          return
        }
        const part = body.prop ? 'cover' : body.part
        const candidates = body.boat ? [body.boat] : this.opponents
        // A splash belongs to the nearest hull edge, including its unfolded lid.
        const r = candidates
          .map((o) => ({
            ...assess(
              o,
              part,
              body.index,
              hit,
              ball.velocity,
              Math.hypot(b.x - o.x, b.z - o.z),
              power,
              b,
              g.gun,
              this.rabbit ? 0.52 : 1,
            ),
            victim: o.side,
          }))
          .sort((a, b) => a.missDistance - b.missDistance)[0]
        if (ammo.spread) {
          r.slip = ''
          if (part === 'desk') r.damage = Math.round(r.damage * ammo.hit)
        }
        // A rabbit makes exactly one uncontrolled hop. Camera probes and
        // both peers use the release seed, never a frame-dependent random call.
        if (ammo.bounce && !this.rabbit && !r.slip && ['desk', 'hull', 'ruler'].includes(part)) {
          const victim = g.boats[r.victim]
          // A lethal first strike ends the shot right here.
          if (r.damage && r.damage + (victim.painted ? combat.paintDamage : 0) >= victim.hp) {
            this.record(r, ball)
            return
          }
          detonate(r, victim)
          const before = victim.shield
          applyBounce(g, { ...r })
          if (victim.shield > before) this.newGuard = { boat: victim, before }
          // Height and carry vary independently of the direction, with the same
          // release seed used by the camera probe and the other browser.
          this.rabbit = {
            first: r,
            time: this.elapsed + step,
            heading: a + (seed - 0.5) * Math.PI * 2,
            height: 5.35 + 1.82 * ((seed * 31.73 + 0.39) % 1),
            speed:
              (part === 'desk' ? 4.85 : 2.65) + ((seed * 17.17 + 0.25) % 1) * (part === 'desk' ? 2.84 : 2.07),
          }
          ball.freeUntil = this.elapsed + 0.095
          ball.collisionFilterMask = 0
          return
        }
        if (this.rabbit) {
          r.slip = ''
          this.record(r, ball)
          return
        }
        if (
          b.perk.skill === 'skip' &&
          !ball.skipped &&
          part === 'desk' &&
          !r.damage &&
          ball.velocity.y < 0 &&
          this.opponents.some((o) => (o.x - hit.x) * ball.velocity.x + (o.z - hit.z) * ball.velocity.z > 0)
        ) {
          ball.skipVelocity = ball.velocity.clone()
          ball.skipped = this.skipped = true
          ball.freeUntil = this.elapsed + 0.08
          return
        }
        this.record(r, ball)
      })
      return ball
    })
    this.ball = this.balls[0]
  }
  record(r, ball) {
    ball.done = true
    // The collision solver reverses the normal component before the frame
    // is drawn. Preserve the actual approach of this pellet, even after a hop.
    ball.incoming = ball.velocity.clone()
    if (this.count > 1) r.pellet = this.balls.indexOf(ball)
    r.victim ??= this.target.side
    if (this.rabbit) {
      const first = this.rabbit.first
      r.opening = first
      r.hits = Number(!!first.damage) + Number(!!r.damage)
      if (r.damage)
        r.text = first.damage
          ? first.victim === r.victim ? tr('hit.bunny') : tr('hit.two')
          : tr('hit.bounce')
      else if (first.damage && !r.blocked) r.text = tr('hit.bounceMiss')
    }
    this.contacts.push(r)
    if (this.contacts.length < this.count) return
    this.impactTime = this.elapsed + this.step
    if (this.count === 1) {
      this.result = r
      return
    }
    const hits = this.contacts.filter((item) => item.damage)
    const direct = (item) => item.part === 'ruler' || item.part === 'hull'
    const groups = []
    for (const victim of this.opponents) {
      const contacts = hits.filter((item) => item.victim === victim.side)
      if (!contacts.length) continue
      groups.push({
        ...(contacts.find(direct) || contacts[0]),
        pellets: contacts.map(({ hit, part, index, pellet }) => ({ hit, part, index, pellet })),
        damage: Math.min(
          victim.hp,
          contacts.reduce((n, item) => n + item.damage, 0),
        ),
        hits: contacts.length,
        text: tr('hit.spread', { count: contacts.length }),
      })
    }
    const main = groups.find(direct) || groups[0] || this.contacts.find((o) => o.blocked) || this.contacts[0]
    this.result = { ...main, hits: hits.length, others: groups.filter((item) => item !== main) }
  }
  kickProp() {
    const r = this.relay,
      body = r.body
    body.type = Body.DYNAMIC
    body.mass = 0.053
    body.collisionFilterMask = ~2
    body.updateMassProperties()
    body.wakeUp()
    const a = r.heading,
      pen = body.prop.kind === 'pencil'
    body.velocity.set(r.speed * Math.cos(a), pen ? 4.6 : 4.84, -r.speed * Math.sin(a))
    body.angularVelocity.set(1.65, pen ? 3.67 : 1.88, -4.92)
    body.linearDamping = 0.23
    body.angularDamping = 0.53
    r.ball.collisionFilterMask = 0
    body.addEventListener('collide', ({ body: other, contact }) => {
      if (r.scored || this.result || (other.part !== 'hull' && other.part !== 'ruler')) return
      const hit = other.position.vadd(other === contact.bi ? contact.ri : contact.rj)
      this.scoreProp(hit, body.velocity.length(), other.boat)
    })
    r.launched = true
  }
  scoreProp(hit, speed, victim = this.target) {
    const item = this.relay.body.prop.kind === 'pencil' ? tr('prop.pencil') : tr('prop.gum')
    const damage = speed > 1.5 ? Math.round(19 + speed * 2.35) : 0
    this.relay.scored = true
    this.record(
      {
        part: 'relay',
        hit,
        victim: victim.side,
        damage: Math.min(victim.hp, damage),
        text: damage ? tr('hit.relay', { item }) : tr('hit.deflected', { item }),
        slip: '',
        fall: '',
      },
      this.relay.ball,
    )
  }
  release() {
    const { index, slip, torque } = this.result,
      r = this.rulers[index]
    r.type = Body.DYNAMIC
    // Avoid a second solver impulse while the eraser and the released ruler separate.
    r.collisionFilterMask = ~2
    r.mass = 0.07
    r.updateMassProperties()
    r.wakeUp()
    const a = this.target.angle,
      out = slip === 'out'
    const c = Math.cos(a),
      s = Math.sin(a)
    const f = out ? 7.8 + clamp(torque - 9, 0, 3) * 0.2 : (-4.96 * this.target.d) / 5.55
    const sideways = out ? 0.38 : 0
    r.velocity.set(f * c + sideways * s, out ? 5.12 : 3.22, -f * s + sideways * c)
    r.angularVelocity.set((out ? -0.87 : -0.62) * s, out ? 0.54 : 0.16, (out ? -0.87 : -0.62) * c)
    r.linearDamping = 0.45
    r.angularDamping = 0.74
    this.fallen = r
  }
  // A hard hit unlocks the ruler, but a kill requires an actual drop. Measure
  // the centre of mass relative to the lip after the rigid body has fallen.
  resolveDrop() {
    const r = this.fallen,
      b = this.target
    const p = deckLocal(b, r.position),
      z = Math.abs(p.z) - b.d * 0.5,
      x = Math.abs(p.x) - b.w * 0.5
    const onDesk =
      (p.y < b.h * 0.72 || (Math.max(x, z) > 0.5 && r.velocity.length() < 0.65)) && Math.max(x, z) > 0.15
    const inCase = p.y < b.h * 0.68 && x < -0.18 && z < -0.25
    this.result.fall = onDesk ? 'out' : inCase ? 'in' : ''
    if (this.result.fall && workingGuns(b).length > 1) {
      this.result.lost = this.result.fall
      this.result.fall = ''
      this.result.damage = 0
      this.result.text = this.result.index ? tr('hit.right') : tr('hit.left')
    } else if (this.result.fall && b.perk.skill === 'bookmark' && !b.spent) {
      Object.assign(this.result, { rescued: true, fall: '', damage: 0, text: tr('hit.bookmark') })
    } else if (this.result.fall) {
      this.result.damage = b.hp
      this.result.text = onDesk ? tr('hit.out') : tr('hit.in')
    } else {
      // The ruler recoiled but was caught on the rim.
      this.result.text = tr('hit.rim')
    }
    this.resolved = true
  }
  // Contact releases the ruler immediately. Only its measured resting place
  // can commit damage, even if presentation pauses the simulation in between.
  get scoreAge() {
    return this.elapsed - this.impactTime - (this.fallen ? .82 : 0)
  }
  get outcome() {
    return this.fallen && !this.resolved ? undefined : this.result
  }
  tick(seconds, pauseAtHit = false, observe) {
    const step = this.step
    this.acc += seconds
    while (this.acc >= step) {
      for (const ball of this.balls) {
        if (this.wind && !ball.done) ball.force.z = ball.mass * this.wind
        if (ball.freeUntil && this.elapsed >= ball.freeUntil && !ball.done) {
          ball.freeUntil = 0
          ball.collisionFilterMask = ~2
        }
      }
      if (!this.result)
        for (const plate of this.plates)
          if (!plate.broken) moveGuard(plate, this.startClock + this.elapsed + step)
      this.world.step(step)
      if (this.rabbit && !this.rabbit.jumped) {
        const a = this.rabbit.heading
        this.rabbit.jumped = true
        // A repair between hops grants one or two physical plates, up to the cap.
        if (this.newGuard) {
          const { boat, before } = this.newGuard
          for (const plate of this.plates) if (plate.boat === boat) plate.count = boat.shield
          for (let slot = before; slot < boat.shield; slot++)
            this.plates.push(makeGuard(this.world, boat, slot))
        }
        const { speed, height } = this.rabbit
        this.ball.velocity.set(Math.cos(a) * speed, height, -Math.sin(a) * speed)
        this.ball.position.y += 0.15
        this.ball.angularVelocity.set(10, 5, 8)
      }
      for (const ball of this.balls) {
        if (ball.skipVelocity) {
          const v = ball.skipVelocity
          ball.velocity.set(v.x * 0.74, clamp(-v.y * 0.52, 2.9, 4.4), v.z * 0.74)
          ball.position.y += 0.055
          ball.skipVelocity = null
        }
        if (!ball.done && (this.elapsed > this.timeout || ball.position.y < -4)) {
          this.record(
            { part: 'gap', hit: ball.position.clone(), damage: 0, text: tr('hit.miss'), slip: '', fall: '' },
            ball,
          )
        }
      }
      this.acc -= step
      this.elapsed += step
      // A fast shell can graze a sight boundary between rendered frames.
      // A prediction may pass an observer only to sample the guidance approach;
      // recon and fog updates belong to the live simulation alone.
      if (!this.settled && observe) observe(this)
      if (this.relay && !this.relay.scored && !this.result) {
        if (!this.relay.launched) this.kickProp()
        const body = this.relay.body
        if (this.elapsed - this.relay.start > 1.28 || body.position.y < -1.5)
          this.scoreProp(body.position.clone(), 0)
      }
      if (this.result && !this.settled) {
        this.settled = true
        const contacts = [this.result, ...(this.result.others || [])]
        const boatFor = (hit) => this.opponents.find((o) => o.side === hit.victim)
        for (const hit of contacts) detonate(hit, boatFor(hit))
        // The camera and large score follow the most important actual impact.
        // A shield on one target never masks another boat's sinking.
        if (contacts.length > 1) {
          const priority = (hit) =>
            hit.damage +
            (hit.damage >= boatFor(hit).hp ? (this.campaign && hit.victim === 0 ? 2000 : 1000) : 0)
          const total = this.result.hits
          delete this.result.others
          contacts.sort((a, b) => priority(b) - priority(a))
          this.result = { ...contacts[0], hits: total, others: contacts.slice(1) }
        }
        // Preserve every splash even when another contact becomes the primary hit.
        if (this.trackLandings && this.count > 1) this.result.landings = this.contacts.map(({ hit }) => ({ hit }))
        if (this.breaks.length) this.result.breaks = this.breaks
        this.target = boatFor(this.result)
        this.rulers = this.racks.get(this.target)
        if (this.result.slip) this.release()
        // Soft rubber loses most of its energy on impact.
        for (const ball of this.balls) {
          const v = ball.velocity
          if (v.length() > 3.1) v.scale(3.1 / v.length(), v)
          v.y = clamp(v.y, -1.8, 1.15)
          ball.angularVelocity.scale(0.36, ball.angularVelocity)
          ball.linearDamping = 0.8
          ball.angularDamping = 0.88
        }
        if (pauseAtHit && (this.flashOnRelease || this.result.damage >= HEAVY || this.cinema?.heavy)) {
          this.acc = 0
          break
        }
      }
      if (this.fallen && this.elapsed - this.impactTime >= 0.28) this.fallen.collisionFilterMask = -1
      if (this.fallen && !this.resolved && this.scoreAge >= 0) this.resolveDrop()
    }
    return this.outcome
  }
}

function predict(probe, approach) {
  // Only sample the centre pellet's free flight. Its first contact can be
  // much earlier than the end of a spread, relay, skip or rabbit hop.
  const observe = approach && (f => {
    const b = f.ball
    if (!b.done && !b.skipped && !f.rabbit && b.position.y > 0)
      approach.push(b.position.clone())
  })
  for (let i = 0; i < (probe.timeout + 1) / 0.05; i++)
    if (probe.tick(0.05, false, observe)) break
  return probe
}

// Prediction is private. Guidance uses the same seed and collision rules even
// when the camera is disabled; only the live flight can score or reveal fog.
export function launch(g, power, enable = true, random = Math.random) {
  if (g.shotSeed === undefined) g = { ...g, shotSeed: Math.random() }
  const f = new Flight(g, power)
  // The body was added before it was propelled, so Cannon's initVelocity
  // is zero. Time an unobstructed arc from the actual launch in the mist.
  const { velocity: v, initPosition: origin } = f.ball
  const speed = Math.hypot(v.x, v.z)
  const { time, range } = descendingArc({ flat: speed, up: v.y }, -origin.y)
  f.track = { time, range, speed }
  if (g.recon && !enable && !g.domain?.guaranteed) return f
  const approach = g.domain?.guaranteed && [origin]
  let probe = predict(new Flight(g, power), approach)
  const aim = approach && correction(probe, g.domain.target, g.shotSeed, approach)
  if (aim) {
    guideShot(f, aim)
    // The release cue below needs the guided outcome even without close-ups.
    if (enable || !g.recon) {
      probe = new Flight(g, power)
      guideShot(probe, aim)
      predict(probe)
    }
  }
  const r = probe.result
  // Twin Peaks can deal lethal damage even when the released ruler catches
  // the rim. Keep just the cue, leaving all scoring to the live simulation.
  f.flashOnRelease = !g.recon && !!r?.slip && (!!r.lost || r.damage >= probe.target.hp)
  if (!enable) return f
  if (r && !g.recon) {
    const { x, y, z } = r.hit
    f.track = {
      time: probe.impactTime,
      range: Math.hypot(x - origin.x, z - origin.z),
      speed: f.track.speed,
      hit: { x, y, z },
      pellet: r.pellet,
    }
  }
  if (!r || r.part === 'cover' || r.part === 'gap') return f
  f.target = probe.target
  const heavy = !!r.rescued || !!r.lost || !!r.fall || r.damage >= HEAVY || r.damage >= probe.target.hp
  const chance = heavy
    ? 1
    : r.part === 'relay' && r.damage
      ? 1
      : r.part === 'desk'
        ? r.missDistance <= 2.35
          ? 0.31
          : 0
        : r.damage >= 26
          ? 0.24
          : 0.08
  if (!chance || random() >= chance) return f
  if (probe.relay && !r.damage) return f
  const moment = probe.impactTime
  const start = moment * (0.36 + 0.17 * random())
  f.cinema = { heavy, start, moment, strength: heavy ? 1 : 0.69, lead: moment - start }
  return f
}
