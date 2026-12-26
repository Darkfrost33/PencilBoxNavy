import * as T from 'three'
import { inView, isHomeTeam } from '../recon.js'
import { guidancePoint } from '../physics/guidance.js'

const segments = 48
const afterglow = .18
const vertexShader = `
varying vec2 v;
void main(){
  v=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const ribbon = `
  float side=abs(v.x);
  float wake=age-v.y;
  float flick=.5+.5*sin(v.y*45.-age*18.);
  float thread=1.-smoothstep(.03,.11,abs(side-.70-.11*flick));
  float edge=1.-smoothstep(.44,1.,side);
  float gold=1.-smoothstep(.12,.33,side);
  float white=1.-smoothstep(.04,.14,side);
  vec3 ink=mix(vec3(.21,.015,.84),vec3(.72,.34,1.),edge*.58+thread*.41);
  ink=mix(ink,vec3(1.,.57,.05),gold);
  ink=mix(ink,vec3(1.,1.,.92),white);
  float alpha=max(edge,thread*(.35+.5*flick))*(1.-smoothstep(.28,.64,wake));
  gl_FragColor=vec4(ink,alpha*fade);`

const turn = `
  vec2 p=2.*v-1.;
  float t=clamp(age/.43,0.,1.);
  float r=length(p);
  float angle=atan(p.y,p.x);
  float ring=.24+.44*(1.-(1.-t)*(1.-t));
  float edge=abs(r-ring);
  float band=1.-smoothstep(.022,.047,edge);
  float haze=1.-smoothstep(.0,.2,edge);
  float echo=1.-smoothstep(.006,.024,abs(r-ring-.085));
  float id=floor(angle*3.);
  float tip=.72+.21*sin(id*91.);
  float ray=abs(fract(angle*3.)-.5)*r;
  float lines=(1.-smoothstep(.012,.037,ray))*smoothstep(.17,.38,r)*(1.-smoothstep(tip-.33,tip,r));
  float a=angle+age*1.7;
  vec2 star=abs(vec2(cos(a),sin(a)))*r;
  float flare=1.-smoothstep(.77,.91,max(star.x,star.y)+min(star.x,star.y)*6.);
  float light=max(band,flare);
  vec3 ink=mix(vec3(.29,.018,.89),vec3(1.,.58,.08),max(lines,max(echo,light)));
  ink=mix(ink,vec3(1.,.99,.84),smoothstep(.53,.98,light));
  float alpha=max(.84*haze,max(.82*echo,max(lines,light)));
  gl_FragColor=vec4(ink,alpha*(1.-smoothstep(.14,.43,age))*fade);`

// Rebuild from simulation time, never from the previous rendered position.
// Pausing, frame skips and the CPU speed switch all leave the same trail.
export function guidanceEffects(scene) {
  const uniforms = { age: { value: 0 }, fade: { value: 0 } }
  function layer(geometry, paint) {
    const material = new T.ShaderMaterial({
      uniforms, vertexShader, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
      fragmentShader: 'varying vec2 v; uniform float age,fade; void main(){' + paint + '}',
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const trail = layer(new T.PlaneGeometry(1, 1, 1, segments), ribbon)
  const glint = layer(new T.PlaneGeometry(4.6, 4.6), turn)
  const { position, uv } = trail.geometry.attributes
  const points = Array.from({ length: segments + 1 }, () => new T.Vector3())
  const view = new T.Vector3(), side = new T.Vector3()
  return (g, flight, camera) => {
    trail.visible = glint.visible = false
    const path = flight?.guidance
    if (!path || flight.elapsed < path.start) return
    const age = flight.elapsed - path.start
    // A bounce or a side pellet can outlive the primary projectile.
    const tip = Math.min(age, path.duration, (path.stop ?? Infinity) - path.start)
    if (age - tip >= afterglow) return
    uniforms.age.value = age
    uniforms.fade.value = 1 - T.MathUtils.smoothstep(age - tip, 0, afterglow)
    const home = isHomeTeam(g)
    if (age < .43 && (home || inView(g, path.origin))) {
      glint.visible = true
      glint.position.copy(path.origin)
      glint.quaternion.copy(camera.quaternion)
    }
    const tail = Math.max(-.18, -path.start, age - .64)
    if (tip <= tail) return
    camera.getWorldDirection(view)
    // Include the turn itself as a vertex, even on a very short correction.
    const joint = tip === 0 ? segments : tail < 0
      ? T.MathUtils.clamp(Math.round(-tail * segments / (tip - tail)), 1, segments - 1) : 0
    const bend = Math.max(0, tail)
    let first = 0
    for (let i = 0; i <= segments; i++) {
      const t = joint && i <= joint ? tail * (1 - i / joint)
        : bend + (tip - bend) * (i - joint) / (segments - joint)
      const p = points[i].copy(guidancePoint(path, t))
      // Never bridge an invisible stretch of an incoming shot through fog.
      if (!home && !inView(g, p)) first = i + 1
      uv.setXY(i * 2, -1, t)
      uv.setXY(i * 2 + 1, 1, t)
    }
    if (first >= segments) return
    for (let i = first; i <= segments; i++) {
      const p = points[i]
      side.subVectors(points[Math.min(segments, i + 1)], points[Math.max(first, i - 1)]).cross(view)
      const taper = Math.sqrt((i - first) / (segments - first))
      side.setLength(.39 * taper * (.48 + .52 * Math.min(1, (segments - i) / 4)))
      position.setXYZ(i * 2, p.x - side.x, p.y - side.y, p.z - side.z)
      position.setXYZ(i * 2 + 1, p.x + side.x, p.y + side.y, p.z + side.z)
    }
    trail.geometry.setDrawRange(first * 6, (segments - first) * 6)
    position.needsUpdate = uv.needsUpdate = true
    trail.visible = true
  }
}
