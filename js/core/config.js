export const GAME_META = {
  title: 'カピバラのパラダイス',
  titleEn: 'Capybara Paradise',
  shortTitle: 'カピパラ',
  defaultCafeName: 'カピパラCafe',
  version: '1.1.0',
  storagePrefix: 'capipara_v1_',
};

export const FIREBASE_CONFIG = {
  "apiKey": "",
  "authDomain": "",
  "projectId": "",
  "storageBucket": "",
  "messagingSenderId": "",
  "appId": ""
};

export const ADMIN_CONFIG = {
  allowedUids: [],
  allowedEmails: [],
  localAdminPasscode: "capipara-admin",
};

export const GAME_BALANCE = {
  starterCoins: 1500,
  maxCapybaras: 6,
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
  announcement: 'v1.1.0公開！ネモフィラ公園＆おやつ投げミニゲーム＆癒やしBGMが追加されました🩵🎵',
  maintenanceMode: false,
};
