import { inkLayer } from './ink.js'
import { effectsForBoat } from './status.js'
import { arenaRadius, mapFor } from './grounds.js'
import { scenery } from './scenery.js'
import { rimWidth } from './tournament.js'
import { seaMist } from './sea-mist.js'
import { detected, homeChart, impactVisible, inView, isHomeTeam } from './recon.js'
import { arenaFrame, lightTable, sightCamera } from './arena-camera.js'
import { BattleCamera, playerFrame } from './battle-camera.js'
import { imagination, comic } from './fantasy.js'
import { Sketch } from './sketch.js'
import { boatVisible, rulerPose } from './effects.js'
import * as T from 'three'
import { AMMO } from './roster.js'
import * as art from './art.js'
import { inSupply, RW, lidSide, loadHeight, RAD, point, lever, lidDepth, silhouette, clamp } from './game.js'
import { group, box, rod, flat, mesh, tex } from './rendering/primitives.js'
import { boat, rubber, previewGhost } from './rendering/models.js'
import { desk, book } from './rendering/desk.js'
import { supplies, marker, impactLines, particles } from './rendering/battle-effects.js'

export class Board {
  constructor(canvas) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: false,
    }))
    this.sketch = new Sketch(renderer)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    const scene = (this.scene = new T.Scene())
    scene.background = this.woodBackground = new T.Color(0xa67243)
    this.arenaBackground = new T.Color(0x102342)
    scene.add(new T.HemisphereLight(0xd0deff, 0xffb47f, 1.24))
    const sun = this.sun = new T.DirectionalLight(0xffe0b4, 3.36)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.012
    scene.add(sun)
    const bounce = new T.DirectionalLight(0xc4d9ff, 0.62)
    bounce.position.set(3, 4, 5)
    scene.add(bounce)
    this.camera = new T.PerspectiveCamera(30, 1, 0.1, 80)
    this.desk = desk(scene)
    this.scenery = scenery(scene, this.desk, { group, box, rod, flat, mesh, book })
    this.satchel = supplies(scene)
    this.mist = seaMist(scene)
    this.status = []
    this.balls = AMMO.map((a, i) => (a.spread || [0]).map((_, j) => rubber(scene, i, j)))
    this.balls.flat().forEach((ball) => (ball.visible = false))
    this.imagine = imagination(scene, { box, rod, mesh })
    this.comic = comic(scene)
    this.flash = impactLines(scene)
    this.particles = particles(scene)
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.followShots = !this.reduced
    this.high = 0
    this.top = false
    this.objects = group(scene)
    this.resize()
  }
  reset(g) {
    const map = mapFor(g)
    this.arenaScale = map.arena ? map.scale : 1
    lightTable(this.sun, this.arenaScale)
    this.scope = false
    this.scopeCenter = null
    this.scene.background = map.arena ? this.arenaBackground : this.woodBackground
    this.scene.fog = null
    this.animateScenery = this.scenery(map, g.props)
    this.voyage = this.ghost = null
    this.framing = new BattleCamera()
    this.locked = false
    this.models?.forEach((m) => m.ink.dispose())
    this.objects.traverse((o) => {
      if (
        o.geometry &&
        (o.geometry.type === 'RingGeometry' || o.geometry.type === 'ShapeGeometry') &&
        o.material.isMeshBasicMaterial
      )
        o.geometry.dispose()
      if (o.material?.isMeshBasicMaterial && !o.material.map) o.material.dispose()
    })
    this.objects.clear()
    this.status.forEach((draw) => draw(null))
    this.imagine.reset()
    while (this.status.length < g.boats.length) this.status.push(effectsForBoat(this.scene))
    this.models = g.boats.map((b) => {
      const m = boat(this.objects, b, g.local)
      m.ink = inkLayer(m)
      return { ...m, ghost: previewGhost(this.objects, b), ...marker(m.base, b, map.arena) }
    })
    this.balls.flat().forEach((ball) => (ball.visible = false))
    this.shadows()
  }
  shadows() {
    this.renderer.shadowMap.needsUpdate = true
  }
  resize() {
    const w = (this.w = innerWidth),
      h = (this.h = innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75, Math.sqrt(2550000 / w / h)))
    this.renderer.setSize(w, h, false)
    this.framing = new BattleCamera()
    this.camera.aspect = w / h
    this.shadows()
  }
  screen(v) {
    const t = new T.Vector3(v.x, v.y || 0, v.z).project(this.camera)
    return { x: ((1 + t.x) * this.w) / 2, y: ((1 - t.y) * this.h) / 2 }
  }
  hitTest(side, x, y) {
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (x / this.w) * 2 - 1, y: 1 - (y / this.h) * 2 }, this.camera)
    const hit = ray.intersectObject(this.models[side].g, true).find(({ object }) => {
      // The contact shadows extend beyond the box, but should not intercept desk taps.
      if (object.material.transparent) return false
      for (let o = object; o; o = o.parent) if (!o.visible) return false
      return true
    })
    if (!hit) return null
    for (let obj = hit.object; obj; obj = obj.parent)
      if (obj.userData.gun !== undefined) return { point: hit.point, gun: obj.userData.gun }
    return { point: hit.point }
  }
  previewStage(width, height, side) {
    if (!this.previewRenderer) {
      this.previewRenderer = new T.WebGLRenderer({ antialias: false, alpha: true })
      this.previewSketch = new Sketch(this.previewRenderer)
      this.previewRenderer.shadowMap.enabled = true
      this.previewRenderer.shadowMap.type = T.PCFSoftShadowMap
    }
    this.previewRenderer.setSize(width, height, false)
    const scene = new T.Scene()
    scene.add(new T.HemisphereLight(0xd0deff, 0xffb47f, 1.48))
    const sun = new T.DirectionalLight(0xffe0b4, 3.36)
    sun.position.set(side ? 13 : -13, 17, side ? 12 : -12)
    sun.castShadow = true
    sun.shadow.normalBias = 0.009
    scene.add(sun)
    const rim = new T.DirectionalLight(0xc4d9ff, 0.62)
    rim.position.set(3, 4, 5)
    scene.add(rim)
    return { scene, sun, canvas: this.previewRenderer.domElement }
  }
  preview(spec, side, ammo = 0, skin = -1, teamPaint = false) {
    const { scene, sun, canvas } = this.previewStage(460, 312, side)
    const camera = new T.OrthographicCamera(-4.08, 4.08, 2.77, -2.77, 0.1, 48)
    if (spec) {
      const mid = lidSide({ side }) * lidDepth(spec) * 0.5
      camera.position.set(mid + (side ? -13 : 13), 15, side ? -5 : 5)
      camera.lookAt(mid, 0.63, -0.48)
      const model = boat(scene, { ...spec, side, skin, loads: spec.guns.map(() => ammo) }, teamPaint)
      // Fit the actual raised lid, tools and launcher in camera space. Exclude
      // invisible ammo and the oversized transparent contact shadow plane.
      const bounds = new T.Box3(), part = new T.Box3(), toCamera = new T.Matrix4()
      camera.updateMatrixWorld()
      model.base.updateMatrixWorld()
      model.base.traverseVisible((o) => {
        if (!o.isMesh || o.material.transparent) return
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        toCamera.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
        bounds.union(part.copy(o.geometry.boundingBox).applyMatrix4(toCamera))
      })
      const center = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3())
      camera.translateX(center.x)
      camera.translateY(center.y)
      camera.zoom = 0.9 * Math.min(8.16 / size.x, 5.54 / size.y)
      camera.updateProjectionMatrix()
    } else {
      const model = rubber(scene, ammo)
      model.rotation.y = -0.41
      model.scale.setScalar(AMMO[ammo].model === 'brick' ? 3.46 : 4.15)
      camera.position.set(2, 18, 9)
      camera.lookAt(0, 0, 0)
    }
    this.previewSketch.render(scene, camera)
    sun.shadow.dispose()
    return canvas.toDataURL()
  }
  inspectCase(spec) {
    const { scene, sun, canvas } = this.previewStage(1152, 768, 0)
    sun.shadow.mapSize.set(1024, 1024)
    const camera = new T.PerspectiveCamera(28, 1.5, 0.1, 110)
    const model = boat(scene, spec)
    const offset = lidSide(spec) * lidDepth(spec) * 0.5
    model.base.position.x = -offset
    const wood = tex('wood', art.wood, { color: 0xe4d7d2, roughness: 0.69 })
    flat(scene, 140, 93.33, wood, 0, 0, 0)
    const center = new T.Vector3(0, spec.h, -0.43)
    // Orbit a stationary model. Sun, contact shadows and surface grain stay put.
    const radius = spec.d * 2.43 + 2.15
    function orbit(yaw, tilt) {
      camera.position.setFromSphericalCoords(radius, tilt, yaw - Math.PI / 2).add(center)
      camera.lookAt(center)
    }
    return {
      canvas,
      draw: (yaw, tilt) => {
        orbit(yaw, tilt)
        this.previewSketch.render(scene, camera)
      },
      dispose: () => sun.shadow.dispose(),
    }
  }
  pick(x, y, height = 0) {
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (x / this.w) * 2 - 1, y: 1 - (y / this.h) * 2 }, this.camera)
    return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -height), new T.Vector3())
  }
  frame(g, dt, time, flight, kick = 0, impact = 0) {
    const cam = this.camera,
      w = this.w,
      h = this.h
    const switching = this.high !== +this.top
    if (switching && !this.locked) {
      const step = dt / (g.phase === 'charge' ? .24 : .46)
      this.high = this.reduced || g.phase === 'snap' || flight
        ? +this.top : this.high + clamp(+this.top - this.high, -step, step)
    }
    const map = mapFor(g), arena = !!map.arena, scoped = arena && this.scope && !flight
    const high = this.high ** 2 * (3 - 2 * this.high), portrait = w / h < 1.18
    const pitch = !arena ? .808 : portrait ? 1.14 : h <= 560 && w / h > 1.9 ? .51 : .635
    const elev = pitch + high * (1.498 - pitch)
    const radius = arena ? arenaRadius(map.scale) : 0
    const yaw = (this.yaw = portrait && !this.home ? (arena ? -Math.PI / 2 : -1.115) : (map.cameraYaw ?? 0)),
      dist = (arena ? 50 : 40) * this.arenaScale
    const mid = g.boats.map(silhouette)
    const chartView = homeChart(g)
    this.mist(chartView, time, this.reduced)
    const shown = (i) => detected(g, g.boats[i]) && boatVisible(g.boats[i], flight)
    const phone = portrait && w <= 690
    const focus = new T.Vector3()
    let breadth
    const frame = arena && arenaFrame(radius + rimWidth, dist, elev, w / h, portrait)
    if (frame) {
      focus.set(Math.sin(yaw) * frame.offset, 0, Math.cos(yaw) * frame.offset)
    } else {
      const live = mid.filter((_, i) => shown(i))
      if (!live.length) live.push({ x: 0, z: 0 })
      const xs = live.map((o) => o.x),
        zs = live.map((o) => o.z)
      breadth = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
      focus.set(
        (Math.max(...xs) + Math.min(...xs)) / 2,
        0.35,
        (Math.max(...zs) + Math.min(...zs)) / 2 + 0.22,
      )
    }
    const axis = new T.Vector3(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev))
    cam.position.copy(focus).addScaledVector(axis, dist)
    cam.lookAt(focus)
    cam.updateMatrixWorld()
    const bounds = g.boats.map((b, i) => {
      const points = []
      for (const k of [-1, 1])
        for (const j of [-1, 1]) {
          const v = point(mid[i], k * mid[i].w * 0.5, j * mid[i].d * 0.5)
          const y = b.y + b.h + (k === lidSide(b) ? b.w * Math.sin(b.lid * RAD) : 0)
          points.push({ ...v, y }, { ...v, y: k === lidSide(b) && b.lid !== null ? y - 0.1 : b.y })
        }
      return points
    })
    let visibleH
    if (frame) {
      visibleH = frame.height
    } else {
      visibleH = Math.max(
        11 + high * 1.55,
        Math.min(14.6, breadth) + high * 2.4,
        ((portrait ? 12.8 : Math.min(25.9, breadth + 6.96)) * h) / w,
      )
      const verticalPadding = phone ? h / Math.max(h * 0.205, h * 0.5 - 186) : 0
      for (const p of bounds.filter((_, i) => shown(i)).flat()) {
        const v = new T.Vector3(p.x, p.y, p.z).applyMatrix4(cam.matrixWorldInverse)
        visibleH = Math.max(
          visibleH,
          (dist / -v.z) *
            Math.max(
              (Math.abs(v.x) * 2.19 * h) / w,
              Math.abs(v.y) * Math.max(verticalPadding, v.y > 0 ? 2.81 : 2.98),
            ),
        )
      }
      // Reserve space above the control strip for the whole buoy. Keep the
      // framing through the shot, even after commitPosition consumes the drop.
      if (this.turnStart !== g.start) {
        this.turnStart = g.start
        this.frameDrop = isHomeTeam(g) ? g.supply : null
      }
      if (this.frameDrop && g.boats.length > 2) {
        const s = this.frameDrop
        const v = new T.Vector3(s.x, s.y, s.z).applyMatrix4(cam.matrixWorldInverse)
        const space = Math.max(h * 0.2, h * 0.5 - (phone ? 147 : h < 520 ? 85 : 123))
        visibleH = Math.max(
          visibleH,
          (dist / -v.z) * h * Math.max(((Math.abs(v.x) + 1.35) * 2.1) / w, (-v.y + 1.1) / space),
        )
      }
      if (g.ground?.exit !== undefined) visibleH *= 1.19
    }
    if (!portrait && h <= 560) visibleH *= 1.065
    if (this.home) {
      focus.set(0, 0.56, 0)
      visibleH = Math.max(11.6, (18 * h) / w)
      if (w / h < 1.12) {
        focus.set(3.7, 0.4, 4)
        visibleH = Math.max(16, (12 * h) / w)
      }
    }
    // The table fit is the optional overview. Aiming and flight use the
    // same camera projection as picking, labels and drag previews.
    const whole = { x: focus.x, y: focus.y, z: focus.z, height: visibleH }
    const base = this.home ? whole : playerFrame(g, whole, w / h, high)
    const view = this.framing.update(g, base, flight, w / h, dt, {
      locked: this.locked, reduced: this.reduced, followShots: this.followShots, switching,
    })
    const t =
      flight?.result?.fall && flight.stop !== undefined
        ? 0.17 - flight.stop + flight.sinkAge
        : (flight?.fxAge ?? 2)
    const amplitude = !this.reduced && t < 0.32 ? (flight.result?.fall ? 0.225 : 0.136) * Math.exp(-t * 9) : 0
    this.zoom = flight && flight.elapsed > .08 ? 1 : 0
    cam.position.set(view.x, view.y, view.z)
    cam.position.addScaledVector(axis, dist)
    cam.position.x += Math.sin(t * 109 + 0.94) * amplitude
    cam.position.y += Math.sin(t * 83 - 1) * amplitude
    cam.position.z += Math.cos(t * 134) * amplitude * 0.6
    cam.updateMatrixWorld()
    cam.near = arena ? Math.max(0.1, this.arenaScale * 0.5) : 0.1
    // Include the floor behind the far edge in low, widescreen views.
    cam.far = (arena ? 150 : 80) * this.arenaScale
    cam.fov = 2 * Math.atan(view.height / (dist * 2)) * 180 / Math.PI
    if (phone) cam.setViewOffset(w, h, 0, h <= 700 ? 40 : 31, w, h)
    else if (cam.view?.enabled) cam.clearViewOffset()
    cam.updateProjectionMatrix()
    this.moving = !this.locked && (!!this.framing.transfer ||
      Math.abs(base.height - view.height) > .01 || Math.hypot(base.x - view.x, base.y - view.y, base.z - view.z) > .015)
    const actor = g.boats[g.turn]
    const sight = scoped && this.ghost?.mode === 'aim' ? this.ghost.pose : actor
    if (scoped) {
      this.scopeCenter = sightCamera(cam, sight, g.gun, w, h, map)
      this.scene.fog = this.haze ??= new T.Fog(this.arenaBackground, 133, 265)
      this.scene.background = this.haze.color
    } else if (this.scopeCenter) {
      this.scopeCenter = null
      this.scene.background = this.arenaBackground
      this.scene.fog = null
    }
    const previewPose = this.ghost?.mode === 'move' && !this.ghost.issue ? this.ghost.pose : actor
    this.pickup =
      isHomeTeam(g) && !g.followUp && ['aim', 'charge'].includes(g.phase) && inSupply(g, previewPose) ? g.supply.kind : null
    this.models.forEach((m, i) => {
      const current = g.turn === i,
        b = scoped && current ? sight : g.boats[i]
      if (!detected(g, b)) {
        m.base.visible = false
        m.ghost(null)
        this.imagine(b, null, null, time, true)
        this.status[i](null)
        return
      }
      const victim = flight?.result?.victim === i
      const r = victim ? flight.result : flight?.result?.others?.find((o) => o.victim === i)
      const effectAge = r ? flight.elapsed - flight.impactTime - (flight.fallen ? 0.82 : 0) : 0
      const preview = current ? this.pickup : null
      this.status[i](
        preview ? previewPose : b,
        preview,
        r,
        effectAge,
        this.reduced,
        g.shieldTime,
        flight,
        current && !flight,
      )
      m.ink.update(b.ink, dt, this.reduced, time)

      m.base.visible = !this.imagine(b, this.voyage, flight, time, this.reduced, g.local, m.finish) && shown(i)
      m.clay(b, this.voyage, time, this.reduced)
      m.ghost(scoped ? null : this.ghost)
      m.base.position.set(b.x, b.y, b.z)
      m.base.rotation.set(b.grade, b.angle - Math.PI * 0.5, b.bank, 'YXZ')
      const recoil = current ? kick : 0,
        dmg = r?.damage
      m.g.position.z = 0.11 * recoil + (dmg ? 0.22 : 0) * impact
      m.g.rotation.x = 0.028 * recoil + (dmg ? 0.065 : 0) * impact
      m.activeRing.visible =
        !scoped && !this.ghost && !this.voyage && !this.home && current && g.phase !== 'flight' && g.phase !== 'over'
      const gun = current ? g.gun : 0
      m.arrows.position.x = b.guns[gun] - m.activeRing.position.x
      const armTip = lever(b, gun)
      m.arrows.position.y = armTip.pivotY + armTip.outside * Math.sin(armTip.tilt)
      m.arrows.position.z =
        armTip.lip - armTip.outside * Math.cos(armTip.tilt) - (arena ? 1.19 : .69) - (this.reduced ? 0 : .08 * Math.sin(time * 4.4))
      const bounce = flight?.rabbit
      const pose = this.reduced ? b
        : bounce?.first.victim === i && !r?.retracted
          ? rulerPose(b, bounce.first, flight.elapsed - bounce.time)
          : rulerPose(b, r, effectAge)
      m.rulers.forEach(({ r, fulcrum, erasers, adjust, support }, j) => {
        const arm = lever(pose, j)
        adjust(arm)
        const fire = current && j === g.gun
        const tipped = victim && flight?.fallen && !flight.result.rescued && flight.result.index === j
        support.visible = !b.disabled.includes(j)
        fulcrum.visible = !!tipped || support.visible
        if (tipped) {
          fulcrum.updateWorldMatrix(true, false)
          const inv = fulcrum.matrixWorld.clone().invert()
          r.position.copy(flight.fallen.position).applyMatrix4(inv)
          // Convert Cannon's public components before Three reads its private fields.
          r.quaternion
            .copy(flight.fallen.quaternion)
            .premultiply(new T.Quaternion().setFromRotationMatrix(inv))
        } else {
          r.position.set(0, 0, arm.center)
          r.rotation.set(0, 0, 0)
          const hit = victim && flight.result.index === j
          fulcrum.rotation.set(
            arm.tilt + (fire ? kick * (arm.lift - arm.tilt) : 0) - (hit ? 0.18 * impact : 0),
            0,
            hit ? 0.12 * impact : 0,
          )
        }
        erasers.forEach((eraser, i) => {
          eraser.visible = i === b.loads[j] && !tipped && (!current || j > g.gun || (fire && !flight))
          if (eraser.visible) eraser.position.set(0, loadHeight(b, j), arm.seat - arm.center)
        })
      })
    })
    this.balls.forEach((list, i) =>
      list.forEach((ball, j) => {
        const body = i === flight?.ammo && flight.balls[j]
        ball.visible =
          !!body &&
          (isHomeTeam(g, actor) || inView(g, body.position)) &&
          flight.relay?.ball !== body &&
          !(flight.sinkAge > 0.35) &&
          !(flight.result?.part === 'desk' && flight.elapsed - flight.impactTime > 0.08)
        if (ball.visible) {
          ball.position.copy(body.position)
          ball.quaternion.copy(body.quaternion)
        }
      }),
    )
    this.satchel(isHomeTeam(g) ? g : { ...g, supply: null }, this.reduced ? 0 : time, this.pickup, !!this.voyage)
    if (this.animateScenery(flight, g, this.reduced ? 0 : time, this.reduced, scoped)) {
      this.moving = true
      this.shadows()
    }
    const visibleHit = impactVisible(g, flight?.result)
    this.comic(this.reduced || !visibleHit ? null : flight, cam)
    this.flash(visibleHit ? flight : null, cam)
    const hop = flight?.rabbit
    this.particles(
      this.reduced || !visibleHit
        ? null
        : hop && !flight.result
          ? {
              result: hop.first,
              impactTime: hop.time,
              elapsed: flight.elapsed,
              target: g.boats[hop.first.victim],
            }
          : flight,
    )
    this.sketch.render(this.scene, cam, arena ? (scoped ? 100 : dist) : 0, !arena && !map.gap, radius)
    return bounds.map((points, i) => {
      const ps = points.map((p) => this.screen(p))
      // Keep labels clear of the playable end of each ruler and aim arrows.
      this.models[i].rulers.forEach(({ r, fulcrum }, j) => {
        if (!fulcrum.visible || g.boats[i].disabled.includes(j)) return
        const tip = -lever(g.boats[i], j).length / 2 - (i === g.turn && g.gun === j ? (arena ? 3.8 : 1.3) : 0)
        for (const x of [-RW / 2, RW / 2])
          ps.push(this.screen(new T.Vector3(x, 0, tip).applyMatrix4(r.matrixWorld)))
      })
      const center = this.screen(mid[i])
      return {
        x: center.x,
        centerY: center.y,
        leftEdge: Math.min(...ps.map((p) => p.x)),
        rightEdge: Math.max(...ps.map((p) => p.x)),
        y: Math.min(...ps.map((p) => p.y)),
        bottom: Math.max(...ps.map((p) => p.y)),
      }
    })
  }
}
