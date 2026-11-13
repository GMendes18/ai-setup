// Página do filme: cada quadro é função pura de t.
// window.seek(t), window.READY, window.END, window.EV; codificação H.264 dentro da página.
import * as THREE from 'three';
import { Muxer, StreamTarget } from 'mp4-muxer';
import { loadTimeline, duration } from './timeline.js';
import { buildTextures, col } from './mat.js';
import { buildWorld } from './world.js';
import { Post } from './post.js';
import { Captions } from './captions.js';
import { buildStory } from './story.js';
import { applyCam } from './camera.js';

const W = 1080, H = 1920, FPS = 30;
const params = new URLSearchParams(location.search);
const BLUR_N = +(params.get('blur') ?? 10);

// ---------------------------------------------------------------- céu
const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`;
const SKY_FS = /* glsl */`
  uniform vec3 uTop, uHor, uBot, uSun, uSunCol, uMoon; uniform float uGlow, uMoonK, uStars;
  varying vec3 vDir;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main(){
    vec3 d = normalize(vDir); float h = d.y;
    vec3 c = h > 0.0 ? mix(uHor, uTop, pow(smoothstep(0.0, 0.62, h), 0.75)) : mix(uHor, uBot, smoothstep(0.0, -0.25, h));
    float s = max(dot(d, uSun), 0.0);
    c += uSunCol * uGlow * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.8 + smoothstep(0.9993, 0.9997, s) * 6.0);
    float m = max(dot(d, uMoon), 0.0);
    c += vec3(0.75, 0.82, 1.0) * uMoonK * (smoothstep(0.99975, 0.99985, m) * 2.2 + pow(m, 900.0) * 0.12);
    vec3 g = floor(d * 420.0);
    float st = step(0.9975, hash(g)) * hash(g + 3.1);
    c += vec3(0.9, 0.92, 1.0) * st * uStars * smoothstep(0.02, 0.25, h) * 1.6;
    gl_FragColor = vec4(c, 1.0);
  }`;

async function boot() {
  await document.fonts.load('800 76px Montserrat');
  await document.fonts.load('900 104px "Noto Serif CJK SC"').catch(() => {});
  await loadTimeline();
  buildTextures();

  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // o passe final faz o sRGB
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.002);
  const camera = new THREE.PerspectiveCamera(58, W / H, 0.3, 3000);

  // céu
  const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uBot: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uMoon: { value: new THREE.Vector3(0.3, 0.6, -0.7).normalize() },
    uGlow: { value: 1 }, uMoonK: { value: 0 }, uStars: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  // luzes
  const sun = new THREE.DirectionalLight(0xffffff, 2.7);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.15); scene.add(hemi);
  const fireLights = [0, 1, 2, 3, 4].map(() => { const l = new THREE.PointLight(col('#ff9a50'), 0, 16, 1.7); scene.add(l); return l; });

  const world = buildWorld(scene);
  const story = buildStory({ THREE, scene, world, camera });
  const post = new Post(renderer, W, H);
  const caps = new Captions(W, H);

  const v3 = new THREE.Vector3();
  function environment(L, st) {
    const S = (c, target) => target.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
    S(L.skyTop, skyU.uTop.value); S(L.skyHorizon, skyU.uHor.value); S(L.skyBottom, skyU.uBot.value); S(L.sun, skyU.uSunCol.value);
    const el = THREE.MathUtils.degToRad(L.sunElev), az = THREE.MathUtils.degToRad(L.sunAzim);
    const dir = v3.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    skyU.uSun.value.copy(dir); skyU.uGlow.value = L.sunGlow; skyU.uMoonK.value = L.moon; skyU.uStars.value = L.stars;
    sky.position.copy(camera.position);
    S(L.fog, scene.fog.color); scene.fog.density = L.fogDensity;
    S(L.sun, sun.color); sun.intensity = L.sunStrength;
    // sombra segue o alvo da câmera (encaixada no texel para não tremer)
    const tgt = new THREE.Vector3(...st.cam.look);
    const snap = 76 / 2048; tgt.x = Math.round(tgt.x / snap) * snap; tgt.z = Math.round(tgt.z / snap) * snap;
    sun.target.position.copy(tgt); sun.position.copy(tgt).addScaledVector(dir, 120);
    sun.castShadow = L.sunStrength > 0.05;
    S(L.hemiSky, hemi.color); S(L.hemiGround, hemi.groundColor); hemi.intensity = L.hemiStrength;
    S(L.ground, world.groundMat.color); S(L.ground, world.roadMat.color);
    // fogueiras próximas iluminam o set
    const fl = st.fireLights ?? [];
    fireLights.forEach((l, i) => {
      const f = fl[i];
      if (f) { l.position.set(f.x, f.y + 0.9, f.z); l.intensity = f.k * 11; l.distance = 13; }
      else l.intensity = 0;
    });
  }

  function renderAt(t) {
    const st = story.frame(t);
    environment(st.look, st);
    const travel = st.cam.travel && !st.noBlur;
    const n = travel ? BLUR_N : 1;
    const dt = 0.5 / FPS;
    // subquadros: o central por último (ele dá a profundidade ao DOF)
    const times = n === 1 ? [t] : [...Array(n).keys()].map((i) => t - dt / 2 + (dt * i) / (n - 1)).sort((a, b) => Math.abs(b - t) - Math.abs(a - t));
    const capTex = caps.update(t);
    post.frame({
      scene, camera, n,
      prepare: (i) => { if (n > 1) { applyCam(camera, story.camAt(times[i])); sky.position.copy(camera.position); } },
      focus: st.focusDist, ap: st.cam.ap, exposure: st.look.exposure, time: t, capTex,
    });
  }

  // ---------------------------------------------------------------- API para o Playwright
  window.seek = (t) => { renderAt(t); return true; };
  window.END = duration() + 0.7;
  window.EV = story.events;
  window.FPS = FPS;
  window.debugState = (t) => story.debug?.(t);

  let enc = null;
  window.encodeStart = async ({ bitrate = 40e6 } = {}) => {
    const pending = [];
    const muxer = new Muxer({
      target: new StreamTarget({
        chunked: true, chunkSize: 8 * 2 ** 20,
        onData: (data, position) => { pending.push(fetch(`/write?pos=${position}`, { method: 'POST', body: data })); },
      }),
      video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: false, firstTimestampBehavior: 'offset',
    });
    const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { window.ENC_ERR = String(e); } });
    encoder.configure({ codec: 'avc1.640033', width: W, height: H, bitrate, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } });
    enc = { muxer, encoder, pending };
    return true;
  };
  window.encodeFrame = async (i) => {
    renderAt(i / FPS);
    const fr = new VideoFrame(renderer.domElement, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    enc.encoder.encode(fr, { keyFrame: i % (FPS * 2) === 0 });
    fr.close();
    while (enc.encoder.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 2));
    return window.ENC_ERR ?? true;
  };
  window.encodeFinish = async () => {
    await enc.encoder.flush(); enc.muxer.finalize();
    await Promise.all(enc.pending);
    return window.ENC_ERR ?? true;
  };

  renderAt(0.5); // compila shaders
  window.READY = true;
}

boot().catch((e) => { window.BOOT_ERR = String(e.stack || e); console.error(e); });
