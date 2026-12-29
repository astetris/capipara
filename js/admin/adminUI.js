import { ADMIN_CONFIG, GAME_META } from '../core/config.js';
import { store } from '../core/state.js';
import { FOOD_CATALOG } from '../world/catalogData.js';
import {
  getCurrentUser,
  isAdminUser,
  lockAdminSession,
  tryUnlockAdminWithPasscode,
} from '../firebase/auth.js';
import {
  getAdminOverview,
  grantSelfDebugCoins,
  sendGift,
  updateGlobalConfig,
} from '../firebase/adminApi.js';
import { escHtml, showToast } from '../ui/modal.js';

export function initAdminDashboard({ onClosed } = {}) {
  const overlay = document.getElementById('admin-overlay');
  const content = document.getElementById('admin-content');
  const uidDisp = document.getElementById('admin-uid-display');
  const closeBtn = document.getElementById('btn-admin-close');

  const close = () => {
    overlay?.classList.add('hidden');
    onClosed?.();
  };

  closeBtn?.addEventListener('click', close);

  const renderGate = () => {
    if (!content) return;
    if (uidDisp) uidDisp.textContent = '管理者認証が必要';
    content.innerHTML = `
      <div class="admin-card" style="max-width:440px;margin:40px auto;">
        <h3>🔐 ${GAME_META.title} 管理者認証</h3>
        <p style="font-size:12px;color:#C8B7A6;line-height:1.6;">
          管理者UIDとして登録されたアカウントでログインするか、テスト用パスコードを入力してください。<br>
          （初期パスコード：<code>${escHtml(ADMIN_CONFIG.localAdminPasscode)}</code>）
        </p>
        <div class="admin-form-row">
          <input type="password" id="admin-pass-input" placeholder="管理者パスコード" />
          <button id="btn-admin-unlock" class="clay-btn btn-primary sm">認証する</button>
        </div>
      </div>
    `;
    content.querySelector('#btn-admin-unlock')?.addEventListener('click', () => {
      const code = content.querySelector('#admin-pass-input')?.value || '';
      const res = tryUnlockAdminWithPasscode(code);
      if (res.ok) {
        showToast('管理者モードを解除しました ⚙️');
        renderDashboard();
      } else {
        showToast(res.message);
      }
    });
  };

  const renderDashboard = async () => {
    if (!content) return;
    const user = getCurrentUser();
    if (uidDisp) {
      uidDisp.textContent = user ? `ログインUID: ${user.uid}` : 'ローカル管理者セッション';
    }
    content.innerHTML = '<div class="admin-card">管理データを読み込み中...</div>';

    try {
      const ov = await getAdminOverview();
      const cfg = store.getGlobalConfig();

      const foodOptions = [
        '<option value="">（エサ添付なし）</option>',
        ...FOOD_CATALOG.map((f) => `<option value="${f.id}">${f.emoji} ${escHtml(f.name)}</option>`),
      ].join('');

      content.innerHTML = `
        <div class="admin-grid">
          <div class="admin-card">
            <h3>接続基盤</h3>
            <div class="admin-kpi" style="font-size:16px;">${escHtml(ov.mode)}</div>
            <small style="color:#B6A695;">App v${GAME_META.version}</small>
          </div>
          <div class="admin-card">
            <h3>登録オーナー数</h3>
            <div class="admin-kpi">${ov.totalPlayers.toLocaleString()} 人</div>
          </div>
          <div class="admin-card">
            <h3>総カピバラ飼育数</h3>
            <div class="admin-kpi">${ov.totalCapys.toLocaleString()} 匹</div>
          </div>
          <div class="admin-card">
            <h3>平均カフェ評価</h3>
            <div class="admin-kpi">★ ${ov.avgRating.toFixed(2)}</div>
          </div>
        </div>

        <div class="admin-card">
          <h3>📢 リアルタイムお知らせ・売上倍率・季節イベント制御</h3>
          <div class="admin-form-row">
            <input id="adm-announcement" value="${escHtml(cfg.announcement || '')}" placeholder="ゲーム上部バナーに流すお知らせ文（空で非表示）" />
          </div>
          <div class="admin-form-row">
            <input id="adm-sales-mul" type="number" step="0.1" min="0.5" max="10" value="${cfg.salesMultiplier || 1}" placeholder="カフェ売上倍率" />
            <input id="adm-bond-mul" type="number" step="0.1" min="0.5" max="10" value="${cfg.bondMultiplier || 1}" placeholder="なつき倍率" />
            <select id="adm-season-select">
              <option value="auto" ${cfg.seasonEvent === 'auto' ? 'selected' : ''}>季節イベント：現実の月に自動連動</option>
              <option value="yuzu" ${cfg.seasonEvent === 'yuzu' ? 'selected' : ''}>🍊 冬至のゆず湯フェス</option>
              <option value="nemophila" ${cfg.seasonEvent === 'nemophila' ? 'selected' : ''}>🩵 春のネモフィラフェア</option>
              <option value="watermelon" ${cfg.seasonEvent === 'watermelon' ? 'selected' : ''}>🍉 夏のスイカ割り祭り</option>
              <option value="autumn" ${cfg.seasonEvent === 'autumn' ? 'selected' : ''}>🍁 秋の紅葉カフェ祭</option>
              <option value="none" ${cfg.seasonEvent === 'none' ? 'selected' : ''}>🌿 通常営業（イベントなし）</option>
            </select>
          </div>
          <button id="btn-adm-save-global" class="clay-btn btn-primary sm">全体設定を即時配信する</button>
        </div>

        <div class="admin-card">
          <h3>🎁 コイン＆限定アイテム配布（プレゼントBOX送信）</h3>
          <div class="admin-form-row">
            <input id="adm-gift-target" value="ALL" placeholder="対象UID（ALLで全員配布）" />
            <input id="adm-gift-title" value="運営からのお礼プレゼント🍊" placeholder="プレゼントタイトル" />
          </div>
          <div class="admin-form-row">
            <input id="adm-gift-msg" value="『カピバラのパラダイス』を遊んでくれてありがとう！" placeholder="メッセージ" />
          </div>
          <div class="admin-form-row">
            <input id="adm-gift-coins" type="number" min="0" value="500" placeholder="配布コイン数" />
            <select id="adm-gift-food">${foodOptions}</select>
            <input id="adm-gift-food-qty" type="number" min="0" value="0" placeholder="エサ個数" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-adm-send-gift" class="clay-btn btn-accent sm">プレゼントを送信する</button>
            <button id="btn-adm-self-coins" class="clay-btn btn-secondary sm">テスト用：自分に +5,000 C</button>
            <button id="btn-adm-lock" class="clay-btn btn-danger sm">管理者ロック</button>
          </div>
        </div>

        <div class="admin-card">
          <h3>👥 登録プレイヤー一覧（行クリックで対象UIDにセット）</h3>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>オーナー名</th>
                  <th>カフェ名</th>
                  <th>カピバラ</th>
                  <th>所持コイン</th>
                  <th>評価</th>
                  <th>UID</th>
                </tr>
              </thead>
              <tbody>
                ${
                  ov.players.length === 0
                    ? '<tr><td colspan="6" style="text-align:center;color:#998A7A;">まだプレイヤーデータがありません</td></tr>'
                    : ov.players
                        .map(
                          (p) => `
                          <tr data-pick-uid="${escHtml(p.uid)}" style="cursor:pointer;">
                            <td>${escHtml(p.playerName || 'オーナー')}</td>
                            <td>${escHtml(p.cafeName || '-')}</td>
                            <td><span class="admin-pill">${p.capyCount || 0} 匹</span></td>
                            <td>${Math.floor(p.coins || 0).toLocaleString()} C</td>
                            <td>★ ${Number(p.rating || 1).toFixed(1)}</td>
                            <td><code>${escHtml(p.uid)}</code></td>
                          </tr>
                        `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      content.querySelector('#btn-adm-save-global')?.addEventListener('click', async () => {
        const res = await updateGlobalConfig({
          announcement: content.querySelector('#adm-announcement')?.value || '',
          salesMultiplier: Math.max(0.5, Number(content.querySelector('#adm-sales-mul')?.value || 1)),
          bondMultiplier: Math.max(0.5, Number(content.querySelector('#adm-bond-mul')?.value || 1)),
          seasonEvent: content.querySelector('#adm-season-select')?.value || 'auto',
        });
        showToast(res.message);
      });

      content.querySelector('#btn-adm-send-gift')?.addEventListener('click', async () => {
        const res = await sendGift({
          targetUid: content.querySelector('#adm-gift-target')?.value || 'ALL',
          title: content.querySelector('#adm-gift-title')?.value || '運営プレゼント',
          message: content.querySelector('#adm-gift-msg')?.value || '',
          coins: Number(content.querySelector('#adm-gift-coins')?.value || 0),
          foodId: content.querySelector('#adm-gift-food')?.value || '',
          foodQty: Number(content.querySelector('#adm-gift-food-qty')?.value || 0),
        });
        showToast(res.message);
      });

      content.querySelector('#btn-adm-self-coins')?.addEventListener('click', async () => {
        const res = await grantSelfDebugCoins(5000);
        showToast(res.message);
        renderDashboard();
      });

      content.querySelector('#btn-adm-lock')?.addEventListener('click', () => {
        lockAdminSession();
        showToast('管理者セッションをロックしました。');
        close();
      });

      content.querySelectorAll('[data-pick-uid]').forEach((row) => {
        row.addEventListener('click', () => {
          const input = content.querySelector('#adm-gift-target');
          if (input) input.value = row.dataset.pickUid;
          showToast(`配布対象UIDに ${row.dataset.pickUid} をセットしました`);
        });
      });
    } catch (err) {
      content.innerHTML = `<div class="admin-card">エラー：${escHtml(err.message)}</div>`;
    }
  };

  const open = () => {
    overlay?.classList.remove('hidden');
    if (isAdminUser()) {
      renderDashboard();
    } else {
      renderGate();
    }
  };

  return { open, close };
}
