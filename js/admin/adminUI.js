import { ADMIN_CONFIG, GAME_META } from '../core/config.js?v=2.2.2';
import { store } from '../core/state.js?v=2.2.2';
import { FOOD_CATALOG } from '../world/catalogData.js?v=2.2.2';
import {
  getCurrentUser,
  isAdminUser,
  lockAdminSession,
  tryUnlockAdminWithPasscode,
} from '../firebase/auth.js?v=2.2.2';
import {
  getAdminOverview,
  grantSelfDebugCoins,
  sendGift,
  updateGlobalConfig,
} from '../firebase/adminApi.js?v=2.2.2';
import { formatRelativeTime, isPlayerCurrentlyOnline } from '../firebase/presence.js?v=2.2.2';
import { escHtml, showToast } from '../ui/modal.js?v=2.2.2';

function formatDateTime(ts) {
  if (!ts) return '-';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}:${ss}`;
}

export function initAdminDashboard({ onClosed } = {}) {
  const overlay = document.getElementById('admin-overlay');
  const content = document.getElementById('admin-content');
  const uidDisp = document.getElementById('admin-uid-display');
  const closeBtn = document.getElementById('btn-admin-close');
  let selectedPlayerUid = null;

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
    content.innerHTML = '<div class="admin-card">リアルタイム接続＆ログイン履歴を読み込み中...</div>';

    try {
      const ov = await getAdminOverview();
      const cfg = store.getGlobalConfig();

      const foodOptions = [
        '<option value="">（エサ添付なし）</option>',
        ...FOOD_CATALOG.map((f) => `<option value="${f.id}">${f.emoji} ${escHtml(f.name)}</option>`),
      ].join('');

      const sceneMap = { home: '🏠おうち', cafe: '☕カフェ', park: '🩵公園' };
      const pickedPlayer = selectedPlayerUid
        ? ov.players.find((p) => p.uid === selectedPlayerUid)
        : null;

      content.innerHTML = `
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px;">
          <button id="btn-adm-refresh" class="clay-btn btn-secondary sm">🔄 オンライン状況を最新に更新</button>
        </div>

        <div class="admin-grid">
          <div class="admin-card">
            <h3>🟢 現在オンライン</h3>
            <div class="admin-kpi" style="color:#7CE68A;">${ov.onlineCount} 人</div>
            <small style="color:#B6A695;">接続基盤: ${escHtml(ov.mode)}</small>
          </div>
          <div class="admin-card">
            <h3>👥 総オーナー数</h3>
            <div class="admin-kpi">${ov.totalPlayers.toLocaleString()} 人</div>
            <small style="color:#B6A695;">App v${GAME_META.version}</small>
          </div>
          <div class="admin-card">
            <h3>🐹 総カピバラ数</h3>
            <div class="admin-kpi">${ov.totalCapys.toLocaleString()} 匹</div>
          </div>
          <div class="admin-card">
            <h3>★ 平均カフェ評価</h3>
            <div class="admin-kpi">★ ${ov.avgRating.toFixed(2)}</div>
          </div>
        </div>

        <div class="admin-card">
          <h3>🟢 プレイヤー一覧 ＆ リアルタイム稼働モニター（行タップで詳細＆配布先セット）</h3>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>状態</th>
                  <th>オーナー名</th>
                  <th>現在エリア</th>
                  <th>最終アクセス</th>
                  <th>端末</th>
                  <th>カピバラ</th>
                  <th>コイン</th>
                </tr>
              </thead>
              <tbody>
                ${
                  ov.players.length === 0
                    ? '<tr><td colspan="7" style="text-align:center;color:#998A7A;">まだプレイヤーデータがありません</td></tr>'
                    : ov.players
                        .map((p) => {
                          const online = isPlayerCurrentlyOnline(p);
                          const seenAt = p.lastSeenAt || p.updatedAt;
                          return `
                            <tr data-pick-uid="${escHtml(p.uid)}" style="cursor:pointer;${selectedPlayerUid === p.uid ? 'background:rgba(245,178,43,0.16);' : ''}">
                              <td>
                                <span class="admin-pill" style="background:${online ? 'rgba(82,214,105,0.22)' : 'rgba(180,170,160,0.16)'};color:${online ? '#7CE68A' : '#B6A695'};">
                                  ${online ? '🟢 オンライン' : '⚪ オフライン'}
                                </span>
                              </td>
                              <td><b>${escHtml(p.playerName || 'オーナー')}</b><br><small style="color:#9E8F80;">${escHtml(p.cafeName || '')}</small></td>
                              <td>${sceneMap[p.activeScene] || '🏠おうち'}</td>
                              <td>${formatRelativeTime(seenAt)}<br><small style="color:#9E8F80;">${formatDateTime(seenAt)}</small></td>
                              <td>${escHtml(p.lastDevice || '-')}</td>
                              <td>${p.capyCount || 0} 匹</td>
                              <td>${Math.floor(p.coins || 0).toLocaleString()} C</td>
                            </tr>
                          `;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>

        ${
          pickedPlayer
            ? `
          <div class="admin-card" style="border-color:rgba(245,178,43,0.45);">
            <h3>🔎 選択中オーナー詳細：${escHtml(pickedPlayer.playerName || 'オーナー')}（UID: <code>${escHtml(pickedPlayer.uid)}</code>）</h3>
            <p style="font-size:12px;color:#D8C6B4;margin:0 0 8px;">
              メール: ${escHtml(pickedPlayer.email || '未登録')} / 評価: ★${Number(pickedPlayer.rating || 1).toFixed(1)} / 端末: ${escHtml(pickedPlayer.lastDevice || '-')}
            </p>
            <div style="font-size:12px;color:#FFD685;font-weight:700;margin-bottom:4px;">このプレイヤーの過去ログイン履歴（最新10件）：</div>
            <div class="admin-table-wrap">
              <table class="admin-table">
                <thead><tr><th>ログイン日時</th><th>認証方式</th><th>端末</th><th>バージョン</th></tr></thead>
                <tbody>
                  ${
                    (pickedPlayer.recentLogins || []).length === 0
                      ? '<tr><td colspan="4" style="color:#998A7A;">まだログイン履歴がありません</td></tr>'
                      : [...pickedPlayer.recentLogins]
                          .reverse()
                          .slice(0, 10)
                          .map(
                            (l) => `
                              <tr>
                                <td>${formatDateTime(l.loginAt)}</td>
                                <td>${escHtml(l.provider || '-')}</td>
                                <td>${escHtml(l.device || '-')}</td>
                                <td>v${escHtml(l.appVersion || '-')}</td>
                              </tr>
                            `
                          )
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          </div>
        `
            : ''
        }

        <div class="admin-card">
          <h3>📜 全プレイヤー 過去のログイン履歴タイムライン（最新40件）</h3>
          <div class="admin-table-wrap" style="max-height:240px;overflow-y:auto;">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>ログイン日時</th>
                  <th>オーナー名</th>
                  <th>認証方式</th>
                  <th>端末</th>
                  <th>Ver</th>
                </tr>
              </thead>
              <tbody>
                ${
                  ov.loginLogs.length === 0
                    ? '<tr><td colspan="5" style="text-align:center;color:#998A7A;">まだログイン履歴がありません</td></tr>'
                    : ov.loginLogs
                        .map(
                          (log) => `
                          <tr>
                            <td>${formatDateTime(log.loginAt)}</td>
                            <td>${escHtml(log.playerName || 'オーナー')}</td>
                            <td><span class="admin-pill">${escHtml(log.provider || 'guest')}</span></td>
                            <td>${escHtml(log.device || '-')}</td>
                            <td>v${escHtml(log.appVersion || '-')}</td>
                          </tr>
                        `
                        )
                        .join('')
                }
              </tbody>
            </table>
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
            <input id="adm-gift-target" value="${escHtml(selectedPlayerUid || 'ALL')}" placeholder="対象UID（ALLで全員配布）" />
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
      `;

      content.querySelector('#btn-adm-refresh')?.addEventListener('click', () => renderDashboard());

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
          selectedPlayerUid = row.dataset.pickUid;
          renderDashboard();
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
