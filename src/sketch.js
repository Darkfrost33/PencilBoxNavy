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
uniform float chartDepthScale;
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
float lead(vec2 q,float spacing,vec2 direction,float wobble){
  float stroke=dot(q,direction)/spacing + wobble;
  float d=abs(fract(stroke)-.5);
  return 1.-smoothstep(.035,.215,d);
}
void main(){
  vec2 q=gl_FragCoord.xy/widthScale;
  vec4 noise=texture2D(paper,q/256.);
  vec4 tooth=texture2D(paper,q/(256.*5.7));
  vec4 fiber=texture2D(paper,q/(256.*21.));
  vec4 ink=texture2D(paint,pos);
  // Sample depth on both sides of each stroke. Opposite slopes cancel on
  // the flat desk but creases, overlapping edges and silhouettes remain.
  vec2 p=pos+pixel*((tooth.xy-.5)*.78+(noise.xy-.5)*.34)*widthScale;
  vec2 h=pixel*max(1.,widthScale*(1.06+.34*(fiber.z-.5)));
  // Depth textures use nearest sampling. Always sample equidistant texels
  // on both sides of the sight line, including at fractional device scales.
  if(chartDepthScale>0.)h=pixel*max(1.,floor(widthScale+.5));
  vec2 x=vec2(h.x,0.),y=vec2(0.,h.y);
  float z=distanceAt(p);
  float edges=abs(distanceAt(p-x)+distanceAt(p+x)-2.*z)
             +abs(distanceAt(p-y)+distanceAt(p+y)-2.*z);
  float outline=smoothstep(.045,.4,edges);
  vec3 dx=texture2D(paint,p+x).rgb-texture2D(paint,p-x).rgb;
  vec3 dy=texture2D(paint,p+y).rgb-texture2D(paint,p-y).rgb;
  float trace=smoothstep(.16,.62,tone(abs(dx)+abs(dy)));
  vec3 c=sRGBTransferOETF(vec4(ink.rgb/max(ink.a,.01),1.)).rgb;
  c=min(c,vec3(1.));
  float l=tone(c);
  float band=l*7.;
  float ramp=floor(band)+smoothstep(.30,.70,fract(band));
  c+=(ramp/7.-l)*.42;
  // Warm off-white stock, blue-black ink and broken diagonal pencil lines.
  c=mix(vec3(l),c,1.07);
  c=c*vec3(.92,.902,.859)+vec3(.078,.074,.083);
  float shade=1.-smoothstep(.22,.75,l);
  float wobble=.16*(tooth.x-.5)+.36*(fiber.y-.5)+.065*(noise.y-.5);
  float hatch=lead(q,5.15,vec2(.79,-.612),wobble)*shade;
  hatch+=lead(q,6.65,vec2(.47,.883),wobble*.8)*smoothstep(.49,1.,shade)*.64;
  float bite=.50+.35*tooth.z+.4*noise.x;
  c=mix(c,vec3(.135,.122,.18),hatch*bite*.39);
  float edge=max(outline*.84,trace*.29)*bite;
  c=mix(c,vec3(.118,.122,.165),min(.94,edge));
  c+=.048*(noise.z-.5)+.024*(tooth.w-.5)+.016*(fiber.w-.5);
  float alpha=max(ink.a,outline*.78);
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
      clipPlane: { value: new T.Vector2() },
      ortho: { value: false },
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
  render(scene, camera, chartDistance = 0) {
    const r = this.renderer
    const { x: w, y: h } = r.getDrawingBufferSize(this.size)
    this.target.setSize(w, h)
    this.uniforms.pixel.value.set(1 / w, 1 / h)
    this.uniforms.widthScale.value = r.getPixelRatio()
    // Express chart edges relative to their depth at the viewing distance.
    this.uniforms.chartDepthScale.value = chartDistance ** 2 / (2 * camera.near)
    this.uniforms.ortho.value = !!camera.isOrthographicCamera
    this.uniforms.clipPlane.value.set(camera.near, camera.far)
    r.setRenderTarget(this.target)
    r.render(scene, camera)
    r.setRenderTarget(null)
    r.render(this.quad, this.camera)
  }
}
