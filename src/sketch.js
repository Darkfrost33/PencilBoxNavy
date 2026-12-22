import * as T from 'three'
import { random } from './art.js'

// The paper stays fixed on the screen. Only the drawing moves, so still areas
// don't flicker and the marks never introduce errors in aiming or picking.
function paper() {
  const rand = random(1996),
    texels = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < texels.length; i++) texels[i] = rand() * 256
  const tex = new T.DataTexture(texels, 256, 256)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
const vertexShader = `
varying vec2 pos;
void main(){
  pos=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`
const fragmentShader = `
uniform sampler2D paint,depthMap,paper;
uniform vec2 pixel;
uniform float widthScale;
uniform float chartDepthScale, chartRadius;
uniform vec2 clipPlane;
uniform bool ortho;
varying vec2 pos;
float distanceAt(vec2 p){
  float z=texture2D(depthMap,p).x;
  // Reciprocal depth is affine on a flat perspective surface. At chart
  // distances, differencing linear depth inks the empty sea at grazing angles.
  if(chartDepthScale>0.)return (1.-z)*chartDepthScale;
  float n=clipPlane.x,f=clipPlane.y;
  return ortho ? mix(n,f,z) : n*f/(f-z*(f-n));
}
float tone(vec3 c){return dot(c,vec3(.28,.57,.15));}
// Reconstruct the tabletop from the same depth buffer as the outlines. The
// window shade then stays aligned to the physical board as the camera moves.
uniform mat4 inverseVP;
uniform bool deskJoin;
float slat(float v, float center, float halfWidth, float feather) {
  return 1.-smoothstep(halfWidth,halfWidth+feather,abs(v-center));
}
vec3 pigment(vec2 p) {
  vec4 ink=texture2D(paint,p);
  return sRGBTransferOETF(vec4(ink.rgb/max(ink.a,.01),1.)).rgb;
}
void main(){
  vec4 grain=texture2D(paper,gl_FragCoord.xy/(widthScale*256.));
  vec2 p=pos+(grain.yz-.5)*pixel*.39;
  float stroke=chartDepthScale>0.?floor(widthScale+.5):1.10*widthScale;
  vec2 h=pixel*max(1.,stroke);
  vec2 x=vec2(h.x,0.),y=vec2(0.,h.y);
  float z=distanceAt(p);
  float edges=abs(distanceAt(p-x)+distanceAt(p+x)-2.*z)
             +abs(distanceAt(p-y)+distanceAt(p+y)-2.*z);
  float outline=smoothstep(.044,.39,edges);
  vec3 e=pigment(p+x),w=pigment(p-x),n=pigment(p+y),s=pigment(p-y);
  vec3 dx=e-w,dy=n-s;
  float trace=smoothstep(.26,.73,tone(abs(dx)+abs(dy)));
  vec3 c=pigment(pos);
  float val=tone(c);
  float shade=0., wood=0.;
  if(!ortho && chartDepthScale==0.){
    vec4 world=inverseVP*vec4(pos*2.-1.,texture2D(depthMap,pos).r*2.-1.,1.);
    vec3 point=world.xyz/world.w;
    wood=1.-smoothstep(.01,.12,point.y);
    float seam=point.x+.003*sin(16.*point.z);
    float feather=.45*length(fwidth(point.xz));
    if(deskJoin && wood>.99){
      c=mix(c,c*vec3(.30,.35,.52),slat(seam,0.,.038,.002+feather));
      c+=vec3(.19,.14,.07)*slat(seam,.053,.008,feather);
    }
    vec2 plane=point.xz-point.y*vec2(.765,.706);
    float u=plane.x-.27*plane.y, v=plane.y+.39*plane.x;
    shade=max(slat(v,-6.8,.62,.21),slat(v,6.45,.38,.22));
    shade=max(shade,max(slat(u,-9.68,.38,.19),slat(u,9.85,.4,.2)));
    shade=max(shade,smoothstep(8.7,9.3,abs(u))*.65);
  }
  // Keep the enamel silhouettes, but allow continuous transitions on water.
  if(chartDepthScale>0.){
    vec4 world=inverseVP*vec4(pos*2.-1.,texture2D(depthMap,pos).r*2.-1.,1.);
    wood=1.-smoothstep(.06,.20,abs(world.y/world.w));
    trace*=1.-.9*wood;
    // Lower the contrast of distant spectators without blurring the flags,
    // the playing surface, or anything in front of the sights.
    float stands=smoothstep(12.,16.,length(world.xz/world.w)-chartRadius);
    vec3 soft=mix(c,.25*(e+w+n+s),.56);
    c=mix(c,mix(soft,vec3(.054,.128,.25),.29),stands);
    outline*=1.-.87*stands;
    trace*=1.-.78*stands;
    val=tone(c);
    wood=max(wood,stands);
  }
  float band=val*6.;
  float ramp=floor(band)+smoothstep(.36,.64,fract(band));
  c+=(ramp/6.-val)*mix(.63,.15,wood);
  c=mix(vec3(tone(c)),c,1.10);
  c=(c-.38)*1.09+.37;
  c+=vec3(.018,.018,.060)*(1.-smoothstep(.12,.46,val));
  c=mix(c,c*vec3(.49,.60,.81)+vec3(.022,.02,.063),shade*.88);
  c=mix(c,vec3(.055,.065,.121),max(outline*.88,trace*.24));
  c+=.037*(grain.x-.5)+.018*(grain.w-.5);
  c*=1.-(chartDepthScale>0. ? .065 : .23)*smoothstep(.23,.74,length(pos-.5));
  float alpha=max(texture2D(paint,pos).a,outline*.78);
  gl_FragColor=vec4(clamp(c,0.,1.)*alpha,alpha);
}`
export class Sketch {
  constructor(renderer) {
    this.renderer = renderer
    this.size = new T.Vector2()
    this.target = new T.WebGLRenderTarget(1, 1, {
      colorSpace: T.SRGBColorSpace,
      depthTexture: new T.DepthTexture(1, 1),
      samples: Math.min(2, renderer.capabilities.maxSamples),
    })
    this.uniforms = {
      paint: { value: this.target.texture },
      depthMap: { value: this.target.depthTexture },
      pixel: { value: new T.Vector2() },
      widthScale: { value: 1 },
      chartDepthScale: { value: 0 },
      chartRadius: { value: 0 },
      clipPlane: { value: new T.Vector2() },
      ortho: { value: false },
      inverseVP: { value: new T.Matrix4() },
      deskJoin: { value: false },
      paper: { value: paper() },
    }
    const material = new T.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
    this.quad.frustumCulled = false
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  }
  render(scene, camera, chartDistance = 0, deskJoin = false, chartRadius = 0) {
    const r = this.renderer
    const { x: w, y: h } = r.getDrawingBufferSize(this.size)
    this.target.setSize(w, h)
    this.uniforms.pixel.value.set(1 / w, 1 / h)
    this.uniforms.widthScale.value = r.getPixelRatio()
    // Express chart edges relative to their depth at the viewing distance.
    this.uniforms.chartDepthScale.value = chartDistance ** 2 / (2 * camera.near)
    this.uniforms.chartRadius.value = chartRadius
    this.uniforms.ortho.value = !!camera.isOrthographicCamera
    this.uniforms.clipPlane.value.set(camera.near, camera.far)
    this.uniforms.deskJoin.value = deskJoin
    r.setRenderTarget(this.target)
    r.render(scene, camera)
    this.uniforms.inverseVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    r.setRenderTarget(null)
    r.render(this.quad, this.camera)
  }
}
