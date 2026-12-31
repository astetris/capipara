import { GAME_META } from '../core/config.js?v=2.3.2';
import { getRealTimeSnapshot } from '../core/clock.js?v=2.3.2';
import { sound } from '../core/sound.js?v=2.3.2';
import { store } from '../core/state.js?v=2.3.2';
import { showToast } from './modal.js?v=2.3.2';

const FILTER_CSS = {
  none: 'none',
  warm: 'sepia(0.22) saturate(1.18) brightness(1.04)',
  pastel: 'contrast(0.92) brightness(1.08) saturate(1.15)',
  retro: 'sepia(0.45) contrast(1.06) brightness(0.96)',
};

export function initPhotoMode(canvas) {
  const hud = document.getElementById('game-hud');
  const overlay = document.getElementById('photo-overlay');
  const filterSelect = document.getElementById('photo-filter');
  const dateEl = document.getElementById('photo-wm-date');
  const btnOpen = document.getElementById('btn-toggle-photo');
  const btnExit = document.getElementById('btn-photo-exit');
  const btnShutter = document.getElementById('btn-photo-shutter');

  let active = false;

  const applyFilter = () => {
    const f = FILTER_CSS[filterSelect?.value || 'none'] || 'none';
    canvas.style.filter = active ? f : 'none';
  };

  const enter = () => {
    active = true;
    const snap = getRealTimeSnapshot();
    if (dateEl) dateEl.textContent = `${GAME_META.titleEn} • ${snap.dateText}`;
    hud?.classList.add('hidden');
    overlay?.classList.remove('hidden');
    applyFilter();
    showToast('カメラを自由に動かして撮影しよう📷');
  };

  const exit = () => {
    active = false;
    canvas.style.filter = 'none';
    overlay?.classList.add('hidden');
    hud?.classList.remove('hidden');
  };

  const capturePng = () => {
    sound.playShutter();
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');

    ctx.filter = FILTER_CSS[filterSelect?.value || 'none'] || 'none';
    ctx.drawImage(canvas, 0, 0, out.width, out.height);
    ctx.filter = 'none';

    // 透かしフレームにフルネーム「カピバラのパラダイス」を焼き込む
    const pad = Math.round(out.width * 0.025);
    const boxH = Math.max(54, Math.round(out.height * 0.075));
    const boxW = Math.max(250, Math.round(out.width * 0.34));
    ctx.fillStyle = 'rgba(255, 249, 239, 0.85)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, boxW, boxH, 16);
    ctx.fill();

    ctx.fillStyle = '#4A3121';
    ctx.font = `800 ${Math.round(boxH * 0.38)}px "M PLUS Rounded 1c", sans-serif`;
    ctx.fillText(GAME_META.title, pad + 16, pad + Math.round(boxH * 0.48));

    const snap = getRealTimeSnapshot();
    ctx.fillStyle = '#8C6649';
    ctx.font = `700 ${Math.round(boxH * 0.24)}px sans-serif`;
    ctx.fillText(`${GAME_META.titleEn}  ${snap.dateText} ${snap.timeText}`, pad + 16, pad + Math.round(boxH * 0.8));

    const link = document.createElement('a');
    link.download = `capipara_${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();

    store.mutate((s) => {
      s.stats.photosTaken += 1;
    });
    showToast('記念写真を保存しました！📸');
  };

  btnOpen?.addEventListener('click', enter);
  btnExit?.addEventListener('click', exit);
  filterSelect?.addEventListener('change', applyFilter);
  btnShutter?.addEventListener('click', capturePng);

  return { enter, exit };
}
