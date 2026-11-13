// Pós, nesta ordem: DOF (48 amostras, pela profundidade) -> bloom ->
// Neutral (exposição 1.32) -> split-tone -> grade leve -> legendas por cima.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOF_FS = /* glsl */`
  uniform sampler2D tColor, tDepth; uniform vec2 uRes;
  uniform float uFocus, uAp, uNear, uFar, uMax;
  varying vec2 vUv;
  float viewZ(float d){ return (uNear * uFar) / ((uFar - uNear) * d - uFar); }
  float coc(float z){ return clamp(abs(z - uFocus) / max(z, 0.01) * uAp, 0.0, uMax); }
  void main(){
    float zc = -viewZ(texture2D(tDepth, vUv).x);
    float cc = coc(zc);
    float R = max(cc, uMax * 0.45);
    vec3 acc = texture2D(tColor, vUv).rgb; float wsum = 1.0;
    if (R < 0.6) { gl_FragColor = vec4(acc, 1.0); return; }
    for (int i = 0; i < 48; i++) {
      float fi = float(i) + 0.5;
      float r = sqrt(fi / 48.0) * R;
      float a = fi * 2.39996323;
      vec2 off = vec2(cos(a), sin(a)) * r / uRes;
      vec2 uv = vUv + off;
      float zs = -viewZ(texture2D(tDepth, uv).x);
      float cs = coc(zs);
      // fundo só borra até o CoC do centro; frente borra pelo próprio CoC
      float lim = zs > zc ? min(cs, cc) : cs;
      float w = smoothstep(r - 1.5, r + 0.5, lim);
      acc += texture2D(tColor, uv).rgb * w; wsum += w;
    }
    gl_FragColor = vec4(acc / wsum, 1.0);
  }`;

const FINAL_FS = /* glsl */`
  uniform sampler2D tColor, tCap; uniform float uExposure, uTime, uCapOn;
  uniform vec2 uRes;
  varying vec2 vUv;
  vec3 neutral(vec3 color){ // Khronos PBR Neutral
    const float startCompression = 0.8 - 0.04; const float desaturation = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return color;
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
  }
  vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
  vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
  vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1., 2./3., 1./3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    vec3 c = texture2D(tColor, vUv).rgb * uExposure;
    c = toSRGB(neutral(c));
    // split-tone
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c += (1.0 - smoothstep(0.0, 0.55, l)) * vec3(0.0, -0.02, 0.085);
    c += smoothstep(0.45, 1.0, l) * vec3(0.022, 0.02, -0.012);
    // vermelhos: dourados nos realces, menos saturados nas sombras (alvo a* das luzes +3..+10)
    {
      vec3 h2 = rgb2hsv(clamp(c, 0.0, 1.0));
      float red = (1.0 - smoothstep(0.075, 0.115, h2.x)) + smoothstep(0.93, 0.98, h2.x);
      float hi = smoothstep(0.4, 0.9, h2.z), lo = 1.0 - smoothstep(0.12, 0.5, h2.z);
      if (h2.x < 0.5) h2.x = mix(h2.x, 0.1, red * hi * 0.6);
      h2.y *= 1.0 - red * (hi * 0.22 + lo * 0.4);
      h2.z = mix(h2.z, min(1.0, h2.z * 1.1), hi);
      c = hsv2rgb(h2);
    }
    // verdes puxados 55% para o dourado (matiz 0.125)
    vec3 hsv = rgb2hsv(clamp(c, 0.0, 1.0));
    float gw = smoothstep(0.17, 0.24, hsv.x) * (1.0 - smoothstep(0.42, 0.50, hsv.x));
    hsv.x = mix(hsv.x, 0.125, 0.55 * gw);
    c = mix(c, hsv2rgb(hsv), gw);
    // pretos levantados a 0.055 com tom roxo
    c = vec3(0.055) * vec3(0.85, 0.75, 1.2) + c * (1.0 - 0.055);
    c *= 1.08;
    // grade leve: saturação, vinheta, grão
    float L2 = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(L2), c, 1.08);
    vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
    c *= 1.0 - 0.22 * smoothstep(0.25, 0.85, length(q) * 1.25);
    c += (hash(vUv * uRes + fract(uTime * 7.13) * 100.0) - 0.5) * 0.04;
    // legendas (canvas pré-multiplicado)
    vec4 cap = texture2D(tCap, vUv) * uCapOn;
    c = c * (1.0 - cap.a) + cap.rgb;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

const ACC_FS = `uniform sampler2D tSrc; uniform float uW; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tSrc, vUv).rgb * uW, 1.0); }`;

export class Post {
  constructor(renderer, W, H) {
    this.r = renderer; this.W = W; this.H = H;
    const opts = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace };
    this.sceneRT = new THREE.WebGLRenderTarget(W, H, { ...opts, samples: 4, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    this.accRT = new THREE.WebGLRenderTarget(W, H, opts);
    this.dofRT = new THREE.WebGLRenderTarget(W, H, opts);
    const quad = (fs, uniforms, extra = {}) => {
      const m = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.frustumCulled = false;
      const sc = new THREE.Scene(); sc.add(mesh); return { m, sc };
    };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.dof = quad(DOF_FS, { tColor: { value: null }, tDepth: { value: this.sceneRT.depthTexture }, uRes: { value: new THREE.Vector2(W, H) },
      uFocus: { value: 5 }, uAp: { value: 6 }, uNear: { value: 0.3 }, uFar: { value: 3000 }, uMax: { value: 14 } });
    this.acc = quad(ACC_FS, { tSrc: { value: this.sceneRT.texture }, uW: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.copy = quad(ACC_FS, { tSrc: { value: this.sceneRT.texture }, uW: { value: 1 } });
    this.final = quad(FINAL_FS, { tColor: { value: this.dofRT.texture }, tCap: { value: null }, uExposure: { value: 1.32 }, uTime: { value: 0 }, uCapOn: { value: 1 }, uRes: { value: new THREE.Vector2(W, H) } });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.42, 0.6, 0.82);
  }
  /**
   * renderSub(i): desenha a cena (subquadro i) — chamado n vezes; o último é o central (dá a profundidade)
   */
  frame({ scene, camera, n = 1, prepare, focus, ap, exposure, time, capTex }) {
    const r = this.r;
    const ac = r.autoClear; r.autoClear = false; // senão cada render() limpa o acumulador
    r.setRenderTarget(this.accRT); r.setClearColor(0x000000, 1); r.clear();
    for (let i = 0; i < n; i++) {
      prepare(i, n);
      r.setRenderTarget(this.sceneRT); r.clear(); r.render(scene, camera);
      if (n === 1) break;
      this.acc.m.uniforms.uW.value = 1 / n;
      r.setRenderTarget(this.accRT); r.render(this.acc.sc, this.cam);
    }
    const src = n === 1 ? this.sceneRT.texture : this.accRT.texture;
    // DOF
    const d = this.dof.m.uniforms;
    d.tColor.value = src; d.uFocus.value = focus; d.uAp.value = ap; d.uNear.value = camera.near; d.uFar.value = camera.far;
    r.setRenderTarget(this.dofRT); r.render(this.dof.sc, this.cam);
    // bloom (soma sobre o dofRT)
    this.bloom.render(r, null, this.dofRT, 0, false);
    // final na tela
    const f = this.final.m.uniforms;
    f.tColor.value = this.dofRT.texture; f.uExposure.value = exposure; f.uTime.value = time; f.tCap.value = capTex;
    r.setRenderTarget(null); r.render(this.final.sc, this.cam);
    r.autoClear = ac;
  }
}
