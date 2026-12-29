import * as THREE from 'three';
import { FaceTextureController, getSharedClayBumpTexture } from './faceTexture.js';

function createSculptedHeadGeometry() {
  // phiStart = -PI/2 により、+Z正面がUVのu=0.5に一致する
  const geo = new THREE.SphereGeometry(0.47, 34, 26, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // 全体をカピバラらしい横丸＆前長シルエットへ微調整
    x *= 0.94;
    y *= 0.86;
    z *= 1.18;

    // 前側（マズル）をほんのり箱丸くぷっくりさせる
    if (z > 0) {
      const noseFactor = Math.min(1, z / 0.55);
      z += noseFactor * 0.08;
      y -= noseFactor * 0.04;
      x *= 1 - noseFactor * 0.08;
    }
    // ほっぺの下部をもちっと広く
    if (y < 0) {
      x *= 1 + Math.min(0.12, -y * 0.25);
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedBodyGeometry() {
  const geo = new THREE.SphereGeometry(0.68, 32, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    x *= 0.94;
    y *= 0.84;
    z *= 1.26;

    // お腹の底を少しフラットにして座った時の安定感を出す
    if (y < -0.34) {
      y = -0.34 + (y + 0.34) * 0.35;
    }
    // お尻を丸くぷっくり
    if (z < -0.2) {
      x *= 1.04;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const SHARED_HEAD_GEO = createSculptedHeadGeometry();
const SHARED_BODY_GEO = createSculptedBodyGeometry();
const SHARED_LEG_GEO = new THREE.CapsuleGeometry(0.125, 0.16, 8, 14);
const SHARED_EAR_GEO = new THREE.SphereGeometry(0.12, 16, 12);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    // ぷにっ伸縮＆歩き揺れ用の内側ピボット
    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const bump = getSharedClayBumpTexture();

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bodyHex),
      roughness: 0.84,
      metalness: 0.0,
      bumpMap: bump,
      bumpScale: 0.008,
    });

    this.earMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.earHex),
      roughness: 0.86,
      metalness: 0.0,
    });

    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex),
      roughness: 0.9,
      metalness: 0.0,
    });

    this.bellyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.bellyHex),
      roughness: 0.88,
      metalness: 0.0,
    });

    // 顔テクスチャ管理
    this.faceCtrl = new FaceTextureController(coatInfo);
    this.headMat = new THREE.MeshStandardMaterial({
      map: this.faceCtrl.texture,
      roughness: 0.82,
      metalness: 0.0,
      bumpMap: bump,
      bumpScale: 0.005,
    });

    // ボディ構築
    this.bodyMesh = new THREE.Mesh(SHARED_BODY_GEO, this.bodyMat);
    this.bodyMesh.position.set(0, 0.56, -0.05);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.userData.capyId = capyData.id;
    this.rig.add(this.bodyMesh);

    // 柔らかいお腹パッチ
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 16), this.bellyMat);
    belly.scale.set(0.95, 0.72, 1.18);
    belly.position.set(0, 0.36, 0.02);
    belly.userData.capyId = capyData.id;
    this.rig.add(belly);

    // ちょこんと尻尾
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), this.earMat);
    tail.position.set(0, 0.55, -0.88);
    this.rig.add(tail);

    // 4本のもっちり脚
    this.legs = [];
    const legOffsets = [
      [-0.31, 0.21, 0.38],
      [0.31, 0.21, 0.38],
      [-0.32, 0.21, -0.44],
      [0.32, 0.21, -0.44],
    ];
    for (const [lx, ly, lz] of legOffsets) {
      const leg = new THREE.Mesh(SHARED_LEG_GEO, this.earMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      leg.userData.capyId = capyData.id;
      this.rig.add(leg);
      this.legs.push(leg);
    }

    // 頭ピボット（首振り・うなずき・アクセサリー乗せ）
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.94, 0.52);
    this.rig.add(this.headGroup);

    this.headMesh = new THREE.Mesh(SHARED_HEAD_GEO, this.headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    // 両耳
    this.leftEar = this._createEar(-1);
    this.rightEar = this._createEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    // 頭上アクセサリー用スロット
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, 0.39, 0.02);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 選択リング（足元のふんわりハイライト）
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.88, 32),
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

    // アニメーション内部状態
    this.time = Math.random() * 10;
    this.blinkTimer = 2 + Math.random() * 3;
    this.isBlinking = false;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.earWiggle = 0;

    // 移動・状態
    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  _createEar(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.33, 0.28, -0.1);
    g.rotation.z = side * -0.42;
    g.rotation.y = side * 0.25;

    const outer = new THREE.Mesh(SHARED_EAR_GEO, this.earMat);
    outer.scale.set(1.0, 0.9, 0.55);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(SHARED_EAR_GEO, this.earInnerMat);
    inner.scale.set(0.62, 0.56, 0.35);
    inner.position.set(0, -0.01, 0.035);
    g.add(inner);

    return g;
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.72 : 0.0;
  }

  triggerSquish(strength = 0.22) {
    this.squishVel = strength;
    this.earWiggle = 1.0;
  }

  syncData(capyData, coatInfo) {
    // 成長ステージに応じた体格スケール（ベビーは小柄＆さらに丸く）
    const scaleMap = { baby: 0.76, young: 0.9, adult: 1.04, master: 1.12 };
    const targetScale = scaleMap[capyData.stage] || 0.85;
    this.baseScale = targetScale;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      this.bodyMat.color.set(coatInfo.bodyHex);
      this.earMat.color.set(coatInfo.earHex);
      this.earInnerMat.color.set(coatInfo.snoutHex);
      this.bellyMat.color.set(coatInfo.bellyHex);
      this.faceCtrl.setCoat(coatInfo);
    }

    if (capyData.accessoryId !== this.currentAccessoryId) {
      this.setAccessory(capyData.accessoryId || 'none');
    }

    this.inBath = !!capyData.inBath;
    this.sleeping = !!capyData.sleeping;

    // 表情決定（一時表情の期限が切れていれば状態に応じて自動決定）
    const now = Date.now();
    let expr = 'normal';
    if (capyData.expressionUntil && now < capyData.expressionUntil) {
      expr = capyData.expression;
    } else if (this.sleeping) {
      expr = 'sleep';
    } else if (this.inBath) {
      expr = 'blissful';
    } else if (capyData.hunger < 25 || capyData.clean < 25) {
      expr = 'pout';
    } else if (capyData.bond >= 75 && capyData.hunger > 70) {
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

    const addYuzu = (yOffset = 0.14, scale = 1.0) => {
      const yg = new THREE.Group();
      yg.position.set(0, yOffset, 0);
      yg.scale.setScalar(scale);

      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf6b329, roughness: 0.62, metalness: 0.0 })
      );
      fruit.scale.set(1.06, 0.94, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.02, 0.06, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.15, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x5ba349, roughness: 0.75 })
      );
      leaf.scale.set(1.4, 0.28, 0.75);
      leaf.position.set(0.075, 0.14, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.08, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.92 })
      );
      towel.position.set(0, 0.03, -0.02);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.18, 0.95));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.12, 0.98));
      this.accessoryMount.add(addYuzu(0.35, 0.74));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.14;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.31, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x5a3723, roughness: 0.85 })
      );
      beret.scale.set(1.12, 0.44, 1.12);
      beret.position.set(0, 0.09, -0.03);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.035, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf4dec1, roughness: 0.85 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.02, -0.03);
      hatGroup.add(band);

      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.02, 0.08, 8),
        new THREE.MeshStandardMaterial({ color: 0x452817, roughness: 0.9 })
      );
      tip.position.set(0, 0.23, -0.03);
      hatGroup.add(tip);
      this.accessoryMount.add(hatGroup);
    } else if (accId === 'flower_crown') {
      const ring = new THREE.Group();
      const flowerColors = [0x7cc4fa, 0x9bd7ff, 0x62b0f0];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = new THREE.Group();
        fl.position.set(Math.cos(ang) * 0.27, 0.04, Math.sin(ang) * 0.24);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.068, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.72 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.026, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.025;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.13, 16), goldMat);
      base.position.y = 0.08;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.16, 0.18, Math.sin(a) * 0.16);
        this.accessoryMount.add(tip);
        const gem = new THREE.Mesh(
          new THREE.SphereGeometry(0.024, 8, 8),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xe9786b : 0x5fb6c4, roughness: 0.3 })
        );
        gem.position.set(Math.cos(a) * 0.195, 0.08, Math.sin(a) * 0.195);
        this.accessoryMount.add(gem);
      }
    }
  }

  setMoveTarget(x, z) {
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  update(dt) {
    this.time += dt;

    // 自然なまばたき制御
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.13 : 2.6 + Math.random() * 3.4;
      this.faceCtrl.setExpression(this.currentExpression, this.isBlinking);
    }

    // ぷにっバネ伸縮の減衰物理
    const k = 120;
    const damp = 10;
    const force = -k * this.squishAmount - damp * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    const breathe = Math.sin(this.time * (this.sleeping ? 1.5 : 2.4)) * 0.022;
    const sx = (1 + this.squishAmount * 0.7 - breathe * 0.5) * (this.baseScale || 1);
    const sy = (1 - this.squishAmount * 0.8 + breathe) * (this.baseScale || 1);
    const sz = (1 + this.squishAmount * 0.65 - breathe * 0.5) * (this.baseScale || 1);
    this.rig.scale.set(sx, sy, sz);

    // 移動（とことこ歩き）
    this.isMoving = false;
    if (this.hasTarget && !this.inBath && !this.sleeping) {
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        this.isMoving = true;
        const speed = 1.05;
        const step = Math.min(dist, speed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;

        const targetAngle = Math.atan2(dx, dz);
        let diff = targetAngle - this.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.root.rotation.y += diff * Math.min(1, dt * 6);
      } else {
        this.hasTarget = false;
      }
    }

    // ポーズ演出（入浴・お昼寝・歩行・待機）
    if (this.inBath) {
      this.rig.position.y = -0.14 + Math.sin(this.time * 1.8) * 0.035;
      this.headGroup.rotation.x = -0.12 + Math.sin(this.time * 1.3) * 0.04;
      this.headGroup.rotation.z = Math.sin(this.time * 0.9) * 0.05;
    } else if (this.sleeping) {
      this.rig.position.y = -0.12;
      this.headGroup.rotation.x = 0.24;
      this.headGroup.rotation.z = 0.14;
    } else if (this.isMoving) {
      const w = Math.sin(this.time * 9.5);
      this.rig.position.y = Math.abs(w) * 0.06;
      this.rig.rotation.z = w * 0.045;
      this.headGroup.rotation.x = 0.05;
      this.headGroup.rotation.z = -w * 0.04;
      this.legs[0].rotation.x = w * 0.45;
      this.legs[3].rotation.x = w * 0.45;
      this.legs[1].rotation.x = -w * 0.45;
      this.legs[2].rotation.x = -w * 0.45;
    } else {
      this.rig.position.y *= 0.85;
      this.rig.rotation.z *= 0.85;
      this.headGroup.rotation.x = Math.sin(this.time * 1.1) * 0.04;
      this.headGroup.rotation.y = Math.sin(this.time * 0.65) * 0.12;
      this.headGroup.rotation.z = Math.cos(this.time * 0.8) * 0.03;
      this.legs.forEach((leg) => (leg.rotation.x *= 0.82));
    }

    // 耳ぴくぴく
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.2);
      const wig = Math.sin(this.time * 28) * 0.25 * this.earWiggle;
      this.leftEar.rotation.z = 0.42 + wig;
      this.rightEar.rotation.z = -0.42 - wig;
    } else {
      this.leftEar.rotation.z = 0.42;
      this.rightEar.rotation.z = -0.42;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 1.35 * (this.baseScale || 1), 0.25);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.faceCtrl.dispose();
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.earMat.dispose();
    this.earInnerMat.dispose();
    this.bellyMat.dispose();
  }
}
