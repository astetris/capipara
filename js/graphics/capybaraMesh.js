import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  getRealisticEyeTexture,
  getRealisticFurTextures,
} from './faceTexture.js?v=1.5.0';

// ==========================================
// オプション: 本格3Dモデル (assets/models/capybara.glb) 自動検出ローダー
// Meshy AI や Sketchfab 等で用意した .glb を置けば自動で差し替わる
// ==========================================
let externalGltfPromise = null;
function tryLoadExternalCapyGLB() {
  if (externalGltfPromise) return externalGltfPromise;
  externalGltfPromise = (async () => {
    try {
      const headRes = await fetch('./assets/models/capybara.glb', { method: 'HEAD' });
      if (!headRes.ok) return null;
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync('./assets/models/capybara.glb');
      return gltf;
    } catch {
      return null;
    }
  })();
  return externalGltfPromise;
}

/**
 * 断面スライスから滑らかな解剖学メッシュを生成（砂嵐シェルを使わず高精細毛並みで美しく表現）
 */
function createLoftGeometry(slices, radialSegs = 38) {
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
    const boxiness = sl.boxiness ?? 0;

    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs;
      const theta = u * Math.PI * 2;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      const p = 1 - boxiness * 0.42;
      let lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * rx;
      let ly = Math.sign(sa) * Math.pow(Math.abs(sa), p) * ry;

      if (ly > 0 && topFlat > 0) {
        const thresh = ry * (1 - topFlat);
        if (ly > thresh) ly = thresh + (ly - thresh) * 0.25;
      }
      if (ly < 0 && botFlat > 0) {
        const thresh = -ry * (1 - botFlat);
        if (ly < thresh) ly = thresh + (ly - thresh) * 0.38;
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
// 本物のカピバラ写真に基づく骨格プロポーション
// ・胴体：丸くどっしり、腰が低くお尻は尻尾なしで丸い
// ・頭：体に対して大きく長い長方形シルエット、頭頂は水平、鼻先は垂直気味にスッと落ちる
// ==========================================
const BODY_SLICES = [
  { z: -0.95, cy: 0.56, rx: 0.01, ry: 0.01 },
  { z: -0.90, cy: 0.59, rx: 0.24, ry: 0.22 },
  { z: -0.78, cy: 0.65, rx: 0.44, ry: 0.40 },
  { z: -0.58, cy: 0.70, rx: 0.54, ry: 0.49, topFlat: 0.14 },
  { z: -0.32, cy: 0.72, rx: 0.58, ry: 0.53, topFlat: 0.18, botFlat: 0.12 },
  { z: -0.02, cy: 0.72, rx: 0.57, ry: 0.52, topFlat: 0.18, botFlat: 0.12 },
  { z:  0.24, cy: 0.74, rx: 0.50, ry: 0.47, topFlat: 0.16 },
  { z:  0.44, cy: 0.80, rx: 0.41, ry: 0.40, topFlat: 0.14 },
  { z:  0.58, cy: 0.86, rx: 0.30, ry: 0.31 },
  { z:  0.64, cy: 0.87, rx: 0.01, ry: 0.01 },
];

// 頭部：後頭部から大きな四角い鼻先まで、ブタ鼻にならずスッキリ垂直に落ちる本物の形
const HEAD_SLICES = [
  { z: -0.26, cy: 0.00, rx: 0.01, ry: 0.01 },
  { z: -0.22, cy: 0.01, rx: 0.24, ry: 0.23 },
  { z: -0.08, cy: 0.03, rx: 0.29, ry: 0.27, topFlat: 0.34, boxiness: 0.16 },
  { z:  0.10, cy: 0.03, rx: 0.28, ry: 0.27, topFlat: 0.40, boxiness: 0.26 },
  { z:  0.28, cy: 0.02, rx: 0.245, ry: 0.255, topFlat: 0.40, botFlat: 0.18, boxiness: 0.38 },
  { z:  0.46, cy: 0.01, rx: 0.215, ry: 0.245, topFlat: 0.36, botFlat: 0.28, boxiness: 0.50 },
  { z:  0.60, cy: 0.00, rx: 0.19, ry: 0.23, topFlat: 0.30, botFlat: 0.34, boxiness: 0.56 },
  { z:  0.65, cy: 0.00, rx: 0.12, ry: 0.15, boxiness: 0.52 },
  { z:  0.675, cy: 0.00, rx: 0.01, ry: 0.01 },
];

const BODY_GEO_BASE = createLoftGeometry(BODY_SLICES, 38);
const HEAD_GEO_BASE = createLoftGeometry(HEAD_SLICES, 36);
const SHARED_EYE_GEO = new THREE.SphereGeometry(0.056, 22, 18);
const SHARED_LID_GEO = new THREE.SphereGeometry(0.061, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.095, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const furPack = getRealisticFurTextures(coatInfo);

    // 滑らかで繊細な毛流れ（ザラザラ砂嵐なし・本物の毛並みのツヤと柔らかさ）
    this.bodyMat = new THREE.MeshStandardMaterial({
      map: furPack.bodyMap,
      bumpMap: furPack.bumpMap,
      bumpScale: 0.006,
      roughness: 0.88,
      metalness: 0.0,
    });

    this.headMat = new THREE.MeshStandardMaterial({
      map: furPack.headMap,
      bumpMap: furPack.bumpMap,
      bumpScale: 0.005,
      roughness: 0.88,
      metalness: 0.0,
    });

    this.pawMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.42),
      roughness: 0.88,
      metalness: 0.0,
    });

    this.darkDetailMat = new THREE.MeshStandardMaterial({
      color: 0x22140c,
      roughness: 0.45,
      metalness: 0.0,
    });

    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#2A1810'), 0.25),
      roughness: 0.92,
    });

    this.eyeMat = new THREE.MeshStandardMaterial({
      map: getRealisticEyeTexture(),
      roughness: 0.06,
      metalness: 0.08,
    });

    // 1. 胴体
    this.bodyGroup = new THREE.Group();
    this.rig.add(this.bodyGroup);

    this.bodyMesh = new THREE.Mesh(BODY_GEO_BASE, this.bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.userData.capyId = capyData.id;
    this.bodyGroup.add(this.bodyMesh);

    // 2. しっかりした太さと自然なバランスの4本脚
    this.legs = [];
    this._buildRealisticLegs(capyData.id);

    // 3. 頭部＆はっきり見える優しい立体目・鼻孔・口元・耳・ヒゲ
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.93, 0.56);
    this.rig.add(this.headGroup);

    this.headMesh = new THREE.Mesh(HEAD_GEO_BASE, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    this._buildRealisticFaceParts();

    // 頭上アクセサリー用スロット（平らな頭頂の中央）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.225, 0.06);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 外部GLBモデルがあれば自動で差し替え表示する（任意拡張）
    this.externalModelGroup = null;
    this._attachExternalGlbIfPresent(capyData.id);

    // 足元の控えめな選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.95, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffd26e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.02;
    this.root.add(this.selectRing);

    // アニメーション＆リアル行動ステート
    this.time = Math.random() * 12;
    this.blinkTimer = 3.8 + Math.random() * 4.8;
    this.blinkProgress = 0;
    this.isBlinking = false;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.earWiggle = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;
    this.headLookTargetY = 0;
    this.headLookTargetX = 0;
    this.headLookTimer = 5 + Math.random() * 6;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.42;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  async _attachExternalGlbIfPresent(capyId) {
    const gltf = await tryLoadExternalCapyGLB();
    if (!gltf?.scene) return;
    const model = gltf.scene.clone(true);
    // バウンディングボックスから自動でサイズ＆接地を正規化
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.01);
    const normScale = 1.65 / maxDim;
    model.scale.setScalar(normScale);
    const box2 = new THREE.Box3().setFromObject(model);
    model.position.y -= box2.min.y;
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.userData.capyId = capyId;
      }
    });
    // 内蔵プロシージャルメッシュを隠して本格GLBモデルを表示
    this.bodyGroup.visible = false;
    this.legs.forEach((l) => (l.pivot.visible = false));
    this.headMesh.visible = false;
    this.externalModelGroup = model;
    this.rig.add(model);
  }

  _buildRealisticLegs(capyId) {
    // 細すぎず短すぎない、どっしり体を支える本物の脚プロポーション
    const specs = [
      { x: -0.27, y: 0.56, z:  0.31, front: true },
      { x:  0.27, y: 0.56, z:  0.31, front: true },
      { x: -0.30, y: 0.59, z: -0.49, front: false },
      { x:  0.30, y: 0.59, z: -0.49, front: false },
    ];

    for (const sp of specs) {
      const pivot = new THREE.Group();
      pivot.position.set(sp.x, sp.y, sp.z);

      // 大きな太もも・肩（胴体にしっかり溶け込む）
      const thigh = new THREE.Mesh(
        new THREE.SphereGeometry(sp.front ? 0.21 : 0.27, 18, 14),
        this.bodyMat
      );
      thigh.scale.set(0.88, sp.front ? 1.25 : 1.2, sp.front ? 0.98 : 1.18);
      thigh.position.set(sp.x < 0 ? 0.04 : -0.04, -0.03, sp.front ? 0.0 : -0.02);
      thigh.castShadow = true;
      thigh.userData.capyId = capyId;
      pivot.add(thigh);

      // しっかりした太さの前腕・すね（v1.4.0より太く安定感アップ）
      const shin = new THREE.Mesh(
        new THREE.CapsuleGeometry(sp.front ? 0.118 : 0.128, sp.front ? 0.25 : 0.27, 8, 16),
        this.bodyMat
      );
      shin.position.set(0, -0.29, sp.front ? 0.01 : -0.04);
      shin.rotation.x = sp.front ? -0.04 : 0.16;
      shin.castShadow = true;
      shin.userData.capyId = capyId;
      pivot.add(shin);

      // 足先（前4本指・後3本指、自然な濃淡）
      const foot = new THREE.Group();
      foot.position.set(0, -0.49, sp.front ? 0.04 : -0.03);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), this.pawMat);
      palm.scale.set(0.95, 0.46, 1.32);
      palm.position.set(0, 0.0, 0.02);
      foot.add(palm);

      const toes = sp.front ? [-0.058, -0.02, 0.02, 0.058] : [-0.048, 0, 0.048];
      for (const tx of toes) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), this.pawMat);
        toe.scale.set(0.85, 0.65, 1.42);
        toe.position.set(tx, -0.01, 0.115);
        foot.add(toe);
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), this.darkDetailMat);
        nail.position.set(tx, -0.016, 0.145);
        foot.add(nail);
      }

      pivot.add(foot);
      this.rig.add(pivot);
      this.legs.push({ pivot, foot, front: sp.front });
    }
  }

  _buildRealisticFaceParts() {
    // 1. 確実に表面からくっきり見える立体眼球＋優しい上下まぶた＋アイリム
    //    HEAD_SLICES(z=0.14付近)の横幅 rx≈0.268 に合わせ、x=±0.262 で眼球半分がしっかり露出！
    this.upperLids = [];
    this.lowerLids = [];

    [-1, 1].forEach((side) => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.258, 0.115, 0.16);
      // 少し前向き（約50度）にして、正面からも横顔からも優しい瞳がハッキリ見える
      eyeSocket.rotation.y = side * 0.92;

      // 目の周りの自然なダークブラウンのアイリム（輪郭をハッキリ＆可愛く）
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.056, 0.011, 10, 22),
        this.darkDetailMat
      );
      rim.rotation.y = Math.PI / 2;
      rim.position.x = 0.012;
      eyeSocket.add(rim);

      // ツヤのある大きなダークブラウン眼球
      const ball = new THREE.Mesh(SHARED_EYE_GEO, this.eyeMat);
      ball.rotation.y = -Math.PI / 2;
      eyeSocket.add(ball);

      // 上まぶた（通常時は開き気味にして目がちゃんと見える！閉じるときだけ回転して覆う）
      const upLid = new THREE.Mesh(SHARED_LID_GEO, this.headMat);
      upLid.rotation.x = -0.85;
      eyeSocket.add(upLid);
      this.upperLids.push(upLid);

      // 下まぶた
      const lowLid = new THREE.Mesh(SHARED_LID_GEO, this.headMat);
      lowLid.rotation.z = Math.PI;
      lowLid.rotation.x = -0.85;
      eyeSocket.add(lowLid);
      this.lowerLids.push(lowLid);

      this.headGroup.add(eyeSocket);
    });

    // 2. 本物のカピバラの大きな四角い鼻先ディテール（ブタ鼻ボール廃止！）
    // 鼻の穴：鼻先の上寄り・左右にハの字に開いたリアルなスリット
    this.nostrils = [];
    [-1, 1].forEach((side) => {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), this.darkDetailMat);
      n.scale.set(1.3, 0.62, 0.55);
      n.position.set(side * 0.088, 0.085, 0.635);
      n.rotation.z = side * -0.35;
      n.rotation.y = side * 0.28;
      this.headGroup.add(n);
      this.nostrils.push(n);
    });

    // 縦にスッと入った特徴的な上唇の割れ目（人中）＋穏やかな口角ライン（Y字）
    const philtrum = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.009, 0.095, 6, 8),
      this.darkDetailMat
    );
    philtrum.position.set(0, -0.02, 0.655);
    this.headGroup.add(philtrum);

    [-1, 1].forEach((side) => {
      const mouthLine = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.009, 0.11, 6, 8),
        this.darkDetailMat
      );
      mouthLine.position.set(side * 0.055, -0.085, 0.63);
      mouthLine.rotation.z = side * 1.15;
      mouthLine.rotation.y = side * -0.35;
      this.headGroup.add(mouthLine);
    });

    // 3. 動く立体下顎（もぐもぐ咀嚼用・控えめに馴染ませる）
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.135, 0.36);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), this.headMat);
    jawMesh.scale.set(1.1, 0.48, 1.45);
    jawMesh.position.set(0, -0.02, 0.08);
    this.jawGroup.add(jawMesh);
    this.headGroup.add(this.jawGroup);

    // 4. 繊細なヒゲ
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: 0x3b281c,
      transparent: true,
      opacity: 0.4,
    });
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 4; i++) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.001, 0.18, 4), whiskerMat);
        w.position.set(side * 0.19, -0.04 + (i - 1.5) * 0.022, 0.54 - i * 0.014);
        w.rotation.z = side * (Math.PI * 0.46 + (i - 1.5) * 0.07);
        w.rotation.y = side * -0.28;
        this.headGroup.add(w);
      }
    });

    // 5. 頭の高い位置の小さく丸い耳（目・鼻と横一直線に並ぶ水棲配置）
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);
  }

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.225, 0.215, -0.08);
    g.rotation.z = side * -0.24;
    g.rotation.y = side * 0.42;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.headMat);
    outer.scale.set(0.95, 1.05, 0.42);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.58, 0.65, 0.22);
    inner.position.set(0, -0.005, 0.026);
    g.add(inner);
    return g;
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.55 : 0.0;
  }

  triggerSquish(strength = 0.13) {
    this.squishVel = strength;
    this.earWiggle = 0.85;
    this.petBlissTimer = 2.6;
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
    const scaleMap = { baby: 0.74, young: 0.88, adult: 1.04, master: 1.12 };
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

      this.pawMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.42);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#2A1810'), 0.25);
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
        new THREE.SphereGeometry(0.12, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf4ae24, roughness: 0.56 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.015, 0.045, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.12, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x589d47, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.058, 0.112, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.20, 0.22, 0.065, 18),
        new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.95 })
      );
      towel.scale.set(1.12, 1.0, 0.88);
      towel.position.set(0, 0.03, -0.01);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.15, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.10, 0.94));
      this.accessoryMount.add(addYuzu(0.29, 0.72));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.12;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x5a3723, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.065, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.028, 10, 24),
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
        fl.position.set(Math.cos(ang) * 0.20, 0.025, Math.sin(ang) * 0.19);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.052, 12, 10),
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
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.085, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      head.position.set(0, 0.17, 0.065);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.065, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.16, 0.14);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 }));
      stem.position.set(0, 0.095, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x5ba349, roughness: 0.78, side: THREE.DoubleSide }));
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

    // 1. まばたき＆立体まぶた（通常時はパッチリ優しく瞳が見える角度に調整！）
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
      ? 0.45
      : 0.12; // 通常時は目がはっきり見える穏やかな開き

    this.blinkProgress += (targetLidClose - this.blinkProgress) * Math.min(1, dt * 14);

    const upAngle = -1.05 + this.blinkProgress * 1.12;
    const lowAngle =
      this.currentExpression === 'happy' || this.currentExpression === 'blissful' || this.petBlissTimer > 0
        ? -0.45
        : -1.05 + this.blinkProgress * 0.65;

    for (let i = 0; i < this.upperLids.length; i++) {
      this.upperLids[i].rotation.x = upAngle;
      this.lowerLids[i].rotation.x = lowAngle;
    }

    // 2. 深い呼吸＆鼻孔ピクピク
    const force = -115 * this.squishAmount - 13 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    const breathe = Math.sin(this.time * (this.sleeping ? 1.0 : 1.45)) * 0.014;
    const sc = this.baseScale || 1;
    this.rig.scale.set(
      (1 + this.squishAmount * 0.35 - breathe * 0.35) * sc,
      (1 - this.squishAmount * 0.38 + breathe) * sc,
      (1 + this.squishAmount * 0.3 - breathe * 0.25) * sc
    );

    const sniff = 1 + Math.sin(this.time * 2.6) * 0.07;
    for (const n of this.nostrils) {
      n.scale.set(1.3 * sniff, 0.62 * sniff, 0.55);
    }

    // 3. のんびり移動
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

    // 4. 周囲をゆっくり見回す
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 5.0 + Math.random() * 7.0;
      this.headLookTargetY = (Math.random() - 0.5) * 0.26;
      this.headLookTargetX = (Math.random() - 0.5) * 0.07;
    }

    // 5. ポーズ（立ち / 犬座り / 香箱伏せ / 入浴 / 睡眠 / 歩行）
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 3.2);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.0);

    if (this.inBath) {
      this.rig.position.y = -0.34 + Math.sin(this.time * 1.1) * 0.018;
      this.bodyGroup.rotation.x = 0;
      this.headGroup.position.set(0, 0.96, 0.55);
      this.headGroup.rotation.x = -0.14 + Math.sin(this.time * 0.75) * 0.02;
      this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 2);
      for (const l of this.legs) l.pivot.rotation.x = 0.75;
    } else if (this.isMoving) {
      const cadence = this.moveSpeed > 0.85 ? 8.8 : 4.6;
      const w = Math.sin(this.time * cadence);
      this.rig.position.y = Math.abs(w) * 0.022;
      this.bodyGroup.rotation.x = 0;
      this.rig.rotation.z = w * 0.016;
      this.headGroup.position.set(0, 0.92, 0.57);
      this.headGroup.rotation.x = 0.06;
      this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 3);

      const stride = this.moveSpeed > 0.85 ? 0.34 : 0.20;
      this.legs[0].pivot.rotation.x = w * stride;
      this.legs[3].pivot.rotation.x = w * stride;
      this.legs[1].pivot.rotation.x = -w * stride;
      this.legs[2].pivot.rotation.x = -w * stride;
    } else {
      this.rig.position.y = -0.14 * this.sitBlend - 0.34 * this.lieBlend;
      this.bodyGroup.rotation.x = -0.22 * this.sitBlend;
      this.rig.rotation.z = this.sleeping ? 0.06 : 0;

      const frontAngle = -1.25 * this.lieBlend + 0.14 * this.sitBlend;
      const backAngle = 1.25 * Math.max(this.sitBlend, this.lieBlend);
      this.legs[0].pivot.rotation.x += (frontAngle - this.legs[0].pivot.rotation.x) * Math.min(1, dt * 4);
      this.legs[1].pivot.rotation.x += (frontAngle - this.legs[1].pivot.rotation.x) * Math.min(1, dt * 4);
      this.legs[2].pivot.rotation.x += (backAngle - this.legs[2].pivot.rotation.x) * Math.min(1, dt * 4);
      this.legs[3].pivot.rotation.x += (backAngle - this.legs[3].pivot.rotation.x) * Math.min(1, dt * 4);

      const blissStretch = this.petBlissTimer > 0 ? 1 : 0;
      const headY = 0.93 + 0.08 * this.sitBlend - 0.06 * this.lieBlend + 0.04 * blissStretch;
      const headZ = 0.56 - 0.04 * this.sitBlend + 0.05 * blissStretch;
      this.headGroup.position.x = 0;
      this.headGroup.position.y += (headY - this.headGroup.position.y) * Math.min(1, dt * 4);
      this.headGroup.position.z += (headZ - this.headGroup.position.z) * Math.min(1, dt * 4);

      if (this.sleeping) {
        this.headGroup.rotation.x += (0.24 - this.headGroup.rotation.x) * Math.min(1, dt * 2.5);
        this.headGroup.rotation.y += (0.14 - this.headGroup.rotation.y) * Math.min(1, dt * 2);
      } else if (blissStretch) {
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

    // 6. もぐもぐ咀嚼
    const isChewing = this.posture === 'graze' || this.currentExpression === 'munch';
    if (isChewing) {
      this.jawGroup.rotation.x = (Math.sin(this.time * 7.5) * 0.5 + 0.5) * 0.22;
      this.jawGroup.position.x = Math.sin(this.time * 3.75) * 0.012;
    } else {
      this.jawGroup.rotation.x *= 0.85;
      this.jawGroup.position.x *= 0.85;
    }

    // 7. 身震い＆耳ピクピク
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z = Math.sin(this.time * 34) * 0.2 * (this.shakeTimer / 0.8);
    } else {
      this.headGroup.rotation.z *= 0.86;
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.0022) this.earWiggle = 0.55;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.4);
      const wig = Math.sin(this.time * 26) * 0.24 * this.earWiggle;
      this.leftEar.rotation.z = 0.24 + wig;
      this.rightEar.rotation.z = -0.24 - wig;
    } else {
      this.leftEar.rotation.z = 0.24;
      this.rightEar.rotation.z = -0.24;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 1.35 * (this.baseScale || 1), 0.72);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.pawMat.dispose();
    this.darkDetailMat.dispose();
    this.earInnerMat.dispose();
    this.eyeMat.dispose();
  }
}
