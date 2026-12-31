import { getRealTimeSnapshot } from '../core/clock.js?v=1.8.0';
import { getGenderMeta, getStageLabel, store } from '../core/state.js?v=1.8.0';
import { PERSONALITIES, getCatalogItem } from '../world/catalogData.js?v=1.8.0';
import { cafeSim, getMaxSeats } from '../gameplay/cafeSim.js?v=1.8.0';
import { getAchievementStatuses, getUnclaimedInboxCount } from '../gameplay/collection.js?v=1.8.0';
import { isAdminUser } from '../firebase/auth.js?v=1.8.0';

let dismissedAnnouncement = '';

function getMoodText(capy) {
  if (!capy) return 'お迎え待ち';
  if (capy.sleeping) return '💤 すやすや';
  if (capy.inBath) return '♨️ うっとり';
  if (capy.hunger < 25) return '🥬 おなかすいた';
  if (capy.clean < 25) return '🫧 お風呂はいりたい';
  if (capy.energy < 25) return '🥱 ねむたい';
  if (capy.bond >= 75) return '🧡 だいすき';
  return '☺️ ごきげん';
}

export function initAnnouncementClose() {
  const btn = document.getElementById('btn-close-announcement');
  if (btn) {
    btn.addEventListener('click', () => {
      dismissedAnnouncement = store.getGlobalConfig().announcement || '';
      document.getElementById('announcement-banner')?.classList.add('hidden');
    });
  }
}

export function updateClockHUD(overrideHour = null) {
  const snap = getRealTimeSnapshot(overrideHour);
  const iconEl = document.getElementById('hud-time-icon');
  const timeEl = document.getElementById('hud-time-text');
  const phaseEl = document.getElementById('hud-phase-text');
  if (iconEl) iconEl.textContent = snap.icon;
  if (timeEl) timeEl.textContent = snap.timeText;
  if (phaseEl) phaseEl.textContent = snap.phaseLabel;
  return snap;
}

export function renderHUD(state = store.getState()) {
  const sceneKey = state.activeScene || 'home';
  const isHome = sceneKey === 'home';
  const isCafe = sceneKey === 'cafe';
  const isPark = sceneKey === 'park';

  const sceneLabel = document.getElementById('hud-scene-label');
  if (sceneLabel) {
    sceneLabel.textContent = isCafe
      ? state.cafe.name
      : isPark
      ? 'ネモフィラ公園'
      : 'マイホーム';
  }

  document.getElementById('actions-home')?.classList.toggle('hidden', !isHome);
  document.getElementById('actions-cafe')?.classList.toggle('hidden', !isCafe);
  document.getElementById('actions-park')?.classList.toggle('hidden', !isPark);

  document.querySelectorAll('.dock-btn[data-scene]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scene === sceneKey);
  });

  const coinsEl = document.getElementById('hud-coins');
  const ratingEl = document.getElementById('hud-rating');
  if (coinsEl) coinsEl.textContent = Math.floor(state.coins).toLocaleString();
  if (ratingEl) ratingEl.textContent = Number(state.cafe.rating || 1.0).toFixed(1);

  const inboxCount = getUnclaimedInboxCount(state);
  const claimableAch = getAchievementStatuses(state).filter((a) => a.claimable).length;
  const inboxDot = document.getElementById('inbox-dot');
  if (inboxDot) inboxDot.classList.toggle('hidden', inboxCount + claimableAch === 0);

  const adminBtn = document.getElementById('btn-open-admin');
  if (adminBtn) adminBtn.classList.toggle('hidden', !isAdminUser());

  const ann = (store.getGlobalConfig().announcement || '').trim();
  const annBanner = document.getElementById('announcement-banner');
  const annText = document.getElementById('announcement-text');
  if (annBanner && annText) {
    if (ann && ann !== dismissedAnnouncement) {
      annText.textContent = ann;
      annBanner.classList.remove('hidden');
    } else {
      annBanner.classList.add('hidden');
    }
  }

  const capy = store.getSelectedCapy();
  const nameEl = document.getElementById('capy-name');
  const genderEl = document.getElementById('capy-gender-tag');
  const stageEl = document.getElementById('capy-stage-tag');
  const persEl = document.getElementById('capy-personality');
  const moodEl = document.getElementById('capy-mood-label');
  const locEl = document.getElementById('capy-location-badge');

  if (!capy) {
    if (nameEl) nameEl.textContent = 'お迎えしよう！';
    if (genderEl) genderEl.classList.add('hidden');
    if (stageEl) stageEl.textContent = '0匹';
    if (persEl) persEl.textContent = 'ショップから購入';
    if (moodEl) moodEl.textContent = '🛒';
    if (locEl) {
      locEl.textContent = '🏠 おうち準備中';
      locEl.className = 'location-badge home';
    }
    setStatBar('hunger', 0);
    setStatBar('energy', 0);
    setStatBar('clean', 0);
    setStatBar('bond', 0);
  } else {
    const pers = getCatalogItem(PERSONALITIES, capy.personalityId);
    const gm = getGenderMeta(capy.gender);
    if (nameEl) nameEl.textContent = capy.name;
    if (genderEl) {
      genderEl.classList.remove('hidden');
      genderEl.textContent = gm.symbol;
      genderEl.style.background = gm.bg;
      genderEl.style.color = gm.color;
    }
    if (stageEl) stageEl.textContent = getStageLabel(capy.stage);
    if (persEl) persEl.textContent = `${pers.name}・第${capy.generation || 1}世代`;
    if (moodEl) moodEl.textContent = isPark ? '🩵 おでかけ満喫' : getMoodText(capy);
    if (locEl) {
      if (isPark) {
        locEl.textContent = '🩵 ネモフィラ公園';
        locEl.className = 'location-badge home';
      } else if (capy.assignedToCafe) {
        locEl.textContent = '☕ カフェ出勤中';
        locEl.className = 'location-badge cafe';
      } else {
        locEl.textContent = capy.inBath ? '♨️ ゆず湯中' : '🏠 おうち待機';
        locEl.className = 'location-badge home';
      }
    }
    setStatBar('hunger', capy.hunger);
    setStatBar('energy', capy.energy);
    setStatBar('clean', capy.clean);
    setStatBar('bond', capy.bond);
  }

  // カフェ営業モニター＆お客さん購入オファー通知ボタン
  const livePanel = document.getElementById('cafe-live-panel');
  const offerBtn = document.getElementById('btn-open-cafe-offer');
  const pendingOffer = cafeSim.getPendingOffer();

  if (livePanel) {
    const showLive = isCafe || (state.cafe.isOpen && !isPark) || Boolean(pendingOffer);
    livePanel.classList.toggle('hidden', !showLive);
    if (showLive) {
      const nameDisp = document.getElementById('cafe-name-display');
      const openBadge = document.getElementById('cafe-open-badge');
      const guestsEl = document.getElementById('cafe-guests-count');
      const salesEl = document.getElementById('cafe-today-sales');
      const staffEl = document.getElementById('cafe-staff-count');
      const tickerEl = document.getElementById('cafe-event-ticker');
      const toggleLabel = document.getElementById('label-cafe-toggle');

      const workers = state.capybaras.filter((c) => c.assignedToCafe).length;
      if (nameDisp) nameDisp.textContent = state.cafe.name;
      if (openBadge) {
        openBadge.textContent = state.cafe.isOpen ? '営業中' : '準備中';
        openBadge.className = `live-status ${state.cafe.isOpen ? 'open' : 'closed'}`;
      }
      if (guestsEl) guestsEl.textContent = `${cafeSim.getActiveGuests().length} / ${getMaxSeats(state)}`;
      if (salesEl) salesEl.textContent = `${Math.floor(state.cafe.todaySales).toLocaleString()} C`;
      if (staffEl) staffEl.textContent = `${workers} 匹`;
      if (tickerEl) tickerEl.textContent = cafeSim.getTicker();
      if (toggleLabel) toggleLabel.textContent = state.cafe.isOpen ? '営業終了' : '営業開始';
    }
  }

  if (offerBtn) {
    offerBtn.classList.toggle('hidden', !pendingOffer);
    if (pendingOffer) {
      offerBtn.textContent = `💌 ${pendingOffer.capyName}のお迎え提案あり！(${pendingOffer.offerPrice.toLocaleString()} C)`;
    }
  }
}

function setStatBar(key, value) {
  const v = Math.round(Math.max(0, Math.min(100, value || 0)));
  const bar = document.getElementById(`bar-${key}`);
  const val = document.getElementById(`val-${key}`);
  if (bar) bar.style.width = `${v}%`;
  if (val) val.textContent = String(v);
}
