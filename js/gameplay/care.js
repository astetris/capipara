import { GAME_BALANCE } from '../core/config.js?v=1.7.0';
import { resolveSeasonEvent } from '../core/clock.js?v=1.7.0';
import { clamp, createCapybara, store } from '../core/state.js?v=1.7.0';
import {
  ACCESSORIES,
  COAT_VARIETIES,
  FOOD_CATALOG,
  FURNITURE_CATALOG,
  PERSONALITIES,
  getCatalogItem,
} from '../world/catalogData.js?v=1.7.0';

function recalcStage(capy) {
  const th = GAME_BALANCE.stageThresholds;
  const prev = capy.stage;
  if (capy.exp >= th.master) capy.stage = 'master';
  else if (capy.exp >= th.adult) capy.stage = 'adult';
  else if (capy.exp >= th.young) capy.stage = 'young';
  else capy.stage = 'baby';
  return prev !== capy.stage ? capy.stage : null;
}

export function adoptCapybara({ name, coatId, personalityId, gender = null }) {
  const state = store.getState();
  if (state.capybaras.length >= GAME_BALANCE.maxCapybaras) {
    return { ok: false, message: `お迎え上限（最大${GAME_BALANCE.maxCapybaras}匹）に達しています。` };
  }

  const coat = getCatalogItem(COAT_VARIETIES, coatId);
  if (state.coins < coat.price) {
    return { ok: false, message: `コインが足りません（必要：${coat.price} C）` };
  }

  const cleanName = (name || '').trim().slice(0, 12) || 'ゆずまる';
  let created = null;

  store.mutate((s) => {
    s.coins -= coat.price;
    created = createCapybara({
      name: cleanName,
      coatId: coat.id,
      personalityId: personalityId || 'chill',
      gender,
      accessoryId: s.capybaras.length === 0 ? 'yuzu_towel' : 'none',
    });
    s.capybaras.push(created);
    s.selectedCapyId = created.id;
    if (!s.collection.coats.includes(coat.id)) {
      s.collection.coats.push(coat.id);
    }
  });

  return { ok: true, capy: created, message: `「${cleanName}」をお迎えしました！🍊` };
}

export function petCapybara(capyId) {
  const state = store.getState();
  const target = state.capybaras.find((c) => c.id === capyId) || store.getSelectedCapy();
  if (!target) return { ok: false, message: 'まずはショップでカピバラをお迎えしよう！' };

  const personality = getCatalogItem(PERSONALITIES, target.personalityId);
  const globalCfg = store.getGlobalConfig();
  const season = resolveSeasonEvent(globalCfg.seasonEvent);
  const seasonMul = season.id === 'nemophila' ? 1.2 : 1.0;

  let promotedStage = null;
  let bondGain = 0;

  store.mutate((s) => {
    const c = s.capybaras.find((x) => x.id === target.id);
    if (!c) return;
    bondGain = Math.round(4 * personality.bondGainMul * (globalCfg.bondMultiplier || 1) * seasonMul);
    c.bond = clamp(c.bond + bondGain, 0, 100);
    c.energy = clamp(c.energy + 2, 0, 100);
    c.exp += 6;
    c.expression = 'happy';
    c.expressionUntil = Date.now() + 3400;
    s.stats.totalPets += 1;
    promotedStage = recalcStage(c);
  });

  return {
    ok: true,
    capyId: target.id,
    bondGain,
    promotedStage,
    message: `${target.name}は嬉しそうに目を細めた（なつき +${bondGain}）`,
  };
}

export function feedCapybara(capyId, foodId) {
  const state = store.getState();
  const target = state.capybaras.find((c) => c.id === capyId) || store.getSelectedCapy();
  if (!target) return { ok: false, message: 'カピバラをお迎えしてからエサをあげよう！' };

  const stock = state.inventory.foods[foodId] || 0;
  if (stock <= 0) {
    return { ok: false, needShop: true, message: 'このエサの在庫がありません。ショップで購入しよう！' };
  }

  const food = getCatalogItem(FOOD_CATALOG, foodId);
  const personality = getCatalogItem(PERSONALITIES, target.personalityId);
  const globalCfg = store.getGlobalConfig();
  const season = resolveSeasonEvent(globalCfg.seasonEvent);
  const foodMul = (personality.id === 'foodie' ? 1.25 : 1.0) * (season.id === 'watermelon' ? 1.2 : 1.0);

  let promotedStage = null;

  store.mutate((s) => {
    const c = s.capybaras.find((x) => x.id === target.id);
    if (!c) return;
    s.inventory.foods[foodId] = Math.max(0, (s.inventory.foods[foodId] || 0) - 1);
    c.sleeping = false;
    c.hunger = clamp(c.hunger + Math.round(food.hunger * foodMul), 0, 100);
    c.energy = clamp(c.energy + Math.round(food.energy * foodMul), 0, 100);
    c.bond = clamp(c.bond + Math.round(food.bond * personality.bondGainMul * (globalCfg.bondMultiplier || 1)), 0, 100);
    c.exp += food.exp;
    c.expression = 'munch';
    c.expressionUntil = Date.now() + 4200;
    s.stats.totalFeeds += 1;
    if (!s.collection.foodsFed.includes(food.id)) {
      s.collection.foodsFed.push(food.id);
    }
    promotedStage = recalcStage(c);
  });

  return {
    ok: true,
    capyId: target.id,
    food,
    promotedStage,
    message: `${target.name}は${food.emoji}${food.name}をもぐもぐ食べた！`,
  };
}

export function toggleBath(capyId) {
  const state = store.getState();
  const target = state.capybaras.find((c) => c.id === capyId) || store.getSelectedCapy();
  if (!target) return { ok: false, message: 'カピバラをお迎えしてからゆず湯に入ろう！' };
  if (target.assignedToCafe) {
    return { ok: false, message: `${target.name}はカフェ出勤中です。おうちに戻してから入れよう！` };
  }

  const entering = !target.inBath;
  const personality = getCatalogItem(PERSONALITIES, target.personalityId);
  const season = resolveSeasonEvent(store.getGlobalConfig().seasonEvent);
  const isRockOnsen = state.homeLayout.bath === 'stone_onsen';
  const bonusMul = (isRockOnsen ? 1.3 : 1.0) * (personality.id === 'onsen' ? 1.35 : 1.0) * (season.bathBonus || 1.0);
  let promotedStage = null;

  store.mutate((s) => {
    const c = s.capybaras.find((x) => x.id === target.id);
    if (!c) return;
    c.inBath = entering;
    if (entering) {
      c.sleeping = false;
      c.clean = clamp(c.clean + Math.round(35 * bonusMul), 0, 100);
      c.energy = clamp(c.energy + Math.round(22 * bonusMul), 0, 100);
      c.bond = clamp(c.bond + Math.round(8 * bonusMul), 0, 100);
      c.exp += 16;
      c.expression = 'blissful';
      c.expressionUntil = Date.now() + 5500;
      s.stats.totalBaths += 1;
      promotedStage = recalcStage(c);
    } else {
      c.expression = 'happy';
      c.expressionUntil = Date.now() + 2500;
    }
  });

  return {
    ok: true,
    entering,
    capyId: target.id,
    promotedStage,
    message: entering
      ? `${target.name}はぽかぽかゆず湯でうっとりしている♨️`
      : `${target.name}はお風呂からあがってさっぱりした！`,
  };
}

export function brushCapybara(capyId) {
  const state = store.getState();
  const target = state.capybaras.find((c) => c.id === capyId) || store.getSelectedCapy();
  if (!target) return { ok: false, message: 'カピバラをお迎えしてからブラッシングしよう！' };

  let promotedStage = null;
  store.mutate((s) => {
    const c = s.capybaras.find((x) => x.id === target.id);
    if (!c) return;
    c.clean = clamp(c.clean + 22, 0, 100);
    c.bond = clamp(c.bond + 6, 0, 100);
    c.exp += 10;
    c.expression = 'sparkle';
    c.expressionUntil = Date.now() + 3200;
    s.stats.totalBrushes += 1;
    promotedStage = recalcStage(c);
  });

  return {
    ok: true,
    capyId: target.id,
    promotedStage,
    message: `${target.name}の毛並みがふわふわツヤツヤになった✨`,
  };
}

export function toggleSleep(capyId) {
  const state = store.getState();
  const target = state.capybaras.find((c) => c.id === capyId) || store.getSelectedCapy();
  if (!target) return { ok: false, message: 'まずはカピバラをお迎えしよう！' };
  if (target.assignedToCafe) {
    return { ok: false, message: 'カフェ出勤中はお昼寝できません。シフトから外してあげよう！' };
  }

  const nextSleep = !target.sleeping;
  store.mutate((s) => {
    const c = s.capybaras.find((x) => x.id === target.id);
    if (!c) return;
    c.sleeping = nextSleep;
    if (nextSleep) {
      c.inBath = false;
      c.expression = 'sleep';
      c.expressionUntil = 0;
    } else {
      c.expression = 'normal';
      c.expressionUntil = 0;
    }
  });

  return {
    ok: true,
    sleeping: nextSleep,
    capyId: target.id,
    message: nextSleep ? `${target.name}はすやすや眠りについた💤` : `${target.name}はぱっちり目を覚ました！`,
  };
}

export function buyFoodItem(foodId, qty = 1) {
  const food = getCatalogItem(FOOD_CATALOG, foodId);
  const totalCost = food.price * qty;
  const state = store.getState();
  if (state.coins < totalCost) {
    return { ok: false, message: `コインが足りません（必要：${totalCost} C）` };
  }
  store.mutate((s) => {
    s.coins -= totalCost;
    s.inventory.foods[food.id] = (s.inventory.foods[food.id] || 0) + qty;
  });
  return { ok: true, message: `${food.emoji}${food.name}を${qty}個購入しました！` };
}

export function buyOrEquipAccessory(accId, capyId) {
  const state = store.getState();
  const acc = getCatalogItem(ACCESSORIES, accId);
  const target = state.capybaras.find((c) => c.id === capyId) || store.getSelectedCapy();
  const owned = state.inventory.accessories.includes(acc.id);

  if (!owned && state.coins < acc.price) {
    return { ok: false, message: `コインが足りません（必要：${acc.price} C）` };
  }

  store.mutate((s) => {
    if (!owned) {
      s.coins -= acc.price;
      s.inventory.accessories.push(acc.id);
    }
    const c = target ? s.capybaras.find((x) => x.id === target.id) : null;
    if (c) {
      c.accessoryId = acc.id;
      c.expression = 'sparkle';
      c.expressionUntil = Date.now() + 2800;
    }
  });

  return {
    ok: true,
    message: owned
      ? `${target ? target.name + 'に' : ''}${acc.emoji}${acc.name}を装備しました！`
      : `${acc.emoji}${acc.name}を購入して装備しました！`,
  };
}

export function buyOrPlaceFurniture(furnitureId) {
  const state = store.getState();
  const item = getCatalogItem(FURNITURE_CATALOG, furnitureId);
  const owned = state.inventory.furniture.includes(item.id);

  if (!owned && state.coins < item.price) {
    return { ok: false, message: `コインが足りません（必要：${item.price} C）` };
  }

  store.mutate((s) => {
    if (!owned) {
      s.coins -= item.price;
      s.inventory.furniture.push(item.id);
    }
    s.homeLayout[item.slot] = item.id;
  });

  return {
    ok: true,
    message: owned
      ? `${item.emoji}${item.name}をおうちに配置しました！`
      : `${item.emoji}${item.name}を購入して配置しました！`,
  };
}

/**
 * 1秒ごとのリアルタイム育成パラメータ更新
 */
export function tickRealTimeCare(dtSeconds) {
  const state = store.getState();
  if (!state.capybaras.length) return;

  const hours = dtSeconds / 3600;
  const d = GAME_BALANCE.decayPerHour;
  const hasLounge = !!state.homeLayout.lounge;

  store.mutate(
    (s) => {
      s.lastTickAt = Date.now();
      for (const c of s.capybaras) {
        const p = getCatalogItem(PERSONALITIES, c.personalityId);
        c.hunger = clamp(c.hunger - d.hunger * hours, 5, 100);
        c.clean = clamp(c.clean - (c.inBath ? -15 : d.clean) * hours, 5, 100);

        if (c.sleeping) {
          const sleepRate = hasLounge ? 34 : 24;
          c.energy = clamp(c.energy + sleepRate * hours, 5, 100);
          if (c.energy >= 99.5) {
            c.energy = 100;
            c.sleeping = false;
          }
        } else if (c.inBath) {
          c.energy = clamp(c.energy + 14 * hours, 5, 100);
        } else {
          c.energy = clamp(c.energy - d.energy * p.energyDecayMul * hours, 5, 100);
        }
      }
    },
    { save: false } // 毎秒の自然減少だけで頻繁にクラウド書き込みしない
  );
}


let lastParkExploreAt = 0;

export function renameCapybara(capyId, newName) {
  const clean = (newName || '').trim().slice(0, 12);
  if (!clean) return { ok: false, message: '名前を入力してください（12文字以内）' };

  const target = store.getState().capybaras.find((c) => c.id === capyId);
  if (!target) return { ok: false, message: 'カピバラが見つかりません。' };

  store.mutate((s) => {
    const c = s.capybaras.find((x) => x.id === capyId);
    if (c) c.name = clean;
  });
  return { ok: true, message: `名前を「${clean}」に変更しました！` };
}

export function explorePark() {
  const state = store.getState();
  const target = store.getSelectedCapy();
  if (!target) return { ok: false, message: 'カピバラをお迎えしてからお宝さがししよう！' };

  const now = Date.now();
  const cooldownMs = 45000;
  const remain = Math.ceil((lastParkExploreAt + cooldownMs - now) / 1000);
  if (remain > 0) {
    return { ok: false, message: `花畑を休ませ中…あと ${remain} 秒でまた探せます🩵` };
  }
  lastParkExploreAt = now;

  const roll = Math.random();
  let rewardText = '';
  let coinsFound = 0;
  let foodFound = null;

  if (roll < 0.45) {
    coinsFound = 55 + Math.floor(Math.random() * 75);
    rewardText = `青いネモフィラの根元できらきらコイン +${coinsFound} C を発見！🪙`;
  } else if (roll < 0.72) {
    foodFound = 'apple';
    rewardText = 'ピクニック広場で蜜入りりんご🍎を1個見つけた！';
  } else if (roll < 0.9) {
    foodFound = 'yuzu_snack';
    rewardText = 'ベンチのそばでゆず蜜ゼリー🍊を1個発見！';
  } else {
    coinsFound = 140;
    foodFound = 'watermelon';
    rewardText = '大当たり！まるごとスイカ🍉と +140 C を見つけた！🎉';
  }

  store.mutate((s) => {
    if (coinsFound > 0) s.coins += coinsFound;
    if (foodFound) s.inventory.foods[foodFound] = (s.inventory.foods[foodFound] || 0) + 1;
    const c = s.capybaras.find((x) => x.id === target.id);
    if (c) {
      c.bond = clamp(c.bond + 5, 0, 100);
      c.exp += 12;
      c.expression = 'sparkle';
      c.expressionUntil = Date.now() + 3600;
    }
  });

  return { ok: true, capyId: target.id, message: `${target.name}が${rewardText}` };
}
