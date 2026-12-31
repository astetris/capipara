import * as THREE from 'three';

// ==========================================
// 1. 本物のカピバラ骨格ロフト定義（シームレス太首・平ら頭頂・四角丸マズル・樽型胴体）
// ==========================================
const PELVIS_SLICES = [
  { z: -0.50, cy: -0.05, rx: 0.01, ry: 0.01, box: 0.28 },
  { z: -0.45, cy: -0.04, rx: 0.20, ry: 0.19, box: 0.34 },
  { z: -0.32, cy:  0.00, rx: 0.34, ry: 0.31, box: 0.38, topFlat: 0.14, botFlat: 0.18 },
  { z: -0.12, cy:  0.03, rx: 0.39, ry: 0.36, box: 0.40, topFlat: 0.16, botFlat: 0.22 },
  { z:  0.08, cy:  0.02, rx: 0.37, ry: 0.34, box: 0.40, topFlat: 0.16, botFlat: 0.22 },
  { z:  0.22, cy:  0.01, rx: 0.29, ry: 0.27, box: 0.36 },
  { z:  0.29, cy:  0.01, rx: 0.01, ry: 0.01, box: 0.28 },
];

const SPINE_MID_SLICES = [
  { z: -0.23, cy:  0.00, rx: 0.01, ry: 0.01, box: 0.34 },
  { z: -0.16, cy:  0.01, rx: 0.33, ry: 0.31, box: 0.40 },
  { z:  0.00, cy:  0.02, rx: 0.375, ry: 0.345, box: 0.42, topFlat: 0.18, botFlat: 0.22 },
  { z:  0.16, cy:  0.015, rx: 0.335, ry: 0.315, box: 0.42 },
  { z:  0.23, cy:  0.01, rx: 0.01, ry: 0.01, box: 0.34 },
];

const CHEST_SLICES = [
  { z: -0.22, cy:  0.00, rx: 0.01, ry: 0.01, box: 0.34 },
  { z: -0.15, cy:  0.01, rx: 0.315, ry: 0.295, box: 0.40 },
  { z:  0.00, cy:  0.02, rx: 0.355, ry: 0.335, box: 0.42, topFlat: 0.18, botFlat: 0.20 },
  { z:  0.16, cy:  0.03, rx: 0.32, ry: 0.31, box: 0.44, topFlat: 0.20, botFlat: 0.18 },
  { z:  0.29, cy:  0.05, rx: 0.27, ry: 0.28, box: 0.46, topFlat: 0.22 },
  { z:  0.37, cy:  0.06, rx: 0.18, ry: 0.20, box: 0.42 },
  { z:  0.41, cy:  0.06, rx: 0.01, ry: 0.01, box: 0.34 },
];

const NECK_SLICES = [
  { z: -0.19, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.38 },
  { z: -0.12, cy: -0.01, rx: 0.26, ry: 0.26, box: 0.46 },
  { z:  0.00, cy:  0.03, rx: 0.265, ry: 0.265, box: 0.48, topFlat: 0.24 },
  { z:  0.14, cy:  0.06, rx: 0.246, ry: 0.244, box: 0.50, topFlat: 0.28 },
  { z:  0.22, cy:  0.07, rx: 0.165, ry: 0.165, box: 0.44 },
  { z:  0.25, cy:  0.07, rx: 0.01, ry: 0.01, box: 0.38 },
];

const HEAD_SLICES = [
  { z: -0.26, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.38 },
  { z: -0.21, cy: -0.01, rx: 0.215, ry: 0.215, box: 0.46 },
  { z: -0.08, cy:  0.00, rx: 0.265, ry: 0.260, box: 0.54, topFlat: 0.34, botFlat: 0.14 },
  { z:  0.08, cy:  0.00, rx: 0.268, ry: 0.264, box: 0.60, topFlat: 0.38, botFlat: 0.16 },
  { z:  0.26, cy: -0.01, rx: 0.248, ry: 0.256, box: 0.66, topFlat: 0.40, botFlat: 0.22 },
  { z:  0.45, cy: -0.02, rx: 0.224, ry: 0.244, box: 0.72, topFlat: 0.38, botFlat: 0.28 },
  { z:  0.58, cy: -0.025, rx: 0.198, ry: 0.222, box: 0.78, topFlat: 0.34, botFlat: 0.32 },
  { z:  0.63, cy: -0.025, rx: 0.145, ry: 0.168, box: 0.76 },
  { z:  0.652, cy: -0.025, rx: 0.01, ry: 0.01, box: 0.48 },
];

function evalSliceAt(slices, z) {
  if (z <= slices[0].z) return slices[0];
  const last = slices[slices.length - 1];
  if (z >= last.z) return last;
  for (let i = 0; i < slices.length - 1; i++) {
    const a = slices[i];
    const b = slices[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / Math.max(1e-6, b.z - a.z);
      return {
        z,
        cy: a.cy + (b.cy - a.cy) * t,
        rx: a.rx + (b.rx - a.rx) * t,
        ry: a.ry + (b.ry - a.ry) * t,
        box: (a.box ?? 0) + ((b.box ?? 0) - (a.box ?? 0)) * t,
        topFlat: (a.topFlat ?? 0) + ((b.topFlat ?? 0) - (a.topFlat ?? 0)) * t,
        botFlat: (a.botFlat ?? 0) + ((b.botFlat ?? 0) - (a.botFlat ?? 0)) * t,
      };
    }
  }
  return last;
}

function sampleLoftPoint(slices, z, theta) {
  const sl = evalSliceAt(slices, z);
  const ca = Math.cos(theta);
  const sa = Math.sin(theta);
  const p = 1 - (sl.box ?? 0) * 0.44;
  let lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * sl.rx;
  let ly = Math.sign(sa) * Math.pow(Math.abs(sa), p) * sl.ry;

  if (ly > 0 && sl.topFlat > 0) {
    const th = sl.ry * (1 - sl.topFlat);
    if (ly > th) ly = th + (ly - th) * 0.24;
  }
  if (ly < 0 && sl.botFlat > 0) {
    const th = -sl.ry * (1 - sl.botFlat);
    if (ly < th) ly = th + (ly - th) * 0.28;
  }
  return new THREE.Vector3(lx, sl.cy + ly, z);
}

function sampleLoftSurface(slices, z, theta, offset = 0.011) {
  const p = sampleLoftPoint(slices, z, theta);
  const epsT = 0.015;
  const epsZ = 0.01;
  const dTheta = sampleLoftPoint(slices, z, theta + epsT).sub(sampleLoftPoint(slices, z, theta - epsT));
  const dZ = sampleLoftPoint(slices, z + epsZ, theta).sub(sampleLoftPoint(slices, z - epsZ, theta));
  const normal = new THREE.Vector3().crossVectors(dTheta, dZ).normalize();

  const sl = evalSliceAt(slices, z);
  const outward = new THREE.Vector3(p.x, p.y - sl.cy, 0);
  if (normal.dot(outward) < 0) normal.negate();

  return {
    pos: p.clone().addScaledVector(normal, offset),
    normal,
  };
}

function findFrontSurfaceZ(slices, x, y, offset = 0.006) {
  let lo = 0.48;
  let hi = slices[slices.length - 1].z;
  for (let iter = 0; iter < 16; iter++) {
    const mid = (lo + hi) * 0.5;
    const sl = evalSliceAt(slices, mid);
    const dy = y - sl.cy;
    const theta = Math.atan2(dy / Math.max(1e-4, sl.ry), x / Math.max(1e-4, sl.rx));
    const sp = sampleLoftPoint(slices, mid, theta);
    const rSurf = Math.hypot(sp.x, sp.y - sl.cy);
    const rWant = Math.hypot(x, dy);
    if (rSurf >= rWant) lo = mid;
    else hi = mid;
  }
  return lo + offset;
}

function createLoftGeometry(slices, radialSegs = 44) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s < slices.length; s++) {
    const sl = slices[s];
    const v = s / (slices.length - 1);
    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs;
      const theta = u * Math.PI * 2;
      const p = sampleLoftPoint(slices, sl.z, theta);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let s = 0; s < slices.length - 1; s++) {
    for (let r = 0; r < radialSegs; r++) {
      const a = s * stride + r;
      const b = (s + 1) * stride + r;
      const c = s * stride + (r + 1);
      const d = (s + 1) * stride + (r + 1);
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ==========================================
// 2. 超高精細 1024px リアル毛流れカラー + Sobelノーマルマップ + 虹彩テクスチャ
// ==========================================
function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let sharedFurNormalMap = null;
function getSharedFurNormalMap() {
  if (sharedFurNormalMap) return sharedFurNormalMap;
  const W = 512;
  const H = 512;
  const hc = document.createElement('canvas');
  hc.width = W;
  hc.height = H;
  const hctx = hc.getContext('2d');
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, W, H);

  const rand = seededRand(7771);
  hctx.lineCap = 'round';
  // 細長く整った毛筋のハイトマップ（ブツブツなし・滑らかな流れ）
  for (let i = 0; i < 11000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 14 + rand() * 28;
    const drift = (rand() - 0.5) * 3.0;
    const shade = rand() > 0.45 ? 168 + Math.floor(rand() * 55) : 72 + Math.floor(rand() * 40);
    hctx.strokeStyle = `rgba(${shade},${shade},${shade},0.22)`;
    hctx.lineWidth = 0.8 + rand() * 1.1;
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x + drift, y + len);
    hctx.stroke();
  }

  // Sobel法線変換でリアルな3D毛流れノーマルマップを生成
  const srcData = hctx.getImageData(0, 0, W, H).data;
  const nc = document.createElement('canvas');
  nc.width = W;
  nc.height = H;
  const nctx = nc.getContext('2d');
  const nImg = nctx.createImageData(W, H);
  const nd = nImg.data;
  const strength = 2.1;

  for (let y = 0; y < H; y++) {
    const ym = (y - 1 + H) % H;
    const yp = (y + 1) % H;
    for (let x = 0; x < W; x++) {
      const xm = (x - 1 + W) % W;
      const xp = (x + 1) % W;
      const lum = (xx, yy) => srcData[(yy * W + xx) * 4] / 255.0;
      const dx = (lum(xp, ym) + 2 * lum(xp, y) + lum(xp, yp)) - (lum(xm, ym) + 2 * lum(xm, y) + lum(xm, yp));
      const dy = (lum(xm, yp) + 2 * lum(x, yp) + lum(xp, yp)) - (lum(xm, ym) + 2 * lum(x, ym) + lum(xp, ym));
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * W + x) * 4;
      nd[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);

  const tex = new THREE.CanvasTexture(nc);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  sharedFurNormalMap = tex;
  return tex;
}

let sharedRealisticEyeTex = null;
function getRealisticEyeTexture() {
  if (sharedRealisticEyeTex) return sharedRealisticEyeTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // 深みのある温かいダークブラウン虹彩
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 10, S * 0.5, S * 0.5, S * 0.48);
  g.addColorStop(0.00, '#090503');
  g.addColorStop(0.42, '#170c06');
  g.addColorStop(0.72, '#3d2211');
  g.addColorStop(0.90, '#221208');
  g.addColorStop(1.00, '#120804');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // 優しい光の映り込み（キャッチライト2点）
  ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
  ctx.beginPath();
  ctx.ellipse(S * 0.39, S * 0.37, 22, 15, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 248, 236, 0.45)';
  ctx.beginPath();
  ctx.arc(S * 0.62, S * 0.61, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedRealisticEyeTex = tex;
  return tex;
}

const coatPackCache = new Map();
function getUltraFurCoatPack(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (coatPackCache.has(key)) return coatPackCache.get(key);

  const W = 512;
  const H = 1024;
  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#B58050');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#DFC09B');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#61402A');
  const darkUnder = bodyCol.clone().multiplyScalar(0.76);
  const goldTip = bodyCol.clone().lerp(new THREE.Color('#F7E2C2'), 0.42);
  const sheenColor = bodyCol.clone().lerp(new THREE.Color('#FFF2DE'), 0.52);

  const toRgba = (c, a) =>
    `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;

  const bc = document.createElement('canvas');
  bc.width = W;
  bc.height = H;
  const bctx = bc.getContext('2d');

  // 背中(u=0.25)は少し濃く、お腹(u=0.75)は柔らかいナチュラル陰影
  const bg = bctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0.00, '#' + bodyCol.getHexString());
  bg.addColorStop(0.25, '#' + bodyCol.clone().multiplyScalar(0.84).getHexString());
  bg.addColorStop(0.50, '#' + bodyCol.getHexString());
  bg.addColorStop(0.75, '#' + bellyCol.getHexString());
  bg.addColorStop(1.00, '#' + bodyCol.getHexString());
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, W, H);

  // 22,000本の繊細な多層毛並みストローク（アンダーコート＋本毛＋黄金差し毛）
  const rand = seededRand(key.split('').reduce((s, ch) => s * 31 + ch.charCodeAt(0), 29));
  bctx.lineCap = 'round';
  for (let i = 0; i < 22000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 14 + rand() * 30;
    const dx = (rand() - 0.5) * 4.2;
    const r = rand();
    if (r < 0.36) {
      bctx.strokeStyle = toRgba(darkUnder, 0.22);
      bctx.lineWidth = 0.8 + rand() * 1.1;
    } else if (r < 0.74) {
      bctx.strokeStyle = toRgba(bodyCol, 0.26);
      bctx.lineWidth = 0.75 + rand() * 1.0;
    } else {
      bctx.strokeStyle = toRgba(goldTip, 0.20);
      bctx.lineWidth = 0.65 + rand() * 0.9;
    }
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + dx, y + len);
    bctx.stroke();
  }

  // 頭部用テクスチャ（鼻先のベルベット濃色＋鼻筋の自然な陰影）
  const hc = document.createElement('canvas');
  hc.width = W;
  hc.height = H;
  const hctx = hc.getContext('2d');
  hctx.drawImage(bc, 0, 0);

  const sGrad = hctx.createLinearGradient(0, 0, 0, H * 0.35);
  sGrad.addColorStop(0.00, toRgba(snoutCol, 0.82));
  sGrad.addColorStop(0.32, toRgba(snoutCol, 0.50));
  sGrad.addColorStop(0.72, toRgba(snoutCol, 0.14));
  sGrad.addColorStop(1.00, toRgba(snoutCol, 0.00));
  hctx.fillStyle = sGrad;
  hctx.fillRect(0, 0, W, H * 0.35);

  const bridgeGrad = hctx.createRadialGradient(W * 0.25, H * 0.16, 8, W * 0.25, H * 0.20, W * 0.17);
  bridgeGrad.addColorStop(0.0, toRgba(snoutCol, 0.42));
  bridgeGrad.addColorStop(1.0, toRgba(snoutCol, 0.0));
  hctx.fillStyle = bridgeGrad;
  hctx.fillRect(0, 0, W, H * 0.45);

  const bodyMap = new THREE.CanvasTexture(bc);
  bodyMap.colorSpace = THREE.SRGBColorSpace;
  bodyMap.wrapS = THREE.RepeatWrapping;
  bodyMap.wrapT = THREE.ClampToEdgeWrapping;
  bodyMap.anisotropy = 4;

  const headMap = new THREE.CanvasTexture(hc);
  headMap.colorSpace = THREE.SRGBColorSpace;
  headMap.wrapS = THREE.RepeatWrapping;
  headMap.wrapT = THREE.ClampToEdgeWrapping;
  headMap.anisotropy = 4;

  const pack = { bodyMap, headMap, normalMap: getSharedFurNormalMap(), sheenColor };
  coatPackCache.set(key, pack);
  return pack;
}

const SHARED_PELVIS_GEO = createLoftGeometry(PELVIS_SLICES, 44);
const SHARED_SPINE_MID_GEO = createLoftGeometry(SPINE_MID_SLICES, 40);
const SHARED_CHEST_GEO = createLoftGeometry(CHEST_SLICES, 44);
const SHARED_NECK_GEO = createLoftGeometry(NECK_SLICES, 36);
const SHARED_HEAD_GEO = createLoftGeometry(HEAD_SLICES, 44);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.084, 18, 14);
const SHARED_EYE_BALL_GEO = new THREE.SphereGeometry(0.044, 22, 18);
const SHARED_EYE_LID_GEO = new THREE.SphereGeometry(0.049, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const coatPack = getUltraFurCoatPack(coatInfo);

    // 物理ファーシェーダー（MeshPhysicalMaterial + sheen で輪郭が本物の毛みたいにふわっと光る！）
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      map: coatPack.bodyMap,
      normalMap: coatPack.normalMap,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughness: 0.90,
      metalness: 0.0,
      sheen: 0.95,
      sheenRoughness: 0.62,
      sheenColor: coatPack.sheenColor,
      envMapIntensity: 0.72,
    });
    this.headMat = new THREE.MeshPhysicalMaterial({
      map: coatPack.headMap,
      normalMap: coatPack.normalMap,
      normalScale: new THREE.Vector2(0.70, 0.70),
      roughness: 0.89,
      metalness: 0.0,
      sheen: 0.92,
      sheenRoughness: 0.60,
      sheenColor: coatPack.sheenColor,
      envMapIntensity: 0.74,
    });
    this.legUpperMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.14),
      normalMap: coatPack.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.91,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: coatPack.sheenColor,
    });
    this.legLowerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.44),
      normalMap: coatPack.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.88,
      sheen: 0.65,
      sheenRoughness: 0.7,
      sheenColor: coatPack.sheenColor,
    });
    this.pawTipMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#23150C'), 0.28),
      roughness: 0.78,
      clearcoat: 0.18,
    });
    this.nailMat = new THREE.MeshStandardMaterial({
      color: 0x22150d,
      roughness: 0.42,
      metalness: 0.06,
    });
    this.tailMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18),
      normalMap: coatPack.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.92,
      sheen: 0.9,
      sheenRoughness: 0.6,
      sheenColor: coatPack.sheenColor,
    });
    this.earOuterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.35),
      roughness: 0.90,
      sheen: 0.8,
      sheenColor: coatPack.sheenColor,
    });
    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#C48578'), 0.25),
      roughness: 0.92,
    });
    this.eyelidMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.25),
      normalMap: coatPack.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.88,
      sheen: 0.85,
      sheenColor: coatPack.sheenColor,
    });
    // しっとり濡れた鼻孔・口元のディテール
    this.lineMat = new THREE.MeshPhysicalMaterial({
      color: 0x24130a,
      roughness: 0.34,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    });
    // 濡れて潤んだ本物品質の3D眼球（clearcoat: 1.0 で空と光を綺麗に映す！）
    this.eyeGlossMat = new THREE.MeshPhysicalMaterial({
      map: getRealisticEyeTexture(),
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
    });
    this.cheekMat = new THREE.MeshBasicMaterial({
      color: 0xf09388,
      transparent: true,
      opacity: 0.16,
    });

    // ==========================================
    // 全身28関節・超リアルCGカピバラ骨格
    // ==========================================
    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.set(0, 0.48, -0.22);
    this.rig.add(this.pelvisGroup);

    const rumpMesh = new THREE.Mesh(SHARED_PELVIS_GEO, this.bodyMat);
    rumpMesh.castShadow = true;
    rumpMesh.receiveShadow = true;
    rumpMesh.userData.capyId = capyData.id;
    this.pelvisGroup.add(rumpMesh);
    this.bodyMesh = rumpMesh;

    // 2段しっぽ
    this.tailRoot = new THREE.Group();
    this.tailRoot.position.set(0, -0.05, -0.45);
    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.054, 14, 12), this.tailMat);
    tailBase.scale.set(0.95, 0.85, 1.15);
    tailBase.castShadow = true;
    tailBase.userData.capyId = capyData.id;
    this.tailRoot.add(tailBase);

    this.tailTip = new THREE.Group();
    this.tailTip.position.set(0, 0.006, -0.042);
    const tailTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.040, 12, 10), this.tailMat);
    tailTipMesh.scale.set(0.92, 0.85, 1.18);
    tailTipMesh.position.set(0, 0.004, -0.018);
    tailTipMesh.castShadow = true;
    this.tailTip.add(tailTipMesh);
    this.tailRoot.add(this.tailTip);
    this.pelvisGroup.add(this.tailRoot);

    // 背骨中間・お腹関節
    this.spineMidGroup = new THREE.Group();
    this.spineMidGroup.position.set(0, 0.00, 0.16);
    this.pelvisGroup.add(this.spineMidGroup);

    const spineMidMesh = new THREE.Mesh(SHARED_SPINE_MID_GEO, this.bodyMat);
    spineMidMesh.castShadow = true;
    spineMidMesh.receiveShadow = true;
    spineMidMesh.userData.capyId = capyData.id;
    this.spineMidGroup.add(spineMidMesh);

    // 胸・肩関節
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, -0.01, 0.18);
    this.spineMidGroup.add(this.chestGroup);

    const chestMesh = new THREE.Mesh(SHARED_CHEST_GEO, this.bodyMat);
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    chestMesh.userData.capyId = capyData.id;
    this.chestGroup.add(chestMesh);

    // 首2段（下部首 -> 上部首 -> 頭）
    this.neckLowerGroup = new THREE.Group();
    this.neckLowerGroup.position.set(0, 0.07, 0.22);
    this.chestGroup.add(this.neckLowerGroup);

    const neckMesh = new THREE.Mesh(SHARED_NECK_GEO, this.bodyMat);
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    neckMesh.userData.capyId = capyData.id;
    this.neckLowerGroup.add(neckMesh);

    this.neckUpperGroup = new THREE.Group();
    this.neckUpperGroup.position.set(0, 0.07, 0.08);
    this.neckLowerGroup.add(this.neckUpperGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.06, 0.06);
    this.neckUpperGroup.add(this.headGroup);

    this.headMesh = new THREE.Mesh(SHARED_HEAD_GEO, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    this._buildUltraFaceParts();

    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.196, 0.05);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 4本足×4関節
    this.frontLegs = [
      this._createArticulatedLeg(-1, true, capyData.id),
      this._createArticulatedLeg( 1, true, capyData.id),
    ];
    this.backLegs = [
      this._createArticulatedLeg(-1, false, capyData.id),
      this._createArticulatedLeg( 1, false, capyData.id),
    ];

    // 選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.74, 0.82, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffd26e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.024;
    this.root.add(this.selectRing);

    // アニメーション＆行動ステート
    this.time = Math.random() * 12;
    this.walkPhase = Math.random() * 6;
    this.walkBlend = 0;
    this.blinkTimer = 3.2 + Math.random() * 4.4;
    this.isBlinking = false;
    this.lidClose = 0.18;
    this.earWiggle = 0;
    this.tailWagBoost = 0;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;
    this.manualPostureTimer = 0;

    this.headLookTimer = 2.4 + Math.random() * 3.2;
    this.headTargetYaw = 0;
    this.headTargetTilt = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;
    this.stretchBlend = 0;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.84;
    this.inBath = false;
    this.autoBath = false;
    this.bathCancelRequested = false;
    this.pendingMoveAfterBath = null;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  _createArticulatedLeg(side, isFront, capyId) {
    const upperPivot = new THREE.Group();
    if (isFront) {
      upperPivot.position.set(side * 0.22, -0.13, 0.12);
      this.chestGroup.add(upperPivot);
    } else {
      upperPivot.position.set(side * 0.24, -0.10, -0.15);
      this.pelvisGroup.add(upperPivot);
    }

    const hipJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.108 : 0.140, 16, 14),
      this.legUpperMat
    );
    hipJoint.scale.set(0.84, 1.08, 1.15);
    hipJoint.castShadow = true;
    hipJoint.userData.capyId = capyId;
    upperPivot.add(hipJoint);

    const upperLen = isFront ? 0.15 : 0.175;
    const upperMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.082 : 0.096, upperLen * 0.65, 8, 14),
      this.legUpperMat
    );
    upperMesh.position.set(0, -upperLen * 0.52, 0);
    upperMesh.castShadow = true;
    upperMesh.userData.capyId = capyId;
    upperPivot.add(upperMesh);

    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -upperLen, 0);
    upperPivot.add(lowerPivot);

    const kneeJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.072 : 0.078, 12, 10),
      this.legLowerMat
    );
    lowerPivot.add(kneeJoint);

    const lowerLen = isFront ? 0.14 : 0.15;
    const lowerMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.066 : 0.070, lowerLen * 0.68, 8, 14),
      this.legLowerMat
    );
    lowerMesh.position.set(0, -lowerLen * 0.52, 0);
    lowerMesh.castShadow = true;
    lowerMesh.userData.capyId = capyId;
    lowerPivot.add(lowerMesh);

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -lowerLen, 0.008);
    lowerPivot.add(anklePivot);

    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), this.pawTipMat);
    heel.scale.set(0.95, 0.52, 1.05);
    heel.position.set(0, -0.018, 0.006);
    anklePivot.add(heel);

    const pawPivot = new THREE.Group();
    pawPivot.position.set(0, -0.022, 0.042);
    anklePivot.add(pawPivot);

    const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), this.pawTipMat);
    pawPad.scale.set(0.98, 0.44, 1.2);
    pawPad.position.set(0, 0, 0.015);
    pawPad.castShadow = true;
    pawPivot.add(pawPad);

    // 前4指・後3指 + リアルな小さな蹄状爪
    const toes = isFront ? [-0.042, -0.014, 0.014, 0.042] : [-0.035, 0, 0.035];
    toes.forEach((tx) => {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), this.pawTipMat);
      toe.scale.set(0.88, 0.65, 1.35);
      toe.position.set(tx, -0.006, 0.068);
      pawPivot.add(toe);

      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), this.nailMat);
      nail.scale.set(0.8, 0.6, 1.35);
      nail.position.set(tx, -0.010, 0.094);
      pawPivot.add(nail);
    });

    return { upperPivot, lowerPivot, anklePivot, pawPivot, side, isFront };
  }

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.205, 0.200, -0.09);
    g.rotation.z = side * -0.22;
    g.rotation.y = side * 0.44;
    g.rotation.x = -0.08;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.earOuterMat);
    outer.scale.set(0.88, 0.96, 0.36);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.54, 0.60, 0.20);
    inner.position.set(0, -0.005, 0.019);
    g.add(inner);
    return g;
  }

  _buildUltraFaceParts() {
    this.upperLids = [];
    this.lowerLids = [];

    // 潤みクリアコート立体3D眼球 + 滑らかに動く上下まぶた（高配置カピバラ瞳）
    [-1, 1].forEach((side) => {
      const eyeTheta = side === 1 ? 0.46 : Math.PI - 0.46;
      const eyeSurf = sampleLoftSurface(HEAD_SLICES, 0.11, eyeTheta, 0.003);
      const lookTarget = eyeSurf.pos.clone().add(eyeSurf.normal);

      const socket = new THREE.Group();
      socket.position.copy(eyeSurf.pos);
      socket.lookAt(lookTarget);

      // 目の周りの自然な暗色アイリム（くっきり優しい瞳にする）
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 8, 22), this.lineMat);
      rim.scale.set(1.16, 0.86, 0.7);
      rim.position.z = 0.004;
      socket.add(rim);

      // 潤んだダークブラウン立体眼球
      const ball = new THREE.Mesh(SHARED_EYE_BALL_GEO, this.eyeGlossMat);
      ball.scale.set(1.12, 0.88, 0.72);
      ball.rotation.y = -Math.PI / 2;
      socket.add(ball);

      // 上まぶた（滑らかに開閉してリアルなまばたき＆うっとり顔を作る！）
      const upLid = new THREE.Mesh(SHARED_EYE_LID_GEO, this.eyelidMat);
      upLid.scale.set(1.15, 0.92, 0.76);
      upLid.rotation.x = -0.82;
      socket.add(upLid);
      this.upperLids.push(upLid);

      // 下まぶた（ごきげん・うっとり時に少し上がって優しい笑顔に！）
      const lowLid = new THREE.Mesh(SHARED_EYE_LID_GEO, this.eyelidMat);
      lowLid.scale.set(1.14, 0.92, 0.76);
      lowLid.rotation.z = Math.PI;
      lowLid.rotation.x = -0.95;
      socket.add(lowLid);
      this.lowerLids.push(lowLid);

      this.headGroup.add(socket);

      // ほんのり温もり頬
      const cheekTheta = side === 1 ? -0.14 : Math.PI + 0.14;
      const cheekSurf = sampleLoftSurface(HEAD_SLICES, 0.18, cheekTheta, 0.004);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.050, 14, 10), this.cheekMat);
      cheek.scale.set(1.22, 0.68, 0.18);
      cheek.position.copy(cheekSurf.pos);
      cheek.lookAt(cheekSurf.pos.clone().add(cheekSurf.normal));
      this.headGroup.add(cheek);
    });

    // クンクン動く鼻先関節（鼻孔・人中・穏やかな口元・繊細ヒゲ左右5本）
    this.noseTipGroup = new THREE.Group();
    this.headGroup.add(this.noseTipGroup);

    [-1, 1].forEach((side) => {
      const nx = side * 0.084;
      const ny = 0.048;
      const nz = findFrontSurfaceZ(HEAD_SLICES, nx, ny, 0.005);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.023, 12, 10), this.lineMat);
      nostril.scale.set(1.30, 0.58, 0.42);
      nostril.position.set(nx, ny, nz);
      nostril.rotation.z = side * -0.36;
      nostril.rotation.y = side * 0.26;
      this.noseTipGroup.add(nostril);
    });

    const phY = -0.024;
    const phZ = findFrontSurfaceZ(HEAD_SLICES, 0, phY, 0.004);
    const philtrum = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.084, 6, 8), this.lineMat);
    philtrum.position.set(0, phY, phZ);
    this.noseTipGroup.add(philtrum);

    const smileArcGeo = new THREE.TorusGeometry(0.036, 0.0075, 8, 14, Math.PI * 0.85);
    [-1, 1].forEach((side) => {
      const mx = side * 0.034;
      const my = -0.068;
      const mz = findFrontSurfaceZ(HEAD_SLICES, mx, my, 0.004);
      const m = new THREE.Mesh(smileArcGeo, this.lineMat);
      m.position.set(mx, my, mz);
      m.rotation.z = Math.PI + 0.24;
      this.noseTipGroup.add(m);
    });

    // 繊細なリアルヒゲ（左右5本ずつ）
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: 0x352115,
      transparent: true,
      opacity: 0.45,
    });
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 5; i++) {
        const wz = 0.49 + i * 0.018;
        const wTheta = side === 1 ? -0.10 - i * 0.065 : Math.PI + 0.10 + i * 0.065;
        const ws = sampleLoftSurface(HEAD_SLICES, wz, wTheta, -0.004);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0006, 0.14 + (i % 2) * 0.03, 4), whiskerMat);
        w.position.copy(ws.pos).add(new THREE.Vector3(side * 0.058, -0.005 * i, -0.01));
        w.rotation.z = side * (Math.PI * 0.48 + (i - 2) * 0.065);
        w.rotation.y = side * -0.24;
        this.noseTipGroup.add(w);
      }
    });

    // 独立下顎関節
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.138, 0.34);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), this.headMat);
    jawMesh.scale.set(1.12, 0.46, 1.50);
    jawMesh.position.set(0, -0.018, 0.08);
    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xde7d7d, roughness: 0.6 })
    );
    tongue.scale.set(1.0, 0.42, 0.85);
    tongue.position.set(0, 0.014, 0.18);
    this.jawGroup.add(jawMesh, tongue);
    this.headGroup.add(this.jawGroup);
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.58 : 0.0;
  }

  triggerHop(strength = 0.22) {
    if (this.inBath || this.autoBath) return;
    this.hopVel = Math.max(this.hopVel, strength * 13.5);
    this.squishVel = -0.18;
    this.earWiggle = 0.95;
    this.tailWagBoost = 1.6;
  }

  triggerSquish(strength = 0.2) {
    this.squishVel = strength;
    this.petBlissTimer = 2.6;
    this.earWiggle = 1.0;
    this.tailWagBoost = 2.6;
    if (!this.inBath && !this.autoBath && !this.sleeping && this.posture === 'stand') {
      this.hopVel = Math.max(this.hopVel, 2.2);
    }
  }

  triggerShake() {
    this.shakeTimer = 0.8;
    this.earWiggle = 1.0;
    this.tailWagBoost = 1.5;
  }

  setPosture(mode, force = false) {
    if (!force && this.manualPostureTimer > 0) return;
    this.posture = mode;
    if (mode !== 'stand') this.hasTarget = false;
    if (force) {
      this.manualPostureTimer = mode === 'stand' ? 0 : 22;
      this.earWiggle = 0.8;
      this.tailWagBoost = 1.5;
    }
  }

  cycleManualPosture() {
    const order = ['sit', 'lie', 'stretch', 'stand'];
    const idx = order.indexOf(this.posture);
    const next = order[(idx + 1) % order.length];
    this.setPosture(next, true);
    return next;
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.78, young: 0.92, adult: 1.05, master: 1.15 };
    this.baseScale = scaleMap[capyData.stage] || 0.92;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const pack = getUltraFurCoatPack(coatInfo);
      this.bodyMat.map = pack.bodyMap;
      this.bodyMat.sheenColor = pack.sheenColor;
      this.bodyMat.needsUpdate = true;
      this.headMat.map = pack.headMap;
      this.headMat.sheenColor = pack.sheenColor;
      this.headMat.needsUpdate = true;
      this.legUpperMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.14);
      this.legUpperMat.sheenColor = pack.sheenColor;
      this.legLowerMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.44);
      this.legLowerMat.sheenColor = pack.sheenColor;
      this.pawTipMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#23150C'), 0.28);
      this.tailMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18);
      this.tailMat.sheenColor = pack.sheenColor;
      this.earOuterMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.35);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#C48578'), 0.25);
      this.eyelidMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.25);
      this.eyelidMat.sheenColor = pack.sheenColor;
    }

    if (capyData.accessoryId !== this.currentAccessoryId) {
      this.setAccessory(capyData.accessoryId || 'none');
    }

    this.inBath = !!capyData.inBath;
    this.sleeping = !!capyData.sleeping;

    const now = Date.now();
    let expr = 'normal';
    if (capyData.expressionUntil && now < capyData.expressionUntil) {
      expr = capyData.expression;
    } else if (this.sleeping) {
      expr = 'sleep';
    } else if (this.inBath || this.autoBath) {
      expr = 'blissful';
    } else if (this.posture === 'stretch') {
      expr = 'blissful';
    } else if (this.posture === 'graze') {
      expr = 'munch';
    } else if (capyData.bond >= 75 && capyData.hunger > 60) {
      expr = 'happy';
    }
    this.currentExpression = expr;
  }

  setAccessory(accId) {
    this.currentAccessoryId = accId;
    while (this.accessoryMount.children.length > 0) {
      this.accessoryMount.remove(this.accessoryMount.children[0]);
    }
    if (accId === 'none') return;

    const addYuzu = (yOffset = 0.085, scale = 1.0) => {
      const yg = new THREE.Group();
      yg.position.set(0, yOffset, 0);
      yg.scale.setScalar(scale);

      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 22, 18),
        new THREE.MeshPhysicalMaterial({ color: 0xf7b829, roughness: 0.44, clearcoat: 0.35, clearcoatRoughness: 0.3 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.014, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.11, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 12, 10),
        new THREE.MeshPhysicalMaterial({ color: 0x5ba349, roughness: 0.55, clearcoat: 0.25 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.052, 0.104, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.05, 0.25),
        new THREE.MeshPhysicalMaterial({ color: 0xfffcf5, roughness: 0.95, sheen: 0.8 })
      );
      towel.position.set(0, 0.024, 0);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.132, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.09, 0.92));
      this.accessoryMount.add(addYuzu(0.26, 0.7));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.1;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.215, 22, 16),
        new THREE.MeshPhysicalMaterial({ color: 0x633d28, roughness: 0.88, sheen: 0.75 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.055, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.168, 0.025, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf7e4c8, roughness: 0.88 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.01, -0.02);
      hatGroup.add(band);
      this.accessoryMount.add(hatGroup);
    } else if (accId === 'flower_crown') {
      const ring = new THREE.Group();
      const flowerColors = [0x7cc4fa, 0xa2dcff, 0x62b0f0];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = new THREE.Group();
        fl.position.set(Math.cos(ang) * 0.185, 0.02, Math.sin(ang) * 0.17);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.046, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.72 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.017, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.015;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      const dg = new THREE.Group();
      const duckMat = new THREE.MeshPhysicalMaterial({ color: 0xffd84d, roughness: 0.28, clearcoat: 0.65 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), duckMat);
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.075, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), duckMat);
      head.position.set(0, 0.158, 0.056);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.056, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.4 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.148, 0.122);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.21, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.82 }));
      stem.position.set(0, 0.092, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshPhysicalMaterial({ color: 0x5ba349, roughness: 0.6, clearcoat: 0.25, side: THREE.DoubleSide }));
      leaf.position.set(0, 0.108, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.22, metalness: 0.72 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.095, 16), goldMat);
      base.position.y = 0.055;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.112, 0.125, Math.sin(a) * 0.112);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.84, force = false) {
    if (!force && this.manualPostureTimer > 0) return;
    if (this.autoBath) {
      if (force) {
        this.manualPostureTimer = 0;
        this.pendingMoveAfterBath = { x, z, speed };
        this.bathCancelRequested = true;
      }
      return;
    }
    if (force) this.manualPostureTimer = 0;
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  _lerpLeg(leg, uX, lX, aX, pX, k) {
    leg.upperPivot.rotation.x += (uX - leg.upperPivot.rotation.x) * k;
    leg.lowerPivot.rotation.x += (lX - leg.lowerPivot.rotation.x) * k;
    leg.anklePivot.rotation.x += (aX - leg.anklePivot.rotation.x) * k;
    leg.pawPivot.rotation.x += (pX - leg.pawPivot.rotation.x) * k;
  }

  update(dt) {
    this.time += dt;
    const k = Math.min(1, dt * 7.2);
    const bathing = this.inBath || this.autoBath;

    if (this.manualPostureTimer > 0) {
      this.manualPostureTimer = Math.max(0, this.manualPostureTimer - dt);
    }

    // 1. リアル立体まぶたの滑らか開閉（通常=穏やか半開き / ごきげん=笑顔細め / 入浴・睡眠・まばたき=優しく閉じる）
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.16 : 3.2 + Math.random() * 4.6;
    }
    if (this.petBlissTimer > 0) this.petBlissTimer = Math.max(0, this.petBlissTimer - dt);
    if (this.tailWagBoost > 0) this.tailWagBoost = Math.max(0, this.tailWagBoost - dt);

    const wantClosed =
      this.sleeping ||
      bathing ||
      this.posture === 'stretch' ||
      this.currentExpression === 'blissful' ||
      this.currentExpression === 'sleep' ||
      this.isBlinking;

    const isHappy = this.petBlissTimer > 0 || this.currentExpression === 'happy' || this.currentExpression === 'sparkle';
    const targetClose = wantClosed ? 1.0 : isHappy ? 0.45 : 0.22;
    this.lidClose += (targetClose - this.lidClose) * Math.min(1, dt * 14);

    // 上まぶた＆下まぶたの角度更新
    const upAngle = -1.04 + this.lidClose * 1.08;
    const lowAngle = isHappy || wantClosed ? -0.42 : -1.05 + this.lidClose * 0.55;
    for (let i = 0; i < this.upperLids.length; i++) {
      this.upperLids[i].rotation.x = upAngle;
      this.lowerLids[i].rotation.x = lowAngle;
    }

    // クンクン鼻先ピクピク
    const sniffAmp = this.sleeping ? 0.002 : (this.posture === 'graze' ? 0.012 : 0.006);
    this.noseTipGroup.position.y = Math.sin(this.time * 4.8) * sniffAmp;
    this.noseTipGroup.rotation.x = Math.sin(this.time * 4.8) * sniffAmp * 2.5;

    const isChewing = this.posture === 'graze' || this.currentExpression === 'munch';
    if (isChewing) {
      this.jawGroup.rotation.x = (Math.sin(this.time * 10.0) * 0.5 + 0.5) * 0.28;
    } else {
      this.jawGroup.rotation.x *= 0.85;
    }

    // 2. ホップ＆弾力
    if (this.hopY > 0 || this.hopVel !== 0) {
      this.hopVel -= 14.5 * dt;
      this.hopY += this.hopVel * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopVel = 0;
        this.squishVel = 0.18;
      }
    }
    const force = -125 * this.squishAmount - 12 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    // 3. 移動
    this.isMoving = false;
    if (this.hasTarget && !bathing && !this.sleeping) {
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        this.isMoving = true;
        const step = Math.min(dist, this.moveSpeed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;

        const targetAngle = Math.atan2(dx, dz);
        let diff = targetAngle - this.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.root.rotation.y += diff * Math.min(1, dt * 5.0);
      } else {
        this.hasTarget = false;
      }
    }

    this.walkBlend += ((this.isMoving ? 1 : 0) - this.walkBlend) * Math.min(1, dt * 10);
    if (this.walkBlend > 0.01) {
      this.walkPhase += dt * (this.moveSpeed > 1.0 ? 11.8 : 8.8);
    }

    // 4. キョロキョロ＆首傾げ
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 2.4 + Math.random() * 3.4;
      this.headTargetYaw = (Math.random() - 0.5) * 0.44;
      this.headTargetTilt = (Math.random() - 0.5) * 0.16;
    }

    // 5. 全身28関節ポーズブレンド
    const wantSit = !this.isMoving && !bathing && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !bathing && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    const wantStretch = !this.isMoving && !bathing && !this.sleeping && this.posture === 'stretch' ? 1 : 0;

    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 3.8);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.4);
    this.stretchBlend += (wantStretch - this.stretchBlend) * Math.min(1, dt * 3.2);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.3 : 1.9)) * 0.016;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.22);
    this.rig.scale.set(
      (1 + this.squishAmount * 0.28 - hopStretch * 0.24 - breathe * 0.2) * sc,
      (1 - this.squishAmount * 0.32 + hopStretch * 0.28 + breathe) * sc,
      (1 + this.squishAmount * 0.22 - breathe * 0.14 + this.stretchBlend * 0.07) * sc
    );

    let spineMidPitch = 0;
    let spineMidYaw = 0;
    let chestPitch = 0;
    let chestYaw = 0;
    let neckLowPitch = 0;
    let neckUpPitch = 0;
    let headPitch = 0;
    let headYaw = this.headTargetYaw;
    let headRoll = this.headTargetTilt;

    const restBackU = 0.20;
    const restBackL = -0.36;
    const restBackA = 0.16;

    this.selectRing.position.y = bathing ? 0.675 : 0.024;

    if (bathing) {
      const bathFloatY = 0.68 - 0.50 * sc;
      const targetBathY = bathFloatY + Math.sin(this.time * 1.25) * 0.022;
      this.rig.position.y += (targetBathY - this.rig.position.y) * Math.min(1, dt * 8);
      this.pelvisGroup.rotation.set(0, 0, Math.sin(this.time * 0.75) * 0.022);
      spineMidPitch = -0.04;
      chestPitch = -0.04;
      neckLowPitch = -0.06;
      neckUpPitch = -0.05;
      headPitch = -0.06 + Math.sin(this.time * 0.85) * 0.025;
      headYaw = Math.sin(this.time * 0.45) * 0.08;
      headRoll = 0;
      this.frontLegs.forEach((l) => this._lerpLeg(l, -0.55, 1.05, -0.35, 0.1, k));
      this.backLegs.forEach((l) => this._lerpLeg(l, 0.75, -1.25, 0.45, -0.1, k));
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.042 + this.hopY;
      this.pelvisGroup.rotation.set(0, w * 0.055, w * 0.034);
      spineMidYaw = -w * 0.045;
      chestYaw = -w * 0.055;
      chestPitch = 0.02 + Math.sin(this.walkPhase * 2) * 0.02;
      neckLowPitch = 0.03;
      neckUpPitch = 0.02;
      headPitch = Math.sin(this.walkPhase * 2 - 0.6) * 0.05;
      headYaw = 0;
      headRoll = -w * 0.028;

      this.frontLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? 0 : Math.PI);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = swing * 0.48 - lift * 0.16;
        const lX = lift * 0.78;
        const aX = -uX * 0.55 - lift * 0.36;
        const pX = lift * 0.32 - Math.max(0, -swing) * 0.18;
        this._lerpLeg(l, uX, lX, aX, pX, k * 1.4);
      });

      this.backLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? Math.PI : 0);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = restBackU + swing * 0.46 - lift * 0.18;
        const lX = restBackL - lift * 0.62;
        const aX = restBackA + lift * 0.42 - swing * 0.22;
        const pX = lift * 0.28;
        this._lerpLeg(l, uX, lX, aX, pX, k * 1.4);
      });
    } else {
      const dropY = -0.115 * this.sitBlend - 0.21 * this.lieBlend - 0.04 * this.stretchBlend;
      this.rig.position.y = dropY + this.hopY;

      const targetPelvisX = -0.36 * this.sitBlend + 0.18 * this.stretchBlend;
      this.pelvisGroup.rotation.x += (targetPelvisX - this.pelvisGroup.rotation.x) * k;
      this.pelvisGroup.rotation.y *= 0.88;
      this.pelvisGroup.rotation.z += ((this.sleeping ? 0.04 : 0) - this.pelvisGroup.rotation.z) * k;

      spineMidPitch = 0.12 * this.sitBlend + 0.16 * this.stretchBlend + (this.posture === 'graze' ? 0.06 : 0);
      chestPitch = 0.16 * this.sitBlend - 0.10 * this.stretchBlend + (this.posture === 'graze' ? 0.10 : 0);

      const fU =  0.08 * this.sitBlend - 1.12 * this.lieBlend - 0.88 * this.stretchBlend;
      const fL =  0.06 * this.sitBlend + 2.02 * this.lieBlend + 0.12 * this.stretchBlend;
      const fA = -0.06 * this.sitBlend - 0.78 * this.lieBlend + 0.52 * this.stretchBlend;
      const fP =  0.00 * this.sitBlend - 0.10 * this.lieBlend + 0.14 * this.stretchBlend;
      this.frontLegs.forEach((l) => this._lerpLeg(l, fU, fL, fA, fP, k));

      const restWeight = Math.max(0, 1 - this.sitBlend - this.lieBlend);
      const bU = restBackU * restWeight - 0.84 * this.sitBlend - 1.05 * this.lieBlend + 0.12 * this.stretchBlend;
      const bL = restBackL * restWeight + 1.38 * this.sitBlend + 1.92 * this.lieBlend - 0.18 * this.stretchBlend;
      const bA = restBackA * restWeight - 0.18 * this.sitBlend - 0.72 * this.lieBlend + 0.06 * this.stretchBlend;
      const bP = 0.00 * restWeight + 0.02 * this.sitBlend - 0.12 * this.lieBlend;
      this.backLegs.forEach((l) => this._lerpLeg(l, bU, bL, bA, bP, k));

      if (this.sleeping) {
        neckLowPitch = 0.14;
        neckUpPitch = 0.10;
        headPitch = 0.14;
        headYaw = 0.16;
        headRoll = 0.08;
      } else if (this.stretchBlend > 0.35) {
        neckLowPitch = -0.18;
        neckUpPitch = -0.14;
        headPitch = -0.10;
        headYaw = 0;
        headRoll = 0;
      } else if (this.petBlissTimer > 0) {
        neckLowPitch = -0.10;
        neckUpPitch = -0.10;
        headPitch = -0.10;
        headYaw = Math.sin(this.time * 4.0) * 0.10;
        headRoll = 0.09;
      } else if (this.posture === 'graze') {
        neckLowPitch = 0.18;
        neckUpPitch = 0.16;
        headPitch = 0.18 + Math.sin(this.time * 8.5) * 0.045;
        headYaw = Math.sin(this.time * 1.8) * 0.12;
        headRoll = 0;
      } else if (this.sitBlend > 0.2) {
        neckLowPitch = -0.04 * this.sitBlend;
        headPitch = -0.06 * this.sitBlend;
      }
    }

    this.spineMidGroup.rotation.x += (spineMidPitch - this.spineMidGroup.rotation.x) * k;
    this.spineMidGroup.rotation.y += (spineMidYaw - this.spineMidGroup.rotation.y) * k;
    this.chestGroup.rotation.x += (chestPitch - this.chestGroup.rotation.x) * k;
    this.chestGroup.rotation.y += (chestYaw - this.chestGroup.rotation.y) * k;

    this.neckLowerGroup.rotation.x += (neckLowPitch - this.neckLowerGroup.rotation.x) * k;
    this.neckLowerGroup.rotation.y += (headYaw * 0.25 - this.neckLowerGroup.rotation.y) * Math.min(1, dt * 4);
    this.neckUpperGroup.rotation.x += (neckUpPitch - this.neckUpperGroup.rotation.x) * k;
    this.neckUpperGroup.rotation.y += (headYaw * 0.25 - this.neckUpperGroup.rotation.y) * Math.min(1, dt * 4.2);

    this.headGroup.rotation.x += (headPitch - this.headGroup.rotation.x) * k;
    this.headGroup.rotation.y += (headYaw * 0.50 - this.headGroup.rotation.y) * Math.min(1, dt * 4.5);
    this.headGroup.rotation.z += (headRoll - this.headGroup.rotation.z) * Math.min(1, dt * 4.5);

    const wagSpeed = this.tailWagBoost > 0 ? 18.0 : this.isMoving ? 11.5 : 4.0;
    const wagAmp = this.sleeping ? 0.04 : this.tailWagBoost > 0 ? 0.50 : this.isMoving ? 0.32 : 0.14;
    this.tailRoot.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailTip.rotation.y = Math.sin(this.time * wagSpeed - 0.9) * wagAmp * 0.85;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z += Math.sin(this.time * 38) * 0.22 * (this.shakeTimer / 0.8);
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.006) this.earWiggle = 0.7;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
      const wig = Math.sin(this.time * 28) * 0.26 * this.earWiggle;
      this.leftEar.rotation.z = 0.22 + wig;
      this.rightEar.rotation.z = -0.22 - wig;
    } else {
      this.leftEar.rotation.z = 0.22;
      this.rightEar.rotation.z = -0.22;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 0.36, 0.14);
    return this.headGroup.localToWorld(v);
  }

  dispose() {
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.legUpperMat.dispose();
    this.legLowerMat.dispose();
    this.pawTipMat.dispose();
    this.nailMat.dispose();
    this.tailMat.dispose();
    this.earOuterMat.dispose();
    this.earInnerMat.dispose();
    this.eyelidMat.dispose();
    this.lineMat.dispose();
    this.eyeGlossMat.dispose();
    this.cheekMat.dispose();
    this.selectRing.material.dispose();
  }
}
