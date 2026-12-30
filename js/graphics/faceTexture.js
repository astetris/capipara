import * as THREE from 'three';

function hexToRgb(hex) {
  const clean = (hex || '#B68457').replace('#', '');
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbStr(r, g, b, a = 1) {
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1
    ? `rgb(${cl(r)},${cl(g)},${cl(b)})`
    : `rgba(${cl(r)},${cl(g)},${cl(b)},${a})`;
}

// 決定的乱数（毛並みの再現性＆高速生成用）
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 家具・木桶用のやさしい微細ノイズバンプ（itemBuilders.jsと共有）
 */
let sharedClayBump = null;
export function getSharedClayBumpTexture() {
  if (sharedClayBump) return sharedClayBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const rand = mulberry32(101);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 122 + Math.floor(rand() * 14);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedClayBump = tex;
  return tex;
}

/**
 * 1024x1024 超繊細リアル毛流れテクスチャ（U=周方向, V=体軸方向：鼻先→お尻）
 * 本物のカピバラの「細く長い剛毛が後ろ向きに揃って流れる質感」を再現
 */
const furTextureCache = new Map();
export function getRealisticFurTextures(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (furTextureCache.has(key)) return furTextureCache.get(key);

  const W = 512;
  const H = 1024;
  const base = hexToRgb(coatInfo.bodyHex);
  const snout = hexToRgb(coatInfo.snoutHex);
  const belly = hexToRgb(coatInfo.bellyHex || coatInfo.bodyHex);

  // カラーキャンバス
  const colCanvas = document.createElement('canvas');
  colCanvas.width = W;
  colCanvas.height = H;
  const ctx = colCanvas.getContext('2d');

  // バンプキャンバス（非常に繊細な毛筋のみ・ブツブツなし）
  const bmpCanvas = document.createElement('canvas');
  bmpCanvas.width = W;
  bmpCanvas.height = H;
  const bctx = bmpCanvas.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  // 1. ベース毛色（背中がほんのり深く、お腹側が柔らかいナチュラルグラデーション）
  // ロフトUVでは u=0.25 が背中(+Y), u=0.75 がお腹(-Y), v=0 がお尻, v=1 が鼻先
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0.0, rgbStr(base.r, base.g, base.b));
  bg.addColorStop(0.25, rgbStr(base.r - 12, base.g - 11, base.b - 9)); // 背中側
  bg.addColorStop(0.5, rgbStr(base.r, base.g, base.b));
  bg.addColorStop(0.75, rgbStr(belly.r + 6, belly.g + 5, belly.b + 4)); // お腹側
  bg.addColorStop(1.0, rgbStr(base.r, base.g, base.b));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. 細く長い毛並みストローク（18,000本の繊細な繊維を重ねて本物の毛皮感を作る）
  const rand = mulberry32(key.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  ctx.lineCap = 'round';
  bctx.lineCap = 'round';

  for (let i = 0; i < 16000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 14 + rand() * 26;
    const drift = (rand() - 0.5) * 4.5;
    const lw = 0.65 + rand() * 0.95;

    // 背中・お腹の位置に応じた基本色ブレンド
    const bellyMix = Math.max(0, Math.sin((x / W) * Math.PI * 2 - Math.PI) * 0.65);
    const cr = base.r * (1 - bellyMix) + belly.r * bellyMix;
    const cg = base.g * (1 - bellyMix) + belly.g * bellyMix;
    const cb = base.b * (1 - bellyMix) + belly.b * bellyMix;

    const rTone = rand();
    let dr, dg, db, alpha;
    if (rTone < 0.35) {
      // アンダーコートの自然な陰影
      dr = -20 - rand() * 14;
      dg = -18 - rand() * 12;
      db = -14 - rand() * 10;
      alpha = 0.24;
    } else if (rTone < 0.78) {
      // メインの柔らかい茶毛
      dr = (rand() - 0.4) * 18;
      dg = (rand() - 0.4) * 16;
      db = (rand() - 0.4) * 12;
      alpha = 0.28;
    } else {
      // 光を受ける細かな黄金〜ベージュ差し毛（カピバラの毛並みの生命線！）
      dr = 24 + rand() * 22;
      dg = 20 + rand() * 18;
      db = 12 + rand() * 14;
      alpha = 0.22;
    }

    ctx.strokeStyle = rgbStr(cr + dr, cg + dg, cb + db, alpha);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + drift, y + len);
    ctx.stroke();

    // 対応する極細バンプライン
    if (i % 2 === 0) {
      const bv = rTone > 0.65 ? 168 : 102;
      bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.28)`;
      bctx.lineWidth = lw;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + drift, y + len);
      bctx.stroke();
    }
  }

  // 頭部用テクスチャ（鼻先だけ自然にグラデーションで少し濃く＆短毛にする）
  const headCanvas = document.createElement('canvas');
  headCanvas.width = W;
  headCanvas.height = H;
  const hctx = headCanvas.getContext('2d');
  hctx.drawImage(colCanvas, 0, 0);

  // 鼻先（vが大きい領域 → Canvasの上端 y=0..220 付近 ※Texture flipY=trueのため）
  const snoutGrad = hctx.createLinearGradient(0, 0, 0, H * 0.28);
  snoutGrad.addColorStop(0.0, rgbStr(snout.r, snout.g, snout.b, 0.72));
  snoutGrad.addColorStop(0.45, rgbStr(snout.r, snout.g, snout.b, 0.34));
  snoutGrad.addColorStop(1.0, rgbStr(snout.r, snout.g, snout.b, 0.0));
  hctx.fillStyle = snoutGrad;
  hctx.fillRect(0, 0, W, H * 0.28);

  const bodyMap = new THREE.CanvasTexture(colCanvas);
  bodyMap.colorSpace = THREE.SRGBColorSpace;
  bodyMap.wrapS = THREE.RepeatWrapping;
  bodyMap.wrapT = THREE.ClampToEdgeWrapping;
  bodyMap.anisotropy = 4;

  const headMap = new THREE.CanvasTexture(headCanvas);
  headMap.colorSpace = THREE.SRGBColorSpace;
  headMap.wrapS = THREE.RepeatWrapping;
  headMap.wrapT = THREE.ClampToEdgeWrapping;
  headMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const pack = { bodyMap, headMap, bumpMap };
  furTextureCache.set(key, pack);
  return pack;
}

/**
 * 3D多層シェルファー用の毛束アルファマップ（3層分：内→中→外で先端が細くフサフサになる）
 */
let sharedShellAlphas = null;
export function getShellFurAlphaMaps() {
  if (sharedShellAlphas) return sharedShellAlphas;

  const layers = [
    { density: 9500, radius: 2.1, seed: 11 }, // 内層（密な毛束）
    { density: 6800, radius: 1.55, seed: 22 }, // 中層
    { density: 4400, radius: 1.15, seed: 33 }, // 外層（細い毛先が輪郭をフワッと見せる）
  ];

  sharedShellAlphas = layers.map((cfg) => {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, S, S);

    const rand = mulberry32(cfg.seed);
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < cfg.density; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const rx = cfg.radius * (0.65 + rand() * 0.55);
      const ry = rx * (1.8 + rand() * 1.4); // 毛流れに沿った縦長毛束
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 3.2);
    return tex;
  });

  return sharedShellAlphas;
}

/**
 * 立体3D眼球用のリアルなダークブラウン虹彩テクスチャ（濡れたように優しくて深い瞳）
 */
let sharedEyeTexture = null;
export function getRealisticEyeTexture() {
  if (sharedEyeTexture) return sharedEyeTexture;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // 深みのあるこげ茶の虹彩
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 14, S * 0.5, S * 0.5, S * 0.48);
  g.addColorStop(0.0, '#0D0704');
  g.addColorStop(0.45, '#1D1008');
  g.addColorStop(0.75, '#3E2312');
  g.addColorStop(0.95, '#1B0E07');
  g.addColorStop(1.0, '#120905');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // 優しい光のキャッチライト（2点）
  ctx.fillStyle = 'rgba(255, 252, 245, 0.92)';
  ctx.beginPath();
  ctx.ellipse(S * 0.41, S * 0.39, 20, 14, -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 248, 235, 0.42)';
  ctx.beginPath();
  ctx.arc(S * 0.62, S * 0.62, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedEyeTexture = tex;
  return tex;
}
