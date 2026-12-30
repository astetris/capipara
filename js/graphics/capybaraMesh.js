import * as THREE from 'three';
import {
  getRealisticEyeTexture,
  getRealisticFurTextures,
  getShellFurAlphaMaps,
} from './faceTexture.js?v=1.4.0';

/**
 * 断面プロファイル配列から継ぎ目ゼロの有機ロフトメッシュを生成
 * さらに shellOffset > 0 を渡すと、法線方向へ押し出し＋後方へ毛流れバイアスをかけた
 * 「本物の3Dフサフサシェルファー層」を生成できる。
 */
function createLoftGeometry(slices, radialSegs = 34, shellOffset = 0, furFlowBack = 0) {
  const numSlices = slices.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s < numSlices; s++) {
    const sl = slices[s];
    const v = s / (numSlices - 1);
    const rx = sl.rx;
    const ry = sl.ry;
    const cy = sl.cy;
    const z = sl.z;
    const topFlat = sl.topFlat ?? 0;
    const botFlat = sl.botFlat ?? 0;
    const boxiness = sl.boxiness ?? 0; // 0=楕円, 0.4=角丸の四角（鼻先に最適）

    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs;
      const theta = u * Math.PI * 2;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      // スーパー楕円補間で角丸ボックス形状を滑らかに表現
      const p = 1 - boxiness * 0.45;
      let lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * rx;
      let ly = Math.sign(sa) * Math.pow(Math.abs(sa), p) * ry;

      // 頭頂・背中のフラット化（カピバラの象徴的ライン）
      if (ly > 0 && topFlat > 0) {
        const thresh = ry * (1 - topFlat);
        if (ly > thresh) {
          ly = thresh + (ly - thresh) * 0.28;
        }
      }
      // お腹・顎下のわずかなフラット化
      if (ly < 0 && botFlat > 0) {
        const thresh = -ry * (1 - botFlat);
        if (ly < thresh) {
          ly = thresh + (ly - thresh) * 0.45;
        }
      }

      positions.push(lx, cy + ly, z);
      uvs.push(u, v);
    }
  }

  const ringStride = radialSegs + 1;
  for (let s = 0; s < numSlices - 1; s++) {
    for (let r = 0; r < radialSegs; r++) {
      const a = s * ringStride + r;
      const b = (s + 1) * ringStride + r;
      const c = s * ringStride + (r + 1);
      const d = (s + 1) * ringStride + (r + 1);
      // 外向き法線（CCW）
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // 3Dシェルファー押し出し（法線方向へ膨らませ、毛の重みでわずかに後ろ下へなびかせる）
  if (shellOffset > 0) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const sliceIdx = Math.floor(i / ringStride);
      const v = sliceIdx / (numSlices - 1);
      // 極（先端・後端の極小リング）は毛が飛び出しすぎないよう控えめに
      const tipFade = Math.min(1, Math.min(v * 8, (1 - v) * 8));
      const off = shellOffset * tipFade;
      pos.setXYZ(
        i,
        pos.getX(i) + norm.getX(i) * off,
        pos.getY(i) + norm.getY(i) * off - furFlowBack * off * 0.35,
        pos.getZ(i) + norm.getZ(i) * off - furFlowBack * off
      );
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return geo;
}

// ==========================================
// 解剖学的プロファイル定義（本物のカピバラの骨格比率）
// ==========================================

// 1. 胴体（お尻 -0.96 → どっしり腰・お腹 → 肩 → 太い首元 +0.62）
const BODY_SLICES = [
  { z: -0.96, cy: 0.64, rx: 0.01, ry: 0.01 },
  { z: -0.92, cy: 0.65, rx: 0.22, ry: 0.21 },
  { z: -0.82, cy: 0.69, rx: 0.42, ry: 0.38 },
  { z: -0.66, cy: 0.72, rx: 0.54, ry: 0.49, topFlat: 0.14 },
  { z: -0.44, cy: 0.73, rx: 0.59, ry: 0.54, topFlat: 0.18, botFlat: 0.12 },
  { z: -0.18, cy: 0.72, rx: 0.61, ry: 0.55, topFlat: 0.20, botFlat: 0.15 },
  { z:  0.10, cy: 0.73, rx: 0.56, ry: 0.52, topFlat: 0.18, botFlat: 0.12 },
  { z:  0.34, cy: 0.78, rx: 0.47, ry: 0.46, topFlat: 0.15 },
  { z:  0.50, cy: 0.86, rx: 0.38, ry: 0.39, topFlat: 0.12 },
  { z:  0.62, cy: 0.92, rx: 0.26, ry: 0.27 },
  { z:  0.66, cy: 0.93, rx: 0.01, ry: 0.01 },
];

// 2. 頭部（首に深く溶け込む後頭部 -0.26 → 平らな額＆ふっくら頬 → 四角い大きな鼻先 +0.62）
const HEAD_SLICES = [
  { z: -0.26, cy: 0.01, rx: 0.01, ry: 0.01 },
  { z: -0.22, cy: 0.01, rx: 0.25, ry: 0.24 },
  { z: -0.10, cy: 0.03, rx: 0.32, ry: 0.29, topFlat: 0.28 },
  { z:  0.06, cy: 0.04, rx: 0.30, ry: 0.28, topFlat: 0.34, boxiness: 0.18 },
  { z:  0.24, cy: 0.03, rx: 0.26, ry: 0.26, topFlat: 0.36, boxiness: 0.32 },
  { z:  0.42, cy: 0.01, rx: 0.23, ry: 0.24, topFlat: 0.34, botFlat: 0.25, boxiness: 0.44 },
  { z:  0.56, cy: 0.00, rx: 0.19, ry: 0.21, topFlat: 0.28, botFlat: 0.30, boxiness: 0.50 },
  { z:  0.62, cy: 0.00, rx: 0.11, ry: 0.13, boxiness: 0.45 },
  { z:  0.645, cy: 0.00, rx: 0.01, ry: 0.01 },
];

// 共有ジオメトリ（ベース＋3層シェルファー）を一度だけ生成して高速化
const BODY_GEO_BASE = createLoftGeometry(BODY_SLICES, 34, 0, 0);
const BODY_GEO_SHELLS = [
  createLoftGeometry(BODY_SLICES, 30, 0.014, 0.7),
  createLoftGeometry(BODY_SLICES, 28, 0.028, 1.0),
  createLoftGeometry(BODY_SLICES, 26, 0.043, 1.3),
];

const HEAD_GEO_BASE = createLoftGeometry(HEAD_SLICES, 32, 0, 0);
const HEAD_GEO_SHELLS = [
  createLoftGeometry(HEAD_SLICES, 28, 0.010, 0.5),
  createLoftGeometry(HEAD_SLICES, 26, 0.021, 0.8),
  createLoftGeometry(HEAD_SLICES, 24, 0.032, 1.0),
];

const SHARED_EYE_GEO = new THREE.SphereGeometry(0.052, 20, 16);
const SHARED_LID_GEO = new THREE.SphereGeometry(0.057, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.088, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    // 1. リアル毛並み＆3層シェルファーマテリアル構築
    const furPack = getRealisticFurTextures(coatInfo);
    const shellAlphas = getShellFurAlphaMaps();

    // ベース胴体・脚共通マテリアル（色段差をゼロにする！）
    this.bodyMat = new THREE.MeshStandardMaterial({
      map: furPack.bodyMap,
      bumpMap: furPack.bumpMap,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0,
    });

    this.headMat = new THREE.MeshStandardMaterial({
      map: furPack.headMap,
      bumpMap: furPack.bumpMap,
      bumpScale: 0.006,
      roughness: 0.92,
      metalness: 0.0,
    });

    // 3層シェルファー用マテリアル（内層は深み、外層は太陽光を透かす柔らかな明るさ）
    const layerTints = [0xe8ddd2, 0xf7f0e8, 0xffffff];
    const layerAlphaTests = [0.28, 0.36, 0.44];

    this.bodyShellMats = shellAlphas.map(
      (alphaTex, i) =>
        new THREE.MeshStandardMaterial({
          map: furPack.bodyMap,
          alphaMap: alphaTex,
          alphaTest: layerAlphaTests[i],
          color: layerTints[i],
          roughness: 0.95,
          metalness: 0.0,
        })
    );

    this.headShellMats = shellAlphas.map(
      (alphaTex, i) =>
        new THREE.MeshStandardMaterial({
          map: furPack.headMap,
          alphaMap: alphaTex,
          alphaTest: layerAlphaTests[i],
          color: layerTints[i],
          roughness: 0.95,
          metalness: 0.0,
        })
    );

    // 補助マテリアル（足先・鼻孔・耳内側・濡れた瞳）
    this.pawMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.35),
      roughness: 0.9,
      metalness: 0.0,
    });
    this.darkDetailMat = new THREE.MeshStandardMaterial({
      color: 0x24160e,
      roughness: 0.55,
      metalness: 0.0,
    });
    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex),
      roughness: 0.94,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      map: getRealisticEyeTexture(),
      roughness: 0.08,
      metalness: 0.08,
    });

    // 2. 胴体（ベース＋3層フサフサシェル）
    this.bodyGroup = new THREE.Group();
    this.rig.add(this.bodyGroup);

    this.bodyMesh = new THREE.Mesh(BODY_GEO_BASE, this.bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.userData.capyId = capyData.id;
    this.bodyGroup.add(this.bodyMesh);

    BODY_GEO_SHELLS.forEach((sGeo, i) => {
      const sh = new THREE.Mesh(sGeo, this.bodyShellMats[i]);
      sh.receiveShadow = true;
      sh.userData.capyId = capyData.id;
      this.bodyGroup.add(sh);
    });

    // 3. 胴体と一体感のある4本脚（肩・大きな太もも＋自然な関節＋足指）
    this.legs = [];
    this._buildRealisticLegs(capyData.id);

    // 4. 頭部（ベース＋3層フサフサシェル＋立体眼球＆まぶた＋立体上唇＆動く下顎＋耳＋ヒゲ）
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.97, 0.56);
    this.rig.add(this.headGroup);

    this.headMesh = new THREE.Mesh(HEAD_GEO_BASE, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    HEAD_GEO_SHELLS.forEach((sGeo, i) => {
      const sh = new THREE.Mesh(sGeo, this.headShellMats[i]);
      sh.receiveShadow = true;
      sh.userData.capyId = capyData.id;
      this.headGroup.add(sh);
    });

    this._buildRealisticFaceParts();

    // 頭上アクセサリー用スロット（平らな頭頂にピタッと乗る）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.245, 0.08);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 足元の控えめな選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.96, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffd26e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.025;
    this.root.add(this.selectRing);

    // リアル行動＆しぐさアニメーション用変数
    this.time = Math.random() * 12;
    this.blinkTimer = 3.5 + Math.random() * 4.5;
    this.blinkProgress = 0; // 0=開き, 1=閉じ
    this.isBlinking = false;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.earWiggle = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0; // なでられた時の「うっとり首伸ばし」時間

    this.posture = 'stand'; // 'stand' | 'sit' | 'lie' | 'graze'
    this.sitBlend = 0;
    this.lieBlend = 0;
    this.headLookTargetY = 0;
    this.headLookTargetX = 0;
    this.headLookTimer = 4.5 + Math.random() * 6;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.42;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  _buildRealisticLegs(capyId) {
    const specs = [
      // 前脚（肩から真っ直ぐしなやかに伸びる）
      { x: -0.30, y: 0.56, z:  0.34, front: true },
      { x:  0.30, y: 0.56, z:  0.34, front: true },
      // 後脚（どっしり丸い太もも＋後ろ向きのかかと関節）
      { x: -0.34, y: 0.60, z: -0.52, front: false },
      { x:  0.34, y: 0.60, z: -0.52, front: false },
    ];

    for (const sp of specs) {
      const pivot = new THREE.Group();
      pivot.position.set(sp.x, sp.y, sp.z);

      // 太もも／肩（胴体と同じ毛並みマテリアルで段差ゼロ！）
      const thigh = new THREE.Mesh(
        new THREE.SphereGeometry(sp.front ? 0.19 : 0.25, 16, 14),
        this.bodyMat
      );
      thigh.scale.set(0.82, sp.front ? 1.25 : 1.18, sp.front ? 0.95 : 1.15);
      thigh.position.set(sp.x < 0 ? 0.04 : -0.04, -0.04, sp.front ? 0.0 : -0.02);
      thigh.castShadow = true;
      thigh.userData.capyId = capyId;
      pivot.add(thigh);

      // すね／前腕（同じ毛並み）
      const shin = new THREE.Mesh(
        new THREE.CapsuleGeometry(sp.front ? 0.088 : 0.098, sp.front ? 0.26 : 0.28, 8, 14),
        this.bodyMat
      );
      shin.position.set(0, -0.29, sp.front ? 0.01 : -0.04);
      shin.rotation.x = sp.front ? -0.05 : 0.18;
      shin.castShadow = true;
      shin.userData.capyId = capyId;
      pivot.add(shin);

      // 足首〜足先（ほんのり暗い自然色＋前4本指 / 後3本指）
      const foot = new THREE.Group();
      foot.position.set(0, -0.49, sp.front ? 0.04 : -0.03);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), this.pawMat);
      palm.scale.set(0.95, 0.48, 1.35);
      palm.position.set(0, 0.0, 0.02);
      foot.add(palm);

      const toes = sp.front ? [-0.052, -0.018, 0.018, 0.052] : [-0.044, 0, 0.044];
      for (const tx of toes) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), this.pawMat);
        toe.scale.set(0.8, 0.65, 1.45);
        toe.position.set(tx, -0.01, 0.105);
        foot.add(toe);

        // 小さな蹄状の爪
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), this.darkDetailMat);
        nail.position.set(tx, -0.016, 0.135);
        foot.add(nail);
      }

      pivot.add(foot);
      this.rig.add(pivot);
      this.legs.push({ pivot, foot, front: sp.front, baseY: sp.y });
    }
  }

  _buildRealisticFaceParts() {
    // 1. 立体3D眼球＋動く上下まぶた（左右側面・高めの本物位置！）
    this.upperLids = [];
    this.lowerLids = [];
    this.eyeBalls = [];

    [-1, 1].forEach((side) => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.228, 0.125, 0.15);
      // 横向き寄りに配置（正面からも優しげに見える約55度）
      eyeSocket.rotation.y = side * 1.02;

      // 眼球本体
      const ball = new THREE.Mesh(SHARED_EYE_GEO, this.eyeMat);
      ball.rotation.y = -Math.PI / 2; // テクスチャ中心を外側正面へ
      eyeSocket.add(ball);
      this.eyeBalls.push(ball);

      // 上まぶた（毛並みと同じ色・回転で滑らかに閉じる！）
      const upLid = new THREE.Mesh(SHARED_LID_GEO, this.headMat);
      upLid.rotation.x = -0.25; // 平常時は穏やかに少し伏せ目
      eyeSocket.add(upLid);
      this.upperLids.push(upLid);

      // 下まぶた（笑顔・うっとり時に少し持ち上がる）
      const lowLid = new THREE.Mesh(SHARED_LID_GEO, this.headMat);
      lowLid.rotation.z = Math.PI;
      lowLid.rotation.x = -0.55;
      eyeSocket.add(lowLid);
      this.lowerLids.push(lowLid);

      this.headGroup.add(eyeSocket);
    });

    // 2. ふっくら立体上唇（左右2つの柔らかいふくらみ＋中央の人中ライン）
    [-1, 1].forEach((side) => {
      const lip = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), this.pawMat);
      lip.scale.set(0.85, 0.72, 1.15);
      lip.position.set(side * 0.068, -0.055, 0.56);
      this.headGroup.add(lip);
    });

    // 鼻の穴（左右に開いたリアルなスリット＋息で微かに動く）
    this.nostrils = [];
    [-1, 1].forEach((side) => {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), this.darkDetailMat);
      n.scale.set(1.25, 0.65, 0.55);
      n.position.set(side * 0.072, 0.045, 0.618);
      n.rotation.z = side * -0.35;
      n.rotation.y = side * 0.35;
      this.headGroup.add(n);
      this.nostrils.push(n);
    });

    // 3. 独立して動く立体下顎（もぐもぐ咀嚼時に本当に動く！）
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.115, 0.34);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), this.headMat);
    jawMesh.scale.set(1.05, 0.55, 1.55);
    jawMesh.position.set(0, -0.02, 0.09);
    this.jawGroup.add(jawMesh);
    this.headGroup.add(this.jawGroup);

    // 4. 繊細なヒゲ（左右4本ずつ）
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: 0x3b281c,
      transparent: true,
      opacity: 0.45,
    });
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 4; i++) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.001, 0.19, 4), whiskerMat);
        w.position.set(side * 0.18, -0.04 + (i - 1.5) * 0.022, 0.50 - i * 0.015);
        w.rotation.z = side * (Math.PI * 0.46 + (i - 1.5) * 0.07);
        w.rotation.y = side * -0.32;
        this.headGroup.add(w);
      }
    });

    // 5. 小さく丸い本物の耳（頭頂後方寄り）
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);
  }

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.215, 0.225, -0.09);
    g.rotation.z = side * -0.28;
    g.rotation.y = side * 0.48;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.headMat);
    outer.scale.set(0.95, 1.05, 0.42);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.58, 0.65, 0.22);
    inner.position.set(0, -0.005, 0.025);
    g.add(inner);
    return g;
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.58 : 0.0;
  }

  triggerSquish(strength = 0.14) {
    this.squishVel = strength;
    this.earWiggle = 0.85;
    this.petBlissTimer = 2.8; // なでると気持ちよさそうに首を伸ばして目を細める！
  }

  triggerShake() {
    this.shakeTimer = 0.8;
    this.earWiggle = 1.0;
  }

  setPosture(mode) {
    this.posture = mode;
    if (mode !== 'stand') this.hasTarget = false;
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.72, young: 0.88, adult: 1.04, master: 1.12 };
    this.baseScale = scaleMap[capyData.stage] || 0.88;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const furPack = getRealisticFurTextures(coatInfo);
      this.bodyMat.map = furPack.bodyMap;
      this.bodyMat.bumpMap = furPack.bumpMap;
      this.bodyMat.needsUpdate = true;

      this.headMat.map = furPack.headMap;
      this.headMat.bumpMap = furPack.bumpMap;
      this.headMat.needsUpdate = true;

      this.bodyShellMats.forEach((m) => {
        m.map = furPack.bodyMap;
        m.needsUpdate = true;
      });
      this.headShellMats.forEach((m) => {
        m.map = furPack.headMap;
        m.needsUpdate = true;
      });

      this.pawMat.color
        .set(coatInfo.snoutHex)
        .lerp(new THREE.Color(coatInfo.bodyHex), 0.35);
      this.earInnerMat.color.set(coatInfo.snoutHex);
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
    } else if (capyData.hunger < 25 || capyData.clean < 25) {
      expr = 'pout';
    } else if (capyData.bond >= 80 && capyData.hunger > 70) {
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

    const addYuzu = (yOffset = 0.11, scale = 1.0) => {
      const yg = new THREE.Group();
      yg.position.set(0, yOffset, 0);
      yg.scale.setScalar(scale);

      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf4ae24, roughness: 0.56 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.016, 0.045, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.125, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x589d47, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.062, 0.118, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.23, 0.068, 18),
        new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.95 })
      );
      towel.scale.set(1.12, 1.0, 0.88);
      towel.position.set(0, 0.03, -0.01);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.155, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.105, 0.94));
      this.accessoryMount.add(addYuzu(0.30, 0.72));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.12;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x5a3723, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.065, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.028, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf4dec1, roughness: 0.88 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.01, -0.02);
      hatGroup.add(band);
      this.accessoryMount.add(hatGroup);
    } else if (accId === 'flower_crown') {
      const ring = new THREE.Group();
      const flowerColors = [0x7cc4fa, 0x9bd7ff, 0x62b0f0];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = new THREE.Group();
        fl.position.set(Math.cos(ang) * 0.21, 0.025, Math.sin(ang) * 0.20);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.054, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.02, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.018;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 })
      );
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.085, 0);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 })
      );
      head.position.set(0, 0.17, 0.065);
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.026, 0.065, 8),
        new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 })
      );
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.16, 0.14);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.017, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 })
      );
      stem.position.set(0, 0.095, 0);
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshStandardMaterial({ color: 0x5ba349, roughness: 0.78, side: THREE.DoubleSide })
      );
      leaf.position.set(0, 0.11, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.135, 0.11, 16), goldMat);
      base.position.y = 0.065;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.09, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.13, 0.145, Math.sin(a) * 0.13);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.42) {
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  update(dt) {
    this.time += dt;

    // 1. リアルなまばたき＆立体まぶたの開閉アニメーション
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.16 : 3.6 + Math.random() * 5.2;
    }

    if (this.petBlissTimer > 0) {
      this.petBlissTimer = Math.max(0, this.petBlissTimer - dt);
    }

    const wantClosed =
      this.sleeping ||
      this.inBath ||
      this.petBlissTimer > 0 ||
      this.currentExpression === 'blissful' ||
      this.currentExpression === 'sleep' ||
      this.isBlinking;

    const targetLidClose = wantClosed
      ? 1.0
      : this.currentExpression === 'happy'
      ? 0.58
      : this.currentExpression === 'sparkle'
      ? 0.08
      : 0.28; // 通常時：本物のカピバラ特有の優しく眠たげな半開き

    this.blinkProgress += (targetLidClose - this.blinkProgress) * Math.min(1, dt * 14);

    // 上まぶた＆下まぶたの角度更新（まぶたが眼球を包み込んで閉じる）
    const upAngle = -0.78 + this.blinkProgress * 0.85;
    const lowAngle =
      this.currentExpression === 'happy' || this.currentExpression === 'blissful' || this.petBlissTimer > 0
        ? -0.22
        : -0.62 + this.blinkProgress * 0.35;

    for (let i = 0; i < this.upperLids.length; i++) {
      this.upperLids[i].rotation.x = upAngle;
      this.lowerLids[i].rotation.x = lowAngle;
    }

    // 2. 深い呼吸＆鼻孔ピクピク＆弾力減衰
    const force = -115 * this.squishAmount - 13 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    const breathFreq = this.sleeping ? 1.0 : 1.45;
    const breathe = Math.sin(this.time * breathFreq) * 0.014;
    const sc = this.baseScale || 1;
    this.rig.scale.set(
      (1 + this.squishAmount * 0.35 - breathe * 0.35) * sc,
      (1 - this.squishAmount * 0.38 + breathe) * sc,
      (1 + this.squishAmount * 0.3 - breathe * 0.25) * sc
    );

    const sniff = 1 + Math.sin(this.time * 2.8) * 0.08;
    for (const n of this.nostrils) {
      n.scale.set(1.25 * sniff, 0.65 * sniff, 0.55);
    }

    // 3. 移動（のんびり重厚な四足歩行）
    this.isMoving = false;
    if (this.hasTarget && !this.inBath && !this.sleeping) {
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.14) {
        this.isMoving = true;
        const step = Math.min(dist, this.moveSpeed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;

        const targetAngle = Math.atan2(dx, dz);
        let diff = targetAngle - this.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.root.rotation.y += diff * Math.min(1, dt * 3.2);
      } else {
        this.hasTarget = false;
      }
    }

    // 4. たまにゆっくり首を傾げたり遠くを見る
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 5.0 + Math.random() * 7.0;
      this.headLookTargetY = (Math.random() - 0.5) * 0.28;
      this.headLookTargetX = (Math.random() - 0.5) * 0.08;
    }

    // 5. ポーズ補間（立ち / 犬座り / 香箱伏せ / 睡眠 / 入浴 / 歩行）
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 3.2);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.0);

    if (this.inBath) {
      this.rig.position.y = -0.34 + Math.sin(this.time * 1.1) * 0.018;
      this.bodyGroup.rotation.x = 0;
      this.headGroup.position.set(0, 0.99, 0.55);
      this.headGroup.rotation.x = -0.14 + Math.sin(this.time * 0.75) * 0.02;
      this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 2);
      for (const l of this.legs) l.pivot.rotation.x = 0.75;
    } else if (this.isMoving) {
      const cadence = this.moveSpeed > 0.85 ? 8.8 : 4.6;
      const w = Math.sin(this.time * cadence);
      this.rig.position.y = Math.abs(w) * 0.022;
      this.bodyGroup.rotation.x = 0;
      this.rig.rotation.z = w * 0.018;
      this.headGroup.position.set(0, 0.96, 0.57);
      this.headGroup.rotation.x = 0.06;
      this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 3);

      const stride = this.moveSpeed > 0.85 ? 0.36 : 0.22;
      this.legs[0].pivot.rotation.x = w * stride;
      this.legs[3].pivot.rotation.x = w * stride;
      this.legs[1].pivot.rotation.x = -w * stride;
      this.legs[2].pivot.rotation.x = -w * stride;
    } else {
      // 立ち・犬座り（前足ピン、お尻ペタン）・香箱伏せ（4本折り畳み）
      this.rig.position.y = -0.14 * this.sitBlend - 0.34 * this.lieBlend;
      this.bodyGroup.rotation.x = -0.22 * this.sitBlend; // 犬座り時にお尻が下がって胸が上がる！
      this.rig.rotation.z = this.sleeping ? 0.06 : 0;

      // 前足・後足の自然な折り畳み
      const frontAngle = -1.25 * this.lieBlend + 0.14 * this.sitBlend;
      const backAngle = 1.25 * Math.max(this.sitBlend, this.lieBlend);
      this.legs[0].pivot.rotation.x += (frontAngle - this.legs[0].pivot.rotation.x) * Math.min(1, dt * 4);
      this.legs[1].pivot.rotation.x += (frontAngle - this.legs[1].pivot.rotation.x) * Math.min(1, dt * 4);
      this.legs[2].pivot.rotation.x += (backAngle - this.legs[2].pivot.rotation.x) * Math.min(1, dt * 4);
      this.legs[3].pivot.rotation.x += (backAngle - this.legs[3].pivot.rotation.x) * Math.min(1, dt * 4);

      // 頭の位置と向き（犬座りで少し高く、なでられ中はうっとり首を上へ伸ばす！）
      const blissStretch = this.petBlissTimer > 0 ? 1 : 0;
      const headY = 0.97 + 0.08 * this.sitBlend - 0.06 * this.lieBlend + 0.04 * blissStretch;
      const headZ = 0.56 - 0.04 * this.sitBlend + 0.05 * blissStretch;
      this.headGroup.position.x = 0;
      this.headGroup.position.y += (headY - this.headGroup.position.y) * Math.min(1, dt * 4);
      this.headGroup.position.z += (headZ - this.headGroup.position.z) * Math.min(1, dt * 4);

      if (this.sleeping) {
        this.headGroup.rotation.x += (0.24 - this.headGroup.rotation.x) * Math.min(1, dt * 2.5);
        this.headGroup.rotation.y += (0.14 - this.headGroup.rotation.y) * Math.min(1, dt * 2);
      } else if (blissStretch) {
        // カピバラ名物：なでられると気持ちよさそうに鼻先を少し上へ伸ばす！
        this.headGroup.rotation.x += (-0.22 - this.headGroup.rotation.x) * Math.min(1, dt * 4);
        this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 3);
      } else if (this.posture === 'graze') {
        this.headGroup.rotation.x += (0.44 - this.headGroup.rotation.x) * Math.min(1, dt * 3.5);
      } else {
        const calmX = this.headLookTargetX + Math.sin(this.time * 0.5) * 0.015;
        this.headGroup.rotation.x += (calmX - this.headGroup.rotation.x) * Math.min(1, dt * 2.2);
        this.headGroup.rotation.y += (this.headLookTargetY - this.headGroup.rotation.y) * Math.min(1, dt * 1.4);
      }
    }

    // 6. 立体下顎のもぐもぐ咀嚼アニメーション（エサやり・草はみ時）
    const isChewing = this.posture === 'graze' || this.currentExpression === 'munch';
    if (isChewing) {
      const chew = (Math.sin(this.time * 7.5) * 0.5 + 0.5) * 0.22;
      this.jawGroup.rotation.x = chew;
      this.jawGroup.position.x = Math.sin(this.time * 3.75) * 0.014;
    } else {
      this.jawGroup.rotation.x *= 0.85;
      this.jawGroup.position.x *= 0.85;
    }

    // 7. ブルブル身震い & 耳ピクピク
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z = Math.sin(this.time * 34) * 0.2 * (this.shakeTimer / 0.8);
    } else {
      this.headGroup.rotation.z *= 0.86;
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.0022) {
      this.earWiggle = 0.55;
    }
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.4);
      const wig = Math.sin(this.time * 26) * 0.24 * this.earWiggle;
      this.leftEar.rotation.z = 0.28 + wig;
      this.rightEar.rotation.z = -0.28 - wig;
    } else {
      this.leftEar.rotation.z = 0.28;
      this.rightEar.rotation.z = -0.28;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 1.38 * (this.baseScale || 1), 0.72);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.bodyShellMats.forEach((m) => m.dispose());
    this.headShellMats.forEach((m) => m.dispose());
    this.pawMat.dispose();
    this.darkDetailMat.dispose();
    this.earInnerMat.dispose();
    this.eyeMat.dispose();
  }
}
