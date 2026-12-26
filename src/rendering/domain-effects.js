import * as T from 'three'
import { IMPACT_DELAY, IMPACT_RELEASE } from '../effects.js'
import { detected, impactVisible, inView, isHomeTeam } from '../recon.js'

// Resolve visibility and event timing once for the camera and the effects.
// An off-screen participant must not pull the camera into unexplored territory.
export function domainFrame(g, flight, reduced = false) {
  const owners = g.boats.filter(b => b.hp && b.domainUntil && detected(g, b))
  const visibleHit = impactVisible(g, flight?.result)
  const flash = visibleHit && flight?.blackFlash && (isHomeTeam(g) || inView(g, flight.blackFlash.hit))
    ? flight.blackFlash : null
  const expansion = flight?.expansion && owners.some(b => b.side === g.turn)
    ? flight.elapsed - flight.expansion.time - (flash ? .25 : 0) : null
  const silhouette = !!flash && !reduced && flash.age >= IMPACT_DELAY && flash.age < IMPACT_RELEASE &&
    detected(g, g.boats[flash.victim])
  return { owners, visibleHit, flash, flashAge: flash?.age ?? null, expansion, silhouette }
}

const fragmentShader = `
varying vec2 pos;
uniform sampler2D depthMap;
uniform mat4 inverseVP;
uniform vec4 origins[4];
uniform vec2 axis, centre;
uniform int count;
uniform bool silhouette;
uniform float radius, burst, progress, aspect;
float zig(float x) { return abs(fract(x)-.5)-.25; }
float stroke(float distance, float width, float pixel){
  return clamp((width-abs(distance))/pixel+.5,0.,1.)*min(1.,2.*width/pixel);
}
// A moving swell gives each full-length pen stroke a sense of direction.
// Different spacing for the hairlines keeps the bundles irregular.
float speedLines(vec2 uv){
  float row = uv.y*15.;
  float pixel = length(vec2(dFdx(row),dFdy(row)));
  float id = floor(row)+37.;
  vec4 rnd = fract(sin(id*vec4(7.53,34.71,17.21,8.97))*1543.7);
  float d = fract(row)-(.14+.72*rnd.x);
  float sweep = progress*(1.8+.85*rnd.z)-.41+1.08*(rnd.w-.5);
  float along = uv.x-sweep;
  float pressure = max(0.,1.-abs(along)*mix(1.45,5.,step(0.,along)));
  float width = .012+(.018+.093*rnd.y*rnd.y)*pressure;
  float mainLine = stroke(d,width,pixel);
  float side = rnd.x < .5 ? 1. : -1.;
  float twin = stroke(d-side*(.08+.24*rnd.z),.006+.012*pressure,pixel);
  float fineRow = row*1.83;
  vec2 bristle = fract(sin((floor(fineRow)+51.)*vec2(4.91,12.23))*959.6);
  float fine = stroke(fract(fineRow)-.1-.8*bristle.x, .012+.01*bristle.y, pixel*1.83);
  // Leave a clear lane through the hit so the ruler reads in silhouette.
  float bundle = step(1.,abs(row))*max(mainLine,step(.24,rnd.y)*twin);
  return max(bundle,step(2.,abs(fineRow))*step(.35,bristle.y)*fine);
}
void main(){
  // Recover actual surface points so a wave follows the hills, clips at
  // cover and stays anchored to the desk during a moving camera shot.
  float depth = texture2D(depthMap,pos).r;
  vec4 p = inverseVP*vec4(pos*2.-1.,depth*2.-1.,1.);
  vec3 world = p.xyz/p.w;
  if(count == 0){
    // Project the viewport onto the tangent and its normal. Both axes now
    // span a whole screen, including steep shots on a portrait display.
    vec2 size = vec2(aspect,1.);
    vec2 normal = vec2(-axis.y,axis.x);
    vec2 uv = vec2(dot((pos-.5)*size,axis)/dot(size,abs(axis)),
                   dot((pos-centre)*size,normal)/dot(size,abs(normal)));
    float speed = speedLines(uv);
    if(silhouette){
      // Keep a narrow black gutter between the white lid and any passing line.
      vec2 pad = .012*min(1.,aspect)/size;
      float edge = min(texture2D(depthMap,pos+axis*pad).r,texture2D(depthMap,pos-axis*pad).r);
      edge = min(edge,min(texture2D(depthMap,pos+normal*pad).r,texture2D(depthMap,pos-normal*pad).r));
      gl_FragColor = vec4(vec3(1.),step(.99999,min(depth,edge))*speed);
      return;
    }
    float background = 1.-smoothstep(.04,.21,world.y);
    float fade = 1.-smoothstep(.38,1.,progress);
    gl_FragColor = vec4(1.,.96,.82,speed*background*fade*.55);
    return;
  }
  float shade = smoothstep(.24,.67,length(pos-.5));
  float floorMask = 1.-smoothstep(.22,1.6,world.y);
  float x = world.x+.86*world.z;
  float noise = zig(x*.81)+.27*zig(x*2.5)+.12*zig(x*6.1);
  float first = 1e3, second = 1e3, ring = 1e3;
  vec3 accent = vec3(0.);
  // Nearest and runner-up distances describe one shared seam even in a
  // four-way clash. Never stack multiple translucent domes on the same pixel.
  for(int i=0;i<4;i++){
    if(i>=count) break;
    float distanceOnDesk = length(world.xz-origins[i].xy);
    float d = distanceOnDesk + (i == 0 ? noise : -noise)*.53*burst;
    if(d<first){
      second = first;
      first = d;
      ring = abs(distanceOnDesk-origins[i].w);
      accent = origins[i].z<.5 ? vec3(.32,.73,1.) : vec3(1.,.56,.22);
    }else second = min(second,d);
  }
  float band = radius-first;
  float border = second-first;
  float gap = min(abs(band),border*.5);
  float feather = clamp(fwidth(first),.012,.10);
  float rim = 1.-smoothstep(.032,.062+feather,gap);
  float halo = 1.-smoothstep(.0,.74,gap);
  float area = smoothstep(-.62,.04,band);
  float wash = area*(.36+.24*shade)*burst;
  vec3 colour = mix(vec3(.034,.022,.134)+accent*.055,accent,halo*.87);
  colour = mix(colour,vec3(.94,.98,1.),rim*.9);
  float strength = max(wash,(rim*.92+halo*.56)*smoothstep(-.72,-.05,band)*burst);
  // A quiet ground mark identifies each active owner after expansion.
  float seal = (1.-smoothstep(.028,.06+feather,ring))*.6 + (1.-smoothstep(.0,.34,ring))*.3;
  if(seal>strength){
    colour = accent;
    strength = seal;
  }
  gl_FragColor = vec4(colour,mix(.1*shade*burst,min(.95,strength),floorMask));
}`

// One optional draw after the paper pass. Nothing accumulates between
// frames, so pausing, changing speed and restarting need no effect cleanup.
export function domainEffects(sketch) {
  const uniforms = {
    depthMap: sketch.uniforms.depthMap, inverseVP: sketch.uniforms.inverseVP, silhouette: sketch.uniforms.silhouette,
    axis: { value: new T.Vector2() }, centre: { value: new T.Vector2() },
    aspect: { value: 1 }, progress: { value: 0 },
    origins: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    count: { value: 0 }, radius: { value: 0 }, burst: { value: 0 },
  }
  const layer = new T.Mesh(sketch.quad.geometry, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: sketch.quad.material.vertexShader, fragmentShader,
  }))
  layer.frustumCulled = false
  const contact = new T.Vector3(), start = new T.Vector3()
  return ({ owners, expansion, flash, flashAge: t }, centres, camera, reduced) => {
    const duration = .32, streakAge = t - IMPACT_DELAY
    if (!reduced && flash && streakAge >= 0 && streakAge < duration) {
      uniforms.count.value = 0
      contact.copy(flash.hit).project(camera)
      start.copy(flash.hit).addScaledVector(flash.incoming, -.03).project(camera)
      uniforms.aspect.value = camera.aspect
      uniforms.progress.value = streakAge / duration
      uniforms.centre.value.set(.5+.5*contact.x, .5+.5*contact.y)
      const axis = uniforms.axis.value.set((contact.x - start.x) * camera.aspect, contact.y - start.y)
      if (axis.lengthSq() < 1e-6) axis.set(1, 0)
      axis.normalize()
    } else {
      const count = owners.length
      if (!count) return
      owners.forEach((b, i) => {
        const mid = centres[b.side]
        uniforms.origins.value[i].set(mid.x, mid.z, b.teamSlot, .5 * Math.hypot(mid.w, mid.d) + .61)
      })
      const age = expansion ?? 1
      uniforms.count.value = count
      uniforms.burst.value = reduced || age < 0 ? 0 : 1 - T.MathUtils.smoothstep(age, .4, .69)
      uniforms.radius.value = 3.66 + age * (count > 1 ? 30 : 36)
    }
    const renderer = sketch.renderer
    const clear = renderer.autoClear
    try {
      renderer.autoClear = false
      renderer.render(layer, sketch.camera)
    } finally {
      renderer.autoClear = clear
    }
  }
}
