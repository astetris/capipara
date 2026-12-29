export function getRealTimeSnapshot(overrideHour = null) {
  const now = new Date();
  const hours = overrideHour !== null ? overrideHour : now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  const decimalHour = hours + minutes / 60 + seconds / 3600;
  const month = now.getMonth() + 1;
  const day = now.getDate();

  let phase = 'day';
  let phaseLabel = 'ひる';
  let icon = '☀️';

  if (decimalHour >= 5 && decimalHour < 8.5) {
    phase = 'dawn';
    phaseLabel = 'あさ';
    icon = '🌅';
  } else if (decimalHour >= 8.5 && decimalHour < 16) {
    phase = 'day';
    phaseLabel = 'ひる';
    icon = '☀️';
  } else if (decimalHour >= 16 && decimalHour < 19) {
    phase = 'sunset';
    phaseLabel = 'ゆうがた';
    icon = '🌇';
  } else {
    phase = 'night';
    phaseLabel = 'よる';
    icon = '🌙';
  }

  const hh = String(Math.floor(hours)).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');

  return {
    now,
    month,
    day,
    hours,
    minutes,
    decimalHour,
    timeText: `${hh}:${mm}`,
    dateText: `${now.getFullYear()}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`,
    phase,
    phaseLabel,
    icon,
    isNight: phase === 'night',
  };
}

/**
 * 時刻に応じた3Dライティング＆空色の滑らかな補間パラメータを返す
 */
export function getLightingPalette(decimalHour) {
  const keyframes = [
    { h: 0,  sky: [0x1b, 0x24, 0x3b], fog: [0x22, 0x2d, 0x45], sun: [0x88, 0xa8, 0xff], sunInt: 0.45, hemiSky: [0x4c, 0x62, 0x94], hemiGnd: [0x2a, 0x22, 0x1e], hemiInt: 0.55, lampInt: 1.4 },
    { h: 5,  sky: [0x39, 0x3e, 0x64], fog: [0x5d, 0x56, 0x76], sun: [0xff, 0xb8, 0x84], sunInt: 0.65, hemiSky: [0x8f, 0x7c, 0x99], hemiGnd: [0x4a, 0x39, 0x2d], hemiInt: 0.68, lampInt: 0.9 },
    { h: 7,  sky: [0xff, 0xd8, 0xb8], fog: [0xff, 0xe4, 0xc8], sun: [0xff, 0xe1, 0xb0], sunInt: 1.25, hemiSky: [0xff, 0xf2, 0xdc], hemiGnd: [0xb8, 0x96, 0x74], hemiInt: 0.88, lampInt: 0.25 },
    { h: 12, sky: [0xc4, 0xe6, 0xf7], fog: [0xe6, 0xf3, 0xf8], sun: [0xff, 0xf8, 0xe8], sunInt: 1.55, hemiSky: [0xff, 0xfd, 0xf5], hemiGnd: [0xc7, 0xa7, 0x82], hemiInt: 0.98, lampInt: 0.0 },
    { h: 16, sky: [0xf7, 0xd6, 0xa8], fog: [0xf8, 0xde, 0xba], sun: [0xff, 0xc8, 0x78], sunInt: 1.35, hemiSky: [0xff, 0xe4, 0xbd], hemiGnd: [0xb5, 0x86, 0x5e], hemiInt: 0.88, lampInt: 0.35 },
    { h: 18, sky: [0xee, 0x8b, 0x6d], fog: [0xe6, 0x9d, 0x83], sun: [0xff, 0x8d, 0x54], sunInt: 1.05, hemiSky: [0xff, 0xb0, 0x8c], hemiGnd: [0x78, 0x4d, 0x3d], hemiInt: 0.78, lampInt: 0.95 },
    { h: 20, sky: [0x24, 0x2f, 0x4d], fog: [0x2c, 0x36, 0x52], sun: [0x99, 0xb4, 0xff], sunInt: 0.50, hemiSky: [0x58, 0x6d, 0xa1], hemiGnd: [0x33, 0x29, 0x23], hemiInt: 0.58, lampInt: 1.45 },
    { h: 24, sky: [0x1b, 0x24, 0x3b], fog: [0x22, 0x2d, 0x45], sun: [0x88, 0xa8, 0xff], sunInt: 0.45, hemiSky: [0x4c, 0x62, 0x94], hemiGnd: [0x2a, 0x22, 0x1e], hemiInt: 0.55, lampInt: 1.4 },
  ];

  const h = ((decimalHour % 24) + 24) % 24;
  let k0 = keyframes[0];
  let k1 = keyframes[keyframes.length - 1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (h >= keyframes[i].h && h <= keyframes[i + 1].h) {
      k0 = keyframes[i];
      k1 = keyframes[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.h - k0.h);
  const t = (h - k0.h) / span;

  const lerp = (a, b) => a + (b - a) * t;
  const lerpRgb = (c0, c1) =>
    ((Math.round(lerp(c0[0], c1[0])) & 0xff) << 16) |
    ((Math.round(lerp(c0[1], c1[1])) & 0xff) << 8) |
    (Math.round(lerp(c0[2], c1[2])) & 0xff);

  // 太陽高度（昼に高く、夜に低角度）
  const sunAngle = ((h - 6) / 12) * Math.PI;
  const sunY = Math.max(3.2, Math.sin(sunAngle) * 14 + 3);
  const sunX = Math.cos(sunAngle) * 14;
  const sunZ = 8;

  return {
    skyHex: lerpRgb(k0.sky, k1.sky),
    fogHex: lerpRgb(k0.fog, k1.fog),
    sunHex: lerpRgb(k0.sun, k1.sun),
    sunIntensity: lerp(k0.sunInt, k1.sunInt),
    hemiSkyHex: lerpRgb(k0.hemiSky, k1.hemiSky),
    hemiGroundHex: lerpRgb(k0.hemiGnd, k1.hemiGnd),
    hemiIntensity: lerp(k0.hemiInt, k1.hemiInt),
    lampIntensity: lerp(k0.lampInt, k1.lampInt),
    sunPos: [sunX, sunY, sunZ],
  };
}

export function resolveSeasonEvent(configuredMode = 'auto') {
  if (configuredMode && configuredMode !== 'auto') {
    return SEASON_EVENTS[configuredMode] || SEASON_EVENTS.none;
  }
  const month = new Date().getMonth() + 1;
  if (month === 12 || month <= 2) return SEASON_EVENTS.yuzu;
  if (month >= 3 && month <= 5) return SEASON_EVENTS.nemophila;
  if (month >= 6 && month <= 8) return SEASON_EVENTS.watermelon;
  return SEASON_EVENTS.autumn;
}

export const SEASON_EVENTS = {
  yuzu: {
    id: 'yuzu',
    name: '冬至のぽかぽかゆず湯フェス',
    badge: '🍊 ゆず湯シーズン',
    bonusText: 'ゆず湯の回復効果＋20% / カフェ売上＋10%',
    cafeBonus: 1.1,
    bathBonus: 1.2,
  },
  nemophila: {
    id: 'nemophila',
    name: '春のネモフィラ散歩フェア',
    badge: '🩵 ネモフィラ季節',
    bonusText: 'なでなでのなつき度＋20% / 来客スピードアップ',
    cafeBonus: 1.1,
    bathBonus: 1.0,
  },
  watermelon: {
    id: 'watermelon',
    name: '夏の大スイカ割り祭り',
    badge: '🍉 スイカ夏祭り',
    bonusText: 'エサ満足度＋20% / カフェ売上＋15%',
    cafeBonus: 1.15,
    bathBonus: 1.0,
  },
  autumn: {
    id: 'autumn',
    name: '実りの紅葉珈琲ウィーク',
    badge: '🍁 紅葉カフェ祭',
    bonusText: 'カフェ売上＋15% / 評価アップ率上昇',
    cafeBonus: 1.15,
    bathBonus: 1.0,
  },
  none: {
    id: 'none',
    name: 'のんびり通常営業',
    badge: '🌿 のんびり日和',
    bonusText: '今日も平和なカピバラ日和',
    cafeBonus: 1.0,
    bathBonus: 1.0,
  },
};
