import { GAME_META } from '../core/config.js?v=2.0.0';
import { openModal, showToast } from './modal.js?v=2.0.0';

let deferredPrompt = null;
const stateListeners = new Set();

export function isStandaloneApp() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function notify() {
  const info = getInstallState();
  stateListeners.forEach((fn) => fn(info));
}

// モジュール読込直後からChromeのインストールイベントを逃さず捕捉
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  notify();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  notify();
  showToast(`🎉 『${GAME_META.title}』をホーム画面にインストールしました！`, 3600);
});

export function getInstallState() {
  const installed = isStandaloneApp();
  const canPrompt = Boolean(deferredPrompt);
  const ios = isIosDevice();
  return {
    installed,
    canPrompt,
    ios,
    label: installed
      ? 'ホーム画面アプリで起動中 ✓'
      : canPrompt
      ? '📲 ホーム画面にアプリをインストール'
      : ios
      ? '📲 iPhoneのホーム画面に追加する方法'
      : '📲 ホーム画面にインストール / 手順を見る',
  };
}

export async function triggerPwaInstall() {
  if (isStandaloneApp()) {
    showToast(`すでに『${GAME_META.title}』アプリとして起動しています✨`);
    return { ok: true, status: 'installed' };
  }

  if (deferredPrompt) {
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        deferredPrompt = null;
        notify();
        return { ok: true, status: 'accepted' };
      }
      showToast('インストールはキャンセルされました。いつでも再試行できます！');
      return { ok: false, status: 'dismissed' };
    } catch (err) {
      console.warn('[PWA] prompt error:', err);
    }
  }

  // プロンプトが出せない環境（iOS Safari / すでにインストール済み / Chromeメニュー経由）のガイド表示
  const ios = isIosDevice();
  const guideHtml = ios
    ? `
      <div class="section-box">
        <h3>iPhone / iPad（Safari）での追加手順</h3>
        <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;color:var(--brown-dark);">
          <li>画面下部の <b>共有ボタン（□に↑）</b> をタップ</li>
          <li>メニューを下へスクロールして <b>「ホーム画面に追加」</b> をタップ</li>
          <li>右上の <b>「追加」</b> を押すと「${GAME_META.shortTitle}」アイコンが作成されます</li>
        </ol>
      </div>
    `
    : `
      <div class="section-box">
        <h3>Android Chrome で完全アプリとして入れる手順</h3>
        <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;color:var(--brown-dark);">
          <li>必ず <b>Chrome本体</b> でこのページを開きます（LINE等のアプリ内ブラウザ不可）</li>
          <li>右上の <b>⋮（メニュー）</b> → <b>「アプリをインストール」</b> または <b>「ホーム画面に追加」</b> をタップ</li>
          <li>すでにショートカットしか出ない場合は、一度ページを再読み込みして数秒待ってからメニューを開いてください</li>
        </ol>
      </div>
      <button id="btn-pwa-reload-retry" class="clay-btn btn-primary" style="width:100%;">
        🔄 最新アイコンを読み込み直す
      </button>
    `;

  openModal(`📲 ${GAME_META.title} のインストール`, guideHtml, (body) => {
    body.querySelector('#btn-pwa-reload-retry')?.addEventListener('click', () => {
      location.reload();
    });
  });

  return { ok: false, status: 'manual_guide' };
}

export function bindInstallButtons() {
  const titleBtn = document.getElementById('btn-title-install');
  const hudBtn = document.getElementById('btn-hud-install');

  const sync = (info) => {
    if (titleBtn) {
      titleBtn.classList.toggle('hidden', info.installed);
      titleBtn.textContent = info.canPrompt
        ? '📲 ホーム画面にアプリをインストール'
        : '📲 ホーム画面に追加（アプリ化）';
    }
    if (hudBtn) {
      // アプリ起動済みなら非表示、ブラウザ起動時のみ表示（インストール可能時は強調）
      hudBtn.classList.toggle('hidden', info.installed);
      hudBtn.classList.toggle('install-ready', info.canPrompt);
    }
  };

  titleBtn?.addEventListener('click', () => triggerPwaInstall());
  hudBtn?.addEventListener('click', () => triggerPwaInstall());

  stateListeners.add(sync);
  sync(getInstallState());
}
