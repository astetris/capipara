export const GAME_META = {
  title: 'カピバラのパラダイス',
  titleEn: 'Capybara Paradise',
  shortTitle: 'カピパラ',
  defaultCafeName: 'カピパラCafe',
  version: '1.8.2',
  storagePrefix: 'capipara_v1_',
};

export const FIREBASE_CONFIG = {
  "apiKey": "AIzaSyB_OFNFJGEegDLq-ZKuA-Vlhh2ymyQfxRQ",
  "authDomain": "capybara-paradise-7e440.firebaseapp.com",
  "projectId": "capybara-paradise-7e440",
  "storageBucket": "capybara-paradise-7e440.firebasestorage.app",
  "messagingSenderId": "587325398690",
  "appId": "1:587325398690:web:4f1e91be0831d10e4701fb",
  "measurementId": "G-H6WV0BB910"
};

export const ADMIN_CONFIG = {
  allowedUids: [],
  allowedEmails: [],
  localAdminPasscode: "capipara-admin",
};

export const GAME_BALANCE = {
  starterCoins: 1500,
  maxCapybaras: 12,
  maxCafeSeatsBase: 4,
  tickIntervalMs: 1000,
  autoSaveDebounceMs: 3500,
  maxOfflineHours: 24,
  decayPerHour: {
    hunger: 7.5,
    energy: 5.0,
    clean: 4.5,
  },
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
  seasonEvent: 'auto',
  announcement: 'v1.8.2公開！長い四角丸マズル・シームレス太首・高配置まったり瞳＆絵本毛並みでカピバラらしさ大幅UP🍊',
  maintenanceMode: false,
};
