// games/neonDerelict/renderer.js — WebGL2 renderer drawn into an offscreen canvas, then stamped
// onto the Hub's 2D canvas. One instance per browser window.

import { MAT_COUNT, items as ITEM_SPOTS, floorBelow } from './map.js';
import { TEX, paintLayers } from './textures.js';
import { bakeWorld, probe, ATLAS } from './bake.js';
import { MESHES, MODEL_DATA, MODEL_STRIDE } from './models.js';
import { EYE, WEAPONS, colorOf, lookDir } from './sim.js';
import { rgb } from './fx.js';

// ---------------------------------------------------------------- matrices (column-major)
const ident = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
const T = (m, x, y, z) => { const o = m.slice(); for (let r = 0; r < 4; r++) o[12 + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]; return o; };
const S = (m, x, y = x, z = x) => { const o = m.slice(); for (let r = 0; r < 4; r++) { o[r] *= x; o[4 + r] *= y; o[8 + r] *= z; } return o; };
function rot(m, a, i, j) { // rotates column i towards column j
  const o = m.slice(), c = Math.cos(a), s = Math.sin(a);
  for (let r = 0; r < 4; r++) { const p = m[i * 4 + r], q = m[j * 4 + r]; o[i * 4 + r] = p * c + q * s; o[j * 4 + r] = q * c - p * s; }
  return o;
}
const RX = (m, a) => rot(m, a, 1, 2);
const RY = (m, a) => rot(m, a, 2, 0);
const RZ = (m, a) => rot(m, a, 0, 1);
function perspective(vfov, aspect, n, f) {
  const t = 1 / Math.tan(vfov / 2);
  return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
}
function rigidInverse(m) {
  const o = ident();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[j * 4 + i] = m[i * 4 + j];
  for (let i = 0; i < 3; i++) o[12 + i] = -(m[i * 4] * m[12] + m[i * 4 + 1] * m[13] + m[i * 4 + 2] * m[14]);
  return o;
}

// ---------------------------------------------------------------- shaders
const NL = 10;
const COMMON = `
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform int uLN; uniform vec3 uEye;
vec3 dyn(vec3 p, vec3 n){ vec3 s=vec3(0.); for(int i=0;i<${NL};i++){ if(i>=uLN) break; vec3 d=uLP[i].xyz-p; float r=uLP[i].w; float q=dot(d,d); if(q<r*r){ float k=1.-q/(r*r); s+=uLC[i]*k*k*(max(dot(n,d)/sqrt(q+.001),0.)*.8+.2);} } return s; }
vec3 tone(vec3 c){ return 1.-exp(-c*1.95); }
vec3 fog(vec3 c, float d){ return mix(vec3(.035,.03,.085), c, exp(-d*.013)); }
`;
const WORLD_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; layout(location=3) in vec2 aL; layout(location=4) in float aM; layout(location=5) in vec3 aC;
uniform mat4 uVP; out vec3 vP; out vec3 vN; out vec2 vT; out vec2 vL; flat out float vM; out vec3 vC;
void main(){ vP=aP; vN=aN; vT=aT; vL=aL; vM=aM; vC=aC; gl_Position=uVP*vec4(aP,1.); }`;
const WORLD_FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vP; in vec3 vN; in vec2 vT; in vec2 vL; flat in float vM; in vec3 vC; out vec4 o;
uniform sampler2DArray uTex; uniform sampler2D uMap; uniform float uTime;
${COMMON}
void main(){
  vec4 t=texture(uTex,vec3(vT,vM));
  vec3 L=texture(uMap,vL).rgb;
  vec3 n=normalize(vN), e=uEye-vP; float d=length(e); e/=d;
  vec3 light=L*1.25+dyn(vP,n);
  float lum=dot(t.rgb,vec3(.33));
  // polished-metal sheen: grazing angles pick up more of the baked light
  float fr=pow(1.-max(dot(n,e),0.),4.);
  vec3 c=t.rgb*t.rgb*3.1*light+L*fr*(.35+lum)*.55;
  float g=t.a;
  float pulse=.92+.08*sin(uTime*2.+vP.x*.35+vP.z*.27);
  c=mix(c,t.rgb*vC*2.1*pulse+.12*vC,g);
  o=vec4(fog(tone(c),d*(1.-g*.6)),g*.85);
}`;
const MODEL_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aG; layout(location=4) in float aK;
uniform mat4 uVP; uniform mat4 uM; out vec3 vP; out vec3 vN; out vec3 vC; out float vG; out float vK; out vec3 vO;
void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; vO=aP; mat3 m=mat3(uM); vN=m*aN; vC=aC; vG=aG; vK=aK; gl_Position=uVP*w; }`;
const MODEL_FS = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec3 vC; in float vG; in float vK; in vec3 vO; out vec4 o;
uniform vec3 uCol; uniform vec3 uAmb; uniform vec3 uDir; uniform float uRim; uniform float uGlow; uniform float uHurt; uniform float uShield; uniform float uTime;
${COMMON}
void main(){
  vec3 n=normalize(vN), e=uEye-vP; float d=length(e); e/=d;
  float df=dot(n,uDir)*.5+.5;
  vec3 light=uAmb*(.28+1.05*df*df)+dyn(vP,n);
  vec3 base=mix(vC,uCol*(.3+vC*.9),vK*(1.-vG));
  vec3 h=normalize(uDir+e);
  vec3 c=base*light*1.5+uAmb*pow(max(dot(n,h),0.),24.)*.6;
  float rim=pow(1.-max(dot(n,e),0.),2.6);
  c+=uCol*rim*uRim;
  vec3 gl=mix(vC,mix(uCol,vec3(1.),.18),vK)*2.*uGlow;
  c=mix(c,gl,vG);
  c=mix(c,vec3(2.2,.5,.4),uHurt*.65);
  float sh=uShield*(.35+rim)*(.6+.4*sin(vP.y*26.-uTime*14.));
  c+=uCol*sh*1.4;
  o=vec4(fog(tone(c),d*.8),clamp(vG*uGlow*.8+rim*uRim*.25+sh*.5+uHurt*.3,0.,1.));
}`;
const FX_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aT; layout(location=2) in vec4 aC; layout(location=3) in float aK;
uniform mat4 uVP; out vec2 vT; out vec4 vC; flat out float vK; void main(){ vT=aT; vC=aC; vK=aK; gl_Position=uVP*vec4(aP,1.); }`;
const FX_FS = `#version 300 es
precision highp float; in vec2 vT; in vec4 vC; flat in float vK; out vec4 o; uniform float uAdd;
void main(){
  float r=length(vT), a;
  if(vK<.5) a=smoothstep(1.,0.,r)*smoothstep(1.,.2,r);           // soft blob
  else if(vK<1.5) a=smoothstep(.72,.9,r)*smoothstep(1.,.92,r);   // ring
  else if(vK<2.5) { float y=abs(vT.y); a=smoothstep(1.,0.,y)*.5+smoothstep(.35,.1,y); } // beam
  else if(vK<3.5) a=smoothstep(1.,.75,r);                        // solid disc
  else { float y=abs(vT.y); a=smoothstep(1.,0.,abs(vT.x))*(1.-(vT.y*.5+.5)); }          // light shaft
  a*=vC.a; if(a<.003) discard;
  o=uAdd>.5?vec4(vC.rgb*a,min(1.,a)*.7):vec4(vC.rgb,a);
}`;
const GLASS_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; uniform mat4 uVP; out vec3 vP; out vec3 vN; out vec2 vT;
void main(){ vP=aP; vN=aN; vT=aT; gl_Position=uVP*vec4(aP,1.); }`;
const GLASS_FS = `#version 300 es
precision highp float; in vec3 vP; in vec3 vN; in vec2 vT; out vec4 o; ${COMMON}
void main(){ vec3 e=normalize(uEye-vP); float f=pow(1.-abs(dot(e,normalize(vN))),3.);
  float s=smoothstep(.06,.0,abs(fract((vT.x+vT.y)*.22)-.5)-.09)*.05;
  vec3 c=vec3(.3,.6,.9)*(.05+f*.4+s)+dyn(vP,normalize(vN))*.12; o=vec4(c,0.); }`;
const SKY_VS = `#version 300 es
uniform mat4 uInv; out vec3 vD; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 w=uInv*vec4(p,1.,1.); vD=w.xyz/w.w; gl_Position=vec4(p,1.,1.); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec3 vD; out vec4 o; uniform float uTime;
float h(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*ns(p); p*=2.1; a*=.5; } return s; }
float stars(vec3 d,float k){ vec3 p=d*k, c=floor(p); float r=h(c); vec3 q=fract(p)-.5; return r>.965?smoothstep(.32,.0,length(q))*(.4+.6*fract(r*91.))*(.8+.2*sin(uTime*2.+r*400.)):0.; }
void main(){
  vec3 d=normalize(vD);
  vec3 c=vec3(.012,.01,.035);
  float n=fbm(d*2.4+3.), m=fbm(d*4.5-7.);
  c+=vec3(.55,.1,.5)*pow(n,3.)*1.3+vec3(.05,.35,.6)*pow(m,3.)*1.1;
  float g=stars(d,70.)+stars(d,120.)*.7; c+=g;
  // two planets so every side of the station has something to look at
  float glow=0.;
  for(int i=0;i<2;i++){
    vec3 pc=i==0?normalize(vec3(.82,.34,-.52)):normalize(vec3(-.7,.62,.45)); float R=i==0?.42:.2;
    float b=dot(d,pc); float ds=sqrt(max(0.,1.-b*b));
    if(b>0.){
      if(ds<R){ vec3 up=abs(pc.y)<.9?vec3(0,1,0):vec3(1,0,0); vec3 rx=normalize(cross(up,pc)), ry=cross(pc,rx);
        vec2 q=vec2(dot(d,rx),dot(d,ry))/R; vec3 N=vec3(q,sqrt(max(0.,1.-dot(q,q))));
        float band=fbm(vec3(q.x*1.2,N.y*7.+q.x*.8,float(i)*9.)+vec3(uTime*.01,0,0));
        vec3 a=i==0?mix(vec3(.9,.36,.22),vec3(.98,.74,.42),band):mix(vec3(.12,.35,.6),vec3(.5,.9,.95),band);
        float li=max(dot(N,normalize(vec3(-.65,.45,.45))),0.);
        c=a*(li*1.15+.02)+vec3(.4,.6,1.)*pow(1.-N.z,3.)*li*.8;
      } else c+=(i==0?vec3(1.,.5,.3):vec3(.3,.7,1.))*exp(-(ds-R)*22.)*.22;
      if(i==0){ vec3 rn=normalize(vec3(.28,.9,.3)); float den=dot(d,rn); float t=dot(pc,rn)/den; if(t>0.){ vec3 hp=d*t-pc; float rr=length(hp)/R; if(rr>1.35&&rr<2.15&&(ds>R||t<b)){ float w=.35+.65*ns(vec3(rr*26.,0,0)); c=mix(c,vec3(.95,.75,.6),w*.5*smoothstep(1.35,1.42,rr)*smoothstep(2.15,2.05,rr)); } } }
    }
  }
  o=vec4(min(c,1.),min(.6,g*.6));
}`;
const POST_VS = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
const BRIGHT_FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
vec3 s(vec2 p){ vec4 c=texture(uT,p); float l=max(c.r,max(c.g,c.b)); return c.rgb*(c.a+smoothstep(.82,1.,l)*.35); }
void main(){ o=vec4((s(uv+uPx*vec2(1,1))+s(uv+uPx*vec2(-1,1))+s(uv+uPx*vec2(1,-1))+s(uv+uPx*vec2(-1,-1)))*.25,1.); }`;
const BLUR_FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uD;
void main(){ vec3 c=texture(uT,uv).rgb*.227; c+=(texture(uT,uv+uD*1.385).rgb+texture(uT,uv-uD*1.385).rgb)*.316; c+=(texture(uT,uv+uD*3.231).rgb+texture(uT,uv-uD*3.231).rgb)*.0703; o=vec4(c,1.); }`;
const FINAL_FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uT; uniform sampler2D uB; uniform sampler2D uB2; uniform float uHurt; uniform float uDead; uniform float uTime;
void main(){
  vec2 q=uv-.5; float v=dot(q,q); vec2 ca=q*v*(.006+uHurt*.03);
  vec3 c=vec3(texture(uT,uv+ca).r,texture(uT,uv).g,texture(uT,uv-ca).b);
  c+=texture(uB,uv).rgb*.75+texture(uB2,uv).rgb*.8;
  c*=1.-v*.75;
  c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.05,.75,.85),uDead*.75);
  c+=vec3(.75,.03,.08)*uHurt*smoothstep(.12,.55,v);
  o=vec4(pow(c,vec3(.93)),1.);
}`;

const rgbCache = new Map();
const col = (hex) => { if (!rgbCache.has(hex)) rgbCache.set(hex, rgb(hex)); return rgbCache.get(hex); };
const WCOL = WEAPONS.map((w) => rgb(w.color));
const ITEM_COL = { health: [0.25, 1, 0.5], mega: [0.3, 0.75, 1], ammo: [1, 0.75, 0.25], rocket: WCOL[3], rail: WCOL[2], shred: WCOL[1] };
const GUN_FOV = 0.95; // guns get their own lens so they look the same on full and half screens
const HOLD = [[0.18, -0.19, -0.7], [0.18, -0.195, -0.7], [0.18, -0.195, -0.72], [0.2, -0.225, -0.74]];
const GUN_SCALE = 0.82;
const MUZZLE = [-0.54, -0.56, -0.78, -0.6];

export class Renderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.gl = gl;
    this.failed = !gl;
    this.ready = false;
    this.progress = 0;
    this.quality = 1;
    this.slow = 0;
    this.targets = new Map();
    this.fxData = new Float32Array(4 * 6 * 10 * 1400);
    if (!gl) return;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.baker = bakeWorld();
    this.setup();
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }

  vao(data, stride, attrs, usage) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
    let off = 0;
    attrs.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
    gl.bindVertexArray(null);
    return { vao, buf };
  }

  setup() {
    const gl = this.gl;
    this.P = {
      world: this.program(WORLD_VS, WORLD_FS), model: this.program(MODEL_VS, MODEL_FS), fx: this.program(FX_VS, FX_FS), glass: this.program(GLASS_VS, GLASS_FS),
      sky: this.program(SKY_VS, SKY_FS), bright: this.program(POST_VS, BRIGHT_FS), blur: this.program(POST_VS, BLUR_FS), final: this.program(POST_VS, FINAL_FS),
    };
    this.empty = gl.createVertexArray();
    this.model = this.vao(MODEL_DATA, MODEL_STRIDE, [3, 3, 3, 1, 1]);
    this.fxBuf = this.vao(this.fxData.byteLength, 10, [3, 2, 4, 1], gl.DYNAMIC_DRAW);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, TEX, TEX, MAT_COUNT, 0, gl.RGBA, gl.UNSIGNED_BYTE, paintLayers());
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.enable(gl.CULL_FACE);
  }

  // Runs a slice of the lightmap bake. Returns true once the arena can be drawn.
  warm(budget = 22) {
    if (this.ready || this.failed) return this.ready;
    const end = performance.now() + budget;
    while (performance.now() < end) {
      const r = this.baker.next();
      if (!r.done) { this.progress = r.value; continue; }
      const gl = this.gl, w = r.value;
      this.world = this.vao(w.verts, w.stride, [3, 3, 2, 2, 1, 3]);
      this.world.count = w.verts.length / w.stride;
      this.glass = this.vao(w.glass, 8, [3, 3, 2]);
      this.glass.count = w.glass.length / 8;
      this.map = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.map);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, ATLAS, w.H, 0, gl.RGBA, gl.FLOAT, w.map);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.ready = true;
      this.baker = null;
      return true;
    }
    return false;
  }

  target(w, h) {
    const key = `${w}x${h}`;
    if (this.targets.has(key)) return this.targets.get(key);
    const gl = this.gl;
    if (this.targets.size > 3) { // window was resized or quality changed; drop the old sizes
      for (const t of this.targets.values()) {
        for (const f of [t.ms, t.a, t.b, t.c, t.d, t.e]) { gl.deleteFramebuffer(f.fb); if (f.tex) gl.deleteTexture(f.tex); }
        gl.deleteRenderbuffer(t.color); gl.deleteRenderbuffer(t.depth);
      }
      this.targets.clear();
    }
    const texFb = (tw, th) => {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fb, w: tw, h: th };
    };
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const color = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), fb = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const q = (n) => [Math.max(1, Math.ceil(w / n)), Math.max(1, Math.ceil(h / n))];
    const t = { ms: { fb }, color, depth, a: texFb(w, h), b: texFb(...q(4)), c: texFb(...q(4)), d: texFb(...q(12)), e: texFb(...q(12)) };
    this.targets.set(key, t);
    return t;
  }

  // Drop internal resolution when a machine can't hold ~60fps; creep back up when it can
  pace(now) {
    const dt = now - (this.lastNow || now);
    this.lastNow = now;
    if (dt <= 0 || dt > 1000) return;
    this.avg = (this.avg || 16) * 0.96 + dt * 0.04;
    this.hold = (this.hold || 0) + dt;
    if (this.hold < 1500) return;
    if (this.avg > 21 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality - 0.15); this.hold = 0; this.drops = (this.drops || 0) + 1; }
    else if (this.avg < 17.4 && this.quality < 1 && this.hold > 9000 * (this.drops || 1)) { this.quality = Math.min(1, this.quality + 0.15); this.hold = 0; }
  }

  begin(w, h) {
    this.pace(performance.now());
    const W = Math.max(2, Math.round(w * this.quality)), H = Math.max(2, Math.round(h * this.quality));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.W = W; this.H = H;
    this.probes = new Map();
  }

  // ---------------------------------------------------------------- one player's view
  // rect: fractions of the window. cam: { x, y, z, yaw, pitch, roll, fov(horizontal), self }
  view(state, fx, rect, cam) {
    const gl = this.gl;
    const x = Math.round(rect.x * this.W), w = Math.round((rect.x + rect.w) * this.W) - x;
    const top = Math.round(rect.y * this.H), h = Math.round((rect.y + rect.h) * this.H) - top;
    const t = this.target(w, h), aspect = w / h;
    const vfov = Math.min(1.75, 2 * Math.atan(Math.tan(cam.fov / 2) / aspect));
    let M = T(ident(), cam.x, cam.y, cam.z);
    M = RZ(RX(RY(M, -cam.yaw), cam.pitch), cam.roll || 0);
    const V = rigidInverse(M), proj = perspective(vfov, aspect, 0.05, 160), VP = mul(proj, V);
    this.cam = cam; this.M = M; this.VP = VP; this.vfov = vfov;
    this.right = [M[0], M[1], M[2]]; this.up = [M[4], M[5], M[6]];

    gl.bindFramebuffer(gl.FRAMEBUFFER, t.ms.fb);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const L = this.pickLights(state, fx, cam);
    const common = (P) => {
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uVP, false, VP);
      if (P.u.uEye) gl.uniform3f(P.u.uEye, cam.x, cam.y, cam.z);
      if (P.u.uLN) { gl.uniform1i(P.u.uLN, L.n); if (L.n) { gl.uniform4fv(P.u.uLP, L.p); gl.uniform3fv(P.u.uLC, L.c); } }
      if (P.u.uTime) gl.uniform1f(P.u.uTime, state.time);
    };

    // world
    const PW = this.P.world;
    common(PW);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.uniform1i(PW.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.map); gl.uniform1i(PW.u.uMap, 1);
    gl.bindVertexArray(this.world.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.world.count);

    // characters, pickups, rockets, debris
    const PM = this.P.model;
    common(PM);
    gl.bindVertexArray(this.model.vao);
    this.shade({});
    this.drawItems(state);
    state.players.forEach((p, i) => { if (p.alive && i !== cam.self) this.drawMarine(state, p); });
    for (const r of state.rockets) {
      this.shade({ amb: [1, 0.8, 0.7], glow: 1.4 });
      this.mesh('missile', RZ(RX(RY(T(ident(), r.x, r.y, r.z), Math.atan2(-r.dx, -r.dz)), Math.asin(r.dy)), state.time * 9));
    }
    for (const c of fx.chunks) {
      if (Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z) < 1.1) continue; // no armour plate in the lens
      this.shade({ ...this.lit(c.x, c.y + 0.2, c.z), color: c.c, rim: 0.3 });
      this.mesh('cube', S(RX(RY(T(ident(), c.x, c.y, c.z), c.a), c.b), ...c.s.map((s) => s * Math.min(1, c.life * 2))));
    }

    // sky fills whatever is still empty
    const PS = this.P.sky;
    gl.useProgram(PS.p);
    gl.depthMask(false);
    const spin = RZ(RX(RY(ident(), -cam.yaw), cam.pitch), cam.roll || 0);
    const tan = Math.tan(vfov / 2);
    gl.uniformMatrix4fv(PS.u.uInv, false, mul(spin, new Float32Array([tan * aspect, 0, 0, 0, 0, tan, 0, 0, 0, 0, 0, 0, 0, 0, -1, 1])));
    gl.uniform1f(PS.u.uTime, state.time);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // blended passes
    gl.enable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    this.fxBegin();
    this.shadows(state, cam);
    this.decalQuads(fx, false);
    this.particles(fx, true);
    this.fxFlush(false);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE);
    const PG = this.P.glass;
    common(PG);
    gl.bindVertexArray(this.glass.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.glass.count);
    this.fxBegin();
    this.ambience(state);
    this.decalQuads(fx, true);
    this.particles(fx, false);
    this.beams(state, fx, cam);
    this.fxFlush(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    // first-person gun, squeezed into the front of the depth range so it never clips walls
    if (cam.self >= 0) {
      gl.depthRange(0, 0.08);
      common(PM);
      gl.uniformMatrix4fv(PM.u.uVP, false, mul(perspective(GUN_FOV, aspect, 0.05, 20), V));
      gl.bindVertexArray(this.model.vao);
      this.drawViewmodel(state, state.players[cam.self], cam, aspect);
      gl.depthRange(0, 1);
    }

    // resolve + bloom + grade
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.ms.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.a.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(this.empty);
    const pass = (P, src, dst, set) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.useProgram(P.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform1i(P.u.uT, 0);
      set(P.u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const { bright, blur, final } = this.P;
    pass(bright, t.a, t.b, (u) => gl.uniform2f(u.uPx, 1 / w, 1 / h));
    pass(blur, t.b, t.c, (u) => gl.uniform2f(u.uD, 1 / t.b.w, 0));
    pass(blur, t.c, t.b, (u) => gl.uniform2f(u.uD, 0, 1 / t.b.h));
    pass(blur, t.b, t.d, (u) => gl.uniform2f(u.uD, 1 / t.d.w, 0));
    pass(blur, t.d, t.e, (u) => gl.uniform2f(u.uD, 0, 1 / t.d.h));
    pass(blur, t.e, t.d, (u) => gl.uniform2f(u.uD, 1.6 / t.d.w, 0));
    pass(blur, t.d, t.e, (u) => gl.uniform2f(u.uD, 0, 1.6 / t.d.h));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(x, this.H - top - h, w, h);
    gl.useProgram(final.p);
    [[t.a, 'uT'], [t.b, 'uB'], [t.e, 'uB2']].forEach(([s, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.uniform1i(final.u[n], i); });
    gl.uniform1f(final.u.uHurt, cam.hurt || 0);
    gl.uniform1f(final.u.uDead, cam.dead || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // World point -> [x, y] in 0..1 of the current view, or null when behind the camera
  project(x, y, z) {
    const m = this.VP, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 0.1) return null;
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5, 0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5];
  }

  pickLights(state, fx, cam) {
    const all = [];
    for (const f of fx.flashes) { const k = (f.life / f.max) * f.power * Math.min(1, 0.35 + Math.hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z) * 0.16); all.push([f.x, f.y, f.z, f.radius, f.c[0] * k, f.c[1] * k, f.c[2] * k]); }
    for (const r of state.rockets) all.push([r.x, r.y, r.z, 8, 2.2, 1.1, 0.4]);
    state.items.forEach((t, i) => {
      const it = ITEM_SPOTS[i];
      if (t > 0 || it.kind === 'ammo') return;
      const c = ITEM_COL[it.kind];
      all.push([it.x, it.y + 0.9, it.z, 4, c[0] * 0.55, c[1] * 0.55, c[2] * 0.55]);
    });
    for (const l of all) l.d = Math.hypot(l[0] - cam.x, l[1] - cam.y, l[2] - cam.z) - (l[4] + l[5] + l[6]) * 3;
    all.sort((a, b) => a.d - b.d);
    const n = Math.min(NL, all.length), p = new Float32Array(NL * 4), c = new Float32Array(NL * 3);
    for (let i = 0; i < n; i++) { p.set(all[i].slice(0, 4), i * 4); c.set(all[i].slice(4, 7), i * 3); }
    return { n, p, c };
  }

  // ---------------------------------------------------------------- models
  lit(x, y, z) {
    const key = `${Math.round(x * 2)},${Math.round(y * 2)},${Math.round(z * 2)}`;
    this.litCache ||= new Map();
    if (this.litCache.size > 6000) this.litCache.clear();
    let l = this.litCache.get(key);
    if (!l) { const q = probe(x, y, z); l = { amb: [q.r, q.g, q.b], dir: [q.dx, q.dy, q.dz] }; this.litCache.set(key, l); }
    return l;
  }
  shade({ amb = [0.7, 0.75, 0.9], dir = [0.2, 0.9, 0.35], color = [1, 1, 1], rim = 0, glow = 1, hurt = 0, shield = 0 }) {
    const gl = this.gl, u = this.P.model.u;
    gl.uniform3fv(u.uAmb, amb); gl.uniform3fv(u.uDir, dir); gl.uniform3fv(u.uCol, color);
    gl.uniform1f(u.uRim, rim); gl.uniform1f(u.uGlow, glow); gl.uniform1f(u.uHurt, hurt); gl.uniform1f(u.uShield, shield);
  }
  mesh(name, m) {
    const gl = this.gl, k = MESHES[name];
    gl.uniformMatrix4fv(this.P.model.u.uM, false, m);
    gl.drawArrays(gl.TRIANGLES, k.start, k.count);
  }

  drawItems(state) {
    state.items.forEach((t, i) => {
      if (t > 0) return;
      const it = ITEM_SPOTS[i], gun = !!WEAPONS.find((w) => w.id === it.kind);
      this.shade({ amb: [0.9, 0.95, 1.1], rim: 0.35, color: ITEM_COL[it.kind], glow: 1.1 });
      let m = RY(T(ident(), it.x, it.y + 0.85 + Math.sin(state.time * 2.2 + i) * 0.1, it.z), state.time * 1.7 + i);
      if (gun) m = S(T(m, 0, 0, 0.15), 1.7);
      this.mesh(it.kind, m);
    });
  }

  drawMarine(state, p) {
    const c = col(colorOf(state, p));
    this.shade({ ...this.lit(p.x, p.y + 1.1, p.z), color: c, rim: 1.05, glow: 1.15, hurt: p.hurtT > 0.5 ? (p.hurtT - 0.5) * 1.2 : 0, shield: p.prot > 0 ? 1 : 0 });
    const run = Math.min(1, p.speed / 7);
    const sw = Math.sin(p.walk) * 0.85 * run, bob = Math.abs(Math.cos(p.walk)) * 0.05 * run;
    const fwd = p.vx * Math.sin(p.yaw) - p.vz * Math.cos(p.yaw), side = p.vx * Math.cos(p.yaw) + p.vz * Math.sin(p.yaw);
    // legs swing along the direction of travel
    const legYaw = p.speed > 1 ? Math.atan2(side, Math.abs(fwd) + 0.01) * (fwd < -0.5 ? 1 : -1) : 0;
    const dirSign = fwd < -0.5 ? -1 : 1;
    const root = RY(T(ident(), p.x, p.y + p.lift * 0.5 - p.land * 0.12, p.z), -p.yaw);
    const hips = RY(T(root, 0, 0.88 - bob, 0), legYaw * 0.8);
    this.mesh('pelvis', hips);
    for (const s of [-1, 1]) {
      const a = p.ground ? s * sw * dirSign : s * 0.35 + 0.25;
      const knee = p.ground ? Math.max(0, -Math.cos(p.walk + (s < 0 ? Math.PI : 0)) * dirSign) * 1.15 * run + 0.08 : 0.8;
      const th = RX(T(hips, s * 0.115, -0.03, 0), a);
      this.mesh('thigh', th);
      this.mesh('shin', RX(T(th, 0, -0.41, 0), -knee));
    }
    const lean = Math.min(0.2, fwd * 0.018);
    const chest = RX(T(root, 0, 0.93 - bob, 0), p.pitch * 0.35 - lean);
    this.mesh('torso', chest);
    this.mesh('head', RX(T(chest, 0, 0.58, -0.01), p.pitch * 0.55 + lean));
    const kick = p.recoil * 0.07;
    const aim = RX(T(chest, 0, 0.42, 0), p.pitch * 0.6 + lean + kick);
    this.mesh('arm', RY(T(aim, 0.33, 0, 0.02 + kick), 0.3));
    this.mesh('arm', RY(T(aim, -0.33, 0, 0.0), -0.72));
    this.mesh(WEAPONS[p.weapon].id, S(T(aim, 0.17, -0.13, -0.4 + kick), 1.12));
  }

  drawViewmodel(state, p, cam, aspect) {
    const L = this.lit(p.x, p.y + 1.3, p.z);
    const boost = L.amb.map((v) => v * 0.8 + 0.18);
    // light direction comes from the world, but keep it on the camera side so the gun always reads
    this.shade({ amb: boost, dir: [L.dir[0] * 0.5 - this.M[8] * -0.3, L.dir[1] * 0.5 + 0.5, L.dir[2] * 0.5 - this.M[10] * -0.3], color: col(colorOf(state, p)), rim: 0.12, glow: 1 + p.recoil * 0.7 });
    const run = p.ground ? Math.min(1, p.speed / 8) : 0;
    const bx = Math.sin(p.walk) * 0.013 * run, by = -Math.abs(Math.cos(p.walk)) * 0.014 * run;
    const h = HOLD[p.weapon], heavy = p.weapon === 0 ? 0.35 : 1;
    const swap = p.sw > 0 ? (p.sw / 0.32) ** 2 : 0, r = p.recoil * p.recoil;
    const narrow = aspect < 1.1 ? 0.88 : 1;
    const z = p.zoom;
    const x = h[0] * narrow * (1 - z * 0.72) + bx * (1 - z), y = h[1] + z * 0.045 + by * (1 - z) - swap * 0.35 - p.land * 0.05 - p.vy * 0.0018;
    let m = T(this.M, x, y, h[2] + r * 0.11 * heavy - z * 0.02);
    m = RY(RX(m, r * 0.17 * heavy - swap * 0.8), 0.045 * (1 - z));
    m = S(m, GUN_SCALE);
    this.mesh(WEAPONS[p.weapon].id, m);
    const left = [[-0.02, -0.055, -0.16], [-0.02, -0.05, -0.26], [-0.02, -0.06, -0.2], [-0.02, -0.06, -0.24]][p.weapon];
    this.mesh('fore', RX(RY(T(m, 0.005, -0.09, 0.06), 0.28), 0.42));
    this.mesh('fore', RX(RY(T(m, ...left), -0.62), 0.5));
  }

  // ---------------------------------------------------------------- blended quads
  fxBegin() { this.fn = 0; }
  quad(a, b, c, d, cl, alpha, kind) {
    if ((this.fn + 1) * 60 > this.fxData.length) return;
    const D = this.fxData, C = [a, b, c, a, c, d], U = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
    let o = this.fn++ * 60;
    for (let i = 0; i < 6; i++) {
      D[o++] = C[i][0]; D[o++] = C[i][1]; D[o++] = C[i][2]; D[o++] = U[i * 2]; D[o++] = U[i * 2 + 1];
      D[o++] = cl[0]; D[o++] = cl[1]; D[o++] = cl[2]; D[o++] = alpha; D[o++] = kind;
    }
  }
  spot(x, y, z, s, c, a, kind = 0, near = true) { // faces the camera
    if (near) { // fade anything about to engulf the lens, so blasts never white out a whole view
      const d = Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z);
      a *= Math.max(0, Math.min(1, (d - 0.35 - s * 0.5) / 1.6));
      if (a < 0.004) return;
    }
    const r = this.right, u = this.up;
    const P = (i, j) => [x + (r[0] * i + u[0] * j) * s, y + (r[1] * i + u[1] * j) * s, z + (r[2] * i + u[2] * j) * s];
    this.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), c, a, kind);
  }
  flat(x, y, z, n, s, c, a, kind) { // lies on a surface with normal n
    const u = Math.abs(n[1]) > 0.5 ? [1, 0, 0] : [n[2], 0, -n[0]], v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const P = (i, j) => [x + (u[0] * i + v[0] * j) * s, y + (u[1] * i + v[1] * j) * s, z + (u[2] * i + v[2] * j) * s];
    this.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), c, a, kind);
  }
  beam(a, b, width, c, alpha, kind = 2) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e = [a[0] - this.cam.x, a[1] - this.cam.y, a[2] - this.cam.z];
    let s = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
    const l = Math.hypot(...s) || 1;
    s = s.map((v) => (v / l) * width);
    if (kind === 4) this.quad([a[0] - s[0], a[1], a[2] - s[2]], [a[0] + s[0], a[1], a[2] + s[2]], [b[0] + s[0], b[1], b[2] + s[2]], [b[0] - s[0], b[1], b[2] - s[2]], c, alpha, kind);
    else this.quad([a[0] - s[0], a[1] - s[1], a[2] - s[2]], [b[0] - s[0], b[1] - s[1], b[2] - s[2]], [b[0] + s[0], b[1] + s[1], b[2] + s[2]], [a[0] + s[0], a[1] + s[1], a[2] + s[2]], c, alpha, kind);
  }
  fxFlush(additive) {
    if (!this.fn) return;
    const gl = this.gl, P = this.P.fx;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, this.VP);
    gl.uniform1f(P.u.uAdd, additive ? 1 : 0);
    gl.bindVertexArray(this.fxBuf.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxData, 0, this.fn * 60);
    gl.drawArrays(gl.TRIANGLES, 0, this.fn * 6);
  }

  shadows(state, cam) {
    state.players.forEach((p, i) => {
      if (!p.alive || i === cam.self) return;
      const f = floorBelow(p.x, p.y + 0.3, p.z), h = p.y - f;
      if (h < 6) this.flat(p.x, f + 0.02, p.z, [0, 1, 0], 0.62, [0, 0, 0.02], 0.7 * (1 - h / 6), 0);
    });
    state.items.forEach((t, i) => { if (t <= 0) { const it = ITEM_SPOTS[i]; this.flat(it.x, it.y + 0.018, it.z, [0, 1, 0], 0.5, [0, 0, 0.02], 0.5, 0); } });
  }
  decalQuads(fx, glow) {
    for (const d of fx.decals) {
      const heat = Math.max(0, 1 - d.t / d.glow);
      if (glow) { if (heat > 0) this.flat(d.x, d.y, d.z, d.n, d.size * 0.8, d.c, heat, 0); } else this.flat(d.x, d.y, d.z, d.n, d.size, [0.015, 0.012, 0.03], 0.8 * Math.min(1, (14 - d.t) / 3), d.size > 0.6 ? 0 : 3);
    }
  }
  particles(fx, smoke) {
    for (const q of fx.parts) if (q.smoke === smoke) { const k = q.life / q.max; this.spot(q.x, q.y, q.z, q.size, q.c, smoke ? k * 0.5 : Math.min(1, k * 1.5), 0); }
    if (!smoke) for (const r of fx.rings) {
      const k = r.life / r.max, s = r.size * (1 - k * k * 0.85);
      if (r.flat) this.flat(r.x, r.y, r.z, [0, 1, 0], s, r.c, k, 1); else this.spot(r.x, r.y, r.z, s, r.c, k * 0.8, 1);
    }
  }
  ambience(state) {
    const t = state.time, g = [0.25, 1, 0.62];
    // reactor beam from the ceiling down through the upper platform
    this.beam([0, 8.82, 0], [0, 4.02, 0], 0.34 + Math.sin(t * 5) * 0.03, g, 0.3);
    this.beam([0, 8.82, 0], [0, 4.02, 0], 1.15, g, 0.09);
    this.spot(0, 8.7, 0, 1.5, g, 0.5);
    this.flat(0, 4.03, 0, [0, 1, 0], 1.7, g, 0.3, 0);
    this.beam([0, -14, 0], [0, -0.7, 0], 3.6, g, 0.1);
    for (const s of [-1, 1]) { // jump pads
      const x = 7 * s, z = -7 * s, c = s > 0 ? [0.3, 0.85, 1] : [1, 0.3, 0.7];
      for (let i = 0; i < 3; i++) { const k = (t * 0.9 + i / 3) % 1; this.flat(x, 0.15 + k * 2.4, z, [0, 1, 0], 0.95 - k * 0.25, c, (1 - k) * 0.5, 1); }
      this.flat(x, 0.12, z, [0, 1, 0], 1.5, c, 0.32, 0);
    }
    state.items.forEach((w, i) => {
      const it = ITEM_SPOTS[i], c = ITEM_COL[it.kind];
      if (w > 0) { this.flat(it.x, it.y + 0.03, it.z, [0, 1, 0], 0.42, c, 0.22, 1); return; }
      this.flat(it.x, it.y + 0.03, it.z, [0, 1, 0], 0.62 + Math.sin(t * 3 + i) * 0.04, c, 0.7, 1);
      this.spot(it.x, it.y + 0.85, it.z, 0.75, c, 0.24);
    });
  }
  beams(state, fx, cam) {
    const from = (o) => {
      const p = state.players[o];
      if (o === cam.self) return this.muzzleOf(p);
      const d = lookDir(p.yaw, p.pitch);
      return [p.x + Math.cos(p.yaw) * 0.17 + d[0] * 0.95, p.y + 1.24 + d[1] * 0.95, p.z + Math.sin(p.yaw) * 0.17 + d[2] * 0.95];
    };
    for (const t of fx.tracers) {
      if (!state.players[t.o]) continue;
      if (!t.from) t.from = from(t.o); // frozen at the instant of firing, separately in each window
      const k = t.life / t.max, a = t.o === cam.self ? this.muzzleOf(state.players[t.o]) : t.from, b = [t.x, t.y, t.z];
      const s = t.w === 2 ? t.from : a;
      if (t.w === 2) {
        this.beam(s, b, 0.05 + 0.03 * k, [1, 0.9, 1], k);
        this.beam(s, b, 0.2, t.c, k * 0.8);
        const d = [b[0] - s[0], b[1] - s[1], b[2] - s[2]], len = Math.hypot(...d), n = Math.min(70, len * 3);
        const u = Math.abs(d[1]) < len * 0.9 ? [-d[2] / len, 0, d[0] / len] : [1, 0, 0], v = [(d[1] * u[2] - d[2] * u[1]) / len, (d[2] * u[0] - d[0] * u[2]) / len, (d[0] * u[1] - d[1] * u[0]) / len];
        for (let i = 0; i < n; i++) { const q = i / n, w = i * 0.85, r = 0.13 + (1 - k) * 0.24; this.spot(s[0] + d[0] * q + (u[0] * Math.cos(w) + v[0] * Math.sin(w)) * r, s[1] + d[1] * q + (u[1] * Math.cos(w) + v[1] * Math.sin(w)) * r, s[2] + d[2] * q + (u[2] * Math.cos(w) + v[2] * Math.sin(w)) * r, 0.055, t.c, k); }
      } else {
        const q = t.w === 0 ? 1 - k : 0; // rifle bolts visibly travel
        const e = t.w === 0 ? Math.min(1, q + 0.55) : 1, at = (f) => [s[0] + (b[0] - s[0]) * f, s[1] + (b[1] - s[1]) * f, s[2] + (b[2] - s[2]) * f];
        this.beam(at(q * 0.6), at(e), t.w === 0 ? 0.03 : 0.018, t.c, k * (t.w ? 0.7 : 1));
      }
    }
    state.players.forEach((p, i) => {
      if (!p.alive || p.recoil < 0.45 || p.cool <= 0) return;
      const m = i === cam.self ? this.muzzleOf(p) : from(i), s = [0.13, 0.3, 0.26, 0.3][p.weapon] * (i === cam.self ? 0.75 : 1.5);
      this.spot(m[0], m[1], m[2], s, WCOL[p.weapon], (p.recoil - 0.4) * 1.6, 0, false);
      this.spot(m[0], m[1], m[2], s * 0.45, [1, 1, 1], (p.recoil - 0.4) * 1.6, 0, false);
    });
  }
  // Same transform as drawViewmodel, close enough for effects drawn before the gun itself
  muzzleOf(p) {
    const k = Math.tan(this.vfov / 2) / Math.tan(GUN_FOV / 2);
    const h = HOLD[p.weapon], M = this.M, x = h[0] * (1 - p.zoom * 0.72) * k, y = (h[1] + 0.04 + p.zoom * 0.045) * k, z = h[2] + MUZZLE[p.weapon] * GUN_SCALE;
    return [0, 1, 2].map((i) => M[12 + i] + M[i] * x + M[4 + i] * y + M[8 + i] * z);
  }
}
