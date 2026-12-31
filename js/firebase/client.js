import { FIREBASE_CONFIG } from '../core/config.js?v=1.9.0';

const FB_VER = '10.14.1';

let ctx = {
  initialized: false,
  mode: 'local', // 'firebase' | 'local'
  app: null,
  auth: null,
  db: null,
  sdk: null,
  statusText: 'ローカル保存モード（Firebase未設定）',
};

export function isFirebaseConfigured() {
  return Boolean(
    FIREBASE_CONFIG &&
      typeof FIREBASE_CONFIG.apiKey === 'string' &&
      FIREBASE_CONFIG.apiKey.trim().length > 10 &&
      FIREBASE_CONFIG.projectId &&
      FIREBASE_CONFIG.projectId.trim().length > 2
  );
}

export async function initFirebase() {
  if (ctx.initialized) return ctx;

  if (!isFirebaseConfigured()) {
    ctx.initialized = true;
    ctx.mode = 'local';
    ctx.statusText = 'ローカル・デモクラウドモード（config.jsにFirebase設定を入れるとクラウド同期ON）';
    return ctx;
  }

  try {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-firestore.js`),
    ]);

    const app = appMod.getApps().length
      ? appMod.getApps()[0]
      : appMod.initializeApp(FIREBASE_CONFIG);

    const auth = authMod.getAuth(app);
    auth.languageCode = 'ja';
    const db = fsMod.getFirestore(app);

    ctx = {
      initialized: true,
      mode: 'firebase',
      app,
      auth,
      db,
      sdk: { appMod, authMod, fsMod },
      statusText: `Firebaseクラウド接続済 (${FIREBASE_CONFIG.projectId})`,
    };
  } catch (err) {
    console.warn('[Firebase] 初期化に失敗したためローカルモードへ切替:', err);
    ctx = {
      initialized: true,
      mode: 'local',
      app: null,
      auth: null,
      db: null,
      sdk: null,
      statusText: 'オフライン / ローカルモード（クラウド初期化待機中）',
    };
  }

  return ctx;
}

export function getFirebaseContext() {
  return ctx;
}

export function isCloudMode() {
  return ctx.mode === 'firebase' && Boolean(ctx.auth && ctx.db);
}

export function translateAuthError(err) {
  const code = err?.code || '';
  const map = {
    'auth/popup-closed-by-user': 'ログイン画面が閉じられました。もう一度お試しください。',
    'auth/popup-blocked': 'ブラウザのポップアップがブロックされました。ポップアップを許可してください。',
    'auth/cancelled-popup-request': 'ログイン処理が中断されました。',
    'auth/configuration-not-found':
      'Firebase Authentication でこのログイン方式が未有効です（Firebaseコンソールの Authentication > Sign-in method を確認してください）。',
    'auth/operation-not-allowed':
      'この認証方式は現在無効です（Apple連携にはApple Developer Program登録とFirebase側の有効化が必要です）。',
    'auth/unauthorized-domain':
      `現在のドメイン（${location.hostname}）が Firebase の「承認済みドメイン」に登録されていません。`,
    'auth/email-already-in-use': 'このメールアドレスはすでに登録されています。',
    'auth/invalid-email': 'メールアドレスの形式が正しくありません。',
    'auth/weak-password': 'パスワードは6文字以上で設定してください。',
    'auth/user-not-found': 'アカウントが見つかりませんでした。',
    'auth/wrong-password': 'メールアドレスまたはパスワードが違います。',
    'auth/invalid-credential': 'メールアドレスまたはパスワードが正しくありません。',
    'auth/credential-already-in-use': 'このアカウントはすでに別のユーザーと連携されています。',
    'auth/provider-already-linked': 'このプロバイダはすでに連携済みです。',
    'auth/requires-recent-login': '安全のため、一度ログアウトして再ログインしてから実行してください。',
  };
  return map[code] || err?.message || '認証エラーが発生しました。';
}
