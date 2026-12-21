import * as T from 'three'
import { MAX_INK } from './game.js'

// Copy only surface positions, once per painted part. Distances in part space
// let a single splash wrap around the rim without painting empty space.
function surface(root, excluded) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const matrix = new T.Matrix4(), v = new T.Vector3(), vertices = []
  function visit(o) {
    if (excluded.includes(o)) return
    if (o.isMesh && !o.material.transparent) {
      matrix.multiplyMatrices(inverse, o.matrixWorld)
      const { index, attributes: { position } } = o.geometry
      for (let i = 0; i < (index || position).count; i++) {
        v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
        vertices.push(v.x, v.y, v.z)
      }
    }
    o.children.forEach(visit)
  }
  visit(root)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const material = new T.ShaderMaterial({
    uniforms: {
      spots: { value: Array.from({ length: MAX_INK }, () => new T.Vector4()) },
      colors: { value: Array.from({ length: MAX_INK }, () => new T.Color()) },
      count: { value: 0 },
      pulse: { value: 0 },
    },
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    depthWrite: false, transparent: true,
    vertexShader: `
      varying vec3 pos;
      void main() {
        pos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 pos;
      uniform vec4 spots[${MAX_INK}];
      uniform vec3 colors[${MAX_INK}];
      uniform int count;
      uniform float pulse;
      void main() {
        vec3 normal = normalize(cross(dFdx(pos), dFdy(pos)));
        for (int i = 0; i < ${MAX_INK}; ++i) {
          if (i >= count) break;
          vec3 p = (pos - spots[i].xyz) / spots[i].w;
          float r = length(p);
          if (r > 1.6) continue;
          vec3 seed = spots[i].xyz * 17.3;
          vec3 q = p / max(r, .01);
          float wave = dot(sin(q * 9. + seed), cos(q.yzx * 7. - seed));
          float d = r - .97 - .065 * wave - .31 * pow(max(0., wave * .52), 3.);
          // Small beads outside the irregular edge.
          vec3 cell = p * 3.4 + seed;
          float hash = fract(sin(dot(floor(cell), vec3(13., 41., 71.))) * 1751.);
          if (hash > .48) d = min(d, max(r - 1.48, (length(fract(cell) - .5) - hash * .33) / 3.4));
          // Keep steep faces luminous even at the dimmest point of the cycle.
          float side = 1. - abs(normal.y);
          float rim = .036 + .018 * side + .024 * pulse;
          if (d > rim + .025) continue;
          vec3 tint = colors[i] * (1.08 + .35 * side + pulse * (.56 + .35 * side));
          float glow = smoothstep(-.36, .0, d);
          tint = mix(min(tint, vec3(1.)), vec3(1.),
                     .025 * side + pulse * (.075 + .055 * side + .34 * glow));
          if (d > rim) tint = colors[i] * .26;
          else if (d > 0.) tint = vec3(1., .94, .76 + .24 * pulse);
          else if (d > -.06 && dot(q, vec3(-.7,.5,-.5)) > .6) tint = mix(tint, vec3(1.), .44);
          gl_FragColor = vec4(tint, 1.);
          #include <colorspace_fragment>
          return;
        }
        discard;
      }`,
  })
  const layer = new T.Mesh(geometry, material)
  layer.renderOrder = 2
  layer.raycast = () => {}
  root.add(layer)
  return layer
}

const bead = new T.SphereGeometry(1, 8, 5)
export function inkLayer(model) {
  const layers = new Map()
  const parent = (s) => s.gun == null ? model.g : model.rulers[s.gun].r
  let previous, spray, age = 1
  const origin = new T.Vector3()
  function burst(spots, exploding) {
    if (!spray) {
      spray = new T.InstancedMesh(bead, new T.MeshBasicMaterial(), MAX_INK * 10)
      spray.frustumCulled = false
      spray.raycast = () => {}
      model.g.add(spray)
    }
    const drops = []
    for (const s of spots) {
      origin.copy(s)
      if (s.gun != null) model.g.worldToLocal(parent(s).localToWorld(origin))
      for (let i = 0; i < 10; i++) {
        const angle = 2.4 * i + s.x
        const speed = (exploding ? 5 : 3) * (0.55 + i * .06)
        drops.push({ start: origin.clone(), vx: Math.sin(angle) * speed, vz: Math.cos(angle) * speed,
          vy: 2.5 + (i % 4), size: s.radius * (.045 + .017 * (i % 3)) })
        spray.setColorAt(drops.length - 1, new T.Color(s.color))
      }
    }
    spray.instanceColor.needsUpdate = true
    spray.count = drops.length
    spray.userData.drops = drops
    age = 0
  }
  const obj = new T.Object3D()
  return {
    update(spots, dt, reduced, time = 0) {
      if (spots !== previous) {
        for (const layer of layers.values()) {
          layer.visible = false
          layer.material.uniforms.count.value = 0
        }
        // Newest pigment wins where two spots overlap.
        for (let i = (spots?.length || 0) - 1; i >= 0; i--) {
          const s = spots[i], root = parent(s)
          if (!layers.has(root)) {
            const ruler = model.rulers[s.gun]
            layers.set(root, surface(ruler ? root : model.hull, ruler?.erasers || []))
          }
          const layer = layers.get(root)
          layer.visible = true
          const u = layer.material.uniforms, n = u.count.value++
          origin.copy(s)
          if (s.gun == null) origin.applyQuaternion(model.hull.quaternion.clone().invert())
          u.spots.value[n].set(origin.x, origin.y, origin.z, s.radius)
          u.colors.value[n].setHex(s.color)
        }
        const fresh = spots?.filter((s) => !previous?.includes(s))
        if (!reduced && previous?.length && !spots?.some((s) => previous.includes(s))) burst(previous, true)
        else if (!reduced && fresh?.length) burst(fresh, false)
        previous = spots
      }
      if (spots?.length) {
        const pulse = reduced ? 0.65 : 0.5 + 0.5 * Math.cos(time * Math.PI * 2 / 2.4)
        for (const layer of layers.values()) layer.material.uniforms.pulse.value = pulse
      }
      if (!spray) return
      age += dt
      spray.visible = age < .48
      if (!spray.visible) return
      spray.userData.drops.forEach(({ start, vx, vy, vz, size }, i) => {
        obj.position.set(start.x + age * vx, start.y + age * (vy - 10 * age), start.z + age * vz)
        obj.scale.setScalar(size * (1 - age / .48))
        obj.scale.y *= 1.5
        obj.updateMatrix()
        spray.setMatrixAt(i, obj.matrix)
      })
      spray.instanceMatrix.needsUpdate = true
    },
    dispose() {
      for (const layer of layers.values()) {
        layer.geometry.dispose()
        layer.material.dispose()
      }
      spray?.dispose()
    },
  }
}
