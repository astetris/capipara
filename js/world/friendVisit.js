import * as THREE from 'three';
import { CapybaraActor } from '../graphics/capybaraMesh.js?v=2.3.0';
import { buildFurniture, clayMat } from '../graphics/itemBuilders.js?v=2.3.0';
import { getCurrentUser } from '../firebase/auth.js?v=2.3.0';
import { fetchVisitableHomes, fetchHomeByCode, sendVisitHeart } from '../firebase/firestore.js?v=2.3.0';

const LS_FRIENDS = 'capipara_friends_list_v2';
const LS_GIFTED_DAY = 'capipara_visit_gifted_day_v2';

const FALLBACK_COATS = {
  classic:      { id: 'classic',      bodyHex: '#B88454', bellyHex: '#DFC09B', snoutHex: '#6E4930' },
  cream:        { id: 'cream',        bodyHex: '#E5C69A', bellyHex: '#F5E4C8', snoutHex: '#9A7754' },
  cocoa:        { id: 'cocoa',        bodyHex: '#7A5238', bellyHex: '#A67C5E', snoutHex: '#462C1C' },
  yuzu_gold:    { id: 'yuzu_gold',    bodyHex: '#E5A842', bellyHex: '#F7D89C', snoutHex: '#8C5B1D' },
  sakura_latte: { id: 'sakura_latte', bodyHex: '#DDA4A0', bellyHex: '#F5D5D2', snoutHex: '#965F5D' },
  snow_mochi:   { id: 'snow_mochi',   bodyHex: '#EAE3D8', bellyHex: '#FAF7F2', snoutHex: '#9C8E7E' },
  matcha_cream: { id: 'matcha_cream', bodyHex: '#96B882', bellyHex: '#CBE0BD', snoutHex: '#567048' },
  starry_cocoa: { id: 'starry_cocoa', bodyHex: '#5E688A', bellyHex: '#94A0C2', snoutHex: '#353C57' },
  rainbow_yuzu: { id: 'rainbow_yuzu', bodyHex: '#E8B27A', bellyHex: '#FCE2C2', snoutHex: '#8E5E38' },
};

const NPC_SAMPLE_HOMES = [
  {
    uid: 'npc_bantou',
    ownerName: 'ゆず湯の番頭さん (公式)',
    cafeName: 'ほっこり秘湯カピの宿',
    likes: 128,
    homeFurniture: { bath: 'stone_onsen', lounge: 'kotatsu', decor: 'bamboo_lantern' },
    homeCapybaras: [
      { id: 'npc_c1', name: 'ばんとう', coatId: 'yuzu_gold', stage: 'master', accessoryId: 'yuzu_towel', gender: 'male' },
      { id: 'npc_c2', name: 'おもち', coatId: 'snow_mochi', stage: 'adult', accessoryId: 'double_mikan', gender: 'female' },
    ],
  },
  {
    uid: 'npc_nemophila',
    ownerName: 'ネモフィラ園長 (公式)',
    cafeName: 'そらいろ花畑テラス',
    likes: 94,
    homeFurniture: { bath: 'hinoki_tub', lounge: 'hammock_bed', decor: 'nemophila_pot' },
    homeCapybaras: [
      { id: 'npc_c3', name: 'そらまる', coatId: 'sakura_latte', stage: 'adult', accessoryId: 'flower_crown', gender: 'female' },
      { id: 'npc_c4', name: 'まっちゃ', coatId: 'matcha_cream', stage: 'young', accessoryId: 'leaf_umbrella', gender: 'male' },
    ],
  },
];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loadFriendIds() {
  try { return JSON.parse(localStorage.getItem(LS_FRIENDS) || '[]'); } catch { return []; }
}

function saveFriendIds(ids) {
  try { localStorage.setItem(LS_FRIENDS, JSON.stringify([...new Set(ids)])); } catch {}
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function hasGiftedToday(uid) {
  try {
    const map = JSON.parse(localStorage.getItem(LS_GIFTED_DAY) || '{}');
    return map[uid] === getTodayKey();
  } catch { return false; }
}

function markGiftedToday(uid) {
  try {
    const map = JSON.parse(localStorage.getItem(LS_GIFTED_DAY) || '{}');
    map[uid] = getTodayKey();
    localStorage.setItem(LS_GIFTED_DAY, JSON.stringify(map));
  } catch {}
}

class FriendVisitController {
  constructor({ scene, homeWorld, store, effects, sound, showToast }) {
    this.scene = scene;
    this.homeWorld = homeWorld;
    this.store = store;
    this.effects = effects;
    this.sound = sound;
    this.showToast = showToast;

    this.active = false;
    this.currentFriend = null;
    this.group = new THREE.Group();
    this.group.visible = false;
    if (this.scene) this.scene.add(this.group);

    this.actors = [];
    this.floatingItems = [];
    this.bathPos = new THREE.Vector3(-2.15, 0, -0.65);
    this.time = 0;
    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = null;

    this._bindUI();
    this._bindCanvasTap();
  }

  _bindUI() {
    document.getElementById('btn-open-friends')?.addEventListener('click', () => {
      this.sound?.playPop?.();
      this.openModal();
    });
    document.getElementById('btn-visit-close-modal')?.addEventListener('click', () => {
      document.getElementById('friend-visit-modal')?.classList.add('hidden');
    });
    document.getElementById('btn-visit-return')?.addEventListener('click', () => {
      this.leaveFriendHome();
    });
    document.getElementById('btn-visit-gift')?.addEventListener('click', () => {
      this._sendSouvenir();
    });
  }

  _bindCanvasTap() {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.active || !this.pointerDownPos) return;
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (moved > 12) return;

      const cam = window.__capiparaCamera;
      if (!cam) return;
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, cam);
      const meshes = [];
      for (const item of this.actors) {
        item.actor.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
      }
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length) {
        const capyId = hits[0].object.userData?.capyId;
        const found = this.actors.find((x) => x.data.id === capyId);
        if (found) {
          found.actor.triggerSquish(0.22);
          this.sound?.playPet?.();
          this.effects?.spawnBurst?.('heart', found.actor.getHeadWorldPosition(), 5);
          const owner = this.currentFriend?.ownerName || 'フレンド';
          this.showToast?.(`💕 ${owner}の「${found.data.name}」をなでてあげた！`);
        }
      }
    });
  }

  async openModal() {
    const modal = document.getElementById('friend-visit-modal');
    const body = document.getElementById('friend-visit-body');
    if (!modal || !body) return;
    modal.classList.remove('hidden');
    body.innerHTML = '<div style="text-align:center;padding:24px;color:#7a5a42;">みんなのパラダイスを読み込み中... 🐾</div>';

    const me = getCurrentUser();
    const myUid = me?.uid || 'guest';
    const myCode = myUid.slice(0, 8);
    const friendIds = loadFriendIds();

    const onlineHomes = await fetchVisitableHomes();
    const allHomes = [
      ...onlineHomes.filter((h) => h.uid !== myUid),
      ...NPC_SAMPLE_HOMES,
    ];

    const friendsList = allHomes.filter((h) => friendIds.includes(h.uid));
    const othersList = allHomes.filter((h) => !friendIds.includes(h.uid));

    const renderCard = (h, isFriend) => {
      const capys = Array.isArray(h.homeCapybaras) && h.homeCapybaras.length
        ? h.homeCapybaras
        : [{ name: h.featuredCapyName || 'カピまる', coatId: 'classic' }];
      const name = h.ownerName || h.cafeName || `カピ好き(${h.uid.slice(0, 5)})`;
      return `
        <div class="fv-card">
          <div class="fv-info">
            <div class="fv-name">${esc(name)} ${isFriend ? '<span class="fv-badge">フレンド</span>' : ''}</div>
            <div class="fv-sub">🐹 ${capys.length}匹（${esc(capys.map((c) => c.name).slice(0, 3).join('・'))}） / ❤️ ${h.likes || 0}</div>
          </div>
          <div class="fv-actions">
            <button class="clay-btn btn-primary sm fv-go" data-uid="${esc(h.uid)}">🚪 訪問</button>
            <button class="clay-btn btn-secondary sm fv-fav" data-uid="${esc(h.uid)}">${isFriend ? '★解除' : '☆追加'}</button>
          </div>
        </div>
      `;
    };

    body.innerHTML = `
      <div class="fv-mycode">
        <div><small>あなたのフレンドコード</small><br><b>${esc(myCode)}</b></div>
        <button id="fv-copy-code" class="clay-btn btn-secondary sm">📋 コピー</button>
      </div>
      <div class="fv-search-row">
        <input id="fv-code-input" type="text" placeholder="フレンドコードを入力して検索＆訪問" />
        <button id="fv-code-go" class="clay-btn btn-primary sm">さがす</button>
      </div>
      <h4 class="fv-sec-title">🤝 登録フレンド (${friendsList.length})</h4>
      ${friendsList.length ? friendsList.map((h) => renderCard(h, true)).join('') : '<p class="fv-empty">まだフレンドがいません。下のみんなのおうちから「☆追加」してみよう！</p>'}
      <h4 class="fv-sec-title">🌍 みんなのおうち広場 (${othersList.length})</h4>
      ${othersList.map((h) => renderCard(h, false)).join('')}
    `;

    body.querySelector('#fv-copy-code')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(myUid); } catch {}
      this.sound?.playPop?.();
      this.showToast?.(`📋 フレンドコードをコピーしたよ！ (${myCode})`);
    });

    body.querySelector('#fv-code-go')?.addEventListener('click', async () => {
      const q = body.querySelector('#fv-code-input')?.value?.trim() || '';
      if (!q) return;
      const found = allHomes.find((h) => h.uid === q || h.uid.toLowerCase().startsWith(q.toLowerCase()))
        || await fetchHomeByCode(q);
      if (!found) {
        this.showToast?.('そのコードのおうちが見つかりませんでした💦');
        return;
      }
      const next = [...loadFriendIds(), found.uid];
      saveFriendIds(next);
      modal.classList.add('hidden');
      this.visitFriendHome(found);
    });

    body.querySelectorAll('.fv-go').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = allHomes.find((h) => h.uid === btn.dataset.uid);
        if (target) {
          modal.classList.add('hidden');
          this.visitFriendHome(target);
        }
      });
    });

    body.querySelectorAll('.fv-fav').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.uid;
        let ids = loadFriendIds();
        if (ids.includes(uid)) {
          ids = ids.filter((x) => x !== uid);
          this.showToast?.('フレンド登録を解除しました');
        } else {
          ids.push(uid);
          this.showToast?.('🤝 フレンドに登録しました！');
        }
        saveFriendIds(ids);
        this.sound?.playPop?.();
        this.openModal();
      });
    });
  }

  visitFriendHome(homeData) {
    // カフェや公園にいた場合はおうちタブへ戻してから訪問シーンへ切替
    const homeTab = document.querySelector('[data-scene="home"], #tab-home, #nav-home');
    if (homeTab && !this.homeWorld?.active) homeTab.click();

    this._clearGroup();
    this.currentFriend = homeData;
    this.active = true;
    if (this.homeWorld?.group) this.homeWorld.group.visible = false;
    this.group.visible = true;

    // 1. フレンドのおうち地面・柵・茂み
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 9.0, 0.4, 40),
      clayMat(0x88c264, { roughness: 0.94 })
    );
    ground.position.y = -0.2;
    ground.receiveShadow = true;
    this.group.add(ground);

    const yard = new THREE.Mesh(
      new THREE.CircleGeometry(3.85, 36),
      clayMat(0xdcb98a, { roughness: 0.95 })
    );
    yard.rotation.x = -Math.PI / 2;
    yard.position.y = 0.01;
    yard.receiveShadow = true;
    this.group.add(yard);

    const postMat = clayMat(0x9a643c);
    for (let i = -3; i <= 3; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.0, 10), postMat);
      post.position.set(i * 1.25, 0.5, -3.95);
      post.castShadow = true;
      this.group.add(post);
    }

    // 2. フレンドの家具を3D配置
    const furn = homeData.homeFurniture || {};
    const bathId = furn.bath || 'hinoki_tub';
    const loungeId = furn.lounge || 'cushion_beige';
    const decorId = furn.decor || 'nemophila_pot';

    const bathBuilt = buildFurniture(bathId);
    bathBuilt.group.position.copy(this.bathPos);
    this.group.add(bathBuilt.group);
    if (bathBuilt.floatingItems) this.floatingItems.push(...bathBuilt.floatingItems);

    const loungeBuilt = buildFurniture(loungeId);
    loungeBuilt.group.position.set(2.1, 0, -1.1);
    this.group.add(loungeBuilt.group);

    const decorBuilt = buildFurniture(decorId);
    decorBuilt.group.position.set(0.3, 0, -2.5);
    this.group.add(decorBuilt.group);

    // 3. フレンドのカピバラたちを3D召喚！
    const capys = Array.isArray(homeData.homeCapybaras) && homeData.homeCapybaras.length
      ? homeData.homeCapybaras
      : [{ id: 'f_capy_1', name: homeData.featuredCapyName || 'カピまる', coatId: 'classic', stage: 'adult', accessoryId: 'yuzu_towel' }];

    capys.slice(0, 6).forEach((c, idx) => {
      const coat = FALLBACK_COATS[c.coatId] || FALLBACK_COATS.classic;
      const actor = new CapybaraActor({ ...c, hunger: 90, clean: 90, bond: 85 }, coat);
      if (idx === 0) {
        // 1匹目は気持ちよさそうに温泉に浸かっている歓迎演出！
        actor.root.position.set(this.bathPos.x, 0, this.bathPos.z);
        actor.autoBath = true;
      } else {
        const ang = (idx / Math.max(1, capys.length)) * Math.PI * 2;
        actor.root.position.set(Math.cos(ang) * 1.5, 0, 0.7 + Math.sin(ang) * 1.1);
        actor.root.rotation.y = Math.random() * Math.PI * 2;
      }
      this.group.add(actor.root);
      this.actors.push({
        data: c,
        actor,
        wanderTimer: 1.5 + Math.random() * 2.5,
      });
    });

    // バナー表示
    const banner = document.getElementById('visit-banner');
    const title = document.getElementById('visit-banner-title');
    if (title) title.textContent = `🏡 ${homeData.ownerName || homeData.cafeName || 'フレンド'}のおうちを訪問中`;
    if (banner) banner.classList.remove('hidden');

    window.__capiparaDecor?.attachToVisitGroup?.(this.group);
    window.__capiparaSeason?.forceRetint?.();
    this.sound?.playFanfare?.();
    this.showToast?.(`🏡 ${homeData.ownerName || homeData.cafeName || 'フレンド'}のおうちに遊びに来たよ！`);
  }

  async _sendSouvenir() {
    if (!this.currentFriend) return;
    const uid = this.currentFriend.uid;
    if (hasGiftedToday(uid)) {
      this.sound?.playPet?.();
      this.showToast?.('今日はもうおみやげを贈ったよ！また明日遊びに来よう🧡');
      return;
    }
    markGiftedToday(uid);
    await sendVisitHeart(uid);
    try {
      const st = this.store?.getState?.();
      if (st && typeof this.store.update === 'function') {
        this.store.update((s) => { s.coins = (s.coins || 0) + 20; });
      } else if (st && typeof st.coins === 'number') {
        st.coins += 20;
      }
    } catch {}
    this.sound?.playCoin?.();
    this.effects?.spawnBurst?.('heart', new THREE.Vector3(0, 1.4, 0), 10);
    this.showToast?.('🎁 いいね＆おみやげを贈ったよ！（お礼に +20コイン✨）');
  }

  leaveFriendHome() {
    if (!this.active) return;
    this.active = false;
    this.currentFriend = null;
    this._clearGroup();
    this.group.visible = false;
    if (this.homeWorld?.group) this.homeWorld.group.visible = true;
    document.getElementById('visit-banner')?.classList.add('hidden');
    window.__capiparaSeason?.forceRetint?.();
    this.sound?.playPop?.();
    this.showToast?.('🏠 自分のおうちに帰ってきたよ！');
  }

  _clearGroup() {
    for (const item of this.actors) item.actor.dispose?.();
    this.actors = [];
    this.floatingItems = [];
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;

    for (let i = 0; i < this.floatingItems.length; i++) {
      const yz = this.floatingItems[i];
      yz.position.y = 0.65 + Math.sin(this.time * 1.8 + i * 1.5) * 0.025;
      yz.rotation.y += dt * 0.3;
    }

    for (const entry of this.actors) {
      const a = entry.actor;
      if (!a.autoBath) {
        entry.wanderTimer -= dt;
        if (entry.wanderTimer <= 0) {
          const r = Math.random();
          if (r < 0.55) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 0.6 + Math.random() * 2.2;
            const tx = Math.cos(ang) * rad;
            const tz = 0.5 + Math.sin(ang) * rad * 0.8;
            if (Math.hypot(tx - this.bathPos.x, tz - this.bathPos.z) > 1.75) {
              a.setMoveTarget(tx, tz, 0.82);
            }
            entry.wanderTimer = 3.5 + Math.random() * 3.0;
          } else if (r < 0.78) {
            a.setPosture('sit');
            entry.wanderTimer = 4.5 + Math.random() * 3.0;
          } else {
            a.setPosture('stretch');
            entry.wanderTimer = 3.2 + Math.random() * 2.0;
          }
        }
      }
      a.update(dt);
    }
  }
}

export function initFriendVisit(deps) {
  return new FriendVisitController(deps);
}
