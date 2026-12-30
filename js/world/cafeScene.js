import * as THREE from 'three';
import { CapybaraActor } from '../graphics/capybaraMesh.js?v=1.3.2';
import {
  buildCafeCounter,
  buildCafeTable,
  buildFurniture,
  buildGuestMesh,
  clayMat,
} from '../graphics/itemBuilders.js?v=1.3.2';
import { getCatalogItem, COAT_VARIETIES } from './catalogData.js?v=1.3.2';

// 最大6テーブル（12席）分の座標定義

function createCafeSignTexture(cafeName, isOpen) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#4A2F1E';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#E8B872';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#FFF7E8';
  ctx.font = '800 38px "M PLUS Rounded 1c", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cafeName || 'カピパラCafe', 256, 62);

  // OPEN / CLOSED バッジ
  ctx.fillStyle = isOpen ? '#6AC066' : '#8E7866';
  ctx.beginPath();
  ctx.roundRect(156, 98, 200, 38, 18);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px sans-serif';
  ctx.fillText(isOpen ? '☕ OPEN 営業中' : '🌙 CLOSED 準備中', 256, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const TABLE_SPOTS = [
  { x: -2.6, z: 0.2 },
  { x:  2.6, z: 0.2 },
  { x: -2.6, z: 3.1 },
  { x:  2.6, z: 3.1 },
  { x:  0.0, z: 3.8 },
  { x:  4.6, z: 1.7 },
];

function createBubbleSprite(emoji, bgHex = '#FFFDF7') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  // 丸い吹き出し
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(64, 58, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#C48A55';
  ctx.lineWidth = 6;
  ctx.stroke();

  // 下の三角しっぽ
  ctx.beginPath();
  ctx.moveTo(52, 96);
  ctx.lineTo(64, 116);
  ctx.lineTo(76, 96);
  ctx.closePath();
  ctx.fill();

  ctx.font = '50px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 60);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.85, 0.85, 1);
  return { sprite: sp, texture: tex, material: mat };
}

export class CafeWorld {
  constructor(parentScene, lightingRig, effects) {
    this.lightingRig = lightingRig;
    this.effects = effects;

    this.group = new THREE.Group();
    this.group.name = 'CafeWorld';
    this.group.visible = false;
    parentScene.add(this.group);

    this.active = false;
    this.time = 0;
    this.steamTimer = 0;

    this.counterGroup = null;
    this.lastEspressoLevel = -1;
    this.tablesGroup = new THREE.Group();
    this.group.add(this.tablesGroup);
    this.lastTableCount = -1;

    this.footBathNode = null;
    this.lastFootBathLevel = -1;

    this.partTimerGroup = new THREE.Group();
    this.group.add(this.partTimerGroup);
    this.lastPartTimerLevel = -1;

    this.staffActors = new Map(); // capyId -> { actor, wanderTimer }
    this.guestNodes = new Map();  // guestUid -> { root, bubbleObj, servedState }
    this.cafeLamps = [];
    this.signMesh = null;
    this.lastSignKey = '';

    this._buildCafeBase();
  }

  _buildCafeBase() {
    // 1. カフェの床（あたたかいテラコッタ＆木製テラス）
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.4, 10.6),
      clayMat(0xe7c399, { roughness: 0.86 })
    );
    floor.position.set(0, -0.2, 0.4);
    floor.receiveShadow = true;
    this.group.add(floor);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(12.6, 0.6, 11.0),
      clayMat(0xa5744b, { roughness: 0.92 })
    );
    trim.position.set(0, -0.65, 0.4);
    this.group.add(trim);

    // 2. 奥のカフェ壁（低めの腰壁＋おしゃれオーニングで視界を遮らない）
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 3.1, 0.35),
      clayMat(0xfff1dc, { roughness: 0.9 })
    );
    backWall.position.set(0, 1.55, -4.75);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    this.group.add(backWall);

    // ストライプのオーニング屋根（カフェらしさ演出）
    const awningGroup = new THREE.Group();
    awningGroup.position.set(0, 3.0, -4.1);
    awningGroup.rotation.x = 0.25;
    for (let i = 0; i < 10; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 0.14, 1.45),
        clayMat(i % 2 === 0 ? 0xd87c5a : 0xfff6e8, { roughness: 0.82 })
      );
      stripe.position.x = -5.22 + i * 1.16;
      stripe.castShadow = true;
      awningGroup.add(stripe);
    }
    this.group.add(awningGroup);

    // 吊り下げカフェランプ3灯（夕方〜夜に暖かく点灯）
    const lampMat = clayMat(0xffdf96, { emissive: 0xffae42, emissiveIntensity: 0.7, roughness: 0.4 });
    [-3.2, 0, 3.2].forEach((lx) => {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), lampMat);
      bulb.position.set(lx, 2.75, -3.55);
      this.group.add(bulb);
      const pl = new THREE.PointLight(0xffbe6b, 0.3, 9.0, 1.5);
      pl.position.set(lx, 2.6, -3.2);
      this.group.add(pl);
      this.cafeLamps.push(pl);
    });

    // 観葉植物（両端）
    [-5.1, 5.1].forEach((px) => {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.55, 14), clayMat(0xc0764a));
      pot.position.set(px, 0.275, -3.8);
      pot.castShadow = true;
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), clayMat(0x649e55));
      leaves.position.set(px, 0.92, -3.8);
      leaves.castShadow = true;
      this.group.add(pot, leaves);
    });

    // 中央のカフェ用ふわふわラグ（看板カピバラの定位置）
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 0.04, 28),
      clayMat(0xf4d8b3, { roughness: 0.95 })
    );
    rug.position.set(0, 0.02, 0.55);
    rug.receiveShadow = true;
    this.group.add(rug);
  }

  setVisible(flag) {
    this.active = !!flag;
    this.group.visible = this.active;
  }

  registerLamps() {
    this.lightingRig.clearExtraLamps();
    for (const lamp of this.cafeLamps) {
      this.lightingRig.registerExtraLamp(lamp, 1.15);
    }
  }

  syncState(state, activeGuests = []) {
    const upg = state.cafe.upgrades || {};

    // 1. カウンター＆エスプレッソマシン
    const espLv = upg.espresso_pro || 0;
    if (espLv !== this.lastEspressoLevel) {
      this.lastEspressoLevel = espLv;
      if (this.counterGroup) this.group.remove(this.counterGroup);
      this.counterGroup = buildCafeCounter(espLv);
      this.counterGroup.position.set(0, 0, -3.15);
      this.group.add(this.counterGroup);
    }

    // 2. 客席テーブル（ベース2卓 + テラス増設ごとに1卓追加、最大6卓）
    const tableCount = Math.min(TABLE_SPOTS.length, 2 + (upg.terrace_seats || 0));
    if (tableCount !== this.lastTableCount) {
      this.lastTableCount = tableCount;
      while (this.tablesGroup.children.length) {
        this.tablesGroup.remove(this.tablesGroup.children[0]);
      }
      for (let i = 0; i < tableCount; i++) {
        const t = buildCafeTable();
        t.position.set(TABLE_SPOTS[i].x, 0, TABLE_SPOTS[i].z);
        this.tablesGroup.add(t);
      }
    }

    // 3. 足湯ラウンジ（解放時のみ表示）
    const fbLv = upg.foot_bath || 0;
    if (fbLv !== this.lastFootBathLevel) {
      this.lastFootBathLevel = fbLv;
      if (this.footBathNode) {
        this.group.remove(this.footBathNode.group);
        this.footBathNode = null;
      }
      if (fbLv > 0) {
        this.footBathNode = buildFurniture('hinoki_tub');
        this.footBathNode.group.scale.setScalar(0.88);
        this.footBathNode.group.position.set(-4.65, 0, 1.55);
        this.group.add(this.footBathNode.group);
      }
    }

    // 4. アルバイト店員（カウンター裏に配置）
    const ptLv = upg.part_timer || 0;
    if (ptLv !== this.lastPartTimerLevel) {
      this.lastPartTimerLevel = ptLv;
      while (this.partTimerGroup.children.length) {
        this.partTimerGroup.remove(this.partTimerGroup.children[0]);
      }
      const apronColors = [0x6ea669, 0xd88c52, 0x629ec2];
      for (let i = 0; i < ptLv; i++) {
        const staff = buildGuestMesh(apronColors[i % apronColors.length]);
        staff.position.set(-1.5 + i * 1.5, 0, -4.05);
        this.partTimerGroup.add(staff);
      }
    }

    // 4.5 看板ボードに店名＆営業状態を動的描画
    const signKey = `${state.cafe.name}|${state.cafe.isOpen}`;
    if (signKey !== this.lastSignKey) {
      this.lastSignKey = signKey;
      if (this.signMesh) {
        this.group.remove(this.signMesh);
        this.signMesh.material.map?.dispose();
        this.signMesh.material.dispose();
      }
      const signTex = createCafeSignTexture(state.cafe.name, state.cafe.isOpen);
      this.signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.55, 0.72),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
      );
      this.signMesh.position.set(0, 2.55, -3.52);
      this.group.add(this.signMesh);
    }

    // 5. 出勤カピバラ同期
    this._syncStaffCapybaras(state);

    // 6. 来店お客さん同期
    this._syncGuests(activeGuests);
  }

  _syncStaffCapybaras(state) {
    const workers = state.capybaras.filter((c) => c.assignedToCafe);
    const keepIds = new Set(workers.map((c) => c.id));

    for (const [id, entry] of this.staffActors.entries()) {
      if (!keepIds.has(id)) {
        this.group.remove(entry.actor.root);
        entry.actor.dispose();
        this.staffActors.delete(id);
      }
    }

    workers.forEach((capy, idx) => {
      const coat = getCatalogItem(COAT_VARIETIES, capy.coatId);
      let entry = this.staffActors.get(capy.id);
      if (!entry) {
        const actor = new CapybaraActor(capy, coat);
        actor.root.position.set((idx - 0.5) * 1.2, 0.02, 0.55 + (idx % 2) * 0.8);
        this.group.add(actor.root);
        entry = { actor, wanderTimer: 1 + Math.random() * 2.5 };
        this.staffActors.set(capy.id, entry);
      }
      entry.actor.syncData(capy, coat);
      entry.actor.setSelected(capy.id === state.selectedCapyId);
    });
  }

  _syncGuests(activeGuests) {
    const keepIds = new Set(activeGuests.map((g) => g.uid));

    for (const [uid, node] of this.guestNodes.entries()) {
      if (!keepIds.has(uid)) {
        this.group.remove(node.root);
        if (node.bubbleObj) {
          node.bubbleObj.texture.dispose();
          node.bubbleObj.material.dispose();
        }
        this.guestNodes.delete(uid);
      }
    }

    for (const g of activeGuests) {
      let node = this.guestNodes.get(g.uid);
      const seatPos = this._getSeatCoords(g.seatIndex);

      if (!node) {
        const root = buildGuestMesh(g.colorHex);
        root.position.set(seatPos.x, 0.08, seatPos.z);
        root.rotation.y = seatPos.rotY;
        root.traverse((obj) => {
          obj.userData.guestUid = g.uid;
        });

        const bubbleObj = createBubbleSprite(g.menu.emoji);
        bubbleObj.sprite.position.set(0, 2.05, 0);
        bubbleObj.sprite.userData.guestUid = g.uid;
        root.add(bubbleObj.sprite);

        this.group.add(root);
        node = { root, bubbleObj, servedState: false };
        this.guestNodes.set(g.uid, node);
      }

      // 接客済みになったら吹き出しをハートに変更
      if (g.served && !node.servedState) {
        node.servedState = true;
        node.root.remove(node.bubbleObj.sprite);
        node.bubbleObj.texture.dispose();
        node.bubbleObj.material.dispose();
        const nextBubble = createBubbleSprite('🧡', '#FFF3DF');
        nextBubble.sprite.position.set(0, 2.05, 0);
        node.root.add(nextBubble.sprite);
        node.bubbleObj = nextBubble;
      }
    }
  }

  _getSeatCoords(seatIndex) {
    const tableIdx = Math.floor(seatIndex / 2) % TABLE_SPOTS.length;
    const side = seatIndex % 2 === 0 ? -1 : 1;
    const spot = TABLE_SPOTS[tableIdx];
    return {
      x: spot.x + side * 0.96,
      z: spot.z,
      rotY: side < 0 ? Math.PI / 2 : -Math.PI / 2,
    };
  }

  getActor(capyId) {
    return this.staffActors.get(capyId)?.actor || null;
  }

  getGuestWorldPosition(guestUid) {
    const node = this.guestNodes.get(guestUid);
    if (!node) return new THREE.Vector3(0, 1.5, 0);
    return new THREE.Vector3(node.root.position.x, 1.8, node.root.position.z);
  }

  getPickableMeshes() {
    const list = [];
    for (const { actor } of this.staffActors.values()) {
      list.push(actor.bodyMesh, actor.headMesh);
    }
    for (const node of this.guestNodes.values()) {
      if (node.bubbleObj?.sprite) list.push(node.bubbleObj.sprite);
      node.root.traverse((obj) => {
        if (obj.isMesh) list.push(obj);
      });
    }
    return list;
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;

    // 足湯の湯気とゆず揺れ
    if (this.footBathNode) {
      this.footBathNode.floatingItems.forEach((y, i) => {
        y.position.y = 0.66 + Math.sin(this.time * 2.2 + i) * 0.02;
      });
      this.steamTimer += dt;
      if (this.steamTimer >= 0.7) {
        this.steamTimer = 0;
        this.effects.spawnSteam(new THREE.Vector3(-4.65, 0.85, 1.55));
      }
    }

    // REALISTIC_CALM_AI_V13: カフェでも落ち着いて座ったりゆっくり接客巡回
    for (const entry of this.staffActors.values()) {
      const a = entry.actor;
      entry.wanderTimer -= dt;
      if (entry.wanderTimer <= 0) {
        const r = Math.random();
        if (r < 0.5) {
          a.setPosture(Math.random() < 0.6 ? 'sit' : 'stand');
          entry.wanderTimer = 10 + Math.random() * 12;
        } else if (r < 0.72) {
          a.setPosture('lie');
          entry.wanderTimer = 14 + Math.random() * 14;
        } else {
          const tx = (Math.random() - 0.5) * 3.8;
          const tz = -0.8 + Math.random() * 3.6;
          a.setMoveTarget(tx, tz, 0.46);
          entry.wanderTimer = 10 + Math.random() * 10;
        }
      }
      a.update(dt);
    }

    // お客さんの吹き出しふんわり揺れ
    let idx = 0;
    for (const node of this.guestNodes.values()) {
      if (node.bubbleObj?.sprite) {
        node.bubbleObj.sprite.position.y = 2.02 + Math.sin(this.time * 3.2 + idx) * 0.08;
      }
      idx++;
    }
  }
}
