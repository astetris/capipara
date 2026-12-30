import * as THREE from 'three';

function hexToRgb(hex) {
  const clean = (hex || '#B68457').replace('#', '');
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function shiftRgb(rgb, delta) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + delta)));
  return `rgb(${c(rgb.r)}, ${c(rgb.g)}, ${c(rgb.b)})`;
}

/**
 * カピバラ特有の「硬めで長い剛毛」が後ろ向きに流れるリアルバンプマップ（共有）
 */
let sharedFurBump = null;
export function getSharedClayBumpTexture() {
  if (sharedFurBump) return sharedFurBump;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);

  // 細かな毛束の凹凸ストロークを数千本描画
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197.3) % W;
    const y = (i * 89.7) % H;
    const len = 12 + (i % 16);
    const bright = 85 + (i % 105);
    ctx.strokeStyle = `rgba(${bright},${bright},${bright},0.55)`;
    ctx.lineWidth = 1.2 + (i % 2) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (i % 5) - 2, y + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedFurBump = tex;
  return tex;
}

/**
 * ボディ用のリアル毛並みカラーテクスチャ（毛色ごとにキャッシュ）
 */
const bodyFurCache = new Map();
export function getBodyFurTexture(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (bodyFurCache.has(key)) return bodyFurCache.get(key);

  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  const baseRgb = hexToRgb(coatInfo.bodyHex);
  const bellyRgb = hexToRgb(coatInfo.bellyHex || coatInfo.bodyHex);

  // 背中〜お腹の自然な毛色グラデーション
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, shiftRgb(baseRgb, -18));
  bg.addColorStop(0.42, shiftRgb(baseRgb, 4));
  bg.addColorStop(0.78, shiftRgb(bellyRgb, 6));
  bg.addColorStop(1.0, shiftRgb(bellyRgb, -10));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 本物のカピバラの硬い差し毛・アンダーコート・ハイライト毛を重層描画
  ctx.lineCap = 'round';
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const len = 10 + Math.random() * 18;
    const angle = (Math.random() - 0.5) * 0.24;
    const tone = Math.random();

    if (tone < 0.36) {
      ctx.strokeStyle = shiftRgb(baseRgb, -30 - Math.random() * 18);
      ctx.globalAlpha = 0.42;
    } else if (tone < 0.72) {
      ctx.strokeStyle = shiftRgb(baseRgb, 12 + Math.random() * 20);
      ctx.globalAlpha = 0.36;
    } else {
      // 太陽に透ける金〜薄茶の差し毛
      ctx.strokeStyle = shiftRgb(bellyRgb, 28);
      ctx.globalAlpha = 0.26;
    }
    ctx.lineWidth = 1.0 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(angle) * len, y + Math.cos(angle) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  bodyFurCache.set(key, tex);
  return tex;
}

/**
 * 頭部用のリアル毛並み＆表情動的CanvasTexture（512x512）
 */
export class FaceTextureController {
  constructor(coatInfo) {
    this.coat = coatInfo;
    this.expression = 'normal';
    this.isBlinking = false;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');

    // 毛並みベースは変更時だけ再生成してまばたき負荷を最小化
    this.baseFurCanvas = document.createElement('canvas');
    this.baseFurCanvas.width = 512;
    this.baseFurCanvas.height = 512;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this._rebuildFurBase();
    this.redraw();
  }

  setCoat(coatInfo) {
    if (this.coat?.id === coatInfo.id) return;
    this.coat = coatInfo;
    this._rebuildFurBase();
    this.redraw();
  }

  setExpression(expr, blink = false) {
    if (this.expression === expr && this.isBlinking === blink) return;
    this.expression = expr;
    this.isBlinking = blink;
    this.redraw();
  }

  _rebuildFurBase() {
    const ctx = this.baseFurCanvas.getContext('2d');
    const W = 512;
    const H = 512;
    const cx = W * 0.5;
    const cy = H * 0.5;

    const baseRgb = hexToRgb(this.coat.bodyHex);
    const snoutRgb = hexToRgb(this.coat.snoutHex);
    const bellyRgb = hexToRgb(this.coat.bellyHex || this.coat.bodyHex);

    // ベース毛色グラデ
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, shiftRgb(baseRgb, -14));
    g.addColorStop(0.5, this.coat.bodyHex);
    g.addColorStop(1, shiftRgb(bellyRgb, -8));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 頭部全体に繊細な毛流れ（額から後方へ放射状に流れる本物らしいファー）
    ctx.lineCap = 'round';
    for (let i = 0; i < 3600; i++) {
      const x = (i * 137.5) % W;
      const y = (i * 93.1) % H;
      const dx = x - cx;
      const dy = y - (cy + 20);
      const len = 8 + (i % 10);
      const ang = Math.atan2(dy, dx);
      const d = (i % 3 === 0 ? -24 : i % 3 === 1 ? 14 : 26);
      ctx.strokeStyle = shiftRgb(baseRgb, d);
      ctx.globalAlpha = i % 3 === 2 ? 0.22 : 0.34;
      ctx.lineWidth = 1.0 + (i % 2) * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len * 0.55, y + Math.sin(ang) * len * 0.65);
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // カピバラ特有の鼻先（マズル）の濃い短毛グラデーション
    const snoutY = cy + 28;
    const snoutGrad = ctx.createRadialGradient(cx, snoutY, 18, cx, snoutY, 82);
    snoutGrad.addColorStop(0, shiftRgb(snoutRgb, -12));
    snoutGrad.addColorStop(0.65, this.coat.snoutHex);
    snoutGrad.addColorStop(1, 'rgba(90, 56, 32, 0)');
    ctx.fillStyle = snoutGrad;
    ctx.beginPath();
    ctx.ellipse(cx, snoutY, 82, 64, 0, 0, Math.PI * 2);
    ctx.fill();

    // 鼻先の細かい毛穴＆ひげの付け根ドット
    ctx.fillStyle = 'rgba(30, 16, 8, 0.26)';
    for (let s = -1; s <= 1; s += 2) {
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          ctx.beginPath();
          ctx.arc(cx + s * (24 + col * 9), snoutY + 12 + row * 8, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  redraw() {
    const ctx = this.ctx;
    const W = 512;
    const H = 512;
    const cx = W * 0.5;
    const cy = H * 0.5;

    ctx.drawImage(this.baseFurCanvas, 0, 0);

    const expr = this.isBlinking && this.expression === 'normal' ? 'sleep' : this.expression;
    const snoutY = cy + 28;

    // ほのかな血色（喜んでいる時だけ少し暖かく）
    if (expr === 'happy' || expr === 'blissful' || expr === 'sparkle') {
      ctx.fillStyle = 'rgba(232, 138, 126, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx - 76, cy + 16, 20, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 76, cy + 16, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 本物のカピバラの目：頭の高めの位置・やや切れ長で穏やかなアーモンド型
    const eyeY = cy - 26;
    const leftX = cx - 64;
    const rightX = cx + 64;

    ctx.strokeStyle = '#26160D';
    ctx.fillStyle = '#21120A';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (expr === 'blissful' || expr === 'sleep') {
      // うっとり／すやすやの細い半月閉じ目（カピバラの温泉顔！）
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(leftX - 18, eyeY);
      ctx.quadraticCurveTo(leftX, eyeY + (expr === 'blissful' ? 9 : 6), leftX + 16, eyeY + 2);
      ctx.moveTo(rightX - 16, eyeY + 2);
      ctx.quadraticCurveTo(rightX, eyeY + (expr === 'blissful' ? 9 : 6), rightX + 18, eyeY);
      ctx.stroke();
    } else if (expr === 'happy' || expr === 'munch') {
      // にっこり柔らかい三日月目
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(leftX - 16, eyeY + 4);
      ctx.quadraticCurveTo(leftX, eyeY - 9, leftX + 16, eyeY + 4);
      ctx.moveTo(rightX - 16, eyeY + 4);
      ctx.quadraticCurveTo(rightX, eyeY - 9, rightX + 16, eyeY + 4);
      ctx.stroke();
    } else {
      // リアル寄りの穏やかで眠たげなダークブラウンの瞳＋上まぶた陰影
      [leftX, rightX].forEach((ex, i) => {
        const side = i === 0 ? -1 : 1;
        // 目の周りの濃いアイライン影
        ctx.fillStyle = 'rgba(42, 24, 14, 0.35)';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 17, 11.5, side * -0.08, 0, Math.PI * 2);
        ctx.fill();

        // 瞳本体（少し細長で優しい目）
        ctx.fillStyle = '#1E1109';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 1, 13.5, 9.5, side * -0.08, 0, Math.PI * 2);
        ctx.fill();

        // 上まぶたが少し被さるカピバラ特有の眠たげライン
        ctx.strokeStyle = '#3B2314';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex - 15, eyeY - 4);
        ctx.quadraticCurveTo(ex, eyeY - 9, ex + 15, eyeY - 4);
        ctx.stroke();

        // 潤んだ瞳の自然なキャッチライト
        ctx.fillStyle = expr === 'sparkle' ? '#FFFFFF' : 'rgba(255, 250, 242, 0.85)';
        ctx.beginPath();
        ctx.arc(ex - 3.5, eyeY - 2, expr === 'sparkle' ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        if (expr === 'sparkle') {
          ctx.beginPath();
          ctx.arc(ex + 4.5, eyeY + 3, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      if (expr === 'pout') {
        ctx.strokeStyle = '#2B180D';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(leftX - 16, eyeY - 11);
        ctx.lineTo(leftX + 12, eyeY - 16);
        ctx.moveTo(rightX + 16, eyeY - 11);
        ctx.lineTo(rightX - 12, eyeY - 16);
        ctx.stroke();
      }
    }

    // 本物のカピバラの鼻の穴（横にやや開いたハの字スリット）
    ctx.fillStyle = '#1C0F08';
    ctx.beginPath();
    ctx.ellipse(cx - 21, snoutY - 8, 8.5, 5.2, -0.35, 0, Math.PI * 2);
    ctx.ellipse(cx + 21, snoutY - 8, 8.5, 5.2, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // 縦に割れた特徴的な上唇（人中）と口元
    ctx.strokeStyle = '#21120A';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, snoutY - 2);
    ctx.lineTo(cx, snoutY + 18);
    ctx.stroke();

    if (expr === 'munch') {
      ctx.fillStyle = '#B85A56';
      ctx.beginPath();
      ctx.ellipse(cx, snoutY + 25, 11, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'pout') {
      ctx.beginPath();
      ctx.moveTo(cx - 18, snoutY + 26);
      ctx.quadraticCurveTo(cx, snoutY + 16, cx + 18, snoutY + 26);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 22, snoutY + 21);
      ctx.quadraticCurveTo(cx - 10, snoutY + 24, cx, snoutY + 17);
      ctx.quadraticCurveTo(cx + 10, snoutY + 24, cx + 22, snoutY + 21);
      ctx.stroke();
    }

    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
