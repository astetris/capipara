export const GAME_META = {
  title: 'カピバラのパラダイス',
  titleEn: 'Capybara Paradise',
  shortTitle: 'カピパラ',
  defaultCafeName: 'カピパラCafe',
  version: '1.0.0',
  storagePrefix: 'capipara_v1_',
};

/**
 * Firebase設定（ご自身のFirebaseコンソールのウェブアプリ設定に差し替えると
 * 即座にクラウド認証＆Firestore自動同期が有効になります。
 * 未設定のままでも自動でローカル永続＋擬似クラウドモードで全機能が遊べます）
 */
export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

/**
 * 管理者として許可するUID / メールアドレス（複数登録可）
 * ※ Firebase未設定のローカルデモ時は管理者パスコードでも入れます
 */
export const ADMIN_CONFIG = {
  allowedUids: [
    // 例: 'your-firebase-uid-here'
  ],
  allowedEmails: [
    // 例: 'admin@example.com'
  ],
  // テスト・ローカル環境用の簡易管理者パスコード（本番運用時は変更推奨）
  localAdminPasscode: 'capipara-admin',
};

export const GAME_BALANCE = {
  starterCoins: 1500,
  maxCapybaras: 6,
  maxCafeSeatsBase: 4,
  tickIntervalMs: 1000,
  autoSaveDebounceMs: 3500,
  maxOfflineHours: 24,
  // 1時間あたりの自然減少量
  decayPerHour: {
    hunger: 7.5,
    energy: 5.0,
    clean: 4.5,
  },
  // 成長に必要な累計経験値（お世話・出勤で増加）
  stageThresholds: {
    baby: 0,
    young: 120,
    adult: 360,
    master: 850,
  },
};

export const GLOBAL_EVENT_DEFAULTS = {
  salesMultiplier: 1.0,
  bondMultiplier: 1.0,
  seasonEvent: 'auto', // 'auto' | 'yuzu' | 'nemophila' | 'watermelon' | 'autumn' | 'none'
  announcement: '『カピバラのパラダイス』へようこそ！まずはショップで最初のカピバラをお迎えしよう🍊',
  maintenanceMode: false,
};
