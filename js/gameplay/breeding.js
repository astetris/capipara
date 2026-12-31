import { GAME_BALANCE } from '../core/config.js?v=1.7.1';
import { clamp, createCapybara, store } from '../core/state.js?v=1.7.1';
import { COAT_VARIETIES, PERSONALITIES, getCatalogItem } from '../world/catalogData.js?v=1.7.1';

export const BREED_FEE = 300;
export const BREED_COOLDOWN_MS = 5 * 60 * 1000; // 5分クールダウン（遊びやすく調整）

/**
 * 親の組み合わせから生まれる毛色と突然変異チャンスを計算
 */
export function previewBreedingOdds(father, mother) {
  if (!father || !mother) return [];
  const pair = new Set([father.coatId, mother.coatId]);
  const odds = [];

  // 特別レシピ突然変異チェック
  const hasMatchaRecipe =
    (pair.has('cream') && pair.has('yuzu_gold')) ||
    (pair.has('classic') && pair.has('cream'));
  const hasStarryRecipe =
    (pair.has('cocoa') && pair.has('snow_mochi')) ||
    (pair.has('cocoa') && pair.has('sakura_latte'));
  const hasRainbowRecipe =
    (father.generation >= 2 || mother.generation >= 2) ||
    (pair.has('yuzu_gold') && pair.has('sakura_latte')) ||
    (pair.has('matcha_cream') && pair.has('starry_cocoa'));

  if (hasRainbowRecipe) odds.push({ coatId: 'rainbow_yuzu', chance: 0.14, isMutation: true });
  if (hasMatchaRecipe) odds.push({ coatId: 'matcha_cream', chance: 0.24, isMutation: true });
  if (hasStarryRecipe) odds.push({ coatId: 'starry_cocoa', chance: 0.24, isMutation: true });

  // 汎用低確率突然変異（どの組み合わせでもわずかに夢がある）
  if (!odds.some((o) => o.coatId === 'matcha_cream')) {
    odds.push({ coatId: 'matcha_cream', chance: 0.05, isMutation: true });
  }
  if (!odds.some((o) => o.coatId === 'starry_cocoa')) {
    odds.push({ coatId: 'starry_cocoa', chance: 0.04, isMutation: true });
  }

  const mutTotal = odds.reduce((a, b) => a + b.chance, 0);
  const remain = Math.max(0.1, 1 - mutTotal);

  if (father.coatId === mother.coatId) {
    odds.push({ coatId: father.coatId, chance: remain, isMutation: false });
  } else {
    odds.push({ coatId: father.coatId, chance: remain * 0.5, isMutation: false });
    odds.push({ coatId: mother.coatId, chance: remain * 0.5, isMutation: false });
  }

  return odds.map((o) => ({
    ...o,
    coat: getCatalogItem(COAT_VARIETIES, o.coatId),
    pct: Math.round(o.chance * 100),
  }));
}

export function getBreedCooldownRemainSec(capy) {
  if (!capy?.breedCooldownUntil) return 0;
  return Math.max(0, Math.ceil((capy.breedCooldownUntil - Date.now()) / 1000));
}

export function breedCapybaras({ fatherId, motherId, babyName = '' }) {
  const state = store.getState();
  if (state.capybaras.length >= GAME_BALANCE.maxCapybaras) {
    return {
      ok: false,
      message: `おうちがいっぱいです（上限 ${GAME_BALANCE.maxCapybaras}匹）。交換やカフェ譲渡で枠を空けよう！`,
    };
  }
  if (state.coins < BREED_FEE) {
    return { ok: false, message: `お祝い準備コインが足りません（必要：${BREED_FEE} C）` };
  }

  const father = state.capybaras.find((c) => c.id === fatherId);
  const mother = state.capybaras.find((c) => c.id === motherId);
  if (!father || !mother) {
    return { ok: false, message: 'オスとメスの両方を選んでください。' };
  }
  if (father.id === mother.id || father.gender !== 'male' || mother.gender !== 'female') {
    return { ok: false, message: 'オス(♂)1匹とメス(♀)1匹の組み合わせが必要です。' };
  }

  const fCd = getBreedCooldownRemainSec(father);
  const mCd = getBreedCooldownRemainSec(mother);
  if (fCd > 0 || mCd > 0) {
    const sec = Math.max(fCd, mCd);
    return { ok: false, message: `休憩中です…あと ${sec} 秒でまた交配できます💕` };
  }

  // 毛色抽選
  const odds = previewBreedingOdds(father, mother);
  let r = Math.random();
  let picked = odds[odds.length - 1];
  for (const o of odds) {
    r -= o.chance;
    if (r <= 0) {
      picked = o;
      break;
    }
  }

  // 性格継承（70%で両親のどちらか、30%で新個性）
  const pRoll = Math.random();
  let personalityId;
  if (pRoll < 0.35) personalityId = father.personalityId;
  else if (pRoll < 0.7) personalityId = mother.personalityId;
  else personalityId = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)].id;

  const nextGen = Math.max(father.generation || 1, mother.generation || 1) + 1;
  const fallbackNames = ['ぷちゆず', 'こもち', 'ぽかちゃん', 'ころん', 'まめカピ', 'みるく'];
  const cleanName =
    (babyName || '').trim().slice(0, 12) ||
    fallbackNames[Math.floor(Math.random() * fallbackNames.length)];

  let baby = null;
  store.mutate((s) => {
    s.coins -= BREED_FEE;
    const f = s.capybaras.find((x) => x.id === father.id);
    const m = s.capybaras.find((x) => x.id === mother.id);
    const cdUntil = Date.now() + BREED_COOLDOWN_MS;
    if (f) {
      f.breedCooldownUntil = cdUntil;
      f.bond = clamp(f.bond + 6, 0, 100);
      f.expression = 'happy';
      f.expressionUntil = Date.now() + 4000;
    }
    if (m) {
      m.breedCooldownUntil = cdUntil;
      m.bond = clamp(m.bond + 6, 0, 100);
      m.expression = 'happy';
      m.expressionUntil = Date.now() + 4000;
    }

    baby = createCapybara({
      name: cleanName,
      coatId: picked.coat.id,
      personalityId,
      accessoryId: 'none',
      generation: nextGen,
      parents: { fatherName: father.name, motherName: mother.name },
      originalOwner: s.playerName,
    });
    baby.bond = 30; // 愛情たっぷりで誕生！
    baby.expression = 'sparkle';
    baby.expressionUntil = Date.now() + 5000;

    s.capybaras.push(baby);
    s.selectedCapyId = baby.id;
    s.stats.totalBreeds = (s.stats.totalBreeds || 0) + 1;
    if (!s.collection.coats.includes(picked.coat.id)) {
      s.collection.coats.push(picked.coat.id);
    }
  });

  return {
    ok: true,
    baby,
    coat: picked.coat,
    isMutation: picked.isMutation,
    message: picked.isMutation
      ? `✨ 突然変異！「${picked.coat.name}」の赤ちゃん『${baby.name}』が誕生しました！🎉`
      : `💕 第${nextGen}世代の赤ちゃん『${baby.name}』が誕生しました！`,
  };
}
