import { mapFor, wind } from './grounds.js'
import { HEAVY } from './effects.js'
import { loadAt, shotBonus } from './roster.js'
import { World, Body, Box, Vec3, Quaternion, Sphere, Heightfield } from 'cannon-es'
import {
  workingGuns,
  active,
  target,
  local,
  deckPoint,
  deckLocal,
  muzzle,
  velocity,
  clamp,
  RW,
  lidDepth,
  lidSide,
  lever,
  leverPoint,
  RAD,
  distance,
  multiplier,
  rangeClass,
} from './game.js'

const step = 1 / 180
const vec = (x, y, z) => new Vec3(x, y, z)
const pose = (angle, pitch = 0) => new Quaternion().setFromEuler(pitch, angle - Math.PI / 2, 0, 'YXZ')
function rigid(world, pos, rotation, dims, mass = 0) {
  const body = new Body({
    mass,
    shape:
      dims instanceof Heightfield
        ? dims
        : typeof dims === 'number'
          ? new Sphere(dims)
          : new Box(vec(dims[0] / 2, dims[1] / 2, dims[2] / 2)),
    position: vec(pos.x, pos.y, pos.z),
    quaternion: rotation,
  })
  world.addBody(body)
  return body
}
// The lip acts as a detent. Only a sufficiently large off-centre impulse releases it.
// Use the first contact only. A ricochet cannot take a second bite of the same boat.
export function assess(boat, part, index, hit, velocity, range = 12, power = 0.5, shooter = null, j = 0) {
  const p = hit.y === undefined ? local(boat, hit) : deckLocal(boat, hit)
  const proximity = Math.min(
    ...workingGuns(boat).map((j) => Math.hypot(p.x - boat.guns[j], p.z + boat.d * 0.5 - 0.068)),
  )
  let missDistance = 0,
    damage = 0,
    slip = '',
    text = '落空',
    torque = 0
  if (part === 'cover' || part === 'gap') {
    text = part === 'gap' ? '掉进桌缝' : '掩体挡住了'
  } else if (part === 'ruler') {
    const along = p.z + boat.d * 0.5 - 0.068,
      across = p.x - boat.guns[index]
    const speed = Math.max(0, -velocity.y)
    const arm = lever(boat, index)
    const leverage = Math.min(1, Math.abs(along) / (along > 0 ? arm.inside : arm.outside))
    torque =
      (speed + 0.11 * Math.hypot(velocity.x, velocity.z)) *
      (leverage + 0.23 * Math.min(1, Math.abs(across) / RW))
    if (torque > (along > 0 ? 7.55 : 9.18) && Math.abs(along) > 0.42) slip = along > 0 ? 'in' : 'out'
    damage = 29 + Math.round(clamp(torque, 0, 9))
    text = '命中尺子'
  } else if (part === 'hull') {
    damage = Math.round(14 + 14 * Math.max(0, 1 - proximity / 2.9))
    text = proximity < 0.78 ? '命中炮台' : '命中船身'
  } else {
    const extra = lidDepth(boat)
    missDistance = Math.hypot(
      Math.max(Math.abs(p.x - lidSide(boat) * extra * 0.5) - (boat.w + extra) * 0.5, 0),
      Math.max(Math.abs(p.z) - boat.d * 0.5, 0),
    )
    const reach = 1.35 * (shooter ? loadAt(shooter, j).splash || 1 : 1)
    if (missDistance < reach) {
      damage = Math.round(2 + 10 * (1 - missDistance / reach))
      text = '擦边'
    }
  }
  const boost = multiplier(range, power) * (shooter ? shotBonus(shooter, j, power) : 1)
  if (part !== 'desk') damage = Math.round(damage * boost)
  return {
    missDistance,
    damage: Math.min(damage, boat.hp),
    text,
    part,
    index,
    slip,
    fall: '',
    torque,
    hit,
    boost,
    range: rangeClass(range),
  }
}
export class Flight {
  constructor(g, power) {
    this.world = new World({ gravity: vec(0, -15.8, 0), allowSleep: true })
    const world = this.world,
      b = active(g),
      t = target(g)
    this.acc = 0
    this.elapsed = 0
    world.solver.iterations = 14
    Object.assign(world.defaultContactMaterial, {
      friction: 0.53,
      restitution: 0.115,
      contactEquationRelaxation: 4,
    })
    const { blocks, gap, hills = [], bridge } = mapFor(g)
    for (const hill of hills) {
      const { x, z, w, d, grid, cell } = hill
      const shape = new Heightfield(grid, { elementSize: cell })
      rigid(
        world,
        { x: x - w / 2, y: 0, z: z + d / 2 },
        new Quaternion().setFromEuler(-Math.PI / 2, 0, 0),
        shape,
      ).part = 'desk'
    }
    if (bridge)
      rigid(world, { x: 0, y: bridge.h / 2, z: 0 }, new Quaternion(), [
        bridge.length,
        bridge.h,
        bridge.half * 2,
      ]).part = 'desk'
    for (const o of g.props) {
      if (o.spent) continue
      const body = rigid(world, o, new Quaternion(), [o.w, o.h, o.d])
      body.part = 'prop'
      body.prop = o
    }
    if (gap) {
      for (const sign of [-1, 1])
        rigid(world, { x: sign * (75 + gap / 2), y: -0.36, z: 0 }, new Quaternion(), [150, 0.72, 300]).part =
          'desk'
      rigid(world, { x: 0, y: -3.31, z: 0 }, new Quaternion(), [300, 0.52, 300]).part = 'gap'
    } else rigid(world, { x: 0, y: -0.26, z: 0 }, new Quaternion(), [300, 0.52, 300]).part = 'desk'
    this.pierce = b.perk.skill === 'pierce' && power >= 0.7 && blocks.length > 0
    for (const { x, z, w, d, h, base = 0 } of this.pierce ? [] : blocks)
      rigid(world, { x, y: base + h / 2, z }, new Quaternion(), [w, h, d]).part = 'cover'
    // Use a floor, four sides and a hinged lid, leaving the well open for the lever.
    const mountRotation = (boat, tilt = 0, turn = 0) => {
      if (!boat.grade && !boat.bank) return pose(boat.angle + turn, tilt)
      return new Quaternion()
        .setFromEuler(boat.grade, boat.angle - Math.PI / 2, boat.bank, 'YXZ')
        .mult(new Quaternion().setFromEuler(tilt, turn, 0, 'YXZ'))
    }
    const tray = (x, y, z, w, h, d, tilt = 0, turn = 0) => {
      const piece = rigid(world, deckPoint(t, x, y, z), mountRotation(t, tilt, turn), [w, h, d])
      piece.part = 'hull'
    }
    tray(0, 0.09, 0, t.w, 0.18, t.d)
    for (const j of [-1, 1]) {
      tray(0, t.h * 0.5, j * (t.d * 0.5 - 0.065), t.w - 0.1, t.h, 0.13)
      tray(j * (t.w * 0.5 - 0.065), t.h * 0.5, 0, 0.13, t.h, t.d - 0.08)
    }
    if (t.lid !== null) {
      const a = t.lid * RAD
      const sign = lidSide(t)
      tray(
        sign * (t.w + lidDepth(t)) * 0.5,
        t.h + t.w * 0.5 * Math.sin(a),
        0,
        t.d,
        0.145,
        t.w,
        -a,
        (sign * Math.PI) / 2,
      )
    } else tray(0, t.h * 0.5, 0, 0.18, t.h, t.d)
    this.rulers = t.guns.map((x, j) => {
      if (t.disabled.includes(j)) return null
      const arm = lever(t, j)
      const r = rigid(world, leverPoint(t, j, arm.center, 0, arm.tilt), mountRotation(t, arm.tilt), [
        RW,
        0.092,
        arm.length,
      ])
      r.part = 'ruler'
      r.index = j
      return r
    })
    const ammo = loadAt(b, g.gun)
    this.ammo = b.loads[g.gun]
    const ball = (this.ball = rigid(
      world,
      muzzle(b, g.gun),
      mountRotation(b, lever(b, g.gun).lift),
      this.ammo === 2 ? ammo.size[0] / 2 : ammo.size,
      ammo.mass,
    ))
    ball.collisionFilterGroup = 2
    const v = velocity(power, b, g.gun)
    ball.velocity.set(v.flat * Math.cos(b.angle), v.up, -v.flat * Math.sin(b.angle))
    ball.angularVelocity.set(-3.5 * Math.sin(b.angle), 1.05, -3.5 * Math.cos(b.angle))
    ball.angularDamping = 0.59
    ball.linearDamping = 0.105
    ball.addEventListener('collide', ({ body, contact }) => {
      if (this.result || this.relay) return
      const offset = body === contact.bi ? contact.ri : contact.rj
      const hit = body.position.vadd(offset)
      if (body.prop) {
        // A rubber-band kick sends the struck piece down the incoming
        // bearing. No homing. Only its own subsequent contact can score.
        this.relay = {
          body,
          id: body.prop.id,
          start: this.elapsed + step,
          hit,
          speed: clamp(Math.hypot(ball.velocity.x, ball.velocity.z) * 0.96, 8, 14),
        }
        return
      }
      const contactResult = assess(t, body.part, body.index, hit, ball.velocity, distance(g), power, b, g.gun)
      if (
        b.perk.skill === 'skip' &&
        !this.skipped &&
        body.part === 'desk' &&
        !contactResult.damage &&
        ball.velocity.y < 0
      ) {
        const dx = t.x - hit.x,
          dz = t.z - hit.z
        if (dx * ball.velocity.x + dz * ball.velocity.z > 0) {
          this.skipVelocity = ball.velocity.clone()
          this.skipped = true
          return
        }
      }
      this.result = contactResult
      this.impactTime = this.elapsed + step
    })
    this.wind = wind(g)
    this.heading = b.angle
    this.target = t
  }
  kickProp() {
    const r = this.relay,
      body = r.body
    body.type = Body.DYNAMIC
    body.mass = 0.053
    body.collisionFilterMask = ~2
    body.updateMassProperties()
    body.wakeUp()
    const a = this.heading,
      pen = body.prop.kind === 'pencil'
    body.velocity.set(r.speed * Math.cos(a), pen ? 4.6 : 4.84, -r.speed * Math.sin(a))
    body.angularVelocity.set(1.65, pen ? 3.67 : 1.88, -4.92)
    body.linearDamping = 0.23
    body.angularDamping = 0.53
    this.ball.collisionFilterMask = 0
    body.addEventListener('collide', ({ body: other, contact }) => {
      if (this.result || (other.part !== 'hull' && other.part !== 'ruler')) return
      const hit = other.position.vadd(other === contact.bi ? contact.ri : contact.rj)
      this.scoreProp(hit, body.velocity.length())
    })
    r.launched = true
  }
  scoreProp(hit, speed) {
    const kind = this.relay.body.prop.kind === 'pencil' ? '铅笔' : '橡皮'
    const damage = speed > 1.5 ? Math.round(19 + speed * 2.35) : 0
    this.impactTime = this.elapsed + step
    this.result = {
      part: 'relay',
      hit,
      damage: Math.min(this.target.hp, damage),
      text: kind + (damage ? '连击！' : '弹开了'),
      slip: '',
      fall: '',
    }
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
      this.result.text = this.result.index ? '右炮损毁' : '左炮损毁'
    } else if (this.result.fall && b.perk.skill === 'bookmark' && !b.spent) {
      Object.assign(this.result, { rescued: true, fall: '', damage: 0, text: '救命书签！' })
    } else if (this.result.fall) {
      this.result.damage = b.hp
      this.result.text = onDesk ? '尺子飞出船外' : '尺子跌入盒内'
    } else {
      // The ruler recoiled but was caught on the rim.
      this.result.text = '尺子卡在盒沿'
    }
    this.resolved = true
  }
  tick(seconds, pauseAtHit = false) {
    this.acc += seconds
    while (this.acc >= step) {
      if (this.wind && !this.result && !this.relay) this.ball.force.z = this.ball.mass * this.wind
      this.world.step(step)
      if (this.skipVelocity) {
        const v = this.skipVelocity
        this.ball.velocity.set(v.x * 0.74, clamp(-v.y * 0.52, 2.9, 4.4), v.z * 0.74)
        this.ball.position.y += 0.055
        this.skipVelocity = null
      }
      this.acc -= step
      this.elapsed += step
      if (this.relay && !this.result) {
        if (!this.relay.launched) this.kickProp()
        const body = this.relay.body
        if (this.elapsed - this.relay.start > 1.28 || body.position.y < -1.5)
          this.scoreProp(body.position.clone(), 0)
      }
      if (this.result && !this.settled) {
        this.settled = true
        if (this.result.damage && this.target.shield) {
          Object.assign(this.result, { blocked: true, damage: 0, slip: '', text: '护盾挡住了！' })
        }
        if (this.result.damage && this.target.painted) {
          this.result.damage = Math.min(this.target.hp, this.result.damage + 18)
          this.result.text = '颜料引爆！'
        }
        if (this.result.slip) this.release()
        // Soft rubber loses most of its energy on impact.
        const ball = this.ball
        const v = ball.velocity
        if (v.length() > 3.1) v.scale(3.1 / v.length(), v)
        v.y = clamp(v.y, -1.8, 1.15)
        ball.angularVelocity.scale(0.36, ball.angularVelocity)
        ball.linearDamping = 0.8
        ball.angularDamping = 0.88
        if (pauseAtHit && (this.result.damage >= HEAVY || this.cinema?.heavy)) {
          this.acc = 0
          break
        }
      }
      if (this.fallen && this.elapsed - this.impactTime >= 0.28) this.fallen.collisionFilterMask = -1
      if (this.fallen && !this.resolved && this.elapsed - this.impactTime >= 0.82) this.resolveDrop()
    }
    if (this.fallen && !this.resolved) return
    return this.result
  }
}

// Run the exact same fixed-step simulation privately once after release. It only
// selects a shot for the camera. The live simulation still owns all scoring.
export function launch(g, power, enable = true, random = Math.random) {
  const f = new Flight(g, power)
  if (!enable) return f
  const probe = new Flight(g, power)
  let r
  for (let i = 0; i < 115 && !r; i++) r = probe.tick(0.05)
  if (!r || r.part === 'cover' || r.part === 'gap') return f
  const heavy = !!r.rescued || !!r.lost || !!r.fall || r.damage >= HEAVY || r.damage >= target(g).hp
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
