import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ============================================================================
// SLICKROCK SEND — Golden-Hour Moab 3D Downhill Endless Runner (v2 PBR + Instanced)
// ============================================================================

const canvas = document.getElementById('game-canvas');
const hudEl = document.getElementById('hud');
const scoreEl = document.getElementById('hud-score');
const distEl = document.getElementById('hud-dist');
const speedEl = document.getElementById('hud-speed');
const tierEl = document.getElementById('hud-tier');
const shieldEl = document.getElementById('hud-shield');
const overchargeTitleEl = document.getElementById('overcharge-title');
const overchargePlateEl = document.getElementById('overcharge-plate');
const chaserPill = document.getElementById('hud-chaser');
const chaserText = document.getElementById('hud-chaser-text');
const flowPillEl = document.getElementById('hud-flow');
const trickFeed = document.getElementById('trick-feed');
const airHint = document.getElementById('air-hint');
const dangerVignette = document.getElementById('danger-vignette');
const boostVignette = document.getElementById('boost-vignette');
const debugHudEl = document.getElementById('debug-hud');
const joyZone = document.getElementById('joy-zone');
const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
const actionZone = document.getElementById('action-zone');
const btnJump = document.getElementById('btn-jump');
const btnTrickBackflip = document.getElementById('btn-trick-backflip');
const btnTrickWhip = document.getElementById('btn-trick-whip');
const btnTrickTabletop = document.getElementById('btn-trick-tabletop');

const segEls = [
  document.getElementById('seg-1'),
  document.getElementById('seg-2'),
  document.getElementById('seg-3'),
];
const segFillEls = [
  document.getElementById('seg-fill-1'),
  document.getElementById('seg-fill-2'),
  document.getElementById('seg-fill-3'),
];

const overlayTitle = document.getElementById('overlay-title');
const overlayPause = document.getElementById('overlay-pause');
const overlayGameOver = document.getElementById('overlay-gameover');
const overlayBikes = document.getElementById('overlay-bikes');
const overlaySettings = document.getElementById('overlay-settings');

let showDebugHud = new URLSearchParams(location.search).has('debug');
debugHudEl.classList.toggle('show', showDebugHud);

const STORAGE_KEY = 'slickrock_send_best_v1';
function loadBest() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return { score: 0, dist: 0 };
}
function saveBest(best) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(best));
  } catch (_) {}
}

let bestStats = loadBest();
function renderTitleBest() {
  document.getElementById('best-score-title').textContent = Math.floor(bestStats.score).toLocaleString();
  document.getElementById('best-dist-title').textContent = `${Math.floor(bestStats.dist).toLocaleString()} m`;
}
renderTitleBest();

// ============================================================================
// PROCEDURAL WEB AUDIO ENGINE (100% Offline)
// ============================================================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.running = false;
    this.droneOsc = null;
    this.droneGain = null;
    this.rollGain = null;
    this.rollFilter = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 115;

    const droneLfo = this.ctx.createOscillator();
    droneLfo.frequency.value = 28;
    const droneLfoGain = this.ctx.createGain();
    droneLfoGain.gain.value = 14;
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(this.droneOsc.frequency);

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'bandpass';
    droneFilter.frequency.value = 420;
    droneFilter.Q.value = 2.4;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.0001;

    this.droneOsc.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.ctx.destination);
    this.droneOsc.start();
    droneLfo.start();

    const bufSize = this.ctx.sampleRate * 1.5;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) out[i] = Math.random() * 2 - 1;

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 280;
    this.rollFilter.Q.value = 0.9;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0.0001;

    noiseSrc.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.ctx.destination);
    noiseSrc.start();
    this.running = true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.muted && this.ctx) {
      this.droneGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      this.rollGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
    }
  }

  updateContinuous(active, speedNorm, grounded, droneDist) {
    if (!this.ctx || !this.running) return;
    const t = this.ctx.currentTime;
    if (!active || this.muted) {
      this.droneGain.gain.setTargetAtTime(0.0001, t, 0.08);
      this.rollGain.gain.setTargetAtTime(0.0001, t, 0.08);
      return;
    }
    const proximity = Math.max(0, Math.min(1, 1 - (droneDist - 1.5) / 11.5));
    this.droneOsc.frequency.setTargetAtTime(105 + proximity * 125, t, 0.08);
    this.droneGain.gain.setTargetAtTime(proximity > 0.02 ? (0.006 + proximity * 0.068) : 0.0001, t, 0.10);

    const rollVol = grounded ? (0.018 + speedNorm * 0.045) : 0.002;
    this.rollFilter.frequency.setTargetAtTime(180 + speedNorm * 420, t, 0.08);
    this.rollGain.gain.setTargetAtTime(rollVol, t, 0.06);
  }

  playPod(streak = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 540 * Math.pow(1.06, Math.min(streak, 10));
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.11);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playJump(tier = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 + tier * 35, t);
    osc.frequency.exponentialRampToValueAtTime(340 + tier * 70, t + 0.16);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playTrick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(660, t + 0.14);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playStomp() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);

    const c = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    c.type = 'sine';
    c.frequency.setValueAtTime(523.25, t + 0.03);
    c.frequency.setValueAtTime(783.99, t + 0.09);
    cg.gain.setValueAtTime(0.09, t + 0.03);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    c.connect(cg);
    cg.connect(this.ctx.destination);
    c.start(t + 0.03);
    c.stop(t + 0.25);
  }

  playNearMiss() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(1040, t + 0.12);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playCrash(isDrone = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isDrone ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isDrone ? 520 : 140, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.38);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.44);
  }
}

const sound = new SoundEngine();

// ============================================================================
// THREE.JS RENDERER & GOLDEN-HOUR MOAB LIGHTING
// ============================================================================
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 0 && window.innerWidth < 960);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isMobile,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xdc8e60, 0.0044);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 360);

const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);

function loadTiledTex(url, isColor = false, repX = 2, repY = 2) {
  const tex = texLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Golden-hour Moab IBL environment map (zero external requests)
const pmrem = new THREE.PMREMGenerator(renderer);
texLoader.load('./assets/textures/sky-env.webp', tex => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const envRT = pmrem.fromEquirectangular(tex);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.68;
  tex.dispose();
  pmrem.dispose();
});

// Golden-Hour Sky Dome (Cobalt-indigo zenith -> soft lavender/peach -> amber Moab sunset horizon)
const skyGeo = new THREE.SphereGeometry(310, 28, 18);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x23457c) },
    midColor: { value: new THREE.Color(0xc58572) },
    horizonColor: { value: new THREE.Color(0xffcd82) },
    sunDir: { value: new THREE.Vector3(-0.32, 0.11, -0.94).normalize() },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 midColor;
    uniform vec3 horizonColor;
    uniform vec3 sunDir;
    varying vec3 vDir;
    void main() {
      float h = clamp(vDir.y, -0.1, 1.0);
      vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.13, h));
      col = mix(col, topColor, smoothstep(0.09, 0.34, h));
      float sunDot = max(dot(normalize(vDir), sunDir), 0.0);
      col += vec3(1.0, 0.70, 0.36) * pow(sunDot, 6.0) * 0.42;
      col += vec3(1.0, 0.88, 0.62) * pow(sunDot, 28.0) * 0.50;
      col += vec3(1.0, 0.97, 0.88) * smoothstep(0.9988, 0.9997, sunDot) * 0.55;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyMesh = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyMesh);

// Lighting: Low Golden-Hour Sun + Deep Canyon Indigo Bounce
const hemiLight = new THREE.HemisphereLight(0xffdfb4, 0x3b2848, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffbe73, 2.75);
sunLight.position.set(-34, 22, -26);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 110;
const shadowBound = 24;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0007;
scene.add(sunLight);
scene.add(sunLight.target);

// ============================================================================
// TRACK SPLINE FUNCTIONS
// ============================================================================
const TRAIL_HALF_WIDTH = 5.4;

function trackX(s) {
  return Math.sin(s * 0.0115) * 14.5 + Math.sin(s * 0.026 + 1.2) * 5.8;
}
function trackXDeriv(s) {
  return Math.cos(s * 0.0115) * 14.5 * 0.0115 + Math.cos(s * 0.026 + 1.2) * 5.8 * 0.026;
}
function trackY(s) {
  return -0.155 * s + Math.sin(s * 0.018) * 1.15 + Math.cos(s * 0.038) * 0.35;
}
function trackYDeriv(s) {
  return -0.155 + Math.cos(s * 0.018) * 1.15 * 0.018 - Math.sin(s * 0.038) * 0.35 * 0.038;
}
function trackBank(s) {
  const curvature = -Math.sin(s * 0.0115) * 14.5 * 0.0115 * 0.0115
                    - Math.sin(s * 0.026 + 1.2) * 5.8 * 0.026 * 0.026;
  return THREE.MathUtils.clamp(curvature * 55, -0.22, 0.22);
}

function terrainOffsetY(s, lat) {
  const bank = trackBank(s);
  const absLat = Math.abs(lat);
  if (absLat <= TRAIL_HALF_WIDTH) {
    return lat * bank;
  }
  const edgeY = Math.sign(lat) * TRAIL_HALF_WIDTH * bank;
  const t = THREE.MathUtils.clamp((absLat - TRAIL_HALF_WIDTH) / 15.0, 0, 1);
  const outerY = lat < 0
    ? (-7.5 + Math.sin(s * 0.13) * 1.8)
    : (-7.5 + Math.cos(s * 0.11) * 1.8);
  return THREE.MathUtils.lerp(edgeY, outerY, t);
}

// ============================================================================
// PBR MOAB SLICKROCK TRAIL SHADER (PBR Sandstone + Worn White Trail Dashes)
// ============================================================================
const slickAlbedo = loadTiledTex('./assets/textures/slickrock-albedo.webp', true, 1, 1);
const slickNormal = loadTiledTex('./assets/textures/slickrock-normal.webp', false, 1, 1);
const slickRough = loadTiledTex('./assets/textures/slickrock-roughness.webp', false, 1, 1);

const cliffAlbedo = loadTiledTex('./assets/textures/cliff-albedo.webp', true, 3, 2);
const cliffNormal = loadTiledTex('./assets/textures/cliff-normal.webp', false, 3, 2);
const cliffRough = loadTiledTex('./assets/textures/cliff-roughness.webp', false, 3, 2);

// Procedural Moab sunset-camo jersey texture (matches ref mockups!) & weathered timber plank texture
function createSunsetCamoTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c85a32';
  ctx.fillRect(0, 0, 256, 256);
  const palette = ['#e89e46', '#2a5f6d', '#343b4a', '#b53f24', '#d97a3a', '#4a7a82', '#f2c166'];
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 256;
    const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * 256;
    const rx = 22 + (i * 17) % 44;
    const ry = 14 + (i * 23) % 34;
    ctx.ellipse(x, y, rx, ry, (i * 0.7) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodPlankTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b6343';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(54,34,20,0.22)' : 'rgba(218,176,132,0.16)';
    ctx.fillRect(0, (i * 19) % 256, 256, 2 + (i % 4));
  }
  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = 'rgba(42,24,14,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const y = (i * 11) % 256;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(80, y + 6, 170, y - 6, 256, y + 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const jerseyCamoTex = createSunsetCamoTexture();
const woodPlankTex = createWoodPlankTexture();

const dustTex = texLoader.load('./assets/textures/dust-puff.webp');
dustTex.colorSpace = THREE.SRGBColorSpace;

const SEGMENTS = 92;
const TRAIL_BEHIND = 20;
const TRAIL_AHEAD = 172;
const SEG_LEN = (TRAIL_BEHIND + TRAIL_AHEAD) / SEGMENTS;
const VERTS_PER_ROW = 4;

const trailPositions = new Float32Array((SEGMENTS + 1) * VERTS_PER_ROW * 3);
const trailUvs = new Float32Array((SEGMENTS + 1) * VERTS_PER_ROW * 2);
const trailIndices = [];
for (let i = 0; i < SEGMENTS; i++) {
  const r0 = i * VERTS_PER_ROW;
  const r1 = (i + 1) * VERTS_PER_ROW;
  for (let c = 0; c < VERTS_PER_ROW - 1; c++) {
    trailIndices.push(r0 + c, r0 + c + 1, r1 + c);
    trailIndices.push(r0 + c + 1, r1 + c + 1, r1 + c);
  }
}

const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
trailGeo.setAttribute('uv', new THREE.BufferAttribute(trailUvs, 2));
trailGeo.setIndex(trailIndices);

const trailMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0xe67c4f), // Rich Moab Navajo sandstone tint over flat albedo
  map: slickAlbedo,
  normalMap: slickNormal,
  normalScale: new THREE.Vector2(1.15, 1.15),
  roughnessMap: slickRough,
  roughness: 0.90,
  metalness: 0.03,
});

// Blend worn white Moab slickrock trail dashes + dusty tire-track center directly in shader!
trailMat.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_pars_vertex>',
    `#include <uv_pars_vertex>
     varying vec2 vTrailUv;`
  ).replace(
    '#include <uv_vertex>',
    `#include <uv_vertex>
     vTrailUv = uv;`
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <uv_pars_fragment>',
    `#include <uv_pars_fragment>
     varying vec2 vTrailUv;`
  ).replace(
    '#include <map_fragment>',
    `#ifdef USE_MAP
       vec2 pbrUv = vec2(vTrailUv.x * 3.5, vTrailUv.y * 1.4);
       vec4 sampledDiffuseColor = texture2D( map, pbrUv );
       diffuseColor *= sampledDiffuseColor;
     #endif
     // Darken outer canyon drop-offs, warm dusty center track
     float edgeDist = abs(vTrailUv.x - 0.5) * 2.0;
     float shoulderShade = smoothstep(0.76, 1.0, edgeDist);
     diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.54, 0.46), shoulderShade);
     float centerTrack = 1.0 - smoothstep(0.0, 0.36, edgeDist);
     diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.08, 0.98), centerTrack * 0.45);

     // Iconic Moab Slickrock worn white painted trail dashes along both trail margins
     float leftLine = smoothstep(0.026, 0.012, abs(vTrailUv.x - 0.145));
     float rightLine = smoothstep(0.026, 0.012, abs(vTrailUv.x - 0.855));
     float dashL = smoothstep(0.42, 0.47, fract(vTrailUv.y * 1.15)) * (1.0 - smoothstep(0.84, 0.89, fract(vTrailUv.y * 1.15)));
     float dashR = smoothstep(0.42, 0.47, fract(vTrailUv.y * 1.15 + 0.32)) * (1.0 - smoothstep(0.84, 0.89, fract(vTrailUv.y * 1.15 + 0.32)));
     float wear = 0.65 + 0.35 * sin(vTrailUv.y * 29.0 + vTrailUv.x * 41.0);
     float paint = clamp((leftLine * dashL + rightLine * dashR) * wear * 0.86, 0.0, 0.9);
     diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.93, 0.88), paint);`
  );
};

const trailMesh = new THREE.Mesh(trailGeo, trailMat);
trailMesh.receiveShadow = true;
scene.add(trailMesh);

function updateTrailGeometry(worldZ) {
  const baseX = trackX(worldZ);
  const baseY = trackY(worldZ);
  const posAttr = trailGeo.attributes.position;
  const uvAttr = trailGeo.attributes.uv;

  for (let i = 0; i <= SEGMENTS; i++) {
    const s = worldZ - TRAIL_BEHIND + i * SEG_LEN;
    const cx = trackX(s) - baseX;
    const cy = trackY(s) - baseY;
    const cz = -(s - worldZ);
    const bank = trackBank(s);

    const rowOff = i * VERTS_PER_ROW;
    const vCoord = s * 0.085;
    const offsets = [
      { dx: -TRAIL_HALF_WIDTH - 15, dy: -7.5 + Math.sin(s * 0.13) * 1.8, u: 0.0 },
      { dx: -TRAIL_HALF_WIDTH,      dy: -TRAIL_HALF_WIDTH * bank,        u: 0.08 },
      { dx: TRAIL_HALF_WIDTH,       dy: TRAIL_HALF_WIDTH * bank,         u: 0.92 },
      { dx: TRAIL_HALF_WIDTH + 15,  dy: -7.5 + Math.cos(s * 0.11) * 1.8, u: 1.0 },
    ];
    for (let c = 0; c < VERTS_PER_ROW; c++) {
      const idx = rowOff + c;
      posAttr.setXYZ(idx, cx + offsets[c].dx, cy + offsets[c].dy, cz);
      uvAttr.setXY(idx, offsets[c].u, vCoord);
    }
  }
  posAttr.needsUpdate = true;
  uvAttr.needsUpdate = true;
  trailGeo.computeVertexNormals();
}

// ============================================================================
// MULTI-TIERED NAVAJO SANDSTONE CANYON WALLS & DISTANT MESAS (Instanced = 2 calls!)
// ============================================================================
const vistaGroup = new THREE.Group();
scene.add(vistaGroup);

function createStratifiedMesaGeo() {
  const geo = new THREE.CylinderGeometry(0.58, 1.05, 1.0, 24, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const yn = y + 0.5; // 0 (base) .. 1 (cap)
    // Terraced Navajo sandstone cliff steps + vertical canyon fluting + wider talus skirt at base
    const talus = 1.0 + Math.pow(Math.max(0, 0.42 - yn), 1.6) * 0.65;
    const strata = Math.sin(yn * 28.0) * 0.045 + Math.cos(yn * 13.0) * 0.04;
    const ang = Math.atan2(z, x);
    const flute = 1.0 + Math.sin(ang * 4.0) * 0.13 + Math.cos(ang * 7.0 + yn * 5.0) * 0.065 + Math.sin(ang * 11.0) * 0.025;
    const r = (flute + strata) * talus;
    pos.setXYZ(i, x * r, yn, z * r);
  }
  geo.computeVertexNormals();
  return geo;
}

const mesaGeo = createStratifiedMesaGeo();
const mesaMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0xc95a34),
  map: cliffAlbedo,
  normalMap: cliffNormal,
  normalScale: new THREE.Vector2(1.45, 1.45),
  roughnessMap: cliffRough,
  roughness: 0.90,
  metalness: 0.02,
});

// Deep canyon valley floor plane so mesas & cliffs are always grounded (zero horizon sky gap!)
const valleyFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(520, 520),
  new THREE.MeshStandardMaterial({ color: 0x8d3d26, roughness: 0.96, metalness: 0.0 })
);
valleyFloor.rotation.x = -Math.PI / 2;
valleyFloor.position.set(0, -42, -120);
vistaGroup.add(valleyFloor);

// Pack 13 sweeping canyon walls + distant layered Moab mesas (open canyon valley vista!)
const mesaConfigs = [
  // Distant Moab horizon mesas (framed left, right, and far center-distance)
  { x: -125, y: -62, z: -235, sx: 68, sy: 92, sz: 48, ry: 0.4 },
  { x: 118,  y: -62, z: -240, sx: 76, sy: 98, sz: 52, ry: 1.7 },
  { x: -18,  y: -68, z: -295, sx: 72, sy: 76, sz: 44, ry: 2.3 },
  { x: 175,  y: -58, z: -185, sx: 58, sy: 94, sz: 46, ry: 0.9 },
  { x: -175, y: -58, z: -180, sx: 60, sy: 96, sz: 46, ry: 2.8 },
  // Mid-canyon flanking Navajo red-rock walls (pushed wide for dramatic canyon corridor!)
  { x: -72,  y: -56, z: -72,  sx: 32, sy: 78, sz: 38, ry: 0.2 },
  { x: 74,   y: -56, z: -78,  sx: 34, sy: 80, sz: 40, ry: 1.4 },
  { x: -92,  y: -58, z: -140, sx: 42, sy: 88, sz: 44, ry: 2.1 },
  { x: 94,   y: -58, z: -148, sx: 44, sy: 90, sz: 46, ry: 0.7 },
  { x: -56,  y: -52, z: -22,  sx: 24, sy: 60, sz: 28, ry: 1.1 },
  { x: 58,   y: -52, z: -26,  sx: 26, sy: 62, sz: 28, ry: 2.6 },
];
const mesaInst = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaConfigs.length);
const _dummy = new THREE.Object3D();
mesaConfigs.forEach((c, i) => {
  _dummy.position.set(c.x, c.y, c.z);
  _dummy.rotation.set(0, c.ry, 0);
  _dummy.scale.set(c.sx, c.sy, c.sz);
  _dummy.updateMatrix();
  mesaInst.setMatrixAt(i, _dummy.matrix);
});
mesaInst.instanceMatrix.needsUpdate = true;
vistaGroup.add(mesaInst);

// ============================================================================
// HERO 1: RIDER + FULL-SUSPENSION MTB (Loaded from Baku GLB)
// ============================================================================
const playerRoot = new THREE.Group();
scene.add(playerRoot);

const bikeSuspGroup = new THREE.Group();
playerRoot.add(bikeSuspGroup);

const bikeTrickPivot = new THREE.Group();
bikeSuspGroup.add(bikeTrickPivot);

const bikeParts = {
  frontWheel: null,
  rearWheel: null,
  bars: null,
  frameMesh: null,
  aura: null,
  pedalUniforms: null,
  loaded: false,
};

// Soft radial ground drop-shadow projected directly beneath bike when airborne (natural & readable!)
const landShadowGroup = new THREE.Group();
const landShadowBlob = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 2.8),
  new THREE.MeshBasicMaterial({ map: dustTex, color: 0x1a0704, transparent: true, opacity: 0.55, depthWrite: false })
);
landShadowBlob.rotation.x = -Math.PI / 2;
landShadowGroup.add(landShadowBlob);
landShadowGroup.visible = false;
scene.add(landShadowGroup);

// Keep legacy aura ref disabled
const auraGeo = new THREE.RingGeometry(0.55, 0.92, 24);
const auraMat = new THREE.MeshBasicMaterial({
  color: 0x4ef2ff,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
bikeParts.aura = new THREE.Mesh(auraGeo, auraMat);
bikeParts.aura.visible = false;
playerRoot.add(bikeParts.aura);

let frameFinishColor = new THREE.Color('#292427');
function applyFrameFinish(hex) {
  frameFinishColor.set(hex);
  const isDefault = hex.toLowerCase() === '#292427';
  if (bikeParts.pedalUniforms) {
    bikeParts.pedalUniforms.uFrameTint.value.copy(frameFinishColor);
    bikeParts.pedalUniforms.uTintStrength.value = isDefault ? 0.0 : 0.72;
  }
  if (!bikeParts.frameMesh) return;
  const mats = Array.isArray(bikeParts.frameMesh.material)
    ? bikeParts.frameMesh.material
    : [bikeParts.frameMesh.material];
  mats.forEach(m => {
    if (m && m.name && m.name.includes('MTB_Frame')) {
      m.color.copy(frameFinishColor);
    }
  });
}

// ============================================================================
// HERO 2: PATROL DRONE + VOLUMETRIC RED SPOTLIGHT + REAL-TIME RED GROUND BOUNCE
// ============================================================================
const droneGroup = new THREE.Group();
scene.add(droneGroup);
const droneRotors = [];
let droneSpotlight = null;
let droneRedLight = null;
let droneGroundPool = null;

// Soft volumetric spotlight cone shader (feathered edges, no hard paper-triangle silhouette!)
const beamGeo = new THREE.ConeGeometry(1.15, 4.6, 24, 1, true);
beamGeo.translate(0, -2.3, 0);
const beamMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uColor: { value: new THREE.Color(0xff2c20) },
    uOpacity: { value: 0.24 },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      float fadeBottom = smoothstep(0.0, 0.52, vUv.y);
      float fadeTop = smoothstep(1.0, 0.72, vUv.y);
      float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.6);
      float a = fadeBottom * fadeTop * edgeSoft * uOpacity;
      gl_FragColor = vec4(uColor, a);
    }
  `,
});
droneSpotlight = new THREE.Mesh(beamGeo, beamMat);
droneSpotlight.position.set(0, 0.04, 0.12);
droneSpotlight.rotation.x = -0.38;
droneGroup.add(droneSpotlight);

// Real-time red PointLight + glowing ground pool illuminating rock/dust behind rear tire!
droneRedLight = new THREE.PointLight(0xff2820, 4.5, 11, 1.7);
scene.add(droneRedLight);

const poolGeo = new THREE.PlaneGeometry(3.2, 3.2);
const poolMat = new THREE.MeshBasicMaterial({
  map: dustTex,
  color: 0xff2c22,
  transparent: true,
  opacity: 0.42,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
droneGroundPool = new THREE.Mesh(poolGeo, poolMat);
droneGroundPool.rotation.x = -Math.PI / 2;
scene.add(droneGroundPool);

// ============================================================================
// SINGLE-DRAW-CALL BACKLIT DUST + OVERDRIVE ELECTRIC SPARKS (THREE.Points)
// ============================================================================
const PARTICLE_COUNT = 80;
const pPositions = new Float32Array(PARTICLE_COUNT * 3);
const pColors = new Float32Array(PARTICLE_COUNT * 3);
const pSizes = new Float32Array(PARTICLE_COUNT);
const pAlphas = new Float32Array(PARTICLE_COUNT);

const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
particleGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlphas, 1));

const particleMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTex: { value: dustTex },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 color;
    varying vec3 vColor;
    varying float vAlpha;
    uniform float uPixelRatio;
    void main() {
      vColor = color;
      vAlpha = aAlpha;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uPixelRatio * (260.0 / max(-mvPos.z, 1.0));
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    uniform sampler2D uTex;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 tex = texture2D(uTex, gl_PointCoord);
      float a = tex.a * vAlpha;
      if (a < 0.01) discard;
      gl_FragColor = vec4(tex.rgb * vColor, a);
    }
  `,
});

const dustPoints = new THREE.Points(particleGeo, particleMat);
dustPoints.frustumCulled = false;
scene.add(dustPoints);

const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
  active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
  life: 0, maxLife: 0.5, startSize: 0.8, endSize: 2.2,
  r: 0.92, g: 0.54, b: 0.34,
}));
let particleCursor = 0;

function spawnDust(x, y, z, intensity = 1, mode = 'dust', lateralBias = 0) {
  const p = particles[particleCursor];
  particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
  p.active = true;
  p.x = x + (Math.random() - 0.5) * 0.35;
  p.y = y + (mode === 'cyan' ? 0.35 : 0.18);
  p.z = z + 0.65;
  p.vx = lateralBias + (Math.random() - 0.5) * (mode === 'cyan' ? 1.2 : 1.8);
  p.vy = (mode === 'cyan' ? 0.35 : 0.85) + Math.random() * 1.2 * intensity;
  p.vz = (mode === 'cyan' ? 5.5 : 3.4) + Math.random() * 2.8;
  p.life = 0;
  p.maxLife = mode === 'cyan' ? (0.28 + Math.random() * 0.16) : (0.45 + Math.random() * 0.25);
  p.startSize = (mode === 'cyan' ? 0.55 : 0.75) * intensity;
  p.endSize = (mode === 'cyan' ? 0.15 : 2.35) * intensity;
  if (mode === 'cyan') {
    p.r = 0.45; p.g = 0.96; p.b = 1.0;
  } else if (mode === 'red') {
    p.r = 1.0; p.g = 0.26; p.b = 0.18;
  } else {
    p.r = 0.94; p.g = 0.58; p.b = 0.36;
  }
}

function updateParticles(dt) {
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const p = particles[i];
    if (!p.active) {
      pAlphas[i] = 0;
      pPositions[i * 3 + 1] = -999;
      continue;
    }
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
      pAlphas[i] = 0;
      pPositions[i * 3 + 1] = -999;
      continue;
    }
    const k = p.life / p.maxLife;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    pPositions[i * 3] = p.x;
    pPositions[i * 3 + 1] = p.y;
    pPositions[i * 3 + 2] = p.z;
    pColors[i * 3] = p.r;
    pColors[i * 3 + 1] = p.g;
    pColors[i * 3 + 2] = p.b;
    pSizes[i] = THREE.MathUtils.lerp(p.startSize, p.endSize, k);
    pAlphas[i] = Math.sin(k * Math.PI) * 0.65;
  }
  particleGeo.attributes.position.needsUpdate = true;
  particleGeo.attributes.color.needsUpdate = true;
  particleGeo.attributes.aSize.needsUpdate = true;
  particleGeo.attributes.aAlpha.needsUpdate = true;
}

// ============================================================================
// INSTANCED ELECTROLYTE FLASKS (3 Draw Calls Total for 64 Glowing Flasks!)
// ============================================================================
const MAX_PODS = 64;
const podBodyGeo = new THREE.ConeGeometry(0.30, 0.50, 10);
const podNeckGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.24, 10);
const podBodyMat = new THREE.MeshStandardMaterial({
  color: 0x00d8ff,
  emissive: 0x0082d8,
  emissiveIntensity: 0.92,
  roughness: 0.14,
  metalness: 0.15,
});
const podNeckMat = new THREE.MeshStandardMaterial({
  color: 0x99f2ff,
  emissive: 0x169ed8,
  emissiveIntensity: 0.42,
  roughness: 0.18,
  transparent: true,
  opacity: 0.88,
});
const podBodyInst = new THREE.InstancedMesh(podBodyGeo, podBodyMat, MAX_PODS);
const podNeckInst = new THREE.InstancedMesh(podNeckGeo, podNeckMat, MAX_PODS);
podBodyInst.frustumCulled = false;
podNeckInst.frustumCulled = false;
scene.add(podBodyInst);
scene.add(podNeckInst);

// Additive cyan halo glow points for every active flask (1 draw call!)
const podHaloPositions = new Float32Array(MAX_PODS * 3);
const podHaloGeo = new THREE.BufferGeometry();
podHaloGeo.setAttribute('position', new THREE.BufferAttribute(podHaloPositions, 3));
const podHaloMat = new THREE.PointsMaterial({
  map: dustTex,
  color: 0x4ef2ff,
  size: 1.75,
  transparent: true,
  opacity: 0.62,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  sizeAttenuation: true,
});
const podHaloPoints = new THREE.Points(podHaloGeo, podHaloMat);
podHaloPoints.frustumCulled = false;
scene.add(podHaloPoints);

// ============================================================================
// SHARED OBSTACLE & CLUTTER INSTANCING POOLS (Zero Per-Spawn Geometry!)
// ============================================================================
const worldObjects = []; // { type, s, lat, width, height, length, yOff, variant, rotY, sx, sy, sz, poolMesh, hit }
const propsList = [];    // { s, side, offset, kind, scale, rotY, yJitter }

// Gnarled weathered juniper log geometry (organic taper + bark roughness instead of plain smooth cylinder)
function createGnarledLogGeo() {
  const geo = new THREE.CylinderGeometry(0.28, 0.42, 5.4, 12, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const knot = 1.0 + Math.sin(y * 2.8 + ang * 2.0) * 0.11 + Math.cos(ang * 5.0) * 0.05;
    const bend = Math.sin(y * 0.65) * 0.14;
    pos.setXYZ(i, x * knot + bend, y, z * knot);
  }
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}
const sharedLogGeo = createGnarledLogGeo();
const sharedLogMat = new THREE.MeshStandardMaterial({
  color: 0x7a573e,
  map: woodPlankTex,
  normalMap: cliffNormal,
  normalScale: new THREE.Vector2(0.9, 0.9),
  roughness: 0.94,
});

const sharedScreeGeo = new THREE.CylinderGeometry(2.2, 2.5, 0.08, 12);
sharedScreeGeo.scale(1.0, 1.0, 1.8);
const sharedScreeMat = new THREE.MeshStandardMaterial({
  color: 0x7d301d,
  map: slickAlbedo,
  roughness: 0.98,
});

// Fixed-size pools for non-instanced features (ramps, wood ramps, rock arches, logs, scree)
const pools = {
  rampSand: [],
  rampWood: [],
  arch: [],
  log: [],
  scree: [],
};

function acquireFromPool(poolName) {
  const arr = pools[poolName];
  for (let i = 0; i < arr.length; i++) {
    if (!arr[i].userData.inUse) {
      arr[i].userData.inUse = true;
      arr[i].visible = true;
      return arr[i];
    }
  }
  return null;
}
function releaseToPool(mesh) {
  if (!mesh) return;
  mesh.userData.inUse = false;
  mesh.visible = false;
}

// Initialize log & scree pools immediately (zero allocations during gameplay!)
for (let i = 0; i < 6; i++) {
  const log = new THREE.Mesh(sharedLogGeo, sharedLogMat);
  log.castShadow = true;
  log.visible = false;
  log.userData.inUse = false;
  scene.add(log);
  pools.log.push(log);

  const scree = new THREE.Mesh(sharedScreeGeo, sharedScreeMat);
  scree.receiveShadow = true;
  scree.visible = false;
  scree.userData.inUse = false;
  scene.add(scree);
  pools.scree.push(scree);
}

// Clutter + Obstacle Boulder InstancedMeshes (populated when rocks-pack.glb & flora-pack.glb load)
const instPools = {
  boulder1: null,
  boulder2: null,
  boulder3: null,
  juniper: null,
  yucca: null,
  cactus: null,
  obsBoulder: null,
  obsCactus: null,
};

const CLUTTER_CAPS = {
  boulder1: 65,
  boulder2: 65,
  boulder3: 50,
  juniper: 48,
  yucca: 65,
  cactus: 45,
  obsBoulder: 28,
  obsCactus: 24,
};

function makeInstMesh(srcMesh, cap, castShadow = true, receiveShadow = true) {
  const inst = new THREE.InstancedMesh(srcMesh.geometry, srcMesh.material, cap);
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  inst.frustumCulled = false;
  inst.count = 0;
  scene.add(inst);
  return inst;
}

// ============================================================================
// ASYNC GLB ASSET LOADING (Meshopt Compressed, Vendored Local)
// ============================================================================
let assetsReady = false;

function findFirstMesh(root) {
  let found = null;
  root.traverse(o => { if (!found && o.isMesh) found = o; });
  return found;
}

function normalizeMeshGeometryToHeight(root, mesh, targetHeight) {
  root.updateMatrixWorld(true);
  const g = mesh.geometry.clone();
  // Dequantize Int16/Uint16 Meshopt position attributes to Float32 before transforming!
  const posAttr = g.attributes.position;
  if (posAttr && !(posAttr.array instanceof Float32Array)) {
    const f32 = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      f32[i * 3] = posAttr.getX(i);
      f32[i * 3 + 1] = posAttr.getY(i);
      f32[i * 3 + 2] = posAttr.getZ(i);
    }
    g.setAttribute('position', new THREE.BufferAttribute(f32, 3));
  }
  g.applyMatrix4(mesh.matrixWorld);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const h = Math.max(0.001, bb.max.y - bb.min.y);
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const s = targetHeight / h;
  g.translate(-cx, -bb.min.y, -cz);
  g.scale(s, s, s);
  g.computeBoundingBox();
  return g;
}

async function loadAllAssets() {
  const [bikeGltf, droneGltf, rocksGltf, tripoJuniperGltf, tripoBoulderGltf, tripoYuccaGltf, tripoCactusGltf] = await Promise.all([
    gltfLoader.loadAsync('./assets/rider-bike.glb'),
    gltfLoader.loadAsync('./assets/patrol-drone.glb'),
    gltfLoader.loadAsync('./assets/rocks-pack.glb'),
    gltfLoader.loadAsync('./assets/tripo-juniper.glb'),
    gltfLoader.loadAsync('./assets/tripo-boulder.glb'),
    gltfLoader.loadAsync('./assets/tripo-yucca.glb'),
    gltfLoader.loadAsync('./assets/tripo-cactus.glb'),
  ]);

  // 1. Hero Bike + Rider (Tripo HD v3.5 PBR + Separated Spinning Wheels + GPU Vertex-Shader Pedaling)
  const bikeScene = bikeGltf.scene;
  bikeScene.scale.setScalar(1.06);
  const pedalUniforms = {
    uPedalPhase: { value: 0 },
    uPedalAmp: { value: 0 },
    uLean: { value: 0 },
    uFrameTint: { value: new THREE.Color('#292427') },
    uTintStrength: { value: 0.0 },
  };
  bikeParts.pedalUniforms = pedalUniforms;

  bikeScene.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const isWheel = obj.name === 'Wheel_Front' || obj.name === 'Wheel_Rear';
      if (!isWheel) {
        // Clone material on RiderBody so wheels stay pure black rubber and never inherit frame tint or leg vertex deformation!
        if (Array.isArray(obj.material)) obj.material = obj.material.map(m => (m ? m.clone() : m));
        else if (obj.material) obj.material = obj.material.clone();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(mat => {
        if (!mat) return;
        if (mat.name && mat.name.startsWith('Rider_Jersey')) {
          if (!mat.map) mat.map = jerseyCamoTex;
          mat.color.setHex(0xffffff);
          mat.roughness = 0.86;
          mat.needsUpdate = true;
        }
        // Inject smooth 180-deg opposed crank-pedaling + subtle torso rock + live Garage Frame Finish tint on RiderBody!
        if (!isWheel && !mat.userData.hasPedalShader) {
          mat.userData.hasPedalShader = true;
          const meshScale = obj.scale.clone();
          const meshOffset = obj.position.clone();
          const prevCompile = mat.onBeforeCompile;
          mat.onBeforeCompile = shader => {
            if (prevCompile) prevCompile(shader);
            shader.uniforms.uPedalPhase = pedalUniforms.uPedalPhase;
            shader.uniforms.uPedalAmp = pedalUniforms.uPedalAmp;
            shader.uniforms.uLean = pedalUniforms.uLean;
            shader.uniforms.uFrameTint = pedalUniforms.uFrameTint;
            shader.uniforms.uTintStrength = pedalUniforms.uTintStrength;
            shader.uniforms.uMeshScale = { value: meshScale };
            shader.uniforms.uMeshOffset = { value: meshOffset };
            shader.vertexShader =
              'uniform float uPedalPhase;\nuniform float uPedalAmp;\nuniform float uLean;\nuniform vec3 uMeshScale;\nuniform vec3 uMeshOffset;\nvarying vec3 vMeterPos;\n' +
              shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              {
                // True meter-space coordinates relative to grounded bike origin (y=0 ground, -z forward)
                vec3 mp = transformed * uMeshScale + uMeshOffset;
                vMeterPos = mp;
                vec3 delta = vec3(0.0);

                // Left/right leg & foot crank orbit (170mm MTB crank feel; keeps central frame |x| < 0.055 rigid)
                float legSide = smoothstep(0.055, 0.115, abs(mp.x));
                float legZ = smoothstep(-0.34, -0.18, mp.z) * (1.0 - smoothstep(0.28, 0.44, mp.z));
                float footPeak = smoothstep(0.16, 0.30, mp.y) * (1.0 - smoothstep(0.58, 0.96, mp.y));
                float legMask = legSide * legZ * footPeak;
                float sideSign = mp.x > 0.0 ? 1.0 : -1.0;
                float ph = uPedalPhase + (sideSign > 0.0 ? 0.0 : 3.14159265);
                delta.y += sin(ph) * 0.135 * legMask * uPedalAmp;
                delta.z += cos(ph) * 0.115 * legMask * uPedalAmp;

                // Very subtle out-of-saddle torso rock + counter-balance lean into turns
                float torsoMask = smoothstep(1.02, 1.48, mp.y);
                delta.x += sin(uPedalPhase) * 0.018 * torsoMask * uPedalAmp;
                delta.x += uLean * 0.065 * torsoMask;

                transformed += delta / max(uMeshScale, vec3(0.001));
              }`
            );
            shader.fragmentShader =
              'uniform vec3 uFrameTint;\nuniform float uTintStrength;\nvarying vec3 vMeterPos;\n' +
              shader.fragmentShader;
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <color_fragment>',
              `#include <color_fragment>
              if (uTintStrength > 0.01) {
                // Paint the central MTB frame tubes & fork crown (keeps rider skin/shorts/jersey untouched)
                float frameX = 1.0 - smoothstep(0.055, 0.115, abs(vMeterPos.x));
                float frameY = smoothstep(0.26, 0.38, vMeterPos.y) * (1.0 - smoothstep(0.84, 0.98, vMeterPos.y));
                float frameMask = frameX * frameY;
                diffuseColor.rgb = mix(diffuseColor.rgb, uFrameTint * 1.35, frameMask * uTintStrength);
              }`
            );
          };
          mat.customProgramCacheKey = () => 'rider-pedal-v3';
          mat.needsUpdate = true;
        }
      });
    }
  });
  bikeParts.frontWheel = bikeScene.getObjectByName('Wheel_Front');
  bikeParts.rearWheel = bikeScene.getObjectByName('Wheel_Rear');
  if (bikeParts.frontWheel) bikeParts.frontWheel.rotation.order = 'YXZ';
  bikeParts.bars = bikeScene.getObjectByName('Handlebars');
  bikeParts.frameMesh = bikeScene.getObjectByName('Frame');
  bikeParts.loaded = true;
  applyFrameFinish('#' + frameFinishColor.getHexString());
  bikeTrickPivot.add(bikeScene);

  // 2. Hero Patrol Drone (Tripo HD v3.5 PBR, auto-scaled to 1.48m wingspan!)
  const droneScene = droneGltf.scene;
  const droneBox = new THREE.Box3().setFromObject(droneScene);
  const droneSize = droneBox.getSize(new THREE.Vector3());
  const droneScale = 1.48 / Math.max(0.001, droneSize.x, droneSize.z);
  droneScene.scale.setScalar(droneScale);
  droneScene.position.y = -droneBox.min.y * droneScale;
  droneScene.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });
  ['Rotor_1', 'Rotor_2', 'Rotor_3', 'Rotor_4'].forEach(name => {
    const r = droneScene.getObjectByName(name);
    if (r) droneRotors.push(r);
  });
  droneGroup.add(droneScene);

  // 3. Rocks, Ramps & Natural Arch Pack + Tripo Stratified Moab Sandstone Boulder!
  const rocksScene = rocksGltf.scene;
  const b1 = rocksScene.getObjectByName('Boulder_1');
  const b2 = rocksScene.getObjectByName('Boulder_2');
  const b3 = rocksScene.getObjectByName('Boulder_3');
  const rampKicker = rocksScene.getObjectByName('Ramp_Kicker');
  const woodRamp = rocksScene.getObjectByName('Wood_Ramp');
  const rockArch = rocksScene.getObjectByName('Rock_Arch');

  [b1, b2, b3, rockArch].forEach(m => {
    if (!m || !m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach(mat => {
      mat.map = cliffAlbedo;
      mat.normalMap = cliffNormal;
      mat.normalScale = new THREE.Vector2(1.1, 1.1);
      mat.roughnessMap = cliffRough;
      mat.roughness = 0.88;
      mat.metalness = 0.02;
      mat.color.setHex(m === b3 ? 0x7a2a1a : (m === rockArch ? 0xe47b49 : 0xd86b40));
      mat.needsUpdate = true;
    });
  });

  if (rampKicker) {
    rampKicker.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(mat => {
        if (mat.name && mat.name.includes('Kicker_LipPaint')) {
          mat.color.setHex(0xfffaf0);
          mat.emissive = new THREE.Color(0x4a3b28);
          mat.roughness = 0.50;
        } else {
          mat.map = slickAlbedo;
          mat.normalMap = slickNormal;
          mat.normalScale = new THREE.Vector2(1.0, 1.0);
          mat.color.setHex(0xf4aa74);
          mat.roughness = 0.85;
        }
        mat.needsUpdate = true;
      });
    });
  }

  if (woodRamp) {
    woodRamp.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(mat => {
        if (mat.name && mat.name.includes('Kicker_LipPaint')) {
          mat.color.setHex(0xfffaf0);
          mat.emissive = new THREE.Color(0x645036);
          mat.roughness = 0.45;
        } else {
          mat.map = woodPlankTex;
          mat.color.setHex(0xdca878);
          mat.roughness = 0.84;
        }
        mat.needsUpdate = true;
      });
    });
  }

  // Upgrade shoulder & obstacle boulders to the Tripo HD v3.5 Stratified Moab Sandstone Boulder!
  const tripoBoulderMesh = findFirstMesh(tripoBoulderGltf.scene);
  if (tripoBoulderMesh) {
    const bGeo = normalizeMeshGeometryToHeight(tripoBoulderGltf.scene, tripoBoulderMesh, 1.35);
    const bMat = tripoBoulderMesh.material;
    const obsMat = bMat.clone();
    obsMat.color = new THREE.Color(0x883b28); // Darker rich sienna so trail hazards pop unmistakably from ramps!
    instPools.boulder1 = makeInstMesh({ geometry: bGeo, material: bMat }, CLUTTER_CAPS.boulder1, false, true);
    instPools.boulder2 = makeInstMesh({ geometry: bGeo, material: bMat }, CLUTTER_CAPS.boulder2, false, true);
    instPools.boulder3 = makeInstMesh({ geometry: bGeo, material: obsMat }, CLUTTER_CAPS.boulder3, false, true);
    instPools.obsBoulder = makeInstMesh({ geometry: bGeo, material: obsMat }, CLUTTER_CAPS.obsBoulder, true, true);
  } else {
    if (b1) instPools.boulder1 = makeInstMesh(b1, CLUTTER_CAPS.boulder1, true, true);
    if (b2) instPools.boulder2 = makeInstMesh(b2, CLUTTER_CAPS.boulder2, true, true);
    if (b3) {
      instPools.boulder3 = makeInstMesh(b3, CLUTTER_CAPS.boulder3, true, true);
      instPools.obsBoulder = makeInstMesh(b3, CLUTTER_CAPS.obsBoulder, true, true);
    }
  }

  if (rampKicker) {
    for (let i = 0; i < 6; i++) {
      const m = rampKicker.clone(true);
      m.visible = false;
      m.userData.inUse = false;
      scene.add(m);
      pools.rampSand.push(m);
    }
  }
  if (woodRamp) {
    for (let i = 0; i < 6; i++) {
      const m = woodRamp.clone(true);
      m.visible = false;
      m.userData.inUse = false;
      scene.add(m);
      pools.rampWood.push(m);
    }
  }
  if (rockArch) {
    rockArch.traverse(obj => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { m.flatShading = false; m.needsUpdate = true; });
        obj.geometry.computeVertexNormals();
      }
    });
    for (let i = 0; i < 3; i++) {
      const m = rockArch.clone(true);
      m.visible = false;
      m.userData.inUse = false;
      scene.add(m);
      pools.arch.push(m);
    }
  }

  // 4. 100% Tripo HD v3.5 Utah Bio-Diversity (Gnarled Juniper + Mojave Yucca + Gooseberry Mesa Prickly Pear Cactus!)
  const tripoJunMesh = findFirstMesh(tripoJuniperGltf.scene);
  if (tripoJunMesh) {
    const junGeo = normalizeMeshGeometryToHeight(tripoJuniperGltf.scene, tripoJunMesh, 3.2);
    instPools.juniper = makeInstMesh({ geometry: junGeo, material: tripoJunMesh.material }, CLUTTER_CAPS.juniper, !isMobile, true);
  }
  const tripoYuccaMesh = findFirstMesh(tripoYuccaGltf.scene);
  if (tripoYuccaMesh) {
    const yucGeo = normalizeMeshGeometryToHeight(tripoYuccaGltf.scene, tripoYuccaMesh, 1.45);
    instPools.yucca = makeInstMesh({ geometry: yucGeo, material: tripoYuccaMesh.material }, CLUTTER_CAPS.yucca, false, true);
  }
  const tripoCactusMesh = findFirstMesh(tripoCactusGltf.scene);
  if (tripoCactusMesh) {
    const cacGeo = normalizeMeshGeometryToHeight(tripoCactusGltf.scene, tripoCactusMesh, 1.35);
    instPools.cactus = makeInstMesh({ geometry: cacGeo, material: tripoCactusMesh.material }, CLUTTER_CAPS.cactus, false, true);
    instPools.obsCactus = makeInstMesh({ geometry: cacGeo, material: tripoCactusMesh.material }, CLUTTER_CAPS.obsCactus, true, true);
  }

  assetsReady = true;
  // Re-attach any already-spawned ramps/arches now that pools are ready
  for (const o of worldObjects) {
    if (o.type === 'ramp' && !o.poolMesh) {
      o.poolMesh = acquireFromPool(o.variant === 'wood' ? 'rampWood' : 'rampSand');
    } else if (o.type === 'arch' && !o.poolMesh) {
      o.poolMesh = acquireFromPool('arch');
    }
  }
}

loadAllAssets().catch(err => console.error('Asset load error:', err));

// ============================================================================
// PROCEDURAL COURSE & DENSE DESERT CLUTTER SPAWNER (Zero Per-Spawn Allocations)
// ============================================================================
let nextSpawnS = 34;
let nextPropS = 4;
let nextArchS = 72;
let rampCounter = 0;

function spawnChunk(s) {
  const isWarmup = s < 140;
  const isBreather = s >= 180 && (s % 210) < 42;
  const roll = Math.random();

  // Occasional dramatic Moab Natural Sandstone Arch spanning the trail (always frames Flow Breathers!)
  if (s >= nextArchS || (isBreather && s >= nextArchS - 35)) {
    nextArchS = s + 95 + Math.random() * 45;
    worldObjects.push({
      type: 'arch',
      s: s + 10,
      lat: 0,
      poolMesh: acquireFromPool('arch'),
      hit: false,
    });
  }

  // Flow Breather: sweeping arch + clean wide kicker + curving electrolyte ribbon (zero clutter blocking approach!)
  if (isBreather) {
    const lane = (Math.random() - 0.5) * 2.8;
    const isWood = (rampCounter++ % 2 === 0);
    const rampW = isWood ? 4.2 : 4.6;
    const rampH = isWood ? 2.15 : 2.05;
    const rampL = isWood ? 7.8 : 7.6;
    const rampS = s + 20;

    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      worldObjects.push({
        type: 'pod',
        s: s + 2 + i * 4.4,
        lat: THREE.MathUtils.lerp(-lane * 0.6, lane, t),
        yOff: 0.38,
        radius: 0.9,
        hit: false,
      });
    }
    worldObjects.push({
      type: 'ramp',
      variant: isWood ? 'wood' : 'sand',
      s: rampS,
      lat: lane,
      width: rampW,
      height: rampH,
      length: rampL,
      poolMesh: acquireFromPool(isWood ? 'rampWood' : 'rampSand'),
      hit: false,
    });
    const rampArcYs = [3.5, 4.5, 3.2];
    for (let i = 0; i < 3; i++) {
      worldObjects.push({
        type: 'pod',
        s: rampS + 4.0 + i * 2.8,
        lat: lane,
        yOff: rampArcYs[i],
        radius: 1.4,
        hit: false,
      });
    }
    return 36;
  }

  // Warm-up favors big readable ramps & single hazards; Gauntlets mix all risk/reward patterns
  if (roll < (isWarmup ? 0.62 : 0.44)) {
    // Pattern A: Electrolyte Arc leading into HUGE Sandstone Kicker or Weathered Wooden Ramp + Post-Jump Boulder
    const lane = (Math.random() - 0.5) * 3.8;
    const isWood = (rampCounter++ % 2 === 0);
    const rampW = isWood ? 3.9 : 4.4;
    const rampH = isWood ? 2.15 : 2.05;
    const rampL = isWood ? 7.8 : 7.6;
    const rampS = s + 19;

    const startLane = THREE.MathUtils.clamp(lane + (Math.random() > 0.5 ? 2.2 : -2.2), -4.2, 4.2);
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      worldObjects.push({
        type: 'pod',
        s: s + 2 + i * 5.2,
        lat: THREE.MathUtils.lerp(startLane, lane, t),
        yOff: 0.38,
        radius: 0.85,
        hit: false,
      });
    }

    worldObjects.push({
      type: 'ramp',
      variant: isWood ? 'wood' : 'sand',
      s: rampS,
      lat: lane,
      width: rampW,
      height: rampH,
      length: rampL,
      poolMesh: acquireFromPool(isWood ? 'rampWood' : 'rampSand'),
      hit: false,
    });

    // Airborne electrolyte arc tuned to match realistic downhill MTB ramp trajectory!
    const rampArcYs = [3.5, 4.5, 3.2];
    for (let i = 0; i < 3; i++) {
      worldObjects.push({
        type: 'pod',
        s: rampS + 4.0 + i * 2.8,
        lat: lane,
        yOff: rampArcYs[i],
        radius: 1.4,
        hit: false,
      });
    }

    // Dark craggy obstacle boulder well past the lip (easily cleared by jumping!)
    worldObjects.push({
      type: 'boulder',
      s: rampS + 8.6,
      lat: lane,
      width: 2.0,
      height: 1.55,
      length: 1.8,
      sx: 1.0, sy: 1.15, sz: 1.0,
      rotY: Math.random() * Math.PI * 2,
      hit: false,
      nearMissed: false,
    });

    return 35;
  }

  if (roll < (isWarmup ? 1.0 : 0.78)) {
    // Pattern B: Risk/Reward Gooseberry Mesa Cactus & Boulder Slalom (Hero Flask Line hugs close to hazard for Close Call!)
    const h1Lat = (Math.random() - 0.5) * 5.2;
    const firstIsCactus = Math.random() < 0.55;
    worldObjects.push({
      type: firstIsCactus ? 'cactus' : 'boulder',
      s: s + 5,
      lat: h1Lat,
      width: firstIsCactus ? 1.55 : 1.85,
      height: firstIsCactus ? 1.35 : 1.65,
      length: firstIsCactus ? 1.45 : 1.8,
      sx: firstIsCactus ? 1.05 : 0.95,
      sy: firstIsCactus ? 1.05 : 1.25,
      sz: firstIsCactus ? 1.05 : 1.0,
      rotY: Math.random() * Math.PI * 2,
      hit: false,
      nearMissed: false,
    });

    // Hero flask line invites a high-reward Close Call right alongside the hazard while leaving the far side wide open!
    const heroOffset = h1Lat > 0 ? -1.85 : 1.85;
    const heroLat = THREE.MathUtils.clamp(h1Lat + heroOffset, -3.8, 3.8);
    for (let i = 0; i < 3; i++) {
      worldObjects.push({
        type: 'pod',
        s: s + 2.5 + i * 4.2,
        lat: heroLat,
        yOff: 0.38,
        radius: 0.85,
        hit: false,
      });
    }

    if (!isWarmup) {
      const secondIsCactus = !firstIsCactus || Math.random() < 0.5;
      const h2Lat = THREE.MathUtils.clamp(heroLat + (heroLat > 0 ? -1.4 : 1.4), -3.8, 3.8);
      worldObjects.push({
        type: secondIsCactus ? 'cactus' : 'boulder',
        s: s + 17.5,
        lat: h2Lat,
        width: secondIsCactus ? 1.55 : 1.95,
        height: secondIsCactus ? 1.35 : 1.75,
        length: secondIsCactus ? 1.45 : 1.8,
        sx: secondIsCactus ? 1.1 : 1.05,
        sy: secondIsCactus ? 1.1 : 1.3,
        sz: secondIsCactus ? 1.1 : 0.95,
        rotY: Math.random() * Math.PI * 2,
        hit: false,
        nearMissed: false,
      });
    }

    return isWarmup ? 23 : 27;
  }

  if (roll < 0.89) {
    // Pattern C: Jumpable Fallen Juniper Log
    const logW = 5.4;
    const logLat = (Math.random() > 0.5 ? 1 : -1) * 1.4;
    worldObjects.push({
      type: 'log',
      s: s + 8,
      lat: logLat,
      width: logW,
      height: 0.82,
      length: 0.9,
      poolMesh: acquireFromPool('log'),
      hit: false,
      nearMissed: false,
    });
    worldObjects.push({
      type: 'pod',
      s: s + 8,
      lat: logLat,
      yOff: 1.85,
      radius: 1.0,
      hit: false,
    });
    return 20;
  }

  // Pattern D: Loose Red Scree Patch + Inside-Line Pods
  const screeLat = (Math.random() - 0.5) * 4.5;
  worldObjects.push({
    type: 'scree',
    s: s + 8,
    lat: screeLat,
    width: 3.8,
    height: 0.4,
    length: 6.5,
    poolMesh: acquireFromPool('scree'),
    hit: false,
  });
  const podLat = screeLat > 0 ? -3.4 : 3.4;
  for (let i = 0; i < 2; i++) {
    worldObjects.push({
      type: 'pod',
      s: s + 6 + i * 4.2,
      lat: podLat,
      yOff: 0.38,
      radius: 0.85,
      hit: false,
    });
  }
  return 21;
}

function spawnSideProps(s) {
  // Rich Southern Utah / Gooseberry Mesa bio-diversity: Yucca, Prickly Pear Cactus, Gnarled Juniper, Navajo Boulders!
  [-1, 1].forEach(side => {
    const innerRoll = Math.random();
    const innerKind = innerRoll < 0.44 ? 'yucca' : (innerRoll < 0.74 ? 'cactus' : 'boulder2');
    propsList.push({
      s: s + (Math.random() - 0.5) * 2.4,
      side,
      offset: TRAIL_HALF_WIDTH + 0.75 + Math.random() * 2.1,
      kind: innerKind,
      scale: innerKind === 'boulder2' ? (0.85 + Math.random() * 0.75) : (0.78 + Math.random() * 0.45),
      rotY: Math.random() * Math.PI * 2,
    });

    const midRoll = Math.random();
    const isJun = midRoll < 0.44;
    const midKind = isJun ? 'juniper' : (midRoll < 0.62 ? 'yucca' : (midRoll < 0.82 ? 'boulder1' : 'boulder3'));
    propsList.push({
      s: s + (Math.random() - 0.5) * 3.0,
      side,
      offset: isJun ? (TRAIL_HALF_WIDTH + 1.4 + Math.random() * 2.8) : (TRAIL_HALF_WIDTH + 1.9 + Math.random() * 4.6),
      kind: midKind,
      scale: isJun ? (1.15 + Math.random() * 0.65) : (midKind === 'yucca' ? (0.95 + Math.random() * 0.5) : (1.15 + Math.random() * 1.45)),
      rotY: Math.random() * Math.PI * 2,
    });
  });
}

function clearWorldObjects() {
  for (const o of worldObjects) {
    if (o.poolMesh) releaseToPool(o.poolMesh);
  }
  worldObjects.length = 0;
  propsList.length = 0;
  nextSpawnS = 32;
  nextPropS = 4;
  nextArchS = 72;
  rampCounter = 0;
}

// ============================================================================
// GAME STATE & PHYSICS
// ============================================================================
const state = {
  mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
  worldZ: 0,
  lat: 0,
  latVel: 0,
  leanAngle: 0,
  targetSteer: 0,
  sprintInput: 0,
  camRoll: 0,
  pedalPhase: 0,
  pedalAmp: 0,
  speed: 9.5,
  jumpY: 0,
  jumpVy: 0,
  suspY: 0,
  suspVy: 0,
  grounded: true,
  score: 0,
  podsCollected: 0,
  podStreak: 0,
  podStreakTimer: 0,
  charge: 0,      // 0 .. 300 (3 tiers of 100)
  tier: 0,        // 0, 1, 2, 3
  overdriveAnnounced: false,
  tierToastCooldown: 0,
  droneDist: 4.8, // Opens right behind your rear tire for ~3s, then drops off-screen as you ride clean!
  flowCount: 0,
  flowMult: 1,
  flowTimer: 0,
  boostTimer: 0,
  slowTimer: 0,
  invulnTimer: 0,
  shake: 0,
  tricksStomped: 0,
  trick: null,
  airCombo: 0,
  airPoints: 0,
};

function showToast(text, cls = 'trick') {
  const el = document.createElement('div');
  el.className = `toast ${cls}`;
  el.textContent = text;
  trickFeed.appendChild(el);
  setTimeout(() => el.remove(), 1050);
}

function bumpFlow(amount = 1) {
  state.flowCount += amount;
  state.flowTimer = 4.6;
  const c = state.flowCount;
  state.flowMult = c >= 18 ? 5 : (c >= 12 ? 4 : (c >= 7 ? 3 : (c >= 3 ? 2 : 1)));
}

function breakFlow() {
  state.flowCount = 0;
  state.flowMult = 1;
  state.flowTimer = 0;
}

const PROP_STEP = isMobile ? 7.6 : 5.6;
const PROP_DRAW_DIST = isMobile ? 122 : 168;

function resetGame() {
  clearWorldObjects();
  state.worldZ = 0;
  state.lat = 0;
  state.latVel = 0;
  state.leanAngle = 0;
  state.targetSteer = 0;
  state.sprintInput = 0;
  state.camRoll = 0;
  state.pedalPhase = 0;
  state.pedalAmp = 0.85;
  state.speed = 9.5; // ~34 km/h realistic Moab downhill MTB opening cruise!
  state.jumpY = 0;
  state.jumpVy = 0;
  state.suspY = 0;
  state.suspVy = 0;
  state.grounded = true;
  state.score = 0;
  state.podsCollected = 0;
  state.podStreak = 0;
  state.podStreakTimer = 0;
  state.charge = 115; // Start hydrated at the Moab trailhead (Tier 1 Shield Ready!)
  state.tier = 1;
  state.overdriveAnnounced = false;
  state.tierToastCooldown = 0;
  state.droneDist = 4.8; // Opening Temple Run hook: drone starts close behind, exits off-screen when you ride clean!
  state.flowCount = 0;
  state.flowMult = 1;
  state.flowTimer = 0;
  state.boostTimer = 0;
  state.slowTimer = 0;
  state.invulnTimer = 0;
  state.shake = 0;
  playerRoot.visible = true;
  state.tricksStomped = 0;
  state.trick = null;
  state.airCombo = 0;
  state.airPoints = 0;

  bikeTrickPivot.rotation.set(0, 0, 0);
  landShadowGroup.visible = false;
  dangerVignette.style.opacity = '0';
  boostVignette.style.opacity = '0';
  airHint.classList.remove('show');
  if (actionZone) actionZone.classList.remove('airborne');
  joyPointerId = null;
  if (joyBase) {
    joyBase.classList.remove('active');
    joyBase.classList.remove('sprinting');
  }
  if (joyKnob) joyKnob.style.transform = 'translate3d(0, 0, 0)';
  trickFeed.innerHTML = '';

  while (nextSpawnS < 175) nextSpawnS += spawnChunk(nextSpawnS);
  while (nextPropS < 175) {
    spawnSideProps(nextPropS);
    nextPropS += PROP_STEP;
  }
}

function startGame() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  sound.init();
  resetGame();
  state.mode = 'playing';
  document.body.classList.add('playing');
  overlayTitle.classList.remove('visible');
  overlayPause.classList.remove('visible');
  overlayGameOver.classList.remove('visible');
  overlayBikes.classList.remove('visible');
  overlaySettings.classList.remove('visible');
  hudEl.classList.add('visible');
}

function triggerGameOver(title, cause, isDrone = false) {
  state.mode = 'gameover';
  document.body.classList.remove('playing');
  state.shake = 0.9;
  sound.playCrash(isDrone);
  airHint.classList.remove('show');

  const finalScore = Math.floor(state.score);
  const finalDist = Math.floor(state.worldZ);
  let isNewBest = false;
  if (finalScore > bestStats.score) {
    bestStats.score = finalScore;
    isNewBest = true;
  }
  if (finalDist > bestStats.dist) {
    bestStats.dist = finalDist;
    isNewBest = true;
  }
  saveBest(bestStats);
  renderTitleBest();

  document.getElementById('go-title').textContent = title;
  document.getElementById('go-cause').textContent = cause;
  document.getElementById('go-score').textContent = finalScore.toLocaleString();
  document.getElementById('go-dist').textContent = `${finalDist}m`;
  document.getElementById('go-pods').textContent = state.podsCollected;
  document.getElementById('go-tricks').textContent = state.tricksStomped;
  document.getElementById('go-new-best').classList.toggle('show', isNewBest);

  setTimeout(() => {
    if (state.mode === 'gameover') overlayGameOver.classList.add('visible');
  }, 420);
}

// ============================================================================
// ACTIONS: JUMP & MID-AIR TRICKS
// ============================================================================
function triggerJump(fromRamp = false, rampHeight = 0) {
  const tierScale = 1 + state.tier * 0.11;
  if (fromRamp) {
    // Punchy, weighty downhill MTB send (~0.9s Tier 0 -> ~1.25s Overdrive, no moon-gravity float!)
    state.jumpVy = (11.2 + rampHeight * 1.15) * tierScale;
    state.grounded = false;
    sound.playJump(state.tier);
    if (state.tier >= 2) {
      showToast(state.tier === 3 ? 'OVERDRIVE LAUNCH!' : 'CHARGED AIR!', 'cyan');
    }
    return;
  }
  if (state.grounded) {
    state.jumpVy = 10.6 * (1 + state.tier * 0.08);
    state.grounded = false;
    sound.playJump(state.tier);
  }
}

function triggerTrick(type) {
  if (state.grounded || state.mode !== 'playing') return;
  if (state.trick && state.trick.t < state.trick.dur * 0.78) return;

  const durations = { whip: 0.48, tabletop: 0.48, backflip: 0.66 };
  const basePts = { whip: 350, tabletop: 400, backflip: 750 };
  const labels = { whip: 'TAIL WHIP', tabletop: 'TABLETOP', backflip: 'BACKFLIP' };

  state.trick = {
    type,
    t: 0,
    dur: durations[type],
    pts: basePts[type],
    label: labels[type],
    completed: false,
  };
  sound.playTrick();
  showToast(`${labels[type]}\n+${basePts[type]}`, 'trick');
}

// ============================================================================
// ON-SCREEN MULTI-TOUCH JOYSTICK + JUMP / TRICK FAN + KEYBOARD CONTROLS
// ============================================================================
let joyPointerId = null;
const JOY_MAX_PX = 34;

function updateJoyFromPointer(clientX, clientY) {
  const rect = joyBase.getBoundingClientRect();
  const centerX = rect.left + rect.width * 0.5;
  const centerY = rect.top + rect.height * 0.5;
  let dx = clientX - centerX;
  let dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);
  if (dist > JOY_MAX_PX) {
    dx = (dx / dist) * JOY_MAX_PX;
    dy = (dy / dist) * JOY_MAX_PX;
  }
  state.targetSteer = dx / JOY_MAX_PX;
  // Pushing UP past a small deadzone activates pedal sprint (0..1)
  const upNorm = Math.max(0, -dy / JOY_MAX_PX);
  state.sprintInput = upNorm > 0.24 ? THREE.MathUtils.clamp((upNorm - 0.24) / 0.66, 0, 1) : 0;
  joyBase.classList.toggle('sprinting', state.sprintInput > 0.15);
  joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
}

joyZone.addEventListener('pointerdown', e => {
  if (state.mode !== 'playing' || joyPointerId !== null) return;
  e.preventDefault();
  sound.init();
  joyPointerId = e.pointerId;
  joyZone.setPointerCapture(e.pointerId);
  joyBase.classList.add('active');
  updateJoyFromPointer(e.clientX, e.clientY);
});

joyZone.addEventListener('pointermove', e => {
  if (state.mode !== 'playing' || e.pointerId !== joyPointerId) return;
  e.preventDefault();
  updateJoyFromPointer(e.clientX, e.clientY);
});

function releaseJoystick(e) {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  state.targetSteer = 0;
  state.sprintInput = 0;
  joyBase.classList.remove('active');
  joyBase.classList.remove('sprinting');
  joyKnob.style.transform = 'translate3d(0, 0, 0)';
}
joyZone.addEventListener('pointerup', releaseJoystick);
joyZone.addEventListener('pointercancel', releaseJoystick);

// Right-thumb action buttons (multi-touch safe via pointerdown for zero 300ms tap delay!)
btnJump.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state.mode !== 'playing') return;
  sound.init();
  triggerJump(false);
});
btnTrickBackflip.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state.mode !== 'playing') return;
  sound.init();
  triggerTrick('backflip');
});
btnTrickWhip.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state.mode !== 'playing') return;
  sound.init();
  triggerTrick('whip');
});
btnTrickTabletop.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state.mode !== 'playing') return;
  sound.init();
  triggerTrick('tabletop');
});

const keys = { left: false, right: false, up: false };
window.addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    keys.left = true;
    if (!e.repeat && !state.grounded) triggerTrick('whip');
  }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    keys.right = true;
    if (!e.repeat && !state.grounded) triggerTrick('whip');
  }
  if (e.code === 'ArrowUp' || e.code === 'KeyW') {
    keys.up = true;
    if (!e.repeat && (state.mode === 'title' || state.mode === 'gameover')) startGame();
  }
  if (e.code === 'Space') {
    if (e.repeat) return;
    if (state.mode === 'playing') {
      if (state.grounded) triggerJump(false);
      else triggerTrick('backflip');
    } else if (state.mode === 'title' || state.mode === 'gameover') {
      startGame();
    }
  }
  if (e.code === 'KeyQ' || e.code === 'KeyZ') {
    if (!e.repeat && !state.grounded && state.mode === 'playing') triggerTrick('whip');
  }
  if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'KeyE' || e.code === 'KeyX') {
    if (!e.repeat && !state.grounded && state.mode === 'playing') triggerTrick('tabletop');
  }
  if (e.code === 'Escape' && !e.repeat && (state.mode === 'playing' || state.mode === 'paused')) {
    togglePause();
  }
});
window.addEventListener('keyup', e => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
});

// UI Buttons & Modals
document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-retry').addEventListener('click', startGame);
document.getElementById('btn-restart-pause').addEventListener('click', startGame);
document.getElementById('btn-menu-pause').addEventListener('click', returnToMenu);
document.getElementById('btn-menu-gameover').addEventListener('click', returnToMenu);
document.getElementById('btn-resume').addEventListener('click', () => togglePause());
document.getElementById('btn-pause').addEventListener('click', () => togglePause());

document.getElementById('btn-bikes').addEventListener('click', () => overlayBikes.classList.add('visible'));
document.getElementById('btn-bikes-close').addEventListener('click', () => overlayBikes.classList.remove('visible'));
document.getElementById('bike-swatches').addEventListener('click', e => {
  const sw = e.target.closest('.swatch');
  if (!sw) return;
  document.querySelectorAll('.swatch').forEach(el => el.classList.remove('active'));
  sw.classList.add('active');
  applyFrameFinish(sw.dataset.color);
});

document.getElementById('btn-settings').addEventListener('click', () => overlaySettings.classList.add('visible'));
document.getElementById('btn-settings-close').addEventListener('click', () => overlaySettings.classList.remove('visible'));

const btnMute = document.getElementById('btn-mute');
const btnSettingsMute = document.getElementById('btn-settings-mute');
function toggleMute() {
  sound.init();
  sound.setMuted(!sound.muted);
  btnMute.textContent = sound.muted ? '🔇' : '🔊';
  btnSettingsMute.textContent = sound.muted ? 'Sound: OFF' : 'Sound: ON';
}
btnMute.addEventListener('click', toggleMute);
btnSettingsMute.addEventListener('click', toggleMute);

const btnSettingsDebug = document.getElementById('btn-settings-debug');
btnSettingsDebug.textContent = showDebugHud ? 'Debug HUD: ON' : 'Debug HUD: OFF';
btnSettingsDebug.addEventListener('click', () => {
  showDebugHud = !showDebugHud;
  debugHudEl.classList.toggle('show', showDebugHud);
  btnSettingsDebug.textContent = showDebugHud ? 'Debug HUD: ON' : 'Debug HUD: OFF';
});

// One-Tap PWA Install Prompt (Chrome/Android native sheet + iOS Safari fallback)
const btnInstall = document.getElementById('btn-install');
const btnSettingsInstall = document.getElementById('btn-settings-install');
const installTip = document.getElementById('install-tip');
let deferredInstallPrompt = null;
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

function setInstallButtonsVisible(visible) {
  if (btnInstall) btnInstall.classList.toggle('show', visible);
  if (btnSettingsInstall) btnSettingsInstall.style.display = visible ? 'block' : 'none';
  if (!visible && installTip) installTip.classList.remove('show');
}

if (!isStandalone && isIOS) {
  setInstallButtonsVisible(true);
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!isStandalone) setInstallButtonsVisible(true);
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  setInstallButtonsVisible(false);
});

async function handleInstallClick() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredInstallPrompt = null;
      setInstallButtonsVisible(false);
    }
  } else if (installTip) {
    overlaySettings.classList.remove('visible');
    installTip.classList.toggle('show');
  }
}
if (btnInstall) btnInstall.addEventListener('click', handleInstallClick);
if (btnSettingsInstall) btnSettingsInstall.addEventListener('click', handleInstallClick);

function returnToMenu() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  resetGame();
  state.mode = 'title';
  document.body.classList.remove('playing');
  hudEl.classList.remove('visible');
  overlayPause.classList.remove('visible');
  overlayGameOver.classList.remove('visible');
  overlayBikes.classList.remove('visible');
  overlaySettings.classList.remove('visible');
  overlayTitle.classList.add('visible');
}

function togglePause() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (state.mode === 'playing') {
    state.mode = 'paused';
    overlayPause.classList.add('visible');
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    overlayPause.classList.remove('visible');
  }
}

// ============================================================================
// WORLD POSITIONING & INSTANCED MATRIX UPDATES
// ============================================================================
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _euler = new THREE.Euler();

function updateWorldPositions() {
  const baseX = trackX(state.worldZ);
  const baseY = trackY(state.worldZ);

  let podIdx = 0;
  let obsBoulderIdx = 0;
  let obsCactusIdx = 0;

  for (let i = worldObjects.length - 1; i >= 0; i--) {
    const o = worldObjects[i];
    if (o.s < state.worldZ - 24) {
      if (o.poolMesh) releaseToPool(o.poolMesh);
      worldObjects.splice(i, 1);
      continue;
    }

    const cx = trackX(o.s) - baseX + o.lat;
    const cy = trackY(o.s) - baseY + o.lat * trackBank(o.s);
    const cz = -(o.s - state.worldZ);

    if (o.type === 'pod') {
      if (!o.hit && podIdx < MAX_PODS) {
        const py = cy + (o.yOff || 0.38) + Math.sin(simTime * 5.2 + o.s) * 0.14;
        _euler.set(0, simTime * 2.2 + o.s, 0);
        _quat.setFromEuler(_euler);
        _scl.set(1, 1, 1);

        _pos.set(cx, py + 0.28, cz);
        _mat.compose(_pos, _quat, _scl);
        podBodyInst.setMatrixAt(podIdx, _mat);

        _pos.set(cx, py + 0.62, cz);
        _mat.compose(_pos, _quat, _scl);
        podNeckInst.setMatrixAt(podIdx, _mat);

        podHaloPositions[podIdx * 3] = cx;
        podHaloPositions[podIdx * 3 + 1] = py + 0.36;
        podHaloPositions[podIdx * 3 + 2] = cz;
        podIdx++;
      }
    } else if (o.type === 'boulder') {
      if (instPools.obsBoulder && obsBoulderIdx < CLUTTER_CAPS.obsBoulder) {
        const bGroundY = trackY(o.s) - baseY + terrainOffsetY(o.s, o.lat);
        _pos.set(cx, bGroundY - 0.28, cz);
        _euler.set(0, o.rotY || 0, 0);
        _quat.setFromEuler(_euler);
        _scl.set(o.sx || 1, o.sy || 1, o.sz || 1);
        _mat.compose(_pos, _quat, _scl);
        instPools.obsBoulder.setMatrixAt(obsBoulderIdx++, _mat);
      }
    } else if (o.type === 'cactus') {
      if (instPools.obsCactus && obsCactusIdx < CLUTTER_CAPS.obsCactus) {
        const cGroundY = trackY(o.s) - baseY + terrainOffsetY(o.s, o.lat);
        _pos.set(cx, cGroundY - 0.14, cz);
        _euler.set(0, o.rotY || 0, 0);
        _quat.setFromEuler(_euler);
        _scl.set(o.sx || 1, o.sy || 1, o.sz || 1);
        _mat.compose(_pos, _quat, _scl);
        instPools.obsCactus.setMatrixAt(obsCactusIdx++, _mat);
      }
    } else if (o.poolMesh) {
      if (o.type === 'ramp') {
        o.poolMesh.position.set(cx, cy - 0.05, cz);
        o.poolMesh.rotation.set(0, -Math.atan(trackXDeriv(o.s)) * 0.5, 0);
      } else if (o.type === 'arch') {
        o.poolMesh.position.set(trackX(o.s) - baseX, trackY(o.s) - baseY - 0.8, cz);
        o.poolMesh.rotation.set(0, -Math.atan(trackXDeriv(o.s)) * 0.55, 0);
      } else if (o.type === 'log') {
        o.poolMesh.position.set(cx, cy + 0.34, cz);
      } else {
        o.poolMesh.position.set(cx, cy + 0.02, cz);
      }
    }
  }

  podBodyInst.count = podIdx;
  podNeckInst.count = podIdx;
  podBodyInst.instanceMatrix.needsUpdate = true;
  podNeckInst.instanceMatrix.needsUpdate = true;
  // Hide unused halo slots
  for (let k = podIdx; k < MAX_PODS; k++) podHaloPositions[k * 3 + 1] = -999;
  podHaloGeo.attributes.position.needsUpdate = true;

  if (instPools.obsBoulder) {
    instPools.obsBoulder.count = obsBoulderIdx;
    instPools.obsBoulder.instanceMatrix.needsUpdate = true;
  }
  if (instPools.obsCactus) {
    instPools.obsCactus.count = obsCactusIdx;
    instPools.obsCactus.instanceMatrix.needsUpdate = true;
  }

  // Update all 6 desert clutter InstancedMeshes in one pass!
  const counts = { boulder1: 0, boulder2: 0, boulder3: 0, juniper: 0, yucca: 0, cactus: 0 };

  for (let i = propsList.length - 1; i >= 0; i--) {
    const p = propsList[i];
    if (p.s < state.worldZ - 24) {
      propsList.splice(i, 1);
      continue;
    }
    if (p.s > state.worldZ + PROP_DRAW_DIST) continue;
    const inst = instPools[p.kind];
    if (!inst) continue;
    const cIdx = counts[p.kind];
    if (cIdx >= CLUTTER_CAPS[p.kind]) continue;

    const latX = p.side * p.offset;
    const cx = trackX(p.s) - baseX + latX;
    const embed = p.kind === 'juniper' ? 0.22 : ((p.kind === 'yucca' || p.kind === 'cactus') ? 0.16 : 0.36 * p.scale);
    const cy = trackY(p.s) - baseY + terrainOffsetY(p.s, latX) - embed;
    const cz = -(p.s - state.worldZ);

    _pos.set(cx, cy, cz);
    _euler.set(0, p.rotY, 0);
    _quat.setFromEuler(_euler);
    _scl.setScalar(p.scale);
    _mat.compose(_pos, _quat, _scl);
    inst.setMatrixAt(cIdx, _mat);
    counts[p.kind] = cIdx + 1;
  }

  for (const key of Object.keys(counts)) {
    const inst = instPools[key];
    if (inst) {
      inst.count = counts[key];
      inst.instanceMatrix.needsUpdate = true;
    }
  }
}

// ============================================================================
// MAIN SIMULATION & RENDER LOOP
// ============================================================================
const clock = new THREE.Clock();
let simTime = 0;
let fpsAccum = 0;
let fpsFrames = 0;
let currentFps = 60;

function updateHUD() {
  scoreEl.textContent = Math.floor(state.score).toLocaleString();
  distEl.textContent = `${Math.floor(state.worldZ).toLocaleString()}m`;
  speedEl.textContent = Math.round(state.speed * 3.6);

  const isOverdrive = state.tier >= 3;
  overchargeTitleEl.textContent = isOverdrive ? 'Overdrive' : 'Overcharge';
  overchargePlateEl.classList.toggle('overdrive', isOverdrive);
  tierEl.textContent = isOverdrive ? 'MAX' : `Tier ${state.tier}`;
  if (shieldEl) shieldEl.classList.toggle('ready', state.charge >= 100);

  for (let i = 0; i < 3; i++) {
    const segVal = THREE.MathUtils.clamp((state.charge - i * 100) / 100, 0, 1);
    segFillEls[i].style.width = `${segVal * 100}%`;
    segEls[i].classList.toggle('full', segVal >= 0.99);
    segEls[i].classList.toggle('has-charge', segVal > 0.15);
  }

  const d = Math.max(0, state.droneDist);
  const droneThreatVisible = d <= 11.5;
  chaserPill.classList.toggle('hidden-safe', !droneThreatVisible);
  chaserText.textContent = `CHASER: ${d < 10 ? d.toFixed(0) : Math.round(d)}m`;
  const isCritical = d < 5.0;
  chaserPill.classList.toggle('critical', isCritical);

  if (flowPillEl) {
    flowPillEl.classList.toggle('active', state.flowMult > 1);
    if (state.flowMult > 1) flowPillEl.textContent = `FLOW x${state.flowMult}`;
  }

  // Morph right action pad between JUMP (grounded) and 3-button Trick Fan (airborne)
  if (actionZone) actionZone.classList.toggle('airborne', !state.grounded);
  if (joyPointerId === null && joyKnob) {
    const kbX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const kbY = keys.up ? -1 : 0;
    const len = Math.hypot(kbX, kbY) || 1;
    const nx = kbX / len, ny = kbY / len;
    joyBase.classList.toggle('sprinting', keys.up && state.grounded);
    joyKnob.style.transform = `translate3d(${(nx * (kbX || kbY ? JOY_MAX_PX : 0)).toFixed(1)}px, ${(ny * (kbX || kbY ? JOY_MAX_PX : 0)).toFixed(1)}px, 0)`;
  }

  const vig = isCritical ? THREE.MathUtils.clamp((5.0 - d) / 3.5, 0, 0.95) : 0;
  dangerVignette.style.opacity = vig.toFixed(2);
  boostVignette.style.opacity = (state.boostTimer > 0 || isOverdrive) ? '0.52' : '0';
}

function updateDroneLighting(groundY) {
  // Project red ground bounce pool + PointLight onto trail right behind bike
  const poolX = THREE.MathUtils.lerp(droneGroup.position.x, state.lat, 0.45);
  const poolZ = droneGroup.position.z - 1.35;
  droneRedLight.position.set(poolX, groundY + 1.15, poolZ);
  droneRedLight.intensity = state.droneDist < 5 ? 6.5 + Math.sin(simTime * 16) * 1.8 : 4.2;
  droneGroundPool.position.set(poolX, groundY + 0.08, poolZ);
  droneGroundPool.material.opacity = state.droneDist < 5 ? 0.55 : 0.34;
}

function stepGame(dt) {
  simTime += dt;

  // Title screen scenic Moab vista framing (matches ref/title.jpg!)
  if (state.mode === 'title') {
    droneGroup.visible = true;
    droneRedLight.visible = true;
    droneGroundPool.visible = true;
    state.worldZ += 10 * dt;
    while (nextSpawnS < state.worldZ + 175) nextSpawnS += spawnChunk(nextSpawnS);
    while (nextPropS < state.worldZ + 175) {
      spawnSideProps(nextPropS);
      nextPropS += PROP_STEP;
    }
    updateTrailGeometry(state.worldZ);
    updateWorldPositions();

    const bank = trackBank(state.worldZ);
    const titleX = -1.25 + Math.sin(simTime * 0.55) * 0.45;
    const titleLatVel = Math.cos(simTime * 0.55) * 0.45 * 0.55;
    playerRoot.position.set(titleX, titleX * bank, 0);
    playerRoot.rotation.set(trackYDeriv(state.worldZ) * 0.35, -0.18 - titleLatVel * 0.18, -bank - 0.08 - titleLatVel * 0.25);
    const titleWheelSpin = (8.5 / 0.305) * dt;
    if (bikeParts.frontWheel) {
      bikeParts.frontWheel.rotation.x -= titleWheelSpin;
      bikeParts.frontWheel.rotation.y = -titleLatVel * 0.16;
    }
    if (bikeParts.rearWheel) bikeParts.rearWheel.rotation.x -= titleWheelSpin;
    state.pedalPhase += dt * 7.8;
    if (bikeParts.pedalUniforms) {
      bikeParts.pedalUniforms.uPedalPhase.value = state.pedalPhase;
      bikeParts.pedalUniforms.uPedalAmp.value = 0.78;
      bikeParts.pedalUniforms.uLean.value = titleLatVel * 0.25;
    }

    // Drone patrolling visibly in upper-right sky over the canyon rim (framed cleanly on both mobile portrait & desktop!)
    const isPortrait = window.innerWidth < window.innerHeight;
    droneGroup.position.set(isPortrait ? 0.55 : 1.15, 2.35 + Math.sin(simTime * 3.5) * 0.14, -3.4);
    droneGroup.lookAt(titleX, 0.85, 0.4);
    droneRotors.forEach((r, idx) => { r.rotation.y += dt * (idx % 2 === 0 ? 42 : -42); });
    updateDroneLighting(0);

    if (Math.random() < 0.45) spawnDust(titleX, titleX * bank, 0, 0.75, 'dust');
    updateParticles(dt);

    camera.position.set(-1.9, 2.25, 4.9);
    camera.lookAt(0.15, 0.95, -16);
    skyMesh.position.copy(camera.position);
    vistaGroup.position.set(0, -10, 0);
    sunLight.position.set(-34, 22, -26);
    sunLight.target.position.set(0, 0, -10);
    sound.updateContinuous(false, 0, true, 12);
    return;
  }

  if (state.mode !== 'playing') {
    sound.updateContinuous(false, 0, true, state.droneDist);
    return;
  }

  // Realistic Downhill MTB Speed + Active Push-Up Sprint (~34 -> 49 km/h base ramp, +14 km/h active sprint, up to ~70 km/h in Overdrive + Stomp!)
  const activeSprint = state.grounded ? Math.max(state.sprintInput, keys.up ? 1 : 0) : 0;
  const baseSpeed = Math.min(13.8, 9.5 + state.worldZ * 0.0092);
  let desiredSpeed = baseSpeed + state.tier * 1.1 + activeSprint * 3.9;
  if (state.boostTimer > 0) {
    desiredSpeed += 3.2;
    state.boostTimer -= dt;
  }
  if (state.slowTimer > 0) {
    desiredSpeed *= 0.68;
    state.slowTimer -= dt;
  }
  state.speed = THREE.MathUtils.lerp(state.speed, desiredSpeed, dt * 4.8);

  // True Lean-to-Carve Steering Physics (bike leans into a turn, carves a smooth arc, and turns its heading along the trajectory!)
  const kbSteer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const effectiveSteer = kbSteer !== 0 ? kbSteer : state.targetSteer;
  const maxLean = state.grounded ? 0.56 : 0.22; // ~32 deg aggressive berm lean on dirt
  state.leanAngle = THREE.MathUtils.lerp(state.leanAngle, effectiveSteer * maxLean, dt * (state.grounded ? 9.5 : 5.5));
  const carveGain = state.grounded ? (9.8 + state.speed * 0.42) : 5.4;
  const desiredLatVel = Math.sin(state.leanAngle) * carveGain;
  state.latVel = THREE.MathUtils.lerp(state.latVel, desiredLatVel, dt * (state.grounded ? 9.0 : 4.2));
  state.lat += state.latVel * dt;

  const dz = state.speed * dt;
  state.worldZ += dz;
  state.score += dz * (1.5 + state.tier * 0.5) * state.flowMult;

  if (state.flowTimer > 0) {
    state.flowTimer -= dt;
    if (state.flowTimer <= 0) breakFlow();
  }

  const edgeLimit = TRAIL_HALF_WIDTH - 0.55;
  if (Math.abs(state.lat) > edgeLimit) {
    state.lat = Math.sign(state.lat) * edgeLimit;
    state.latVel *= 0.25;
    state.leanAngle *= 0.5;
    state.slowTimer = Math.max(state.slowTimer, 0.30);
    if (state.flowMult > 1) breakFlow();
  }

  if (state.invulnTimer > 0) {
    state.invulnTimer = Math.max(0, state.invulnTimer - dt);
    playerRoot.visible = state.invulnTimer <= 0 || Math.floor(simTime * 16) % 2 === 0;
  } else {
    playerRoot.visible = true;
  }

  if (state.tierToastCooldown > 0) state.tierToastCooldown = Math.max(0, state.tierToastCooldown - dt);
  if (state.charge > 0) {
    state.charge = Math.max(0, state.charge - dt * (2.2 + state.tier * 1.8));
  }
  if (state.charge < 245) state.overdriveAnnounced = false; // hysteresis prevents OVERDRIVE spam at 298->300!
  state.tier = Math.min(3, Math.floor(state.charge / 100));

  if (state.podStreakTimer > 0) {
    state.podStreakTimer -= dt;
    if (state.podStreakTimer <= 0) state.podStreak = 0;
  }

  // Vertical jump physics + damped suspension spring
  const bank = trackBank(state.worldZ);
  const groundY = state.lat * bank;
  if (!state.grounded) {
    state.jumpVy -= 37.5 * dt;
    state.jumpY += state.jumpVy * dt;

    if (state.trick) {
      state.trick.t += dt;
      const p = Math.min(1, state.trick.t / state.trick.dur);
      if (state.trick.type === 'backflip') {
        bikeTrickPivot.rotation.set(p * Math.PI * 2, 0, 0);
      } else if (state.trick.type === 'whip') {
        const s = Math.sin(p * Math.PI);
        bikeTrickPivot.rotation.set(0.15 * s, s * 1.05, s * 0.55);
      } else if (state.trick.type === 'tabletop') {
        const s = Math.sin(p * Math.PI);
        bikeTrickPivot.rotation.set(0.1 * s, 0.25 * s, s * 1.25);
      }

      if (p >= 0.85 && !state.trick.completed) {
        state.trick.completed = true;
        state.airCombo += 1;
        state.airPoints += state.trick.pts;
      }
      if (p >= 1) {
        state.trick = null;
        bikeTrickPivot.rotation.set(0, 0, 0);
      }
    }

    airHint.classList.toggle('show', state.jumpY > 1.1 && !state.trick);

    if (state.jumpY <= 0) {
      const impact = Math.min(1, Math.abs(state.jumpVy) / 18);
      state.jumpY = 0;
      state.jumpVy = 0;
      state.grounded = true;
      state.suspVy = -impact * 2.8; // compress suspension on landing!
      airHint.classList.remove('show');

      if (state.trick && state.trick.type === 'backflip') {
        const p = state.trick.t / state.trick.dur;
        if (p > 0.18 && p < 0.78) {
          triggerGameOver('Cased It!', 'Landed Mid-Backflip', false);
          return;
        }
      }

      state.trick = null;
      bikeTrickPivot.rotation.set(0, 0, 0);

      if (state.airCombo > 0) {
        bumpFlow(2 + state.airCombo);
        const total = state.airPoints * state.airCombo * state.flowMult;
        state.score += total;
        state.tricksStomped += state.airCombo;
        state.boostTimer = 1.2;
        state.droneDist = Math.min(20, state.droneDist + 3.0 + state.airCombo * 0.9);
        sound.playStomp();
        showToast(
          state.airCombo > 1 ? `STOMP x${state.airCombo}!\n+${total}` : `STOMP BOOST!\n+${total}`,
          'stomp'
        );
        for (let i = 0; i < 10; i++) spawnDust(state.lat, groundY, 0, 1.45, state.tier >= 2 ? 'cyan' : 'dust');
      } else {
        for (let i = 0; i < 5; i++) spawnDust(state.lat, groundY, 0, 0.95, 'dust');
      }
      state.airCombo = 0;
      state.airPoints = 0;
    }
  }

  // Suspension spring damper
  state.suspVy += (-state.suspY * 68 - state.suspVy * 11) * dt;
  state.suspY = THREE.MathUtils.clamp(state.suspY + state.suspVy * dt, -0.22, 0.12);
  bikeSuspGroup.position.y = state.suspY;
  bikeSuspGroup.scale.y = 1 + state.suspY * 0.35;

  // Spawn ahead
  while (nextSpawnS < state.worldZ + 175) nextSpawnS += spawnChunk(nextSpawnS);
  while (nextPropS < state.worldZ + 175) {
    spawnSideProps(nextPropS);
    nextPropS += PROP_STEP;
  }

  updateTrailGeometry(state.worldZ);
  updateWorldPositions();

  // Collision checks
  let onRampThisFrame = false;
  for (let i = worldObjects.length - 1; i >= 0; i--) {
    const o = worldObjects[i];
    if (o.hit) continue;
    const ds = o.s - state.worldZ;

    if (o.type === 'pod') {
      const isAirPod = (o.yOff || 0.38) > 1.5;
      const latTol = isAirPod ? 1.45 : 1.25;
      const yTol = isAirPod ? 1.95 : 1.35;
      if (Math.abs(ds) < 1.45 && Math.abs(o.lat - state.lat) < latTol && Math.abs((o.yOff || 0.38) - (state.jumpY + 0.7)) < yTol) {
        o.hit = true;
        state.podsCollected += 1;
        state.podStreak += 1;
        state.podStreakTimer = 1.6;
        bumpFlow(1);
        const prevTier = state.tier;
        state.charge = Math.min(300, state.charge + 12);
        state.tier = Math.min(3, Math.floor(state.charge / 100));
        state.score += (120 + state.podStreak * 15) * state.flowMult;
        state.droneDist = Math.min(20, state.droneDist + 0.65);
        sound.playPod(state.podStreak);
        for (let k = 0; k < 4; k++) spawnDust(state.lat, groundY + state.jumpY, -0.2, 0.85, 'cyan');
        if (state.tier > prevTier && state.tierToastCooldown <= 0) {
          if (state.tier === 3) {
            if (!state.overdriveAnnounced) {
              state.overdriveAnnounced = true;
              state.tierToastCooldown = 5.0;
              showToast('OVERDRIVE!', 'cyan');
            }
          } else {
            state.tierToastCooldown = 3.5;
            showToast(`OVERCHARGE TIER ${state.tier}!`, 'cyan');
          }
        }
      }
    } else if (o.type === 'ramp') {
      if (ds > -o.length * 0.5 && ds < o.length * 0.5 && Math.abs(o.lat - state.lat) < o.width * 0.55) {
        const prog = 1 - (ds + o.length * 0.5) / o.length;
        const rampSurfY = Math.pow(THREE.MathUtils.clamp(prog, 0, 1), 1.45) * o.height;
        // Only interact with the ramp if the wheels are actually touching/near the ramp deck (never launch in mid-air above it!)
        const touchingRamp = state.jumpY <= rampSurfY + 0.42 && state.jumpVy <= 3.5;
        if (touchingRamp) {
          onRampThisFrame = true;
          if (state.jumpY < rampSurfY) {
            state.jumpY = rampSurfY;
            state.jumpVy = Math.max(0, state.jumpVy);
            state.grounded = true;
          }
          if (prog > 0.78 && !o.hit) {
            o.hit = true;
            triggerJump(true, o.height);
          }
        }
      }
    } else if (o.type === 'boulder' || o.type === 'log' || o.type === 'cactus') {
      if (state.invulnTimer <= 0 && Math.abs(ds) < o.length * 0.55 + 0.5 && Math.abs(o.lat - state.lat) < o.width * 0.46 + 0.32) {
        if (state.jumpY < o.height - 0.18) {
          o.hit = true;
          // Electrolyte Shield Crash-Recovery Mechanic!
          // If you have >= 100 electrolytes stored (Tier 1 full), you survive the hit, lose electrolytes + flow, and the drone snaps onto your tire!
          if (state.charge >= 100) {
            state.charge = 0;
            state.tier = 0;
            state.overdriveAnnounced = false;
            breakFlow();
            state.invulnTimer = 1.5;
            state.slowTimer = 0.48;
            state.shake = 0.65;
            state.suspVy = -2.4;
            state.droneDist = Math.min(state.droneDist, 3.4); // Temple Run danger surge right behind rear tire (never instant-kills during recovery!)
            sound.playCrash(false);
            for (let k = 0; k < 10; k++) spawnDust(state.lat, groundY, 0, 1.4, k % 2 === 0 ? 'cyan' : 'red');
            showToast(
              o.type === 'cactus' ? "CACTUS'D!\nSHIELD BROKEN" : 'SHIELD BROKEN!\nSHAKE THE DRONE!',
              'warn'
            );
          } else {
            const title = o.type === 'cactus' ? "Gooseberry'd!" : 'Wiped Out';
            const cause = o.type === 'cactus'
              ? 'Full of Cactus Needles'
              : (o.type === 'log' ? 'Clipped Fallen Juniper' : 'Slammed Sandstone Boulder');
            triggerGameOver(title, cause, false);
            return;
          }
        }
      } else if (!o.nearMissed && (o.type === 'boulder' || o.type === 'cactus') && ds < -0.25 && ds > -2.4 && state.jumpY < o.height + 0.6) {
        const latDist = Math.abs(o.lat - state.lat);
        if (latDist < o.width * 0.46 + 1.15) {
          o.nearMissed = true;
          bumpFlow(2);
          const pts = 150 * state.flowMult;
          state.score += pts;
          state.charge = Math.min(300, state.charge + 6);
          state.tier = Math.min(3, Math.floor(state.charge / 100));
          sound.playNearMiss();
          for (let k = 0; k < 4; k++) spawnDust(state.lat, groundY + 0.25, 0, 0.9, 'cyan');
          showToast(`CLOSE CALL!\n+${pts}`, 'cyan');
        }
      }
    } else if (o.type === 'scree') {
      if (Math.abs(ds) < o.length * 0.5 && Math.abs(o.lat - state.lat) < o.width * 0.5 && state.grounded) {
        if (state.slowTimer <= 0.05) {
          showToast('LOOSE SCREE!', 'warn');
          breakFlow();
        }
        state.slowTimer = 0.60;
      }
    }
  }

  // If the rider clipped/steered off the side of a ramp while elevated, immediately engage gravity (zero floating!)
  if (state.grounded && state.jumpY > 0.05 && !onRampThisFrame) {
    state.grounded = false;
  }

  // Elastic Patrol Drone Chase AI (Temple Run loop: clean riding & sprinting shake it off-screen; stumbles yank it back!)
  const latePressure = Math.min(0.45, Math.max(0, state.worldZ - 500) * 0.00045);
  let droneDelta = (state.slowTimer > 0 && state.invulnTimer <= 0) ? -4.2 : (0.95 + state.tier * 0.25 + activeSprint * 1.15 - latePressure);
  if (state.boostTimer > 0) droneDelta += 3.2;
  const minDroneDist = state.invulnTimer > 0 ? 2.2 : 0;
  state.droneDist = THREE.MathUtils.clamp(state.droneDist + droneDelta * dt, minDroneDist, 20);

  if (state.droneDist <= 0.15) {
    triggerGameOver('Intercepted!', 'Caught by Patrol Drone', true);
    return;
  }

  // Update Bike & Rider transform (bike visibly leans + points its heading along the carved trajectory!)
  const slopePitch = trackYDeriv(state.worldZ) * 0.45;
  const headingYaw = -Math.atan2(state.latVel, Math.max(5.5, state.speed * 0.72));
  playerRoot.position.set(state.lat, groundY + state.jumpY, 0);
  playerRoot.rotation.x = state.grounded ? slopePitch : THREE.MathUtils.clamp(state.jumpVy * 0.032, -0.35, 0.38);
  playerRoot.rotation.z = THREE.MathUtils.lerp(playerRoot.rotation.z, -bank - state.leanAngle, dt * 14);
  playerRoot.rotation.y = THREE.MathUtils.lerp(playerRoot.rotation.y, headingYaw, dt * 13);

  // True tire rotation (r ≈ 0.305m) + subtle front-wheel steer into the carve
  const wheelSpin = (state.speed / 0.305) * dt;
  if (bikeParts.frontWheel) {
    bikeParts.frontWheel.rotation.x -= wheelSpin;
    bikeParts.frontWheel.rotation.y = THREE.MathUtils.lerp(bikeParts.frontWheel.rotation.y, -state.leanAngle * 0.42, dt * 12);
  }
  if (bikeParts.rearWheel) bikeParts.rearWheel.rotation.x -= wheelSpin;
  if (bikeParts.bars) {
    bikeParts.bars.rotation.y = THREE.MathUtils.lerp(bikeParts.bars.rotation.y, -state.leanAngle * 0.35, dt * 12);
  }

  // Dynamic MTB pedaling cadence: hammers out of the saddle when sprinting, coasts in level-pedal attack stance in air
  const slopeGrade = trackYDeriv(state.worldZ);
  let targetPedalAmp = 0.0;
  if (state.grounded) {
    if (activeSprint > 0.15) targetPedalAmp = 1.05 + activeSprint * 0.22; // hammering the pedals!
    else if (state.slowTimer > 0) targetPedalAmp = 1.05;                 // powering out of loose scree / recovery!
    else if (state.boostTimer > 0) targetPedalAmp = 0.58;                // fast tucking sprint
    else if (slopeGrade > -0.02) targetPedalAmp = 1.0;                   // pedaling over crests / flat slickrock
    else targetPedalAmp = 0.85;                                          // active downhill cadence
    // Ease cadence slightly while carving deep into a berm so outside foot drops naturally
    targetPedalAmp *= THREE.MathUtils.clamp(1.0 - Math.abs(state.leanAngle) * 0.50, 0.38, 1.0);
  }
  state.pedalAmp = THREE.MathUtils.lerp(state.pedalAmp, targetPedalAmp, dt * 8.5);
  const pedalCadence = 7.4 + THREE.MathUtils.clamp((state.speed - 8) * 0.45, 0, 3.8) + activeSprint * 4.2;
  state.pedalPhase += dt * pedalCadence * (0.25 + state.pedalAmp * 0.75);
  bikeSuspGroup.rotation.x = THREE.MathUtils.lerp(bikeSuspGroup.rotation.x, -activeSprint * 0.06, dt * 9);
  if (bikeParts.pedalUniforms) {
    bikeParts.pedalUniforms.uPedalPhase.value = state.pedalPhase;
    bikeParts.pedalUniforms.uPedalAmp.value = state.pedalAmp;
    bikeParts.pedalUniforms.uLean.value = state.leanAngle;
  }

  // Update projected ground landing shadow when airborne!
  if (!state.grounded && state.jumpY > 0.15) {
    landShadowGroup.visible = true;
    landShadowGroup.position.set(state.lat, groundY + 0.06, 0);
    landShadowGroup.rotation.z = -bank;
    const hScale = THREE.MathUtils.clamp(1.25 - state.jumpY * 0.08, 0.55, 1.2);
    landShadowGroup.scale.setScalar(hScale);
    landShadowBlob.material.opacity = THREE.MathUtils.clamp(0.62 - state.jumpY * 0.06, 0.18, 0.6);
  } else {
    landShadowGroup.visible = false;
  }

  bikeParts.aura.material.opacity = 0;

  // Backlit Tire Dust Plume + Berm Roost on Hard Carves + Overdrive Electric Blue Wheel Trails
  if (state.grounded) {
    const carveMag = Math.abs(state.leanAngle);
    if (Math.random() < (0.68 + carveMag * 0.55)) {
      const roostBias = carveMag > 0.20 ? -Math.sign(state.leanAngle) * (2.2 + carveMag * 3.8) : 0;
      spawnDust(state.lat, groundY, 0, (state.slowTimer > 0 ? 1.45 : 0.92) + carveMag * 0.55, 'dust', roostBias);
    }
  }
  if (state.tier === 3) {
    spawnDust(state.lat - 0.12, groundY + state.jumpY, 0.35, 1.15, 'cyan');
    spawnDust(state.lat + 0.12, groundY + state.jumpY, -0.35, 0.95, 'cyan');
  }
  updateParticles(dt);

  // Patrol Drone Position: physically drops behind the camera and exits OFF-SCREEN as droneDist grows!
  // At droneDist <= 3m: right behind rear tire (z ~ 2.4). At droneDist >= 10m: behind camera (z > 7.6 -> off-screen!).
  const closeFactor = THREE.MathUtils.clamp((7.5 - state.droneDist) / 5.5, 0, 1);
  const visualDroneZ = 1.45 + state.droneDist * 0.62;
  const flankX = THREE.MathUtils.lerp(1.45, 0.25, closeFactor);
  const droneTargetX = state.lat + flankX + Math.sin(simTime * 2.1) * (0.30 + (1 - closeFactor) * 0.35);
  const droneTargetY = groundY + THREE.MathUtils.lerp(2.55, 1.35, closeFactor) + Math.sin(simTime * 5.2) * 0.16 + state.jumpY * 0.35;
  droneGroup.position.x = THREE.MathUtils.lerp(droneGroup.position.x, droneTargetX, dt * 5.5);
  droneGroup.position.y = THREE.MathUtils.lerp(droneGroup.position.y, droneTargetY, dt * 5.5);
  droneGroup.position.z = THREE.MathUtils.lerp(droneGroup.position.z, visualDroneZ, dt * 5.0);

  const droneOnScreen = droneGroup.position.z < (camera.position.z + 0.5);
  droneGroup.visible = droneOnScreen;
  droneRedLight.visible = droneOnScreen;
  droneGroundPool.visible = droneOnScreen;
  if (droneOnScreen) {
    droneGroup.lookAt(state.lat, groundY + state.jumpY + 0.55, -1.8);
    droneRotors.forEach((r, idx) => { r.rotation.y += dt * (idx % 2 === 0 ? 48 : -48); });
    beamMat.uniforms.uOpacity.value = state.droneDist < 5.0 ? (0.30 + Math.sin(simTime * 18) * 0.08) : 0.18;
    updateDroneLighting(groundY);
  }

  // Dynamic 3rd-Person Chase Camera
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
  const shakeX = (Math.random() - 0.5) * state.shake * 0.55;
  const shakeY = (Math.random() - 0.5) * state.shake * 0.55;

  const airFactor = Math.max(0, state.jumpY);
  const playerY = groundY + airFactor;
  const targetCamX = state.lat * 0.72;
  // Always stay comfortably above playerY so the rider + helmet never clip the top of the frame (mobile OR desktop!)
  const targetCamY = playerY + 3.25 + Math.min(2.2, airFactor * 0.22);
  const targetCamZ = 7.0 + (state.boostTimer > 0 ? 0.55 : 0) + activeSprint * 0.35 + Math.min(3.4, airFactor * 0.45);
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 8.0) + shakeX;
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 14.0) + shakeY;
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 7.5);

  // Dynamic FOV speed-rush kick (60 deg cruise -> up to 70 deg when sprinting / boosting / Overdrive!)
  const speedRush = THREE.MathUtils.clamp((state.speed - 9.5) / 9.5, 0, 1);
  const targetFov = 60 + speedRush * 9.5 + (state.boostTimer > 0 ? 2.0 : 0);
  if (Math.abs(targetFov - camera.fov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6.5);
    camera.updateProjectionMatrix();
  }

  const lookAheadX = (trackX(state.worldZ + 18) - trackX(state.worldZ)) * 0.35 + state.lat * 0.45;
  const slopeDrop = Math.max(-1.4, (trackY(state.worldZ + 18) - trackY(state.worldZ)) * 0.32);
  const lookAheadY = playerY + 1.05 + slopeDrop * (1 - Math.min(1, airFactor / 4.5));
  camera.lookAt(lookAheadX, lookAheadY, -16);
  state.camRoll = THREE.MathUtils.lerp(state.camRoll, -state.leanAngle * 0.065, dt * 7.5);
  camera.rotation.z += state.camRoll;

  skyMesh.position.copy(camera.position);
  sunLight.position.set(state.lat - 32, groundY + 22, -24);
  sunLight.target.position.set(state.lat, groundY, -8);

  sound.updateContinuous(true, THREE.MathUtils.clamp((state.speed - 8) / 10, 0, 1), state.grounded, state.droneDist);
  updateHUD();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  stepGame(dt);
  renderer.render(scene, camera);

  fpsAccum += dt;
  fpsFrames += 1;
  if (fpsAccum >= 0.4) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    fpsAccum = 0;
    fpsFrames = 0;
    if (showDebugHud) {
      const r = renderer.info.render;
      const m = renderer.info.memory;
      debugHudEl.textContent = `FPS ${currentFps} · CALLS ${r.calls} · TRIS ${(r.triangles / 1000).toFixed(1)}k · GEOMS ${m.geometries} · TEX ${m.textures}`;
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  particleMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
});

// Lightweight debug/inspection hook for Playwright visual-diff QA
window.__SLICKROCK__ = {
  state,
  startGame,
  triggerJump,
  triggerTrick,
  isReady: () => assetsReady && bikeParts.loaded,
  stats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  }),
};

resetGame();
animate();
