import { GAME_BALANCE, GAME_META, GLOBAL_EVENT_DEFAULTS } from './config.js?v=1.9.1';
import { COAT_VARIETIES, PERSONALITIES } from '../world/catalogData.js?v=1.9.1';

export function createCapybara({
  name = 'ゆずまる',
  coatId = 'classic',
  personalityId = 'chill',
  accessoryId = 'yuzu_towel',
  gender = null,
  generation = 1,
  parents = null,
  originalOwner = null,
} = {}) {
  const uid = 'capy_' + Math.random().toString(36).slice(2, 10);
  const resolvedGender =
    gender === 'male' || gender === 'female'
      ? gender
      : Math.random() < 0.5
      ? 'male'
      : 'female';

  return {
    id: uid,
    name,
    coatId,
    personalityId,
    accessoryId,
    gender: resolvedGender, // 'male' | 'female'
    generation,
    parents, // null or { fatherName, motherName }
    originalOwner,
    adoptedAt: Date.now(),
    breedCooldownUntil: 0,
    hunger: 88,
    energy: 92,
    clean: 90,
    bond: 15,
    exp: 0,
    stage: 'baby',
    assignedToCafe: false,
    inBath: false,
    sleeping: false,
    expression: 'normal',
    expressionUntil: 0,
  };
}

export function createDefaultState(playerName = 'オーナー') {
  return {
    schemaVersion: 2,
    appVersion: GAME_META.version,
    playerName,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastTickAt: Date.now(),
    coins: GAME_BALANCE.starterCoins,
    activeScene: 'home',
    selectedCapyId: null,
    capybaras: [],
    inventory: {
      foods: {
        cabbage: 4,
        apple: 1,
      },
      accessories: ['none', 'yuzu_towel'],
      furniture: ['hinoki_tub'],
    },
    homeLayout: {
      bath: 'hinoki_tub',
      lounge: null,
      decor: null,
    },
    cafe: {
      name: GAME_META.defaultCafeName,
      isOpen: false,
      rating: 1.0,
      todaySales: 0,
      totalRevenue: 0,
      totalOrders: 0,
      unlockedMenus: ['yuzu_latte'],
      upgrades: {
        terrace_seats: 0,
        espresso_pro: 0,
        part_timer: 0,
        foot_bath: 0,
      },
      likes: 0,
    },
    collection: {
      coats: [],
      foodsFed: [],
      guestsMet: [],
      claimedAchievements: [],
    },
    stats: {
      totalPets: 0,
      totalFeeds: 0,
      totalBaths: 0,
      totalBrushes: 0,
      photosTaken: 0,
      parkVisits: 0,
      snackGamesPlayed: 0,
      snackBestScore: 0,
      totalBreeds: 0,
      totalTrades: 0,
      racePlayed: 0,
      raceWins: 0,
      totalSoldToGuests: 0,
    },
    inbox: [
      {
        id: 'welcome_gift_1',
        title: '『カピバラのパラダイス』開業お祝い！',
        message: '最初のお迎えやエサ代に使えるお祝いコインとキャベツをプレゼント！',
        coins: 300,
        foodId: 'cabbage',
        foodQty: 3,
        claimed: false,
        createdAt: Date.now(),
      },
    ],
    settings: {
      soundEnabled: true,
      bgmEnabled: true,
      highQuality: true,
      timeOverride: null,
    },
  };
}

class GameStore {
  constructor() {
    this.state = createDefaultState();
    this.globalConfig = { ...GLOBAL_EVENT_DEFAULTS };
    this.listeners = new Set();
    this.dirtyListeners = new Set();
    this.isDirty = false;
  }

  getState() {
    return this.state;
  }

  getGlobalConfig() {
    return this.globalConfig;
  }

  setGlobalConfig(cfg) {
    this.globalConfig = { ...GLOBAL_EVENT_DEFAULTS, ...(cfg || {}) };
    this.notify();
  }

  loadState(rawState) {
    const base = createDefaultState(rawState?.playerName || 'オーナー');
    const merged = {
      ...base,
      ...(rawState || {}),
      inventory: {
        ...base.inventory,
        ...(rawState?.inventory || {}),
        foods: { ...base.inventory.foods, ...(rawState?.inventory?.foods || {}) },
      },
      homeLayout: { ...base.homeLayout, ...(rawState?.homeLayout || {}) },
      cafe: {
        ...base.cafe,
        ...(rawState?.cafe || {}),
        upgrades: { ...base.cafe.upgrades, ...(rawState?.cafe?.upgrades || {}) },
      },
      collection: { ...base.collection, ...(rawState?.collection || {}) },
      stats: { ...base.stats, ...(rawState?.stats || {}) },
      settings: { ...base.settings, ...(rawState?.settings || {}) },
    };

    // v1.3.0 自動マイグレーション：既存カピバラに性別(♂/♀)・世代を安全付与
    if (Array.isArray(merged.capybaras)) {
      merged.capybaras.forEach((c, idx) => {
        if (c.gender !== 'male' && c.gender !== 'female') {
          c.gender = idx % 2 === 0 ? 'male' : 'female';
        }
        if (!c.generation) c.generation = 1;
        if (!c.breedCooldownUntil) c.breedCooldownUntil = 0;
      });
    }

    if (merged.capybaras.length > 0) {
      const exists = merged.capybaras.some((c) => c.id === merged.selectedCapyId);
      if (!exists) merged.selectedCapyId = merged.capybaras[0].id;
    } else {
      merged.selectedCapyId = null;
    }

    this.state = merged;
    this.applyOfflineElapsed();
    this.notify();
  }

  applyOfflineElapsed() {
    const now = Date.now();
    const last = this.state.lastTickAt || now;
    const elapsedHours = Math.min(
      GAME_BALANCE.maxOfflineHours,
      Math.max(0, (now - last) / 3600000)
    );
    if (elapsedHours < 0.02 || this.state.capybaras.length === 0) {
      this.state.lastTickAt = now;
      return;
    }

    const d = GAME_BALANCE.decayPerHour;
    for (const c of this.state.capybaras) {
      const p = PERSONALITIES.find((x) => x.id === c.personalityId) || PERSONALITIES[0];
      c.hunger = clamp(c.hunger - d.hunger * elapsedHours, 8, 100);
      c.energy = clamp(
        c.sleeping
          ? c.energy + 18 * elapsedHours
          : c.energy - d.energy * p.energyDecayMul * elapsedHours,
        10,
        100
      );
      c.clean = clamp(c.clean - d.clean * elapsedHours, 12, 100);
      if (c.energy >= 98) c.sleeping = false;
    }

    if (this.state.cafe.isOpen && this.state.cafe.upgrades.part_timer > 0) {
      const staffCapy = this.state.capybaras.filter((c) => c.assignedToCafe).length;
      if (staffCapy > 0) {
        const offlineSales = Math.round(
          elapsedHours * 95 * this.state.cafe.upgrades.part_timer * Math.min(3, staffCapy)
        );
        if (offlineSales > 0) {
          this.state.coins += offlineSales;
          this.state.cafe.todaySales += offlineSales;
          this.state.cafe.totalRevenue += offlineSales;
        }
      }
    }

    this.state.lastTickAt = now;
    this.markDirty();
  }

  mutate(mutator, { save = true } = {}) {
    mutator(this.state);
    this.state.updatedAt = Date.now();
    this.notify();
    if (save) this.markDirty();
  }

  markDirty() {
    this.isDirty = true;
    this.dirtyListeners.forEach((fn) => fn(this.state));
  }

  markSaved() {
    this.isDirty = false;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onDirty(fn) {
    this.dirtyListeners.add(fn);
    return () => this.dirtyListeners.delete(fn);
  }

  notify() {
    this.listeners.forEach((fn) => fn(this.state));
  }

  getSelectedCapy() {
    const { capybaras, selectedCapyId } = this.state;
    if (!capybaras.length) return null;
    return capybaras.find((c) => c.id === selectedCapyId) || capybaras[0];
  }

  getCoatInfo(coatId) {
    return COAT_VARIETIES.find((c) => c.id === coatId) || COAT_VARIETIES[0];
  }
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function getStageLabel(stage) {
  const map = { baby: 'ベビー', young: 'ヤング', adult: 'おとな', master: '看板マスター' };
  return map[stage] || 'ベビー';
}

export function getGenderMeta(gender) {
  if (gender === 'female') return { symbol: '♀', label: 'メス', color: '#D95D7A', bg: '#FFE4EC' };
  return { symbol: '♂', label: 'オス', color: '#3B7EC4', bg: '#E3F0FF' };
}

export const store = new GameStore();
