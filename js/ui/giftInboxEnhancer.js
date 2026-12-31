const LS_SEEN_IDS = 'capipara_gift_seen_ids_v222';
const LS_DISMISSED = 'capipara_gift_dismissed_v222';

function readJsonSet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeJsonSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {}
}

function injectStyles() {
  if (document.getElementById('capy-gift-enhancer-style')) return;
  const style = document.createElement('style');
  style.id = 'capy-gift-enhancer-style';
  style.textContent = `
    .capy-gift-no-unread [data-capy-gift-dot="1"],
    .capy-gift-no-unread::after {
      display: none !important;
      opacity: 0 !important;
      visibility: hidden !important;
    }
    .capy-gift-btn-anchor {
      position: relative !important;
    }
    .capy-gift-custom-dot {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #ef4444;
      border: 2px solid #fff9ef;
      pointer-events: none;
      box-shadow: 0 1px 4px rgba(239, 68, 68, 0.45);
      display: none;
    }
    .capy-gift-has-unread .capy-gift-custom-dot {
      display: block;
    }
    .capy-gift-right-col {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-end;
      justify-content: center;
      gap: 6px;
      flex-shrink: 0;
      margin-left: 8px;
    }
    .capy-gift-del-btn {
      appearance: none;
      border: 1px solid #e2cbb4;
      background: #f7ede2;
      color: #7d583e;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
      line-height: 1.3;
      white-space: nowrap;
      transition: transform 0.12s ease, background 0.12s ease;
    }
    .capy-gift-del-btn:active {
      transform: scale(0.94);
      background: #edd9c5;
    }
    .capy-gift-clear-bar {
      display: flex;
      justify-content: flex-end;
      margin-top: 8px;
    }
    .capy-gift-clear-all-btn {
      appearance: none;
      border: 1px solid #e2cbb4;
      background: #fff6ea;
      color: #7a5438;
      font-size: 12px;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 999px;
      cursor: pointer;
    }
    .capy-gift-clear-all-btn:active {
      background: #f0dfd0;
    }
    .capy-gift-empty-note {
      text-align: center;
      padding: 18px 10px;
      font-size: 13px;
      color: #9b7d64;
      background: #fffcf6;
      border: 1.5px dashed #ebd9c3;
      border-radius: 16px;
      margin-top: 10px;
    }
  `;
  document.head.appendChild(style);
}

function findGiftButton() {
  const byId = document.querySelector('#btn-gifts, #btn-gift, #btn-present, #btn-presents, #btn-events');
  if (byId) return byId;
  const btns = document.querySelectorAll('button');
  for (const b of btns) {
    const title = b.getAttribute('title') || '';
    const txt = b.textContent || '';
    if (txt.includes('🎁') || title.includes('プレゼント') || title.includes('ギフト')) {
      return b;
    }
  }
  return null;
}

function tagNativeDotChildren(btn) {
  let foundNativeDot = false;
  for (const el of btn.querySelectorAll('*')) {
    if (el.classList.contains('capy-gift-custom-dot')) continue;
    const txt = (el.textContent || '').trim();
    const cls = String(el.className || '');
    const looksLikeDot =
      /\b(dot|badge|notif|unread|red-dot|badge-dot|notif-dot|gift-dot)\b/i.test(cls) ||
      (txt === '' && !el.querySelector('svg, img'));
    if (looksLikeDot && !txt.includes('🎁')) {
      el.dataset.capyGiftDot = '1';
      foundNativeDot = true;
    }
  }
  return foundNativeDot;
}

function countStatusBadges(rootEl) {
  let n = 0;
  const all = rootEl.querySelectorAll('span, div, button, small');
  for (const el of all) {
    if (el.children.length > 0) continue;
    const t = (el.textContent || '').trim();
    if (/^(受取済|受取済み|既読|受け取る)$/.test(t)) n++;
  }
  return n;
}

function findGiftCard(badgeEl, modalRoot) {
  let cur = badgeEl.parentElement;
  let best = badgeEl.parentElement;
  while (cur && cur !== modalRoot && cur !== document.body) {
    const cls = String(cur.className || '');
    const idStr = String(cur.id || '');
    const txt = cur.textContent || '';

    if (
      txt.includes('プレゼント＆季節イベント') ||
      txt.includes('現在倍率') ||
      /\b(modal-body|modal-content|modal-box|modal-panel|gift-list|gifts-list|list)\b/i.test(cls) ||
      /(body|content|list)/i.test(idStr)
    ) {
      break;
    }
    if (cur.previousElementSibling && (cur.previousElementSibling.textContent || '').includes('プレゼント＆季節イベント')) {
      break;
    }
    if (countStatusBadges(cur) > 1) {
      break;
    }
    best = cur;
    cur = cur.parentElement;
  }
  return best;
}

function makeGiftCardKey(card) {
  if (card.dataset.capyGiftKey) return card.dataset.capyGiftKey;
  if (card.dataset.giftId) {
    card.dataset.capyGiftKey = 'id:' + card.dataset.giftId;
    return card.dataset.capyGiftKey;
  }
  const clone = card.cloneNode(true);
  clone.querySelectorAll('.capy-gift-del-btn, .capy-gift-right-col').forEach((n) => n.remove());
  const normalized = (clone.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const key = 'txt:' + normalized;
  card.dataset.capyGiftKey = key;
  return key;
}

class GiftInboxEnhancer {
  constructor({ store, sound, showToast } = {}) {
    this.store = store || window.__capiparaStore || null;
    this.sound = sound || window.__capiparaSound || null;
    this.showToast = showToast || window.__capiparaShowToast || null;

    this.seenIds = readJsonSet(LS_SEEN_IDS);
    this.needsInitialSeed = this.seenIds === null;
    if (this.needsInitialSeed) {
      this.seenIds = new Set();
    }
    this.dismissedKeys = readJsonSet(LS_DISMISSED) || new Set();
    this.explicitUnreadIds = new Set();
    this.bootTime = Date.now();
    this.giftBtn = null;
    this.hasNativeDot = false;
    this.customDotEl = null;

    injectStyles();
    this._setupGiftButton();
    this._seedIfNeeded();
    this.updateDotState();

    // ストア変更＆定期監視で新着ギフトを即検知
    if (this.store && typeof this.store.subscribe === 'function') {
      try {
        this.store.subscribe(() => {
          this._seedIfNeeded();
          this.updateDotState();
        });
      } catch {}
    }

    setInterval(() => {
      if (!this.giftBtn || !document.body.contains(this.giftBtn)) {
        this._setupGiftButton();
      }
      this._seedIfNeeded();
      this.updateDotState();
    }, 1200);

    // モーダルの描画を監視して既読カードへ削除ボタンを追加＆削除済みカードを非表示
    this._startModalObserver();
  }

  _getStoreState() {
    const st = this.store || window.__capiparaStore;
    return st?.getState?.() || null;
  }

  _seedIfNeeded() {
    if (!this.needsInitialSeed) return;
    const s = this._getStoreState();
    const ids = Array.isArray(s?.receivedGiftIds) ? s.receivedGiftIds : [];
    // 初回アップグレード時のみ、すでに受取済みの履歴を既読として記録（2.5秒以内の初回同期を含む）
    if (ids.length > 0) {
      ids.forEach((id) => this.seenIds.add(id));
      writeJsonSet(LS_SEEN_IDS, this.seenIds);
      if (Date.now() - this.bootTime > 2500) {
        this.needsInitialSeed = false;
      }
    } else if (Date.now() - this.bootTime > 3000) {
      writeJsonSet(LS_SEEN_IDS, this.seenIds);
      this.needsInitialSeed = false;
    }
  }

  _setupGiftButton() {
    const btn = findGiftButton();
    if (!btn) return;
    this.giftBtn = btn;
    btn.classList.add('capy-gift-btn-anchor');
    this.hasNativeDot = tagNativeDotChildren(btn);

    if (!this.hasNativeDot && !btn.querySelector('.capy-gift-custom-dot')) {
      const dot = document.createElement('span');
      dot.className = 'capy-gift-custom-dot';
      btn.appendChild(dot);
      this.customDotEl = dot;
    }

    if (!btn.dataset.capyGiftBound) {
      btn.dataset.capyGiftBound = '1';
      btn.addEventListener('click', () => {
        this.markAllRead();
        setTimeout(() => this.enhanceOpenModal(), 60);
      });
    }
  }

  notifyNewGift(giftId) {
    if (!giftId) return;
    this.needsInitialSeed = false;
    if (!this.seenIds.has(giftId)) {
      this.explicitUnreadIds.add(giftId);
      this.updateDotState();
    }
  }

  markAllRead() {
    this.needsInitialSeed = false;
    const s = this._getStoreState();
    const ids = Array.isArray(s?.receivedGiftIds) ? s.receivedGiftIds : [];
    ids.forEach((id) => this.seenIds.add(id));
    this.explicitUnreadIds.forEach((id) => this.seenIds.add(id));
    this.explicitUnreadIds.clear();
    writeJsonSet(LS_SEEN_IDS, this.seenIds);
    this.updateDotState();
  }

  hasUnread() {
    if (this.explicitUnreadIds.size > 0) return true;
    const s = this._getStoreState();
    if (!s) return false;

    // 1. まだモーダルで確認していない新着受取ギフト
    const receivedIds = Array.isArray(s.receivedGiftIds) ? s.receivedGiftIds : [];
    if (!this.needsInitialSeed) {
      for (const id of receivedIds) {
        if (!this.seenIds.has(id)) return true;
      }
    }

    // 2. 未受取のプレゼントがあるか確認
    const pending = s.pendingGifts || s.unclaimedGifts;
    if (Array.isArray(pending) && pending.length > 0) return true;

    const gifts = s.gifts || s.giftInbox;
    if (Array.isArray(gifts)) {
      for (const g of gifts) {
        if (g && g.claimed === false && g.received !== true) return true;
      }
    }
    return false;
  }

  updateDotState() {
    const btn = this.giftBtn || findGiftButton();
    if (!btn) return;
    this.giftBtn = btn;
    tagNativeDotChildren(btn);

    const unread = this.hasUnread();
    btn.classList.toggle('capy-gift-has-unread', unread);
    btn.classList.toggle('capy-gift-no-unread', !unread);
  }

  _startModalObserver() {
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        this.enhanceOpenModal();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  enhanceOpenModal() {
    // 表示中の「プレゼント＆季節イベント」モーダルを探す
    const headings = document.querySelectorAll('h1, h2, h3, h4, .modal-title');
    let modalRoot = null;
    for (const h of headings) {
      if ((h.textContent || '').includes('プレゼント＆季節イベント')) {
        let p = h.parentElement;
        while (p && p !== document.body) {
          if (p.offsetParent !== null && p.offsetWidth > 220 && p.offsetHeight > 120) {
            modalRoot = p;
            if (/\b(modal|dialog|sheet|card|panel|shell)\b/i.test(String(p.className || ''))) {
              break;
            }
          }
          p = p.parentElement;
        }
        break;
      }
    }
    if (!modalRoot) return;

    // モーダルが開いている＝確認済みなので既読化＆赤点消去
    if (this.hasUnread()) {
      this.markAllRead();
    }

    const leafNodes = modalRoot.querySelectorAll('span, div, small, button');
    const readCards = [];
    let listParent = null;

    for (const el of leafNodes) {
      if (el.children.length > 0) continue;
      if (el.classList.contains('capy-gift-del-btn')) continue;
      const txt = (el.textContent || '').trim();
      if (!/^(受取済|受取済み|既読)$/.test(txt)) continue;

      const card = findGiftCard(el, modalRoot);
      if (!card || card === modalRoot) continue;

      const key = makeGiftCardKey(card);
      if (!listParent) listParent = card.parentElement;

      // すでに削除済みの既読プレゼントは非表示
      if (this.dismissedKeys.has(key)) {
        card.style.display = 'none';
        continue;
      }

      readCards.push({ card, key, badgeEl: el });

      // 各既読カードへ「🗑 消す」ボタンを追加（二重付与防止）
      if (!card.querySelector('.capy-gift-del-btn')) {
        const rightWrap = document.createElement('div');
        rightWrap.className = 'capy-gift-right-col';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'capy-gift-del-btn';
        delBtn.textContent = '🗑 消す';
        delBtn.title = 'この既読プレゼントを一覧から消す';

        el.parentElement.insertBefore(rightWrap, el);
        rightWrap.appendChild(el);
        rightWrap.appendChild(delBtn);

        delBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.dismissGiftKeys([key], [card], listParent);
        });
      }
    }

    this._syncClearBarAndEmptyState(modalRoot, listParent, readCards);
  }

  dismissGiftKeys(keys, cards, listParent) {
    keys.forEach((k) => this.dismissedKeys.add(k));
    writeJsonSet(LS_DISMISSED, this.dismissedKeys);

    cards.forEach((c) => {
      c.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
      c.style.opacity = '0';
      c.style.transform = 'scale(0.96)';
      setTimeout(() => {
        c.style.display = 'none';
      }, 170);
    });

    const snd = this.sound || window.__capiparaSound;
    snd?.playPop?.();
    const toast = this.showToast || window.__capiparaShowToast;
    toast?.(keys.length > 1 ? `🧹 既読プレゼント ${keys.length}件を消去しました` : '🗑 既読プレゼントを一覧から消去しました');

    setTimeout(() => this.enhanceOpenModal(), 190);
  }

  _syncClearBarAndEmptyState(modalRoot, listParent, visibleReadCards) {
    const host = listParent || modalRoot;
    let bar = modalRoot.querySelector('.capy-gift-clear-bar');
    let emptyNote = modalRoot.querySelector('.capy-gift-empty-note');

    if (visibleReadCards.length > 0) {
      if (emptyNote) emptyNote.remove();
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'capy-gift-clear-bar';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'capy-gift-clear-all-btn';
        btn.textContent = '🧹 既読をすべて消す';
        bar.appendChild(btn);
        host.appendChild(bar);
      }
      const btn = bar.querySelector('.capy-gift-clear-all-btn');
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const keys = visibleReadCards.map((x) => x.key);
        const cards = visibleReadCards.map((x) => x.card);
        this.dismissGiftKeys(keys, cards, host);
      };
    } else {
      if (bar) bar.remove();
      // 削除済みカードが1件以上あり、表示中の未受取カードも無ければすっきり案内を出す
      const hasUnclaimed = Array.from(modalRoot.querySelectorAll('button, span')).some(
        (n) => (n.textContent || '').trim() === '受け取る'
      );
      if (!hasUnclaimed && this.dismissedKeys.size > 0 && !emptyNote) {
        emptyNote = document.createElement('div');
        emptyNote.className = 'capy-gift-empty-note';
        emptyNote.textContent = '🎁 新しいプレゼントはありません';
        host.appendChild(emptyNote);
      }
    }
  }
}

export function initGiftInboxEnhancer(deps = {}) {
  return new GiftInboxEnhancer(deps);
}
