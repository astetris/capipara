import * as THREE from 'three';

/**
 * クレイの微細なざらつき（手触り感）を出す軽量ノイズテクスチャ（全マテリアル共有）
 */
let sharedClayBump = null;
export function getSharedClayBumpTexture() {
  if (sharedClayBump) return sharedClayBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + Math.floor(Math.random() * 24);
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
 * 1匹のカピバラ頭部に貼る動的CanvasTextureコントローラー
 * SphereGeometry(phiStart = -PI/2) を使うことで、キャンバス中央(u=0.5, v=0.5)が
 * ちょうど正面(+Z)に反転なしで綺麗に収まる。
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

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.redraw();
  }

  setCoat(coatInfo) {
    if (this.coat?.id === coatInfo.id) return;
    this.coat = coatInfo;
    this.redraw();
  }

  setExpression(expr, blink = false) {
    if (this.expression === expr && this.isBlinking === blink) return;
    this.expression = expr;
    this.isBlinking = blink;
    this.redraw();
  }

  redraw() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;

    // 1. ベース毛色
    ctx.fillStyle = this.coat.bodyHex || '#B68457';
    ctx.fillRect(0, 0, W, H);

    // やわらかな上部のハイライト＆下部の陰影（クレイの立体感補助）
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(255, 248, 232, 0.14)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(1, 'rgba(65, 38, 18, 0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // さりげない毛並みストローク（クレイ粘土の温もり）
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.08)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 42; i++) {
      const rx = (i * 73) % W;
      const ry = (i * 47) % H;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 6, ry + 10);
      ctx.stroke();
    }

    // 2. カピバラ特有の濃茶色の鼻先（マズル）グラデーション
    const snoutY = cy + 30;
    const snoutGrad = ctx.createRadialGradient(cx, snoutY - 8, 16, cx, snoutY, 72);
    snoutGrad.addColorStop(0, this.coat.snoutHex || '#6F482D');
    snoutGrad.addColorStop(0.72, this.coat.snoutHex || '#6F482D');
    snoutGrad.addColorStop(1, 'rgba(111, 72, 45, 0)');
    ctx.fillStyle = snoutGrad;
    ctx.beginPath();
    ctx.ellipse(cx, snoutY, 74, 58, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. ほっぺ（表情で濃さ調整）
    const blushAlpha =
      this.expression === 'happy' || this.expression === 'blissful' || this.expression === 'sparkle'
        ? 0.52
        : 0.28;
    ctx.fillStyle = `rgba(244, 146, 134, ${blushAlpha})`;
    ctx.beginPath();
    ctx.ellipse(cx - 72, cy + 20, 20, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 72, cy + 20, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. 両目（7表情＋まばたき対応）
    const eyeY = cy - 16;
    const leftX = cx - 54;
    const rightX = cx + 54;
    const expr = this.isBlinking && this.expression === 'normal' ? 'sleep' : this.expression;

    ctx.strokeStyle = '#331E12';
    ctx.fillStyle = '#331E12';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (expr === 'blissful') {
      // 温泉うっとり（下がりカーブのほわほわ閉じ目）
      ctx.lineWidth = 7.5;
      this._drawArcEye(ctx, leftX, eyeY + 4, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      this._drawArcEye(ctx, rightX, eyeY + 4, 16, 0.15 * Math.PI, 0.85 * Math.PI);
    } else if (expr === 'happy' || expr === 'munch') {
      // ニコニコにっこり目（上向きカーブ）
      ctx.lineWidth = 7.5;
      this._drawArcEye(ctx, leftX, eyeY + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI);
      this._drawArcEye(ctx, rightX, eyeY + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI);
    } else if (expr === 'sleep') {
      // すやすや一本線
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(leftX - 15, eyeY + 2);
      ctx.quadraticCurveTo(leftX, eyeY + 9, leftX + 15, eyeY + 2);
      ctx.moveTo(rightX - 15, eyeY + 2);
      ctx.quadraticCurveTo(rightX, eyeY + 9, rightX + 15, eyeY + 2);
      ctx.stroke();
    } else if (expr === 'pout') {
      // 拗ね・おなかすいた（ハの字まゆ＋しょんぼり目）
      ctx.beginPath();
      ctx.ellipse(leftX, eyeY + 2, 11, 9, 0, 0, Math.PI * 2);
      ctx.ellipse(rightX, eyeY + 2, 11, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(leftX - 14, eyeY - 12);
      ctx.lineTo(leftX + 12, eyeY - 18);
      ctx.moveTo(rightX + 14, eyeY - 12);
      ctx.lineTo(rightX - 12, eyeY - 18);
      ctx.stroke();
    } else if (expr === 'sparkle') {
      // キラキラ感動目
      [leftX, rightX].forEach((ex) => {
        ctx.fillStyle = '#331E12';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 13, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 4, eyeY - 4, 5, 0, Math.PI * 2);
        ctx.arc(ex + 5, eyeY + 4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // 通常：カピバラらしい少し眠たげでつぶらな楕円目
      [leftX, rightX].forEach((ex) => {
        ctx.fillStyle = '#331E12';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 12, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // 小さなハイライト
        ctx.fillStyle = '#FFF9F0';
        ctx.beginPath();
        ctx.arc(ex - 3.5, eyeY - 3, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 5. 鼻の穴（左右ちょこんと）
    ctx.fillStyle = '#2B160B';
    ctx.beginPath();
    ctx.ellipse(cx - 17, snoutY - 8, 6, 4.5, -0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 17, snoutY - 8, 6, 4.5, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // 6. 口（表情連動）
    ctx.strokeStyle = '#2B160B';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(cx, snoutY - 2);
    ctx.lineTo(cx, snoutY + 14);
    ctx.stroke();

    if (expr === 'munch') {
      // もぐもぐ開いたお口
      ctx.fillStyle = '#D96D68';
      ctx.beginPath();
      ctx.ellipse(cx, snoutY + 23, 12, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'pout') {
      // むすっとへの字
      ctx.beginPath();
      ctx.moveTo(cx - 16, snoutY + 24);
      ctx.quadraticCurveTo(cx, snoutY + 13, cx + 16, snoutY + 24);
      ctx.stroke();
    } else if (expr === 'happy' || expr === 'sparkle') {
      // にっこりω口
      ctx.beginPath();
      ctx.moveTo(cx - 20, snoutY + 14);
      ctx.quadraticCurveTo(cx - 10, snoutY + 27, cx, snoutY + 15);
      ctx.quadraticCurveTo(cx + 10, snoutY + 27, cx + 20, snoutY + 14);
      ctx.stroke();
    } else {
      // ほっこり緩やかなY字口
      ctx.beginPath();
      ctx.moveTo(cx - 16, snoutY + 19);
      ctx.quadraticCurveTo(cx, snoutY + 12, cx + 16, snoutY + 19);
      ctx.stroke();
    }

    this.texture.needsUpdate = true;
  }

  _drawArcEye(ctx, x, y, r, start, end) {
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    ctx.stroke();
  }

  dispose() {
    this.texture.dispose();
  }
}
