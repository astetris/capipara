import { sound } from '../core/sound.js?v=1.7.1';
import { clamp, store } from '../core/state.js?v=1.7.1';
import { COAT_VARIETIES, PERSONALITIES, getCatalogItem } from '../world/catalogData.js?v=1.7.1';

const NPC_RACERS = [
  { name: 'ゆず大将', coatId: 'yuzu_gold', personalityId: 'onsen', stage: 'adult', bond: 60 },
  { name: 'ラテ丸', coatId: 'cream', personalityId: 'charmer', stage: 'young', bond: 50 },
  { name: 'ココア親方', coatId: 'cocoa', personalityId: 'chill', stage: 'adult', bond: 65 },
  { name: 'さくらもち', coatId: 'sakura_latte', personalityId: 'sweet', stage: 'young', bond: 55 },
  { name: 'まっ茶ん', coatId: 'matcha_cream', personalityId: 'foodie', stage: 'adult', bond: 70 },
];

export class CapyRaceEngine {
  constructor() {
    this.running = false;
    this.finished = false;
    this.racers = [];
    this.finishOrder = [];
    this.playerCapyId = null;
    this.cheerGauge = 0;
    this.rafId = null;
    this.lastTs = 0;
    this.onFrame = null;
    this.onFinish = null;
  }

  prepareLineup(playerCapyId) {
    const state = store.getState();
    const playerCapy = state.capybaras.find((c) => c.id === playerCapyId) || state.capybaras[0];
    if (!playerCapy) return [];

    this.playerCapyId = playerCapy.id;
    const stageSpeed = { baby: 0.94, young: 1.02, adult: 1.1, master: 1.18 };

    const makeEntry = (c, isPlayer, isOwn) => {
      const pers = getCatalogItem(PERSONALITIES, c.personalityId);
      const coat = getCatalogItem(COAT_VARIETIES, c.coatId);
      const baseSpd =
        (9.2 + (c.bond || 30) * 0.025 + ((c.energy || 70) / 100) * 1.4) *
        (stageSpeed[c.stage] || 1.0) *
        (pers.raceSpeed || 1.0);
      return {
        id: c.id || 'npc_' + Math.random().toString(36).slice(2, 7),
        name: c.name,
        coat,
        pers,
        isPlayer,
        isOwn,
        baseSpeed: baseSpd,
        stamina: pers.raceStamina || 1.0,
        progress: 0,
        boostLeft: 0,
        finishedRank: null,
        wobblePhase: Math.random() * 6,
      };
    };

    const lineup = [makeEntry(playerCapy, true, true)];
    const others = state.capybaras.filter((c) => c.id !== playerCapy.id).slice(0, 2);
    others.forEach((c) => lineup.push(makeEntry(c, false, true)));

    const shuffledNpc = [...NPC_RACERS].sort(() => Math.random() - 0.5);
    let idx = 0;
    while (lineup.length < 4 && idx < shuffledNpc.length) {
      lineup.push(makeEntry(shuffledNpc[idx++], false, false));
    }

    this.racers = lineup;
    this.finishOrder = [];
    this.cheerGauge = 0;
    this.finished = false;
    return lineup;
  }

  start({ onFrame, onFinish }) {
    if (!this.racers.length) return;
    this.stop();
    this.running = true;
    this.finished = false;
    this.onFrame = onFrame;
    this.onFinish = onFinish;
    this.lastTs = performance.now();
    sound.playFanfare();

    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.06, (now - this.lastTs) / 1000);
      this.lastTs = now;
      this._step(dt);
      this.onFrame?.({
        racers: this.racers,
        cheerGauge: this.cheerGauge,
        finished: this.finished,
      });
      if (!this.finished) {
        this.rafId = requestAnimationFrame(loop);
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  cheerTap() {
    if (!this.running || this.finished) return { burst: false };
    const player = this.racers.find((r) => r.isPlayer);
    if (!player || player.finishedRank) return { burst: false };

    this.cheerGauge = Math.min(100, this.cheerGauge + 14);
    player.progress = Math.min(100, player.progress + 0.75);
    sound.playPop();

    if (this.cheerGauge >= 100) {
      this.cheerGauge = 0;
      player.boostLeft = 1.65;
      sound.playCatch(4);
      return { burst: true };
    }
    return { burst: false };
  }

  _step(dt) {
    let allDone = true;
    for (const r of this.racers) {
      if (r.finishedRank) continue;
      allDone = false;

      r.wobblePhase += dt * 11;
      const randomSurge = 0.8 + Math.random() * 0.45;
      const lateFatigue = r.progress > 65 ? 0.88 + 0.12 * r.stamina : 1.0;

      if (!r.isPlayer && r.boostLeft <= 0 && Math.random() < 0.008) {
        r.boostLeft = 0.9;
      }

      let boostMul = 1.0;
      if (r.boostLeft > 0) {
        r.boostLeft = Math.max(0, r.boostLeft - dt);
        boostMul = r.isPlayer ? 1.75 : 1.38;
      }

      r.progress += r.baseSpeed * randomSurge * lateFatigue * boostMul * dt;
      if (r.progress >= 100) {
        r.progress = 100;
        this.finishOrder.push(r);
        r.finishedRank = this.finishOrder.length;
      }
    }

    if (allDone || this.finishOrder.length === this.racers.length) {
      this.finished = true;
      this.running = false;
      this._grantRewards();
    }
  }

  _grantRewards() {
    const player = this.racers.find((r) => r.isPlayer);
    const rank = player?.finishedRank || 4;
    const coinTable = { 1: 280, 2: 160, 3: 100, 4: 60 };
    const expTable = { 1: 42, 2: 28, 3: 18, 4: 12 };
    const rewardCoins = coinTable[rank] || 60;
    const rewardExp = expTable[rank] || 12;

    store.mutate((s) => {
      s.coins += rewardCoins;
      s.stats.racePlayed = (s.stats.racePlayed || 0) + 1;
      if (rank === 1) s.stats.raceWins = (s.stats.raceWins || 0) + 1;

      const c = s.capybaras.find((x) => x.id === this.playerCapyId);
      if (c) {
        c.exp += rewardExp;
        c.bond = clamp(c.bond + (rank === 1 ? 10 : 5), 0, 100);
        c.energy = clamp(c.energy - 8, 5, 100);
        c.expression = rank <= 2 ? 'sparkle' : 'happy';
        c.expressionUntil = Date.now() + 4500;
      }
    });

    if (rank === 1) sound.playFanfare();
    else sound.playCoin();

    this.onFinish?.({
      rank,
      rewardCoins,
      rewardExp,
      order: this.finishOrder,
      player,
    });
  }
}

export const capyRace = new CapyRaceEngine();
