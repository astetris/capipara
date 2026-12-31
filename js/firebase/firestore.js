import { GAME_META, GLOBAL_EVENT_DEFAULTS } from '../core/config.js?v=2.3.0';
import { createDefaultState } from '../core/state.js?v=2.3.0';
import { getFirebaseContext, isCloudMode } from './client.js?v=2.3.0';

const LS_DB_USERS = `${GAME_META.storagePrefix}db_users`;
const LS_DB_CAFES = `${GAME_META.storagePrefix}db_public_cafes`;
const LS_DB_GLOBAL = `${GAME_META.storagePrefix}db_global_config`;
const LS_DB_GIFTS = `${GAME_META.storagePrefix}db_gifts`;
const LS_LIKED_CAFES = `${GAME_META.storagePrefix}liked_cafes`;

const SEED_PUBLIC_CAFES = [
  {
    uid: 'npc_yuzu_onsen',
    ownerName: 'ゆずの里オーナー',
    cafeName: '湯けむりカピ珈琲',
    rating: 4.8,
    likes: 42,
    capyCount: 4,
    featuredCoat: 'yuzu_gold',
    unlockedMenusCount: 5,
    updatedAt: Date.now() - 3600 * 1000,
  },
  {
    uid: 'npc_mocha_house',
    ownerName: 'モカ',
    cafeName: 'もふもふラテテラス',
    rating: 4.3,
    likes: 27,
    capyCount: 3,
    featuredCoat: 'cream',
    unlockedMenusCount: 4,
    updatedAt: Date.now() - 7200 * 1000,
  },
  {
    uid: 'npc_sakura_capy',
    ownerName: 'はるか',
    cafeName: 'ネモフィラとカピバラ',
    rating: 3.9,
    likes: 19,
    capyCount: 2,
    featuredCoat: 'sakura_latte',
    unlockedMenusCount: 3,
    updatedAt: Date.now() - 10800 * 1000,
  },
  {
    uid: 'npc_snow_paradise',
    ownerName: 'ゆきもち堂',
    cafeName: 'しろカピ甘味処',
    rating: 4.6,
    likes: 35,
    capyCount: 5,
    featuredCoat: 'snow_mochi',
    unlockedMenusCount: 5,
    updatedAt: Date.now() - 5400 * 1000,
  },
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

function buildPublicCafeSummary(uid, state) {
  return {
    uid,
    ownerName: state.playerName || 'オーナー',
    cafeName: state.cafe?.name || GAME_META.defaultCafeName,
    rating: Number(state.cafe?.rating || 1.0),
    likes: Number(state.cafe?.likes || 0),
    capyCount: (state.capybaras || []).length,
    featuredCoat: state.capybaras?.[0]?.coatId || 'classic',
    unlockedMenusCount: (state.cafe?.unlockedMenus || []).length,
    updatedAt: Date.now(),
  };
}

export async function loadUserSave(uid) {
  if (!uid) return null;
  const ctx = getFirebaseContext();

  if (isCloudMode()) {
    const { doc, getDoc } = ctx.sdk.fsMod;
    const snap = await getDoc(doc(ctx.db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      return data.state || null;
    }
    return null;
  }

  const users = readJson(LS_DB_USERS, {});
  return users[uid]?.state || null;
}

export async function saveUserSave(uid, state, userMeta = {}) {
  if (!uid || !state) return false;
  const ctx = getFirebaseContext();

  const cleanState = JSON.parse(JSON.stringify(state));
  const payload = {
    uid,
    email: userMeta.email || '',
    providers: userMeta.providers || [],
    playerName: cleanState.playerName || 'オーナー',
    cafeName: cleanState.cafe?.name || GAME_META.defaultCafeName,
    coins: cleanState.coins || 0,
    rating: cleanState.cafe?.rating || 1.0,
    capyCount: (cleanState.capybaras || []).length,
    updatedAt: Date.now(),
    state: cleanState,
  };
  const publicSummary = buildPublicCafeSummary(uid, cleanState);

  if (isCloudMode()) {
    const { doc, setDoc } = ctx.sdk.fsMod;
    await Promise.all([
      setDoc(doc(ctx.db, 'users', uid), payload, { merge: true }),
      setDoc(doc(ctx.db, 'publicCafes', uid), Object.assign({}, publicSummary, (() => {
        try {
          const st = window.__capiparaStore?.getState?.();
          if (!st) return {};
          return {
            homeCapybaras: (st.capybaras || []).slice(0, 6).map((c) => ({
              id: c.id,
              name: c.name || 'カピバラ',
              coatId: c.coatId || 'classic',
              stage: c.stage || 'young',
              accessoryId: c.accessoryId || 'none',
              gender: c.gender || 'male',
            })),
            homeFurniture: st.placedFurniture || st.home?.furniture || st.furniture || {},
            updatedAt: Date.now(),
          };
        } catch {
          return {};
        }
      })()), { merge: true }),
    ]);
    return true;
  }

  const users = readJson(LS_DB_USERS, {});
  users[uid] = payload;
  writeJson(LS_DB_USERS, users);

  const cafes = readJson(LS_DB_CAFES, {});
  cafes[uid] = publicSummary;
  writeJson(LS_DB_CAFES, cafes);
  return true;
}

export async function resetUserSave(uid, playerName = 'オーナー', userMeta = {}) {
  const fresh = createDefaultState(playerName);
  await saveUserSave(uid, fresh, userMeta);
  return fresh;
}

// --- グローバル設定（お知らせ・倍率・季節イベント） ---

export async function fetchGlobalConfig() {
  const ctx = getFirebaseContext();
  if (isCloudMode()) {
    try {
      const { doc, getDoc } = ctx.sdk.fsMod;
      const snap = await getDoc(doc(ctx.db, 'config', 'global'));
      if (snap.exists()) {
        return { ...GLOBAL_EVENT_DEFAULTS, ...snap.data() };
      }
    } catch (err) {
      console.warn('[Firestore] global config 読込失敗:', err);
    }
    return { ...GLOBAL_EVENT_DEFAULTS };
  }

  return { ...GLOBAL_EVENT_DEFAULTS, ...readJson(LS_DB_GLOBAL, {}) };
}

export function subscribeGlobalConfig(callback) {
  const ctx = getFirebaseContext();
  if (isCloudMode()) {
    const { doc, onSnapshot } = ctx.sdk.fsMod;
    return onSnapshot(
      doc(ctx.db, 'config', 'global'),
      (snap) => {
        const merged = snap.exists()
          ? { ...GLOBAL_EVENT_DEFAULTS, ...snap.data() }
          : { ...GLOBAL_EVENT_DEFAULTS };
        callback(merged);
      },
      () => {}
    );
  }

  // ローカルモード用：即時通知＋storageイベント監視
  callback({ ...GLOBAL_EVENT_DEFAULTS, ...readJson(LS_DB_GLOBAL, {}) });
  const handler = (e) => {
    if (e.key === LS_DB_GLOBAL) {
      callback({ ...GLOBAL_EVENT_DEFAULTS, ...readJson(LS_DB_GLOBAL, {}) });
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

// --- 管理者配布ギフト取得 ---

export async function fetchPendingGifts(uid, receivedIds = []) {
  const seen = new Set(receivedIds || []);
  const ctx = getFirebaseContext();

  if (isCloudMode()) {
    try {
      const { collection, getDocs, query, where } = ctx.sdk.fsMod;
      const q = query(collection(ctx.db, 'gifts'), where('targetUid', 'in', ['ALL', uid]));
      const snap = await getDocs(q);
      const list = [];
      snap.forEach((d) => {
        const g = { id: d.id, ...d.data() };
        if (!seen.has(g.id)) list.push(g);
      });
      return list;
    } catch (err) {
      console.warn('[Firestore] gifts 取得失敗:', err);
      return [];
    }
  }

  const allGifts = readJson(LS_DB_GIFTS, []);
  return allGifts.filter(
    (g) => (g.targetUid === 'ALL' || g.targetUid === uid) && !seen.has(g.id)
  );
}

// --- みんなのカフェ（オンライン訪問＆いいね） ---

export async function fetchPublicCafes(limitCount = 24) {
  const ctx = getFirebaseContext();

  if (isCloudMode()) {
    try {
      const { collection, getDocs, query, orderBy, limit } = ctx.sdk.fsMod;
      const q = query(
        collection(ctx.db, 'publicCafes'),
        orderBy('rating', 'desc'),
        limit(limitCount)
      );
      const snap = await getDocs(q);
      const list = [];
      snap.forEach((d) => list.push(d.data()));
      return list.length ? list : SEED_PUBLIC_CAFES;
    } catch (err) {
      console.warn('[Firestore] publicCafes 取得失敗:', err);
      return SEED_PUBLIC_CAFES;
    }
  }

  const localMap = readJson(LS_DB_CAFES, {});
  const merged = [...Object.values(localMap)];
  for (const seed of SEED_PUBLIC_CAFES) {
    if (!merged.some((x) => x.uid === seed.uid)) merged.push(seed);
  }
  merged.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  return merged.slice(0, limitCount);
}

export async function likePublicCafe(targetUid, myUid) {
  if (!targetUid) return { ok: false, message: 'カフェが見つかりません。' };
  if (targetUid === myUid) return { ok: false, message: '自分のカフェにはいいねできません☺️' };

  const todayKey = new Date().toISOString().slice(0, 10);
  const likedLog = readJson(LS_LIKED_CAFES, {});
  const visitKey = `${todayKey}_${targetUid}`;
  if (likedLog[visitKey]) {
    return { ok: false, message: 'このカフェには今日すでに遊びに行きました！また明日来てね☕' };
  }

  const ctx = getFirebaseContext();
  if (isCloudMode() && !targetUid.startsWith('npc_')) {
    try {
      const { doc, updateDoc, increment } = ctx.sdk.fsMod;
      await updateDoc(doc(ctx.db, 'publicCafes', targetUid), {
        likes: increment(1),
      });
    } catch (err) {
      console.warn('[Firestore] like更新失敗:', err);
    }
  } else {
    const cafes = readJson(LS_DB_CAFES, {});
    if (cafes[targetUid]) {
      cafes[targetUid].likes = (cafes[targetUid].likes || 0) + 1;
      writeJson(LS_DB_CAFES, cafes);
    } else {
      const seed = SEED_PUBLIC_CAFES.find((s) => s.uid === targetUid);
      if (seed) seed.likes += 1;
    }
  }

  likedLog[visitKey] = true;
  writeJson(LS_LIKED_CAFES, likedLog);

  const rewardCoins = 45;
  return {
    ok: true,
    rewardCoins,
    message: `カフェに「いいね！」を贈りました！お土産コイン +${rewardCoins} C を獲得🎁`,
  };
}

// --- ゲスト端末間バックアップ用 引き継ぎコード ---

export function exportTransferCode(state) {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return 'CAPIPARA1:' + btoa(bin);
}

export function importTransferCode(code) {
  if (!code || !code.trim().startsWith('CAPIPARA1:')) {
    throw new Error('引き継ぎコードの形式が正しくありません。');
  }
  const b64 = code.trim().slice('CAPIPARA1:'.length);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);
  if (typeof parsed !== 'object' || !parsed || !('coins' in parsed)) {
    throw new Error('セーブデータが破損しています。');
  }
  return parsed;
}


// --- v2.0.0 フレンドおうち訪問用API (publicCafes再利用で既存Firestoreルールに完全適合) ---
export async function fetchVisitableHomes() {
  try {
    const ctx = getFirebaseContext();
    if (!ctx || !ctx.db || !ctx.sdk?.fsMod) return [];
    const { collection, getDocs, query, limit } = ctx.sdk.fsMod;
    const snap = await getDocs(query(collection(ctx.db, 'publicCafes'), limit(40)));
    const list = [];
    snap.forEach((d) => {
      const data = d.data() || {};
      list.push({ uid: d.id, ...data });
    });
    list.sort((a, b) => (b.updatedAt || b.likes || 0) - (a.updatedAt || a.likes || 0));
    return list;
  } catch (err) {
    console.warn('[Visit] 公開おうち一覧取得失敗:', err);
    return [];
  }
}

export async function fetchHomeByCode(codeOrUid) {
  const clean = (codeOrUid || '').trim();
  if (!clean) return null;
  const all = await fetchVisitableHomes();
  const exact = all.find((h) => h.uid === clean || h.uid.toLowerCase().startsWith(clean.toLowerCase()));
  if (exact) return exact;
  try {
    const ctx = getFirebaseContext();
    if (!ctx || !ctx.db || !ctx.sdk?.fsMod) return null;
    const { doc, getDoc } = ctx.sdk.fsMod;
    const snap = await getDoc(doc(ctx.db, 'publicCafes', clean));
    if (snap.exists()) return { uid: snap.id, ...(snap.data() || {}) };
  } catch {}
  return null;
}

export async function sendVisitHeart(targetUid) {
  if (!targetUid || targetUid.startsWith('npc_')) return true;
  try {
    const ctx = getFirebaseContext();
    if (!ctx || !ctx.db || !ctx.sdk?.fsMod) return false;
    const { doc, updateDoc, increment } = ctx.sdk.fsMod;
    await updateDoc(doc(ctx.db, 'publicCafes', targetUid), {
      likes: increment(1),
    });
    return true;
  } catch (err) {
    console.warn('[Visit] いいね送信失敗:', err);
    return false;
  }
}
