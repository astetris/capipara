import * as THREE from 'three';
import { CapybaraActor } from '../graphics/capybaraMesh.js?v=2.3.3';
import { buildFurniture, clayMat } from '../graphics/itemBuilders.js?v=2.3.3';
import { getCatalogItem, COAT_VARIETIES } from './catalogData.js?v=2.3.3';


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
    
    
    window.__capiparaDecor?.tick?.();
if (window.__capiparaVisit?.active) {
      window.__capiparaVisit.update(dt);
      window.__capiparaSeason?.update?.(dt, window.__capiparaVisit.group, null, true);
      return;
    }
    window.__capiparaSeason?.update?.(dt, this.group, this.furnitureNodes, true);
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

    // AUTOBATH_AI_V192: 温泉ジャンプイン確実化・高弧飛び込み・水面うっとり入浴・湯上がりブルブルAI
    const bathPos = FURNITURE_SLOTS?.bath?.pos || null;
    const hasBathFurniture = !!bathPos;
    const wanderLocked = lockWander === true;

    const countBathUsers = () => {
      let n = 0;
      for (const e of this.actors.values()) {
        if (e.actor.inBath || e.actor.autoBath || e.bathState === 'heading' || e.bathState === 'entering' || e.bathState === 'soaking') n++;
      }
      return n;
    };

    const pickBathPoints = (actor, slotIndex = 0) => {
      const angFromBath = Math.atan2(
        actor.root.position.z - bathPos.z,
        actor.root.position.x - bathPos.x
      );
      const rim = {
        x: bathPos.x + Math.cos(angFromBath) * 1.72,
        z: bathPos.z + Math.sin(angFromBath) * 1.72,
      };
      // 1匹目は湯船のど真ん中、2匹目は隣に並んで混浴！
      const innerAng = slotIndex === 0 ? angFromBath + 0.3 : angFromBath + Math.PI;
      const innerRad = slotIndex === 0 ? 0.08 : 0.48;
      const spot = {
        x: bathPos.x + Math.cos(innerAng) * innerRad,
        z: bathPos.z + Math.sin(innerAng) * innerRad,
      };
      return { rim, spot };
    };

    for (const entry of this.actors.values()) {
      const a = entry.actor;

      // 手動「ゆず湯」ボタン入浴中または睡眠中は自律入浴ステートを譲る
      if (a.inBath || a.sleeping) {
        if (entry.bathState) {
          entry.bathState = null;
          entry.bathForced = false;
          a.autoBath = false;
          a.bathCancelRequested = false;
          a.root.position.y = 0;
        }
        a.update(dt);
        continue;
      }

      // 温泉タップ(bathForced)または通常時に自律入浴ステートマシンを実行
      if ((!wanderLocked || entry.bathForced) && hasBathFurniture && entry.bathState) {
        if (entry.bathState === 'heading') {
          entry.bathTimer = (entry.bathTimer ?? 6.0) - dt;
          const rim = entry.bathRim;
          const distCenter = Math.hypot(a.root.position.x - bathPos.x, a.root.position.z - bathPos.z);
          const distRim = Math.hypot(a.root.position.x - rim.x, a.root.position.z - rim.z);

          // 桶の縁の近く(中心から2.18以内)に着いたら即座に飛び込む！
          if (distCenter <= 2.18 || distRim <= 0.58 || !a.hasTarget || entry.bathTimer <= 0) {
            entry.bathState = 'entering';
            entry.bathJumpT = 0;
            entry.bathStart = { x: a.root.position.x, z: a.root.position.z };
            a.hasTarget = false;
            a.manualPostureTimer = 0;
            a.posture = 'stand';
            window.__capiparaSound?.playPop?.();
          }
        } else if (entry.bathState === 'entering') {
          entry.bathJumpT += dt * 1.85;
          const t = Math.min(1, entry.bathJumpT);
          const sp = entry.bathSpot;
          const st = entry.bathStart;
          a.root.position.x = st.x + (sp.x - st.x) * t;
          a.root.position.z = st.z + (sp.z - st.z) * t;
          // ヒノキ風呂の縁(y=0.89)を余裕で飛び越える高いジャンプ軌道！
          a.root.position.y = Math.sin(t * Math.PI) * 1.15;
          a.root.rotation.y = Math.atan2(sp.x - st.x, sp.z - st.z);

          if (t >= 1) {
            a.root.position.set(sp.x, 0, sp.z);
            a.autoBath = true;
            a.bathCancelRequested = false;
            a.triggerSquish(0.20);
            window.__capiparaSound?.playSplash?.();
            window.__capiparaEffects?.spawnBurst?.('sparkle', new THREE.Vector3(sp.x, 0.85, sp.z), 6);
            entry.bathState = 'soaking';
            entry.bathTimer = 18.0 + Math.random() * 14.0;
            entry.bathHeartTimer = 2.8;
          }
        } else if (entry.bathState === 'soaking') {
          // 湯船の中央にしっかりキープ（他処理からの位置上書きを完全防止）
          a.root.position.set(entry.bathSpot.x, 0, entry.bathSpot.z);
          a.autoBath = true;
          let soakLookDiff = 0.42 - a.root.rotation.y;
          while (soakLookDiff > Math.PI) soakLookDiff -= Math.PI * 2;
          while (soakLookDiff < -Math.PI) soakLookDiff += Math.PI * 2;
          a.root.rotation.y += soakLookDiff * Math.min(1, dt * 1.8);
          entry.bathTimer -= dt;
          entry.bathHeartTimer = (entry.bathHeartTimer ?? 3.0) - dt;
          if (entry.bathHeartTimer <= 0) {
            entry.bathHeartTimer = 3.6 + Math.random() * 2.4;
            window.__capiparaEffects?.spawnBurst?.('heart', new THREE.Vector3(entry.bathSpot.x, 1.05, entry.bathSpot.z), 2);
          }

          if (a.bathCancelRequested || entry.bathTimer <= 0) {
            entry.bathState = 'exiting';
            entry.bathJumpT = 0;
            entry.bathStart = { x: a.root.position.x, z: a.root.position.z };
            a.autoBath = false;
            a.bathCancelRequested = false;
            window.__capiparaSound?.playSplash?.();
          }
        } else if (entry.bathState === 'exiting') {
          entry.bathJumpT += dt * 1.9;
          const t = Math.min(1, entry.bathJumpT);
          const rm = entry.bathRim;
          const st = entry.bathStart;
          a.root.position.x = st.x + (rm.x - st.x) * t;
          a.root.position.z = st.z + (rm.z - st.z) * t;
          a.root.position.y = Math.sin(t * Math.PI) * 1.05;
          a.root.rotation.y = Math.atan2(rm.x - st.x, rm.z - st.z);

          if (t >= 1) {
            a.root.position.set(rm.x, 0, rm.z);
            entry.bathState = null;
            entry.bathForced = false;
            a.triggerShake();
            if (a.pendingMoveAfterBath) {
              const pm = a.pendingMoveAfterBath;
              a.pendingMoveAfterBath = null;
              a.setMoveTarget(pm.x, pm.z, pm.speed, true);
              entry.wanderTimer = 4.0;
            } else {
              entry.wanderTimer = 3.2 + Math.random() * 2.8;
            }
          }
        }
        a.update(dt);
        continue;
      }

      if (!wanderLocked) {
        entry.wanderTimer -= dt;
        if (entry.wanderTimer <= 0) {
          const roll = Math.random();
          if (hasBathFurniture && roll < 0.28 && countBathUsers() < 2) {
            const { rim, spot } = pickBathPoints(a, countBathUsers());
            entry.bathRim = rim;
            entry.bathSpot = spot;
            entry.bathState = 'heading';
            entry.bathForced = false;
            entry.bathTimer = 6.5;
            a.setMoveTarget(rim.x, rim.z, 0.90, true);
          } else if (roll < 0.62) {
            let tx = 0;
            let tz = 0;
            for (let tries = 0; tries < 8; tries++) {
              const ang = Math.random() * Math.PI * 2;
              const rad = 0.7 + Math.random() * 2.8;
              tx = Math.cos(ang) * rad;
              tz = Math.sin(ang) * rad;
              const distBath = Math.hypot(tx - FURNITURE_SLOTS.bath.pos.x, tz - FURNITURE_SLOTS.bath.pos.z);
              const distLounge = Math.hypot(tx - FURNITURE_SLOTS.lounge.pos.x, tz - FURNITURE_SLOTS.lounge.pos.z);
              if (distBath > 1.85 && distLounge > 1.55) break;
            }
            const spd = 0.78 + Math.random() * 0.32;
            a.setMoveTarget(tx, tz, spd);
            entry.wanderTimer = 3.6 + Math.random() * 3.0;
          } else if (roll < 0.77) {
            a.setPosture('sit');
            entry.wanderTimer = 5.5 + Math.random() * 4.0;
          } else if (roll < 0.86) {
            a.setPosture('stretch');
            entry.wanderTimer = 3.6 + Math.random() * 2.2;
          } else if (roll < 0.93) {
            a.setPosture('graze');
            entry.wanderTimer = 3.4 + Math.random() * 2.8;
          } else {
            a.setPosture('lie');
            entry.wanderTimer = 5.5 + Math.random() * 4.0;
          }
        }
      }
      a.update(dt);
    }
  }
  getBathPosition() {
    return FURNITURE_SLOTS?.bath?.pos || null;
  }

  sendCapyToBath(capyId) {
    const entry = this.actors.get(capyId);
    const bathPos = this.getBathPosition();
    if (!entry || !bathPos) return 'none';
    const a = entry.actor;
    if (a.sleeping) return 'sleeping';
    if (a.inBath || a.autoBath || entry.bathState === 'soaking' || entry.bathState === 'entering') {
      return 'already';
    }
    let others = 0;
    for (const [id, e] of this.actors.entries()) {
      if (id !== capyId && (e.actor.inBath || e.actor.autoBath || e.bathState === 'heading' || e.bathState === 'entering' || e.bathState === 'soaking')) {
        others++;
      }
    }
    const ang = Math.atan2(a.root.position.z - bathPos.z, a.root.position.x - bathPos.x);
    entry.bathRim = {
      x: bathPos.x + Math.cos(ang) * 1.72,
      z: bathPos.z + Math.sin(ang) * 1.72,
    };
    const innerAng = others === 0 ? ang + 0.3 : ang + Math.PI;
    const innerRad = others === 0 ? 0.08 : 0.48;
    entry.bathSpot = {
      x: bathPos.x + Math.cos(innerAng) * innerRad,
      z: bathPos.z + Math.sin(innerAng) * innerRad,
    };
    entry.bathForced = true;
    a.pendingMoveAfterBath = null;

    const distCenter = Math.hypot(a.root.position.x - bathPos.x, a.root.position.z - bathPos.z);
    if (distCenter <= 2.25) {
      // すでに縁の近くにいるなら即座にピョコンと飛び込む！
      entry.bathState = 'entering';
      entry.bathJumpT = 0;
      entry.bathStart = { x: a.root.position.x, z: a.root.position.z };
      a.hasTarget = false;
      a.manualPostureTimer = 0;
      a.posture = 'stand';
      window.__capiparaSound?.playPop?.();
    } else {
      entry.bathState = 'heading';
      entry.bathTimer = 6.5;
      a.setMoveTarget(entry.bathRim.x, entry.bathRim.z, 1.15, true);
    }
    return 'heading';
  }
}

// SYNC_AUTOBATH_GUARD_V232: 1秒ごとのsync処理による自律入浴アクターの湯船外押し出し(チカチカ)を完全防止
(function installAutoBathSyncGuard() {
  const proto = HomeWorld.prototype;
  for (const name of Object.getOwnPropertyNames(proto)) {
    if (!/^sync/i.test(name)) continue;
    const orig = proto[name];
    if (typeof orig !== 'function') continue;

    proto[name] = function wrappedSync(...args) {
      const saved = [];
      if (this.actors && typeof this.actors.entries === 'function') {
        for (const [id, entry] of this.actors.entries()) {
          const a = entry?.actor;
          if (!a) continue;
          if (!a.inBath && !a.sleeping && (a.autoBath || entry.bathState)) {
            saved.push({
              id,
              x: a.root.position.x,
              y: a.root.position.y,
              z: a.root.position.z,
              ry: a.root.rotation.y,
              autoBath: a.autoBath,
              bathState: entry.bathState,
              bathSpot: entry.bathSpot,
              bathRim: entry.bathRim,
              bathJumpT: entry.bathJumpT,
              bathStart: entry.bathStart,
              bathTimer: entry.bathTimer,
              bathForced: entry.bathForced,
            });
          }
        }
      }

      try {
        return orig.apply(this, args);
      } finally {
        for (const s of saved) {
          const entry = this.actors?.get?.(s.id);
          const a = entry?.actor;
          if (!a) continue;
          // 手動で「ゆず湯」ボタンや「寝る」がONに切り替わった場合はそちらを優先
          if (a.inBath || a.sleeping) continue;

          a.autoBath = s.autoBath;
          entry.bathState = s.bathState;
          entry.bathSpot = s.bathSpot;
          entry.bathRim = s.bathRim;
          entry.bathJumpT = s.bathJumpT;
          entry.bathStart = s.bathStart;
          entry.bathTimer = s.bathTimer;
          entry.bathForced = s.bathForced;

          if (entry.bathState === 'soaking' && entry.bathSpot) {
            a.root.position.set(entry.bathSpot.x, 0, entry.bathSpot.z);
          } else {
            a.root.position.set(s.x, s.y, s.z);
          }
          a.root.rotation.y = s.ry;
        }
      }
    };
  }
})();
