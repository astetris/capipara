import { store } from '../core/state.js?v=2.1.0';
import {
  ACHIEVEMENTS,
  COAT_VARIETIES,
  FOOD_CATALOG,
  GUEST_PROFILES,
} from '../world/catalogData.js?v=2.1.0';

export function getAchievementStatuses(state = store.getState()) {
  const claimedSet = new Set(state.collection.claimedAchievements || []);
  return ACHIEVEMENTS.map((ach) => {
    const unlocked = !!ach.check(state);
    const claimed = claimedSet.has(ach.id);
    return {
      ...ach,
      unlocked,
      claimed,
      claimable: unlocked && !claimed,
    };
  });
}

export function claimAchievement(achId) {
  const state = store.getState();
  const status = getAchievementStatuses(state).find((a) => a.id === achId);
  if (!status || !status.claimable) {
    return { ok: false, message: '受け取れる報酬がありません。' };
  }

  store.mutate((s) => {
    s.coins += status.reward;
    if (!s.collection.claimedAchievements.includes(status.id)) {
      s.collection.claimedAchievements.push(status.id);
    }
  });

  return {
    ok: true,
    reward: status.reward,
    message: `実績「${status.name}」達成報酬 +${status.reward} C を獲得！🎉`,
  };
}

export function getCollectionSummary(state = store.getState()) {
  return {
    coatsCount: state.collection.coats.length,
    coatsTotal: COAT_VARIETIES.length,
    foodsCount: state.collection.foodsFed.length,
    foodsTotal: FOOD_CATALOG.length,
    guestsCount: state.collection.guestsMet.length,
    guestsTotal: GUEST_PROFILES.length,
    claimableCount: getAchievementStatuses(state).filter((a) => a.claimable).length,
  };
}

export function claimInboxItem(itemId) {
  const state = store.getState();
  const target = (state.inbox || []).find((m) => m.id === itemId && !m.claimed);
  if (!target) return { ok: false, message: 'すでに受け取り済みです。' };

  store.mutate((s) => {
    const item = s.inbox.find((m) => m.id === itemId);
    if (!item || item.claimed) return;
    item.claimed = true;
    if (item.coins) s.coins += Number(item.coins) || 0;
    if (item.foodId && item.foodQty) {
      s.inventory.foods[item.foodId] = (s.inventory.foods[item.foodId] || 0) + Number(item.foodQty);
    }
  });

  return {
    ok: true,
    message: `プレゼント「${target.title}」を受け取りました！🎁`,
  };
}

export function getUnclaimedInboxCount(state = store.getState()) {
  return (state.inbox || []).filter((m) => !m.claimed).length;
}
