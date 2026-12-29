import * as THREE from 'three';
import { GAME_META } from './core/config.js';
import { getStageLabel, store } from './core/state.js';
import { sound } from './core/sound.js';
import { createRendererAndScene } from './graphics/scene.js';
import { CameraRig } from './graphics/camera.js';
import { LightingRig } from './graphics/lighting.js';
import { EffectsManager } from './graphics/effects.js';
import { HomeWorld } from './world/homeScene.js';
import { CafeWorld } from './world/cafeScene.js';
import {
  brushCapybara,
  petCapybara,
  tickRealTimeCare,
  toggleBath,
  toggleSleep,
} from './gameplay/care.js';
import { cafeSim } from './gameplay/cafeSim.js';
import {
  getCurrentUser,
  initAuth,
  signInAsGuest,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from './firebase/auth.js';
import { getFirebaseContext } from './firebase/client.js';
import { syncManager } from './firebase/sync.js';
import { initModalChrome, showToast } from './ui/modal.js';
import { initAnnouncementClose, renderHUD, updateClockHUD } from './ui/hud.js';
import {
  openAccountModal,
  openCollectionModal,
  openFeedModal,
  openInboxModal,
  openMenuModal,
  openShiftModal,
  openShopModal,
  openUpgradeModal,
  openVisitCafesModal,
} from './ui/modalsUI.js';
import { initPhotoMode } from './ui/photoMode.js';
import { checkAppUpdate } from './ui/updateModal.js';
import { initAdminDashboard } from './admin/adminUI.js';

function setLoading(percent, statusText) {
  const bar = document.getElementById('loading-bar');
  const txt = document.getElementById('loading-status');
  if (bar) bar.style.width = `${percent}%`;
  if (txt && statusText) txt.textContent = statusText;
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function bootstrap() {
  // バージョン表示の統一
  const vText = `v${GAME_META.version}`;
  const lv = document.getElementById('loading-version');
  const tv = document.getElementById('title-version-label');
  if (lv) lv.textContent = vText;
  if (tv) tv.textContent = `${GAME_META.title} ${vText}`;

  registerServiceWorker();
  initModalChrome();
  initAnnouncementClose();

  setLoading(30, '3Dクレイ箱庭を組み立てています...');

  const canvas = document.getElementById('game-canvas');
  const { renderer, scene, resize, setQuality } = createRendererAndScene(canvas);
  const cameraRig = new CameraRig(canvas);
  const lightingRig = new LightingRig(scene);
  const effects = new EffectsManager(scene);

  const homeWorld = new HomeWorld(scene, lightingRig, effects);
  const cafeWorld = new CafeWorld(scene, lightingRig, effects);

  window.addEventListener('resize', () => resize(cameraRig.camera));
  resize(cameraRig.camera);

  initPhotoMode(canvas);
  const adminDash = initAdminDashboard({
    onClosed: () => renderHUD(),
  });

  // シーン切替ヘルパー
  let lastSceneKey = null;
  function applyActiveScene(state, immediate = false) {
    const key = state.activeScene || 'home';
    const changed = key !== lastSceneKey;
    lastSceneKey = key;

    homeWorld.setVisible(key === 'home');
    cafeWorld.setVisible(key === 'cafe');

    if (changed) {
      if (key === 'cafe') cafeWorld.registerLamps();
      else homeWorld.registerLamps();
      cameraRig.setScenePreset(key, immediate);
      const snap = updateClockHUD(state.settings.timeOverride);
      lightingRig.updateByTime(snap.decimalHour, true);
    }

    homeWorld.syncState(state);
    cafeWorld.syncState(state, cafeSim.getActiveGuests());
  }

  // ストア購読：状態が変わるたびに3D＆HUDを自動反映
  store.subscribe((state) => {
    setQuality(state.settings.highQuality);
    sound.setEnabled(state.settings.soundEnabled);
    applyActiveScene(state, false);
    renderHUD(state);
  });

  // カフェイベント演出（自動接客含む）
  cafeSim.onEvent((evt) => {
    const state = store.getState();
    cafeWorld.syncState(state, cafeSim.getActiveGuests());
    renderHUD(state);

    if (evt.type === 'served' && state.activeScene === 'cafe') {
      const pos = cafeWorld.getGuestWorldPosition(evt.guestUid);
      effects.spawnBurst('coin', pos, 5);
      effects.spawnFloatingText(pos, `+${evt.earned} C 🪙`, cameraRig.camera, '#FFE680');
      if (!evt.isAuto) sound.playCoin();
    }
  });

  // 3D空間上のタップ（カピバラなでなで / カフェ客タップ接客）
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0;
  let downY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return; // カメラ回転ドラッグは無視
    const hudVisible = !document.getElementById('game-hud')?.classList.contains('hidden');
    if (!hudVisible) return;

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, cameraRig.camera);

    const state = store.getState();
    const activeWorld = state.activeScene === 'cafe' ? cafeWorld : homeWorld;
    const hits = raycaster.intersectObjects(activeWorld.getPickableMeshes(), false);
    if (!hits.length) return;

    const hitObj = hits[0].object;

    // カフェのお客さんタップで即接客
    if (hitObj.userData.guestUid) {
      const res = cafeSim.serveGuest(hitObj.userData.guestUid, false);
      showToast(res.message);
      return;
    }

    // カピバラタップで選択＆ぷにっとなでなで
    if (hitObj.userData.capyId) {
      const cid = hitObj.userData.capyId;
      if (state.selectedCapyId !== cid) {
        store.mutate((s) => {
          s.selectedCapyId = cid;
        }, { save: false });
      }
      performPetAction(cid);
    }
  });

  function getActorHeadPos(capyId) {
    const state = store.getState();
    const actor =
      state.activeScene === 'cafe' ? cafeWorld.getActor(capyId) : homeWorld.getActor(capyId);
    if (actor) return { actor, pos: actor.getHeadWorldPosition() };
    return { actor: null, pos: new THREE.Vector3(0, 1.3, 0) };
  }

  function notifyPromotion(promotedStage, capyId) {
    if (!promotedStage) return;
    const { pos } = getActorHeadPos(capyId);
    sound.playFanfare();
    effects.spawnBurst('sparkle', pos, 10);
    showToast(`🎉 成長しました！新ステージ：${getStageLabel(promotedStage)}`, 3600);
  }

  function performPetAction(capyId = null) {
    const res = petCapybara(capyId);
    if (!res.ok) {
      showToast(res.message);
      openShopModal('adopt');
      return;
    }
    sound.playPet();
    const { actor, pos } = getActorHeadPos(res.capyId);
    actor?.triggerSquish(0.24);
    effects.spawnBurst('heart', pos, 5);
    effects.spawnFloatingText(pos, `なつき +${res.bondGain} 🧡`, cameraRig.camera, '#FFD7C4');
    notifyPromotion(res.promotedStage, res.capyId);
  }

  // --- HUDボタン配線 ---

  document.getElementById('btn-prev-capy')?.addEventListener('click', () => cycleSelectedCapy(-1));
  document.getElementById('btn-next-capy')?.addEventListener('click', () => cycleSelectedCapy(1));

  function cycleSelectedCapy(dir) {
    const state = store.getState();
    if (state.capybaras.length <= 1) return;
    const idx = state.capybaras.findIndex((c) => c.id === state.selectedCapyId);
    const nextIdx = (idx + dir + state.capybaras.length) % state.capybaras.length;
    const nextCapy = state.capybaras[nextIdx];
    store.mutate((s) => {
      s.selectedCapyId = nextCapy.id;
    }, { save: false });
    sound.playPop();
    const { actor } = getActorHeadPos(nextCapy.id);
    if (actor) cameraRig.focusOnPoint(actor.root.position);
  }

  // マイホームアクション
  document.querySelectorAll('#actions-home [data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.action;
      if (act === 'pet') {
        performPetAction();
      } else if (act === 'feed') {
        openFeedModal((res) => {
          const { actor, pos } = getActorHeadPos(res.capyId);
          actor?.triggerSquish(0.2);
          effects.spawnBurst('sparkle', pos, 6);
          effects.spawnFloatingText(pos, `${res.food.emoji} もぐもぐ！`, cameraRig.camera);
          notifyPromotion(res.promotedStage, res.capyId);
        });
      } else if (act === 'bath') {
        const res = toggleBath();
        showToast(res.message);
        if (res.ok) {
          sound.playSplash();
          const { actor, pos } = getActorHeadPos(res.capyId);
          actor?.triggerSquish(0.18);
          effects.spawnBurst('splash', pos, 7);
          effects.spawnFloatingText(pos, res.entering ? '♨️ ぽかぽか〜' : '✨ さっぱり！', cameraRig.camera);
          notifyPromotion(res.promotedStage, res.capyId);
        }
      } else if (act === 'brush') {
        const res = brushCapybara();
        showToast(res.message);
        if (res.ok) {
          sound.playPop();
          const { actor, pos } = getActorHeadPos(res.capyId);
          actor?.triggerSquish(0.16);
          effects.spawnBurst('sparkle', pos, 7);
          effects.spawnFloatingText(pos, '✨ ふわふわ！', cameraRig.camera);
          notifyPromotion(res.promotedStage, res.capyId);
        }
      } else if (act === 'sleep') {
        const res = toggleSleep();
        showToast(res.message);
        if (res.ok) {
          sound.playPop();
          const { pos } = getActorHeadPos(res.capyId);
          effects.spawnBurst('zzz', pos, 4);
        }
      } else if (act === 'decorate') {
        sound.playPop();
        openShopModal('furn');
      }
    });
  });

  // カフェアクション
  document.querySelectorAll('#actions-cafe [data-cafe-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.cafeAction;
      if (act === 'toggleOpen') {
        const res = cafeSim.toggleOpen();
        showToast(res.message);
        if (res.ok) sound.playPop();
        else if (res.needShift) openShiftModal();
      } else if (act === 'serve') {
        const res = cafeSim.serveGuest(null, false);
        showToast(res.message);
      } else if (act === 'shift') {
        sound.playPop();
        openShiftModal();
      } else if (act === 'menu') {
        sound.playPop();
        openMenuModal();
      } else if (act === 'upgrade') {
        sound.playPop();
        openUpgradeModal();
      } else if (act === 'visit') {
        sound.playPop();
        openVisitCafesModal();
      }
    });
  });

  // メインドック（シーン切替・ショップ・図鑑）
  document.querySelectorAll('.dock-btn[data-scene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextScene = btn.dataset.scene;
      sound.playPop();
      store.mutate((s) => {
        s.activeScene = nextScene;
      }, { save: false });
    });
  });

  document.querySelectorAll('.dock-btn[data-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playPop();
      if (btn.dataset.modal === 'shop') {
        openShopModal('adopt', {
          onAdopted: (capy) => {
            const { pos } = getActorHeadPos(capy.id);
            effects.spawnBurst('heart', pos, 8);
          },
        });
      } else if (btn.dataset.modal === 'collection') {
        openCollectionModal();
      }
    });
  });

  // ヘッダー＆サイドツール
  document.getElementById('btn-camera-reset')?.addEventListener('click', () => {
    sound.playPop();
    cameraRig.resetView();
  });

  const soundBtn = document.getElementById('btn-toggle-sound');
  soundBtn?.addEventListener('click', () => {
    const next = !store.getState().settings.soundEnabled;
    store.mutate((s) => {
      s.settings.soundEnabled = next;
    });
    soundBtn.textContent = next ? '🔊' : '🔇';
    if (next) sound.playPop();
  });

  document.getElementById('btn-open-inbox')?.addEventListener('click', () => {
    sound.playPop();
    openInboxModal();
  });

  document.getElementById('btn-open-admin')?.addEventListener('click', () => {
    sound.playPop();
    adminDash.open();
  });

  document.getElementById('btn-title-admin')?.addEventListener('click', () => {
    adminDash.open();
  });

  document.getElementById('btn-open-account')?.addEventListener('click', () => {
    sound.playPop();
    openAccountModal({
      onLoggedOut: () => showTitleScreen(),
      onResetDone: () => openShopModal('adopt'),
      onQualityChange: (hq) => setQuality(hq),
      onTimeOverrideChange: (val) => {
        const snap = updateClockHUD(val);
        lightingRig.updateByTime(snap.decimalHour, true);
      },
      onOpenAdmin: () => adminDash.open(),
    });
  });

  // --- タイトル＆ログインフロー ---
  const loadingEl = document.getElementById('loading-screen');
  const titleEl = document.getElementById('title-screen');
  const hudEl = document.getElementById('game-hud');

  function showTitleScreen() {
    hudEl?.classList.add('hidden');
    titleEl?.classList.remove('hidden');
    const banner = document.getElementById('auth-status-banner');
    if (banner) banner.textContent = getFirebaseContext().statusText;
  }

  async function enterGame(user) {
    titleEl?.classList.add('hidden');
    loadingEl?.classList.remove('hidden');
    setLoading(75, 'セーブデータを同期しています...');

    await syncManager.start(user);
    const state = store.getState();

    applyActiveScene(state, true);
    const snap = updateClockHUD(state.settings.timeOverride);
    lightingRig.updateByTime(snap.decimalHour, true);
    renderHUD(state);

    if (soundBtn) soundBtn.textContent = state.settings.soundEnabled ? '🔊' : '🔇';

    setLoading(100, '準備完了！');
    setTimeout(() => {
      loadingEl?.classList.add('hidden');
      hudEl?.classList.remove('hidden');

      // カピバラが0匹なら、最初のお迎え体験からスタート！
      if (store.getState().capybaras.length === 0) {
        showToast('ようこそ『カピバラのパラダイス』へ！最初のカピバラをお迎えしよう🍊', 3800);
        openShopModal('adopt', {
          onAdopted: (capy) => {
            const { actor, pos } = getActorHeadPos(capy.id);
            actor?.triggerSquish(0.28);
            effects.spawnBurst('heart', pos, 10);
          },
        });
      }
      checkAppUpdate();
    }, 260);
  }

  // ログインボタンイベント
  document.getElementById('btn-login-google')?.addEventListener('click', async () => {
    const res = await signInWithGoogle();
    if (res.ok) {
      if (res.notice) showToast(res.notice);
      await enterGame(res.user);
    } else {
      showToast(res.message, 4500);
    }
  });

  document.getElementById('btn-login-apple')?.addEventListener('click', async () => {
    const res = await signInWithApple();
    if (res.ok) await enterGame(res.user);
    else showToast(res.message, 5000);
  });

  document.getElementById('btn-login-guest')?.addEventListener('click', async () => {
    const res = await signInAsGuest();
    if (res.ok) await enterGame(res.user);
    else showToast(res.message, 4000);
  });

  document.getElementById('btn-login-email-toggle')?.addEventListener('click', () => {
    document.getElementById('email-auth-box')?.classList.toggle('hidden');
  });

  document.getElementById('btn-email-signin')?.addEventListener('click', async () => {
    const email = document.getElementById('auth-email')?.value || '';
    const pw = document.getElementById('auth-password')?.value || '';
    const res = await signInWithEmail(email, pw);
    if (res.ok) await enterGame(res.user);
    else showToast(res.message, 4000);
  });

  document.getElementById('btn-email-signup')?.addEventListener('click', async () => {
    const email = document.getElementById('auth-email')?.value || '';
    const pw = document.getElementById('auth-password')?.value || '';
    const res = await signUpWithEmail(email, pw);
    if (res.ok) {
      showToast('アカウントを作成しました！🎉');
      await enterGame(res.user);
    } else {
      showToast(res.message, 4000);
    }
  });

  // 初期認証＆起動判定
  setLoading(55, 'アカウント状態を確認中...');
  const initialUser = await initAuth();

  // タイトル背景でも3Dマイホームを綺麗に見せておく
  applyActiveScene(store.getState(), true);
  const initSnap = updateClockHUD(null);
  lightingRig.updateByTime(initSnap.decimalHour, true);

  if (initialUser) {
    await enterGame(initialUser);
  } else {
    setLoading(100, '準備完了');
    setTimeout(() => {
      loadingEl?.classList.add('hidden');
      showTitleScreen();
    }, 250);
  }

  // --- メイン 60fps レンダーループ ＋ 1秒リアルタイムティック ---
  const clock = new THREE.Clock();
  let careAccumulator = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.08, clock.getDelta());

    cameraRig.update(dt);
    homeWorld.update(dt);
    cafeWorld.update(dt);
    cafeSim.update(dt);
    effects.update(dt);

    // 1秒ごとにリアタイ育成・時計・ライティングを更新
    careAccumulator += dt;
    if (careAccumulator >= 1.0) {
      const step = careAccumulator;
      careAccumulator = 0;
      if (getCurrentUser()) {
        tickRealTimeCare(step);
      }
      const snap = updateClockHUD(store.getState().settings.timeOverride);
      lightingRig.updateByTime(snap.decimalHour);
    }

    renderer.render(scene, cameraRig.camera);
  }
  animate();
}

bootstrap();
