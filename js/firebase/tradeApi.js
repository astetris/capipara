import { GAME_BALANCE, GAME_META } from '../core/config.js?v=1.7.2';
import { createCapybara, store } from '../core/state.js?v=1.7.2';
import { getCurrentUser } from './auth.js?v=1.7.2';
import { getFirebaseContext, isCloudMode } from './client.js?v=1.7.2';
import { syncManager } from './sync.js?v=1.7.2';

const LS_TRADES = `${GAME_META.storagePrefix}local_trades`;

function readLocalTrades() {
  try {
    return JSON.parse(localStorage.getItem(LS_TRADES) || '[]');
  } catch {
    return [];
  }
}

function writeLocalTrades(list) {
  localStorage.setItem(LS_TRADES, JSON.stringify(list));
}

function getNpcTrades() {
  return [
    {
      id: 'npc_trade_cream_f',
      isNpc: true,
      ownerUid: 'npc_breeder_1',
      ownerName: '温泉村ブリーダー',
      status: 'open',
      passcode: '',
      wantCoatId: 'any',
      wantGender: 'any',
      createdAt: Date.now() - 3600000,
      capy: createCapybara({
        name: 'みるく姫',
        coatId: 'cream',
        personalityId: 'charmer',
        gender: 'female',
        generation: 2,
        accessoryId: 'flower_crown',
        originalOwner: '温泉村ブリーダー',
      }),
    },
    {
      id: 'npc_trade_cocoa_m',
      isNpc: true,
      ownerUid: 'npc_breeder_2',
      ownerName: '珈琲マスター',
      status: 'open',
      passcode: '',
      wantCoatId: 'any',
      wantGender: 'any',
      createdAt: Date.now() - 7200000,
      capy: createCapybara({
        name: 'エスプレッソ',
        coatId: 'cocoa',
        personalityId: 'onsen',
        gender: 'male',
        generation: 2,
        accessoryId: 'cafe_hat',
        originalOwner: '珈琲マスター',
      }),
    },
    {
      id: 'npc_trade_matcha_f',
      isNpc: true,
      ownerUid: 'npc_breeder_3',
      ownerName: '京都カピ茶屋',
      status: 'open',
      passcode: '',
      wantCoatId: 'any',
      wantGender: 'any',
      createdAt: Date.now() - 9000000,
      capy: createCapybara({
        name: 'うじまる',
        coatId: 'matcha_cream',
        personalityId: 'sweet',
        gender: 'female',
        generation: 3,
        accessoryId: 'yuzu_towel',
        originalOwner: '京都カピ茶屋',
      }),
    },
  ];
}

export async function listTrades({ passcodeFilter = '' } = {}) {
  const user = getCurrentUser();
  const myUid = user?.uid || 'guest';
  const cleanPass = (passcodeFilter || '').trim();
  let all = [];

  if (isCloudMode()) {
    try {
      const ctx = getFirebaseContext();
      const { collection, getDocs, query, orderBy, limit } = ctx.sdk.fsMod;
      const q = query(collection(ctx.db, 'trades'), orderBy('createdAt', 'desc'), limit(60));
      const snap = await getDocs(q);
      snap.forEach((d) => all.push({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn('[Trade] Firestore読込失敗（rulesにtradesを追加してください）:', err);
    }
  } else {
    all = readLocalTrades();
  }

  const myListings = all.filter((t) => t.ownerUid === myUid && t.status !== 'claimed' && t.status !== 'cancelled');
  const othersOpen = all.filter((t) => {
    if (t.ownerUid === myUid || t.status !== 'open') return false;
    if (t.passcode) return cleanPass === t.passcode;
    return !cleanPass;
  });

  const market = cleanPass ? othersOpen : [...othersOpen, ...getNpcTrades()];
  return { myListings, market };
}

export async function createTradeListing({ capyId, wantCoatId = 'any', wantGender = 'any', passcode = '' }) {
  const user = getCurrentUser();
  if (!user) return { ok: false, message: 'ログインしてから交換所を利用してください。' };

  const state = store.getState();
  if (state.capybaras.length <= 1) {
    return { ok: false, message: '最後の1匹は出品できません。2匹以上になってから交換に出そう！' };
  }

  const target = state.capybaras.find((c) => c.id === capyId);
  if (!target) return { ok: false, message: 'カピバラが見つかりません。' };

  const tradeId = 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const capyCopy = JSON.parse(JSON.stringify(target));
  capyCopy.assignedToCafe = false;
  capyCopy.inBath = false;
  capyCopy.sleeping = false;
  capyCopy.originalOwner = capyCopy.originalOwner || state.playerName;

  const docData = {
    id: tradeId,
    ownerUid: user.uid,
    ownerName: state.playerName || 'オーナー',
    capy: capyCopy,
    wantCoatId: wantCoatId || 'any',
    wantGender: wantGender || 'any',
    passcode: (passcode || '').trim().slice(0, 12),
    status: 'open',
    receivedCapy: null,
    partnerUid: null,
    partnerName: '',
    createdAt: Date.now(),
  };

  if (isCloudMode()) {
    try {
      const ctx = getFirebaseContext();
      const { doc, setDoc } = ctx.sdk.fsMod;
      await setDoc(doc(ctx.db, 'trades', tradeId), docData);
    } catch (err) {
      return {
        ok: false,
        message: '出品に失敗しました。Firestoreルールに trades の権限が公開されているか確認してください。',
      };
    }
  } else {
    const list = readLocalTrades();
    list.unshift(docData);
    writeLocalTrades(list);
  }

  store.mutate((s) => {
    s.capybaras = s.capybaras.filter((c) => c.id !== capyId);
    if (s.selectedCapyId === capyId) s.selectedCapyId = s.capybaras[0]?.id || null;
  });
  await syncManager.forceSaveNow();

  return {
    ok: true,
    trade: docData,
    message: docData.passcode
      ? `${target.name}を合言葉「${docData.passcode}」で交換に出品しました！🔄`
      : `${target.name}をみんなの交換所に出品しました！🔄`,
  };
}

export async function executeTrade(tradeItem, myCapyId) {
  const user = getCurrentUser();
  if (!user) return { ok: false, message: 'ログインが必要です。' };

  const state = store.getState();
  const myCapy = state.capybaras.find((c) => c.id === myCapyId);
  if (!myCapy) return { ok: false, message: '交換に出すカピバラを選んでください。' };

  if (tradeItem.wantCoatId && tradeItem.wantCoatId !== 'any' && myCapy.coatId !== tradeItem.wantCoatId) {
    return { ok: false, message: '相手が希望している毛色と一致していません。' };
  }
  if (tradeItem.wantGender && tradeItem.wantGender !== 'any' && myCapy.gender !== tradeItem.wantGender) {
    return { ok: false, message: '相手が希望している性別と一致していません。' };
  }

  const offeredCopy = JSON.parse(JSON.stringify(myCapy));
  offeredCopy.assignedToCafe = false;
  offeredCopy.inBath = false;
  offeredCopy.sleeping = false;
  offeredCopy.originalOwner = offeredCopy.originalOwner || state.playerName;

  if (!tradeItem.isNpc) {
    if (isCloudMode()) {
      try {
        const ctx = getFirebaseContext();
        const { doc, getDoc, updateDoc } = ctx.sdk.fsMod;
        const ref = doc(ctx.db, 'trades', tradeItem.id);
        const snap = await getDoc(ref);
        if (!snap.exists() || snap.data().status !== 'open') {
          return { ok: false, message: 'すでに他のオーナーと交換が成立してしまったようです！' };
        }
        await updateDoc(ref, {
          status: 'completed',
          receivedCapy: offeredCopy,
          partnerUid: user.uid,
          partnerName: state.playerName || 'オーナー',
          completedAt: Date.now(),
        });
      } catch (err) {
        return { ok: false, message: '交換の通信に失敗しました。もう一度お試しください。' };
      }
    } else {
      const list = readLocalTrades();
      const t = list.find((x) => x.id === tradeItem.id && x.status === 'open');
      if (!t) return { ok: false, message: 'この出品は終了しています。' };
      t.status = 'completed';
      t.receivedCapy = offeredCopy;
      t.partnerUid = user.uid;
      t.partnerName = state.playerName || 'オーナー';
      writeLocalTrades(list);
    }
  }

  const incoming = JSON.parse(JSON.stringify(tradeItem.capy));
  incoming.id = 'capy_' + Math.random().toString(36).slice(2, 10);
  incoming.assignedToCafe = false;
  incoming.inBath = false;
  incoming.sleeping = false;
  incoming.expression = 'sparkle';
  incoming.expressionUntil = Date.now() + 5000;

  store.mutate((s) => {
    s.capybaras = s.capybaras.filter((c) => c.id !== myCapyId);
    s.capybaras.push(incoming);
    s.selectedCapyId = incoming.id;
    s.stats.totalTrades = (s.stats.totalTrades || 0) + 1;
    if (!s.collection.coats.includes(incoming.coatId)) {
      s.collection.coats.push(incoming.coatId);
    }
  });
  await syncManager.forceSaveNow();

  return {
    ok: true,
    incoming,
    message: `🔄 交換成立！${tradeItem.ownerName}さんの『${incoming.name}』がやってきました！🎉`,
  };
}

export async function claimCompletedTrade(tradeItem) {
  const state = store.getState();
  if (state.capybaras.length >= GAME_BALANCE.maxCapybaras) {
    return { ok: false, message: `おうちがいっぱいです（上限${GAME_BALANCE.maxCapybaras}匹）。` };
  }
  if (!tradeItem?.receivedCapy) {
    return { ok: false, message: '受け取れるカピバラがありません。' };
  }

  if (isCloudMode()) {
    const ctx = getFirebaseContext();
    const { doc, updateDoc } = ctx.sdk.fsMod;
    await updateDoc(doc(ctx.db, 'trades', tradeItem.id), { status: 'claimed' });
  } else {
    const list = readLocalTrades();
    const t = list.find((x) => x.id === tradeItem.id);
    if (t) t.status = 'claimed';
    writeLocalTrades(list);
  }

  const incoming = JSON.parse(JSON.stringify(tradeItem.receivedCapy));
  incoming.id = 'capy_' + Math.random().toString(36).slice(2, 10);
  incoming.expression = 'sparkle';
  incoming.expressionUntil = Date.now() + 5000;

  store.mutate((s) => {
    s.capybaras.push(incoming);
    s.selectedCapyId = incoming.id;
    s.stats.totalTrades = (s.stats.totalTrades || 0) + 1;
    if (!s.collection.coats.includes(incoming.coatId)) {
      s.collection.coats.push(incoming.coatId);
    }
  });
  await syncManager.forceSaveNow();

  return { ok: true, message: `🎉 ${tradeItem.partnerName}さんから届いた『${incoming.name}』をお迎えしました！` };
}

export async function cancelTradeListing(tradeItem) {
  const state = store.getState();
  if (state.capybaras.length >= GAME_BALANCE.maxCapybaras) {
    return { ok: false, message: `おうちがいっぱいのため取り戻せません。` };
  }

  if (isCloudMode()) {
    const ctx = getFirebaseContext();
    const { doc, getDoc, updateDoc } = ctx.sdk.fsMod;
    const ref = doc(ctx.db, 'trades', tradeItem.id);
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data().status !== 'open') {
      return { ok: false, message: 'すでに交換成立済みです！「受け取る」から迎え入れよう。' };
    }
    await updateDoc(ref, { status: 'cancelled' });
  } else {
    const list = readLocalTrades();
    const t = list.find((x) => x.id === tradeItem.id);
    if (!t || t.status !== 'open') return { ok: false, message: 'キャンセルできませんでした。' };
    t.status = 'cancelled';
    writeLocalTrades(list);
  }

  const restored = JSON.parse(JSON.stringify(tradeItem.capy));
  restored.id = 'capy_' + Math.random().toString(36).slice(2, 10);
  store.mutate((s) => {
    s.capybaras.push(restored);
    s.selectedCapyId = restored.id;
  });
  await syncManager.forceSaveNow();

  return { ok: true, message: `${restored.name}の出品を取り消しておうちに戻しました🏠` };
}
