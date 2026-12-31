import { GAME_META } from '../core/config.js?v=1.7.2';
import { escHtml, openModal } from './modal.js?v=1.7.2';

export async function checkAppUpdate() {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const remote = await res.json();
    if (!remote?.version || remote.version === GAME_META.version) return;

    const notes = Array.isArray(remote.notes)
      ? remote.notes.map((n) => `<li>${escHtml(n)}</li>`).join('')
      : '';

    const html = `
      <div class="section-box">
        <h3>新しいバージョン v${escHtml(remote.version)} が公開されました！</h3>
        <p style="font-size:12px;color:var(--brown-mid);">現在：v${GAME_META.version} → 最新：v${escHtml(remote.version)}</p>
        ${notes ? `<ul style="font-size:12px;padding-left:18px;margin:8px 0 0;">${notes}</ul>` : ''}
      </div>
      <button id="btn-apply-pwa-update" class="clay-btn btn-primary" style="width:100%;">
        ✨ 最新版へアップデート（再読み込み）
      </button>
    `;

    openModal(`🍊 ${GAME_META.title} アップデート`, html, (body) => {
      body.querySelector('#btn-apply-pwa-update')?.addEventListener('click', async () => {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update()));
        }
        location.reload();
      });
    });
  } catch {
    // オフライン時は静かにスキップ
  }
}
