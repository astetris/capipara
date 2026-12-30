import * as THREE from 'three';
import { CapybaraActor } from '../graphics/capybaraMesh.js?v=1.4.0';
import { buildFurniture, clayMat } from '../graphics/itemBuilders.js?v=1.4.0';
import { getCatalogItem, COAT_VARIETIES } from './catalogData.js?v=1.4.0';


function createHomeSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F7E5C8';
  ctx.fillRect(0, 0, 512, 220);
  ctx.strokeStyle = '#B8824E';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 200);
  ctx.fillStyle = '#4A3121';
  ctx.font = '800 38px "M PLUS Rounded 1c", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('カピバラのパラダイス', 256, 86);
  ctx.fillStyle = '#9C6839';
  ctx.font = '700 24px sans-serif';
  ctx.fillText('🍊 MY HOME & ONSEN ♨️', 256, 148);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FURNITURE_SLOTS = {
  bath:   { pos: new THREE.Vector3(-2.35, 0, -1.45), rotY: 0.25 },
  lounge: { pos: new THREE.Vector3(2.35, 0, -1.35),  rotY: -0.35 },
  decor:  { pos: new THREE.Vector3(2.55, 0, 1.85),   rotY: -0.5 },
};

export class HomeWorld {
  constructor(parentScene, lightingRig, effects) {
    this.lightingRig = lightingRig;
    this.effects = effects;

    this.group = new THREE.Group();
    this.group.name = 'HomeWorld';
    parentScene.add(this.group);

    this.actors = new Map(); // capyId -> { actor, wanderTimer }
    this.furnitureNodes = {}; // slot -> { id, built }
    this.steamTimer = 0;
    this.time = 0;
    this.active = true;

    this._buildEnvironment();
  }

  _buildEnvironment() {
    // 1. 丸い箱庭アイランド（クレイ風の芝生＋土の断面）
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.6, 0.5, 42),
      clayMat(0x8bc174, { roughness: 0.92 })
    );
    grass.position.y = -0.25;
    grass.receiveShadow = true;
    this.group.add(grass);

    const earthBase = new THREE.Mesh(
      new THREE.CylinderGeometry(7.55, 6.2, 1.2, 42),
      clayMat(0x9a704c, { roughness: 0.95 })
    );
    earthBase.position.y = -1.1;
    this.group.add(earthBase);

    // 2. 温かみのある木製テラス床（中央エリア）
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(4.55, 4.65, 0.14, 36),
      clayMat(0xdca872, { roughness: 0.84 })
    );
    deck.position.y = 0.01;
    deck.receiveShadow = true;
    this.group.add(deck);

    // 縁取りの丸い石ステップ
    for (let i = 0; i < 6; i++) {
      const stone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.46, 0.1, 14),
        clayMat(0xcac2b5, { roughness: 0.9 })
      );
      const a = 0.35 + i * 0.22;
      stone.position.set(Math.sin(a) * 5.2, 0.04, Math.cos(a) * 5.2);
      stone.receiveShadow = true;
      this.group.add(stone);
    }

    // 3. 奥側のちいさな丸太フェンス＆木々（360度見回しを邪魔しない低め設計）
    const fenceMat = clayMat(0xb67e4c, { roughness: 0.88 });
    for (let i = -5; i <= 5; i++) {
      const angle = Math.PI + i * 0.21;
      const r = 6.25;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 10), fenceMat);
      post.position.set(Math.sin(angle) * r, 0.42, Math.cos(angle) * r);
      post.castShadow = true;
      this.group.add(post);
    }

    // もこもこクレイ樹木（3本）
    const treePositions = [
      [-5.2, -3.5, 1.05],
      [5.1, -3.6, 0.95],
      [-5.5, 1.9, 0.82],
    ];
    for (const [tx, tz, sc] of treePositions) {
      const tree = this._createClayTree();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      this.group.add(tree);
    }

    // 小さな草むら＆白い小花
    const bushCoords = [
      [-4.2, -4.6], [-2.0, -5.5], [1.8, -5.4], [4.5, -2.0], [5.1, 1.2], [-4.8, 3.2],
    ];
    bushCoords.forEach(([bx, bz], idx) => {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.55 + (idx % 2) * 0.15, 14, 12),
        clayMat(idx % 2 === 0 ? 0x6ea65b : 0x7cb566, { roughness: 0.9 })
      );
      bush.scale.set(1.2, 0.78, 1.1);
      bush.position.set(bx, 0.26, bz);
      bush.castShadow = true;
      this.group.add(bush);
    });

    // お迎え前でも雰囲気が出る小さな木製表札
    const signGroup = new THREE.Group();
    signGroup.position.set(-4.35, 0, 2.35);
    signGroup.rotation.y = 0.55;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.05, 10), fenceMat);
    pole.position.y = 0.52;
    const signMat = new THREE.MeshStandardMaterial({ map: createHomeSignTexture(), roughness: 0.78 });
    const sideMat = clayMat(0xc48b58);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.5, 0.08), [sideMat, sideMat, sideMat, sideMat, signMat, sideMat]);
    board.position.y = 0.95;
    board.castShadow = true;
    signGroup.add(pole, board);
    this.group.add(signGroup);
  }

  _createClayTree() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 1.45, 12),
      clayMat(0x8a5b39, { roughness: 0.9 })
    );
    trunk.position.y = 0.72;
    trunk.castShadow = true;
    g.add(trunk);

    const leafMat1 = clayMat(0x69a355, { roughness: 0.88 });
    const leafMat2 = clayMat(0x7cb865, { roughness: 0.88 });
    const puffs = [
      [0, 1.85, 0, 0.92, leafMat1],
      [-0.55, 1.55, 0.25, 0.62, leafMat2],
      [0.52, 1.58, -0.18, 0.65, leafMat2],
      [0.12, 2.32, 0.15, 0.56, leafMat2],
    ];
    for (const [x, y, z, r, mat] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
    }

    // ゆずの実をちょこんと付ける
    const yuzuMat = clayMat(0xf5b52b, { roughness: 0.6 });
    [[-0.38, 1.75, 0.72], [0.46, 1.95, 0.55]].forEach(([x, y, z]) => {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), yuzuMat);
      f.position.set(x, y, z);
      g.add(f);
    });
    return g;
  }

  setVisible(flag) {
    this.active = !!flag;
    this.group.visible = this.active;
  }

  syncState(state) {
    this._syncFurniture(state.homeLayout || {});
    this._syncCapybaras(state);
  }

  _syncFurniture(layout) {
    let lampsChanged = false;
    for (const slotKey of Object.keys(FURNITURE_SLOTS)) {
      const desiredId = layout[slotKey] || null;
      const existing = this.furnitureNodes[slotKey];

      if (existing && existing.id === desiredId) continue;

      if (existing) {
        this.group.remove(existing.built.group);
        delete this.furnitureNodes[slotKey];
        lampsChanged = true;
      }

      if (desiredId) {
        const built = buildFurniture(desiredId);
        const slotCfg = FURNITURE_SLOTS[slotKey];
        built.group.position.copy(slotCfg.pos);
        built.group.rotation.y = slotCfg.rotY;
        this.group.add(built.group);
        this.furnitureNodes[slotKey] = { id: desiredId, built };
        lampsChanged = true;
      }
    }

    if (lampsChanged && this.active) {
      this.registerLamps();
    }
  }

  registerLamps() {
    this.lightingRig.clearExtraLamps();
    for (const node of Object.values(this.furnitureNodes)) {
      if (node.built.lampLight) {
        this.lightingRig.registerExtraLamp(node.built.lampLight, 1.35);
      }
    }
  }

  _syncCapybaras(state) {
    // おうち待機中のカピバラだけをホームに配置
    const homeCapys = state.capybaras.filter((c) => !c.assignedToCafe);
    const keepIds = new Set(homeCapys.map((c) => c.id));

    for (const [id, entry] of this.actors.entries()) {
      if (!keepIds.has(id)) {
        this.group.remove(entry.actor.root);
        entry.actor.dispose();
        this.actors.delete(id);
      }
    }

    let bathIdx = 0;
    homeCapys.forEach((capy, idx) => {
      const coat = getCatalogItem(COAT_VARIETIES, capy.coatId);
      let entry = this.actors.get(capy.id);

      if (!entry) {
        const actor = new CapybaraActor(capy, coat);
        const angle = (idx / Math.max(1, homeCapys.length)) * Math.PI * 2;
        const r = idx === 0 ? 0.4 : 1.75;
        actor.root.position.set(Math.cos(angle) * r, 0.08, Math.sin(angle) * r + 0.6);
        actor.root.rotation.y = Math.random() * Math.PI * 2;
        this.group.add(actor.root);
        entry = { actor, wanderTimer: 1.5 + Math.random() * 3 };
        this.actors.set(capy.id, entry);
      }

      entry.actor.syncData(capy, coat);
      entry.actor.setSelected(capy.id === state.selectedCapyId);

      // 入浴中なら木桶/岩風呂の中に配置
      if (capy.inBath && this.furnitureNodes.bath) {
        const bp = FURNITURE_SLOTS.bath.pos;
        const offsetAngle = bathIdx * 2.1;
        const offsetR = bathIdx === 0 ? 0.0 : 0.45;
        entry.actor.root.position.set(
          bp.x + Math.cos(offsetAngle) * offsetR,
          0.26,
          bp.z + Math.sin(offsetAngle) * offsetR
        );
        entry.actor.hasTarget = false;
        bathIdx++;
      } else {
        // 湯船から出たらデッキ上へ戻す
        const bp = FURNITURE_SLOTS.bath.pos;
        const distBath = Math.hypot(
          entry.actor.root.position.x - bp.x,
          entry.actor.root.position.z - bp.z
        );
        if (distBath < 1.45) {
          entry.actor.root.position.set(bp.x + 1.85, 0.08, bp.z + 1.5);
        } else {
          entry.actor.root.position.y = 0.08;
        }

        // お昼寝中＆くつろぎ家具があればその近くに寄せる
        if (capy.sleeping && this.furnitureNodes.lounge) {
          const lp = FURNITURE_SLOTS.lounge.pos;
          entry.actor.root.position.set(lp.x - 0.15, 0.22, lp.z + 0.35);
          entry.actor.hasTarget = false;
        }
      }
    });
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

  update(dt, lockWander = false) {
    if (!this.active) return;
    this.time += dt;

    // ゆずのぷかぷか揺れ＆湯気パーティクル
    const bathNode = this.furnitureNodes.bath;
    if (bathNode) {
      bathNode.built.floatingItems.forEach((item, i) => {
        item.position.y = (bathNode.id === 'stone_onsen' ? 0.58 : 0.66) + Math.sin(this.time * 2.1 + i * 1.4) * 0.025;
        item.rotation.y += dt * 0.35 * (i % 2 === 0 ? 1 : -1);
      });

      this.steamTimer += dt;
      if (this.steamTimer >= 0.55) {
        this.steamTimer = 0;
        const bp = FURNITURE_SLOTS.bath.pos;
        this.effects.spawnSteam(new THREE.Vector3(bp.x, 0.85, bp.z));
      }
    }

    // REALISTIC_CALM_AI_V13: 本物のカピバラらしい不動・伏せ・咀嚼・ごくたまのゆっくり歩行
    for (const entry of this.actors.values()) {
      const a = entry.actor;
      if (!lockWander && !a.inBath && !a.sleeping) {
        entry.wanderTimer -= dt;
        if (entry.wanderTimer <= 0) {
          const roll = Math.random();
          if (roll < 0.44) {
            // じっと遠くを見つめて動かない（カピバラの王道）
            a.setPosture('stand');
            entry.wanderTimer = 11 + Math.random() * 14;
          } else if (roll < 0.70) {
            // その場にぺたんと座る or 伏せてまったり
            a.setPosture(Math.random() < 0.55 ? 'sit' : 'lie');
            entry.wanderTimer = 15 + Math.random() * 18;
          } else if (roll < 0.84) {
            // ゆっくりもぐもぐ咀嚼（草はみ・反芻っぽく）
            a.setPosture('graze');
            entry.wanderTimer = 7 + Math.random() * 7;
          } else {
            // ごくたまに数歩だけゆっくり移動してまた止まる
            let tx = a.root.position.x;
            let tz = a.root.position.z;
            for (let tries = 0; tries < 6; tries++) {
              const ang = Math.random() * Math.PI * 2;
              const stepR = 0.8 + Math.random() * 1.4;
              const cx = Math.max(-3.3, Math.min(3.3, a.root.position.x + Math.cos(ang) * stepR));
              const cz = Math.max(-3.1, Math.min(3.3, a.root.position.z + Math.sin(ang) * stepR));
              const distBath = Math.hypot(cx - FURNITURE_SLOTS.bath.pos.x, cz - FURNITURE_SLOTS.bath.pos.z);
              const distLounge = Math.hypot(cx - FURNITURE_SLOTS.lounge.pos.x, cz - FURNITURE_SLOTS.lounge.pos.z);
              if (distBath > 1.85 && distLounge > 1.65) { tx = cx; tz = cz; break; }
            }
            a.setMoveTarget(tx, tz, 0.42);
            entry.wanderTimer = 12 + Math.random() * 10;
          }
        }
      }
      a.update(dt);
    }
  }
}
