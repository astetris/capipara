import * as THREE from 'three';

/**
 * ゆるかわ「角丸・長め俵型」シルエット定義
 * ・横幅をスリムに（rx max 0.43）、前後にしっかり長く（-0.88 〜 +0.92）
 * ・首のあたりにわずかなライン＆頭頂〜鼻先は角丸の食パン型で「カピバラさん」風の可愛さに！
 */
const KAWAII_SLICES = [
  { z: -0.88, cy: 0.47, rx: 0.01, ry: 0.01, box: 0.20 },
  { z: -0.84, cy: 0.47, rx: 0.19, ry: 0.18, box: 0.24 },
  { z: -0.74, cy: 0.48, rx: 0.34, ry: 0.32, box: 0.28 },
  { z: -0.56, cy: 0.50, rx: 0.42, ry: 0.38, box: 0.30, botFlat: 0.26, topFlat: 0.12 },
  { z: -0.26, cy: 0.50, rx: 0.43, ry: 0.39, box: 0.32, botFlat: 0.30, topFlat: 0.16 },
  { z:  0.04, cy: 0.51, rx: 0.41, ry: 0.38, box: 0.32, botFlat: 0.28, topFlat: 0.16 },
  { z:  0.26, cy: 0.53, rx: 0.37, ry: 0.35, box: 0.34, botFlat: 0.22, topFlat: 0.18 }, // ゆるい首くびれ
  { z:  0.48, cy: 0.58, rx: 0.37, ry: 0.34, box: 0.38, botFlat: 0.20, topFlat: 0.26 }, // ふっくら顔・平ら頭頂
  { z:  0.70, cy: 0.57, rx: 0.32, ry: 0.30, box: 0.46, botFlat: 0.26, topFlat: 0.26 }, // 角丸の可愛い鼻先
  { z:  0.85, cy: 0.55, rx: 0.23, ry: 0.22, box: 0.50, botFlat: 0.28, topFlat: 0.22 },
  { z:  0.91, cy: 0.54, rx: 0.11, ry: 0.11, box: 0.44 },
  { z:  0.935, cy: 0.54, rx: 0.01, ry: 0.01, box: 0.30 },
];

function evalSliceAt(z) {
  if (z <= KAWAII_SLICES[0].z) return KAWAII_SLICES[0];
  const last = KAWAII_SLICES[KAWAII_SLICES.length - 1];
  if (z >= last.z) return last;
  for (let i = 0; i < KAWAII_SLICES.length - 1; i++) {
    const a = KAWAII_SLICES[i];
    const b = KAWAII_SLICES[i + 1];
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

function sampleBodyPoint(z, theta) {
  const sl = evalSliceAt(z);
  const ca = Math.cos(theta);
  const sa = Math.sin(theta);
  // スーパー楕円で角丸長方形っぽい「カピバラさん」感を作る
  const p = 1 - (sl.box ?? 0) * 0.36;
  let lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * sl.rx;
  let ly = Math.sign(sa) * Math.pow(Math.abs(sa), p) * sl.ry;

  if (ly > 0 && sl.topFlat > 0) {
    const th = sl.ry * (1 - sl.topFlat);
    if (ly > th) ly = th + (ly - th) * 0.35;
  }
  if (ly < 0 && sl.botFlat > 0) {
    const th = -sl.ry * (1 - sl.botFlat);
    if (ly < th) ly = th + (ly - th) * 0.35;
  }
  return new THREE.Vector3(lx, sl.cy + ly, z);
}

/**
 * 指定 (z, theta) のボディ表面座標＋外向き法線を厳密計算（顔パーツ埋没をゼロ化）
 */
function sampleBodySurface(z, theta, offset = 0.012) {
  const p = sampleBodyPoint(z, theta);
  const epsT = 0.015;
  const epsZ = 0.01;
  const dTheta = sampleBodyPoint(z, theta + epsT).sub(sampleBodyPoint(z, theta - epsT));
  const dZ = sampleBodyPoint(z + epsZ, theta).sub(sampleBodyPoint(z - epsZ, theta));
  const normal = new THREE.Vector3().crossVectors(dTheta, dZ).normalize();

  const sl = evalSliceAt(z);
  const outward = new THREE.Vector3(p.x, p.y - sl.cy, 0);
  if (normal.dot(outward) < 0) normal.negate();

  return {
    pos: p.clone().addScaledVector(normal, offset),
    normal,
  };
}

function createKawaiiBodyGeometry() {
  const radialSegs = 42;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s < KAWAII_SLICES.length; s++) {
    const sl = KAWAII_SLICES[s];
    const v = s / (KAWAII_SLICES.length - 1);
    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs;
      const theta = u * Math.PI * 2;
      const p = sampleBodyPoint(sl.z, theta);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let s = 0; s < KAWAII_SLICES.length - 1; s++) {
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
 * ふんわり優しいぬいぐるみグラデーション（鼻先だけごく自然にワントーン柔らか仕上げ）
 */
const kawaiiCoatTexCache = new Map();
function getKawaiiCoatTexture(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (kawaiiCoatTexCache.has(key)) return kawaiiCoatTexCache.get(key);

  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#C4956A');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#E2C5A3');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#7D5336').lerp(bodyCol, 0.55);

  // 横方向：背中とお腹のやさしいグラデーション（u=0.25 背中, u=0.75 お腹）
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.0, '#' + bodyCol.getHexString());
  g.addColorStop(0.25, '#' + bodyCol.getHexString());
  g.addColorStop(0.55, '#' + bodyCol.getHexString());
  g.addColorStop(0.75, '#' + bellyCol.getHexString());
  g.addColorStop(0.95, '#' + bodyCol.getHexString());
  g.addColorStop(1.0, '#' + bodyCol.getHexString());
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 縦方向：鼻先の先端（Canvas上端 v≈1）だけうっすら自然に陰影をつけて上品に！
  const snoutRgba0 = `rgba(${Math.round(snoutCol.r * 255)},${Math.round(snoutCol.g * 255)},${Math.round(snoutCol.b * 255)},0.48)`;
  const snoutRgba1 = `rgba(${Math.round(snoutCol.r * 255)},${Math.round(snoutCol.g * 255)},${Math.round(snoutCol.b * 255)},0.0)`;
  const sg = ctx.createLinearGradient(0, 0, 0, H * 0.24);
  sg.addColorStop(0.0, snoutRgba0);
  sg.addColorStop(0.55, snoutRgba1);
  sg.addColorStop(1.0, snoutRgba1);
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, W, H * 0.24);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  kawaiiCoatTexCache.set(key, tex);
  return tex;
}

const SHARED_KAWAII_BODY = createKawaiiBodyGeometry();
const SHARED_LEG_GEO = new THREE.CapsuleGeometry(0.088, 0.13, 8, 16);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.086, 16, 12);
const SHARED_TAIL_GEO = new THREE.SphereGeometry(0.095, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    this.bodyMat = new THREE.MeshStandardMaterial({
      map: getKawaiiCoatTexture(coatInfo),
      roughness: 0.9,
      metalness: 0.0,
    });

    this.legMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.22),
      roughness: 0.9,
      metalness: 0.0,
    });

    this.pawTipMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.25),
      roughness: 0.9,
    });

    this.tailMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bellyHex || coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.45),
      roughness: 0.92,
    });

    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#D48E82'), 0.25),
      roughness: 0.94,
    });

    this.lineMat = new THREE.MeshStandardMaterial({
      color: 0x351e12,
      roughness: 0.42,
      metalness: 0.0,
    });

    this.cheekMat = new THREE.MeshBasicMaterial({
      color: 0xf79994,
      transparent: true,
      opacity: 0.56,
    });

    // 1. スリム角丸のゆるかわボディ
    this.bodyMesh = new THREE.Mesh(SHARED_KAWAII_BODY, this.bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.userData.capyId = capyData.id;
    this.rig.add(this.bodyMesh);
    this.headMesh = this.bodyMesh;

    // 2. ちょこんと可愛い短足4本（足先にちょっぴり濃いアクセント）
    this.legs = [];
    const legSpecs = [
      { x: -0.21, y: 0.23, z:  0.34, front: true },
      { x:  0.21, y: 0.23, z:  0.34, front: true },
      { x: -0.22, y: 0.23, z: -0.44, front: false },
      { x:  0.22, y: 0.23, z: -0.44, front: false },
    ];
    for (const sp of legSpecs) {
      const pivot = new THREE.Group();
      pivot.position.set(sp.x, sp.y, sp.z);

      const leg = new THREE.Mesh(SHARED_LEG_GEO, this.legMat);
      leg.position.set(0, -0.09, 0);
      leg.castShadow = true;
      leg.userData.capyId = capyData.id;
      pivot.add(leg);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), this.pawTipMat);
      paw.scale.set(1.0, 0.52, 1.18);
      paw.position.set(0, -0.19, 0.015);
      pivot.add(paw);

      this.rig.add(pivot);
      this.legs.push({ pivot, front: sp.front });
    }

    // 3. お尻にちょこんと可愛い「ぷりぷり揺れる丸しっぽ」！
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.49, -0.84);
    const tailMesh = new THREE.Mesh(SHARED_TAIL_GEO, this.tailMat);
    tailMesh.scale.set(0.95, 0.88, 1.25);
    tailMesh.position.set(0, 0.02, -0.055);
    tailMesh.castShadow = true;
    tailMesh.userData.capyId = capyData.id;
    this.tailGroup.add(tailMesh);
    this.rig.add(this.tailGroup);

    // 4. ちょこんと小さくて可愛い両耳
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.rig.add(this.leftEar, this.rightEar);

    // 5. ゆるかわ立体お顔（表面にピタッと配置・埋没ゼロ）
    this._buildKawaiiFaceParts();

    // 6. 頭上アクセサリー用スロット（新しい頭頂高さ y=0.87 にピタッと密着）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.865, 0.48);
    this.rig.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 選択リング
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

    // アニメーション＆行動ステート
    this.time = Math.random() * 12;
    this.walkPhase = Math.random() * 6;
    this.walkBlend = 0;
    this.blinkTimer = 3.2 + Math.random() * 4.2;
    this.isBlinking = false;
    this.earWiggle = 0;
    this.tailWagBoost = 0;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;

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
    g.position.set(side * 0.245, 0.845, 0.36);
    g.rotation.z = side * -0.32;
    g.rotation.y = side * 0.22;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.legMat);
    outer.scale.set(0.95, 0.95, 0.48);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.56, 0.56, 0.26);
    inner.position.set(0, -0.004, 0.026);
    g.add(inner);
    return g;
  }

  _buildKawaiiFaceParts() {
    this.faceGroup = new THREE.Group();
    this.rig.add(this.faceGroup);

    this.eyesNormal = new THREE.Group();
    this.eyesHappy = new THREE.Group();
    this.eyesClosed = new THREE.Group();
    this.faceGroup.add(this.eyesNormal, this.eyesHappy, this.eyesClosed);

    const eyeLineGeo = new THREE.CapsuleGeometry(0.017, 0.082, 6, 12);
    const eyeDotGeo = new THREE.SphereGeometry(0.026, 14, 12);
    const eyeSparkGeo = new THREE.SphereGeometry(0.009, 8, 8);
    const arcGeo = new THREE.TorusGeometry(0.046, 0.015, 8, 16, Math.PI * 0.82);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // 左右の目＆ピンクほっぺを正確な表面＋外向き法線へピタッと配置
    [-1, 1].forEach((side) => {
      // 目：頭部の斜め前（z=0.67, 上寄り）に可愛く配置（正面からも横顔からも抜群に可愛い！）
      const eyeTheta = side === 1 ? 0.54 : Math.PI - 0.54;
      const eyeSurf = sampleBodySurface(0.67, eyeTheta, 0.012);
      const lookTarget = eyeSurf.pos.clone().add(eyeSurf.normal);

      // ① 通常：「カピバラさん」風のまったり横線目＋つぶらな瞳＆きらりハイライト
      const nEye = new THREE.Group();
      nEye.position.copy(eyeSurf.pos);
      nEye.lookAt(lookTarget);

      const bar = new THREE.Mesh(eyeLineGeo, this.lineMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.008, 0);

      const pupil = new THREE.Mesh(eyeDotGeo, this.lineMat);
      pupil.scale.set(1.05, 0.9, 0.6);
      pupil.position.set(0, -0.011, 0.004);

      const spark = new THREE.Mesh(eyeSparkGeo, whiteMat);
      spark.position.set(-0.01, -0.004, 0.019);

      nEye.add(bar, pupil, spark);
      this.eyesNormal.add(nEye);

      // ② ごきげん：にっこりアーチ目（⌒）
      const hEye = new THREE.Group();
      hEye.position.copy(eyeSurf.pos);
      hEye.lookAt(lookTarget);
      const hArc = new THREE.Mesh(arcGeo, this.lineMat);
      hArc.position.set(0, -0.016, 0);
      hArc.rotation.z = Math.PI * 0.09;
      hEye.add(hArc);
      this.eyesHappy.add(hEye);

      // ③ うっとり・ゆず湯・睡眠・まばたき：ゆる閉じ目（︶）
      const cEye = new THREE.Group();
      cEye.position.copy(eyeSurf.pos);
      cEye.lookAt(lookTarget);
      const cArc = new THREE.Mesh(arcGeo, this.lineMat);
      cArc.position.set(0, 0.016, 0);
      cArc.rotation.z = Math.PI + Math.PI * 0.09;
      cEye.add(cArc);
      this.eyesClosed.add(cEye);

      // ふんわりピンクのほっぺ（目のすぐ斜め下）
      const cheekTheta = side === 1 ? 0.14 : Math.PI - 0.14;
      const cheekSurf = sampleBodySurface(0.64, cheekTheta, 0.008);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), this.cheekMat);
      cheek.scale.set(1.28, 0.72, 0.24);
      cheek.position.copy(cheekSurf.pos);
      cheek.lookAt(cheekSurf.pos.clone().add(cheekSurf.normal));
      this.faceGroup.add(cheek);
    });

    // --- 鼻先（z ≈ 0.925）：ちょこんと上品なハの字鼻穴＆ゆる〜い ω 口 ---
    [-1, 1].forEach((side) => {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), this.lineMat);
      n.scale.set(1.18, 0.68, 0.55);
      n.position.set(side * 0.062, 0.59, 0.915);
      n.rotation.z = side * -0.32;
      this.faceGroup.add(n);
    });

    const philtrum = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.009, 0.062, 6, 8),
      this.lineMat
    );
    philtrum.position.set(0, 0.525, 0.934);
    this.faceGroup.add(philtrum);

    this.mouthCalm = new THREE.Group();
    const smileArcGeo = new THREE.TorusGeometry(0.034, 0.0095, 8, 14, Math.PI * 0.85);
    [-1, 1].forEach((side) => {
      const m = new THREE.Mesh(smileArcGeo, this.lineMat);
      m.position.set(side * 0.032, 0.492, 0.924);
      m.rotation.z = Math.PI + 0.25;
      this.mouthCalm.add(m);
    });
    this.faceGroup.add(this.mouthCalm);

    this.mouthOpen = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xdf7b7b, roughness: 0.7 })
    );
    this.mouthOpen.scale.set(1.05, 0.85, 0.45);
    this.mouthOpen.position.set(0, 0.468, 0.922);
    this.mouthOpen.visible = false;
    this.faceGroup.add(this.mouthOpen);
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
    this.tailWagBoost = 2.5;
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
      this.bodyMat.map = getKawaiiCoatTexture(coatInfo);
      this.bodyMat.needsUpdate = true;
      this.legMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.22);
      this.pawTipMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.25);
      this.tailMat.color.set(coatInfo.bellyHex || coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.45);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#D48E82'), 0.25);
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
        new THREE.CylinderGeometry(0.19, 0.21, 0.058, 18),
        new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.95 })
      );
      towel.scale.set(1.12, 1.0, 0.88);
      towel.position.set(0, 0.025, 0);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.14, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.095, 0.92));
      this.accessoryMount.add(addYuzu(0.27, 0.7));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.1;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x633d28, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.06, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.026, 10, 24),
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
        fl.position.set(Math.cos(ang) * 0.2, 0.02, Math.sin(ang) * 0.18);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.05, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.019, 8, 8),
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
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.78, side: THREE.DoubleSide }));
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
      this.blinkTimer = this.isBlinking ? 0.16 : 3.2 + Math.random() * 4.5;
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

    // 2. ホップ＆弾力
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

    // 3. ちょこちょこ移動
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

    // 4. ポーズ・呼吸・歩行
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 4.0);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.5);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.4 : 2.1)) * 0.02;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.24);
    const flatY = 1 - 0.07 * this.sitBlend - 0.14 * this.lieBlend;
    const wideX = 1 + 0.04 * this.sitBlend + 0.08 * this.lieBlend;

    this.rig.scale.set(
      (1 + this.squishAmount * 0.42 - hopStretch * 0.32 - breathe * 0.28) * wideX * sc,
      (1 - this.squishAmount * 0.45 + hopStretch * 0.38 + breathe) * flatY * sc,
      (1 + this.squishAmount * 0.35 - breathe * 0.18) * sc
    );

    if (this.inBath) {
      this.rig.position.y = -0.15 + Math.sin(this.time * 1.3) * 0.024;
      this.rig.rotation.x = -0.07;
      this.rig.rotation.z = Math.sin(this.time * 0.8) * 0.028;
      this.legs.forEach((l) => (l.pivot.rotation.x = 0.65));
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.052 + this.hopY;
      this.rig.rotation.x = 0.025;
      this.rig.rotation.z = w * 0.05;
      const stride = 0.54;
      this.legs[0].pivot.rotation.x = w * stride;
      this.legs[3].pivot.rotation.x = w * stride;
      this.legs[1].pivot.rotation.x = -w * stride;
      this.legs[2].pivot.rotation.x = -w * stride;
    } else {
      const dropY = -0.06 * this.sitBlend - 0.11 * this.lieBlend;
      this.rig.position.y = dropY + this.hopY;

      const targetPitch = this.posture === 'graze'
        ? 0.22 + Math.sin(this.time * 7.5) * 0.035
        : this.petBlissTimer > 0
        ? -0.09
        : -0.09 * this.sitBlend;
      this.rig.rotation.x += (targetPitch - this.rig.rotation.x) * Math.min(1, dt * 5);
      this.rig.rotation.z += ((this.sleeping ? 0.05 : 0) - this.rig.rotation.z) * Math.min(1, dt * 4);

      const frontFold = -1.1 * this.lieBlend;
      const backFold = 1.1 * Math.max(this.sitBlend, this.lieBlend);
      this.legs[0].pivot.rotation.x += (frontFold - this.legs[0].pivot.rotation.x) * Math.min(1, dt * 5);
      this.legs[1].pivot.rotation.x += (frontFold - this.legs[1].pivot.rotation.x) * Math.min(1, dt * 5);
      this.legs[2].pivot.rotation.x += (backFold - this.legs[2].pivot.rotation.x) * Math.min(1, dt * 5);
      this.legs[3].pivot.rotation.x += (backFold - this.legs[3].pivot.rotation.x) * Math.min(1, dt * 5);
    }

    // 5. ちっちゃい丸しっぽがぷりぷり揺れる！
    const wagSpeed = this.tailWagBoost > 0 ? 18.0 : this.isMoving ? 12.0 : 4.2;
    const wagAmp = this.sleeping ? 0.05 : this.tailWagBoost > 0 ? 0.52 : this.isMoving ? 0.34 : 0.16;
    this.tailGroup.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailGroup.rotation.x = 0.15 + Math.abs(Math.cos(this.time * wagSpeed)) * wagAmp * 0.35;

    // 6. 身震い＆耳ぴくぴく
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.rig.rotation.z += Math.sin(this.time * 38) * 0.14 * (this.shakeTimer / 0.8);
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.006) this.earWiggle = 0.7;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
      const wig = Math.sin(this.time * 28) * 0.28 * this.earWiggle;
      this.leftEar.rotation.z = 0.32 + wig;
      this.rightEar.rotation.z = -0.32 - wig;
    } else {
      this.leftEar.rotation.z = 0.32;
      this.rightEar.rotation.z = -0.32;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, (1.22 + this.hopY) * (this.baseScale || 1), 0.52);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.bodyMat.dispose();
    this.legMat.dispose();
    this.pawTipMat.dispose();
    this.tailMat.dispose();
    this.earInnerMat.dispose();
    this.lineMat.dispose();
    this.cheekMat.dispose();
    this.selectRing.material.dispose();
  }
}
