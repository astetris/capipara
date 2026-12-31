import { sound } from '../core/sound.js?v=2.1.0';
import { clamp, getStageLabel, store } from '../core/state.js?v=2.1.0';
import { ACCESSORIES, FOOD_CATALOG, FURNITURE_CATALOG, getCatalogItem } from '../world/catalogData.js?v=2.1.0';
import { capyRace } from '../gameplay/capyRace.js?v=2.1.0';
import { closeModal, escHtml, openModal, showToast } from './modal.js?v=2.1.0';

/**
 * 全ミニゲームの総合ハブ画面（報酬タイプ別に分かりやすく選択）
 */
export function openMiniGameHub({ onStartSnackToss } = {}) {
  const state = store.getState();
  const hasCapy = state.capybaras.length > 0;

  const html = `
    <p style="margin:0 0 12px;font-size:12px;color:var(--brown-mid);">
      遊びたいミニゲームを選ぼう！ゲームごとに<b>お金・果実・限定インテリア＆おもちゃ</b>など専用報酬がもらえます✨
    </p>
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <h4>☕ カフェ注文ラッシュバイト <span class="mini-tag">報酬：🪙 コイン</span></h4>
          <p style="margin:2px 0 0;">お客さんの注文通りにドリンク＆スイーツを素早く作る25秒アルバイト！コンボで時給アップ！</p>
        </div>
        <button id="btn-hub-parttime" class="clay-btn btn-primary sm">バイトする</button>
      </div>

      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <h4>🍊 パラダイス果樹園の収穫 <span class="mini-tag">報酬：🍎 果実アイテム</span></h4>
          <p style="margin:2px 0 0;">実ったキャベツ・りんご・ゆず・スイカ・メロンを収穫！採れた果実はそのままエサになるよ！</p>
        </div>
        <button id="btn-hub-harvest" class="clay-btn btn-accent sm">収穫へ行く</button>
      </div>

      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <h4>🪮 リアルタイム・ツボ押し触れ合い <span class="mini-tag">報酬：🐥 限定グッズ＆家具</span></h4>
          <p style="margin:2px 0 0;">カピバラの気持ちいいツボを見つけて優しくなでよう！大満足で限定おもちゃやインテリアがもらえる！</p>
        </div>
        <button id="btn-hub-touch" class="clay-btn btn-primary sm" ${hasCapy ? '' : 'disabled'}>触れ合う</button>
      </div>

      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <h4>🏁 カピバラ・ダービー <span class="mini-tag">報酬：🏆 賞金＆成長EXP</span></h4>
          <p style="margin:2px 0 0;">育てた手持ちカピバラが出走！連打応援の「ゆずダッシュ」で1位を狙おう！</p>
        </div>
        <button id="btn-hub-race" class="clay-btn btn-accent sm" ${hasCapy ? '' : 'disabled'}>出走する</button>
      </div>

      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <h4>🍉 3Dおやつ投げキャッチ <span class="mini-tag">報酬：🧡 なつき＆コイン</span></h4>
          <p style="margin:2px 0 0;">3D空間にフルーツを放物線スロー！カピバラが駆け寄ってナイスキャッチ！</p>
        </div>
        <button id="btn-hub-snack" class="clay-btn btn-secondary sm" ${hasCapy ? '' : 'disabled'}>3Dで遊ぶ</button>
      </div>
    </div>
  `;

  openModal('🎮 ミニゲーム広場', html, (body) => {
    body.querySelector('#btn-hub-parttime')?.addEventListener('click', () => openCafePartTimeGame());
    body.querySelector('#btn-hub-harvest')?.addEventListener('click', () => openOrchardHarvestGame());
    body.querySelector('#btn-hub-touch')?.addEventListener('click', () => openCapyTouchGame());
    body.querySelector('#btn-hub-race')?.addEventListener('click', () => openCapyDerbyModal());
    body.querySelector('#btn-hub-snack')?.addEventListener('click', () => {
      closeModal();
      onStartSnackToss?.();
    });
  });
}

// ==========================================
// 1. ☕ カフェ注文ラッシュバイト（報酬：コイン）
// ==========================================
const ORDER_ITEMS = [
  { id: 'latte', emoji: '☕', name: 'ゆずラテ' },
  { id: 'cake', emoji: '🍰', name: '抹茶ケーキ' },
  { id: 'dango', emoji: '🍡', name: 'カピまん' },
  { id: 'parfait', emoji: '🍨', name: 'パフェ' },
  { id: 'tea', emoji: '🍵', name: '温泉緑茶' },
  { id: 'juice', emoji: '🍊', name: '生ゆずJuice' },
];

export function openCafePartTimeGame() {
  let timeLeft = 25;
  let score = 0;
  let combo = 0;
  let served = 0;
  let currentOrder = [];
  let stepIdx = 0;
  let timer = null;

  const nextOrder = () => {
    const len = served >= 5 ? 3 : 2;
    currentOrder = [];
    for (let i = 0; i < len; i++) {
      currentOrder.push(ORDER_ITEMS[Math.floor(Math.random() * ORDER_ITEMS.length)]);
    }
    stepIdx = 0;
  };
  nextOrder();

  const renderOrderArea = (body) => {
    const ordEl = body.querySelector('#pt-order-list');
    const stEl = body.querySelector('#pt-stats');
    if (stEl) {
      stEl.innerHTML = `<span>⏱ <b>${timeLeft}s</b></span><span>🪙 稼ぎ <b>${score} C</b></span><span>🔥 <b>${combo}連続</b></span>`;
    }
    if (ordEl) {
      ordEl.innerHTML = currentOrder
        .map(
          (item, idx) => `
          <div style="padding:8px 12px;border-radius:14px;border:2px solid ${idx === stepIdx ? '#E89B25' : 'var(--border-warm)'};background:${idx < stepIdx ? '#D8F2D2' : '#FFF'};font-size:20px;text-align:center;">
            <div>${item.emoji}</div>
            <div style="font-size:10px;font-weight:800;">${item.name}</div>
          </div>
        `
        )
        .join('<span style="font-weight:900;color:var(--brown-soft);">→</span>');
    }
  };

  const finish = () => {
    if (timer) clearInterval(timer);
    timer = null;
    const earned = Math.max(60, score);
    store.mutate((s) => {
      s.coins += earned;
    });
    sound.playFanfare();

    openModal(
      '☕ カフェバイト終了！お給料日',
      `
      <div class="section-box" style="text-align:center;">
        <div style="font-size:13px;color:var(--brown-mid);">提供セット数：<b>${served} 注文</b></div>
        <div style="font-size:30px;font-weight:900;color:#B46809;margin:6px 0;">+${earned.toLocaleString()} C 🪙</div>
        <p style="margin:0;font-size:12px;color:var(--brown-mid);">お疲れさまでした！お給料が所持コインに加算されました。</p>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-pt-again" class="clay-btn btn-primary">もう1シフト働く</button>
        <button id="btn-pt-done" class="clay-btn btn-secondary">閉じる</button>
      </div>
      `,
      (body) => {
        body.querySelector('#btn-pt-again')?.addEventListener('click', () => openCafePartTimeGame());
        body.querySelector('#btn-pt-done')?.addEventListener('click', () => closeModal());
      }
    );
  };

  const html = `
    <div id="pt-stats" class="row-between section-box" style="font-size:13px;"></div>
    <div class="section-box" style="text-align:center;">
      <div style="font-size:11px;font-weight:800;color:var(--brown-mid);margin-bottom:8px;">お客さんの注文を左から順番にタップ！</div>
      <div id="pt-order-list" style="display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;"></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
      ${ORDER_ITEMS.map(
        (it) => `
        <button class="clay-btn btn-secondary" data-pt-pick="${it.id}" style="flex-direction:column;gap:2px;padding:12px 6px;">
          <span style="font-size:24px;">${it.emoji}</span>
          <span style="font-size:11px;">${it.name}</span>
        </button>
      `
      ).join('')}
    </div>
  `;

  openModal(
    '☕ カフェ注文ラッシュバイト',
    html,
    (body) => {
      renderOrderArea(body);
      timer = setInterval(() => {
        timeLeft -= 1;
        if (timeLeft <= 0) {
          finish();
        } else {
          renderOrderArea(body);
        }
      }, 1000);

      body.querySelectorAll('[data-pt-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.ptPick;
          if (currentOrder[stepIdx]?.id === picked) {
            sound.playPop();
            stepIdx++;
            if (stepIdx >= currentOrder.length) {
              served++;
              combo++;
              const pay = 45 + Math.min(80, combo * 10);
              score += pay;
              sound.playCoin();
              nextOrder();
            }
          } else {
            combo = 0;
            showToast('あっ、注文と違うよ！もう一回☕', 1000);
          }
          renderOrderArea(body);
        });
      });
    },
    () => {
      if (timer) clearInterval(timer);
    }
  );
}

// ==========================================
// 2. 🍊 パラダイス果樹園の収穫（報酬：本物の果実エサアイテム）
// ==========================================
const HARVEST_LOOT = [
  { foodId: 'cabbage', emoji: '🥬', weight: 34 },
  { foodId: 'apple', emoji: '🍎', weight: 28 },
  { foodId: 'yuzu_snack', emoji: '🍊', weight: 20 },
  { foodId: 'watermelon', emoji: '🍉', weight: 12 },
  { foodId: 'melon', emoji: '🍈', weight: 6 },
];

function rollHarvestFruit() {
  let r = Math.random() * 100;
  for (const item of HARVEST_LOOT) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return HARVEST_LOOT[0];
}

export function openOrchardHarvestGame() {
  let timeLeft = 20;
  let basket = {}; // foodId -> count
  let slots = Array(9).fill(null); // null | { kind:'fruit', foodId, emoji } | { kind:'bug', emoji:'🐛' }
  let timer = null;
  let spawnTimer = null;

  const totalPicked = () => Object.values(basket).reduce((a, b) => a + b, 0);

  const renderBoard = (body) => {
    const info = body.querySelector('#hv-stats');
    const grid = body.querySelector('#hv-grid');
    if (info) {
      info.innerHTML = `<span>⏱ <b>${timeLeft}s</b></span><span>🧺 収穫 <b>${totalPicked()} 個</b></span>`;
    }
    if (grid) {
      grid.innerHTML = slots
        .map((s, idx) => {
          const content = s ? s.emoji : '🌱';
          const bg = s?.kind === 'bug' ? '#FFE6E3' : s ? '#FFF6D8' : '#E7F3DF';
          return `
            <button data-hv-slot="${idx}" style="height:68px;border-radius:16px;border:2px solid var(--border-warm);background:${bg};font-size:30px;cursor:pointer;">
              ${content}
            </button>
          `;
        })
        .join('');

      grid.querySelectorAll('[data-hv-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.hvSlot);
          const cell = slots[idx];
          if (!cell) return;
          slots[idx] = null;
          if (cell.kind === 'bug') {
            sound.playSplash();
            showToast('🐛 虫さんだった！そっと逃がした', 1000);
          } else {
            basket[cell.foodId] = (basket[cell.foodId] || 0) + 1;
            sound.playCatch(Math.min(5, totalPicked()));
          }
          renderBoard(body);
        });
      });
    }
  };

  const finish = () => {
    if (timer) clearInterval(timer);
    if (spawnTimer) clearInterval(spawnTimer);
    timer = null;
    spawnTimer = null;

    // 最低でもキャベツ1個プレゼント
    if (totalPicked() === 0) basket.cabbage = 1;

    store.mutate((s) => {
      for (const [fid, qty] of Object.entries(basket)) {
        s.inventory.foods[fid] = (s.inventory.foods[fid] || 0) + qty;
      }
    });
    sound.playFanfare();

    const listHtml = Object.entries(basket)
      .map(([fid, qty]) => {
        const f = getCatalogItem(FOOD_CATALOG, fid);
        return `<span class="mini-tag" style="font-size:12px;padding:4px 10px;">${f.emoji} ${escHtml(f.name)} ×${qty}</span>`;
      })
      .join(' ');

    openModal(
      '🍊 果樹園の収穫完了！',
      `
      <div class="section-box" style="text-align:center;">
        <p style="margin:0 0 8px;font-size:13px;font-weight:800;">採れたて果実をカピバラのおやつBOXに入れました！</p>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;">${listHtml}</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-hv-again" class="clay-btn btn-accent">もう一回収穫する</button>
        <button id="btn-hv-done" class="clay-btn btn-secondary">閉じる</button>
      </div>
      `,
      (body) => {
        body.querySelector('#btn-hv-again')?.addEventListener('click', () => openOrchardHarvestGame());
        body.querySelector('#btn-hv-done')?.addEventListener('click', () => closeModal());
      }
    );
  };

  const html = `
    <div id="hv-stats" class="row-between section-box" style="font-size:13px;"></div>
    <p style="margin:0 0 8px;font-size:12px;color:var(--brown-mid);text-align:center;">
      実ったフルーツをタップして収穫！（🐛虫はタップしないでね）
    </p>
    <div id="hv-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;"></div>
  `;

  openModal(
    '🍊 パラダイス果樹園の収穫',
    html,
    (body) => {
      const spawnStep = () => {
        // ランダムに2〜3マスへ果実や虫を出現
        for (let k = 0; k < 2; k++) {
          const idx = Math.floor(Math.random() * 9);
          if (Math.random() < 0.16) {
            slots[idx] = { kind: 'bug', emoji: '🐛' };
          } else {
            const f = rollHarvestFruit();
            slots[idx] = { kind: 'fruit', foodId: f.foodId, emoji: f.emoji };
          }
        }
        // 古い枠を1つ自然消滅
        if (Math.random() < 0.5) {
          slots[Math.floor(Math.random() * 9)] = null;
        }
        renderBoard(body);
      };

      spawnStep();
      spawnTimer = setInterval(spawnStep, 900);
      timer = setInterval(() => {
        timeLeft -= 1;
        if (timeLeft <= 0) finish();
        else renderBoard(body);
      }, 1000);
    },
    () => {
      if (timer) clearInterval(timer);
      if (spawnTimer) clearInterval(spawnTimer);
    }
  );
}

// ==========================================
// 3. 🪮 触れ合いツボ押しミニゲーム（報酬：限定インテリア＆おもちゃグッズ）
// ==========================================
const TOUCH_SPOTS = [
  { id: 'chin', label: 'あごの下', emoji: '😊' },
  { id: 'ear', label: '耳のうしろ', emoji: '👂' },
  { id: 'back', label: 'せなか', emoji: '✨' },
  { id: 'belly', label: 'おなか', emoji: '🧡' },
];

const TOUCH_GOODS_POOL = [
  { type: 'acc', id: 'rubber_duck' },
  { type: 'acc', id: 'leaf_umbrella' },
  { type: 'furn', id: 'wood_capy_statue' },
  { type: 'furn', id: 'yuzu_toy_ball' },
  { type: 'furn', id: 'hammock_bed' },
];

export function openCapyTouchGame() {
  const capy = store.getSelectedCapy();
  if (!capy) {
    showToast('カピバラをお迎えしてから触れ合おう！');
    return;
  }

  let bliss = 0; // 100でクリア！
  let turnsLeft = 10;
  let sweetSpotId = TOUCH_SPOTS[Math.floor(Math.random() * TOUCH_SPOTS.length)].id;
  let reactionText = `${capy.name}が気持ちいい場所を探してほしそうにしているよ…`;

  const render = () => {
    const html = `
      <div class="section-box" style="text-align:center;">
        <div style="font-size:13px;font-weight:800;margin-bottom:6px;">
          ${escHtml(capy.name)} のうっとりゲージ：<b>${bliss} / 100</b>（のこり ${turnsLeft} 回）
        </div>
        <div class="stat-track" style="height:12px;margin-bottom:8px;">
          <div class="stat-fill bond" style="width:${Math.min(100, bliss)}%;"></div>
        </div>
        <div style="font-size:12px;color:var(--brown-mid);font-weight:700;">${escHtml(reactionText)}</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        ${TOUCH_SPOTS.map(
          (sp) => `
          <button class="clay-btn btn-secondary" data-touch-spot="${sp.id}" style="flex-direction:column;padding:16px 10px;">
            <span style="font-size:24px;">${sp.emoji}</span>
            <span>${sp.label}をなでる</span>
          </button>
        `
        ).join('')}
      </div>
    `;

    openModal('🪮 触れ合いツボ押しタイム', html, (body) => {
      body.querySelectorAll('[data-touch-spot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.touchSpot;
          turnsLeft -= 1;

          if (id === sweetSpotId) {
            bliss = Math.min(100, bliss + 35);
            sound.playCatch(3);
            reactionText = '♨️ そこそこ〜！！毛がふわっと逆立つほど気持ちいいみたい！（+35）';
            // 次のツボへ移動
            sweetSpotId = TOUCH_SPOTS[Math.floor(Math.random() * TOUCH_SPOTS.length)].id;
          } else {
            bliss = Math.min(100, bliss + 14);
            sound.playPet();
            reactionText = '☺️ 悪くないけど、もっと別の場所が気持ちいいかも？（+14）';
          }

          if (bliss >= 100 || turnsLeft <= 0) {
            finishTouch(bliss >= 100);
          } else {
            render();
          }
        });
      });
    });
  };

  const finishTouch = (won) => {
    let rewardMsg = '';
    store.mutate((s) => {
      const c = s.capybaras.find((x) => x.id === capy.id);
      if (c) {
        c.bond = clamp(c.bond + (won ? 14 : 6), 0, 100);
        c.clean = clamp(c.clean + 15, 0, 100);
        c.expression = won ? 'blissful' : 'happy';
        c.expressionUntil = Date.now() + 4500;
      }

      if (won) {
        // 未所持の限定グッズ（おもちゃ・インテリア）を優先プレゼント！
        const unowned = TOUCH_GOODS_POOL.filter((g) =>
          g.type === 'acc'
            ? !s.inventory.accessories.includes(g.id)
            : !s.inventory.furniture.includes(g.id)
        );
        if (unowned.length > 0) {
          const prize = unowned[Math.floor(Math.random() * unowned.length)];
          if (prize.type === 'acc') {
            s.inventory.accessories.push(prize.id);
            const info = getCatalogItem(ACCESSORIES, prize.id);
            rewardMsg = `🎁 限定おもちゃ/アクセ【${info.emoji} ${info.name}】を獲得！（ショップの頭アクセから装備できます）`;
          } else {
            s.inventory.furniture.push(prize.id);
            const info = getCatalogItem(FURNITURE_CATALOG, prize.id);
            rewardMsg = `🛋️ 限定インテリア【${info.emoji} ${info.name}】を獲得！（もようがえから配置できます）`;
          }
        } else {
          s.coins += 320;
          rewardMsg = '✨ 限定グッズ全コンプリート済！代わりに感謝コイン +320 C を獲得！';
        }
      } else {
        s.coins += 60;
        rewardMsg = 'もう少しでうっとりMAX！なつき度アップ＆お礼コイン +60 C を獲得。';
      }
    });

    if (won) sound.playFanfare();
    else sound.playPop();

    openModal(
      won ? '✨ 大満足！限定グッズ獲得！' : '☺️ 触れ合いタイム終了',
      `
      <div class="section-box" style="text-align:center;">
        <div style="font-size:15px;font-weight:800;margin-bottom:8px;">${escHtml(rewardMsg)}</div>
        <p style="margin:0;font-size:12px;color:var(--brown-mid);">${escHtml(capy.name)}との絆も深まりました🧡</p>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-tch-again" class="clay-btn btn-primary">もう一回触れ合う</button>
        <button id="btn-tch-close" class="clay-btn btn-secondary">閉じる</button>
      </div>
      `,
      (body) => {
        body.querySelector('#btn-tch-again')?.addEventListener('click', () => openCapyTouchGame());
        body.querySelector('#btn-tch-close')?.addEventListener('click', () => closeModal());
      }
    );
  };

  render();
}

// ==========================================
// 4. 🏁 カピバラ・ダービー（手持ちカピバラ出走レース）
// ==========================================
export function openCapyDerbyModal() {
  const state = store.getState();
  if (!state.capybaras.length) {
    showToast('カピバラをお迎えしてからダービーに参加しよう！');
    return;
  }

  let pickedId = state.selectedCapyId || state.capybaras[0].id;

  const renderSelect = () => {
    const html = `
      <p style="margin:0 0 10px;font-size:12px;color:var(--brown-mid);">
        出走させる自分のカピバラを選ぼう！成長段階・なつき度・性格がスピードに直結します🏁
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
        ${state.capybaras
          .map(
            (c) => `
            <label class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;cursor:pointer;border-color:${pickedId === c.id ? '#E89B25' : 'var(--border-warm)'};">
              <div>
                <h4 style="margin:0;">${escHtml(c.name)} <span class="mini-tag">${getStageLabel(c.stage)}</span></h4>
                <p style="margin:2px 0 0;">なつき ${Math.round(c.bond)} / げんき ${Math.round(c.energy)}</p>
              </div>
              <input type="radio" name="derby-capy" value="${c.id}" ${pickedId === c.id ? 'checked' : ''} />
            </label>
          `
          )
          .join('')}
      </div>
      <button id="btn-derby-go" class="clay-btn btn-primary" style="width:100%;">🏁 レーススタート！</button>
    `;

    openModal('🏁 カピバラ・ダービー 出走選択', html, (body) => {
      body.querySelectorAll('input[name="derby-capy"]').forEach((r) => {
        r.addEventListener('change', (e) => {
          pickedId = e.target.value;
          renderSelect();
        });
      });
      body.querySelector('#btn-derby-go')?.addEventListener('click', () => startRaceView(pickedId));
    });
  };

  const startRaceView = (capyId) => {
    const lineup = capyRace.prepareLineup(capyId);
    const html = `
      <div id="race-lanes" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;"></div>
      <div class="section-box" style="margin-bottom:10px;">
        <div class="row-between" style="font-size:11px;font-weight:800;margin-bottom:4px;">
          <span>🍊 応援ゆずダッシュゲージ</span>
          <span id="race-gauge-txt">0%</span>
        </div>
        <div class="stat-track" style="height:10px;">
          <div id="race-gauge-bar" class="stat-fill energy" style="width:0%;"></div>
        </div>
      </div>
      <button id="btn-race-cheer" class="clay-btn btn-primary" style="width:100%;padding:14px;">
        📣 連打で応援する！（満タンでゆずダッシュ！）
      </button>
    `;

    openModal(
      '🏁 カピバラ・ダービー開催中！',
      html,
      (body) => {
        const lanesEl = body.querySelector('#race-lanes');
        const gBar = body.querySelector('#race-gauge-bar');
        const gTxt = body.querySelector('#race-gauge-txt');

        const drawFrame = ({ racers, cheerGauge }) => {
          if (gBar) gBar.style.width = `${cheerGauge}%`;
          if (gTxt) gTxt.textContent = `${Math.round(cheerGauge)}%`;
          if (!lanesEl) return;
          lanesEl.innerHTML = racers
            .map((r) => {
              const leftPct = Math.min(88, r.progress * 0.88);
              const badge = r.isPlayer ? '★あなた' : r.isOwn ? 'おうち組' : 'ライバル';
              return `
                <div style="background:${r.isPlayer ? '#FFF3D6' : '#F6EFE4'};border:1.5px solid ${r.isPlayer ? '#E89B25' : 'var(--border-warm)'};border-radius:14px;padding:7px 10px;">
                  <div class="row-between" style="font-size:11px;font-weight:800;margin-bottom:4px;">
                    <span>${escHtml(r.name)} <span class="mini-tag">${badge}</span> ${r.boostLeft > 0 ? '🔥ダッシュ!' : ''}</span>
                    <span>${r.finishedRank ? `🏅 ${r.finishedRank}位` : `${Math.round(r.progress)}m`}</span>
                  </div>
                  <div style="position:relative;height:24px;background:rgba(124,184,101,0.25);border-radius:999px;overflow:hidden;">
                    <div style="position:absolute;right:6px;top:2px;font-size:14px;">🏁</div>
                    <div style="position:absolute;left:${leftPct}%;top:1px;display:inline-flex;align-items:center;gap:2px;font-size:16px;">
                      <span style="width:18px;height:18px;border-radius:50%;background:${r.coat.bodyHex};border:2px solid ${r.coat.snoutHex};display:inline-block;"></span>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('');
        };

        body.querySelector('#btn-race-cheer')?.addEventListener('click', () => {
          const res = capyRace.cheerTap();
          if (res.burst) showToast('🍊 ゆずダッシュ発動！！', 1200);
        });

        capyRace.start({
          onFrame: drawFrame,
          onFinish: ({ rank, rewardCoins, rewardExp, player }) => {
            openModal(
              `🏆 カピバラ・ダービー結果：${rank}位！`,
              `
              <div class="section-box" style="text-align:center;">
                <div style="font-size:32px;font-weight:900;color:var(--brown-dark);">${rank === 1 ? '👑 優勝！' : `第 ${rank} 位`}</div>
                <p style="margin:6px 0 0;font-size:13px;color:var(--brown-mid);">
                  ${escHtml(player?.name || 'カピバラ')} が大健闘！<br>
                  賞金：<b>+${rewardCoins} C 🪙</b> / 成長EXP：<b>+${rewardExp}</b>
                </p>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <button id="btn-derby-retry" class="clay-btn btn-primary">もう1レース走る</button>
                <button id="btn-derby-end" class="clay-btn btn-secondary">閉じる</button>
              </div>
              `,
              (b2) => {
                b2.querySelector('#btn-derby-retry')?.addEventListener('click', () => openCapyDerbyModal());
                b2.querySelector('#btn-derby-end')?.addEventListener('click', () => closeModal());
              }
            );
          },
        });
      },
      () => capyRace.stop()
    );
  };

  renderSelect();
}
