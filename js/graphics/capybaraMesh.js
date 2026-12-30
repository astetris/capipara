import * as THREE from 'three';
import {
  FaceTextureController,
  getBodyFurTexture,
  getSharedClayBumpTexture,
} from './faceTexture.js?v=1.3.2';

/**
 * 本物のカピバラの骨格に寄せた頭部ジオメトリ
 * ・頭頂部がほぼ水平で平ら
 * ・前側（マズル）が大きく四角く突き出し、先端が垂直気味に切り落ちる
 */
function createRealisticCapyHeadGeometry() {
  const geo = new THREE.SphereGeometry(0.45, 38, 28, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // 全体を前後に長く、横幅はやや締める
    x *= 0.78;
    y *= 0.76;
    z *= 1.38;

    // 頭頂ラインを平らに整える（カピバラの象徴的シルエット）
    if (y > 0.17) {
      y = 0.17 + (y - 0.17) * 0.42;
    }

    // 前側の四角いマズル（鼻先を丸めすぎず箱型寄りに）
    if (z > 0.05) {
      const f = Math.min(1, z / 0.62);
      z += f * 0.12;
      // 先端をやや切り落とすようにフラット化
      if (z > 0.56) {
        z = 0.56 + (z - 0.56) * 0.48;
      }
      // 鼻先の上部を少し角張らせ、下部（あご）を少し締める
      x *= 1 - f * 0.14;
      if (y < -0.05) {
        y += f * 0.05;
      }
    }

    // 後頭部〜頬骨の丸み
    if (z < -0.1) {
      x *= 1.08;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * どっしり樽型ボディ（肩の張り・腰の丸み・無尾のリアルなお尻）
 */
function createRealisticCapyBodyGeometry() {
  const geo = new THREE.SphereGeometry(0.66, 36, 26);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    x *= 0.84;
    y *= 0.82;
    z *= 1.42;

    // 背中ラインをゆるやかに水平気味にする
    if (y > 0.25) {
      y = 0.25 + (y - 0.25) * 0.62;
    }
    // 腰〜お尻にかけて丸く重厚に（カピバラは尻尾がない）
    if (z < -0.2) {
      const backF = Math.min(1, (-z - 0.2) / 0.7);
      x *= 1 + backF * 0.08;
      y -= backF * 0.05;
    }
    // 胸元を少しすっきり
    if (z > 0.4) {
      x *= 0.92;
    }
    // お腹の底は軽く丸みを残す
    if (y < -0.36) {
      y = -0.36 + (y + 0.36) * 0.52;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const SHARED_HEAD_GEO = createRealisticCapyHeadGeometry();
const SHARED_BODY_GEO = createRealisticCapyBodyGeometry();
const SHARED_NECK_GEO = new THREE.CylinderGeometry(0.32, 0.42, 0.46, 20);
const SHARED_UPPER_LEG_GEO = new THREE.CapsuleGeometry(0.135, 0.26, 8, 14);
const SHARED_LOWER_LEG_GEO = new THREE.CapsuleGeometry(0.095, 0.2, 8, 12);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.105, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const furBump = getSharedClayBumpTexture();
    const furMap = getBodyFurTexture(coatInfo);

    // リアル剛毛マテリアル（高roughness＋毛流れバンプ）
    this.bodyMat = new THREE.MeshStandardMaterial({
      map: furMap,
      roughness: 0.94,
      metalness: 0.0,
      bumpMap: furBump,
      bumpScale: 0.022,
    });

    this.limbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.earHex),
      map: furMap,
      roughness: 0.95,
      metalness: 0.0,
      bumpMap: furBump,
      bumpScale: 0.018,
    });

    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex),
      roughness: 0.95,
      metalness: 0.0,
    });

    this.pawMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex),
      roughness: 0.92,
      metalness: 0.0,
    });

    this.faceCtrl = new FaceTextureController(coatInfo);
    this.headMat = new THREE.MeshStandardMaterial({
      map: this.faceCtrl.texture,
      roughness: 0.92,
      metalness: 0.0,
      bumpMap: furBump,
      bumpScale: 0.015,
    });

    // 1. 樽型ボディ
    this.bodyMesh = new THREE.Mesh(SHARED_BODY_GEO, this.bodyMat);
    this.bodyMesh.position.set(0, 0.72, -0.06);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.userData.capyId = capyData.id;
    this.rig.add(this.bodyMesh);

    // 2. 太くたくましい首（頭と胴体を自然につなぐ）
    this.neckMesh = new THREE.Mesh(SHARED_NECK_GEO, this.bodyMat);
    this.neckMesh.position.set(0, 0.86, 0.56);
    this.neckMesh.rotation.x = 0.78;
    this.neckMesh.castShadow = true;
    this.neckMesh.userData.capyId = capyData.id;
    this.rig.add(this.neckMesh);

    // 3. リアルな4本脚（太もも＋すね＋指先パッド）
    this.legs = [];
    const legSpecs = [
      { x: -0.32, y: 0.44, z:  0.48, front: true },
      { x:  0.32, y: 0.44, z:  0.48, front: true },
      { x: -0.34, y: 0.46, z: -0.56, front: false },
      { x:  0.34, y: 0.46, z: -0.56, front: false },
    ];
    for (const sp of legSpecs) {
      const legPivot = new THREE.Group();
      legPivot.position.set(sp.x, sp.y, sp.z);

      const upper = new THREE.Mesh(SHARED_UPPER_LEG_GEO, this.limbMat);
      upper.position.set(0, -0.1, sp.front ? 0.02 : -0.04);
      upper.rotation.x = sp.front ? -0.08 : 0.16;
      upper.castShadow = true;
      upper.userData.capyId = capyData.id;
      legPivot.add(upper);

      const lower = new THREE.Mesh(SHARED_LOWER_LEG_GEO, this.limbMat);
      lower.position.set(0, -0.28, sp.front ? 0.0 : -0.03);
      lower.castShadow = true;
      lower.userData.capyId = capyData.id;
      legPivot.add(lower);

      // 3〜4本の丸い指先ディテール（カピバラの足先）
      const toes = sp.front ? [-0.055, -0.018, 0.018, 0.055] : [-0.045, 0, 0.045];
      for (const tx of toes) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), this.pawMat);
        toe.scale.set(0.85, 0.65, 1.35);
        toe.position.set(tx, -0.41, 0.06);
        legPivot.add(toe);
      }

      this.rig.add(legPivot);
      this.legs.push(legPivot);
    }

    // 4. 頭ピボット（首の先にリアルな角度で接続）
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.02, 0.72);
    this.rig.add(this.headGroup);

    this.headMesh = new THREE.Mesh(SHARED_HEAD_GEO, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    // 小さく丸い耳（頭頂後方寄りのリアルな位置）
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    // 頭上アクセサリー用スロット（平らな頭頂にぴったり密着）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.255, 0.06);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 足元選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 0.96, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffca57,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.03;
    this.root.add(this.selectRing);

    // リアル行動ステート＆しぐさ管理
    this.time = Math.random() * 12;
    this.blinkTimer = 3.2 + Math.random() * 4.5;
    this.isBlinking = false;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.earWiggle = 0;
    this.shakeTimer = 0;

    // ポーズ：'stand' | 'sit' | 'lie' | 'graze'
    this.posture = 'stand';
    this.postureBlend = 0; // 0=立ち, 1=座り/伏せ
    this.headLookTargetY = 0;
    this.headLookTimer = 4 + Math.random() * 6;

    // 移動（通常は本物のカピバラらしくかなりゆっくり！）
    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.44;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.27, 0.23, -0.24);
    g.rotation.z = side * -0.35;
    g.rotation.y = side * 0.4;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.limbMat);
    outer.scale.set(0.95, 0.9, 0.48);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.58, 0.56, 0.28);
    inner.position.set(0, -0.01, 0.03);
    g.add(inner);

    return g;
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.65 : 0.0;
  }

  triggerSquish(strength = 0.16) {
    this.squishVel = strength;
    this.earWiggle = 0.9;
  }

  triggerShake() {
    this.shakeTimer = 0.75;
    this.earWiggle = 1.0;
  }

  setPosture(mode) {
    this.posture = mode;
    if (mode !== 'stand') {
      this.hasTarget = false;
    }
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.72, young: 0.88, adult: 1.04, master: 1.12 };
    this.baseScale = scaleMap[capyData.stage] || 0.88;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const furMap = getBodyFurTexture(coatInfo);
      this.bodyMat.map = furMap;
      this.bodyMat.needsUpdate = true;
      this.limbMat.color.set(coatInfo.earHex);
      this.limbMat.map = furMap;
      this.limbMat.needsUpdate = true;
      this.earInnerMat.color.set(coatInfo.snoutHex);
      this.pawMat.color.set(coatInfo.snoutHex);
      this.faceCtrl.setCoat(coatInfo);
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
    this.faceCtrl.setExpression(expr, this.isBlinking);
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
        new THREE.SphereGeometry(0.135, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf4ae24, roughness: 0.58 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.018, 0.05, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.135, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x589d47, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.068, 0.125, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      // ふっくら折り畳んだタオル（角丸ボックス風）
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.075, 16),
        new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.95 })
      );
      towel.scale.set(1.15, 1.0, 0.85);
      towel.position.set(0, 0.032, -0.02);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.165, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.11, 0.94));
      this.accessoryMount.add(addYuzu(0.32, 0.72));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.12;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x5a3723, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.07, -0.03);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.03, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf4dec1, roughness: 0.88 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.01, -0.03);
      hatGroup.add(band);
      this.accessoryMount.add(hatGroup);
    } else if (accId === 'flower_crown') {
      const ring = new THREE.Group();
      const flowerColors = [0x7cc4fa, 0x9bd7ff, 0x62b0f0];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = new THREE.Group();
        fl.position.set(Math.cos(ang) * 0.24, 0.03, Math.sin(ang) * 0.22);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.02;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      // ★ ミニゲーム限定グッズ：頭乗せゆずアヒルおもちゃ
      const dg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 })
      );
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.09, 0);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 })
      );
      head.position.set(0, 0.18, 0.07);
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.03, 0.07, 8),
        new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 })
      );
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.17, 0.15);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      // ★ ミニゲーム限定グッズ：葉っぱの傘（トトロ風）
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.018, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 })
      );
      stem.position.set(0, 0.1, 0);
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshStandardMaterial({ color: 0x5ba349, roughness: 0.78, side: THREE.DoubleSide })
      );
      leaf.position.set(0, 0.12, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.12, 16), goldMat);
      base.position.y = 0.07;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.145, 0.16, Math.sin(a) * 0.145);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.44) {
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  update(dt) {
    this.time += dt;

    // ゆっくり自然なまばたき（カピバラらしく間隔長め）
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.18 : 3.8 + Math.random() * 5.0;
      this.faceCtrl.setExpression(this.currentExpression, this.isBlinking);
    }

    // なでた時の控えめでリアルな弾力反応
    const force = -110 * this.squishAmount - 12 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    // ゆっくりした深い呼吸（カピバラのまったり感）
    const breathe = Math.sin(this.time * (this.sleeping ? 1.05 : 1.55)) * 0.015;
    const sc = this.baseScale || 1;
    this.rig.scale.set(
      (1 + this.squishAmount * 0.45 - breathe * 0.4) * sc,
      (1 - this.squishAmount * 0.5 + breathe) * sc,
      (1 + this.squishAmount * 0.4 - breathe * 0.4) * sc
    );

    // 移動（のんびり確実に歩く）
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
        this.root.rotation.y += diff * Math.min(1, dt * 3.4);
      } else {
        this.hasTarget = false;
      }
    }

    // たまにゆっくり周囲を見回す
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 4.5 + Math.random() * 6.5;
      this.headLookTargetY = (Math.random() - 0.5) * 0.34;
    }

    // ポーズ補間（立ち / 座り / 伏せ / 入浴 / 睡眠 / 草はみ）
    const wantDown = this.sleeping || this.posture === 'lie' ? 1.0 : this.posture === 'sit' ? 0.65 : 0.0;
    this.postureBlend += (wantDown - this.postureBlend) * Math.min(1, dt * 3.2);

    if (this.inBath) {
      this.rig.position.y = -0.34 + Math.sin(this.time * 1.1) * 0.02;
      this.rig.rotation.z = 0;
      this.headGroup.rotation.x = -0.1 + Math.sin(this.time * 0.8) * 0.025;
      this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 2);
      this.legs.forEach((leg) => (leg.rotation.x = 0.65));
    } else if (this.isMoving) {
      const cadence = this.moveSpeed > 0.8 ? 8.5 : 4.8;
      const w = Math.sin(this.time * cadence);
      this.rig.position.y = Math.abs(w) * 0.028;
      this.rig.rotation.z = w * 0.02;
      this.headGroup.rotation.x = 0.05;
      this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * Math.min(1, dt * 3);
      const stride = this.moveSpeed > 0.8 ? 0.38 : 0.24;
      this.legs[0].rotation.x = w * stride;
      this.legs[3].rotation.x = w * stride;
      this.legs[1].rotation.x = -w * stride;
      this.legs[2].rotation.x = -w * stride;
    } else {
      // 立ち・座り・伏せ・睡眠のまったり静止ポーズ
      this.rig.position.y = -0.29 * this.postureBlend;
      this.rig.rotation.z = this.sleeping ? 0.08 : 0;

      // 脚の折り畳み（座りは後ろ足だけ折り、伏せは4本折り畳む）
      const frontFold = this.posture === 'sit' ? 0.12 : this.postureBlend * 1.15;
      const backFold = this.postureBlend * 1.2;
      this.legs[0].rotation.x += (-frontFold - this.legs[0].rotation.x) * Math.min(1, dt * 4);
      this.legs[1].rotation.x += (-frontFold - this.legs[1].rotation.x) * Math.min(1, dt * 4);
      this.legs[2].rotation.x += (backFold - this.legs[2].rotation.x) * Math.min(1, dt * 4);
      this.legs[3].rotation.x += (backFold - this.legs[3].rotation.x) * Math.min(1, dt * 4);

      if (this.sleeping) {
        this.headGroup.rotation.x += (0.28 - this.headGroup.rotation.x) * Math.min(1, dt * 2.5);
        this.headGroup.rotation.y += (0.14 - this.headGroup.rotation.y) * Math.min(1, dt * 2);
      } else if (this.posture === 'graze') {
        // 下を向いてゆっくりもぐもぐ咀嚼
        const chew = Math.sin(this.time * 6.5) * 0.05;
        this.headGroup.rotation.x += (0.46 + chew - this.headGroup.rotation.x) * Math.min(1, dt * 4);
      } else {
        // じっと一点を見つめてごく微かに呼吸する本物のカピバラ感
        const calmTilt = Math.sin(this.time * 0.55) * 0.02;
        this.headGroup.rotation.x += (calmTilt - this.headGroup.rotation.x) * Math.min(1, dt * 2.2);
        this.headGroup.rotation.y += (this.headLookTargetY - this.headGroup.rotation.y) * Math.min(1, dt * 1.4);
      }
    }

    // ブルブル身震いしぐさ
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z = Math.sin(this.time * 36) * 0.22 * (this.shakeTimer / 0.75);
    } else {
      this.headGroup.rotation.z *= 0.85;
    }

    // 耳ぴくぴく（たまに自然とピクッと動く）
    if (this.earWiggle <= 0.01 && Math.random() < 0.0025) {
      this.earWiggle = 0.55;
    }
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.4);
      const wig = Math.sin(this.time * 26) * 0.22 * this.earWiggle;
      this.leftEar.rotation.z = 0.35 + wig;
      this.rightEar.rotation.z = -0.35 - wig;
    } else {
      this.leftEar.rotation.z = 0.35;
      this.rightEar.rotation.z = -0.35;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 1.42 * (this.baseScale || 1), 0.55);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.faceCtrl.dispose();
    this.bodyMat.dispose();
    this.limbMat.dispose();
    this.headMat.dispose();
    this.earInnerMat.dispose();
    this.pawMat.dispose();
  }
}
