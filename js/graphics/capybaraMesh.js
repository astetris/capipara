import * as THREE from 'three';

// ==========================================
// 1. 角丸スクエア骨格スライス定義（丸っこさを削ぎ落としたカピバラ比率）
// ==========================================

// 腰〜お尻ブロック（背中フラット＆側面スッキリ）
const PELVIS_SLICES = [
  { z: -0.44, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.55 },
  { z: -0.41, cy: -0.02, rx: 0.16, ry: 0.15, box: 0.62 },
  { z: -0.34, cy: -0.01, rx: 0.30, ry: 0.25, box: 0.66, topFlat: 0.22, botFlat: 0.24 },
  { z: -0.18, cy:  0.00, rx: 0.34, ry: 0.28, box: 0.68, topFlat: 0.24, botFlat: 0.28 },
  { z:  0.04, cy:  0.00, rx: 0.34, ry: 0.28, box: 0.68, topFlat: 0.24, botFlat: 0.28 },
  { z:  0.22, cy:  0.00, rx: 0.31, ry: 0.26, box: 0.64, topFlat: 0.22, botFlat: 0.24 },
  { z:  0.29, cy:  0.00, rx: 0.16, ry: 0.14, box: 0.50 },
  { z:  0.32, cy:  0.00, rx: 0.01, ry: 0.01, box: 0.40 },
];

// 胸〜肩ブロック（腰から背中が真っ直ぐ水平につながる）
const CHEST_SLICES = [
  { z: -0.26, cy:  0.00, rx: 0.01, ry: 0.01, box: 0.50 },
  { z: -0.22, cy:  0.00, rx: 0.20, ry: 0.18, box: 0.60 },
  { z: -0.12, cy:  0.00, rx: 0.325, ry: 0.275, box: 0.68, topFlat: 0.24, botFlat: 0.26 },
  { z:  0.08, cy:  0.00, rx: 0.32, ry: 0.27, box: 0.68, topFlat: 0.24, botFlat: 0.24 },
  { z:  0.24, cy:  0.01, rx: 0.285, ry: 0.25, box: 0.66, topFlat: 0.22, botFlat: 0.20 },
  { z:  0.34, cy:  0.02, rx: 0.22, ry: 0.20, box: 0.60 },
  { z:  0.38, cy:  0.02, rx: 0.01, ry: 0.01, box: 0.45 },
];

// 首つなぎブロック（球体ではなくスッと斜め前に伸びる角丸ネック）
const NECK_SLICES = [
  { z: -0.16, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.50 },
  { z: -0.12, cy: -0.01, rx: 0.21, ry: 0.19, box: 0.62 },
  { z:  0.02, cy:  0.03, rx: 0.22, ry: 0.20, box: 0.66, topFlat: 0.24 },
  { z:  0.14, cy:  0.06, rx: 0.20, ry: 0.18, box: 0.64, topFlat: 0.24 },
  { z:  0.18, cy:  0.07, rx: 0.01, ry: 0.01, box: 0.45 },
];

// 頭部ブロック（スリム＆水平頭頂＆ストンと落ちる四角丸のカピバラ顔）
const HEAD_SLICES = [
  { z: -0.22, cy:  0.00, rx: 0.01, ry: 0.01, box: 0.50 },
  { z: -0.18, cy:  0.00, rx: 0.18, ry: 0.17, box: 0.62 },
  { z: -0.06, cy:  0.01, rx: 0.245, ry: 0.215, box: 0.68, topFlat: 0.34, botFlat: 0.14 },
  { z:  0.08, cy:  0.01, rx: 0.25, ry: 0.22, box: 0.72, topFlat: 0.38, botFlat: 0.18 },
  { z:  0.24, cy:  0.00, rx: 0.225, ry: 0.21, box: 0.75, topFlat: 0.38, botFlat: 0.22 },
  { z:  0.40, cy: -0.005, rx: 0.202, ry: 0.198, box: 0.78, topFlat: 0.36, botFlat: 0.26 },
  { z:  0.52, cy: -0.01, rx: 0.182, ry: 0.185, box: 0.80, topFlat: 0.32, botFlat: 0.28 },
  { z:  0.565, cy: -0.01, rx: 0.125, ry: 0.135, box: 0.74 },
  { z:  0.585, cy: -0.01, rx: 0.01, ry: 0.01, box: 0.50 },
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
  // box=0.7〜0.8 でしっかり角丸スクエア断面にする
  const p = 1 - (sl.box ?? 0) * 0.48;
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

function findFrontSurfaceZ(slices, x, y, offset = 0.007) {
  let lo = 0.46;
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

function createLoftGeometry(slices, radialSegs = 40) {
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

const coatPackCache = new Map();
function getCuteCoatPack(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (coatPackCache.has(key)) return coatPackCache.get(key);

  const W = 256;
  const H = 256;
  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#C4956A');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#E5C9A8');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#7D5336').lerp(bodyCol, 0.42);

  // ロフト共通UV（u=0.25 背中, u=0.75 お腹）
  const bc = document.createElement('canvas');
  bc.width = W;
  bc.height = H;
  const bctx = bc.getContext('2d');
  const bg = bctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0.0, '#' + bodyCol.getHexString());
  bg.addColorStop(0.25, '#' + bodyCol.getHexString());
  bg.addColorStop(0.55, '#' + bodyCol.getHexString());
  bg.addColorStop(0.75, '#' + bellyCol.getHexString());
  bg.addColorStop(0.95, '#' + bodyCol.getHexString());
  bg.addColorStop(1.0, '#' + bodyCol.getHexString());
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, W, H);

  // 頭部テクスチャ（鼻先の先端だけ上品にワントーン濃く）
  const hc = document.createElement('canvas');
  hc.width = W;
  hc.height = H;
  const hctx = hc.getContext('2d');
  hctx.drawImage(bc, 0, 0);

  const sr = Math.round(snoutCol.r * 255);
  const sg = Math.round(snoutCol.g * 255);
  const sb = Math.round(snoutCol.b * 255);
  const sGrad = hctx.createLinearGradient(0, 0, 0, H * 0.32);
  sGrad.addColorStop(0.0, `rgba(${sr},${sg},${sb},0.62)`);
  sGrad.addColorStop(0.45, `rgba(${sr},${sg},${sb},0.22)`);
  sGrad.addColorStop(1.0, `rgba(${sr},${sg},${sb},0.0)`);
  hctx.fillStyle = sGrad;
  hctx.fillRect(0, 0, W, H * 0.32);

  const bodyMap = new THREE.CanvasTexture(bc);
  bodyMap.colorSpace = THREE.SRGBColorSpace;
  bodyMap.wrapS = THREE.RepeatWrapping;
  bodyMap.wrapT = THREE.ClampToEdgeWrapping;

  const headMap = new THREE.CanvasTexture(hc);
  headMap.colorSpace = THREE.SRGBColorSpace;
  headMap.wrapS = THREE.RepeatWrapping;
  headMap.wrapT = THREE.ClampToEdgeWrapping;

  const pack = { bodyMap, headMap };
  coatPackCache.set(key, pack);
  return pack;
}

const SHARED_PELVIS_GEO = createLoftGeometry(PELVIS_SLICES, 40);
const SHARED_CHEST_GEO = createLoftGeometry(CHEST_SLICES, 40);
const SHARED_NECK_GEO = createLoftGeometry(NECK_SLICES, 32);
const SHARED_HEAD_GEO = createLoftGeometry(HEAD_SLICES, 40);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.076, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const coatPack = getCuteCoatPack(coatInfo);

    this.bodyMat = new THREE.MeshStandardMaterial({
      map: coatPack.bodyMap,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.headMat = new THREE.MeshStandardMaterial({
      map: coatPack.headMap,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.legMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.16),
      roughness: 0.9,
      metalness: 0.0,
    });
    this.pawTipMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.28),
      roughness: 0.9,
    });
    this.tailMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bellyHex || coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.45),
      roughness: 0.92,
    });
    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#D9968A'), 0.28),
      roughness: 0.94,
    });
    this.lineMat = new THREE.MeshStandardMaterial({
      color: 0x331c10,
      roughness: 0.35,
      metalness: 0.0,
    });
    this.eyeGlossMat = new THREE.MeshStandardMaterial({
      color: 0x24130a,
      roughness: 0.14,
      metalness: 0.05,
    });
    this.cheekMat = new THREE.MeshBasicMaterial({
      color: 0xf79994,
      transparent: true,
      opacity: 0.52,
    });

    // ==========================================
    // 全身18関節・角丸スクエア骨格
    // ==========================================

    // 1. 腰・お尻ブロック（pelvisGroup）
    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.set(0, 0.46, -0.26);
    this.rig.add(this.pelvisGroup);

    const rumpMesh = new THREE.Mesh(SHARED_PELVIS_GEO, this.bodyMat);
    rumpMesh.castShadow = true;
    rumpMesh.receiveShadow = true;
    rumpMesh.userData.capyId = capyData.id;
    this.pelvisGroup.add(rumpMesh);
    this.bodyMesh = rumpMesh;

    // 2. 小ぶりで可愛い2関節しっぽ（tailRoot -> tailTip）
    this.tailRoot = new THREE.Group();
    this.tailRoot.position.set(0, -0.02, -0.41);
    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), this.tailMat);
    tailBase.scale.set(0.95, 0.85, 1.15);
    tailBase.castShadow = true;
    tailBase.userData.capyId = capyData.id;
    this.tailRoot.add(tailBase);

    this.tailTip = new THREE.Group();
    this.tailTip.position.set(0, 0.008, -0.05);
    const tailTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), this.tailMat);
    tailTipMesh.scale.set(0.92, 0.86, 1.2);
    tailTipMesh.position.set(0, 0.006, -0.022);
    tailTipMesh.castShadow = true;
    this.tailTip.add(tailTipMesh);
    this.tailRoot.add(this.tailTip);
    this.pelvisGroup.add(this.tailRoot);

    // 3. 胸・肩ブロック（chestGroup：腰と背中ラインがまっすぐ繋がる）
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, 0.0, 0.34);
    this.pelvisGroup.add(this.chestGroup);

    const chestMesh = new THREE.Mesh(SHARED_CHEST_GEO, this.bodyMat);
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    chestMesh.userData.capyId = capyData.id;
    this.chestGroup.add(chestMesh);

    // 4. スッキリ角丸ネック（neckGroup）
    this.neckGroup = new THREE.Group();
    this.neckGroup.position.set(0, 0.07, 0.30);
    this.chestGroup.add(this.neckGroup);

    const neckMesh = new THREE.Mesh(SHARED_NECK_GEO, this.bodyMat);
    neckMesh.castShadow = true;
    neckMesh.userData.capyId = capyData.id;
    this.neckGroup.add(neckMesh);

    // 5. シャープな角丸スクエアヘッド（headGroup）
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.11, 0.11);
    this.neckGroup.add(this.headGroup);

    this.headMesh = new THREE.Mesh(SHARED_HEAD_GEO, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    // 両耳（頭頂後方コーナーにちょこんと配置）
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    // お顔＆独立下顎関節（jawGroup）
    this._buildCapyFaceParts();

    // 頭上アクセサリー用スロット（平らな頭頂 y=0.175 にピタッと密着）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.172, 0.05);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 6. すっきり3関節の4本足（肩/股 -> ひじ/ひざ -> 足首＆指先）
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
      new THREE.RingGeometry(0.70, 0.78, 36),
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
    this.blinkTimer = 3.0 + Math.random() * 4.2;
    this.isBlinking = false;
    this.earWiggle = 0;
    this.tailWagBoost = 0;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;

    this.headLookTimer = 2.2 + Math.random() * 3.0;
    this.headTargetYaw = 0;
    this.headTargetTilt = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.86;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  /**
   * 球体の膨らみを抑えた、すっきり可愛い3関節脚
   */
  _createArticulatedLeg(side, isFront, capyId) {
    const upperPivot = new THREE.Group();
    if (isFront) {
      upperPivot.position.set(side * 0.20, -0.10, 0.14);
      this.chestGroup.add(upperPivot);
    } else {
      upperPivot.position.set(side * 0.21, -0.10, -0.15);
      this.pelvisGroup.add(upperPivot);
    }

    // 控えめで自然な付け根カバー
    const hipJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.088 : 0.105, 14, 12),
      this.legMat
    );
    hipJoint.scale.set(0.9, 1.0, 1.05);
    hipJoint.userData.capyId = capyId;
    upperPivot.add(hipJoint);

    // 上腕 / 太もも
    const upperLen = 0.16;
    const upperMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.072 : 0.082, upperLen * 0.72, 8, 14),
      this.legMat
    );
    upperMesh.position.set(0, -upperLen * 0.52, 0);
    upperMesh.castShadow = true;
    upperMesh.userData.capyId = capyId;
    upperPivot.add(upperMesh);

    // ひじ / ひざ関節
    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -upperLen, 0);
    upperPivot.add(lowerPivot);

    const kneeJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.066 : 0.070, 12, 10),
      this.legMat
    );
    lowerPivot.add(kneeJoint);

    // 前腕 / すね
    const lowerLen = 0.15;
    const lowerMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.062 : 0.065, lowerLen * 0.72, 8, 14),
      this.legMat
    );
    lowerMesh.position.set(0, -lowerLen * 0.52, 0);
    lowerMesh.castShadow = true;
    lowerMesh.userData.capyId = capyId;
    lowerPivot.add(lowerMesh);

    // 足首＋すっきり足先（3本指）
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -lowerLen, 0.01);
    lowerPivot.add(anklePivot);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 10), this.pawTipMat);
    paw.scale.set(0.98, 0.48, 1.32);
    paw.position.set(0, -0.02, 0.025);
    paw.castShadow = true;
    anklePivot.add(paw);

    [-0.032, 0, 0.032].forEach((tx) => {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6), this.pawTipMat);
      toe.scale.set(0.92, 0.65, 1.25);
      toe.position.set(tx, -0.032, 0.095);
      anklePivot.add(toe);
    });

    return { upperPivot, lowerPivot, anklePivot, side, isFront };
  }

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.195, 0.175, -0.06);
    g.rotation.z = side * -0.26;
    g.rotation.y = side * 0.36;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.legMat);
    outer.scale.set(0.92, 0.98, 0.40);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.55, 0.60, 0.22);
    inner.position.set(0, -0.004, 0.020);
    g.add(inner);
    return g;
  }

  _buildCapyFaceParts() {
    this.eyesNormal = new THREE.Group();
    this.eyesHappy = new THREE.Group();
    this.eyesClosed = new THREE.Group();
    this.headGroup.add(this.eyesNormal, this.eyesHappy, this.eyesClosed);

    const eyeOvalGeo = new THREE.SphereGeometry(0.038, 18, 14);
    const lidBarGeo = new THREE.CapsuleGeometry(0.011, 0.066, 6, 10);
    const sparkGeo = new THREE.SphereGeometry(0.011, 8, 8);
    const arcGeo = new THREE.TorusGeometry(0.040, 0.012, 8, 16, Math.PI * 0.84);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    [-1, 1].forEach((side) => {
      // カピバラらしい高めの側面位置（z=0.14）にピタッと配置
      const eyeTheta = side === 1 ? 0.38 : Math.PI - 0.38;
      const eyeSurf = sampleLoftSurface(HEAD_SLICES, 0.14, eyeTheta, 0.010);
      const lookTarget = eyeSurf.pos.clone().add(eyeSurf.normal);

      const nEye = new THREE.Group();
      nEye.position.copy(eyeSurf.pos);
      nEye.lookAt(lookTarget);

      const oval = new THREE.Mesh(eyeOvalGeo, this.eyeGlossMat);
      oval.scale.set(1.22, 0.80, 0.45);

      const lid = new THREE.Mesh(lidBarGeo, this.lineMat);
      lid.rotation.z = Math.PI / 2;
      lid.position.set(0, 0.020, 0.007);

      const spark = new THREE.Mesh(sparkGeo, whiteMat);
      spark.position.set(side * -0.012, 0.003, 0.018);

      nEye.add(oval, lid, spark);
      this.eyesNormal.add(nEye);

      const hEye = new THREE.Group();
      hEye.position.copy(eyeSurf.pos);
      hEye.lookAt(lookTarget);
      const hArc = new THREE.Mesh(arcGeo, this.lineMat);
      hArc.position.set(0, -0.012, 0.004);
      hArc.rotation.z = Math.PI * 0.08;
      hEye.add(hArc);
      this.eyesHappy.add(hEye);

      const cEye = new THREE.Group();
      cEye.position.copy(eyeSurf.pos);
      cEye.lookAt(lookTarget);
      const cArc = new THREE.Mesh(arcGeo, this.lineMat);
      cArc.position.set(0, 0.014, 0.004);
      cArc.rotation.z = Math.PI + Math.PI * 0.08;
      cEye.add(cArc);
      this.eyesClosed.add(cEye);

      // ほっぺ（すっきり面の頬にふんわりピンク）
      const cheekTheta = side === 1 ? -0.18 : Math.PI + 0.18;
      const cheekSurf = sampleLoftSurface(HEAD_SLICES, 0.17, cheekTheta, 0.006);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), this.cheekMat);
      cheek.scale.set(1.25, 0.68, 0.22);
      cheek.position.copy(cheekSurf.pos);
      cheek.lookAt(cheekSurf.pos.clone().add(cheekSurf.normal));
      this.headGroup.add(cheek);
    });

    // 四角い鼻先前面の鼻穴＆人中＆ω口
    [-1, 1].forEach((side) => {
      const nx = side * 0.066;
      const ny = 0.042;
      const nz = findFrontSurfaceZ(HEAD_SLICES, nx, ny, 0.005);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), this.lineMat);
      nostril.scale.set(1.25, 0.62, 0.42);
      nostril.position.set(nx, ny, nz);
      nostril.rotation.z = side * -0.35;
      nostril.rotation.y = side * 0.22;
      this.headGroup.add(nostril);
    });

    const phY = -0.018;
    const phZ = findFrontSurfaceZ(HEAD_SLICES, 0, phY, 0.004);
    const philtrum = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.062, 6, 8), this.lineMat);
    philtrum.position.set(0, phY, phZ);
    this.headGroup.add(philtrum);

    this.mouthCalm = new THREE.Group();
    const smileArcGeo = new THREE.TorusGeometry(0.032, 0.008, 8, 14, Math.PI * 0.85);
    [-1, 1].forEach((side) => {
      const mx = side * 0.030;
      const my = -0.052;
      const mz = findFrontSurfaceZ(HEAD_SLICES, mx, my, 0.004);
      const m = new THREE.Mesh(smileArcGeo, this.lineMat);
      m.position.set(mx, my, mz);
      m.rotation.z = Math.PI + 0.25;
      this.mouthCalm.add(m);
    });
    this.headGroup.add(this.mouthCalm);

    // 独立下顎関節（もぐもぐ咀嚼）
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.095, 0.36);
    const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.22), this.headMat);
    jawMesh.position.set(0, -0.018, 0.07);
    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xe68484, roughness: 0.7 })
    );
    tongue.scale.set(1.0, 0.42, 0.85);
    tongue.position.set(0, 0.012, 0.15);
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
    const scaleMap = { baby: 0.80, young: 0.94, adult: 1.06, master: 1.16 };
    this.baseScale = scaleMap[capyData.stage] || 0.94;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const pack = getCuteCoatPack(coatInfo);
      this.bodyMat.map = pack.bodyMap;
      this.bodyMat.needsUpdate = true;
      this.headMat.map = pack.headMap;
      this.headMat.needsUpdate = true;
      this.legMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.16);
      this.pawTipMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.28);
      this.tailMat.color.set(coatInfo.bellyHex || coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.45);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#D9968A'), 0.28);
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
        new THREE.SphereGeometry(0.105, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf7b829, roughness: 0.52 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.014, 0.038, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.105, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.046, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.05, 0.10, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.048, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.95 })
      );
      towel.position.set(0, 0.022, 0);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.125, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.085, 0.92));
      this.accessoryMount.add(addYuzu(0.245, 0.7));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.1;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.205, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x633d28, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.055, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.024, 10, 24),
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
        fl.position.set(Math.cos(ang) * 0.175, 0.018, Math.sin(ang) * 0.16);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.044, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.016, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.014;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.075, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      head.position.set(0, 0.155, 0.055);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.145, 0.12);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 }));
      stem.position.set(0, 0.09, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.78, side: THREE.DoubleSide }));
      leaf.position.set(0, 0.105, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.09, 16), goldMat);
      base.position.y = 0.055;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.075, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.108, 0.12, Math.sin(a) * 0.108);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.86) {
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
      this.blinkTimer = this.isBlinking ? 0.16 : 3.0 + Math.random() * 4.4;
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
        this.squishVel = 0.20;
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
        this.root.rotation.y += diff * Math.min(1, dt * 5.2);
      } else {
        this.hasTarget = false;
      }
    }

    this.walkBlend += ((this.isMoving ? 1 : 0) - this.walkBlend) * Math.min(1, dt * 10);
    if (this.walkBlend > 0.01) {
      this.walkPhase += dt * (this.moveSpeed > 1.0 ? 12.0 : 9.0);
    }

    // 4. キョロキョロ＆首傾げ
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 2.2 + Math.random() * 3.2;
      this.headTargetYaw = (Math.random() - 0.5) * 0.44;
      this.headTargetTilt = (Math.random() - 0.5) * 0.18;
    }

    // 5. 全身18関節のポーズ＆歩行
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 4.0);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.5);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.4 : 2.1)) * 0.016;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.22);
    this.rig.scale.set(
      (1 + this.squishAmount * 0.30 - hopStretch * 0.25 - breathe * 0.2) * sc,
      (1 - this.squishAmount * 0.34 + hopStretch * 0.30 + breathe) * sc,
      (1 + this.squishAmount * 0.24 - breathe * 0.14) * sc
    );

    let chestPitch = 0;
    let chestYaw = 0;
    let neckPitch = 0;
    let headPitch = 0;
    let headYaw = this.headTargetYaw;
    let headRoll = this.headTargetTilt;

    if (this.inBath) {
      const bathFloatY = 0.08 - (sc - 0.80) * 0.40;
      this.rig.position.y = bathFloatY + Math.sin(this.time * 1.3) * 0.02;
      this.pelvisGroup.rotation.set(0, 0, Math.sin(this.time * 0.8) * 0.024);
      chestPitch = -0.05;
      neckPitch = -0.09;
      headPitch = -0.08 + Math.sin(this.time * 0.9) * 0.03;
      headYaw = Math.sin(this.time * 0.5) * 0.08;
      headRoll = 0;
      this.frontLegs.forEach((l) => this._lerpLeg(l, -0.55, 1.05, -0.35, k));
      this.backLegs.forEach((l) => this._lerpLeg(l, 0.75, -1.25, 0.45, k));
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.044 + this.hopY;
      this.pelvisGroup.rotation.set(0, w * 0.065, w * 0.04);
      chestYaw = -w * 0.085;
      chestPitch = 0.025 + Math.sin(this.walkPhase * 2) * 0.02;
      neckPitch = 0.04;
      headPitch = Math.sin(this.walkPhase * 2 - 0.6) * 0.055;
      headYaw = 0;
      headRoll = -w * 0.035;

      this.frontLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? 0 : Math.PI);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = swing * 0.50 - lift * 0.16;
        const lX = lift * 0.78;
        const aX = -uX * 0.55 - lift * 0.4;
        this._lerpLeg(l, uX, lX, aX, k * 1.4);
      });

      this.backLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? Math.PI : 0);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = swing * 0.48 - lift * 0.20;
        const lX = -lift * 0.68;
        const aX = lift * 0.45 - swing * 0.25;
        this._lerpLeg(l, uX, lX, aX, k * 1.4);
      });
    } else {
      const dropY = -0.10 * this.sitBlend - 0.22 * this.lieBlend;
      this.rig.position.y = dropY + this.hopY;

      this.pelvisGroup.rotation.x += (-0.28 * this.sitBlend - this.pelvisGroup.rotation.x) * k;
      this.pelvisGroup.rotation.y *= 0.88;
      this.pelvisGroup.rotation.z += ((this.sleeping ? 0.05 : 0) - this.pelvisGroup.rotation.z) * k;

      chestPitch = 0.24 * this.sitBlend + (this.posture === 'graze' ? 0.14 : 0);

      const fU = -0.12 * this.sitBlend - 1.15 * this.lieBlend;
      const fL =  0.14 * this.sitBlend + 2.05 * this.lieBlend;
      const fA = -0.02 * this.sitBlend - 0.75 * this.lieBlend;
      this.frontLegs.forEach((l) => this._lerpLeg(l, fU, fL, fA, k));

      const fold = Math.max(this.sitBlend, this.lieBlend);
      const bU = -1.05 * fold;
      const bL =  1.85 * fold;
      const bA = -0.65 * fold;
      this.backLegs.forEach((l) => this._lerpLeg(l, bU, bL, bA, k));

      if (this.sleeping) {
        neckPitch = 0.20;
        headPitch = 0.16;
        headYaw = 0.18;
        headRoll = 0.10;
      } else if (this.petBlissTimer > 0) {
        neckPitch = -0.16;
        headPitch = -0.12;
        headYaw = Math.sin(this.time * 4.2) * 0.12;
        headRoll = 0.10;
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
    this.neckGroup.rotation.y += (headYaw * 0.4 - this.neckGroup.rotation.y) * Math.min(1, dt * 4);
    this.headGroup.rotation.x += (headPitch - this.headGroup.rotation.x) * k;
    this.headGroup.rotation.y += (headYaw * 0.6 - this.headGroup.rotation.y) * Math.min(1, dt * 4.5);
    this.headGroup.rotation.z += (headRoll - this.headGroup.rotation.z) * Math.min(1, dt * 4.5);

    // 6. 2関節しっぽフリフリ
    const wagSpeed = this.tailWagBoost > 0 ? 18.0 : this.isMoving ? 12.0 : 4.2;
    const wagAmp = this.sleeping ? 0.04 : this.tailWagBoost > 0 ? 0.52 : this.isMoving ? 0.34 : 0.16;
    this.tailRoot.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailTip.rotation.y = Math.sin(this.time * wagSpeed - 0.9) * wagAmp * 0.85;

    // 7. 身震い＆耳ぴくぴく
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z += Math.sin(this.time * 38) * 0.24 * (this.shakeTimer / 0.8);
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.006) this.earWiggle = 0.7;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
      const wig = Math.sin(this.time * 28) * 0.28 * this.earWiggle;
      this.leftEar.rotation.z = 0.26 + wig;
      this.rightEar.rotation.z = -0.26 - wig;
    } else {
      this.leftEar.rotation.z = 0.26;
      this.rightEar.rotation.z = -0.26;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 0.34, 0.12);
    return this.headGroup.localToWorld(v);
  }

  dispose() {
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.legMat.dispose();
    this.pawTipMat.dispose();
    this.tailMat.dispose();
    this.earInnerMat.dispose();
    this.lineMat.dispose();
    this.eyeGlossMat.dispose();
    this.cheekMat.dispose();
    this.selectRing.material.dispose();
  }
}
