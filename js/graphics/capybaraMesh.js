import * as THREE from 'three';

// ==========================================
// 1. ぽってり洋梨型の胴体スライス（お尻が丸く、胸〜首へなめらかに立ち上がる）
// ==========================================
const BODY_SLICES = [
  { z: -0.82, cy: 0.45, rx: 0.01, ry: 0.01, box: 0.10 },
  { z: -0.78, cy: 0.46, rx: 0.21, ry: 0.20, box: 0.14 },
  { z: -0.66, cy: 0.49, rx: 0.37, ry: 0.34, box: 0.18, botFlat: 0.18 },
  { z: -0.44, cy: 0.51, rx: 0.45, ry: 0.40, box: 0.20, botFlat: 0.24, topFlat: 0.10 },
  { z: -0.14, cy: 0.52, rx: 0.44, ry: 0.39, box: 0.20, botFlat: 0.24, topFlat: 0.12 },
  { z:  0.14, cy: 0.54, rx: 0.38, ry: 0.36, box: 0.18, botFlat: 0.18, topFlat: 0.10 },
  { z:  0.34, cy: 0.58, rx: 0.31, ry: 0.31, box: 0.16 },
  { z:  0.46, cy: 0.62, rx: 0.21, ry: 0.22, box: 0.14 },
  { z:  0.51, cy: 0.63, rx: 0.01, ry: 0.01, box: 0.10 },
];

// ==========================================
// 2. カピバラ象徴の「平ら頭頂＋角丸の大きな鼻先」独立ヘッドスライス
// ==========================================
const HEAD_SLICES = [
  { z: -0.26, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.14 },
  { z: -0.22, cy: -0.01, rx: 0.21, ry: 0.20, box: 0.20 },
  { z: -0.10, cy:  0.00, rx: 0.295, ry: 0.255, box: 0.26, topFlat: 0.26 },
  { z:  0.04, cy:  0.01, rx: 0.305, ry: 0.26, box: 0.34, topFlat: 0.34, botFlat: 0.10 },
  { z:  0.20, cy:  0.00, rx: 0.278, ry: 0.248, box: 0.42, topFlat: 0.36, botFlat: 0.16 },
  { z:  0.36, cy: -0.01, rx: 0.242, ry: 0.232, box: 0.50, topFlat: 0.34, botFlat: 0.22 },
  { z:  0.47, cy: -0.02, rx: 0.208, ry: 0.208, box: 0.56, topFlat: 0.28, botFlat: 0.26 },
  { z:  0.53, cy: -0.02, rx: 0.118, ry: 0.128, box: 0.48 },
  { z:  0.555, cy: -0.02, rx: 0.01, ry: 0.01, box: 0.30 },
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
  const p = 1 - (sl.box ?? 0) * 0.36;
  let lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * sl.rx;
  let ly = Math.sign(sa) * Math.pow(Math.abs(sa), p) * sl.ry;

  if (ly > 0 && sl.topFlat > 0) {
    const th = sl.ry * (1 - sl.topFlat);
    if (ly > th) ly = th + (ly - th) * 0.30;
  }
  if (ly < 0 && sl.botFlat > 0) {
    const th = -sl.ry * (1 - sl.botFlat);
    if (ly < th) ly = th + (ly - th) * 0.34;
  }
  return new THREE.Vector3(lx, sl.cy + ly, z);
}

/**
 * 側面パーツ（目・ほっぺ）用の厳密な表面位置＆外向き法線計算
 */
function sampleLoftSurface(slices, z, theta, offset = 0.012) {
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

/**
 * 正面パーツ（鼻の穴・人中・ω口）用の厳密な前端Z座標算出（埋没・浮きをゼロ化）
 */
function findFrontSurfaceZ(slices, x, y, offset = 0.008) {
  let lo = 0.40;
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

/**
 * 胴体＆頭部用のやわらかな絵本風グラデーションテクスチャ（鼻先だけふんわり濃く上品に）
 */
const coatPackCache = new Map();
function getCuteCoatPack(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (coatPackCache.has(key)) return coatPackCache.get(key);

  const W = 256;
  const H = 256;
  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#C4956A');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#E5C9A8');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#7D5336').lerp(bodyCol, 0.42);

  // 胴体テクスチャ（u=0.25 背中, u=0.75 お腹）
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

  // 頭部テクスチャ（同じベース＋鼻先の先端だけふんわりベルベットグラデーション）
  const hc = document.createElement('canvas');
  hc.width = W;
  hc.height = H;
  const hctx = hc.getContext('2d');
  hctx.drawImage(bc, 0, 0);

  const sr = Math.round(snoutCol.r * 255);
  const sg = Math.round(snoutCol.g * 255);
  const sb = Math.round(snoutCol.b * 255);
  const sGrad = hctx.createLinearGradient(0, 0, 0, H * 0.34);
  sGrad.addColorStop(0.0, `rgba(${sr},${sg},${sb},0.62)`);
  sGrad.addColorStop(0.45, `rgba(${sr},${sg},${sb},0.22)`);
  sGrad.addColorStop(1.0, `rgba(${sr},${sg},${sb},0.0)`);
  hctx.fillStyle = sGrad;
  hctx.fillRect(0, 0, W, H * 0.34);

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

const SHARED_BODY_GEO = createLoftGeometry(BODY_SLICES, 40);
const SHARED_HEAD_GEO = createLoftGeometry(HEAD_SLICES, 40);
const SHARED_LEG_GEO = new THREE.CapsuleGeometry(0.092, 0.14, 8, 16);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.084, 16, 12);
const SHARED_TAIL_GEO = new THREE.SphereGeometry(0.095, 16, 12);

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
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.2),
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
      opacity: 0.54,
    });

    // 1. ぽってり洋梨型ボディ
    this.bodyGroup = new THREE.Group();
    this.rig.add(this.bodyGroup);

    this.bodyMesh = new THREE.Mesh(SHARED_BODY_GEO, this.bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.userData.capyId = capyData.id;
    this.bodyGroup.add(this.bodyMesh);

    // 2. ちょこんと可愛い4本足（ぷにっと足先＆小さな指ディテール）
    this.legs = [];
    const legSpecs = [
      { x: -0.22, y: 0.25, z:  0.22, front: true },
      { x:  0.22, y: 0.25, z:  0.22, front: true },
      { x: -0.24, y: 0.25, z: -0.44, front: false },
      { x:  0.24, y: 0.25, z: -0.44, front: false },
    ];
    for (const sp of legSpecs) {
      const pivot = new THREE.Group();
      pivot.position.set(sp.x, sp.y, sp.z);

      const leg = new THREE.Mesh(SHARED_LEG_GEO, this.legMat);
      leg.position.set(0, -0.095, 0);
      leg.castShadow = true;
      leg.userData.capyId = capyData.id;
      pivot.add(leg);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), this.pawTipMat);
      paw.scale.set(1.0, 0.52, 1.24);
      paw.position.set(0, -0.20, 0.02);
      pivot.add(paw);

      // ぷにっと3つの可愛い指先
      [-0.036, 0, 0.036].forEach((tx) => {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), this.pawTipMat);
        toe.scale.set(0.95, 0.72, 1.2);
        toe.position.set(tx, -0.215, 0.11);
        pivot.add(toe);
      });

      this.rig.add(pivot);
      this.legs.push({ pivot, front: sp.front });
    }

    // 3. お尻のぷりぷり揺れる丸しっぽ！
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.48, -0.78);
    const tailMesh = new THREE.Mesh(SHARED_TAIL_GEO, this.tailMat);
    tailMesh.scale.set(0.95, 0.9, 1.25);
    tailMesh.position.set(0, 0.02, -0.055);
    tailMesh.castShadow = true;
    tailMesh.userData.capyId = capyData.id;
    this.tailGroup.add(tailMesh);
    this.bodyGroup.add(this.tailGroup);

    // 4. 独立して首振り・傾げができる「カピバラらしい四角丸ヘッド」！
    this.headBasePos = new THREE.Vector3(0, 0.72, 0.36);
    this.headGroup = new THREE.Group();
    this.headGroup.position.copy(this.headBasePos);
    this.rig.add(this.headGroup);

    this.headMesh = new THREE.Mesh(SHARED_HEAD_GEO, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    // 頭の上後ろコーナーにちょこんと両耳（目・鼻と横一直線の本物バランス）
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    // ゆるかわ＆カピバラらしい立体顔パーツ
    this._buildCapyFaceParts();

    // 頭上アクセサリー用スロット（平らな頭頂にピタッと乗って首と一緒に動く！）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.205, 0.04);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 足元の選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.80, 36),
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

    // アニメーション＆表情・首振りステート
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

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.22, 0.195, -0.07);
    g.rotation.z = side * -0.28;
    g.rotation.y = side * 0.36;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.legMat);
    outer.scale.set(0.92, 0.98, 0.44);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.55, 0.60, 0.24);
    inner.position.set(0, -0.004, 0.024);
    g.add(inner);
    return g;
  }

  _buildCapyFaceParts() {
    this.eyesNormal = new THREE.Group();
    this.eyesHappy = new THREE.Group();
    this.eyesClosed = new THREE.Group();
    this.headGroup.add(this.eyesNormal, this.eyesHappy, this.eyesClosed);

    const eyeOvalGeo = new THREE.SphereGeometry(0.043, 18, 14);
    const lidBarGeo = new THREE.CapsuleGeometry(0.013, 0.072, 6, 10);
    const sparkGeo = new THREE.SphereGeometry(0.012, 8, 8);
    const arcGeo = new THREE.TorusGeometry(0.045, 0.014, 8, 16, Math.PI * 0.84);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // 左右の目＆ピンクほっぺを頭部の正確な表面＋外向き法線に配置
    [-1, 1].forEach((side) => {
      // カピバラらしい高めの位置（z=0.16, 上寄り）に優しいアーモンド瞳を配置
      const eyeTheta = side === 1 ? 0.44 : Math.PI - 0.44;
      const eyeSurf = sampleLoftSurface(HEAD_SLICES, 0.16, eyeTheta, 0.011);
      const lookTarget = eyeSurf.pos.clone().add(eyeSurf.normal);

      // ① 通常：ツヤあるつぶらな焦げ茶瞳＋まったり上まぶたライン＋きらりハイライト
      const nEye = new THREE.Group();
      nEye.position.copy(eyeSurf.pos);
      nEye.lookAt(lookTarget);

      const oval = new THREE.Mesh(eyeOvalGeo, this.eyeGlossMat);
      oval.scale.set(1.18, 0.84, 0.48);

      const lid = new THREE.Mesh(lidBarGeo, this.lineMat);
      lid.rotation.z = Math.PI / 2;
      lid.position.set(0, 0.024, 0.008);

      const spark = new THREE.Mesh(sparkGeo, whiteMat);
      spark.position.set(side * -0.014, 0.004, 0.020);

      nEye.add(oval, lid, spark);
      this.eyesNormal.add(nEye);

      // ② ごきげん：にっこりアーチ目（⌒）
      const hEye = new THREE.Group();
      hEye.position.copy(eyeSurf.pos);
      hEye.lookAt(lookTarget);
      const hArc = new THREE.Mesh(arcGeo, this.lineMat);
      hArc.position.set(0, -0.014, 0.004);
      hArc.rotation.z = Math.PI * 0.08;
      hEye.add(hArc);
      this.eyesHappy.add(hEye);

      // ③ うっとり・ゆず湯・お昼寝・まばたき：ゆる閉じ目（︶）
      const cEye = new THREE.Group();
      cEye.position.copy(eyeSurf.pos);
      cEye.lookAt(lookTarget);
      const cArc = new THREE.Mesh(arcGeo, this.lineMat);
      cArc.position.set(0, 0.016, 0.004);
      cArc.rotation.z = Math.PI + Math.PI * 0.08;
      cEye.add(cArc);
      this.eyesClosed.add(cEye);

      // ふんわりピンクのほっぺ（目のすぐ下のぷっくり頬）
      const cheekTheta = side === 1 ? -0.14 : Math.PI + 0.14;
      const cheekSurf = sampleLoftSurface(HEAD_SLICES, 0.19, cheekTheta, 0.007);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), this.cheekMat);
      cheek.scale.set(1.26, 0.72, 0.24);
      cheek.position.copy(cheekSurf.pos);
      cheek.lookAt(cheekSurf.pos.clone().add(cheekSurf.normal));
      this.headGroup.add(cheek);
    });

    // --- 四角丸マズル前面のハの字鼻穴＆ゆる〜い ω 口（findFrontSurfaceZで絶対密着） ---
    [-1, 1].forEach((side) => {
      const nx = side * 0.072;
      const ny = 0.042;
      const nz = findFrontSurfaceZ(HEAD_SLICES, nx, ny, 0.005);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), this.lineMat);
      nostril.scale.set(1.22, 0.65, 0.45);
      nostril.position.set(nx, ny, nz);
      nostril.rotation.z = side * -0.35;
      nostril.rotation.y = side * 0.25;
      this.headGroup.add(nostril);
    });

    const phY = -0.022;
    const phZ = findFrontSurfaceZ(HEAD_SLICES, 0, phY, 0.004);
    const philtrum = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.068, 6, 8), this.lineMat);
    philtrum.position.set(0, phY, phZ);
    this.headGroup.add(philtrum);

    this.mouthCalm = new THREE.Group();
    const smileArcGeo = new THREE.TorusGeometry(0.036, 0.009, 8, 14, Math.PI * 0.85);
    [-1, 1].forEach((side) => {
      const mx = side * 0.034;
      const my = -0.058;
      const mz = findFrontSurfaceZ(HEAD_SLICES, mx, my, 0.004);
      const m = new THREE.Mesh(smileArcGeo, this.lineMat);
      m.position.set(mx, my, mz);
      m.rotation.z = Math.PI + 0.25;
      this.mouthCalm.add(m);
    });
    this.headGroup.add(this.mouthCalm);

    const moZ = findFrontSurfaceZ(HEAD_SLICES, 0, -0.082, 0.006);
    this.mouthOpen = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe07e7e, roughness: 0.7 })
    );
    this.mouthOpen.scale.set(1.05, 0.85, 0.42);
    this.mouthOpen.position.set(0, -0.082, moZ);
    this.mouthOpen.visible = false;
    this.headGroup.add(this.mouthOpen);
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
      const pack = getCuteCoatPack(coatInfo);
      this.bodyMat.map = pack.bodyMap;
      this.bodyMat.needsUpdate = true;
      this.headMat.map = pack.headMap;
      this.headMat.needsUpdate = true;
      this.legMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.2);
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

    const addYuzu = (yOffset = 0.09, scale = 1.0) => {
      const yg = new THREE.Group();
      yg.position.set(0, yOffset, 0);
      yg.scale.setScalar(scale);

      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.115, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf7b829, roughness: 0.52 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.015, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.115, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.055, 0.108, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.205, 0.056, 18),
        new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.95 })
      );
      towel.scale.set(1.12, 1.0, 0.88);
      towel.position.set(0, 0.025, 0);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.138, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.095, 0.92));
      this.accessoryMount.add(addYuzu(0.27, 0.7));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.1;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.225, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x633d28, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.06, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.175, 0.026, 10, 24),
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
        fl.position.set(Math.cos(ang) * 0.195, 0.02, Math.sin(ang) * 0.18);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.048, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.018, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.016;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.08, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      head.position.set(0, 0.165, 0.06);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.06, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.155, 0.13);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 }));
      stem.position.set(0, 0.095, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.78, side: THREE.DoubleSide }));
      leaf.position.set(0, 0.11, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.1, 16), goldMat);
      base.position.y = 0.06;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.085, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.12, 0.135, Math.sin(a) * 0.12);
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

  update(dt) {
    this.time += dt;

    // 1. まばたき＆表情切替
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
      const open = Math.sin(this.time * 10.5) > 0.1;
      this.mouthOpen.visible = open;
      this.mouthCalm.visible = !open;
    } else {
      this.mouthOpen.visible = false;
      this.mouthCalm.visible = true;
    }

    // 2. ホップ物理＆弾力
    if (this.hopY > 0 || this.hopVel !== 0) {
      this.hopVel -= 14.5 * dt;
      this.hopY += this.hopVel * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopVel = 0;
        this.squishVel = 0.22;
      }
    }

    const force = -125 * this.squishAmount - 12 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    // 3. ちょこちょこ可愛い移動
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
      this.walkPhase += dt * (this.moveSpeed > 1.0 ? 12.5 : 9.4);
    }

    // 4. 独立ヘッドのキョロキョロ＆首傾げタイマー
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 2.2 + Math.random() * 3.4;
      this.headTargetYaw = (Math.random() - 0.5) * 0.42;
      this.headTargetTilt = (Math.random() - 0.5) * 0.16;
    }

    // 5. ポーズ・呼吸・歩行
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 4.0);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.5);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.4 : 2.1)) * 0.02;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.24);
    const flatY = 1 - 0.06 * this.sitBlend - 0.12 * this.lieBlend;
    const wideX = 1 + 0.04 * this.sitBlend + 0.08 * this.lieBlend;

    this.rig.scale.set(
      (1 + this.squishAmount * 0.40 - hopStretch * 0.30 - breathe * 0.25) * wideX * sc,
      (1 - this.squishAmount * 0.42 + hopStretch * 0.36 + breathe) * flatY * sc,
      (1 + this.squishAmount * 0.32 - breathe * 0.18) * sc
    );

    let targetHeadPitch = 0;
    let targetHeadYaw = this.headTargetYaw;
    let targetHeadRoll = this.headTargetTilt;

    if (this.inBath) {
      // ベビーでも大人でもゆず湯の水面からちょうど可愛くお顔が出る高さに自動調整！
      const bathFloatY = 0.08 - (sc - 0.78) * 0.42;
      this.rig.position.y = bathFloatY + Math.sin(this.time * 1.3) * 0.022;
      this.bodyGroup.rotation.x = 0;
      this.rig.rotation.z = Math.sin(this.time * 0.8) * 0.025;
      this.legs.forEach((l) => (l.pivot.rotation.x = 0.65));
      targetHeadPitch = -0.15 + Math.sin(this.time * 0.9) * 0.03;
      targetHeadYaw = Math.sin(this.time * 0.5) * 0.08;
      targetHeadRoll = 0;
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.05 + this.hopY;
      this.bodyGroup.rotation.x = 0;
      this.rig.rotation.z = w * 0.048;
      const stride = 0.54;
      this.legs[0].pivot.rotation.x = w * stride;
      this.legs[3].pivot.rotation.x = w * stride;
      this.legs[1].pivot.rotation.x = -w * stride;
      this.legs[2].pivot.rotation.x = -w * stride;

      // 歩くリズムに合わせて頭がちょこちょこ頷く！
      targetHeadPitch = 0.05 + Math.sin(this.walkPhase * 2) * 0.06;
      targetHeadYaw = 0;
      targetHeadRoll = -w * 0.04;
    } else {
      const dropY = -0.07 * this.sitBlend - 0.14 * this.lieBlend;
      this.rig.position.y = dropY + this.hopY;
      this.bodyGroup.rotation.x = -0.18 * this.sitBlend; // 犬座りでお尻ペタン＆胸アップ！
      this.rig.rotation.z += ((this.sleeping ? 0.05 : 0) - this.rig.rotation.z) * Math.min(1, dt * 4);

      const frontFold = -1.1 * this.lieBlend;
      const backFold = 1.15 * Math.max(this.sitBlend, this.lieBlend);
      this.legs[0].pivot.rotation.x += (frontFold - this.legs[0].pivot.rotation.x) * Math.min(1, dt * 5);
      this.legs[1].pivot.rotation.x += (frontFold - this.legs[1].pivot.rotation.x) * Math.min(1, dt * 5);
      this.legs[2].pivot.rotation.x += (backFold - this.legs[2].pivot.rotation.x) * Math.min(1, dt * 5);
      this.legs[3].pivot.rotation.x += (backFold - this.legs[3].pivot.rotation.x) * Math.min(1, dt * 5);

      if (this.sleeping) {
        targetHeadPitch = 0.24;
        targetHeadYaw = 0.16;
        targetHeadRoll = 0.08;
      } else if (this.petBlissTimer > 0) {
        // なでられるとうっとり見上げて甘える！
        targetHeadPitch = -0.18;
        targetHeadYaw = Math.sin(this.time * 4.5) * 0.1;
        targetHeadRoll = 0.08;
      } else if (this.posture === 'graze') {
        targetHeadPitch = 0.36 + Math.sin(this.time * 8.5) * 0.045;
        targetHeadYaw = Math.sin(this.time * 1.8) * 0.12;
        targetHeadRoll = 0;
      } else if (this.sitBlend > 0.2) {
        targetHeadPitch = -0.08 * this.sitBlend;
      }
    }

    // 独立ヘッドの位置・回転を滑らかに補間
    const hY = this.headBasePos.y + 0.05 * this.sitBlend - 0.06 * this.lieBlend;
    const hZ = this.headBasePos.z - 0.03 * this.sitBlend;
    this.headGroup.position.y += (hY - this.headGroup.position.y) * Math.min(1, dt * 5);
    this.headGroup.position.z += (hZ - this.headGroup.position.z) * Math.min(1, dt * 5);
    this.headGroup.rotation.x += (targetHeadPitch - this.headGroup.rotation.x) * Math.min(1, dt * 5.5);
    this.headGroup.rotation.y += (targetHeadYaw - this.headGroup.rotation.y) * Math.min(1, dt * 4.0);
    this.headGroup.rotation.z += (targetHeadRoll - this.headGroup.rotation.z) * Math.min(1, dt * 4.5);

    // 6. しっぽフリフリ
    const wagSpeed = this.tailWagBoost > 0 ? 18.0 : this.isMoving ? 12.0 : 4.2;
    const wagAmp = this.sleeping ? 0.05 : this.tailWagBoost > 0 ? 0.54 : this.isMoving ? 0.36 : 0.18;
    this.tailGroup.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailGroup.rotation.x = 0.15 + Math.abs(Math.cos(this.time * wagSpeed)) * wagAmp * 0.35;

    // 7. 身震い＆耳ぴくぴく
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z += Math.sin(this.time * 38) * 0.22 * (this.shakeTimer / 0.8);
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.006) this.earWiggle = 0.7;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
      const wig = Math.sin(this.time * 28) * 0.28 * this.earWiggle;
      this.leftEar.rotation.z = 0.28 + wig;
      this.rightEar.rotation.z = -0.28 - wig;
    } else {
      this.leftEar.rotation.z = 0.28;
      this.rightEar.rotation.z = -0.28;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, (1.24 + this.hopY) * (this.baseScale || 1), 0.54);
    return this.root.localToWorld(v);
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
