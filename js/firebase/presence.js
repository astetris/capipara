import { GAME_META } from '../core/config.js?v=1.7.2';
import { store } from '../core/state.js?v=1.7.2';
import { getFirebaseContext, isCloudMode } from './client.js?v=1.7.2';

const LS_USERS = `${GAME_META.storagePrefix}db_users`;
const LS_LOGS = `${GAME_META.storagePrefix}db_login_logs`;
export const ONLINE_THRESHOLD_MS = 90 * 1000; // 90秒以内の反応で「オンライン🟢」判定

function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Web';
}

function readJson(key, fb) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fb;
  } catch {
    return fb;
  }
}

function writeJson(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

class PresenceManager {
  constructor() {
    this.user = null;
    this.timer = null;
    this.boundVis = this._onVisibility.bind(this);
    this.boundHide = this._onUnload.bind(this);
  }

  async start(user) {
    this.stop();
    if (!user) return;
    this.user = user;

    await this.recordLogin(user);
    await this.heartbeat(true);

    this.timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.heartbeat(true);
      }
    }, 40000);

    document.addEventListener('visibilitychange', this.boundVis);
    window.addEventListener('pagehide', this.boundHide);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    document.removeEventListener('visibilitychange', this.boundVis);
    window.removeEventListener('pagehide', this.boundHide);
    if (this.user) {
      this.heartbeat(false);
    }
    this.user = null;
  }

  async recordLogin(user) {
    const state = store.getState();
    const provider = user.isAnonymous
      ? 'guest'
      : (user.providers && user.providers[0]) || 'email';
    const entry = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      uid: user.uid,
      playerName: state.playerName || user.displayName || 'オーナー',
      email: user.email || '',
      provider,
      device: detectDeviceLabel(),
      appVersion: GAME_META.version,
      loginAt: Date.now(),
    };

    if (isCloudMode()) {
      try {
        const ctx = getFirebaseContext();
        const { doc, setDoc, arrayUnion } = ctx.sdk.fsMod;
        await Promise.all([
          setDoc(doc(ctx.db, 'loginLogs', entry.id), entry),
          setDoc(
            doc(ctx.db, 'users', user.uid),
            {
              lastLoginAt: entry.loginAt,
              lastSeenAt: entry.loginAt,
              isOnline: true,
              lastDevice: entry.device,
              recentLogins: arrayUnion({
                loginAt: entry.loginAt,
                provider: entry.provider,
                device: entry.device,
                appVersion: entry.appVersion,
              }),
            },
            { merge: true }
          ),
        ]);
      } catch (err) {
        console.warn('[Presence] ログイン履歴記録スキップ（Firestoreルール確認）:', err);
      }
    } else {
      const logs = readJson(LS_LOGS, []);
      logs.unshift(entry);
      writeJson(LS_LOGS, logs.slice(0, 120));

      const users = readJson(LS_USERS, {});
      if (!users[user.uid]) users[user.uid] = { uid: user.uid };
      users[user.uid].lastLoginAt = entry.loginAt;
      users[user.uid].lastSeenAt = entry.loginAt;
      users[user.uid].isOnline = true;
      users[user.uid].lastDevice = entry.device;
      users[user.uid].recentLogins = [
        ...(users[user.uid].recentLogins || []).slice(-19),
        {
          loginAt: entry.loginAt,
          provider: entry.provider,
          device: entry.device,
          appVersion: entry.appVersion,
        },
      ];
      writeJson(LS_USERS, users);
    }
  }

  async heartbeat(onlineFlag = true) {
    if (!this.user) return;
    const now = Date.now();
    const state = store.getState();
    const patch = {
      isOnline: !!onlineFlag,
      lastSeenAt: now,
      activeScene: state.activeScene || 'home',
      playerName: state.playerName || 'オーナー',
      lastDevice: detectDeviceLabel(),
    };

    if (isCloudMode()) {
      try {
        const ctx = getFirebaseContext();
        const { doc, setDoc } = ctx.sdk.fsMod;
        await setDoc(doc(ctx.db, 'users', this.user.uid), patch, { merge: true });
      } catch {
        // ネットワーク切断時は静かにスキップ
      }
    } else {
      const users = readJson(LS_USERS, {});
      users[this.user.uid] = { ...(users[this.user.uid] || { uid: this.user.uid }), ...patch };
      writeJson(LS_USERS, users);
    }
  }

  _onVisibility() {
    this.heartbeat(document.visibilityState === 'visible');
  }

  _onUnload() {
    this.heartbeat(false);
  }
}

export function isPlayerCurrentlyOnline(playerDoc) {
  if (!playerDoc) return false;
  if (!playerDoc.isOnline) return false;
  const last = Number(playerDoc.lastSeenAt || playerDoc.updatedAt || 0);
  return Date.now() - last <= ONLINE_THRESHOLD_MS;
}

export function formatRelativeTime(ts) {
  if (!ts) return '記録なし';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 45) return 'たった今';
  if (diff < 3600) return `${Math.floor(diff / 60)}分前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}時間前`;
  return `${Math.floor(diff / 86400)}日前`;
}

export const presenceManager = new PresenceManager();
