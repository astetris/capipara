import { GAME_META, GLOBAL_EVENT_DEFAULTS } from '../core/config.js';
import { store } from '../core/state.js';
import { getCurrentUser, isAdminUser } from './auth.js';
import { getFirebaseContext, isCloudMode } from './client.js';
import { syncManager } from './sync.js';

const LS_DB_USERS = `${GAME_META.storagePrefix}db_users`;
const LS_DB_GLOBAL = `${GAME_META.storagePrefix}db_global_config`;
const LS_DB_GIFTS = `${GAME_META.storagePrefix}db_gifts`;

function assertAdmin() {
  if (!isAdminUser()) {
    throw new Error('管理者権限がありません。');
  }
}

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

export async function listPlayers(limitCount = 50) {
  assertAdmin();
  const ctx = getFirebaseContext();

  if (isCloudMode()) {
    const { collection, getDocs, query, orderBy, limit } = ctx.sdk.fsMod;
    const q = query(
      collection(ctx.db, 'users'),
      orderBy('updatedAt', 'desc'),
      limit(limitCount)
    );
    const snap = await getDocs(q);
    const list = [];
    snap.forEach((d) => list.push(d.data()));
    return list;
  }

  const users = readJson(LS_DB_USERS, {});
  return Object.values(users)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, limitCount);
}

export async function getAdminOverview() {
  assertAdmin();
  const players = await listPlayers(100);
  const totalPlayers = players.length;
  const totalCapys = players.reduce((acc, p) => acc + (p.capyCount || 0), 0);
  const totalCoins = players.reduce((acc, p) => acc + (p.coins || 0), 0);
  const avgRating = totalPlayers
    ? Number((players.reduce((acc, p) => acc + Number(p.rating || 1), 0) / totalPlayers).toFixed(2))
    : 0;

  return {
    mode: isCloudMode() ? 'Firebase Cloud' : 'Local Demo Cloud',
    totalPlayers,
    totalCapys,
    totalCoins,
    avgRating,
    players,
  };
}

export async function updateGlobalConfig(partial) {
  assertAdmin();
  const next = {
    ...GLOBAL_EVENT_DEFAULTS,
    ...store.getGlobalConfig(),
    ...partial,
    updatedAt: Date.now(),
  };

  const ctx = getFirebaseContext();
  if (isCloudMode()) {
    const { doc, setDoc } = ctx.sdk.fsMod;
    await setDoc(doc(ctx.db, 'config', 'global'), next, { merge: true });
  } else {
    writeJson(LS_DB_GLOBAL, next);
  }

  store.setGlobalConfig(next);
  return { ok: true, config: next, message: '全体設定（お知らせ・倍率・季節イベント）を反映しました！' };
}

export async function sendGift({
  targetUid = 'ALL',
  title = '運営からのプレゼント',
  message = 'いつも遊んでくれてありがとう！',
  coins = 0,
  foodId = '',
  foodQty = 0,
}) {
  assertAdmin();
  const giftId = 'gift_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const giftDoc = {
    id: giftId,
    targetUid: (targetUid || 'ALL').trim() || 'ALL',
    title: (title || '運営からのプレゼント').trim(),
    message: (message || '').trim(),
    coins: Math.max(0, Number(coins) || 0),
    foodId: foodId || null,
    foodQty: Math.max(0, Number(foodQty) || 0),
    createdAt: Date.now(),
  };

  const ctx = getFirebaseContext();
  if (isCloudMode()) {
    const { doc, setDoc } = ctx.sdk.fsMod;
    await setDoc(doc(ctx.db, 'gifts', giftId), giftDoc);
  } else {
    const list = readJson(LS_DB_GIFTS, []);
    list.unshift(giftDoc);
    writeJson(LS_DB_GIFTS, list);
  }

  // 自分も配布対象なら即座に受信チェック
  await syncManager.checkAndApplyGifts();

  return {
    ok: true,
    gift: giftDoc,
    message:
      giftDoc.targetUid === 'ALL'
        ? `全プレイヤーへプレゼント「${giftDoc.title}」を送信しました！`
        : `UID(${giftDoc.targetUid})へプレゼントを送信しました！`,
  };
}

export async function grantSelfDebugCoins(amount = 5000) {
  assertAdmin();
  const user = getCurrentUser();
  if (!user) return { ok: false, message: 'ログイン中のアカウントがありません。' };

  store.mutate((s) => {
    s.coins += Number(amount) || 0;
  });
  await syncManager.forceSaveNow();
  return { ok: true, message: `管理者テスト付与：+${amount} C を追加しました。` };
}
