/* =========================================================
   3D 미니어처 장안구민회관 — Three.js (로컬 번들 사용, CDN 없음)
   - 궤도 회전·줌(관성), 구역 레이캐스팅, 카메라 포커스
   - 아침 → 낮 → 노을 → 저녁 하늘·조명 보간
   - 수영장 물결 셰이더, 움직이는 차·시민·구름
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { ZONES } from '../sim/content.js';

export function isWebGLAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch (e) { return false; }
}

/* ---------- 색 팔레트 ---------- */
const RAW_PALETTES = [
  { // 0 아침
    sky: '#bfe0ff', fog: '#e7f2ff', sun: '#ffe8c2', sunI: 2.3,
    hemiSky: '#dcecff', hemiGround: '#f5e4c6', hemiI: 1.05,
    sunDir: [-18, 24, 18], win: 0.35, lamp: 0, star: 0, water: 0.05,
    cloud: '#ffffff', sunColor: '#ffe9b8',
  },
  { // 1 낮
    sky: '#8cc7fa', fog: '#d7ecff', sun: '#ffffff', sunI: 2.75,
    hemiSky: '#d0e9ff', hemiGround: '#efe9d6', hemiI: 1.2,
    sunDir: [-5, 30, 14], win: 0.0, lamp: 0, star: 0, water: 0,
    cloud: '#ffffff', sunColor: '#fff6cf',
  },
  { // 2 노을
    sky: '#ffb07c', fog: '#ffd5ad', sun: '#ff9c5a', sunI: 2.25,
    hemiSky: '#ffcfae', hemiGround: '#8f6f62', hemiI: 0.92,
    sunDir: [22, 10, 12], win: 1.15, lamp: 0.6, star: 0.15, water: 0.25,
    cloud: '#ffd3b8', sunColor: '#ffb066',
  },
  { // 3 저녁
    sky: '#1b2a55', fog: '#2a3a6b', sun: '#a9c0ff', sunI: 1.05,
    hemiSky: '#5d71b0', hemiGround: '#262c47', hemiI: 0.72,
    sunDir: [-14, 22, -12], win: 2.0, lamp: 1.5, star: 1.0, water: 0.55,
    cloud: '#56629a', sunColor: '#dfe8ff',
  },
];

const PALETTES = RAW_PALETTES.map((p) => ({
  sky: new THREE.Color(p.sky), fog: new THREE.Color(p.fog), sun: new THREE.Color(p.sun), sunI: p.sunI,
  hemiSky: new THREE.Color(p.hemiSky), hemiGround: new THREE.Color(p.hemiGround), hemiI: p.hemiI,
  sunDir: new THREE.Vector3(...p.sunDir).normalize(), win: p.win, lamp: p.lamp, star: p.star, water: p.water,
  cloud: new THREE.Color(p.cloud), sunColor: new THREE.Color(p.sunColor),
}));

/* ---------- 카메라 프리셋 ---------- */
const FOCUS = {
  lobby:  { theta: 0.50, phi: 1.00, r: 23, target: [-3.8, 1.6, 1.6],  mt: [-4.9, 1.7, 1.9] },
  pool:   { theta: 0.60, phi: 0.92, r: 25, target: [2.9, 0.9, -3.4],  mt: [3.0, 0.9, -3.6] },
  safety: { theta: -0.34, phi: 1.02, r: 22, target: [-8.3, 2.2, 1.4], mt: [-8.4, 2.3, 1.9] },
  plaza:  { theta: 0.74, phi: 0.96, r: 31, target: [5.2, 0.5, 6.8],   mt: [6.4, 0.5, 6.9] },
};
const RING = {
  lobby:  [-3.95, 0.09, 2.9, 2.3],
  pool:   [2.8, 0.96, -3.7, 3.4],
  safety: [-8.7, 0.09, 2.7, 2.4],
  plaza:  [10.1, 0.1, 8.8, 4.4],
};

const FONT = '"Noto Sans CJK KR","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 작은 유틸: 캔버스 글자 판 ---------- */
function roundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y); g.arcTo(x + w, y, x + w, y + h, rr); g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr); g.arcTo(x, y, x + w, y, rr); g.closePath();
}

function makeLabel(text, w, h, opt = {}) {
  const { bg = '#ffffff', color = '#0b2c5e', weight = 800, border = null, sub = null, subColor = '#4a5c73',
    radius = 0.22, fs = 0.56, pad = 0.1 } = opt;
  const PPU = 110;
  const W = Math.max(64, Math.round(w * PPU)), H = Math.max(40, Math.round(h * PPU));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, W, H, radius * H); g.fill(); }
  if (border) { g.strokeStyle = border; g.lineWidth = Math.max(2, H * 0.07); roundRect(g, g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth, radius * H); g.stroke(); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = Math.round(H * (sub ? fs * 0.78 : fs));
  g.font = `${weight} ${size}px ${FONT}`;
  if (sub) {
    g.fillText(text, W / 2, H * 0.37);
    g.fillStyle = subColor; g.font = `700 ${Math.round(H * 0.24)}px ${FONT}`;
    g.fillText(sub, W / 2, H * 0.74);
  } else {
    g.fillText(text, W / 2, H * 0.54);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.renderOrder = 2;
  return mesh;
}

function pavementTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e5dfd3'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ddd6c7'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  g.strokeStyle = '#cbc3b2'; g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ========================================================= */
export class Scene3D {
  constructor(canvas, opts = {}) {
    if (!isWebGLAvailable()) throw new Error('webgl_unavailable');
    this.canvas = canvas;
    this.onZonePick = opts.onZonePick || (() => {});
    this.onFrame = opts.onFrame || (() => {});
    this.onInteract = opts.onInteract || (() => {});
    this.onContextLost = opts.onContextLost || (() => {});

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.lowPower = window.innerWidth < 900 || ((navigator.hardwareConcurrency || 8) <= 4);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.75 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bfe0ff');
    this.scene.fog = new THREE.Fog(0xe7f2ff, 95, 210);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 420);

    this.width = 1; this.height = 1; this.aspect = 1.5;
    this.shiftX = 0; this.shiftY = 0; this.shiftTargetX = 0; this.shiftTargetY = 0;
    this.home = { theta: 0.62, phi: 0.99, radius: 40, target: new THREE.Vector3(0.4, 1.3, 0.6) };
    this.rig = { theta: this.home.theta, phi: this.home.phi, radius: this.home.radius, target: this.home.target.clone() };
    this.vTheta = 0; this.vPhi = 0;
    this.dragging = false;
    this.focus = null;
    this.autoSpin = true;
    this.userZoomed = false;

    this.time = 0;
    this.phaseA = PALETTES[0]; this.phaseB = PALETTES[0]; this.phaseT = 1;
    this.hitMeshes = [];
    this.anchors = {};
    this.triggers = [];      // 움직이는 것들
    this.confetti = [];
    this.pointers = new Map();
    this.pinch = null;

    this.ray = new THREE.Raycaster();
    this.tmpV = new THREE.Vector3();

    this.buildLights();
    this.buildGround();
    this.buildBlockA();
    this.buildPoolWing();
    this.buildGym();
    this.buildSafetySpots();
    this.buildLobby();
    this.buildPlaza();
    this.buildParking();
    this.buildTreesAndLamps();
    this.buildSkyThings();
    this.buildZonesAndRing();

    this.applyPhase(1); // 아침으로 초기화
    this.phaseA = PALETTES[0]; this.phaseB = PALETTES[0]; this.phaseT = 1;
    this.applyPhase(1);

    this.bindEvents();
    this.resize();
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.frame());

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.onContextLost(); }, false);
  }

  /* ============ 재질 도우미 ============ */
  std(color, o = {}) {
    const m = new THREE.MeshStandardMaterial({
      color, roughness: o.r ?? 0.86, metalness: o.m ?? 0.0, flatShading: !!o.flat,
      transparent: !!o.t, opacity: o.o ?? 1.0,
    });
    if (o.side) m.side = o.side;
    return m;
  }

  box(w, h, d, material, x, y, z, o = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    mesh.castShadow = o.cast !== false;
    mesh.receiveShadow = o.receive !== false;
    if (o.parent) o.parent.add(mesh); else this.scene.add(mesh);
    return mesh;
  }

  cyl(rt, rb, h, seg, material, x, y, z, o = {}) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = o.cast !== false; mesh.receiveShadow = o.receive !== false;
    (o.parent || this.scene).add(mesh);
    return mesh;
  }

  sph(r, material, x, y, z, o = {}) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, o.seg || 14, o.seg ? 10 : 10), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = o.cast !== false; mesh.receiveShadow = o.receive !== false;
    if (o.sx) mesh.scale.set(o.sx, o.sy || 1, o.sz || 1);
    (o.parent || this.scene).add(mesh);
    return mesh;
  }

  /* ============ 조명 ============ */
  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xdcecff, 0xf5e4c6, 1.05);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffe8c2, 2.3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -27; sc.right = 27; sc.top = 25; sc.bottom = -23; sc.near = 1; sc.far = 130;
    const ss = this.lowPower ? 1024 : 2048;
    this.sun.shadow.mapSize.set(ss, ss);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.target.position.set(0, 0, 0);
    this.scene.add(this.sun); this.scene.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0xcfe2ff, 0.45);
    this.fill.position.set(-16, 14, -20);
    this.scene.add(this.fill);

    // 밤에 켜지는 창문·가로등 재질
    this.warmWinMat = new THREE.MeshStandardMaterial({ color: '#a9dcf5', roughness: 0.15, metalness: 0.05, emissive: new THREE.Color('#ffc76b'), emissiveIntensity: 0.15 });
    this.glassMat = new THREE.MeshStandardMaterial({ color: '#a6dcf7', roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.42, emissive: new THREE.Color('#bfe9ff'), emissiveIntensity: 0.15 });
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#fff6d5', roughness: 0.4, emissive: new THREE.Color('#ffe6a0'), emissiveIntensity: 0 });
    this.lampLights = [];
  }

  /* ============ 땅·기단 ============ */
  buildGround() {
    const baseMat = this.std('#e6d9bf', { r: 1 });
    this.box(35, 1.5, 24.2, baseMat, 0, -0.75, 0.2, { cast: false });
    // 기단 옆 띠
    this.box(35.3, 0.22, 24.5, this.std('#d3c3a4', { r: 1 }), 0, -0.78, 0.2, { cast: false });

    const grassMat = this.std('#c6e5a8', { r: 1 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(34.6, 23.2), grassMat);
    grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0.012, 0.2); grass.receiveShadow = true;
    this.scene.add(grass);
    // 잔디 = 광장(④) 클릭 영역
    grass.userData.zone = 'plaza';
    this.hitMeshes.push(grass);
    this.grass = grass;

    // 광장 바닥 (타일)
    const pave = pavementTexture();
    pave.repeat.set(18, 5.2);
    const plazaMat = new THREE.MeshStandardMaterial({ map: pave, roughness: 1 });
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(31.8, 9.75), plazaMat);
    plaza.rotation.x = -Math.PI / 2; plaza.position.set(0.5, 0.032, 6.5); plaza.receiveShadow = true;
    this.scene.add(plaza);

    // 도로
    this.box(31.8, 0.03, 2.3, this.std('#8e97a2', { r: 1 }), 0.5, 0.05, 4.45, { cast: false });
    this.box(31.8, 0.02, 0.09, this.std('#f1f4f8', { r: 1 }), 0.5, 0.07, 3.36, { cast: false });
    this.box(31.8, 0.02, 0.09, this.std('#f1f4f8', { r: 1 }), 0.5, 0.07, 5.54, { cast: false });
    const dashMat = this.std('#ffd35a', { r: 1 });
    for (let x = -15; x <= 16; x += 2.6) this.box(1.3, 0.012, 0.12, dashMat, x, 0.07, 4.45, { cast: false, receive: false });
    // 횡단보도 (로비 앞)
    const zebraMat = this.std('#f4f6f9', { r: 1 });
    for (let i = 0; i < 5; i++) this.box(0.42, 0.014, 1.9, zebraMat, -5.6 + i * 0.78, 0.072, 4.42, { cast: false, receive: false });
  }

  /* ============ 본관 A (1층 로비 + 2층 문화강좌실) ============ */
  buildBlockA() {
    const wall = this.std('#f7f1e5', { r: 0.92 });
    const blue = this.std('#2a6cb5', { r: 0.6 });
    const white = this.std('#ffffff', { r: 0.8 });
    const cx = -6.2, cz = -3.25, W = 10.0, D = 9.5, H = 5.0;

    this.box(W, H, D, wall, cx, H / 2, cz);
    // 층 구분 띠
    this.box(W + 0.08, 0.16, D + 0.08, white, cx, 2.48, cz, { cast: false });
    // 지붕
    this.box(W + 0.6, 0.32, D + 0.6, blue, cx, H + 0.16, cz);
    this.box(W - 0.4, 0.06, D - 0.5, this.std('#d6dde6', { r: 0.95 }), cx, H + 0.35, cz, { cast: false });
    // 옥상 설비
    this.box(2.0, 0.8, 1.4, this.std('#c9d2dc', { r: 0.8 }), -9.0, H + 0.78, -5.9);
    this.box(1.6, 0.14, 1.0, this.std('#8fa0b3', { r: 0.7 }), -9.0, H + 1.24, -5.9);
    this.cyl(0.72, 0.72, 1.15, 18, this.std('#79b0e3', { r: 0.6 }), -3.4, H + 0.95, -6.1);
    this.box(1.2, 0.7, 1.2, this.std('#d8c08e', { r: 0.9 }), -6.2, H + 0.72, -2.6);
    // 옥상 난간
    this.box(W + 0.6, 0.28, 0.14, blue, cx, H + 0.46, cz + D / 2 + 0.23);
    this.box(W + 0.6, 0.28, 0.14, blue, cx, H + 0.46, cz - D / 2 - 0.23);
    this.box(0.14, 0.28, D + 0.6, blue, cx - W / 2 - 0.23, H + 0.46, cz);
    this.box(0.14, 0.28, D + 0.6, blue, cx + W / 2 + 0.23, H + 0.46, cz);

    // ---- 앞면(남쪽, z = 1.5) ----
    const fz = 1.5;
    // 2층 문화강좌실 창 (따뜻한 불빛)
    this.box(8.2, 1.5, 0.1, this.warmWinMat, -6.9, 3.48, fz + 0.03, { cast: false });
    for (let i = 0; i <= 8; i++) this.box(0.1, 1.56, 0.16, white, -11.0 + i * 1.025, 3.48, fz + 0.05, { cast: false });
    this.box(8.44, 0.12, 0.22, white, -6.9, 2.68, fz + 0.08, { cast: false });

    // 1층 로비 유리 (파란빛)
    this.box(4.3, 1.92, 0.1, this.glassMat, -3.95, 1.06, fz + 0.03, { cast: false });
    // 로비 안쪽 불빛 판 (뒤에 살짝)
    this.box(3.9, 1.5, 0.05, this.warmWinMat, -3.95, 1.05, fz - 0.05, { cast: false, receive: false });
    for (let i = 0; i <= 4; i++) this.box(0.1, 1.98, 0.16, white, -6.1 + i * 1.075, 1.06, fz + 0.06, { cast: false });
    this.box(4.46, 0.1, 0.2, white, -3.95, 2.06, fz + 0.07, { cast: false });
    this.box(4.46, 0.12, 0.2, white, -3.95, 0.08, fz + 0.07, { cast: false });

    // 현관 캐노피
    this.box(5.2, 0.2, 2.2, blue, -3.95, 2.52, 2.55);
    this.box(5.0, 0.06, 2.0, white, -3.95, 2.4, 2.55, { cast: false });
    this.cyl(0.09, 0.09, 2.45, 10, this.std('#e8edf3', { r: 0.7 }), -6.3, 1.25, 3.5);
    this.cyl(0.09, 0.09, 2.45, 10, this.std('#e8edf3', { r: 0.7 }), -1.6, 1.25, 3.5);
    // 캐노피 아래 조명
    this.box(0.7, 0.06, 0.7, this.lampMat, -3.95, 2.38, 2.65, { cast: false, receive: false });
    // 현관 매트
    this.box(1.8, 0.04, 1.2, this.std('#2f5f9e', { r: 0.95 }), -3.95, 0.05, 2.15, { cast: false });

    // 간판
    const sign = makeLabel('장안구민회관', 4.9, 0.66, { bg: '#ffffff', color: '#0b2c5e', border: '#2a6cb5', fs: 0.62 });
    sign.position.set(-6.2, 4.62, fz + 0.09);
    this.scene.add(sign);
    const subSign = makeLabel('수원도시공사', 1.9, 0.36, { bg: '#2a6cb5', color: '#ffffff', fs: 0.6 });
    subSign.position.set(-2.45, 4.62, fz + 0.09);
    this.scene.add(subSign);

    // 왼쪽 옆면(x = -11.2) 창문
    for (const z of [-5.6, -2.2, -0.6]) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.4), this.warmWinMat);
      g.rotation.y = -Math.PI / 2; g.position.set(-11.24, 3.48, z); this.scene.add(g);
      const mull = this.box(0.1, 1.5, 0.1, white, -11.27, 3.48, z, { cast: false });
      mull.castShadow = false;
    }
    // 왼쪽 옆면 1층 창
    for (const z of [-5.6, -2.6]) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3), this.glassMat);
      g.rotation.y = -Math.PI / 2; g.position.set(-11.24, 1.5, z); this.scene.add(g);
    }
  }

  /* ============ 수영장 동 B ============ */
  buildPoolWing() {
    const cx = 2.8, cz = -3.6, W = 8.0, D = 8.8;
    const wall = this.std('#f7f1e5', { r: 0.92 });
    const blue = this.std('#2a6cb5', { r: 0.6 });
    const white = this.std('#ffffff', { r: 0.8 });

    // 바닥 데크 (plinth) top y = 0.75
    this.box(W, 0.75, D, this.std('#e4ebf0', { r: 0.9 }), cx, 0.375, cz);
    // 뒤벽
    this.box(W, 2.7, 0.28, wall, cx, 0.75 + 1.35, -7.86);
    // 오른쪽 유리벽
    this.box(0.1, 2.15, D - 0.2, this.glassMat, 6.76, 0.75 + 1.1, cz, { cast: false });
    this.box(8.1, 0.14, 0.14, blue, cx, 3.0, -7.86);
    this.box(0.16, 0.14, D, blue, 6.76, 3.0, cz);
    for (const z of [0.72, -3.6, -7.86]) this.box(0.26, 2.42, 0.26, white, 6.72, 0.75 + 1.21, z);
    // 앞쪽 유리 난간
    this.box(7.7, 1.2, 0.1, this.glassMat, cx, 1.38, 0.76, { cast: false });
    this.box(8.0, 0.14, 0.22, blue, cx, 2.05, 0.76);
    this.box(8.0, 0.16, 0.22, white, cx, 0.8, 0.76);
    for (const x of [-1.05, 2.8, 6.65]) this.box(0.14, 1.3, 0.14, white, x, 1.42, 0.76);

    // 지붕 보 (열린 지붕)
    for (const z of [-6.2, -3.6, -1.0]) this.box(8.0, 0.2, 0.24, blue, cx, 3.12, z);
    this.box(0.2, 0.16, 8.8, blue, cx, 3.0, cz);

    // 물 웅덩이
    const wx0 = -0.2, wx1 = 5.8, wz0 = -7.0, wz1 = -0.4;
    this.box((wx1 - wx0) + 0.1, 0.16, (wz1 - wz0) + 0.2, this.std('#1f7fbe', { r: 0.7 }), (wx0 + wx1) / 2, 0.76, (wz0 + wz1) / 2, { cast: false });
    // 코핑 (흰 테두리)
    this.box(6.6, 0.12, 0.2, white, cx, 0.82, wz0 - 0.12, { cast: false });
    this.box(6.6, 0.12, 0.2, white, cx, 0.82, wz1 + 0.12, { cast: false });
    this.box(0.2, 0.12, 6.8, white, wx0 - 0.12, 0.82, (wz0 + wz1) / 2, { cast: false });
    this.box(0.2, 0.12, 6.8, white, wx1 + 0.12, 0.82, (wz0 + wz1) / 2, { cast: false });

    // 물결 셰이더
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#2aa3e6') },
        uColorB: { value: new THREE.Color('#9fe4ff') },
        uNight: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vH;
        void main(){
          vUv = uv;
          vec3 p = position;
          float h = sin(p.x * 1.7 + uTime * 1.9) * 0.085 + sin(p.y * 2.3 - uTime * 1.35) * 0.065 + sin((p.x + p.y) * 1.1 + uTime * 0.8) * 0.04;
          p.z += h;
          vH = h;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uNight;
        varying vec2 vUv;
        varying float vH;
        void main(){
          float stripe = 0.5 + 0.5 * sin((vUv.x * 5.0 + vUv.y * 9.0) * 4.0 + uTime * 1.6 + vH * 26.0);
          vec3 c = mix(uColorA, uColorB, clamp(0.32 + 0.32 * stripe + vH * 1.6, 0.0, 1.0));
          c = mix(c, vec3(0.10, 0.22, 0.46), uNight * 0.45);
          gl_FragColor = vec4(c, 0.9);
        }`,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wz1 - wz0, 34, 36), this.waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set((wx0 + wx1) / 2, 0.86, (wz0 + wz1) / 2);
    water.renderOrder = 1;
    this.scene.add(water);

    // 물길 로프 (빨강·흰 구슬)
    const ropeGeo = new THREE.SphereGeometry(0.085, 8, 6);
    const ropeR = new THREE.MeshStandardMaterial({ color: '#e84545', roughness: 0.5 });
    const ropeW = new THREE.MeshStandardMaterial({ color: '#f7fafc', roughness: 0.5 });
    for (let r = 0; r < 4; r++) {
      const rx = 1.0 + r * 1.4;
      for (let i = 0; i < 13; i++) {
        const s = new THREE.Mesh(ropeGeo, (i + r) % 2 === 0 ? ropeR : ropeW);
        s.position.set(rx, 1.02, -6.75 + i * 0.5);
        s.castShadow = false;
        this.scene.add(s);
      }
    }
    // 출발대
    this.box(0.55, 0.36, 0.4, this.std('#f4f7fa', { r: 0.5 }), 1.7, 1.06, -6.85);
    this.box(0.55, 0.36, 0.4, this.std('#f4f7fa', { r: 0.5 }), 3.1, 1.06, -6.85);
    // 출입 계단 (오른쪽 앞)
    for (let i = 0; i < 3; i++) this.box(0.9, 0.16, 0.85, this.std('#dfe8ef', { r: 0.8 }), 5.35, 0.86 - i * 0.17, -1.35 + i * 0.2);
    // 인명구조대 의자
    const chairMat = this.std('#ffd166', { r: 0.6 });
    this.cyl(0.06, 0.08, 2.0, 8, this.std('#ffffff', { r: 0.6 }), 0.15, 1.75, -7.2);
    this.box(0.7, 0.1, 0.7, chairMat, 0.15, 2.76, -7.2);
    this.box(0.7, 0.7, 0.1, chairMat, 0.15, 3.08, -7.53);
    // 간판
    const sign = makeLabel('수영장', 2.2, 0.56, { bg: '#ffffff', color: '#0a6fa3', border: '#2a6cb5', fs: 0.6 });
    sign.position.set(2.8, 2.72, -7.7);
    this.scene.add(sign);

    // 물 안에 서 있는 이용객
    this.addPerson(2.2, 0.42, -5.4, { shirt: '#ff8a5c', hat: '#ffffff' });
    this.addPerson(4.0, 0.42, -2.6, { shirt: '#4cc9f0', hat: '#ffe066' });
  }

  /* ============ 생활체육관 C ============ */
  buildGym() {
    const cx = 9.9, cz = -5.6, W = 5.8, D = 4.8;
    const wall = this.std('#f7f1e5', { r: 0.92 });
    const blue = this.std('#2a6cb5', { r: 0.6 });
    const white = this.std('#ffffff', { r: 0.8 });

    this.box(W, 0.55, D, this.std('#d99a5b', { r: 0.85 }), cx, 0.275, cz);
    // 코트 라인
    const line = this.std('#ffffff', { r: 0.8 });
    this.box(0.07, 0.02, 4.1, line, cx, 0.566, cz, { cast: false, receive: false });
    this.box(5.1, 0.02, 0.07, line, cx, 0.566, cz, { cast: false, receive: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 6, 28), line);
    ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.57, cz); this.scene.add(ring);

    // 벽
    this.box(W, 2.6, 0.26, wall, cx, 1.85, -7.87);
    this.box(0.26, 2.6, D, wall, 12.67, 1.85, cz);
    this.box(W - 0.5, 0.9, 0.08, this.glassMat, cx, 1.06, -3.24, { cast: false });
    this.box(W, 0.14, 0.2, blue, cx, 1.56, -3.24);
    this.box(W, 0.14, 0.2, blue, cx, 0.6, -3.24);
    for (const x of [7.1, 9.9, 12.7]) this.box(0.16, 2.7, 0.16, white, x, 1.9, -7.86);
    for (const x of [7.1, 12.7]) this.box(0.16, 2.7, 0.16, white, x, 1.9, -3.3);
    for (const z of [-7.5, -5.6, -3.7]) this.box(W, 0.2, 0.22, blue, cx, 3.2, z);

    // 농구 골대
    this.box(0.14, 2.85, 0.14, this.std('#5a687c', { r: 0.6 }), 11.7, 1.95, -7.75);
    this.box(1.35, 0.85, 0.08, white, 11.7, 2.62, -7.62);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 22), this.std('#f26a2e', { r: 0.5 }));
    hoop.rotation.x = Math.PI / 2; hoop.position.set(11.7, 2.22, -7.15); this.scene.add(hoop);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.17, 0.42, 8, 2, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }));
    net.position.set(11.7, 2.0, -7.15); this.scene.add(net);

    const sign = makeLabel('생활체육관', 2.0, 0.46, { bg: '#ffffff', color: '#0b2c5e', border: '#2a6cb5', fs: 0.6 });
    sign.position.set(8.65, 2.8, -7.7);
    this.scene.add(sign);

    this.addPerson(8.7, 0.55, -5.4, { shirt: '#ff6b6b' });
    this.addPerson(10.9, 0.55, -6.4, { shirt: '#43aa8b' });
  }

  /* ============ 안전 포인트 (소화기·비상구·AED) ============ */
  buildSafetySpots() {
    const fz = 1.55;
    // 비상구 문 + 표지
    this.box(1.3, 2.16, 0.06, this.std('#7c8ea5', { r: 0.7 }), -10.4, 1.09, fz - 0.02, { cast: false });
    this.box(1.05, 1.98, 0.08, this.std('#cfd9e4', { r: 0.7 }), -10.4, 1.01, fz + 0.02, { cast: false });
    this.box(0.08, 0.34, 0.05, this.std('#8b9aae', { r: 0.5 }), -10.15, 1.0, fz + 0.07, { cast: false });
    const exitSign = makeLabel('⬅ 비상구', 1.15, 0.38, { bg: '#12a150', color: '#ffffff', fs: 0.56, radius: 0.18 });
    exitSign.position.set(-10.4, 2.42, fz + 0.07);
    this.scene.add(exitSign);
    // 비상구 불빛
    this.exitGlowMat = new THREE.MeshStandardMaterial({ color: '#0f8f47', roughness: 0.5, emissive: new THREE.Color('#2bff8a'), emissiveIntensity: 0.4 });
    this.box(0.9, 0.06, 0.12, this.exitGlowMat, -10.4, 2.63, fz + 0.04, { cast: false, receive: false });

    // AED 함
    const aedMat = this.std('#f2c522', { r: 0.55 });
    this.box(0.56, 0.66, 0.22, aedMat, -8.95, 1.55, fz + 0.12);
    this.box(0.62, 0.08, 0.26, this.std('#e0e6ee', { r: 0.7 }), -8.95, 1.91, fz + 0.13, { cast: false });
    const aedLabel = makeLabel('+ AED', 0.46, 0.26, { bg: null, color: '#ffffff', fs: 0.62, radius: 0 });
    aedLabel.position.set(-8.95, 1.52, fz + 0.24);
    this.scene.add(aedLabel);

    // 소화기 (받침대 위)
    const red = this.std('#d93a3a', { r: 0.45 });
    const dark = this.std('#2a2f38', { r: 0.6 });
    this.box(0.55, 0.06, 0.55, this.std('#b9c4d0', { r: 0.8 }), -7.25, 0.03, 2.02);
    this.cyl(0.19, 0.2, 0.62, 16, red, -7.25, 0.38, 2.02);
    this.cyl(0.07, 0.09, 0.14, 10, dark, -7.25, 0.74, 2.02);
    this.box(0.3, 0.05, 0.08, dark, -7.25, 0.82, 2.02);
    this.box(0.06, 0.42, 0.06, dark, -7.03, 0.52, 2.06, { rz: 0.35 });
    this.box(0.05, 0.2, 0.09, dark, -7.25, 0.62, 2.22, { rx: 0.5 });
    const gauge = this.sph(0.055, this.std('#38d67c', { r: 0.3 }), -7.25, 0.66, 2.23);
    gauge.castShadow = false;
    // 소화기 표지
    const extLabel = makeLabel('소화기', 0.55, 0.22, { bg: '#d93a3a', color: '#ffffff', fs: 0.6, radius: 0.2 });
    extLabel.position.set(-7.25, 1.16, 2.02);
    this.scene.add(extLabel);
  }

  /* ============ 로비 안내데스크 ============ */
  buildLobby() {
    const blue = this.std('#2a6cb5', { r: 0.6 });
    const white = this.std('#ffffff', { r: 0.8 });
    // 데스크
    this.box(2.5, 0.8, 0.62, blue, -3.95, 0.4, 2.95);
    this.box(2.66, 0.08, 0.78, white, -3.95, 0.84, 2.95);
    const sign = makeLabel('안내', 0.78, 0.3, { bg: '#ffffff', color: '#0b2c5e', fs: 0.62 });
    sign.position.set(-3.95, 0.44, 3.27);
    this.scene.add(sign);
    // 모니터
    this.box(0.5, 0.32, 0.05, this.std('#2b3648', { r: 0.4 }), -4.45, 1.05, 2.95);
    this.box(0.08, 0.12, 0.08, this.std('#2b3648', { r: 0.4 }), -4.45, 0.9, 2.95);
    // 직원 (데스크 뒤) · 민원인 (데스크 앞)
    this.addPerson(-3.95, 0, 2.42, { shirt: '#2a6cb5', apron: true });
    this.addPerson(-3.25, 0, 3.95, { shirt: '#e88b5a', hair: '#cfcfcf', scale: 0.95 });

    // 안내 표지판 (세워 둔 입간판)
    const stand = makeLabel('오늘의 접수\n안내', 1.0, 0.7, { bg: '#0b2c5e', color: '#ffffff', fs: 0.36, radius: 0.12 });
    // 두 줄 텍스트 대신 단순 표지로
    this.scene.remove(stand);
  }

  /* ============ 광장·분수·의자 ============ */
  buildPlaza() {
    // 원형 화단 + 분수
    const fx = -10.4, fz = 8.9;
    this.cyl(1.65, 1.75, 0.42, 26, this.std('#d9d3c7', { r: 0.9 }), fx, 0.21, fz);
    this.cyl(1.4, 1.4, 0.08, 26, this.std('#5cbfee', { r: 0.25, m: 0.1 }), fx, 0.44, fz, { cast: false });
    this.cyl(0.16, 0.2, 0.85, 10, this.std('#e3e8ee', { r: 0.7 }), fx, 0.85, fz);
    this.cyl(0.62, 0.5, 0.14, 20, this.std('#e9edf2', { r: 0.7 }), fx, 1.3, fz);
    this.sph(0.28, this.std('#bfe9ff', { r: 0.2, m: 0.1 }), fx, 1.5, fz, { seg: 10 }).castShadow = false;
    const flowers = ['#ff8fab', '#ffd166', '#c77dff', '#ffffff'];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.sph(0.16, this.std(flowers[i % 4], { r: 0.8 }), fx + Math.cos(a) * 1.82, 0.2, fz + Math.sin(a) * 1.82, { seg: 6 }).castShadow = false;
    }
    // 벤치
    this.makeBench(-13.2, 0, 9.6, Math.PI * 0.5);
    this.makeBench(-4.2, 0, 10.55, 0);
    this.makeBench(1.6, 0, 10.55, 0);
    // 자전거 거치대? 생략. 우산·볼라드
    for (let i = 0; i < 4; i++) this.cyl(0.09, 0.11, 0.55, 8, this.std('#c7ced8', { r: 0.6 }), -14.2 + i * 1.2, 0.275, 6.15);

    // 걷는 시민 4명
    this.walkers = [];
    const shirts = ['#ff8a5c', '#4cc9f0', '#9b5de5', '#f4a261'];
    for (let i = 0; i < 4; i++) {
      const g = this.addPerson(0, 0, 0, { shirt: shirts[i], scale: 0.92 });
      this.walkers.push({ g, a: i * 1.57 + 0.4, speed: 0.2 + i * 0.025, dir: i % 2 ? 1 : -1, cx: -5.2, cz: 8.9, rx: 8.6, rz: 1.45, ph: i * 1.3 });
    }

    // 로비 앞 대기 시민 한 명 더
    this.addPerson(-2.2, 0, 3.4, { shirt: '#43aa8b', scale: 0.9 });
  }

  makeBench(x, y, z, ry) {
    const g = new THREE.Group();
    const wood = this.std('#b5793f', { r: 0.85 });
    const leg = this.std('#5b6676', { r: 0.7 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.55), wood); seat.position.y = 0.45; seat.castShadow = true; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.09), wood); back.position.set(0, 0.82, -0.24); back.castShadow = true; g.add(back);
    for (const sx of [-0.75, 0.75]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.5), leg); l.position.set(sx, 0.225, 0); l.castShadow = true; g.add(l);
    }
    g.position.set(x, y, z); g.rotation.y = ry; this.scene.add(g);
    return g;
  }

  /* ============ 부설주차장·자동차 ============ */
  buildParking() {
    // 주차장 바닥
    this.box(9.9, 0.03, 4.5, this.std('#9aa4b0', { r: 1 }), 10.1, 0.055, 8.85, { cast: false });
    const line = this.std('#f4f7fa', { r: 0.9 });
    for (let i = 0; i <= 6; i++) {
      const x = 5.4 + i * 1.58;
      this.box(0.09, 0.02, 3.9, line, x, 0.08, 8.9, { cast: false, receive: false });
    }
    // 주차장 표지 + P 기둥
    const pSign = makeLabel('P  부설주차장', 2.1, 0.56, { bg: '#0b6bd6', color: '#ffffff', fs: 0.56, radius: 0.2 });
    pSign.position.set(7.0, 2.3, 6.52);
    this.scene.add(pSign);
    this.cyl(0.06, 0.07, 2.0, 8, this.std('#c7ced8', { r: 0.6 }), 6.0, 1.0, 6.56);
    this.cyl(0.06, 0.07, 2.0, 8, this.std('#c7ced8', { r: 0.6 }), 8.0, 1.0, 6.56);

    // 세워 둔 차 4대
    this.makeCar(6.19, 0.07, 8.9, Math.PI, ['#ff6b5e', '#ffffff', '#4d96ff', '#ffb703'][0]);
    this.makeCar(7.77, 0.07, 8.9, Math.PI, ['#ffffff'][0]);
    this.makeCar(10.93, 0.07, 8.9, Math.PI, '#4d96ff');
    this.makeCar(12.51, 0.07, 8.9, Math.PI, '#ffb703');
    this.makeCar(14.09, 0.07, 8.9, Math.PI, '#8fd694');

    // 길 위를 다니는 차 2대
    this.movingCars = [
      { g: this.makeCar(-14, 0.07, 4.18, Math.PI / 2, '#ff8a5c'), dir: 1, speed: 2.6, z: 4.18 },
      { g: this.makeCar(12, 0.07, 5.02, -Math.PI / 2, '#f7f1e5'), dir: -1, speed: 2.1, z: 5.02 },
    ];
  }

  makeCar(x, y, z, ry, color) {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15 });
    const glass = new THREE.MeshStandardMaterial({ color: '#86c5e8', roughness: 0.15, metalness: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2a313d', roughness: 0.8 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 2.0), body); b.position.y = 0.52; b.castShadow = true; g.add(b);
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.36, 1.05), body); c.position.set(0, 0.88, -0.12); c.castShadow = true; g.add(c);
    const winF = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.26, 0.9), glass); winF.position.set(0, 0.9, -0.12); g.add(winF);
    const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12);
    for (const wx of [-0.5, 0.5]) for (const wz of [-0.62, 0.62]) {
      const w = new THREE.Mesh(wheelGeo, dark); w.rotation.z = Math.PI / 2; w.position.set(wx, 0.22, wz); w.castShadow = true; g.add(w);
    }
    for (const lx of [-0.32, 0.32]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: new THREE.Color('#ffe680'), emissiveIntensity: 0.2 }));
      l.position.set(lx, 0.55, 1.0); g.add(l);
    }
    g.position.set(x, y, z); g.rotation.y = ry;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(g);
    return g;
  }

  /* ============ 나무·가로등·구름 ============ */
  buildTreesAndLamps() {
    const trees = [
      [-15.0, 7.2, 1.0], [-14.6, 10.8, 1.1], [-6.4, 10.6, 0.95], [0.2, 10.6, 1.0], [3.95, 10.8, 0.9],
      [15.9, 9.4, 1.05], [15.9, 1.8, 0.95], [-14.4, -7.4, 1.15], [15.4, -7.2, 1.0], [-15.4, -2.4, 1.0],
    ];
    for (const [x, z, s] of trees) this.makeTree(x, z, s);

    // 가로등 3개
    for (const [x, z] of [[-12.9, 3.0], [4.4, 3.0], [15.5, 6.2]]) this.makeLamp(x, z);
  }

  makeTree(x, z, s) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.95, 8), this.std('#9b6b43', { r: 0.95 }));
    trunk.position.y = 0.47; trunk.castShadow = true; g.add(trunk);
    const leaf = this.std('#4fae62', { r: 0.9, flat: true });
    const leaf2 = this.std('#66c377', { r: 0.9, flat: true });
    const leaf3 = this.std('#3f9b55', { r: 0.9, flat: true });
    const f1 = new THREE.Mesh(new THREE.SphereGeometry(0.82, 10, 8), leaf); f1.position.set(0, 1.45, 0); f1.castShadow = true; g.add(f1);
    const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), leaf2); f2.position.set(0.45, 1.85, 0.2); f2.castShadow = true; g.add(f2);
    const f3 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), leaf3); f3.position.set(-0.42, 1.78, 0.18); f3.castShadow = true; g.add(f3);
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = x * 1.7;
    this.scene.add(g);
    return g;
  }

  makeLamp(x, z) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.3, 8), this.std('#4d596b', { r: 0.6 }));
    pole.position.y = 1.65; pole.castShadow = true; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.07), this.std('#4d596b', { r: 0.6 }));
    arm.position.set(0.22, 3.28, 0); g.add(arm);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), this.lampMat);
    head.position.set(0.45, 3.2, 0); head.scale.set(1.3, 0.8, 1.0); g.add(head);
    const light = new THREE.PointLight(0xffe2a0, 0, 18, 2);
    light.position.set(0.45, 3.05, 0.1);
    g.add(light);
    this.lampLights.push(light);
    g.position.set(x, 0, z);
    this.scene.add(g);
    return g;
  }

  buildSkyThings() {
    // 해 (저녁엔 달빛)
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe9b8, fog: false, toneMapped: false }));
    this.scene.add(this.sunDisc);

    // 별
    const N = 180;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 0.75 + 0.08;
      const r = 130;
      pos[i * 3] = Math.cos(a) * Math.cos(e * Math.PI / 2) * r;
      pos[i * 3 + 1] = Math.sin(e * Math.PI / 2) * r * 0.75 + 10;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e * Math.PI / 2) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.scene.add(this.stars);

    // 구름
    this.cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    this.clouds = [];
    const defs = [
      [-14, 15.5, -11, 1.7, 0.45], [5, 17.5, -15, 2.1, 0.32], [19, 14.5, -6, 1.35, 0.55], [-22, 13.5, -3, 1.15, 0.4],
    ];
    for (const [x, y, z, s, sp] of defs) {
      const g = new THREE.Group();
      const parts = [[0, 0, 0, 1.0], [0.9, -0.1, 0.1, 0.78], [-0.9, -0.12, 0.05, 0.7], [0.35, 0.42, 0, 0.62], [-0.42, 0.36, 0.12, 0.55]];
      for (const [px, py, pz, r] of parts) {
        const m = new THREE.Mesh(cloudGeo, this.cloudMat);
        m.position.set(px * s, py * s, pz * s); m.scale.setScalar(r * s);
        g.add(m);
      }
      g.position.set(x, y, z);
      this.scene.add(g);
      this.clouds.push({ g, speed: sp });
    }
  }

  /* ============ 사람 ============ */
  addPerson(x, y, z, opt = {}) {
    const g = new THREE.Group();
    const scale = opt.scale || 1;
    const shirt = this.std(opt.shirt || '#4cc9f0', { r: 0.8 });
    const pants = this.std(opt.pants || '#3d4a63', { r: 0.85 });
    const skin = this.std('#ffd6b3', { r: 0.8 });
    const hair = this.std(opt.hair || '#2c2a3a', { r: 0.85 });
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.42, 10), pants); legs.position.y = 0.21; legs.castShadow = true; g.add(legs);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.55, 12), shirt); body.position.y = 0.68; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), skin); head.position.y = 1.12; head.castShadow = true; g.add(head);
    const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair); hairM.position.y = 1.14; g.add(hairM);
    if (opt.hat) {
      const hatM = new THREE.Mesh(new THREE.SphereGeometry(0.215, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), this.std(opt.hat, { r: 0.7 }));
      hatM.position.y = 1.17; g.add(hatM);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    this.scene.add(g);
    return g;
  }

  /* ============ 클릭 영역·핀 기준점·선택 링 ============ */
  buildZonesAndRing() {
    const hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true });
    const addHit = (zone, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
      m.position.set(x, y, z); m.userData.zone = zone; m.renderOrder = -10;
      this.scene.add(m); this.hitMeshes.push(m);
      return m;
    };
    // ① 로비 (본관 오른쪽 + 데스크·캐노피)
    addHit('lobby', 5.2, 5.4, 11.8, -3.7, 2.7, -2.3);
    // ③ 문화강좌·안전 (본관 왼쪽 + 앞 안전 포인트)
    addHit('safety', 5.2, 5.4, 11.8, -8.8, 2.7, -2.3);
    // ② 수영장 + 생활체육관
    addHit('pool', 14.2, 3.6, 9.9, 6.1, 1.8, -3.6);

    for (const z of ZONES) this.anchors[z.id] = new THREE.Vector3(...z.anchor);

    // 선택 링
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 48), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.ring.renderOrder = 3;
    this.scene.add(this.ring);
    this.ringT = 0;

    // 강조용 구역별 색
    this.ringColors = Object.fromEntries(ZONES.map((z) => [z.id, new THREE.Color(z.color)]));
  }

  /* ============ 이벤트 ============ */
  bindEvents() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    c.addEventListener('pointermove', (e) => this.onPointerMove(e));
    c.addEventListener('pointerup', (e) => this.onPointerUp(e));
    c.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.onPointerUp(e); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.autoSpin = false;
      this.userZoomed = true;
      this.rig.radius = clamp(this.rig.radius * Math.exp(e.deltaY * 0.0011), 16, 95);
      this.onInteract('zoom');
    }, { passive: false });
    window.addEventListener('resize', () => this.resize());
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(c.parentElement || c);
    }
  }

  onPointerDown(e) {
    this.autoSpin = false;
    this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.onInteract('down');
    if (this.pointers.size === 1) {
      this.dragging = true;
      this.dragStart = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, lastX: e.clientX, lastY: e.clientY, lastT: performance.now() };
      this.vTheta = 0; this.vPhi = 0;
      this.focus = null;
      this.canvas.classList.add('dragging');
    } else if (this.pointers.size === 2) {
      this.dragging = false;
      const pts = [...this.pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.pinch = { dist: Math.max(10, dist), radius: this.rig.radius };
    }
  }

  onPointerMove(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size === 2 && this.pinch) {
      const pts = [...this.pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.rig.radius = clamp(this.pinch.radius * (this.pinch.dist / Math.max(10, dist)), 16, 95);
      this.userZoomed = true;
      if (this.dragStart) this.dragStart.moved = true;
      return;
    }
    if (!this.dragging || !this.dragStart) return;
    const now = performance.now();
    const dt = Math.max(1, now - this.dragStart.lastT) / 1000;
    const dTheta = -dx * 0.0052, dPhi = -dy * 0.0042;
    this.rig.theta += dTheta;
    this.rig.phi = clamp(this.rig.phi + dPhi, 0.32, 1.34);
    this.vTheta = lerp(this.vTheta, dTheta / dt * 0.016, 0.35);
    this.vPhi = lerp(this.vPhi, dPhi / dt * 0.016, 0.35);
    this.dragStart.lastT = now;
    const tot = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);
    if (tot > 6) this.dragStart.moved = true;
  }

  onPointerUp(e) {
    const had = this.pointers.delete(e.pointerId);
    if (!had) return;
    if (this.pointers.size === 1) {
      // 핀치를 마치고 한 손가락만 남음 → 다시 드래그 시작하지 않음(오클릭 방지)
      this.pinch = null; this.dragging = false; this.dragStart = null;
      return;
    }
    if (this.pointers.size === 0) {
      this.pinch = null;
      this.dragging = false;
      this.canvas.classList.remove('dragging');
      const ds = this.dragStart;
      this.dragStart = null;
      if (ds && !ds.moved && performance.now() - ds.t < 600) {
        this.pickAt(e.clientX, e.clientY);
      }
      // 관성 유지: 빠르게 멈춘 게 아니면 vTheta 살림
    }
  }

  pickAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.ray.intersectObjects(this.hitMeshes, false);
    if (hits && hits.length) {
      const zone = hits[0].object.userData.zone;
      if (zone) this.onZonePick(zone);
    }
  }

  /* ============ 크기·시점 오프셋 ============ */
  resize() {
    const parent = this.canvas.parentElement || this.canvas;
    const w = Math.max(1, parent.clientWidth), h = Math.max(1, parent.clientHeight);
    if (w === this.width && h === this.height) { this.applyViewOffset(); return; }
    this.width = w; this.height = h;
    this.aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.camera.aspect = this.aspect;
    this.applyViewOffset();
    this.computeHomeRadius();
    if (!this.userZoomed && !this.focus) this.rig.radius = this.home.radius;
  }

  applyViewOffset() {
    this.camera.setViewOffset(this.width, this.height, this.shiftX, this.shiftY, this.width, this.height);
    this.camera.updateProjectionMatrix();
  }

  /** UI 패널 때문에 장면 중심을 옮길 때: sx만큼 왼쪽, sy만큼 위로 (부드럽게 따라감) */
  setShift(sx, sy) {
    this.shiftTargetX = Math.round(sx || 0);
    this.shiftTargetY = Math.round(sy || 0);
  }

  computeHomeRadius() {
    const a = this.aspect;
    // 가로로 42 유닛, 세로로 30 유닛이 보이도록 (좁은 화면은 더 멀리서)
    const need = Math.max(42 / (0.688 * a), 30 / 0.688); // tan(19°)*2 ≈ 0.688
    this.home.radius = clamp(need * 1.04, 32, 112);
  }

  /* ============ 시간대(하늘) ============ */
  setPhase(idx, immediate = false) {
    const i = clamp(idx, 0, PALETTES.length - 1);
    if (immediate) {
      this.phaseA = PALETTES[i]; this.phaseB = PALETTES[i]; this.phaseT = 1; this.applyPhase(1);
      return;
    }
    this.phaseA = this.snapshotCurrent();
    this.phaseB = PALETTES[i];
    this.phaseT = 0;
  }

  snapshotCurrent() {
    const c = this.cur;
    const cp = (x) => x.clone();
    return {
      sky: cp(c.sky), fog: cp(c.fog), sun: cp(c.sun), sunI: c.sunI, hemiSky: cp(c.hemiSky), hemiGround: cp(c.hemiGround),
      hemiI: c.hemiI, sunDir: c.sunDir.clone(), win: c.win, lamp: c.lamp, star: c.star, water: c.water, cloud: cp(c.cloud), sunColor: cp(c.sunColor),
    };
  }

  applyPhase(t) {
    const A = this.phaseA, B = this.phaseB;
    const e = t;
    const cur = this.cur || (this.cur = { sky: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), sunDir: new THREE.Vector3(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), cloud: new THREE.Color(), sunColor: new THREE.Color() });
    cur.sky.copy(A.sky).lerp(B.sky, e);
    cur.fog.copy(A.fog).lerp(B.fog, e);
    cur.sun.copy(A.sun).lerp(B.sun, e);
    cur.sunI = lerp(A.sunI, B.sunI, e);
    cur.hemiSky.copy(A.hemiSky).lerp(B.hemiSky, e);
    cur.hemiGround.copy(A.hemiGround).lerp(B.hemiGround, e);
    cur.hemiI = lerp(A.hemiI, B.hemiI, e);
    cur.sunDir.copy(A.sunDir).lerp(B.sunDir, e).normalize();
    cur.win = lerp(A.win, B.win, e);
    cur.lamp = lerp(A.lamp, B.lamp, e);
    cur.star = lerp(A.star, B.star, e);
    cur.water = lerp(A.water, B.water, e);
    cur.cloud.copy(A.cloud).lerp(B.cloud, e);
    cur.sunColor.copy(A.sunColor).lerp(B.sunColor, e);

    this.scene.background.copy(cur.sky);
    this.scene.fog.color.copy(cur.fog);
    this.hemi.color.copy(cur.hemiSky); this.hemi.groundColor.copy(cur.hemiGround); this.hemi.intensity = cur.hemiI;
    this.sun.color.copy(cur.sun); this.sun.intensity = cur.sunI;
    this.sun.position.copy(cur.sunDir).multiplyScalar(52);
    this.fill.intensity = 0.45 - cur.win * 0.08;
    this.warmWinMat.emissiveIntensity = cur.win;
    this.glassMat.emissiveIntensity = 0.15 + cur.win * 0.25;
    this.lampMat.emissiveIntensity = 0.1 + cur.lamp * 2.2;
    this.exitGlowMat.emissiveIntensity = 0.4 + cur.lamp * 1.8;
    for (const l of this.lampLights) l.intensity = cur.lamp * 55;
    this.starMat.opacity = cur.star;
    this.stars.visible = cur.star > 0.02;
    this.cloudMat.color.copy(cur.cloud);
    if (this.waterMat) this.waterMat.uniforms.uNight.value = cur.water;
    this.sunDisc.material.color.copy(cur.sunColor);
    this.sunDisc.position.copy(cur.sunDir).multiplyScalar(95);
    this.sunDisc.position.y = Math.max(6, this.sunDisc.position.y);
  }

  /** 첫 화면에서만 천천히 자동 회전 */
  setAutoSpin(v) { this.autoSpin = !!v; }

  /* ============ 카메라 포커스 ============ */
  focusZone(id) {
    const f = FOCUS[id];
    if (!f) return;
    const narrow = this.aspect < 0.62;
    const scale = narrow ? 1.74 : this.aspect < 0.9 ? 1.45 : this.aspect < 1.25 ? 1.25 : this.aspect < 1.5 ? 1.1 : 1.0;
    const tgt = narrow && f.mt ? f.mt : f.target;
    const to = { theta: f.theta, phi: f.phi, radius: f.r * scale * (this.shiftX ? 1.04 : 1), target: new THREE.Vector3(...tgt) };
    // 가장 가까운 회전 방향
    let fromTheta = this.rig.theta;
    const diff = to.theta - fromTheta;
    to.theta = fromTheta + Math.atan2(Math.sin(diff), Math.cos(diff));
    this.focus = {
      t: 0, dur: 1.1,
      from: { theta: fromTheta, phi: this.rig.phi, radius: this.rig.radius, target: this.rig.target.clone() },
      to,
    };
    this.vTheta = 0; this.vPhi = 0;
    // 선택 링
    const r = RING[id];
    if (r) {
      this.ring.visible = true;
      this.ring.position.set(r[0], r[1], r[2]);
      this.ring.scale.setScalar(r[3]);
      this.ring.material.color.copy(this.ringColors[id]);
    }
  }

  focusOverview() {
    let fromTheta = this.rig.theta;
    const diff = this.home.theta - fromTheta;
    const toTheta = fromTheta + Math.atan2(Math.sin(diff), Math.cos(diff));
    this.focus = {
      t: 0, dur: 1.0,
      from: { theta: fromTheta, phi: this.rig.phi, radius: this.rig.radius, target: this.rig.target.clone() },
      to: { theta: toTheta, phi: this.home.phi, radius: this.home.radius, target: this.home.target.clone() },
    };
    this.ring.visible = false;
    this.vTheta = 0; this.vPhi = 0;
  }

  setRing(id) {
    const r = RING[id];
    if (!r) { this.ring.visible = false; return; }
    this.ring.visible = true;
    this.ring.position.set(r[0], r[1], r[2]);
    this.ring.scale.setScalar(r[3]);
    this.ring.material.color.copy(this.ringColors[id]);
  }

  /* ============ 축하 조각 ============ */
  celebrate(id) {
    const a = this.anchors[id];
    if (!a) return;
    const colors = ['#ff6b6b', '#ffd166', '#06d6a0', '#4cc9f0', '#c77dff', '#ffffff', '#ff9f1c'];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: colors[i % colors.length], toneMapped: false }));
      m.position.set(a.x + (Math.random() - 0.5) * 1.2, a.y - 0.4, a.z + (Math.random() - 0.5) * 1.2);
      this.scene.add(m);
      this.confetti.push({
        m, vx: (Math.random() - 0.5) * 4.2, vy: 3.2 + Math.random() * 3.6, vz: (Math.random() - 0.5) * 4.2,
        rx: (Math.random() - 0.5) * 9, rz: (Math.random() - 0.5) * 9, life: 0,
      });
    }
  }

  /* ============ 화면 좌표 투영 (핀 배치용) ============ */
  projectAnchor(id) {
    const a = this.anchors[id];
    if (!a) return null;
    this.tmpV.copy(a).project(this.camera);
    return {
      x: (this.tmpV.x * 0.5 + 0.5) * this.width,
      y: (-this.tmpV.y * 0.5 + 0.5) * this.height,
      behind: this.tmpV.z > 1,
    };
  }

  /* ============ 매 프레임 ============ */
  frame() {
    const raw = this.clock.getDelta();
    const dt = Math.min(0.05, raw);   // 움직이는 사물·관성
    const adt = Math.min(0.4, raw);   // 카메라·하늘 전환(느린 기기에서도 제 시간에 끝나도록)
    this.time += dt;

    if (this.phaseT < 1) {
      this.phaseT = Math.min(1, this.phaseT + adt / 1.9);
      this.applyPhase(easeInOut(this.phaseT));
    }

    // 패널을 피해 장면 중심을 부드럽게 이동
    if (Math.abs(this.shiftTargetX - this.shiftX) > 0.35 || Math.abs(this.shiftTargetY - this.shiftY) > 0.35) {
      const k = 1 - Math.exp(-dt * 9);
      this.shiftX += (this.shiftTargetX - this.shiftX) * k;
      this.shiftY += (this.shiftTargetY - this.shiftY) * k;
      this.applyViewOffset();
    }

    // 카메라
    if (this.focus) {
      const f = this.focus;
      f.t = Math.min(1, f.t + adt / f.dur);
      const e = easeInOut(f.t);
      this.rig.theta = lerp(f.from.theta, f.to.theta, e);
      this.rig.phi = lerp(f.from.phi, f.to.phi, e);
      this.rig.radius = lerp(f.from.radius, f.to.radius, e);
      this.rig.target.lerpVectors(f.from.target, f.to.target, e);
      if (f.t >= 1) this.focus = null;
    } else if (!this.dragging) {
      this.rig.theta += this.vTheta; this.rig.phi = clamp(this.rig.phi + this.vPhi, 0.32, 1.34);
      this.vTheta *= 0.92; this.vPhi *= 0.92;
      if (Math.abs(this.vTheta) < 0.0004) this.vTheta = 0;
      if (Math.abs(this.vPhi) < 0.0004) this.vPhi = 0;
      if (this.autoSpin) this.rig.theta += dt * 0.07;
    }

    const sp = Math.sin(this.rig.phi), cp = Math.cos(this.rig.phi);
    this.camera.position.set(
      this.rig.target.x + this.rig.radius * sp * Math.sin(this.rig.theta),
      this.rig.target.y + this.rig.radius * cp,
      this.rig.target.z + this.rig.radius * sp * Math.cos(this.rig.theta),
    );
    this.camera.lookAt(this.rig.target);

    // 물결
    this.waterMat.uniforms.uTime.value = this.time;

    // 선택 링 펄스
    if (this.ring.visible) {
      this.ringT += dt;
      this.ring.material.opacity = 0.6 + 0.3 * Math.sin(this.ringT * 3.2);
      const s = this.ring.scale.x;
      this.ring.rotation.z = this.time * 0.25; // 링은 x축 -90° 회전 상태 → z회전이 평면 회전
      this.ring.scale.setScalar(s);
    }

    // 구름
    for (const c of this.clouds) {
      c.g.position.x += c.speed * dt;
      if (c.g.position.x > 30) c.g.position.x = -30;
    }

    // 차
    if (this.movingCars) {
      for (const car of this.movingCars) {
        car.g.position.x += car.dir * car.speed * dt;
        if (car.dir > 0 && car.g.position.x > 21) car.g.position.x = -20;
        if (car.dir < 0 && car.g.position.x < -20) car.g.position.x = 21;
      }
    }

    // 걷는 시민
    if (this.walkers) {
      for (const w of this.walkers) {
        w.a += w.dir * w.speed * dt;
        const x = w.cx + Math.cos(w.a) * w.rx, z = w.cz + Math.sin(w.a) * w.rz;
        const dx = -Math.sin(w.a) * w.rx * w.dir, dz = Math.cos(w.a) * w.rz * w.dir;
        w.g.position.set(x, Math.abs(Math.sin(this.time * 6 + w.ph)) * 0.07, z);
        w.g.rotation.y = Math.atan2(dx, dz);
      }
    }

    // 축하 조각
    if (this.confetti.length) {
      for (let i = this.confetti.length - 1; i >= 0; i--) {
        const c = this.confetti[i];
        c.life += dt;
        c.vy -= 9.5 * dt;
        c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
        c.m.rotation.x += c.rx * dt; c.m.rotation.z += c.rz * dt;
        if (c.life > 2.0 || c.m.position.y < 0.05) {
          this.scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose();
          this.confetti.splice(i, 1);
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  }
}
