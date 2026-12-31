import { GAME_BALANCE } from '../core/config.js?v=2.1.0';
import { resolveSeasonEvent } from '../core/clock.js?v=2.1.0';
import { clamp, store } from '../core/state.js?v=2.1.0';
import {
  CAFE_MENUS,
  CAFE_UPGRADES,
  COAT_VARIETIES,
  GUEST_PROFILES,
  PERSONALITIES,
  getCatalogItem,
} from '../world/catalogData.js?v=2.1.0';

const GUEST_SHIRT_COLORS = [0x6ea6d6, 0xe8947d, 0x7cb885, 0xc79ad8, 0xe6be63, 0x67b8b3];

export function getUpgradeCost(upgradeDef, currentLevel) {
  return Math.round(upgradeDef.baseCost * Math.pow(upgradeDef.costScale, currentLevel));
}

export function getMaxSeats(state) {
  return GAME_BALANCE.maxCafeSeatsBase + (state.cafe.upgrades.terrace_seats || 0) * 2;
}

/**
 * カピバラの査定額計算（毛色レア度・成長・なつき・世代で高額に！）
 */
export function evaluateCapyOfferPrice(capy, guestProfile) {
  const coat = getCatalogItem(COAT_VARIETIES, capy.coatId);
  const stageMulMap = { baby: 1.0, young: 1.25, adult: 1.55, master: 2.0 };
  const stageMul = stageMulMap[capy.stage] || 1.0;
  const bondMul = 1 + (capy.bond || 0) / 160;
  const genMul = 1 + Math.max(0, (capy.generation || 1) - 1) * 0.28;
  const guestMul = 0.95 + (guestProfile?.tipRate || 1.0) * 0.22;
  return Math.round(coat.price * stageMul * bondMul * genMul * guestMul);
}

class CafeSimulator {
  constructor() {
    this.activeGuests = [];
    this.spawnTimer = 2.0;
    this.autoServeTimer = 3.5;
    this.lastTicker = 'カピバラを出勤させて営業をはじめよう☕';
    this.pendingOffer = null; // お客さんからのカピバラ購入提案
    this.offerCooldownUntil = 0;
    this.eventListeners = new Set();
  }

  onEvent(fn) {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }

  _emit(evt) {
    this.eventListeners.forEach((fn) => fn(evt));
  }

  getActiveGuests() {
    return this.activeGuests;
  }

  getTicker() {
    return this.lastTicker;
  }

  getPendingOffer() {
    if (this.pendingOffer && Date.now() > this.pendingOffer.expiresAt) {
      this.pendingOffer = null;
    }
    return this.pendingOffer;
  }

  toggleOpen() {
    const state = store.getState();
    const workers = state.capybaras.filter((c) => c.assignedToCafe);

    if (!state.cafe.isOpen && workers.length === 0) {
      return {
        ok: false,
        needShift: true,
        message: 'カフェに出勤しているカピバラがいません。「出勤シフト」で1匹以上選ぼう！',
      };
    }

    const nextOpen = !state.cafe.isOpen;
    store.mutate((s) => {
      s.cafe.isOpen = nextOpen;
    });

    if (!nextOpen) {
      this.activeGuests = [];
      this.lastTicker = '営業を終了しました。カピバラをおうちで休ませてあげよう🏠';
    } else {
      this.spawnTimer = 1.2;
      this.lastTicker = `${state.cafe.name} オープン！お客さんが続々やってきます☕`;
    }

    this._emit({ type: 'openChanged', isOpen: nextOpen });
    return {
      ok: true,
      isOpen: nextOpen,
      message: nextOpen ? `${state.cafe.name} の営業を開始しました！☕` : 'カフェを準備中に戻しました。',
    };
  }

  toggleCapyShift(capyId) {
    const state = store.getState();
    const capy = state.capybaras.find((c) => c.id === capyId);
    if (!capy) return { ok: false, message: 'カピバラが見つかりません。' };

    const goingToCafe = !capy.assignedToCafe;
    if (goingToCafe && capy.energy < 15) {
      return { ok: false, message: `${capy.name}は少しお疲れ気味です。おうちでお昼寝かゆず湯で休ませよう！` };
    }

    store.mutate((s) => {
      const target = s.capybaras.find((c) => c.id === capyId);
      if (!target) return;
      target.assignedToCafe = goingToCafe;
      if (goingToCafe) {
        target.inBath = false;
        target.sleeping = false;
        target.expression = 'happy';
        target.expressionUntil = Date.now() + 3000;
      }
      const remaining = s.capybaras.filter((c) => c.assignedToCafe).length;
      if (remaining === 0 && s.cafe.isOpen) {
        s.cafe.isOpen = false;
        this.activeGuests = [];
      }
    });

    return {
      ok: true,
      goingToCafe,
      message: goingToCafe
        ? `${capy.name}がカフェに出勤しました！☕`
        : `${capy.name}がおうちに帰りました🏠`,
    };
  }

  renameCafe(newName) {
    const trimmed = (newName || '').trim().slice(0, 16);
    if (!trimmed) return { ok: false, message: 'お店の名前を入力してください。' };
    store.mutate((s) => {
      s.cafe.name = trimmed;
    });
    return { ok: true, message: `店名を「${trimmed}」に変更しました！` };
  }

  unlockMenu(menuId) {
    const state = store.getState();
    const menu = getCatalogItem(CAFE_MENUS, menuId);
    if (state.cafe.unlockedMenus.includes(menu.id)) {
      return { ok: false, message: 'このメニューはすでに解放済みです。' };
    }
    if (state.coins < menu.unlockCost) {
      return { ok: false, message: `コインが足りません（必要：${menu.unlockCost} C）` };
    }
    store.mutate((s) => {
      s.coins -= menu.unlockCost;
      s.cafe.unlockedMenus.push(menu.id);
    });
    return { ok: true, message: `新メニュー「${menu.emoji}${menu.name}」を開発しました！` };
  }

  buyUpgrade(upgradeId) {
    const state = store.getState();
    const def = getCatalogItem(CAFE_UPGRADES, upgradeId);
    const curLv = state.cafe.upgrades[def.id] || 0;
    if (curLv >= def.maxLevel) {
      return { ok: false, message: 'すでに最大レベルです！' };
    }
    const cost = getUpgradeCost(def, curLv);
    if (state.coins < cost) {
      return { ok: false, message: `コインが足りません（必要：${cost} C）` };
    }
    store.mutate((s) => {
      s.coins -= cost;
      s.cafe.upgrades[def.id] = curLv + 1;
    });
    return { ok: true, message: `${def.emoji}${def.name} Lv.${curLv + 1} にグレードアップ！` };
  }

  _maybeGeneratePurchaseOffer(state, guestProfile, workers) {
    if (this.getPendingOffer()) return;
    if (Date.now() < this.offerCooldownUntil) return;
    if (!workers.length) return;

    // 接客時に約25%で「お迎えしたい！」提案が発生
    if (Math.random() > 0.25) return;

    const target = workers[Math.floor(Math.random() * workers.length)];
    const offerPrice = evaluateCapyOfferPrice(target, guestProfile);
    const lines = [
      `一目惚れしました！${target.name}ちゃんを我が家の家族としてお迎えさせていただけませんか？`,
      `こんなに毛並みのきれいな子、初めて見ました！大切に育てるのでぜひ譲ってほしいです！`,
      `うちにも広いゆず湯を作ったんです！${target.name}ちゃんをお迎えできませんか？`,
    ];

    this.pendingOffer = {
      id: 'offer_' + Date.now(),
      guestProfile,
      capyId: target.id,
      capyName: target.name,
      coatId: target.coatId,
      gender: target.gender,
      stage: target.stage,
      generation: target.generation || 1,
      offerPrice,
      message: lines[Math.floor(Math.random() * lines.length)],
      expiresAt: Date.now() + 90 * 1000,
    };

    this.lastTicker = `💌 ${guestProfile.name}から「${target.name}をお迎えしたい！」と提案が来ました！`;
    this._emit({ type: 'purchaseOffer', offer: this.pendingOffer });
  }

  acceptPurchaseOffer() {
    const offer = this.getPendingOffer();
    if (!offer) return { ok: false, message: '提案の期限が切れてしまいました。' };

    const state = store.getState();
    const target = state.capybaras.find((c) => c.id === offer.capyId);
    if (!target) {
      this.pendingOffer = null;
      return { ok: false, message: '対象のカピバラが見つかりませんでした。' };
    }

    this.pendingOffer = null;
    this.offerCooldownUntil = Date.now() + 60 * 1000;

    store.mutate((s) => {
      s.capybaras = s.capybaras.filter((c) => c.id !== offer.capyId);
      s.coins += offer.offerPrice;
      s.cafe.todaySales += offer.offerPrice;
      s.cafe.totalRevenue += offer.offerPrice;
      s.cafe.rating = Number(clamp(s.cafe.rating + 0.12, 1.0, 5.0).toFixed(2));
      s.stats.totalSoldToGuests = (s.stats.totalSoldToGuests || 0) + 1;

      if (s.selectedCapyId === offer.capyId) {
        s.selectedCapyId = s.capybaras[0]?.id || null;
      }
      if (!s.capybaras.some((c) => c.assignedToCafe)) {
        s.cafe.isOpen = false;
        this.activeGuests = [];
      }

      // 感謝のお手紙をプレゼントBOXに届ける
      s.inbox.unshift({
        id: 'letter_' + Date.now(),
        title: `${offer.guestProfile.name}からのお礼の手紙💌`,
        message: `${offer.capyName}を譲ってくれてありがとう！新しいおうちのゆず湯で元気に暮らしています🍊`,
        coins: 100,
        foodId: 'apple',
        foodQty: 1,
        claimed: false,
        createdAt: Date.now(),
      });
    });

    this.lastTicker = `💌 ${offer.capyName}が新しい家族のもとへ旅立ちました（+${offer.offerPrice.toLocaleString()} C）`;
    this._emit({ type: 'offerResolved', accepted: true });
    return {
      ok: true,
      earned: offer.offerPrice,
      message: `${offer.capyName}を送り出しました！ +${offer.offerPrice.toLocaleString()} C ＆感謝の手紙が届きました💌`,
    };
  }

  declinePurchaseOffer() {
    const offer = this.getPendingOffer();
    if (!offer) return { ok: false, message: '現在オファーはありません。' };

    this.pendingOffer = null;
    this.offerCooldownUntil = Date.now() + 45 * 1000;

    store.mutate((s) => {
      const c = s.capybaras.find((x) => x.id === offer.capyId);
      if (c) {
        c.bond = clamp(c.bond + 5, 0, 100);
        c.expression = 'happy';
        c.expressionUntil = Date.now() + 3000;
      }
    });

    this.lastTicker = `${offer.capyName}は「ずっと一緒だね！」と嬉しそうにしている🧡`;
    this._emit({ type: 'offerResolved', accepted: false });
    return {
      ok: true,
      message: `丁重にお断りしました。${offer.capyName}のなつき度が +5 アップ！🧡`,
    };
  }

  serveGuest(guestUid = null, isAuto = false) {
    const state = store.getState();
    const waiting = guestUid
      ? this.activeGuests.find((g) => g.uid === guestUid && !g.served)
      : this.activeGuests.find((g) => !g.served);

    if (!waiting) {
      return { ok: false, message: '注文待ちのお客さんは今いません。もう少し待ってみよう☕' };
    }

    const workers = state.capybaras.filter((c) => c.assignedToCafe);
    if (workers.length === 0) {
      return { ok: false, message: '出勤中のカピバラがいません！' };
    }

    const upg = state.cafe.upgrades;
    const machineMul = 1 + (upg.espresso_pro || 0) * 0.15;
    const footBathTip = 1 + (upg.foot_bath || 0) * 0.1;
    const bestPersonalityTip = Math.max(
      ...workers.map((c) => getCatalogItem(PERSONALITIES, c.personalityId).cafeTipMul)
    );
    const staffCountBonus = 1 + Math.min(3, workers.length - 1) * 0.12;
    const bondAvg = workers.reduce((acc, c) => acc + c.bond, 0) / workers.length;
    const bondBonus = 1 + (bondAvg / 100) * 0.25;

    const globalCfg = store.getGlobalConfig();
    const season = resolveSeasonEvent(globalCfg.seasonEvent);

    const earned = Math.max(
      20,
      Math.round(
        waiting.menu.sellPrice *
          machineMul *
          footBathTip *
          waiting.profile.tipRate *
          bestPersonalityTip *
          staffCountBonus *
          bondBonus *
          (season.cafeBonus || 1.0) *
          (globalCfg.salesMultiplier || 1.0)
      )
    );

    const fatigue = Math.max(1.2, 3.2 - (upg.foot_bath || 0) * 0.65);

    waiting.served = true;
    waiting.leaveIn = 4.2;

    store.mutate((s) => {
      s.coins += earned;
      s.cafe.todaySales += earned;
      s.cafe.totalRevenue += earned;
      s.cafe.totalOrders += 1;
      s.cafe.rating = Number(clamp(s.cafe.rating + waiting.menu.ratingBonus, 1.0, 5.0).toFixed(2));
      if (!s.collection.guestsMet.includes(waiting.profile.id)) {
        s.collection.guestsMet.push(waiting.profile.id);
      }

      for (const c of s.capybaras) {
        if (!c.assignedToCafe) continue;
        c.energy = clamp(c.energy - fatigue, 5, 100);
        c.exp += 9;
        c.expression = 'happy';
        c.expressionUntil = Date.now() + 2600;
      }
    });

    this.lastTicker = `${waiting.profile.emoji}${waiting.profile.name}「${waiting.profile.quote}」(+${earned} C)`;
    this._emit({
      type: 'served',
      guestUid: waiting.uid,
      earned,
      menu: waiting.menu,
      profile: waiting.profile,
      isAuto,
    });

    // 接客成功後、購入提案イベントを抽選
    this._maybeGeneratePurchaseOffer(store.getState(), waiting.profile, workers);

    return {
      ok: true,
      earned,
      guestUid: waiting.uid,
      message: `${waiting.menu.emoji}${waiting.menu.name}を提供！ +${earned} C 🪙`,
    };
  }

  _spawnGuest(state) {
    const maxSeats = getMaxSeats(state);
    if (this.activeGuests.length >= maxSeats) return;

    const usedSeats = new Set(this.activeGuests.map((g) => g.seatIndex));
    const freeSeats = [];
    for (let i = 0; i < maxSeats; i++) {
      if (!usedSeats.has(i)) freeSeats.push(i);
    }
    if (!freeSeats.length) return;

    const seatIndex = freeSeats[Math.floor(Math.random() * freeSeats.length)];
    const profile = GUEST_PROFILES[Math.floor(Math.random() * GUEST_PROFILES.length)];
    const unlockedIds = state.cafe.unlockedMenus.length ? state.cafe.unlockedMenus : ['yuzu_latte'];
    const pickMenuId = unlockedIds[Math.floor(Math.random() * unlockedIds.length)];
    const menu = getCatalogItem(CAFE_MENUS, pickMenuId);

    const guest = {
      uid: 'guest_' + Math.random().toString(36).slice(2, 9),
      profile,
      menu,
      seatIndex,
      served: false,
      patience: 50,
      leaveIn: 0,
      colorHex: GUEST_SHIRT_COLORS[Math.floor(Math.random() * GUEST_SHIRT_COLORS.length)],
    };

    this.activeGuests.push(guest);
    this.lastTicker = `${profile.emoji}${profile.name}が来店！「${menu.name}」を注文☕`;
    this._emit({ type: 'guestArrived', guest });
  }

  update(dt) {
    const state = store.getState();
    if (!state.cafe.isOpen) return;

    const workers = state.capybaras.filter((c) => c.assignedToCafe);
    const activeWorkers = workers.filter((c) => c.energy > 8);

    for (let i = this.activeGuests.length - 1; i >= 0; i--) {
      const g = this.activeGuests[i];
      if (g.served) {
        g.leaveIn -= dt;
        if (g.leaveIn <= 0) {
          this.activeGuests.splice(i, 1);
          this._emit({ type: 'guestLeft', uid: g.uid });
        }
      } else {
        g.patience -= dt;
        if (g.patience <= 0) {
          this.activeGuests.splice(i, 1);
          this.lastTicker = `${g.profile.name}はまた今度来ると言って帰りました`;
          this._emit({ type: 'guestLeft', uid: g.uid });
        }
      }
    }

    if (activeWorkers.length === 0) {
      this.lastTicker = '出勤カピバラがお疲れ気味です！おうちで休ませてあげよう💤';
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnGuest(state);
      const baseInterval = Math.max(3.2, 8.2 - state.cafe.rating * 1.1);
      this.spawnTimer = baseInterval + Math.random() * 2.2;
    }

    const ptLv = state.cafe.upgrades.part_timer || 0;
    if (ptLv > 0 && this.activeGuests.some((g) => !g.served)) {
      this.autoServeTimer -= dt;
      if (this.autoServeTimer <= 0) {
        this.serveGuest(null, true);
        this.autoServeTimer = Math.max(1.8, 6.2 - ptLv * 1.45);
      }
    }
  }
}

export const cafeSim = new CafeSimulator();
