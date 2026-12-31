import { GAME_BALANCE } from '../core/config.js?v=2.3.2';
import { store } from '../core/state.js?v=2.3.2';
import { isCloudMode } from './client.js?v=2.3.2';
import {
  fetchPendingGifts,
  loadUserSave,
  saveUserSave,
  subscribeGlobalConfig,
} from './firestore.js?v=2.3.2';

class SyncManager {
  constructor() {
    this.user = null;
    this.saveTimer = null;
    this.saving = false;
    this.queued = false;
    this.unsubDirty = null;
    this.unsubGlobal = null;
    this.periodicTimer = null;
    this.boundFlush = this._handleVisibilityFlush.bind(this);
  }

  _setIndicator(text) {
    const el = document.getElementById('save-indicator');
    if (el) el.textContent = text;
  }

  async start(user) {
    this.stop();
    this.user = user;
    if (!user) return;

    // 1. グローバル設定（お知らせ・倍率・季節）の購読開始
    this.unsubGlobal = subscribeGlobalConfig((cfg) => {
      store.setGlobalConfig(cfg);
    });

    // 2. ユーザーのセーブ読込（初回なら新規デフォルト作成して保存）
    this._setIndicator('☁️ 読込中...');
    const saved = await loadUserSave(user.uid);
    if (saved) {
      store.loadState(saved);
    } else {
      store.loadState({ playerName: user.displayName || 'オーナー' });
      await this.forceSaveNow();
    }

    // 3. 管理者配布ギフトのチェック＆取り込み
    await this.checkAndApplyGifts();

    // 4. 変更検知でデバウンス自動保存
    this.unsubDirty = store.onDirty(() => this.scheduleSave());
    window.addEventListener('visibilitychange', this.boundFlush);
    window.addEventListener('pagehide', this.boundFlush);

    // 5. 60秒おきにリアルタイム経過時刻やギフトもゆるく同期
    this.periodicTimer = setInterval(() => {
      if (store.isDirty) this.forceSaveNow();
      this.checkAndApplyGifts();
    }, 60000);

    this._setIndicator(isCloudMode() ? '☁️ 同期済' : '💾 保存済');
  }

  stop() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    if (this.periodicTimer) clearInterval(this.periodicTimer);
    if (this.unsubDirty) this.unsubDirty();
    if (this.unsubGlobal) this.unsubGlobal();
    window.removeEventListener('visibilitychange', this.boundFlush);
    window.removeEventListener('pagehide', this.boundFlush);

    this.saveTimer = null;
    this.periodicTimer = null;
    this.unsubDirty = null;
    this.unsubGlobal = null;
    this.user = null;
  }

  scheduleSave() {
    if (!this.user) return;
    this._setIndicator(isCloudMode() ? '☁️ 保存待機...' : '💾 保存待機...');
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.forceSaveNow();
    }, GAME_BALANCE.autoSaveDebounceMs);
  }

  async forceSaveNow() {
    if (!this.user) return false;
    if (this.saving) {
      this.queued = true;
      return false;
    }

    this.saving = true;
    this.queued = false;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    this._setIndicator(isCloudMode() ? '☁️ 保存中...' : '💾 保存中...');
    try {
      await saveUserSave(this.user.uid, store.getState(), {
        email: this.user.email,
        providers: this.user.providers,
      });
      store.markSaved();
      this._setIndicator(isCloudMode() ? '☁️ 同期済' : '💾 保存済');
      return true;
    } catch (err) {
      console.warn('[Sync] 保存失敗:', err);
      this._setIndicator('⚠️ 保存再試行中');
      return false;
    } finally {
      this.saving = false;
      if (this.queued) {
        this.queued = false;
        this.scheduleSave();
      }
    }
  }

  async checkAndApplyGifts() {
    if (!this.user) return 0;
    const state = store.getState();
    const received = state.receivedGiftIds || [];
    const incoming = await fetchPendingGifts(this.user.uid, received);
    if (!incoming.length) return 0;

    store.mutate((s) => {
      s.receivedGiftIds = s.receivedGiftIds || [];
      s.inbox = s.inbox || [];
      for (const g of incoming) {
        if (s.receivedGiftIds.includes(g.id)) continue;
        s.receivedGiftIds.push(g.id);
        window.__capiparaGiftInbox?.notifyNewGift?.(g.id);
        s.inbox.unshift({
          id: g.id,
          title: g.title || '運営からのプレゼント',
          message: g.message || 'いつも『カピバラのパラダイス』を遊んでくれてありがとう！',
          coins: Number(g.coins || 0),
          foodId: g.foodId || null,
          foodQty: Number(g.foodQty || 0),
          claimed: false,
          createdAt: g.createdAt || Date.now(),
        });
      }
    });
    return incoming.length;
  }

  _handleVisibilityFlush() {
    if (document.visibilityState === 'hidden' && this.user) {
      this.forceSaveNow();
    }
  }
}

export const syncManager = new SyncManager();
