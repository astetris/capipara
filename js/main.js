import { initGiftInboxEnhancer } from './ui/giftInboxEnhancer.js?v=2.2.2';
import { initUltraGraphics } from './graphics/ultraGraphics.js?v=2.2.2';
import { initWorldDecor } from './world/worldDecor.js?v=2.2.2';
import { initSeasonSystem } from './graphics/seasonSystem.js?v=2.2.2';
import { initFriendVisit } from './world/friendVisit.js?v=2.2.2';
import * as THREE from 'three';
import { GAME_META } from './core/config.js?v=2.2.2';
import { getStageLabel, store } from './core/state.js?v=2.2.2';
import { sound } from './core/sound.js?v=2.2.2';
import { createRendererAndScene } from './graphics/scene.js?v=2.2.2';
import { CameraRig } from './graphics/camera.js?v=2.2.2';
import { LightingRig } from './graphics/lighting.js?v=2.2.2';
import { EffectsManager } from './graphics/effects.js?v=2.2.2';
import { HomeWorld } from './world/homeScene.js?v=2.2.2';
import { CafeWorld } from './world/cafeScene.js?v=2.2.2';
import { ParkWorld } from './world/parkScene.js?v=2.2.2';
import {
  explorePark,
  petCapybara,
  tickRealTimeCare,
  toggleBath,
  toggleSleep,
} from './gameplay/care.js?v=2.2.2';
import { cafeSim } from './gameplay/cafeSim.js?v=2.2.2';
import { SnackTossGame } from './gameplay/snackGame.js?v=2.2.2';
import {
  getCurrentUser,
  initAuth,
  signInAsGuest,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from './firebase/auth.js?v=2.2.2';
import { getFirebaseContext } from './firebase/client.js?v=2.2.2';
import { presenceManager } from './firebase/presence.js?v=2.2.2';
import { syncManager } from './firebase/sync.js?v=2.2.2';
import { initModalChrome, openModal, showToast } from './ui/modal.js?v=2.2.2';
import { initAnnouncementClose, renderHUD, updateClockHUD } from './ui/hud.js?v=2.2.2';
import {
  openAccountModal,
  openCapyDetailModal,
  openCollectionModal,
  openFeedModal,
  openInboxModal,
  openMenuModal,
  openShiftModal,
  openShopModal,
  openUpgradeModal,
  openVisitCafesModal,
} from './ui/modalsUI.js?v=2.2.2';
import { openMiniGameHub } from './ui/miniGamesUI.js?v=2.2.2';
import { openBreedingModal, openCafeOfferModal, openTradeModal } from './ui/breedTradeUI.js?v=2.2.2';
import { initPhotoMode } from './ui/photoMode.js?v=2.2.2';
import { checkAppUpdate } from './ui/updateModal.js?v=2.2.2';
import { bindInstallButtons } from './ui/pwaInstall.js?v=2.2.2';
import { initAdminDashboard } from './admin/adminUI.js?v=2.2.2';


function withTimeout(promise, ms, fallback = null) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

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
  const vText = `v${GAME_META.version}`;
  const lv = document.getElementById('loading-version');
  const tv = document.getElementById('title-version-label');
  if (lv) lv.textContent = vText;
  if (tv) tv.textContent = `${GAME_META.title} ${vText}`;

  const unlockOnce = () => {
    sound.unlockAudio();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  registerServiceWorker();
  initModalChrome();
  sound.onTrackChange = (title) => {
    if (store.getState().settings.bgmEnabled !== false) {
      showToast(`♪ BGM: ${title}`, 2400);
    }
  };
  initAnnouncementClose();
  bindInstallButtons();

  setLoading(30, 'リアル3Dカピバラ＆箱庭を構築中...');

  const canvas = document.getElementById('game-canvas');
  const { renderer, scene, resize, setQuality } = createRendererAndScene(canvas);
  const cameraRig = new CameraRig(canvas);
  window.__capiparaCamera = cameraRig.camera;
  window.__capiparaSound = sound;
  const lightingRig = new LightingRig(scene);
  const effects = new EffectsManager(scene);
  window.__capiparaEffects = effects;

  const homeWorld = new HomeWorld(scene, lightingRig, effects);
  const cafeWorld = new CafeWorld(scene, lightingRig, effects);
  const parkWorld = new ParkWorld(scene, lightingRig, effects);
  const snackGame = new SnackTossGame(scene, cameraRig, effects);

  window.addEventListener('resize', () => resize(cameraRig.camera));
  resize(cameraRig.camera);

  const photoMode = initPhotoMode(canvas);
  const adminDash = initAdminDashboard({
    onClosed: () => renderHUD(),
  });

  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  let lastSceneKey = null;
  function applyActiveScene(state, immediate = false) {
    const key = state.activeScene || 'home';
    const changed = key !== lastSceneKey;
    lastSceneKey = key;

    homeWorld.setVisible(key === 'home');
    cafeWorld.setVisible(key === 'cafe');
    parkWorld.setVisible(key === 'park');

    if (changed) {
      if (snackGame.isRunning()) snackGame.stop(true);
      if (key === 'cafe') cafeWorld.registerLamps();
      else if (key === 'park') parkWorld.registerLamps();
      else homeWorld.registerLamps();

      cameraRig.setScenePreset(key, immediate);
      sound.setBgmScene(key);
      presenceManager.heartbeat(true);

      const snap = updateClockHUD(state.settings.timeOverride);
      window.__capiparaHour = snap.decimalHour;
      lightingRig.updateByTime(snap.decimalHour, true);
      sound.setBgmTimePhase(snap.phase);
    }

    homeWorld.syncState(state);
    cafeWorld.syncState(state, cafeSim.getActiveGuests());
    parkWorld.syncState(state);
  }

  store.subscribe((state) => {
    setQuality(state.settings.highQuality);
    sound.setEnabled(state.settings.soundEnabled);
    sound.setBgmEnabled(state.settings.bgmEnabled !== false);
    applyActiveScene(state, false);
    renderHUD(state);
  });

  // カフェイベント（接客＆お客さんからのカピバラ購入オファー）
  cafeSim.onEvent((evt) => {
    const state = store.getState();
    cafeWorld.syncState(state, cafeSim.getActiveGuests());
    renderHUD(state);

    if (evt.type === 'served' && state.activeScene === 'cafe') {
      const pos = cafeWorld.getGuestWorldPosition(evt.guestUid);
      effects.spawnBurst('coin', pos, 5);
      effects.spawnFloatingText(pos, `+${evt.earned} C 🪙`, cameraRig.camera, '#FFE680');
      if (!evt.isAuto) sound.playCoin();
    } else if (evt.type === 'purchaseOffer') {
      sound.playFanfare();
      showToast(`💌 お客さんから「${evt.offer.capyName}をお迎えしたい！」と提案が来ました！`, 4200);
      const modalClosed = document.getElementById('modal-backdrop')?.classList.contains('hidden');
      if (state.activeScene === 'cafe' && modalClosed) {
        openCafeOfferModal(evt.offer, { onResolved: () => renderHUD() });
      }
    }
  });

  const hudEl = document.getElementById('game-hud');
  const mgHudEl = document.getElementById('minigame-hud');

  function startSnackMiniGame() {
    const state = store.getState();
    // カフェ画面にいる場合は自動でネモフィラ公園へ移動して3Dおやつ投げ開始
    if (state.activeScene === 'cafe') {
      store.mutate((s) => {
        s.activeScene = 'park';
      }, { save: false });
    }

    const isPark = store.getState().activeScene === 'park';
    if (!isPark) {
      store.mutate((s) => {
        for (const c of s.capybaras) {
          if (!c.assignedToCafe) {
            c.inBath = false;
            c.sleeping = false;
          }
        }
      }, { save: false });
    }

    const getActors = () => (isPark ? parkWorld.getAllActors() : homeWorld.getAllActors());
    if (getActors().length === 0) {
      showToast('カピバラがいるエリアでおやつ投げを遊んでね！');
      return;
    }

    const res = snackGame.start({
      getActors,
      onUpdateUI: ({ timeLeft, score, combo, nextSnack }) => {
        const tEl = document.getElementById('mg-time');
        const sEl = document.getElementById('mg-score');
        const cEl = document.getElementById('mg-combo');
        const eEl = document.getElementById('mg-next-emoji');
        const nEl = document.getElementById('mg-next-name');
        if (tEl) tEl.textContent = `${timeLeft.toFixed(1)}s`;
        if (sEl) sEl.textContent = String(score);
        if (cEl) cEl.textContent = `${combo} 連続`;
        if (eEl && nextSnack) eEl.textContent = nextSnack.emoji;
        if (nEl && nextSnack) nEl.textContent = nextSnack.name;
      },
      onFinish: ({ aborted, score, catches, rewardCoins, isNewRecord }) => {
        mgHudEl?.classList.add('hidden');
        hudEl?.classList.remove('hidden');
        if (aborted) return;

        openModal(
          '🍉 おやつ投げキャッチ 結果発表！',
          `
          <div class="section-box" style="text-align:center;">
            ${isNewRecord ? '<div class="mini-tag" style="margin-bottom:6px;display:inline-block;">🎉 NEW RECORD!</div>' : ''}
            <div style="font-size:32px;font-weight:900;color:var(--brown-dark);">${score} 点</div>
            <p style="margin:6px 0 0;font-size:13px;color:var(--brown-mid);">
              キャッチ回数：<b>${catches} 回</b> / 獲得コイン：<b>+${rewardCoins} C 🪙</b><br>
              カピバラのなつき度＆経験値もアップしました！
            </p>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button id="btn-mg-retry" class="clay-btn btn-primary">もう一回あそぶ🍉</button>
            <button id="btn-mg-close-res" class="clay-btn btn-secondary">もどる</button>
          </div>
          `,
          (body) => {
            body.querySelector('#btn-mg-retry')?.addEventListener('click', () => {
              document.getElementById('modal-close')?.click();
              startSnackMiniGame();
            });
            body.querySelector('#btn-mg-close-res')?.addEventListener('click', () => {
              document.getElementById('modal-close')?.click();
            });
          }
        );
      },
    });

    if (res.ok) {
      hudEl?.classList.add('hidden');
      mgHudEl?.classList.remove('hidden');
      showToast('地面をタップしておやつを投げよう！空中キャッチで高得点🍉', 3200);
    } else if (res.message) {
      showToast(res.message);
    }
  }

  document.getElementById('btn-mg-throw')?.addEventListener('click', () => snackGame.throwSnack(null));
  document.getElementById('btn-mg-quit')?.addEventListener('click', () => snackGame.stop(true));

  // 3D空間タップ判定
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0;
  let downY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, cameraRig.camera);

    if (snackGame.isRunning()) {
      const targetPt = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, targetPt)) {
        snackGame.throwSnack(targetPt);
      }
      return;
    }

    const hudVisible = !hudEl?.classList.contains('hidden');
    if (!hudVisible) return;

    const state = store.getState();
    const activeWorld =
      state.activeScene === 'cafe'
        ? cafeWorld
        : state.activeScene === 'park'
        ? parkWorld
        : homeWorld;

    const hits = raycaster.intersectObjects(activeWorld.getPickableMeshes(), false);
    if (!hits.length) {
      // TAP_BATH_V191: 温泉タップでそのまま入浴、地面タップでそこまで走ってくる！
      if (state.activeScene === 'home' || state.activeScene === 'park') {
        const sel = store.getSelectedCapy();
        const actor = sel
          ? (state.activeScene === 'park' ? parkWorld.getActor(sel.id) : homeWorld.getActor(sel.id))
          : null;

        // 1. おうちシーンで温泉をタップしたか判定（湯面高さ y=0.62 と地面の両方で広く判定）
        if (state.activeScene === 'home' && sel && actor) {
          const bathPos = homeWorld.getBathPosition?.();
          if (bathPos) {
            const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.62);
            const wPt = new THREE.Vector3();
            const gPt = new THREE.Vector3();
            const hitWater = raycaster.ray.intersectPlane(waterPlane, wPt)
              && Math.hypot(wPt.x - bathPos.x, wPt.z - bathPos.z) <= 1.58;
            const hitBase = raycaster.ray.intersectPlane(groundPlane, gPt)
              && Math.hypot(gPt.x - bathPos.x, gPt.z - bathPos.z) <= 1.68;
            if (hitWater || hitBase) {
              const res = homeWorld.sendCapyToBath?.(sel.id);
              if (res === 'heading') {
                sound.playPop();
                effects.spawnBurst('heart', new THREE.Vector3(bathPos.x, 0.9, bathPos.z), 4);
                showToast(`♨️ ${sel.name}が温泉に向かってるよ！`);
              } else if (res === 'already') {
                sound.playSplash();
                effects.spawnBurst('heart', new THREE.Vector3(bathPos.x, 1.0, bathPos.z), 4);
                showToast(`♨️ ${sel.name}は気持ちよさそうに温まってるよ！`);
              } else if (res === 'sleeping') {
                showToast(`💤 ${sel.name}はすやすや眠っているよ`);
              }
              return;
            }
          }
        }

        // 2. 地面タップ呼び寄せ（自律入浴中なら自動で温泉から上がって走ってくる！）
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(groundPlane, pt)) {
          const lim = state.activeScene === 'park' ? 5.2 : 3.4;
          if (Math.hypot(pt.x, pt.z) <= lim && actor && !actor.inBath && !actor.sleeping) {
            actor.setMoveTarget(pt.x, pt.z, 1.12, true);
            actor.triggerHop?.(0.14);
            effects.spawnBurst('sparkle', new THREE.Vector3(pt.x, 0.25, pt.z), 4);
            sound.playPop();
          }
        }
      }
      return;
    }

    const hitObj = hits[0].object;
    if (hitObj.userData.guestUid) {
      const res = cafeSim.serveGuest(hitObj.userData.guestUid, false);
      showToast(res.message);
      return;
    }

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
      state.activeScene === 'cafe'
        ? cafeWorld.getActor(capyId)
        : state.activeScene === 'park'
        ? parkWorld.getActor(capyId)
        : homeWorld.getActor(capyId);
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
    actor?.triggerSquish(0.18);
    effects.spawnBurst('heart', pos, 5);
    effects.spawnFloatingText(pos, `なつき +${res.bondGain} 🧡`, cameraRig.camera, '#FFD7C4');
    notifyPromotion(res.promotedStage, res.capyId);
  }

  // --- HUDボタン配線 ---
  document.getElementById('btn-open-capy-detail')?.addEventListener('click', () => {
    sound.playPop();
    openCapyDetailModal({
      onBrushed: (res) => {
        const { actor, pos } = getActorHeadPos(res.capyId);
        actor?.triggerShake();
        effects.spawnBurst('sparkle', pos, 7);
      },
      onOpenBreed: () => openBreedingModal({
        onBorn: (res) => {
          const { pos } = getActorHeadPos(res.baby.id);
          effects.spawnBurst('sparkle', pos, 10);
        },
      }),
    });
  });

  document.getElementById('btn-quick-sit')?.addEventListener('click', () => {
    const sel = store.getSelectedCapy();
    if (!sel) {
      showToast('まずはカピバラをお迎えしよう！');
      return;
    }
    if (sel.inBath || sel.sleeping) {
      showToast(sel.inBath ? 'ゆず湯でくつろぎ中だよ♨️' : 'すやすや眠っているよ💤');
      return;
    }
    const { actor, pos } = getActorHeadPos(sel.id);
    if (!actor || !actor.cycleManualPosture) {
      showToast('このエリアでは今ポーズを変えられません。');
      return;
    }
    const next = actor.cycleManualPosture();
    const msgMap = {
      sit: `🪑 ${sel.name}がちょこんとお座りした！`,
      lie: `🧡 ${sel.name}がぺたんと香箱伏せした！`,
      stretch: `✨ ${sel.name}がぐーっと気持ちよくのび〜！`,
      stand: `🐾 ${sel.name}が立ち上がった！`,
    };
    sound.playPop();
    effects.spawnBurst('heart', pos, 3);
    showToast(msgMap[next] || 'ポーズを切り替えました！');
  });

  document.getElementById('btn-quick-sleep')?.addEventListener('click', () => {
    const res = toggleSleep();
    showToast(res.message);
    if (res.ok) {
      sound.playPop();
      const { pos } = getActorHeadPos(res.capyId);
      effects.spawnBurst('zzz', pos, 4);
    }
  });

  document.getElementById('btn-toggle-status-card')?.addEventListener('click', (e) => {
    const card = document.getElementById('capy-status-card');
    if (!card) return;
    const isCollapsed = card.classList.toggle('collapsed');
    e.currentTarget.textContent = isCollapsed ? '▾' : '▴';
    sound.playPop();
  });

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

  document.getElementById('btn-open-trade-top')?.addEventListener('click', () => {
    sound.playPop();
    openTradeModal();
  });

  document.getElementById('btn-open-cafe-offer')?.addEventListener('click', () => {
    sound.playPop();
    openCafeOfferModal(cafeSim.getPendingOffer(), { onResolved: () => renderHUD() });
  });

  // マイホームアクション
  document.querySelectorAll('#actions-home [data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.action;
      if (act === 'pet') {
        performPetAction();
      } else if (act === 'feed') {
        openFeedModal((res) => {
          const { actor, pos } = getActorHeadPos(res.capyId);
          actor?.triggerSquish(0.16);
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
          if (!res.entering) actor?.triggerShake();
          effects.spawnBurst('splash', pos, 7);
          effects.spawnFloatingText(pos, res.entering ? '♨️ ぽかぽか〜' : '✨ ブルブルさっぱり！', cameraRig.camera);
          notifyPromotion(res.promotedStage, res.capyId);
        }
      } else if (act === 'breed') {
        sound.playPop();
        openBreedingModal({
          onBorn: (res) => {
            const { pos } = getActorHeadPos(res.baby.id);
            effects.spawnBurst('sparkle', pos, 10);
          },
        });
      } else if (act === 'minigames') {
        sound.playPop();
        openMiniGameHub({ onStartSnackToss: startSnackMiniGame });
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
        openVisitCafesModal({ onOpenTrade: () => openTradeModal() });
      }
    });
  });

  // ネモフィラ公園アクション
  document.querySelectorAll('#actions-park [data-park-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.parkAction;
      if (act === 'minigames') {
        sound.playPop();
        openMiniGameHub({ onStartSnackToss: startSnackMiniGame });
      } else if (act === 'explore') {
        const res = explorePark();
        showToast(res.message, 3400);
        if (res.ok) {
          sound.playCoin();
          const { actor, pos } = getActorHeadPos(res.capyId);
          actor?.triggerSquish(0.2);
          effects.spawnBurst('sparkle', pos, 8);
        }
      } else if (act === 'rally') {
        sound.playPop();
        parkWorld.rallyAllToCenter();
        showToast('みんながのんびり中央へ集まってきた🩵');
      } else if (act === 'pet') {
        performPetAction();
      } else if (act === 'trade') {
        sound.playPop();
        openTradeModal();
      } else if (act === 'photo') {
        photoMode.enter();
      }
    });
  });

  // メインドック
  document.querySelectorAll('.dock-btn[data-scene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextScene = btn.dataset.scene;
      sound.playPop();
      store.mutate((s) => {
        s.activeScene = nextScene;
        if (nextScene === 'park') {
          s.stats.parkVisits = (s.stats.parkVisits || 0) + 1;
        }
      }, { save: nextScene === 'park' });
      if (nextScene === 'park') showToast('ネモフィラ公園へおでかけしました！🩵');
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

  // サイドツール
  document.getElementById('btn-camera-reset')?.addEventListener('click', () => {
    sound.playPop();
    cameraRig.resetView();
  });

  const bgmBtn = document.getElementById('btn-toggle-bgm');
  const soundBtn = document.getElementById('btn-toggle-sound');

  const syncAudioButtons = () => {
    const st = store.getState().settings;
    const bgmOn = st.bgmEnabled !== false;
    if (bgmBtn) {
      bgmBtn.textContent = bgmOn ? '🎵' : '🔇';
      bgmBtn.classList.toggle('off', !bgmOn);
    }
    if (soundBtn) {
      soundBtn.textContent = st.soundEnabled ? '🔊' : '🔈';
      soundBtn.classList.toggle('off', !st.soundEnabled);
    }
  };

  bgmBtn?.addEventListener('click', () => {
    sound.unlockAudio();
    const next = store.getState().settings.bgmEnabled === false;
    store.mutate((s) => {
      s.settings.bgmEnabled = next;
    });
    syncAudioButtons();
    showToast(next ? `🎵 BGM ON: ${sound.getCurrentTrackTitle()}` : 'BGM OFF');
  });

  soundBtn?.addEventListener('click', () => {
    const next = !store.getState().settings.soundEnabled;
    store.mutate((s) => {
      s.settings.soundEnabled = next;
    });
    syncAudioButtons();
    if (next) sound.playPop();
  });

  document.getElementById('btn-open-inbox')?.addEventListener('click', () => {
    sound.playPop();
    openInboxModal();
  });

  window.__capiparaStore = store;
  window.__capiparaShowToast = showToast;
  window.__capiparaHomeWorld = homeWorld;
  window.__capiparaSeason = initSeasonSystem({ scene: effects.scene });
  window.__capiparaDecor = initWorldDecor({ homeWorld: homeWorld, cafeWorld: cafeWorld, parkWorld: parkWorld });
  window.__capiparaUltra = initUltraGraphics({ scene: effects.scene, renderer: renderer, homeWorld: homeWorld, cafeWorld: cafeWorld, parkWorld: parkWorld });
  window.__capiparaGiftInbox = initGiftInboxEnhancer({ store, sound, showToast });
  window.__capiparaVisit = initFriendVisit({
    scene: effects.scene,
    homeWorld,
    store,
    effects,
    sound,
    showToast,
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
        window.__capiparaHour = snap.decimalHour;
      lightingRig.updateByTime(snap.decimalHour, true);
      sound.setBgmTimePhase(snap.phase);
      },
      onOpenAdmin: () => adminDash.open(),
    });
  });

  // --- タイトル＆ログイン ---
  const loadingEl = document.getElementById('loading-screen');
  const titleEl = document.getElementById('title-screen');

  function showTitleScreen() {
    hudEl?.classList.add('hidden');
    mgHudEl?.classList.add('hidden');
    titleEl?.classList.remove('hidden');
    const banner = document.getElementById('auth-status-banner');
    if (banner) banner.textContent = getFirebaseContext().statusText;
  }

  async function enterGame(user) {
    titleEl?.classList.add('hidden');
    loadingEl?.classList.remove('hidden');
    setLoading(75, 'セーブデータ＆オンライン状態を同期中...');

    await withTimeout(syncManager.start(user), 7000, null);
    presenceManager.start(user).catch((e) => console.warn('[Presence]', e));
    const state = store.getState();

    applyActiveScene(state, true);
    const snap = updateClockHUD(state.settings.timeOverride);
    window.__capiparaHour = snap.decimalHour;
      lightingRig.updateByTime(snap.decimalHour, true);
      sound.setBgmTimePhase(snap.phase);
    renderHUD(state);
    syncAudioButtons();

    setLoading(100, '準備完了！');
    setTimeout(() => {
      loadingEl?.classList.add('hidden');
      hudEl?.classList.remove('hidden');

      if (store.getState().capybaras.length === 0) {
        showToast('ようこそ『カピバラのパラダイス』へ！最初のカピバラをお迎えしよう🍊', 3800);
        openShopModal('adopt', {
          onAdopted: (capy) => {
            const { actor, pos } = getActorHeadPos(capy.id);
            actor?.triggerSquish(0.2);
            effects.spawnBurst('heart', pos, 10);
          },
        });
      }
      checkAppUpdate();
    }, 260);
  }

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

  setLoading(55, 'アカウント状態を確認中...');
  const initialUser = await withTimeout(initAuth(), 6000, null);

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

  const clock = new THREE.Clock();
  let careAccumulator = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.08, clock.getDelta());

    cameraRig.update(dt);
    homeWorld.update(dt, snackGame.isRunning());
    cafeWorld.update(dt);
    parkWorld.update(dt, snackGame.isRunning());
    cafeSim.update(dt);
    snackGame.update(dt);
    effects.update(dt);

    careAccumulator += dt;
    if (careAccumulator >= 1.0) {
      const step = careAccumulator;
      careAccumulator = 0;
      if (getCurrentUser()) {
        tickRealTimeCare(step);
      }
      const snap = updateClockHUD(store.getState().settings.timeOverride);
      window.__capiparaHour = snap.decimalHour;
      lightingRig.updateByTime(snap.decimalHour);
      sound.setBgmTimePhase(snap.phase);
    }

    renderer.render(scene, cameraRig.camera);
  }
  animate();
}

bootstrap().catch((err) => {
  console.error('[Boot Error]', err);
  if (window.__capiparaShowBootError) {
    window.__capiparaShowBootError('起動エラー: ' + (err?.message || String(err)));
  }
});
