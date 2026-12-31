import { ADMIN_CONFIG, GAME_META } from '../core/config.js?v=2.2.2';
import { getFirebaseContext, initFirebase, isCloudMode, translateAuthError } from './client.js?v=2.2.2';

const LS_ACCOUNTS = `${GAME_META.storagePrefix}local_accounts`;
const LS_ACTIVE_UID = `${GAME_META.storagePrefix}active_uid`;
const LS_LOCAL_ADMIN = `${GAME_META.storagePrefix}local_admin_unlocked`;

let currentUser = null;
const authListeners = new Set();

function readLocalAccounts() {
  try {
    return JSON.parse(localStorage.getItem(LS_ACCOUNTS) || '{}');
  } catch {
    return {};
  }
}

function writeLocalAccounts(map) {
  localStorage.setItem(LS_ACCOUNTS, JSON.stringify(map));
}

function normalizeFirebaseUser(fbUser) {
  if (!fbUser) return null;
  const providers = (fbUser.providerData || []).map((p) => p.providerId);
  return {
    uid: fbUser.uid,
    displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'ゲストオーナー'),
    email: fbUser.email || '',
    photoURL: fbUser.photoURL || '',
    isAnonymous: !!fbUser.isAnonymous,
    providers,
    isLocal: false,
    raw: fbUser,
  };
}

function emitUser(user) {
  currentUser = user;
  authListeners.forEach((fn) => fn(currentUser));
}

export function onAuthChanged(fn) {
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

export function getCurrentUser() {
  return currentUser;
}

export async function initAuth() {
  const ctx = await initFirebase();

  if (isCloudMode()) {
    const { onAuthStateChanged } = ctx.sdk.authMod;
    return new Promise((resolve) => {
      let resolved = false;
      onAuthStateChanged(ctx.auth, (fbUser) => {
        const normalized = normalizeFirebaseUser(fbUser);
        emitUser(normalized);
        if (!resolved) {
          resolved = true;
          resolve(normalized);
        }
      });
    });
  }

  // ローカル・デモクラウドモードの自動復帰
  const activeUid = localStorage.getItem(LS_ACTIVE_UID);
  const accounts = readLocalAccounts();
  if (activeUid && accounts[activeUid]) {
    emitUser(accounts[activeUid]);
    return accounts[activeUid];
  }
  emitUser(null);
  return null;
}

// --- ログイン系 ---

export async function signInWithGoogle() {
  const ctx = await initFirebase();
  if (isCloudMode()) {
    try {
      const { GoogleAuthProvider, signInWithPopup } = ctx.sdk.authMod;
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const res = await signInWithPopup(ctx.auth, provider);
      return { ok: true, user: normalizeFirebaseUser(res.user) };
    } catch (err) {
      return { ok: false, message: translateAuthError(err), code: err?.code };
    }
  }

  // ローカルデモ用Google擬似アカウント
  const accounts = readLocalAccounts();
  const uid = 'local_google_owner';
  const acc = accounts[uid] || {
    uid,
    displayName: 'Googleオーナー(ローカル)',
    email: 'owner.demo@gmail.com',
    isAnonymous: false,
    providers: ['google.com'],
    isLocal: true,
  };
  accounts[uid] = acc;
  writeLocalAccounts(accounts);
  localStorage.setItem(LS_ACTIVE_UID, uid);
  emitUser(acc);
  return { ok: true, user: acc, notice: 'ローカルモードのためデモGoogleアカウントでログインしました。' };
}

export async function signInWithApple() {
  const ctx = await initFirebase();
  if (isCloudMode()) {
    try {
      const { OAuthProvider, signInWithPopup } = ctx.sdk.authMod;
      const provider = new OAuthProvider('apple.com');
      provider.addScope('email');
      provider.addScope('name');
      const res = await signInWithPopup(ctx.auth, provider);
      return { ok: true, user: normalizeFirebaseUser(res.user) };
    } catch (err) {
      return { ok: false, message: translateAuthError(err), code: err?.code };
    }
  }

  return {
    ok: false,
    message:
      'Appleアカウント連携は、Firebase設定＋Apple Developer Program（年額99ドル）での Sign in with Apple 有効化後に利用できます。現在はGoogle・メール・ゲストで遊べます！',
  };
}

export async function signInWithEmail(email, password) {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, message: 'メールアドレスとパスワードを入力してください。' };
  }

  const ctx = await initFirebase();
  if (isCloudMode()) {
    try {
      const { signInWithEmailAndPassword } = ctx.sdk.authMod;
      const res = await signInWithEmailAndPassword(ctx.auth, cleanEmail, password);
      return { ok: true, user: normalizeFirebaseUser(res.user) };
    } catch (err) {
      return { ok: false, message: translateAuthError(err) };
    }
  }

  const accounts = readLocalAccounts();
  const found = Object.values(accounts).find((a) => a.email === cleanEmail && a._pw === password);
  if (!found) {
    return { ok: false, message: '該当するローカルアカウントがありません。「新規登録」をお試しください。' };
  }
  localStorage.setItem(LS_ACTIVE_UID, found.uid);
  emitUser(found);
  return { ok: true, user: found };
}

export async function signUpWithEmail(email, password) {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: '正しいメールアドレスを入力してください。' };
  }
  if (!password || password.length < 6) {
    return { ok: false, message: 'パスワードは6文字以上にしてください。' };
  }

  const ctx = await initFirebase();
  if (isCloudMode()) {
    try {
      const { createUserWithEmailAndPassword } = ctx.sdk.authMod;
      const res = await createUserWithEmailAndPassword(ctx.auth, cleanEmail, password);
      return { ok: true, user: normalizeFirebaseUser(res.user) };
    } catch (err) {
      return { ok: false, message: translateAuthError(err) };
    }
  }

  const accounts = readLocalAccounts();
  if (Object.values(accounts).some((a) => a.email === cleanEmail)) {
    return { ok: false, message: 'このメールアドレスはすでに登録されています。' };
  }
  const uid = 'local_mail_' + Math.random().toString(36).slice(2, 10);
  const acc = {
    uid,
    displayName: cleanEmail.split('@')[0],
    email: cleanEmail,
    _pw: password,
    isAnonymous: false,
    providers: ['password'],
    isLocal: true,
  };
  accounts[uid] = acc;
  writeLocalAccounts(accounts);
  localStorage.setItem(LS_ACTIVE_UID, uid);
  emitUser(acc);
  return { ok: true, user: acc };
}

export async function signInAsGuest() {
  const ctx = await initFirebase();
  if (isCloudMode()) {
    try {
      const { signInAnonymously } = ctx.sdk.authMod;
      const res = await signInAnonymously(ctx.auth);
      return { ok: true, user: normalizeFirebaseUser(res.user) };
    } catch (err) {
      return { ok: false, message: translateAuthError(err) };
    }
  }

  const accounts = readLocalAccounts();
  let existingGuest = Object.values(accounts).find((a) => a.isAnonymous);
  if (!existingGuest) {
    const uid = 'local_guest_' + Math.random().toString(36).slice(2, 9);
    existingGuest = {
      uid,
      displayName: 'ゲストオーナー',
      email: '',
      isAnonymous: true,
      providers: [],
      isLocal: true,
    };
    accounts[uid] = existingGuest;
    writeLocalAccounts(accounts);
  }
  localStorage.setItem(LS_ACTIVE_UID, existingGuest.uid);
  emitUser(existingGuest);
  return { ok: true, user: existingGuest };
}

// --- アカウント連携・連携解除・ログアウト ---

export async function linkGoogleProvider() {
  const ctx = getFirebaseContext();
  if (!currentUser) return { ok: false, message: 'ログインしていません。' };

  if (isCloudMode()) {
    try {
      const { GoogleAuthProvider, linkWithPopup } = ctx.sdk.authMod;
      const res = await linkWithPopup(ctx.auth.currentUser, new GoogleAuthProvider());
      const norm = normalizeFirebaseUser(res.user);
      emitUser(norm);
      return { ok: true, user: norm, message: 'Googleアカウントを連携しました！' };
    } catch (err) {
      return { ok: false, message: translateAuthError(err) };
    }
  }

  const accounts = readLocalAccounts();
  const acc = accounts[currentUser.uid];
  if (acc && !acc.providers.includes('google.com')) {
    acc.providers.push('google.com');
    acc.isAnonymous = false;
    acc.email = acc.email || 'linked.demo@gmail.com';
    writeLocalAccounts(accounts);
    emitUser({ ...acc });
  }
  return { ok: true, user: currentUser, message: 'Googleアカウント連携(ローカル)を完了しました！' };
}

export async function linkAppleProvider() {
  const ctx = getFirebaseContext();
  if (!currentUser) return { ok: false, message: 'ログインしていません。' };

  if (isCloudMode()) {
    try {
      const { OAuthProvider, linkWithPopup } = ctx.sdk.authMod;
      const provider = new OAuthProvider('apple.com');
      const res = await linkWithPopup(ctx.auth.currentUser, provider);
      const norm = normalizeFirebaseUser(res.user);
      emitUser(norm);
      return { ok: true, user: norm, message: 'Appleアカウントを連携しました！' };
    } catch (err) {
      return { ok: false, message: translateAuthError(err) };
    }
  }

  return {
    ok: false,
    message: 'Appleアカウント連携は Firebase ＋ Apple Developer 設定後に有効になります。',
  };
}

export async function unlinkProvider(providerId) {
  const ctx = getFirebaseContext();
  if (!currentUser) return { ok: false, message: 'ログインしていません。' };

  if (isCloudMode()) {
    if ((currentUser.providers || []).length <= 1) {
      return { ok: false, message: 'ログイン手段が1つだけのため解除できません。別の手段を連携してから解除してください。' };
    }
    try {
      const { unlink } = ctx.sdk.authMod;
      const res = await unlink(ctx.auth.currentUser, providerId);
      const norm = normalizeFirebaseUser(res);
      emitUser(norm);
      return { ok: true, user: norm, message: '連携を解除しました。' };
    } catch (err) {
      return { ok: false, message: translateAuthError(err) };
    }
  }

  const accounts = readLocalAccounts();
  const acc = accounts[currentUser.uid];
  if (!acc || acc.providers.length <= 1) {
    return { ok: false, message: '最低1つのログイン手段が必要です。' };
  }
  acc.providers = acc.providers.filter((p) => p !== providerId);
  writeLocalAccounts(accounts);
  emitUser({ ...acc });
  return { ok: true, user: currentUser, message: '連携を解除しました。' };
}

export async function logout() {
  const ctx = getFirebaseContext();
  if (isCloudMode()) {
    try {
      const { signOut } = ctx.sdk.authMod;
      await signOut(ctx.auth);
    } catch (err) {
      console.warn(err);
    }
  }
  localStorage.removeItem(LS_ACTIVE_UID);
  emitUser(null);
  return { ok: true };
}

// --- 管理者権限チェック ---

export function isAdminUser(user = currentUser) {
  if (sessionStorage.getItem(LS_LOCAL_ADMIN) === '1') return true;
  if (!user) return false;
  if (ADMIN_CONFIG.allowedUids.includes(user.uid)) return true;
  if (user.email && ADMIN_CONFIG.allowedEmails.includes(user.email.toLowerCase())) return true;
  return false;
}

export function tryUnlockAdminWithPasscode(passcode) {
  if (passcode && passcode === ADMIN_CONFIG.localAdminPasscode) {
    sessionStorage.setItem(LS_LOCAL_ADMIN, '1');
    return { ok: true };
  }
  return { ok: false, message: '管理者パスコードが正しくありません。' };
}

export function lockAdminSession() {
  sessionStorage.removeItem(LS_LOCAL_ADMIN);
}
