import * as THREE from 'three';
import { CapybaraActor } from '../graphics/capybaraMesh.js?v=2.3.2';
import { clayMat } from '../graphics/itemBuilders.js?v=2.3.2';
import { COAT_VARIETIES, getCatalogItem } from './catalogData.js?v=2.3.2';

export class ParkWorld {
  constructor(parentScene, lightingRig, effects) {
    this.lightingRig = lightingRig;
    this.effects = effects;

    this.group = new THREE.Group();
    this.group.name = 'ParkWorld';
    this.group.visible = false;
    parentScene.add(this.group);

    this.active = false;
    this.time = 0;
    this.actors = new Map(); // capyId -> { actor, wanderTimer, dashBoost }
    this.butterflies = [];
    this.parkLamps = [];
    this.groundMesh = null;

    this.flowerInstances = null;
    this.flowerMeta = [];
    this.dummy = new THREE.Object3D();

    this._buildParkEnvironment();
  }

  _hillHeight(x, z) {
    // 中心の広場は歩きやすく平坦、外周に向かってゆるやかに丘になる
    const r = Math.hypot(x, z);
    if (r < 3.4) return 0.0;
    const t = Math.min(1, (r - 3.4) / 6.2);
    return Math.sin(t * Math.PI * 0.5) * 0.65 + Math.sin(x * 0.45) * Math.cos(z * 0.45) * 0.14 * t;
  }

  _buildParkEnvironment() {
    // 1. なだらかな草原の丘（頂点変形でクレイ感ある起伏）
    const groundGeo = new THREE.CylinderGeometry(9.6, 10.2, 0.7, 48, 8);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        pos.setY(i, y + this._hillHeight(x, z));
      }
    }
    groundGeo.computeVertexNormals();

    this.groundMesh = new THREE.Mesh(
      groundGeo,
      clayMat(0x7fc06c, { roughness: 0.92 })
    );
    this.groundMesh.position.y = -0.35;
    this.groundMesh.receiveShadow = true;
    this.groundMesh.userData.isGround = true;
    this.group.add(this.groundMesh);

    const earthBottom = new THREE.Mesh(
      new THREE.CylinderGeometry(10.1, 8.2, 1.4, 42),
      clayMat(0x966e4a, { roughness: 0.95 })
    );
    earthBottom.position.y = -1.35;
    this.group.add(earthBottom);

    // 2. 小道＆ピクニック広場（クリーム色の石畳）
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.35, 0.06, 32),
      clayMat(0xf2e3c6, { roughness: 0.9 })
    );
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    plaza.userData.isGround = true;
    this.group.add(plaza);

    // ピクニックシート＆バスケット
    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.035, 1.65),
      clayMat(0xf7b2a6, { roughness: 0.94 })
    );
    sheet.position.set(2.35, 0.05, 1.75);
    sheet.rotation.y = -0.35;
    sheet.receiveShadow = true;
    this.group.add(sheet);

    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.34, 0.42),
      clayMat(0xc58d52, { roughness: 0.85 })
    );
    basket.position.set(2.75, 0.23, 1.55);
    basket.rotation.y = -0.35;
    basket.castShadow = true;
    this.group.add(basket);

    // 3. InstancedMesh による一面の青いネモフィラ花畑（320輪・超軽量）
    const flowerCount = 320;
    const petalGeo = new THREE.CylinderGeometry(0.18, 0.05, 0.09, 5);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0x76c7ff,
      roughness: 0.72,
      metalness: 0.0,
    });
    this.flowerInstances = new THREE.InstancedMesh(petalGeo, petalMat, flowerCount);
    this.flowerInstances.receiveShadow = true;

    const palette = [
      new THREE.Color(0x6ec3ff),
      new THREE.Color(0x8cd4ff),
      new THREE.Color(0x5ab2f5),
      new THREE.Color(0xa6e1ff),
    ];

    let placed = 0;
    let attempts = 0;
    while (placed < flowerCount && attempts < 2000) {
      attempts++;
      const angle = Math.random() * Math.PI * 2;
      const rad = 3.25 + Math.random() * 5.65;
      const fx = Math.cos(angle) * rad;
      const fz = Math.sin(angle) * rad;

      // ピクニックシートやベンチ付近は避ける
      if (Math.hypot(fx - 2.35, fz - 1.75) < 1.5) continue;
      if (Math.hypot(fx + 2.6, fz + 2.9) < 1.5) continue;

      const fy = this._hillHeight(fx, fz) + 0.14;
      const scale = 0.75 + Math.random() * 0.55;
      const phase = Math.random() * Math.PI * 2;

      this.flowerMeta.push({ x: fx, y: fy, z: fz, scale, phase });
      this.dummy.position.set(fx, fy, fz);
      this.dummy.scale.setScalar(scale);
      this.dummy.rotation.set(0, phase, 0);
      this.dummy.updateMatrix();
      this.flowerInstances.setMatrixAt(placed, this.dummy.matrix);
      this.flowerInstances.setColorAt(placed, palette[placed % palette.length]);
      placed++;
    }
    this.flowerInstances.count = placed;
    this.flowerInstances.instanceMatrix.needsUpdate = true;
    if (this.flowerInstances.instanceColor) this.flowerInstances.instanceColor.needsUpdate = true;
    this.group.add(this.flowerInstances);

    // 4. 白い公園ベンチ＆街灯
    const bench = this._createParkBench();
    bench.position.set(-2.6, this._hillHeight(-2.6, -2.9), -2.9);
    bench.rotation.y = 0.55;
    this.group.add(bench);

    const lampPost = this._createParkLamp();
    lampPost.group.position.set(-3.9, this._hillHeight(-3.9, -2.1), -2.1);
    this.group.add(lampPost.group);
    this.parkLamps.push(lampPost.light);

    // 5. 背景の白い柵＆春色の木々
    const whiteWood = clayMat(0xfffaf0, { roughness: 0.85 });
    for (let i = -7; i <= 7; i++) {
      const a = Math.PI + i * 0.18;
      const r = 8.45;
      const px = Math.sin(a) * r;
      const pz = Math.cos(a) * r;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.14), whiteWood);
      post.position.set(px, this._hillHeight(px, pz) + 0.36, pz);
      post.rotation.y = a;
      post.castShadow = true;
      this.group.add(post);
    }

    const trees = [
      [-6.3, -4.6, 1.1, 0xf6b8c7], // 桜ピンクの木
      [6.2, -4.8, 1.05, 0x76b865], // 若葉グリーンの木
      [6.8, 2.2, 0.9, 0xf6b8c7],
    ];
    for (const [tx, tz, sc, leafCol] of trees) {
      const tr = this._createParkTree(leafCol);
      tr.position.set(tx, this._hillHeight(tx, tz), tz);
      tr.scale.setScalar(sc);
      this.group.add(tr);
    }

    // 6. ひらひら舞う白い蝶々（5匹）
    for (let i = 0; i < 5; i++) {
      const bf = this._createButterfly(i % 2 === 0 ? 0xfffef5 : 0xffe88c);
      this.group.add(bf.group);
      this.butterflies.push({
        ...bf,
        angle: (i / 5) * Math.PI * 2,
        radius: 2.6 + i * 0.85,
        speed: 0.45 + Math.random() * 0.35,
        baseY: 1.2 + Math.random() * 0.9,
      });
    }
  }

  _createParkBench() {
    const g = new THREE.Group();
    const white = clayMat(0xfffaf2, { roughness: 0.8 });
    const legMat = clayMat(0x6d5847, { roughness: 0.85 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.62), white);
    seat.position.y = 0.46;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.46, 0.1), white);
    back.position.set(0, 0.78, -0.26);
    back.rotation.x = -0.15;
    back.castShadow = true;
    g.add(seat, back);

    [-0.75, 0.75].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.52), legMat);
      leg.position.set(lx, 0.23, 0);
      leg.castShadow = true;
      g.add(leg);
    });
    return g;
  }

  _createParkLamp() {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.6, 10), clayMat(0x4b4642));
    pole.position.y = 1.3;
    pole.castShadow = true;
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      clayMat(0xfff0be, { emissive: 0xffc15e, emissiveIntensity: 0.8, roughness: 0.35 })
    );
    globe.position.y = 2.7;
    group.add(pole, globe);

    const light = new THREE.PointLight(0xffcb78, 0.25, 11, 1.5);
    light.position.set(0, 2.65, 0);
    group.add(light);
    return { group, light };
  }

  _createParkTree(leafHex) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.6, 12), clayMat(0x885c3d));
    trunk.position.y = 0.8;
    trunk.castShadow = true;
    g.add(trunk);

    const lMat = clayMat(leafHex, { roughness: 0.86 });
    [
      [0, 2.0, 0, 1.0],
      [-0.6, 1.7, 0.25, 0.68],
      [0.62, 1.75, -0.2, 0.7],
      [0.1, 2.55, 0.12, 0.62],
    ].forEach(([x, y, z, r]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), lMat);
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
    });
    return g;
  }

  _createButterfly(colorHex) {
    const group = new THREE.Group();
    const wMat = clayMat(colorHex, { roughness: 0.6, noBump: true });
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.015, 0.18), wMat);
    leftWing.position.x = -0.08;
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.015, 0.18), wMat);
    rightWing.position.x = 0.08;
    group.add(leftWing, rightWing);
    return { group, leftWing, rightWing };
  }

  setVisible(flag) {
    this.active = !!flag;
    this.group.visible = this.active;
  }

  registerLamps() {
    this.lightingRig.clearExtraLamps();
    for (const lamp of this.parkLamps) {
      this.lightingRig.registerExtraLamp(lamp, 1.25);
    }
  }

  syncState(state) {
    // 公園では所有している全カピバラ（または待機組）が元気に駆け回る
    const capys = state.capybaras || [];
    const keepIds = new Set(capys.map((c) => c.id));

    for (const [id, entry] of this.actors.entries()) {
      if (!keepIds.has(id)) {
        this.group.remove(entry.actor.root);
        entry.actor.dispose();
        this.actors.delete(id);
      }
    }

    capys.forEach((capy, idx) => {
      const coat = getCatalogItem(COAT_VARIETIES, capy.coatId);
      let entry = this.actors.get(capy.id);
      if (!entry) {
        const actor = new CapybaraActor(capy, coat);
        const ang = (idx / Math.max(1, capys.length)) * Math.PI * 2;
        const r = idx === 0 ? 0.5 : 2.1;
        actor.root.position.set(Math.cos(ang) * r, 0.05, Math.sin(ang) * r);
        this.group.add(actor.root);
        entry = { actor, wanderTimer: 1.0 + Math.random() * 2.5 };
        this.actors.set(capy.id, entry);
      }

      // 公園では入浴・就寝ポーズを解除して元気な姿で描画
      const parkViewData = { ...capy, inBath: false, sleeping: false };
      entry.actor.syncData(parkViewData, coat);
      entry.actor.setSelected(capy.id === state.selectedCapyId);
    });
  }

  /**
   * 公園にいるカピバラ全員を中央へ全力集合させる！
   */
  rallyAllToCenter() {
    let i = 0;
    for (const entry of this.actors.values()) {
      const ang = (i / Math.max(1, this.actors.size)) * Math.PI * 2;
      const rad = i === 0 ? 0.2 : 1.35;
      entry.actor.setMoveTarget(Math.cos(ang) * rad, Math.sin(ang) * rad);
      entry.actor.triggerSquish(0.24);
      entry.wanderTimer = 5.5;
      i++;
    }
  }

  getActor(capyId) {
    return this.actors.get(capyId)?.actor || null;
  }

  getAllActors() {
    return Array.from(this.actors.values()).map((e) => e.actor);
  }

  getPickableMeshes() {
    const meshes = [];
    for (const { actor } of this.actors.values()) {
      meshes.push(actor.bodyMesh, actor.headMesh);
    }
    return meshes;
  }

  getGroundHitMeshes() {
    return this.groundMesh ? [this.groundMesh] : [];
  }

  update(dt, lockWander = false) {
    if (!this.active) return;
    
    
    window.__capiparaDecor?.tick?.();
window.__capiparaSeason?.update?.(dt, this.group, null, false);
this.time += dt;

    // ネモフィラの花畑が春の風でそよそよ揺れる
    if (this.flowerInstances && this.flowerMeta.length) {
      for (let i = 0; i < this.flowerMeta.length; i++) {
        const m = this.flowerMeta[i];
        const sway = Math.sin(this.time * 2.1 + m.phase + m.x * 0.4) * 0.14;
        this.dummy.position.set(m.x, m.y, m.z);
        this.dummy.scale.setScalar(m.scale);
        this.dummy.rotation.set(sway, m.phase, sway * 0.7);
        this.dummy.updateMatrix();
        this.flowerInstances.setMatrixAt(i, this.dummy.matrix);
      }
      this.flowerInstances.instanceMatrix.needsUpdate = true;
    }

    // 蝶々アニメーション
    for (const bf of this.butterflies) {
      bf.angle += dt * bf.speed;
      const bx = Math.cos(bf.angle) * bf.radius;
      const bz = Math.sin(bf.angle * 1.15) * bf.radius;
      const by = bf.baseY + Math.sin(this.time * 3.4 + bf.angle * 2) * 0.35;
      bf.group.position.set(bx, by, bz);
      bf.group.rotation.y = -bf.angle;
      const flap = Math.sin(this.time * 18 + bf.angle) * 0.7;
      bf.leftWing.rotation.z = flap;
      bf.rightWing.rotation.z = -flap;
    }

    // LIVELY_AI_V16: ネモフィラの丘を元気に駆け回り、花畑で草はみ＆ジャンプ！
    for (const entry of this.actors.values()) {
      const a = entry.actor;
      if (!lockWander) {
        entry.wanderTimer -= dt;
        if (entry.wanderTimer <= 0) {
          const r = Math.random();
          if (r < 0.64) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 0.6 + Math.random() * 4.8;
            a.setMoveTarget(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.95 + Math.random() * 0.35);
            if (Math.random() < 0.3) a.triggerHop(0.18);
            entry.wanderTimer = 3.0 + Math.random() * 2.8;
          } else if (r < 0.86) {
            a.setPosture('graze');
            entry.wanderTimer = 3.2 + Math.random() * 2.6;
          } else {
            a.setPosture('sit');
            entry.wanderTimer = 3.8 + Math.random() * 2.8;
          }
        }
      }
      a.update(lockWander ? dt * 1.25 : dt);
      a.root.position.y = this._hillHeight(a.root.position.x, a.root.position.z) + 0.05;
    }
  }
}
