import { GAME_BALANCE, GAME_META } from '../core/config.js?v=1.8.0';
import { resolveSeasonEvent } from '../core/clock.js?v=1.8.0';
import { sound } from '../core/sound.js?v=1.8.0';
import { getGenderMeta, getStageLabel, store } from '../core/state.js?v=1.8.0';
import {
  ACCESSORIES,
  CAFE_MENUS,
  CAFE_UPGRADES,
  COAT_VARIETIES,
  FOOD_CATALOG,
  FURNITURE_CATALOG,
  GUEST_PROFILES,
  PERSONALITIES,
  getCatalogItem,
} from '../world/catalogData.js?v=1.8.0';
import {
  adoptCapybara,
  brushCapybara,
  buyFoodItem,
  buyOrEquipAccessory,
  buyOrPlaceFurniture,
  feedCapybara,
  renameCapybara,
  toggleSleep,
} from '../gameplay/care.js?v=1.8.0';
import { cafeSim, getUpgradeCost } from '../gameplay/cafeSim.js?v=1.8.0';
import {
  claimAchievement,
  claimInboxItem,
  getAchievementStatuses,
  getCollectionSummary,
} from '../gameplay/collection.js?v=1.8.0';
import {
  getCurrentUser,
  isAdminUser,
  linkAppleProvider,
  linkGoogleProvider,
  logout,
  unlinkProvider,
} from '../firebase/auth.js?v=1.8.0';
import { getFirebaseContext, isCloudMode } from '../firebase/client.js?v=1.8.0';
import {
  exportTransferCode,
  fetchPublicCafes,
  importTransferCode,
  likePublicCafe,
  resetUserSave,
} from '../firebase/firestore.js?v=1.8.0';
import { presenceManager } from '../firebase/presence.js?v=1.8.0';
import { syncManager } from '../firebase/sync.js?v=1.8.0';
import { closeModal, escHtml, openModal, showToast } from './modal.js?v=1.8.0';
import { getInstallState, triggerPwaInstall } from './pwaInstall.js?v=1.8.0';

export function openShopModal(defaultTab = 'adopt', callbacks = {}) {
  let activeTab = defaultTab;

  const render = () => {
    const state = store.getState();
    const isFirstAdopt = state.capybaras.length === 0;

    let inner = `
      <div class="row-between" style="margin-bottom:10px;">
        <span style="font-size:12px;color:var(--brown-mid);font-weight:700;">
          ${isFirstAdopt ? '🍊 まずは最初のカピバラをお迎えしよう！' : 'お迎え・エサ・限定グッズの着せ替え＆模様替え'}
        </span>
        <span class="price-tag">所持：🪙 ${Math.floor(state.coins).toLocaleString()} C</span>
      </div>
      <div class="tab-row">
        <button class="tab-chip ${activeTab === 'adopt' ? 'active' : ''}" data-shop-tab="adopt">🐹 お迎え (${state.capybaras.length}/${GAME_BALANCE.maxCapybaras})</button>
        <button class="tab-chip ${activeTab === 'food' ? 'active' : ''}" data-shop-tab="food">🥬 エサ</button>
        <button class="tab-chip ${activeTab === 'acc' ? 'active' : ''}" data-shop-tab="acc">🍊 頭アクセ</button>
        <button class="tab-chip ${activeTab === 'furn' ? 'active' : ''}" data-shop-tab="furn">🛋️ 家具・もようがえ</button>
      </div>
    `;

    if (activeTab === 'adopt') {
      const personalityOpts = PERSONALITIES.map(
        (p) => `<option value="${p.id}">${escHtml(p.name)} — ${escHtml(p.desc)}</option>`
      ).join('');

      inner += `
        <div class="section-box">
          <h3>お迎えする子の名前・性別・性格</h3>
          <div style="display:grid;gap:8px;">
            <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
              <input id="adopt-name-input" class="form-input" maxlength="12" placeholder="名前を入力（例：ゆずまる）" value="${isFirstAdopt ? 'ゆずまる' : ''}" />
              <select id="adopt-gender-select" style="width:auto;min-width:118px;">
                <option value="random">性別：おまかせ</option>
                <option value="male">♂ オス</option>
                <option value="female">♀ メス</option>
              </select>
            </div>
            <select id="adopt-personality-select">${personalityOpts}</select>
          </div>
        </div>
        <div class="card-grid">
          ${COAT_VARIETIES.map((c) => {
            const isBreedOnly = !!c.breedOnly;
            const canBuy = !isBreedOnly && state.coins >= c.price && state.capybaras.length < GAME_BALANCE.maxCapybaras;
            return `
              <div class="item-card" style="${isBreedOnly ? 'background:#FFF5FA;' : ''}">
                <div class="item-card-head">
                  <span style="display:inline-flex;align-items:center;gap:6px;">
                    <span style="width:22px;height:22px;border-radius:50%;background:${c.bodyHex};border:2px solid ${c.snoutHex};display:inline-block;"></span>
                    <span class="mini-tag">${escHtml(c.rarity)}</span>
                  </span>
                  <span class="price-tag">${isBreedOnly ? '非売品' : c.price.toLocaleString() + ' C'}</span>
                </div>
                <h4>${escHtml(c.name)}</h4>
                <p>${escHtml(c.desc)}</p>
                ${
                  isBreedOnly
                    ? `<button class="clay-btn btn-secondary sm" disabled>💕 交配で誕生</button>`
                    : `<button class="clay-btn btn-primary sm" data-adopt-coat="${c.id}" ${canBuy ? '' : 'disabled'}>お迎えする</button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'food') {
      inner += `
        <div class="card-grid">
          ${FOOD_CATALOG.map((f) => {
            const owned = state.inventory.foods[f.id] || 0;
            return `
              <div class="item-card">
                <div class="item-card-head">
                  <span class="item-emoji">${f.emoji}</span>
                  <span class="price-tag">${f.price} C</span>
                </div>
                <h4>${escHtml(f.name)}</h4>
                <p>${escHtml(f.desc)}<br><b>所持：${owned}個</b> / おなか+${f.hunger} げんき+${f.energy}</p>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                  <button class="clay-btn btn-primary sm" data-buy-food="${f.id}" data-qty="1" ${state.coins < f.price ? 'disabled' : ''}>1個買う</button>
                  <button class="clay-btn btn-accent sm" data-buy-food="${f.id}" data-qty="5" ${state.coins < f.price * 5 ? 'disabled' : ''}>5個買う</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'acc') {
      const sel = store.getSelectedCapy();
      inner += `
        <p style="font-size:12px;color:var(--brown-mid);margin:0 0 10px;">
          装備対象：<b>${sel ? escHtml(sel.name) : 'カピバラ未選択'}</b>
        </p>
        <div class="card-grid">
          ${ACCESSORIES.map((a) => {
            const owned = state.inventory.accessories.includes(a.id);
            const equipped = sel && sel.accessoryId === a.id;
            const lockedReward = a.rewardOnly && !owned;
            return `
              <div class="item-card">
                <div class="item-card-head">
                  <span class="item-emoji">${a.emoji}</span>
                  <span class="price-tag">${owned ? '所持済' : lockedReward ? '限定報酬' : a.price + ' C'}</span>
                </div>
                <h4>${escHtml(a.name)}</h4>
                <p>${escHtml(a.desc)}</p>
                ${
                  lockedReward
                    ? `<button class="clay-btn btn-secondary sm" disabled>🪮 触れ合い報酬</button>`
                    : `<button class="clay-btn ${equipped ? 'btn-secondary' : 'btn-primary'} sm" data-acc-id="${a.id}" ${!owned && state.coins < a.price ? 'disabled' : ''}>
                        ${equipped ? '装備中 ✓' : owned ? '装備する' : '購入して装備'}
                      </button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'furn') {
      const slotNames = { bath: 'お風呂枠', lounge: 'くつろぎ枠', decor: 'かざり枠' };
      inner += `
        <div class="card-grid">
          ${FURNITURE_CATALOG.map((f) => {
            const owned = state.inventory.furniture.includes(f.id);
            const placed = state.homeLayout[f.slot] === f.id;
            const lockedReward = f.rewardOnly && !owned;
            return `
              <div class="item-card">
                <div class="item-card-head">
                  <span class="item-emoji">${f.emoji}</span>
                  <span class="mini-tag">${slotNames[f.slot] || ''}</span>
                </div>
                <h4>${escHtml(f.name)}</h4>
                <p>${escHtml(f.desc)}<br><b>${owned ? '所持済' : lockedReward ? 'ミニゲーム限定報酬' : f.price.toLocaleString() + ' C'}</b></p>
                ${
                  lockedReward
                    ? `<button class="clay-btn btn-secondary sm" disabled>🪮 触れ合い報酬</button>`
                    : `<button class="clay-btn ${placed ? 'btn-secondary' : 'btn-accent'} sm" data-furn-id="${f.id}" ${!owned && state.coins < f.price ? 'disabled' : ''}>
                        ${placed ? '配置中 ✓' : owned ? 'お部屋に置く' : '購入して置く'}
                      </button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    openModal('🛒 パラダイスショップ', inner, (body) => {
      body.querySelectorAll('[data-shop-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.playPop();
          activeTab = btn.dataset.shopTab;
          render();
        });
      });

      body.querySelectorAll('[data-adopt-coat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nameInput = body.querySelector('#adopt-name-input')?.value || '';
          const persId = body.querySelector('#adopt-personality-select')?.value || 'chill';
          const genVal = body.querySelector('#adopt-gender-select')?.value || 'random';
          const res = adoptCapybara({
            name: nameInput || 'ゆずまる',
            coatId: btn.dataset.adoptCoat,
            personalityId: persId,
            gender: genVal === 'random' ? null : genVal,
          });
          showToast(res.message);
          if (res.ok) {
            sound.playFanfare();
            closeModal();
            callbacks.onAdopted?.(res.capy);
          }
        });
      });

      body.querySelectorAll('[data-buy-food]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = buyFoodItem(btn.dataset.buyFood, Number(btn.dataset.qty || 1));
          showToast(res.message);
          if (res.ok) {
            sound.playCoin();
            render();
          }
        });
      });

      body.querySelectorAll('[data-acc-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = buyOrEquipAccessory(btn.dataset.accId);
          showToast(res.message);
          if (res.ok) {
            sound.playPop();
            render();
          }
        });
      });

      body.querySelectorAll('[data-furn-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = buyOrPlaceFurniture(btn.dataset.furnId);
          showToast(res.message);
          if (res.ok) {
            sound.playPop();
            render();
          }
        });
      });
    });
  };

  render();
}

export function openFeedModal(onFed) {
  const state = store.getState();
  const sel = store.getSelectedCapy();
  if (!sel) {
    showToast('まずはショップでカピバラをお迎えしよう！');
    openShopModal('adopt');
    return;
  }

  const html = `
    <p style="margin:0 0 10px;font-size:13px;color:var(--brown-mid);">
      <b>${escHtml(sel.name)}</b> にあげるエサを選ぼう！（果樹園ミニゲームでも収穫できます🍊）
    </p>
    <div class="card-grid">
      ${FOOD_CATALOG.map((f) => {
        const qty = state.inventory.foods[f.id] || 0;
        return `
          <div class="item-card">
            <div class="item-card-head">
              <span class="item-emoji">${f.emoji}</span>
              <span class="mini-tag">残り ${qty} 個</span>
            </div>
            <h4>${escHtml(f.name)}</h4>
            <p>おなか +${f.hunger} / げんき +${f.energy} / なつき +${f.bond}</p>
            ${
              qty > 0
                ? `<button class="clay-btn btn-primary sm" data-feed-id="${f.id}">あげる</button>`
                : `<button class="clay-btn btn-secondary sm" data-go-shop-food="1">ショップで買う</button>`
            }
          </div>
        `;
      }).join('')}
    </div>
  `;

  openModal('🥬 エサをあげる', html, (body) => {
    body.querySelectorAll('[data-feed-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = feedCapybara(sel.id, btn.dataset.feedId);
        showToast(res.message);
        if (res.ok) {
          sound.playEat();
          closeModal();
          onFed?.(res);
        }
      });
    });
    body.querySelectorAll('[data-go-shop-food]').forEach((btn) => {
      btn.addEventListener('click', () => openShopModal('food'));
    });
  });
}

export function openShiftModal() {
  const render = () => {
    const state = store.getState();
    const html = `
      <div class="section-box">
        <div class="row-between">
          <div>
            <strong>店名：${escHtml(state.cafe.name)}</strong>
            <div style="font-size:11px;color:var(--brown-mid);">出勤中の子はお客さんから購入（お迎え）提案を受けることも！</div>
          </div>
          <button id="btn-rename-cafe-inline" class="clay-btn btn-secondary sm">店名変更</button>
        </div>
      </div>
      ${
        state.capybaras.length === 0
          ? `<p style="text-align:center;color:var(--brown-mid);">まだカピバラがいません。ショップでお迎えしよう！</p>`
          : `<div style="display:flex;flex-direction:column;gap:8px;">
              ${state.capybaras
                .map((c) => {
                  const pers = getCatalogItem(PERSONALITIES, c.personalityId);
                  const gm = getGenderMeta(c.gender);
                  return `
                    <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;">
                      <div>
                        <h4 style="margin-bottom:2px;">
                          ${escHtml(c.name)}
                          <span class="gender-pill" style="background:${gm.bg};color:${gm.color};">${gm.symbol}</span>
                          <span class="mini-tag">${getStageLabel(c.stage)}</span>
                        </h4>
                        <p style="margin:0;">性格：${escHtml(pers.name)} / げんき ${Math.round(c.energy)} / なつき ${Math.round(c.bond)}</p>
                      </div>
                      <button class="clay-btn ${c.assignedToCafe ? 'btn-secondary' : 'btn-primary'} sm" data-shift-id="${c.id}">
                        ${c.assignedToCafe ? 'おうちへ戻す🏠' : 'カフェへ出勤☕'}
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>`
      }
    `;

    openModal('📋 カフェ出勤シフト管理', html, (body) => {
      body.querySelector('#btn-rename-cafe-inline')?.addEventListener('click', () => {
        const next = prompt('新しいカフェの店名（16文字以内）:', state.cafe.name);
        if (next !== null) {
          const res = cafeSim.renameCafe(next);
          showToast(res.message);
          if (res.ok) render();
        }
      });

      body.querySelectorAll('[data-shift-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = cafeSim.toggleCapyShift(btn.dataset.shiftId);
          showToast(res.message);
          if (res.ok) {
            sound.playPop();
            render();
          }
        });
      });
    });
  };
  render();
}

export function openMenuModal() {
  const render = () => {
    const state = store.getState();
    const html = `
      <div class="row-between" style="margin-bottom:10px;">
        <span style="font-size:12px;color:var(--brown-mid);">メニューを増やすほど高単価＆高評価に！</span>
        <span class="price-tag">所持：🪙 ${Math.floor(state.coins).toLocaleString()} C</span>
      </div>
      <div class="card-grid">
        ${CAFE_MENUS.map((m) => {
          const unlocked = state.cafe.unlockedMenus.includes(m.id);
          return `
            <div class="item-card">
              <div class="item-card-head">
                <span class="item-emoji">${m.emoji}</span>
                <span class="price-tag">売価 ${m.sellPrice} C</span>
              </div>
              <h4>${escHtml(m.name)}</h4>
              <p>${escHtml(m.desc)}</p>
              <button class="clay-btn ${unlocked ? 'btn-secondary' : 'btn-primary'} sm" data-unlock-menu="${m.id}" ${unlocked || state.coins < m.unlockCost ? 'disabled' : ''}>
                ${unlocked ? '提供中 ✓' : `開発する (${m.unlockCost.toLocaleString()} C)`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;

    openModal('📖 カフェメニュー開発', html, (body) => {
      body.querySelectorAll('[data-unlock-menu]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = cafeSim.unlockMenu(btn.dataset.unlockMenu);
          showToast(res.message);
          if (res.ok) {
            sound.playFanfare();
            render();
          }
        });
      });
    });
  };
  render();
}

export function openUpgradeModal() {
  const render = () => {
    const state = store.getState();
    const html = `
      <div class="row-between" style="margin-bottom:10px;">
        <span style="font-size:12px;color:var(--brown-mid);">設備投資すると3Dカフェの見た目も豪華になります✨</span>
        <span class="price-tag">所持：🪙 ${Math.floor(state.coins).toLocaleString()} C</span>
      </div>
      <div class="card-grid">
        ${CAFE_UPGRADES.map((u) => {
          const lv = state.cafe.upgrades[u.id] || 0;
          const isMax = lv >= u.maxLevel;
          const cost = getUpgradeCost(u, lv);
          return `
            <div class="item-card">
              <div class="item-card-head">
                <span class="item-emoji">${u.emoji}</span>
                <span class="mini-tag">Lv.${lv} / ${u.maxLevel}</span>
              </div>
              <h4>${escHtml(u.name)}</h4>
              <p>${escHtml(u.desc)}</p>
              <button class="clay-btn ${isMax ? 'btn-secondary' : 'btn-accent'} sm" data-buy-upg="${u.id}" ${isMax || state.coins < cost ? 'disabled' : ''}>
                ${isMax ? 'MAX強化済 ✓' : `強化 (${cost.toLocaleString()} C)`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;

    openModal('✨ カフェ設備＆アルバイト雇用', html, (body) => {
      body.querySelectorAll('[data-buy-upg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = cafeSim.buyUpgrade(btn.dataset.buyUpg);
          showToast(res.message);
          if (res.ok) {
            sound.playFanfare();
            render();
          }
        });
      });
    });
  };
  render();
}

export async function openVisitCafesModal({ onOpenTrade } = {}) {
  openModal('🌐 みんなのカフェ訪問＆ランキング', '<p style="text-align:center;">カフェ一覧を読み込み中...</p>');
  const cafes = await fetchPublicCafes(20);
  const me = getCurrentUser();

  const html = `
    <div class="row-between" style="margin-bottom:10px;">
      <span style="font-size:12px;color:var(--brown-mid);">いいね！でお土産コイン獲得🎁</span>
      <button id="btn-visit-to-trade" class="clay-btn btn-accent sm">🔄 オンライン交換所へ</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${cafes
        .map((c, idx) => {
          const isMe = me && c.uid === me.uid;
          return `
            <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;">
              <div>
                <h4 style="margin-bottom:2px;">#${idx + 1} ${escHtml(c.cafeName)} ${isMe ? '<span class="mini-tag">あなた</span>' : ''}</h4>
                <p style="margin:0;">
                  オーナー：${escHtml(c.ownerName)} / ★${Number(c.rating || 1).toFixed(1)} / カピバラ ${c.capyCount || 0}匹 / 🧡 ${c.likes || 0}
                </p>
              </div>
              <button class="clay-btn ${isMe ? 'btn-secondary' : 'btn-primary'} sm" data-like-cafe="${escHtml(c.uid)}" ${isMe ? 'disabled' : ''}>
                ${isMe ? 'マイカフェ' : '遊びに行く 🧡'}
              </button>
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  openModal('🌐 みんなのカフェ訪問＆ランキング', html, (body) => {
    body.querySelector('#btn-visit-to-trade')?.addEventListener('click', () => {
      onOpenTrade?.();
    });
    body.querySelectorAll('[data-like-cafe]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await likePublicCafe(btn.dataset.likeCafe, me?.uid);
        showToast(res.message);
        if (res.ok) {
          sound.playCoin();
          store.mutate((s) => {
            s.coins += res.rewardCoins;
          });
          openVisitCafesModal({ onOpenTrade });
        }
      });
    });
  });
}

export function openCollectionModal() {
  let tab = 'ach';

  const render = () => {
    const state = store.getState();
    const sum = getCollectionSummary(state);
    const achs = getAchievementStatuses(state);

    let bodyHtml = `
      <div class="tab-row">
        <button class="tab-chip ${tab === 'ach' ? 'active' : ''}" data-col-tab="ach">🏆 実績 (${achs.filter((a) => a.unlocked).length}/${achs.length})</button>
        <button class="tab-chip ${tab === 'coats' ? 'active' : ''}" data-col-tab="coats">🐹 毛色図鑑 (${sum.coatsCount}/${sum.coatsTotal})</button>
        <button class="tab-chip ${tab === 'guests' ? 'active' : ''}" data-col-tab="guests">☕ お客さん (${sum.guestsCount}/${sum.guestsTotal})</button>
        <button class="tab-chip ${tab === 'foods' ? 'active' : ''}" data-col-tab="foods">🥬 グルメ (${sum.foodsCount}/${sum.foodsTotal})</button>
      </div>
    `;

    if (tab === 'ach') {
      bodyHtml += `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${achs
            .map(
              (a) => `
              <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;">
                <div>
                  <h4 style="margin-bottom:2px;">${a.emoji} ${escHtml(a.name)}</h4>
                  <p style="margin:0;">${escHtml(a.desc)}（報酬：🪙 ${a.reward} C）</p>
                </div>
                ${
                  a.claimable
                    ? `<button class="clay-btn btn-primary sm" data-claim-ach="${a.id}">受け取る</button>`
                    : `<span class="mini-tag">${a.claimed ? '受取済 ✓' : '未達成'}</span>`
                }
              </div>
            `
            )
            .join('')}
        </div>
      `;
    } else if (tab === 'coats') {
      bodyHtml += `<div class="card-grid">${COAT_VARIETIES.map((c) => {
        const seen = state.collection.coats.includes(c.id);
        return `
          <div class="item-card" style="opacity:${seen ? 1 : 0.6};">
            <div class="item-card-head">
              <span style="width:22px;height:22px;border-radius:50%;background:${seen ? c.bodyHex : '#CFC5B8'};display:inline-block;"></span>
              <span class="mini-tag">${seen ? escHtml(c.rarity) : c.breedOnly ? '交配限定' : '???'}</span>
            </div>
            <h4>${seen ? escHtml(c.name) : '未発見の毛色'}</h4>
            <p>${seen ? escHtml(c.desc) : c.breedOnly ? '♂♀の交配で稀に誕生します。' : 'ショップでお迎えすると登録されます。'}</p>
          </div>
        `;
      }).join('')}</div>`;
    } else if (tab === 'guests') {
      bodyHtml += `<div class="card-grid">${GUEST_PROFILES.map((g) => {
        const seen = state.collection.guestsMet.includes(g.id);
        return `
          <div class="item-card" style="opacity:${seen ? 1 : 0.55};">
            <div class="item-card-head"><span class="item-emoji">${seen ? g.emoji : '❓'}</span><span class="mini-tag">チップ ×${g.tipRate}</span></div>
            <h4>${seen ? escHtml(g.name) : '未出会いのお客さん'}</h4>
            <p>${seen ? `「${escHtml(g.quote)}」` : 'カフェを営業すると遊びに来ます。'}</p>
          </div>
        `;
      }).join('')}</div>`;
    } else {
      bodyHtml += `<div class="card-grid">${FOOD_CATALOG.map((f) => {
        const seen = state.collection.foodsFed.includes(f.id);
        return `
          <div class="item-card" style="opacity:${seen ? 1 : 0.55};">
            <div class="item-card-head"><span class="item-emoji">${seen ? f.emoji : '❓'}</span></div>
            <h4>${seen ? escHtml(f.name) : '未実食'}</h4>
            <p>${seen ? escHtml(f.desc) : 'カピバラにあげると登録されます。'}</p>
          </div>
        `;
      }).join('')}</div>`;
    }

    openModal('📘 カピバラ図鑑・実績', bodyHtml, (body) => {
      body.querySelectorAll('[data-col-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          tab = btn.dataset.colTab;
          render();
        });
      });
      body.querySelectorAll('[data-claim-ach]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = claimAchievement(btn.dataset.claimAch);
          showToast(res.message);
          if (res.ok) {
            sound.playFanfare();
            render();
          }
        });
      });
    });
  };
  render();
}

export function openInboxModal() {
  const render = () => {
    const state = store.getState();
    const cfg = store.getGlobalConfig();
    const season = resolveSeasonEvent(cfg.seasonEvent);
    const items = state.inbox || [];

    const html = `
      <div class="section-box">
        <h3>${escHtml(season.badge)} ${escHtml(season.name)}</h3>
        <p style="margin:0;font-size:12px;color:var(--brown-mid);">
          ${escHtml(season.bonusText)}<br>
          現在倍率：カフェ売上 <b>×${cfg.salesMultiplier || 1}</b> / なつき成長 <b>×${cfg.bondMultiplier || 1}</b>
        </p>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${
          items.length === 0
            ? '<p style="text-align:center;color:var(--brown-mid);">プレゼントはまだありません。</p>'
            : items
                .map((m) => {
                  const foodInfo = m.foodId ? getCatalogItem(FOOD_CATALOG, m.foodId) : null;
                  const rewardTxt = [
                    m.coins ? `🪙 ${m.coins} C` : '',
                    foodInfo && m.foodQty ? `${foodInfo.emoji}${foodInfo.name}×${m.foodQty}` : '',
                  ]
                    .filter(Boolean)
                    .join(' / ');
                  return `
                    <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;">
                      <div>
                        <h4 style="margin-bottom:2px;">🎁 ${escHtml(m.title)}</h4>
                        <p style="margin:0;">${escHtml(m.message)}${rewardTxt ? `<br><b>${rewardTxt}</b>` : ''}</p>
                      </div>
                      ${
                        m.claimed
                          ? '<span class="mini-tag">受取済</span>'
                          : `<button class="clay-btn btn-primary sm" data-claim-inbox="${escHtml(m.id)}">受け取る</button>`
                      }
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    `;

    openModal('🎁 プレゼント＆季節イベント', html, (body) => {
      body.querySelectorAll('[data-claim-inbox]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = claimInboxItem(btn.dataset.claimInbox);
          showToast(res.message);
          if (res.ok) {
            sound.playFanfare();
            render();
          }
        });
      });
    });
  };
  render();
}

export function openAccountModal({ onLoggedOut, onResetDone, onQualityChange, onTimeOverrideChange, onOpenAdmin }) {
  let resetStep = 0;

  const render = () => {
    const user = getCurrentUser();
    const state = store.getState();
    const fbCtx = getFirebaseContext();
    const providers = user?.providers || [];
    const hasGoogle = providers.includes('google.com');
    const hasApple = providers.includes('apple.com');

    const html = `
      <div class="section-box">
        <h3>${GAME_META.title}（${GAME_META.shortTitle}）v${GAME_META.version}</h3>
        <p style="margin:0;font-size:12px;color:var(--brown-mid);">
          接続モード：<b>${escHtml(fbCtx.statusText)}</b><br>
          ユーザーID：<code style="font-size:11px;">${escHtml(user?.uid || '未ログイン')}</code><br>
          連携済：${providers.length ? escHtml(providers.join(', ')) : 'ゲスト（未連携）'}
        </p>
      </div>

      <div class="section-box">
        <h3>プロフィール＆お店の名前</h3>
        <div style="display:grid;gap:8px;">
          <div style="display:flex;gap:8px;">
            <input id="acc-player-name" class="form-input" maxlength="12" value="${escHtml(state.playerName)}" placeholder="オーナー名" />
            <button id="btn-save-names" class="clay-btn btn-primary sm">保存</button>
          </div>
          <input id="acc-cafe-name" class="form-input" maxlength="16" value="${escHtml(state.cafe.name)}" placeholder="カフェ店名" />
        </div>
      </div>

      <div class="section-box">
        <h3>Google / Apple アカウント連携＆解除</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${
            hasGoogle
              ? `<button id="btn-unlink-google" class="clay-btn btn-secondary sm">Google連携を解除</button>`
              : `<button id="btn-link-google" class="clay-btn btn-google sm">G Googleアカウントを連携</button>`
          }
          ${
            hasApple
              ? `<button id="btn-unlink-apple" class="clay-btn btn-secondary sm">Apple連携を解除</button>`
              : `<button id="btn-link-apple" class="clay-btn btn-apple sm"> Appleアカウントを連携</button>`
          }
        </div>
      </div>

      <div class="section-box">
        <h3>グラフィック＆時間帯プレビュー設定</h3>
        <div style="display:grid;gap:8px;">
          <label class="row-between" style="font-size:13px;font-weight:700;">
            <span>高画質影＆高解像度レンダリング</span>
            <input type="checkbox" id="chk-high-quality" ${state.settings.highQuality ? 'checked' : ''} />
          </label>
          <div class="row-between" style="font-size:13px;font-weight:700;">
            <span>時間帯ライティング</span>
            <select id="sel-time-override" style="width:auto;min-width:165px;">
              <option value="auto" ${state.settings.timeOverride === null ? 'selected' : ''}>現実の時計に連動</option>
              <option value="7" ${state.settings.timeOverride === 7 ? 'selected' : ''}>🌅 あさ（07:00）固定</option>
              <option value="12" ${state.settings.timeOverride === 12 ? 'selected' : ''}>☀️ ひる（12:00）固定</option>
              <option value="17.5" ${state.settings.timeOverride === 17.5 ? 'selected' : ''}>🌇 ゆうがた（17:30）固定</option>
              <option value="22" ${state.settings.timeOverride === 22 ? 'selected' : ''}>🌙 よる（22:00）固定</option>
            </select>
          </div>
        </div>
      </div>

      <div class="section-box">
        <h3>📲 アプリインストール（ホーム画面追加）</h3>
        <button id="btn-acc-pwa-install" class="clay-btn btn-primary sm" ${getInstallState().installed ? 'disabled' : ''}>
          ${escHtml(getInstallState().label)}
        </button>
      </div>

      <div class="section-box">
        <h3>セーブ管理・引き継ぎ・ログアウト</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button id="btn-force-save" class="clay-btn btn-accent sm">☁️ 今すぐ同期保存</button>
          <button id="btn-export-code" class="clay-btn btn-secondary sm">📋 引継ぎコード発行</button>
          <button id="btn-import-code" class="clay-btn btn-secondary sm">📥 引継ぎコード読込</button>
          <button id="btn-logout-now" class="clay-btn btn-secondary sm">🚪 ログアウト</button>
          ${isAdminUser() ? `<button id="btn-go-admin-modal" class="clay-btn btn-primary sm">⚙️ 管理者ページへ</button>` : ''}
        </div>
      </div>

      <div class="section-box" style="border-color:rgba(217,91,77,0.4);background:#FFF1EF;">
        <h3 style="color:#B43C2E;">データ初期化（2段階確認）</h3>
        ${
          resetStep === 0
            ? `<button id="btn-reset-step1" class="clay-btn btn-danger sm">セーブデータを最初からやり直す</button>`
            : `<p style="font-size:12px;color:#9B2E22;margin:0 0 8px;">本当にすべてのデータを削除しますか？この操作は取り消せません。</p>
              <div style="display:flex;gap:8px;">
                <button id="btn-reset-step2" class="clay-btn btn-danger sm">本当に初期化する（最終確認）</button>
                <button id="btn-reset-cancel" class="clay-btn btn-secondary sm">やめる</button>
              </div>`
        }
      </div>
    `;

    openModal('👤 アカウント＆設定', html, (body) => {
      body.querySelector('#btn-save-names')?.addEventListener('click', () => {
        const pn = (body.querySelector('#acc-player-name')?.value || '').trim().slice(0, 12) || 'オーナー';
        const cn = (body.querySelector('#acc-cafe-name')?.value || '').trim().slice(0, 16) || GAME_META.defaultCafeName;
        store.mutate((s) => {
          s.playerName = pn;
          s.cafe.name = cn;
        });
        showToast('プロフィールと店名を保存しました！');
      });

      body.querySelector('#btn-link-google')?.addEventListener('click', async () => {
        const res = await linkGoogleProvider();
        showToast(res.message);
        if (res.ok) render();
      });
      body.querySelector('#btn-unlink-google')?.addEventListener('click', async () => {
        const res = await unlinkProvider('google.com');
        showToast(res.message);
        if (res.ok) render();
      });
      body.querySelector('#btn-link-apple')?.addEventListener('click', async () => {
        const res = await linkAppleProvider();
        showToast(res.message, 4000);
        if (res.ok) render();
      });
      body.querySelector('#btn-unlink-apple')?.addEventListener('click', async () => {
        const res = await unlinkProvider('apple.com');
        showToast(res.message);
        if (res.ok) render();
      });

      body.querySelector('#chk-high-quality')?.addEventListener('change', (e) => {
        const checked = e.target.checked;
        store.mutate((s) => {
          s.settings.highQuality = checked;
        });
        onQualityChange?.(checked);
      });

      body.querySelector('#sel-time-override')?.addEventListener('change', (e) => {
        const val = e.target.value === 'auto' ? null : Number(e.target.value);
        store.mutate((s) => {
          s.settings.timeOverride = val;
        });
        onTimeOverrideChange?.(val);
      });

      body.querySelector('#btn-acc-pwa-install')?.addEventListener('click', async () => {
        await triggerPwaInstall();
      });

      body.querySelector('#btn-force-save')?.addEventListener('click', async () => {
        const ok = await syncManager.forceSaveNow();
        showToast(ok ? (isCloudMode() ? 'Firestoreへ保存しました☁️' : 'セーブを保存しました💾') : '保存できませんでした');
      });

      body.querySelector('#btn-export-code')?.addEventListener('click', async () => {
        const code = exportTransferCode(store.getState());
        try {
          await navigator.clipboard.writeText(code);
          showToast('引き継ぎコードをクリップボードにコピーしました！');
        } catch {
          prompt('以下の引き継ぎコードをコピーして保管してください:', code);
        }
      });

      body.querySelector('#btn-import-code')?.addEventListener('click', async () => {
        const raw = prompt('引き継ぎコード（CAPIPARA1:...）を貼り付けてください:');
        if (!raw) return;
        try {
          const parsed = importTransferCode(raw);
          store.loadState(parsed);
          await syncManager.forceSaveNow();
          showToast('引き継ぎデータを復元しました！🎉');
          closeModal();
        } catch (err) {
          showToast(err.message || 'コードの読み込みに失敗しました。');
        }
      });

      body.querySelector('#btn-logout-now')?.addEventListener('click', async () => {
        await syncManager.forceSaveNow();
        presenceManager.stop();
        syncManager.stop();
        await logout();
        closeModal();
        onLoggedOut?.();
      });

      body.querySelector('#btn-go-admin-modal')?.addEventListener('click', () => {
        closeModal();
        onOpenAdmin?.();
      });

      body.querySelector('#btn-reset-step1')?.addEventListener('click', () => {
        resetStep = 1;
        render();
      });
      body.querySelector('#btn-reset-cancel')?.addEventListener('click', () => {
        resetStep = 0;
        render();
      });
      body.querySelector('#btn-reset-step2')?.addEventListener('click', async () => {
        if (!user) return;
        const fresh = await resetUserSave(user.uid, state.playerName, {
          email: user.email,
          providers: user.providers,
        });
        store.loadState(fresh);
        showToast('セーブデータを初期化しました。最初のお迎えからスタートします！');
        closeModal();
        onResetDone?.();
      });
    });
  };

  render();
}

export function openCapyDetailModal({ onBrushed, onOpenBreed } = {}) {
  const render = () => {
    const capy = store.getSelectedCapy();
    if (!capy) {
      openShopModal('adopt');
      return;
    }

    const coat = getCatalogItem(COAT_VARIETIES, capy.coatId);
    const pers = getCatalogItem(PERSONALITIES, capy.personalityId);
    const acc = getCatalogItem(ACCESSORIES, capy.accessoryId || 'none');
    const gm = getGenderMeta(capy.gender);

    const th = GAME_BALANCE.stageThresholds;
    let nextLabel = '最高ステージ到達！';
    let expPct = 100;
    if (capy.stage === 'baby') {
      nextLabel = `次の成長（ヤング）まで あと ${Math.max(0, th.young - capy.exp)} EXP`;
      expPct = Math.min(100, Math.round((capy.exp / th.young) * 100));
    } else if (capy.stage === 'young') {
      nextLabel = `次の成長（おとな）まで あと ${Math.max(0, th.adult - capy.exp)} EXP`;
      expPct = Math.min(100, Math.round(((capy.exp - th.young) / (th.adult - th.young)) * 100));
    } else if (capy.stage === 'adult') {
      nextLabel = `次の成長（看板マスター）まで あと ${Math.max(0, th.master - capy.exp)} EXP`;
      expPct = Math.min(100, Math.round(((capy.exp - th.adult) / (th.master - th.adult)) * 100));
    }

    const lineage = capy.parents
      ? `パパ：${escHtml(capy.parents.fatherName)} × ママ：${escHtml(capy.parents.motherName)}`
      : capy.originalOwner
      ? `出身オーナー：${escHtml(capy.originalOwner)}`
      : '第1世代（ショップお迎え）';

    const html = `
      <div class="section-box">
        <div class="row-between" style="margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="width:28px;height:28px;border-radius:50%;background:${coat.bodyHex};border:3px solid ${coat.snoutHex};display:inline-block;"></span>
            <strong style="font-size:16px;">${escHtml(capy.name)}</strong>
            <span class="gender-pill" style="background:${gm.bg};color:${gm.color};">${gm.symbol} ${gm.label}</span>
            <span class="mini-tag">${getStageLabel(capy.stage)}</span>
          </div>
          <span class="mini-tag">第${capy.generation || 1}世代</span>
        </div>
        <p style="margin:0 0 8px;font-size:12px;color:var(--brown-mid);line-height:1.55;">
          毛色：<b>${escHtml(coat.name)}</b> / 性格：<b>${escHtml(pers.name)}</b><br>
          血統：${lineage}<br>
          頭アクセ：${acc.emoji} ${escHtml(acc.name)} / 累計EXP：<b>${Math.floor(capy.exp)}</b>
        </p>
        <div class="stat-track" style="height:10px;margin-bottom:4px;">
          <div class="stat-fill bond" style="width:${expPct}%;"></div>
        </div>
        <div style="font-size:11px;color:var(--brown-soft);font-weight:700;">${nextLabel}</div>
      </div>

      <div class="section-box">
        <h3>✏️ 名前を変更する</h3>
        <div style="display:flex;gap:8px;">
          <input id="detail-rename-input" class="form-input" maxlength="12" value="${escHtml(capy.name)}" />
          <button id="btn-detail-rename" class="clay-btn btn-primary sm">変更</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-detail-brush" class="clay-btn btn-accent">🪮 ブラッシング</button>
        <button id="btn-detail-sleep" class="clay-btn btn-secondary">${capy.sleeping ? '☀️ 起こす' : '💤 お昼寝させる'}</button>
        <button id="btn-detail-acc" class="clay-btn btn-secondary">🍊 頭アクセ着せ替え</button>
        <button id="btn-detail-breed" class="clay-btn btn-primary">💕 交配ルームへ</button>
        <button id="btn-detail-shift" class="clay-btn btn-primary" style="grid-column:1 / -1;">
          ${capy.assignedToCafe ? '🏠 おうちへ帰らせる' : '☕ カフェへ出勤させる'}
        </button>
      </div>
    `;

    openModal(`🐹 ${capy.name} のプロフィール`, html, (body) => {
      body.querySelector('#btn-detail-rename')?.addEventListener('click', () => {
        const val = body.querySelector('#detail-rename-input')?.value || '';
        const res = renameCapybara(capy.id, val);
        showToast(res.message);
        if (res.ok) {
          sound.playPop();
          render();
        }
      });

      body.querySelector('#btn-detail-brush')?.addEventListener('click', () => {
        const res = brushCapybara(capy.id);
        showToast(res.message);
        if (res.ok) {
          sound.playPop();
          onBrushed?.(res);
          render();
        }
      });

      body.querySelector('#btn-detail-sleep')?.addEventListener('click', () => {
        const res = toggleSleep(capy.id);
        showToast(res.message);
        if (res.ok) {
          sound.playPop();
          render();
        }
      });

      body.querySelector('#btn-detail-acc')?.addEventListener('click', () => openShopModal('acc'));
      body.querySelector('#btn-detail-breed')?.addEventListener('click', () => onOpenBreed?.());

      body.querySelector('#btn-detail-shift')?.addEventListener('click', () => {
        const res = cafeSim.toggleCapyShift(capy.id);
        showToast(res.message);
        if (res.ok) {
          sound.playPop();
          render();
        }
      });
    });
  };
  render();
}
