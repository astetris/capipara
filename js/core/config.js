export const GAME_META = {
  title: 'カピバラのパラダイス',
  titleEn: 'Capybara Paradise',
  shortTitle: 'カピパラ',
  defaultCafeName: 'カピパラCafe',
  version: '2.1.0',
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
  announcement: 'v2.1.0公開！おうち(縁側＆室内窓)・カフェ(アーチ窓＆並木道)・公園(東屋＆観覧車)＋360°遠景を大幅進化🏡☕🌳',
  maintenanceMode: false,
};
