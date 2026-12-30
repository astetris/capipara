import * as THREE from 'three';
import { sound } from '../core/sound.js?v=1.3.2';
import { clamp, store } from '../core/state.js?v=1.3.2';
import { clayMat } from '../graphics/itemBuilders.js?v=1.3.2';

const SNACK_POOL = [
  { id: 'cabbage', name: 'キャベツ玉', emoji: '🥬', color: 0x7bc96f, points: 20, radius: 0.2 },
  { id: 'apple', name: 'まっかリンゴ', emoji: '🍎', color: 0xe65c50, points: 30, radius: 0.18 },
  { id: 'yuzu', name: 'ころころゆず', emoji: '🍊', color: 0xf6b329, points: 35, radius: 0.18 },
  { id: 'watermelon', name: 'ミニスイカ', emoji: '🍉', color: 0x4b9952, points: 50, radius: 0.24 },
  { id: 'golden_melon', name: '黄金メロン', emoji: '🍈', color: 0xffdd55, points: 90, radius: 0.23 },
];

export class SnackTossGame {
  constructor(scene, cameraRig, effects) {
    this.scene = scene;
    this.cameraRig = cameraRig;
    this.effects = effects;

    this.group = new THREE.Group();
    this.group.name = 'SnackTossGroup';
    scene.add(this.group);

    this.active = false;
    this.timeLeft = 30;
    this.score = 0;
    this.combo = 0;
    this.catches = 0;
    this.nextSnack = SNACK_POOL[0];
    this.projectiles = []; // 飛んでいる・地面で跳ねているおやつ
    this.ringMeshes = [];
    this.getActorsFn = null;
    this.onUpdateUI = null;
    this.onFinish = null;
  }

  isRunning() {
    return this.active;
  }

  start({ getActors, onUpdateUI, onFinish }) {
    const state = store.getState();
    if (!state.capybaras.length) {
      return { ok: false, message: 'カピバラをお迎えしてからミニゲームで遊ぼう！' };
    }

    this.clearObjects();
    this.active = true;
    this.timeLeft = 30.0;
    this.score = 0;
    this.combo = 0;
    this.catches = 0;
    this.getActorsFn = getActors;
    this.onUpdateUI = onUpdateUI;
    this.onFinish = onFinish;
    this._rollNextSnack();

    sound.playFanfare();
    this._notifyUI();
    return { ok: true };
  }

  stop(aborted = false) {
    if (!this.active) return;
    this.active = false;
    this.clearObjects();

    let rewardCoins = 0;
    let isNewRecord = false;

    if (!aborted) {
      rewardCoins = Math.max(30, Math.round(this.score * 0.85));
      const bondGain = Math.min(18, 3 + Math.floor(this.catches * 1.2));
      const expGain = Math.min(80, 10 + this.catches * 6);

      store.mutate((s) => {
        s.coins += rewardCoins;
        s.stats.snackGamesPlayed = (s.stats.snackGamesPlayed || 0) + 1;
        if (this.score > (s.stats.snackBestScore || 0)) {
          s.stats.snackBestScore = this.score;
          isNewRecord = true;
        }
        const sel = s.capybaras.find((c) => c.id === s.selectedCapyId) || s.capybaras[0];
        if (sel) {
          sel.bond = clamp(sel.bond + bondGain, 0, 100);
          sel.exp += expGain;
          sel.hunger = clamp(sel.hunger + 12, 0, 100);
          sel.expression = 'sparkle';
          sel.expressionUntil = Date.now() + 4500;
        }
      });
      sound.playFanfare();
    }

    this.onFinish?.({
      aborted,
      score: this.score,
      catches: this.catches,
      rewardCoins,
      isNewRecord,
    });
  }

  _rollNextSnack() {
    const r = Math.random();
    if (r < 0.08) this.nextSnack = SNACK_POOL[4]; // レア黄金メロン
    else if (r < 0.24) this.nextSnack = SNACK_POOL[3];
    else if (r < 0.5) this.nextSnack = SNACK_POOL[2];
    else if (r < 0.76) this.nextSnack = SNACK_POOL[1];
    else this.nextSnack = SNACK_POOL[0];
  }

  /**
   * 目標座標（nullならランダムな広場座標）へおやつを放物線スロー！
   */
  throwSnack(targetPoint = null) {
    if (!this.active) return;
    if (this.projectiles.length >= 4) return; // 同時投擲上限

    const snackDef = this.nextSnack;
    this._rollNextSnack();

    // 発射位置（カメラの少し下前方からポーンと投げる）
    const camPos = this.cameraRig.camera.position.clone();
    const camDir = new THREE.Vector3();
    this.cameraRig.camera.getWorldDirection(camDir);
    const startPos = camPos.addScaledVector(camDir, 1.35);
    startPos.y -= 0.45;

    let dest;
    if (targetPoint) {
      dest = new THREE.Vector3(
        THREE.MathUtils.clamp(targetPoint.x, -4.6, 4.6),
        0.22,
        THREE.MathUtils.clamp(targetPoint.z, -4.6, 4.6)
      );
    } else {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.7 + Math.random() * 3.0;
      dest = new THREE.Vector3(Math.cos(ang) * rad, 0.22, Math.sin(ang) * rad);
    }

    // おやつ3Dメッシュ
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(snackDef.radius, 16, 12),
      clayMat(snackDef.color, { roughness: 0.55 })
    );
    mesh.position.copy(startPos);
    mesh.castShadow = true;
    this.group.add(mesh);

    // 着弾予測ターゲットリング
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 24),
      new THREE.MeshBasicMaterial({
        color: snackDef.id === 'golden_melon' ? 0xffd700 : 0xffaa33,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(dest.x, 0.08, dest.z);
    this.group.add(ring);

    // 一番近いカピバラを急いで向かわせる
    const actors = this.getActorsFn?.() || [];
    if (actors.length) {
      let nearest = actors[0];
      let bestDist = Infinity;
      for (const a of actors) {
        const d = Math.hypot(a.root.position.x - dest.x, a.root.position.z - dest.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = a;
        }
      }
      nearest.setMoveTarget(dest.x, dest.z, 1.35);
    }

    this.projectiles.push({
      def: snackDef,
      mesh,
      ring,
      startPos,
      dest,
      elapsed: 0,
      flightDur: 0.78,
      landed: false,
      groundAge: 0,
    });

    sound.playToss();
    this._notifyUI();
  }

  update(dt) {
    if (!this.active) return;

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.stop(false);
      return;
    }

    const actors = this.getActorsFn?.() || [];

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += dt;
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 3;

      if (!p.landed) {
        const t = Math.min(1, p.elapsed / p.flightDur);
        p.mesh.position.lerpVectors(p.startPos, p.dest, t);
        // ふわっと綺麗な放物線アーチ
        p.mesh.position.y += Math.sin(t * Math.PI) * 2.4;

        // 空中ダイレクトキャッチ判定（距離が近ければジャストキャッチ！）
        if (t > 0.62 && this._tryCatch(p, actors, true)) {
          this._removeProjectile(i);
          continue;
        }
        if (t >= 1) {
          p.landed = true;
          p.mesh.position.copy(p.dest);
        }
      } else {
        p.groundAge += dt;
        // 地面で小さくぽよぽよ待機
        p.mesh.position.y = p.dest.y + Math.abs(Math.sin(p.groundAge * 7)) * 0.14;

        if (this._tryCatch(p, actors, false)) {
          this._removeProjectile(i);
          continue;
        }
        // 2.6秒放置で消滅＆コンボ途切れ
        if (p.groundAge >= 2.6) {
          this.combo = 0;
          this._removeProjectile(i);
        }
      }
    }

    this._notifyUI();
  }

  _tryCatch(proj, actors, isAirCatch) {
    for (const a of actors) {
      const dist = Math.hypot(
        a.root.position.x - proj.mesh.position.x,
        a.root.position.z - proj.mesh.position.z
      );
      const hitRadius = isAirCatch ? 1.15 : 1.05;
      if (dist <= hitRadius) {
        this.combo += 1;
        this.catches += 1;
        const airBonus = isAirCatch ? 1.4 : 1.0;
        const comboBonus = 1 + Math.min(1.0, (this.combo - 1) * 0.15);
        const pts = Math.round(proj.def.points * airBonus * comboBonus);
        this.score += pts;

        a.triggerSquish(0.28);
        const headPos = a.getHeadWorldPosition();
        sound.playCatch(this.combo);
        this.effects.spawnBurst(isAirCatch ? 'sparkle' : 'heart', headPos, isAirCatch ? 8 : 5);
        this.effects.spawnFloatingText(
          headPos,
          `${proj.def.emoji} ${isAirCatch ? 'ナイスキャッチ!' : 'もぐっ!'} +${pts}`,
          this.cameraRig.camera,
          isAirCatch ? '#FFE66D' : '#FFF7E6'
        );
        return true;
      }
    }
    return false;
  }

  _removeProjectile(index) {
    const p = this.projectiles[index];
    this.group.remove(p.mesh);
    this.group.remove(p.ring);
    p.mesh.geometry.dispose();
    p.mesh.material.dispose();
    p.ring.geometry.dispose();
    p.ring.material.dispose();
    this.projectiles.splice(index, 1);
  }

  clearObjects() {
    while (this.projectiles.length > 0) {
      this._removeProjectile(0);
    }
  }

  _notifyUI() {
    this.onUpdateUI?.({
      timeLeft: this.timeLeft,
      score: this.score,
      combo: this.combo,
      nextSnack: this.nextSnack,
    });
  }
}
