import * as THREE from 'three';

// ==========================================
// 1. カピバラ解剖学×ゆるかわ スライス定義
// ==========================================

// 腰〜お尻（どっしり深い樽型・後ろに向けて優しく丸く下がるカピバラのお尻）
const PELVIS_SLICES = [
  { z: -0.50, cy: -0.05, rx: 0.01, ry: 0.01, box: 0.30 },
  { z: -0.46, cy: -0.04, rx: 0.19, ry: 0.18, box: 0.36 },
  { z: -0.34, cy:  0.00, rx: 0.33, ry: 0.30, box: 0.40, topFlat: 0.14, botFlat: 0.18 },
  { z: -0.14, cy:  0.03, rx: 0.38, ry: 0.35, box: 0.42, topFlat: 0.16, botFlat: 0.22 },
  { z:  0.10, cy:  0.02, rx: 0.37, ry: 0.34, box: 0.42, topFlat: 0.16, botFlat: 0.22 },
  { z:  0.26, cy:  0.01, rx: 0.30, ry: 0.28, box: 0.38 },
  { z:  0.34, cy:  0.01, rx: 0.01, ry: 0.01, box: 0.30 },
];

// 胸〜肩（腰から深いお腹＆太い肩へ滑らかにつながる）
const CHEST_SLICES = [
  { z: -0.28, cy:  0.00, rx: 0.01, ry: 0.01, box: 0.35 },
  { z: -0.20, cy:  0.01, rx: 0.30, ry: 0.28, box: 0.40 },
  { z: -0.04, cy:  0.02, rx: 0.355, ry: 0.335, box: 0.44, topFlat: 0.18, botFlat: 0.20 },
  { z:  0.14, cy:  0.03, rx: 0.325, ry: 0.315, box: 0.46, topFlat: 0.20, botFlat: 0.18 },
  { z:  0.28, cy:  0.05, rx: 0.275, ry: 0.285, box: 0.48, topFlat: 0.22 },
  { z:  0.37, cy:  0.06, rx: 0.18, ry: 0.20, box: 0.44 },
  { z:  0.41, cy:  0.06, rx: 0.01, ry: 0.01, box: 0.35 },
];

// 太く短いシームレス首（犬のような細い段差をなくし、肩から頭へ一体に繋ぐ）
const NECK_SLICES = [
  { z: -0.20, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.40 },
  { z: -0.14, cy: -0.01, rx: 0.26, ry: 0.26, box: 0.48 },
  { z:  0.00, cy:  0.03, rx: 0.265, ry: 0.265, box: 0.50, topFlat: 0.24 },
  { z:  0.14, cy:  0.06, rx: 0.248, ry: 0.245, box: 0.52, topFlat: 0.28 },
  { z:  0.22, cy:  0.07, rx: 0.16, ry: 0.16, box: 0.46 },
  { z:  0.25, cy:  0.07, rx: 0.01, ry: 0.01, box: 0.40 },
];

// カピバラ象徴の頭部（平らな頭頂・深い頬・目の前に長く伸びる角丸の大きな鼻先）
const HEAD_SLICES = [
  { z: -0.26, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.40 },
  { z: -0.21, cy: -0.01, rx: 0.21, ry: 0.21, box: 0.48 },
  { z: -0.08, cy:  0.00, rx: 0.262, ry: 0.258, box: 0.56, topFlat: 0.34, botFlat: 0.14 },
  { z:  0.08, cy:  0.00, rx: 0.265, ry: 0.262, box: 0.62, topFlat: 0.38, botFlat: 0.16 },
  { z:  0.26, cy: -0.01, rx: 0.245, ry: 0.255, box: 0.68, topFlat: 0.40, botFlat: 0.22 },
  { z:  0.44, cy: -0.02, rx: 0.222, ry: 0.242, box: 0.74, topFlat: 0.38, botFlat: 0.28 },
  { z:  0.57, cy: -0.025, rx: 0.198, ry: 0.222, box: 0.80, topFlat: 0.34, botFlat: 0.32 },
  { z:  0.62, cy: -0.025, rx: 0.145, ry: 0.168, box: 0.78 },
  { z:  0.642, cy: -0.025, rx: 0.01, ry: 0.01, box: 0.50 },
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

function createLoftGeometry(slices, radialSegs = 42) {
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
// 2. 絵本風のやさしいカピバラ毛並み塗装テクスチャ（バンプ点々なし・自然な毛流れ＋鼻先濃色）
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

const coatPackCache = new Map();
function getCapyPainterlyCoatPack(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (coatPackCache.has(key)) return coatPackCache.get(key);

  const W = 512;
  const H = 512;
  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#B88454');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#DFC09B');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#6E4930');
  const darkBack = bodyCol.clone().multiplyScalar(0.86);
  const warmHigh = bodyCol.clone().lerp(new THREE.Color('#F5DFC0'), 0.34);

  const toRgba = (c, a) =>
    `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;

  // 胴体テクスチャ（u=0.25 背中、u=0.75 お腹）
  const bc = document.createElement('canvas');
  bc.width = W;
  bc.height = H;
  const bctx = bc.getContext('2d');

  const bg = bctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0.0, '#' + bodyCol.getHexString());
  bg.addColorStop(0.25, '#' + darkBack.getHexString());
  bg.addColorStop(0.50, '#' + bodyCol.getHexString());
  bg.addColorStop(0.75, '#' + bellyCol.getHexString());
  bg.addColorStop(1.0, '#' + bodyCol.getHexString());
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, W, H);

  // 柔らかい絵本風の縦毛並みブラシ（ブツブツ感ゼロでカピバラの剛毛感だけ優しく出す）
  const rand = seededRand(key.split('').reduce((s, ch) => s * 31 + ch.charCodeAt(0), 17));
  bctx.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 18 + rand() * 34;
    const dx = (rand() - 0.5) * 4;
    const pick = rand();
    bctx.strokeStyle =
      pick < 0.45
        ? toRgba(darkBack, 0.13)
        : pick < 0.80
        ? toRgba(warmHigh, 0.14)
        : toRgba(bellyCol, 0.11);
    bctx.lineWidth = 1.6 + rand() * 2.2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + dx, y + len);
    bctx.stroke();
  }

  // 頭部テクスチャ（ベース＋鼻先をしっかりカピバラらしい落ち着いた濃色にグラデーション）
  const hc = document.createElement('canvas');
  hc.width = W;
  hc.height = H;
  const hctx = hc.getContext('2d');
  hctx.drawImage(bc, 0, 0);

  // 鼻先の先端（Canvas上端 v=1側）へベルベット調の濃いグラデーション
  const sGrad = hctx.createLinearGradient(0, 0, 0, H * 0.36);
  sGrad.addColorStop(0.0, toRgba(snoutCol, 0.78));
  sGrad.addColorStop(0.32, toRgba(snoutCol, 0.48));
  sGrad.addColorStop(0.72, toRgba(snoutCol, 0.12));
  sGrad.addColorStop(1.0, toRgba(snoutCol, 0.0));
  hctx.fillStyle = sGrad;
  hctx.fillRect(0, 0, W, H * 0.36);

  // 鼻筋（背中側 u=0.25 付近）にほんのり暗いカピバラの鼻筋アクセント
  const bridgeGrad = hctx.createRadialGradient(W * 0.25, H * 0.18, 6, W * 0.25, H * 0.22, W * 0.16);
  bridgeGrad.addColorStop(0.0, toRgba(snoutCol, 0.38));
  bridgeGrad.addColorStop(1.0, toRgba(snoutCol, 0.0));
  hctx.fillStyle = bridgeGrad;
  hctx.fillRect(0, 0, W, H * 0.48);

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

  const pack = { bodyMap, headMap };
  coatPackCache.set(key, pack);
  return pack;
}

const SHARED_PELVIS_GEO = createLoftGeometry(PELVIS_SLICES, 42);
const SHARED_CHEST_GEO = createLoftGeometry(CHEST_SLICES, 42);
const SHARED_NECK_GEO = createLoftGeometry(NECK_SLICES, 34);
const SHARED_HEAD_GEO = createLoftGeometry(HEAD_SLICES, 42);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.082, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const coatPack = getCapyPainterlyCoatPack(coatInfo);

    this.bodyMat = new THREE.MeshStandardMaterial({
      map: coatPack.bodyMap,
      roughness: 0.91,
      metalness: 0.0,
    });
    this.headMat = new THREE.MeshStandardMaterial({
      map: coatPack.headMap,
      roughness: 0.91,
      metalness: 0.0,
    });
    this.legUpperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.14),
      roughness: 0.91,
      metalness: 0.0,
    });
    this.legLowerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.42),
      roughness: 0.9,
      metalness: 0.0,
    });
    this.pawTipMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#2B1A10'), 0.22),
      roughness: 0.88,
    });
    this.tailMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18),
      roughness: 0.92,
    });
    this.earOuterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.35),
      roughness: 0.92,
    });
    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#C9887C'), 0.22),
      roughness: 0.94,
    });
    this.eyelidMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.28),
      roughness: 0.9,
    });
    this.lineMat = new THREE.MeshStandardMaterial({
      color: 0x2a170c,
      roughness: 0.35,
      metalness: 0.0,
    });
    this.eyeGlossMat = new THREE.MeshStandardMaterial({
      color: 0x1b0e07,
      roughness: 0.08,
      metalness: 0.08,
    });
    this.cheekMat = new THREE.MeshBasicMaterial({
      color: 0xf09388,
      transparent: true,
      opacity: 0.26, // さりげない温もりチーク（ハムスター化を防ぎつつ可愛く）
    });

    // ==========================================
    // 全身18関節・本物比率カピバラ骨格
    // ==========================================

    // 1. 腰・お尻（pelvisGroup）
    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.set(0, 0.48, -0.22);
    this.rig.add(this.pelvisGroup);

    const rumpMesh = new THREE.Mesh(SHARED_PELVIS_GEO, this.bodyMat);
    rumpMesh.castShadow = true;
    rumpMesh.receiveShadow = true;
    rumpMesh.userData.capyId = capyData.id;
    this.pelvisGroup.add(rumpMesh);
    this.bodyMesh = rumpMesh;

    // 2. 小さく可愛い2関節ぷりぷりしっぽ
    this.tailRoot = new THREE.Group();
    this.tailRoot.position.set(0, -0.05, -0.45);
    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), this.tailMat);
    tailBase.scale.set(0.95, 0.85, 1.15);
    tailBase.castShadow = true;
    tailBase.userData.capyId = capyData.id;
    this.tailRoot.add(tailBase);

    this.tailTip = new THREE.Group();
    this.tailTip.position.set(0, 0.006, -0.042);
    const tailTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), this.tailMat);
    tailTipMesh.scale.set(0.92, 0.85, 1.18);
    tailTipMesh.position.set(0, 0.004, -0.018);
    tailTipMesh.castShadow = true;
    this.tailTip.add(tailTipMesh);
    this.tailRoot.add(this.tailTip);
    this.pelvisGroup.add(this.tailRoot);

    // 3. 胸・肩（chestGroup：深い樽ボディが腰からシームレスに繋がる）
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, -0.01, 0.34);
    this.pelvisGroup.add(this.chestGroup);

    const chestMesh = new THREE.Mesh(SHARED_CHEST_GEO, this.bodyMat);
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    chestMesh.userData.capyId = capyData.id;
    this.chestGroup.add(chestMesh);

    // 4. 太く短いシームレス首（neckGroup）
    this.neckGroup = new THREE.Group();
    this.neckGroup.position.set(0, 0.08, 0.24);
    this.chestGroup.add(this.neckGroup);

    const neckMesh = new THREE.Mesh(SHARED_NECK_GEO, this.bodyMat);
    neckMesh.castShadow = true;
    neckMesh.userData.capyId = capyData.id;
    this.neckGroup.add(neckMesh);

    // 5. カピバラ象徴の大きく長い四角丸ヘッド（headGroup）
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.13, 0.12);
    this.neckGroup.add(this.headGroup);

    this.headMesh = new THREE.Mesh(SHARED_HEAD_GEO, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    // 小さく丸い耳（頭頂の後方コーナーに高配置）
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    // カピバラらしい高配置まったり瞳・広い鼻孔・口元・繊細ヒゲ・独立下顎
    this._buildCapyFaceParts();

    // 頭上アクセサリー用スロット（平らな頭頂にピタッと乗る）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.194, 0.05);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 6. 3関節の4本足（前脚は真っ直ぐ、後脚はカピバラらしい飛節の角度つき！）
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
    this.earWiggle = 0;
    this.tailWagBoost = 0;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;

    this.headLookTimer = 2.4 + Math.random() * 3.2;
    this.headTargetYaw = 0;
    this.headTargetTilt = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.84;
    this.inBath = false;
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
      upperPivot.position.set(side * 0.24, -0.10, -0.16);
      this.pelvisGroup.add(upperPivot);
    }

    // 胴体に溶け込む自然な肩／太もも
    const hipJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.105 : 0.135, 16, 14),
      this.legUpperMat
    );
    hipJoint.scale.set(0.84, 1.08, 1.15);
    hipJoint.castShadow = true;
    hipJoint.userData.capyId = capyId;
    upperPivot.add(hipJoint);

    // 上腕 / 太もも
    const upperLen = isFront ? 0.15 : 0.18;
    const upperMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.080 : 0.095, upperLen * 0.65, 8, 14),
      this.legUpperMat
    );
    upperMesh.position.set(0, -upperLen * 0.52, 0);
    upperMesh.castShadow = true;
    upperMesh.userData.capyId = capyId;
    upperPivot.add(upperMesh);

    // ひじ / 飛節（後ろひざ）関節
    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -upperLen, 0);
    upperPivot.add(lowerPivot);

    const kneeJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.072 : 0.078, 12, 10),
      this.legLowerMat
    );
    lowerPivot.add(kneeJoint);

    // 前腕 / すね（足先に向かって自然な濃色に）
    const lowerLen = isFront ? 0.14 : 0.15;
    const lowerMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.066 : 0.070, lowerLen * 0.68, 8, 14),
      this.legLowerMat
    );
    lowerMesh.position.set(0, -lowerLen * 0.52, 0);
    lowerMesh.castShadow = true;
    lowerMesh.userData.capyId = capyId;
    lowerPivot.add(lowerMesh);

    // 足首＋カピバラらしい少し濃い足先＆3〜4本指
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -lowerLen, 0.01);
    lowerPivot.add(anklePivot);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 10), this.pawTipMat);
    paw.scale.set(0.96, 0.46, 1.38);
    paw.position.set(0, -0.02, 0.028);
    paw.castShadow = true;
    anklePivot.add(paw);

    const toes = isFront ? [-0.044, -0.015, 0.015, 0.044] : [-0.036, 0, 0.036];
    toes.forEach((tx) => {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 6), this.pawTipMat);
      toe.scale.set(0.88, 0.65, 1.35);
      toe.position.set(tx, -0.030, 0.105);
      anklePivot.add(toe);
    });

    return { upperPivot, lowerPivot, anklePivot, side, isFront };
  }

  _createEar(side) {
    // 頭頂の後ろ角にちょこんと乗る、少し丸く折れたカピバラ耳
    const g = new THREE.Group();
    g.position.set(side * 0.205, 0.198, -0.09);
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

  _buildCapyFaceParts() {
    this.eyesNormal = new THREE.Group();
    this.eyesHappy = new THREE.Group();
    this.eyesClosed = new THREE.Group();
    this.headGroup.add(this.eyesNormal, this.eyesHappy, this.eyesClosed);

    const eyeAlmondGeo = new THREE.SphereGeometry(0.038, 18, 14);
    const upperHoodGeo = new THREE.CapsuleGeometry(0.015, 0.072, 6, 10);
    const lashLineGeo = new THREE.CapsuleGeometry(0.009, 0.078, 6, 10);
    const sparkGeo = new THREE.SphereGeometry(0.0095, 8, 8);
    const arcGeo = new THREE.TorusGeometry(0.042, 0.012, 8, 16, Math.PI * 0.82);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfffdf8 });

    [-1, 1].forEach((side) => {
      // カピバラ最大の特徴：目・耳・鼻が頭の高いラインに並ぶ（z=0.10, theta=0.46 で上寄り＆鼻先長め！）
      const eyeTheta = side === 1 ? 0.46 : Math.PI - 0.46;
      const eyeSurf = sampleLoftSurface(HEAD_SLICES, 0.10, eyeTheta, 0.010);
      const lookTarget = eyeSurf.pos.clone().add(eyeSurf.normal);

      // ① 通常：穏やかで少し眠たげな横長カピバラ瞳（優しいまぶたフード付き！）
      const nEye = new THREE.Group();
      nEye.position.copy(eyeSurf.pos);
      nEye.lookAt(lookTarget);

      const almond = new THREE.Mesh(eyeAlmondGeo, this.eyeGlossMat);
      almond.scale.set(1.32, 0.68, 0.46);

      // まったり半目を作る毛色まぶた＋優しいまつげライン
      const hood = new THREE.Mesh(upperHoodGeo, this.eyelidMat);
      hood.rotation.z = Math.PI / 2;
      hood.position.set(0, 0.024, 0.008);

      const lash = new THREE.Mesh(lashLineGeo, this.lineMat);
      lash.rotation.z = Math.PI / 2;
      lash.position.set(0, 0.014, 0.012);

      const spark = new THREE.Mesh(sparkGeo, whiteMat);
      spark.position.set(-side * 0.015, 0.003, 0.019);

      nEye.add(almond, hood, lash, spark);
      this.eyesNormal.add(nEye);

      // ② ごきげん：にっこりアーチ目（⌒）
      const hEye = new THREE.Group();
      hEye.position.copy(eyeSurf.pos);
      hEye.lookAt(lookTarget);
      const hArc = new THREE.Mesh(arcGeo, this.lineMat);
      hArc.position.set(0, -0.010, 0.005);
      hArc.rotation.z = Math.PI * 0.09;
      hEye.add(hArc);
      this.eyesHappy.add(hEye);

      // ③ うっとり・ゆず湯・お昼寝・まばたき：ゆる閉じ目（︶）
      const cEye = new THREE.Group();
      cEye.position.copy(eyeSurf.pos);
      cEye.lookAt(lookTarget);
      const cArc = new THREE.Mesh(arcGeo, this.lineMat);
      cArc.position.set(0, 0.014, 0.005);
      cArc.rotation.z = Math.PI + Math.PI * 0.09;
      cEye.add(cArc);
      this.eyesClosed.add(cEye);

      // さりげない温もりほっぺ
      const cheekTheta = side === 1 ? -0.14 : Math.PI + 0.14;
      const cheekSurf = sampleLoftSurface(HEAD_SLICES, 0.18, cheekTheta, 0.005);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), this.cheekMat);
      cheek.scale.set(1.25, 0.68, 0.20);
      cheek.position.copy(cheekSurf.pos);
      cheek.lookAt(cheekSurf.pos.clone().add(cheekSurf.normal));
      this.headGroup.add(cheek);
    });

    // --- 大きな四角丸マズル前面の広めハの字鼻孔・長い人中・穏やかな口元 ---
    [-1, 1].forEach((side) => {
      const nx = side * 0.082;
      const ny = 0.048;
      const nz = findFrontSurfaceZ(HEAD_SLICES, nx, ny, 0.005);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), this.lineMat);
      nostril.scale.set(1.28, 0.60, 0.42);
      nostril.position.set(nx, ny, nz);
      nostril.rotation.z = side * -0.36;
      nostril.rotation.y = side * 0.26;
      this.headGroup.add(nostril);
    });

    const phY = -0.024;
    const phZ = findFrontSurfaceZ(HEAD_SLICES, 0, phY, 0.004);
    const philtrum = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.082, 6, 8), this.lineMat);
    philtrum.position.set(0, phY, phZ);
    this.headGroup.add(philtrum);

    this.mouthCalm = new THREE.Group();
    const smileArcGeo = new THREE.TorusGeometry(0.036, 0.008, 8, 14, Math.PI * 0.85);
    [-1, 1].forEach((side) => {
      const mx = side * 0.034;
      const my = -0.068;
      const mz = findFrontSurfaceZ(HEAD_SLICES, mx, my, 0.004);
      const m = new THREE.Mesh(smileArcGeo, this.lineMat);
      m.position.set(mx, my, mz);
      m.rotation.z = Math.PI + 0.24;
      this.mouthCalm.add(m);
    });
    this.headGroup.add(this.mouthCalm);

    // 繊細なカピバラのヒゲ（左右3本ずつ・マズル側面から自然に生える）
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: 0x3b2517,
      transparent: true,
      opacity: 0.42,
    });
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 3; i++) {
        const wz = 0.50 + i * 0.022;
        const wTheta = side === 1 ? -0.18 - i * 0.08 : Math.PI + 0.18 + i * 0.08;
        const ws = sampleLoftSurface(HEAD_SLICES, wz, wTheta, -0.005);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0008, 0.13, 4), whiskerMat);
        w.position.copy(ws.pos).add(new THREE.Vector3(side * 0.055, -0.006 * i, -0.01));
        w.rotation.z = side * (Math.PI * 0.48 + (i - 1) * 0.08);
        w.rotation.y = side * -0.22;
        this.headGroup.add(w);
      }
    });

    // 独立下顎関節（もぐもぐ咀嚼時にパカパカ動く）
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.138, 0.34);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), this.headMat);
    jawMesh.scale.set(1.12, 0.46, 1.50);
    jawMesh.position.set(0, -0.018, 0.08);
    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xe48484, roughness: 0.7 })
    );
    tongue.scale.set(1.0, 0.42, 0.85);
    tongue.position.set(0, 0.014, 0.18);
    this.jawGroup.add(jawMesh, tongue);
    this.headGroup.add(this.jawGroup);
  }

  _applyEyeExpression(mode) {
    this.eyesNormal.visible = mode === 'normal';
    this.eyesHappy.visible = mode === 'happy';
    this.eyesClosed.visible = mode === 'closed';
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.58 : 0.0;
  }

  triggerHop(strength = 0.22) {
    if (this.inBath) return;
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
    if (!this.inBath && !this.sleeping) {
      this.hopVel = Math.max(this.hopVel, 2.3);
    }
  }

  triggerShake() {
    this.shakeTimer = 0.8;
    this.earWiggle = 1.0;
    this.tailWagBoost = 1.5;
  }

  setPosture(mode) {
    this.posture = mode;
    if (mode !== 'stand') this.hasTarget = false;
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.78, young: 0.92, adult: 1.05, master: 1.15 };
    this.baseScale = scaleMap[capyData.stage] || 0.92;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const pack = getCapyPainterlyCoatPack(coatInfo);
      this.bodyMat.map = pack.bodyMap;
      this.bodyMat.needsUpdate = true;
      this.headMat.map = pack.headMap;
      this.headMat.needsUpdate = true;
      this.legUpperMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.14);
      this.legLowerMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.42);
      this.pawTipMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#2B1A10'), 0.22);
      this.tailMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18);
      this.earOuterMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.35);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#C9887C'), 0.22);
      this.eyelidMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.28);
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
    } else if (this.inBath) {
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
        new THREE.SphereGeometry(0.11, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf7b829, roughness: 0.52 })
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
        new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.72 })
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
        new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.95 })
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
        new THREE.MeshStandardMaterial({ color: 0x633d28, roughness: 0.88 })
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
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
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
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.075, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      head.position.set(0, 0.158, 0.056);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.056, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.148, 0.122);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.21, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 }));
      stem.position.set(0, 0.092, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.78, side: THREE.DoubleSide }));
      leaf.position.set(0, 0.108, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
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

  setMoveTarget(x, z, speed = 0.84) {
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  _lerpLeg(leg, uX, lX, aX, k) {
    leg.upperPivot.rotation.x += (uX - leg.upperPivot.rotation.x) * k;
    leg.lowerPivot.rotation.x += (lX - leg.lowerPivot.rotation.x) * k;
    leg.anklePivot.rotation.x += (aX - leg.anklePivot.rotation.x) * k;
  }

  update(dt) {
    this.time += dt;
    const k = Math.min(1, dt * 8.0);

    // 1. まばたき＆表情
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.16 : 3.2 + Math.random() * 4.6;
    }
    if (this.petBlissTimer > 0) this.petBlissTimer = Math.max(0, this.petBlissTimer - dt);
    if (this.tailWagBoost > 0) this.tailWagBoost = Math.max(0, this.tailWagBoost - dt);

    if (this.sleeping || this.inBath || this.currentExpression === 'blissful' || this.currentExpression === 'sleep' || this.isBlinking) {
      this._applyEyeExpression('closed');
    } else if (this.petBlissTimer > 0 || this.currentExpression === 'happy' || this.currentExpression === 'sparkle') {
      this._applyEyeExpression('happy');
    } else {
      this._applyEyeExpression('normal');
    }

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
    if (this.hasTarget && !this.inBath && !this.sleeping) {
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
      this.headTargetYaw = (Math.random() - 0.5) * 0.42;
      this.headTargetTilt = (Math.random() - 0.5) * 0.15;
    }

    // 5. 全身18関節のポーズ＆歩行サイクル
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 4.0);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.5);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.3 : 1.9)) * 0.016;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.22);
    this.rig.scale.set(
      (1 + this.squishAmount * 0.28 - hopStretch * 0.24 - breathe * 0.2) * sc,
      (1 - this.squishAmount * 0.32 + hopStretch * 0.28 + breathe) * sc,
      (1 + this.squishAmount * 0.22 - breathe * 0.14) * sc
    );

    let chestPitch = 0;
    let chestYaw = 0;
    let neckPitch = 0;
    let headPitch = 0;
    let headYaw = this.headTargetYaw;
    let headRoll = this.headTargetTilt;

    // 後ろ足の自然な「カピバラ飛節（かかと）角度」
    const restBackU = 0.22;
    const restBackL = -0.38;
    const restBackA = 0.16;

    if (this.inBath) {
      const bathFloatY = 0.04 - (sc - 0.78) * 0.40;
      this.rig.position.y = bathFloatY + Math.sin(this.time * 1.2) * 0.02;
      this.pelvisGroup.rotation.set(0, 0, Math.sin(this.time * 0.75) * 0.022);
      chestPitch = -0.05;
      neckPitch = -0.08;
      headPitch = -0.08 + Math.sin(this.time * 0.85) * 0.025;
      headYaw = Math.sin(this.time * 0.45) * 0.08;
      headRoll = 0;
      this.frontLegs.forEach((l) => this._lerpLeg(l, -0.55, 1.05, -0.35, k));
      this.backLegs.forEach((l) => this._lerpLeg(l, 0.75, -1.25, 0.45, k));
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.042 + this.hopY;
      this.pelvisGroup.rotation.set(0, w * 0.06, w * 0.036);
      chestYaw = -w * 0.08;
      chestPitch = 0.02 + Math.sin(this.walkPhase * 2) * 0.02;
      neckPitch = 0.04;
      headPitch = Math.sin(this.walkPhase * 2 - 0.6) * 0.05;
      headYaw = 0;
      headRoll = -w * 0.03;

      this.frontLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? 0 : Math.PI);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = swing * 0.48 - lift * 0.16;
        const lX = lift * 0.76;
        const aX = -uX * 0.55 - lift * 0.38;
        this._lerpLeg(l, uX, lX, aX, k * 1.4);
      });

      this.backLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? Math.PI : 0);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = restBackU + swing * 0.46 - lift * 0.18;
        const lX = restBackL - lift * 0.62;
        const aX = restBackA + lift * 0.42 - swing * 0.22;
        this._lerpLeg(l, uX, lX, aX, k * 1.4);
      });
    } else {
      const dropY = -0.10 * this.sitBlend - 0.20 * this.lieBlend;
      this.rig.position.y = dropY + this.hopY;

      this.pelvisGroup.rotation.x += (-0.28 * this.sitBlend - this.pelvisGroup.rotation.x) * k;
      this.pelvisGroup.rotation.y *= 0.88;
      this.pelvisGroup.rotation.z += ((this.sleeping ? 0.04 : 0) - this.pelvisGroup.rotation.z) * k;

      chestPitch = 0.24 * this.sitBlend + (this.posture === 'graze' ? 0.14 : 0);

      const fU = -0.10 * this.sitBlend - 1.12 * this.lieBlend;
      const fL =  0.12 * this.sitBlend + 2.00 * this.lieBlend;
      const fA = -0.02 * this.sitBlend - 0.74 * this.lieBlend;
      this.frontLegs.forEach((l) => this._lerpLeg(l, fU, fL, fA, k));

      const fold = Math.max(this.sitBlend, this.lieBlend);
      const bU = restBackU * (1 - fold) - 1.02 * fold;
      const bL = restBackL * (1 - fold) + 1.80 * fold;
      const bA = restBackA * (1 - fold) - 0.62 * fold;
      this.backLegs.forEach((l) => this._lerpLeg(l, bU, bL, bA, k));

      if (this.sleeping) {
        neckPitch = 0.20;
        headPitch = 0.16;
        headYaw = 0.16;
        headRoll = 0.08;
      } else if (this.petBlissTimer > 0) {
        neckPitch = -0.15;
        headPitch = -0.12;
        headYaw = Math.sin(this.time * 4.0) * 0.10;
        headRoll = 0.09;
      } else if (this.posture === 'graze') {
        neckPitch = 0.26;
        headPitch = 0.22 + Math.sin(this.time * 8.5) * 0.045;
        headYaw = Math.sin(this.time * 1.8) * 0.12;
        headRoll = 0;
      }
    }

    this.chestGroup.rotation.x += (chestPitch - this.chestGroup.rotation.x) * k;
    this.chestGroup.rotation.y += (chestYaw - this.chestGroup.rotation.y) * k;
    this.neckGroup.rotation.x += (neckPitch - this.neckGroup.rotation.x) * k;
    this.neckGroup.rotation.y += (headYaw * 0.35 - this.neckGroup.rotation.y) * Math.min(1, dt * 4);
    this.headGroup.rotation.x += (headPitch - this.headGroup.rotation.x) * k;
    this.headGroup.rotation.y += (headYaw * 0.65 - this.headGroup.rotation.y) * Math.min(1, dt * 4.5);
    this.headGroup.rotation.z += (headRoll - this.headGroup.rotation.z) * Math.min(1, dt * 4.5);

    // 6. 2関節しっぽフリフリ
    const wagSpeed = this.tailWagBoost > 0 ? 18.0 : this.isMoving ? 11.5 : 4.0;
    const wagAmp = this.sleeping ? 0.04 : this.tailWagBoost > 0 ? 0.50 : this.isMoving ? 0.32 : 0.14;
    this.tailRoot.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailTip.rotation.y = Math.sin(this.time * wagSpeed - 0.9) * wagAmp * 0.85;

    // 7. 身震い＆耳ぴくぴく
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
