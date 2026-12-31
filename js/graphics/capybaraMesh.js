import * as THREE from 'three';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function gauss(x, mu, sigma) {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ==========================================
// 1. 極点ゼロ「クアッドスフィア3Dスカルプト」エンジン
//    鼻の前面に放射状シワが出ない＆本物のカピバラの骨格・頬・上唇を彫刻！
// ==========================================

/**
 * カピバラの頭蓋骨・頬・眼窩・ぷっくり上唇パッドの3D彫刻関数
 * 入力: 単位球上の方向 (ux, uy, uz)
 */
function sculptCapyHeadPoint(ux, uy, uz) {
  // 前後：後ろ(-0.26)〜長い鼻先(+0.58)
  let z = uz >= 0 ? uz * 0.58 : uz * 0.26;
  // 鼻の先端は角ばらせず、丸みのあるふっくら面にする
  if (uz > 0.65) {
    const frontFactor = (uz - 0.65) / 0.35;
    z += 0.032 * frontFactor * (1.0 - 0.35 * uy * uy) * (1.0 - 0.30 * ux * ux);
  }

  const t = clamp((z + 0.26) / 0.86, 0.0, 1.0); // 0=後頭, 0.45=目・頬, 1.0=鼻先

  // 横幅：頬がふっくら広く、鼻先はややスリムで柔らかい丸み
  const baseHalfW = 0.258 * (1.0 - 0.28 * Math.pow(Math.max(0, t - 0.34) / 0.66, 1.35));
  // カピバラらしい「上（鼻筋）がやや細く、下（頬・上唇）がふっくら広い」台形かまぼこ断面！
  const trapezoidTaper = 1.0 - 0.19 * uy;
  // 頬（咬筋）の愛らしいふくらみ
  const cheekBulge = 0.038 * gauss(t, 0.40, 0.20) * gauss(uy, -0.26, 0.42);
  // 目のくぼみ（眼窩：目が飛び出さず自然に収まる）
  const eyeSocket = 0.015 * gauss(t, 0.50, 0.13) * gauss(uy, 0.36, 0.22) * clamp((Math.abs(ux) - 0.45) / 0.5, 0, 1);

  let x = ux * (baseHalfW * trapezoidTaper + cheekBulge - eyeSocket);

  // 高さ：頭頂は優しく平らめ、鼻先に向かってごく自然に低く＆丸い上唇へ
  const baseHalfH = 0.236 * (1.0 - 0.16 * Math.pow(Math.max(0, t - 0.42) / 0.58, 1.3));
  const centerY = 0.018 - 0.036 * t;
  let ly = uy * baseHalfH;

  // 頭頂を箱っぽくならない程度にごく優しくなだらかに（ゆずが安定して乗る！）
  if (uy > 0.52) {
    const flatT = (uy - 0.52) / 0.48;
    ly -= 0.028 * flatT * flatT * (0.4 + 0.6 * gauss(t, 0.52, 0.35));
  }

  // 顎の下ライン（後ろの喉は深く、鼻先のすぐ下は少し締まって下顎へつながる）
  if (uy < -0.40 && t > 0.72) {
    const chinT = (t - 0.72) / 0.28;
    ly += 0.028 * chinT * ((-uy - 0.40) / 0.60);
  }

  let y = centerY + ly;

  // 眉のわずかな丸み（目の上の穏やかなカピバラ骨格）
  y += 0.010 * gauss(t, 0.48, 0.14) * gauss(uy, 0.65, 0.25) * gauss(Math.abs(ux), 0.52, 0.26);

  // ★ カピバラ最大の顔の特徴：鼻先下部の「左右ぷっくり上唇パッド」＆中央の浅い人中溝！
  if (uz > 0.60 && uy < 0.22) {
    const padZone = clamp((uz - 0.60) / 0.36, 0, 1);
    const padHeight = gauss(uy, -0.14, 0.26);
    const leftRightPad = gauss(Math.abs(ux), 0.28, 0.20);
    const centerGroove = gauss(ux, 0.0, 0.09);

    z += padZone * padHeight * (0.030 * leftRightPad - 0.014 * centerGroove);
    x += Math.sign(ux) * padZone * padHeight * 0.014 * leftRightPad;
    y -= padZone * padHeight * 0.008 * leftRightPad;
  }

  // 鼻の上端（鼻先のてっぺん）をごく柔らかく丸く前に
  if (uz > 0.72 && uy > 0.18) {
    const noseBridge = clamp((uz - 0.72) / 0.28, 0, 1) * gauss(uy, 0.42, 0.26) * gauss(ux, 0.0, 0.38);
    z += 0.014 * noseBridge;
  }

  return new THREE.Vector3(x, y, z);
}

/**
 * 頭部表面の厳密位置＆外向き法線を算出（目・鼻・口・ヒゲ・アクセを1mmの狂いなく密着）
 */
function sampleHeadSurface(ux, uy, uz, offset = 0.0) {
  const dir = new THREE.Vector3(ux, uy, uz).normalize();
  const p = sculptCapyHeadPoint(dir.x, dir.y, dir.z);

  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const t1 = new THREE.Vector3().crossVectors(up, dir).normalize();
  const t2 = new THREE.Vector3().crossVectors(dir, t1).normalize();
  const eps = 0.015;

  const d1 = dir.clone().addScaledVector(t1, eps).normalize();
  const d1m = dir.clone().addScaledVector(t1, -eps).normalize();
  const d2 = dir.clone().addScaledVector(t2, eps).normalize();
  const d2m = dir.clone().addScaledVector(t2, -eps).normalize();

  const p1 = sculptCapyHeadPoint(d1.x, d1.y, d1.z).sub(sculptCapyHeadPoint(d1m.x, d1m.y, d1m.z));
  const p2 = sculptCapyHeadPoint(d2.x, d2.y, d2.z).sub(sculptCapyHeadPoint(d2m.x, d2m.y, d2m.z));
  const normal = new THREE.Vector3().crossVectors(p1, p2).normalize();
  if (normal.dot(dir) < 0) normal.negate();

  return {
    pos: p.clone().addScaledVector(normal, offset),
    normal,
  };
}

/**
 * クアッドスフィア（極点ゼロ）を生成してスカルプト関数＋頂点カラー関数を適用
 */
function createSculptedQuadSphere(segs, sculptFn, colorFn) {
  const geo = new THREE.BoxGeometry(1, 1, 1, segs, segs, segs);
  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const bx = pos.getX(i);
    const by = pos.getY(i);
    const bz = pos.getZ(i);
    // 立方体→球体への等間隔マッピング（角の歪み最小化）
    const inv = 1.0 / Math.hypot(bx, by, bz);
    const ux = bx * inv;
    const uy = by * inv;
    const uz = bz * inv;

    const p = sculptFn(ux, uy, uz);
    pos.setXYZ(i, p.x, p.y, p.z);

    if (colorFn) {
      colorFn(p, ux, uy, uz, tmpColor);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    } else {
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// 胴体・首のスカルプト関数（どっしり樽ボディ＆下がり尻＆太く滑らかな首）
function sculptPelvisPoint(ux, uy, uz) {
  const rx = 0.375 * (1.0 - 0.08 * uy);
  const ry = 0.345;
  const rz = uz < 0 ? 0.48 : 0.30;
  let y = uy * ry;
  if (uz < -0.2) y -= 0.065 * (-uz - 0.2); // カピバラ特有の丸く下がったお尻
  if (uy < -0.55) y += 0.03 * (-uy - 0.55); // お腹下の自然な丸み
  return new THREE.Vector3(ux * rx, y, uz * rz);
}

function sculptSpineMidPoint(ux, uy, uz) {
  const rx = 0.365 * (1.0 - 0.06 * uy);
  const ry = 0.335;
  const rz = 0.24;
  return new THREE.Vector3(ux * rx, uy * ry + 0.015, uz * rz);
}

function sculptChestPoint(ux, uy, uz) {
  const taper = 1.0 - 0.14 * Math.max(0, uz);
  const rx = 0.345 * taper * (1.0 - 0.06 * uy);
  const ry = 0.325 * (1.0 - 0.08 * Math.max(0, uz));
  const rz = uz > 0 ? 0.38 : 0.24;
  const riseY = 0.045 * Math.max(0, uz);
  return new THREE.Vector3(ux * rx, uy * ry + 0.015 + riseY, uz * rz);
}

function sculptNeckPoint(ux, uy, uz) {
  const rx = 0.245 * (1.0 - 0.08 * uy);
  const ry = 0.245;
  const rz = 0.22;
  const riseY = 0.055 * uz;
  return new THREE.Vector3(ux * rx, uy * ry + 0.03 + riseY, uz * rz);
}

// ==========================================
// 2. 木目感ゼロ・極細繊細マイクロファー＆ノーマルマップ（全毛色共通）
// ==========================================
let sharedFineFurPack = null;
function getFineFurMicroPack() {
  if (sharedFineFurPack) return sharedFineFurPack;

  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // 乗算用の中立ベース（白寄りの柔らかいトーンなので頂点カラーの色を濁らせない！）
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, S, S);

  const rand = seededRand(2026230);
  ctx.lineCap = 'round';

  // 35,000本の極細・柔らかな毛並み（太い線ゼロ → 木目・合板見えを100%根絶！）
  for (let i = 0; i < 35000; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 4 + rand() * 10;
    const dx = (rand() - 0.5) * 1.4;
    const isLight = rand() > 0.48;
    const g = isLight ? 238 + Math.floor(rand() * 17) : 200 + Math.floor(rand() * 26);
    ctx.strokeStyle = `rgba(${g},${g},${g},0.26)`;
    ctx.lineWidth = 0.65 + rand() * 0.55;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + len);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.5, 2.5);
  map.anisotropy = 4;

  // 繊細な産毛レベルのSobelノーマルマップ（強すぎない上品な毛流れ凹凸）
  const src = ctx.getImageData(0, 0, S, S).data;
  const nc = document.createElement('canvas');
  nc.width = S;
  nc.height = S;
  const nctx = nc.getContext('2d');
  const nImg = nctx.createImageData(S, S);
  const nd = nImg.data;
  const strength = 1.25;

  for (let y = 0; y < S; y++) {
    const ym = (y - 1 + S) & (S - 1);
    const yp = (y + 1) & (S - 1);
    for (let x = 0; x < S; x++) {
      const xm = (x - 1 + S) & (S - 1);
      const xp = (x + 1) & (S - 1);
      const lum = (xx, yy) => src[(yy * S + xx) * 4] / 255.0;
      const dx = (lum(xp, ym) + 2 * lum(xp, y) + lum(xp, yp)) - (lum(xm, ym) + 2 * lum(xm, y) + lum(xm, yp));
      const dy = (lum(xm, yp) + 2 * lum(x, yp) + lum(xp, yp)) - (lum(xm, ym) + 2 * lum(x, ym) + lum(xp, ym));
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * S + x) * 4;
      nd[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2.5, 2.5);
  normalMap.anisotropy = 4;

  sharedFineFurPack = { map, normalMap };
  return sharedFineFurPack;
}

// ==========================================
// 3. 毛色ごとの3D位置グラデーション付きジオメトリキャッシュ（継ぎ目・極点ゼロ！）
// ==========================================
const coatGeoCache = new Map();
function getCapyCoatGeometries(coatInfo) {
  const key = coatInfo?.id || 'classic';
  if (coatGeoCache.has(key)) return coatGeoCache.get(key);

  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#B58456');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#DEC19C');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#5C3C26');
  const backCol = bodyCol.clone().multiplyScalar(0.84);
  const cheekWarm = bodyCol.clone().lerp(bellyCol, 0.38);

  const bodyColorFn = (p, ux, uy, uz, out) => {
    out.copy(bodyCol);
    if (uy > 0.15) {
      out.lerp(backCol, clamp((uy - 0.15) / 0.85, 0, 1) * 0.65);
    } else if (uy < -0.10) {
      out.lerp(bellyCol, clamp((-uy - 0.10) / 0.85, 0, 1) * 0.82);
    }
  };

  const headColorFn = (p, ux, uy, uz, out) => {
    out.copy(bodyCol);
    // 頭頂・額はほんのり落ち着いた毛色
    if (uy > 0.25) {
      out.lerp(backCol, clamp((uy - 0.25) / 0.75, 0, 1) * 0.45);
    }
    // 頬＆喉下はやわらかく明るい毛色
    if (uy < -0.05) {
      out.lerp(cheekWarm, clamp((-uy - 0.05) / 0.85, 0, 1) * 0.72);
    }
    // 鼻先〜鼻筋にかけて本物のカピバラらしいしっとり濃いグラデーション（境界完全シームレス！）
    const snoutBlend = clamp((p.z - 0.28) / 0.34, 0, 1);
    const snoutMask = Math.pow(snoutBlend, 1.45) * (0.62 + 0.38 * clamp((uy + 0.4) / 1.1, 0, 1));
    out.lerp(snoutCol, clamp(snoutMask * 0.78, 0, 0.80));

    // 鼻孔＆上唇のすぐ周りはさらにほんのりベルベット濃色
    const noseTip = clamp((p.z - 0.48) / 0.14, 0, 1);
    out.lerp(snoutCol, noseTip * 0.35);

    // 目の周囲にうっすら優しい陰影（目元を引き締めて可愛く）
    const eyeShadow = gauss(p.z, 0.17, 0.09) * gauss(uy, 0.36, 0.22) * clamp((Math.abs(ux) - 0.50) / 0.45, 0, 1);
    out.lerp(snoutCol, eyeShadow * 0.24);
  };

  const pack = {
    pelvis:   createSculptedQuadSphere(14, sculptPelvisPoint, bodyColorFn),
    spineMid: createSculptedQuadSphere(12, sculptSpineMidPoint, bodyColorFn),
    chest:    createSculptedQuadSphere(14, sculptChestPoint, bodyColorFn),
    neck:     createSculptedQuadSphere(12, sculptNeckPoint, bodyColorFn),
    head:     createSculptedQuadSphere(20, sculptCapyHeadPoint, headColorFn),
  };
  coatGeoCache.set(key, pack);
  return pack;
}

// 潤みダークブラウン眼球テクスチャ
let sharedEyeIrisTex = null;
function getEyeIrisTexture() {
  if (sharedEyeIrisTex) return sharedEyeIrisTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 6, S * 0.5, S * 0.5, S * 0.48);
  g.addColorStop(0.00, '#0a0503');
  g.addColorStop(0.48, '#1a0e07');
  g.addColorStop(0.80, '#3a2010');
  g.addColorStop(1.00, '#160b05');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // 優しいうるみキャッチライト
  ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
  ctx.beginPath();
  ctx.ellipse(S * 0.37, S * 0.38, 12, 8, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 248, 236, 0.45)';
  ctx.beginPath();
  ctx.arc(S * 0.62, S * 0.58, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedEyeIrisTex = tex;
  return tex;
}

/**
 * 複数の3D表面点を滑らかに結ぶ極細チューブ（カピバラのY字口ライン用）
 */
function createSurfaceCurveMesh(points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 18, radius, 8, false);
  return new THREE.Mesh(geo, mat);
}

// 頭頂の実高さを彫刻関数から厳密取得（頭上ゆず・帽子が1mmも浮かず乗る）
const HEAD_CROWN_PT = sculptCapyHeadPoint(0, 1, 0.14);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const furPack = getFineFurMicroPack();
    const geos = getCapyCoatGeometries(coatInfo);
    const sheenCol = new THREE.Color(coatInfo?.bodyHex || '#B58456').lerp(new THREE.Color('#FFF4E2'), 0.55);

    // 頂点カラー＋繊細マイクロファー＋物理ファー光沢(sheen)で木目感ゼロ＆超リアル毛並み！
    this.furMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: furPack.map,
      normalMap: furPack.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.90,
      metalness: 0.0,
      sheen: 0.92,
      sheenRoughness: 0.62,
      sheenColor: sheenCol,
      envMapIntensity: 0.68,
    });

    this.legUpperMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.14),
      map: furPack.map,
      normalMap: furPack.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.91,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: sheenCol,
    });
    this.legLowerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.44),
      map: furPack.map,
      normalMap: furPack.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.89,
      sheen: 0.65,
      sheenRoughness: 0.70,
      sheenColor: sheenCol,
    });
    this.pawTipMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#23150C'), 0.26),
      roughness: 0.78,
      clearcoat: 0.16,
    });
    this.nailMat = new THREE.MeshStandardMaterial({
      color: 0x22150d,
      roughness: 0.42,
      metalness: 0.06,
    });
    this.tailMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18),
      map: furPack.map,
      roughness: 0.92,
      sheen: 0.85,
      sheenColor: sheenCol,
    });
    this.earOuterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.36),
      map: furPack.map,
      roughness: 0.90,
      sheen: 0.78,
      sheenColor: sheenCol,
    });
    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#BD8174'), 0.24),
      roughness: 0.92,
    });
    this.eyelidMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.24),
      map: furPack.map,
      roughness: 0.88,
      sheen: 0.8,
      sheenColor: sheenCol,
    });
    this.jawMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bellyHex || coatInfo.bodyHex), 0.35),
      map: furPack.map,
      roughness: 0.90,
      sheen: 0.75,
      sheenColor: sheenCol,
    });
    this.lineMat = new THREE.MeshPhysicalMaterial({
      color: 0x25140b,
      roughness: 0.38,
      clearcoat: 0.38,
      clearcoatRoughness: 0.25,
    });
    this.eyeGlossMat = new THREE.MeshPhysicalMaterial({
      map: getEyeIrisTexture(),
      roughness: 0.06,
      metalness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    });
    this.cheekMat = new THREE.MeshBasicMaterial({
      color: 0xee9186,
      transparent: true,
      opacity: 0.14,
    });

    // ==========================================
    // 全身28関節・本格カピバラ骨格
    // ==========================================
    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.set(0, 0.48, -0.22);
    this.rig.add(this.pelvisGroup);

    this.rumpMesh = new THREE.Mesh(geos.pelvis, this.furMat);
    this.rumpMesh.castShadow = true;
    this.rumpMesh.receiveShadow = true;
    this.rumpMesh.userData.capyId = capyData.id;
    this.pelvisGroup.add(this.rumpMesh);
    this.bodyMesh = this.rumpMesh;

    // 控えめで可愛い2段しっぽ
    this.tailRoot = new THREE.Group();
    this.tailRoot.position.set(0, -0.06, -0.45);
    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), this.tailMat);
    tailBase.scale.set(0.95, 0.85, 1.12);
    tailBase.castShadow = true;
    tailBase.userData.capyId = capyData.id;
    this.tailRoot.add(tailBase);

    this.tailTip = new THREE.Group();
    this.tailTip.position.set(0, 0.004, -0.038);
    const tailTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), this.tailMat);
    tailTipMesh.scale.set(0.9, 0.84, 1.15);
    tailTipMesh.position.set(0, 0.004, -0.016);
    tailTipMesh.castShadow = true;
    this.tailTip.add(tailTipMesh);
    this.tailRoot.add(this.tailTip);
    this.pelvisGroup.add(this.tailRoot);

    // 背骨中間
    this.spineMidGroup = new THREE.Group();
    this.spineMidGroup.position.set(0, 0.00, 0.16);
    this.pelvisGroup.add(this.spineMidGroup);

    this.spineMidMesh = new THREE.Mesh(geos.spineMid, this.furMat);
    this.spineMidMesh.castShadow = true;
    this.spineMidMesh.receiveShadow = true;
    this.spineMidMesh.userData.capyId = capyData.id;
    this.spineMidGroup.add(this.spineMidMesh);

    // 胸・肩
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, -0.01, 0.18);
    this.spineMidGroup.add(this.chestGroup);

    this.chestMesh = new THREE.Mesh(geos.chest, this.furMat);
    this.chestMesh.castShadow = true;
    this.chestMesh.receiveShadow = true;
    this.chestMesh.userData.capyId = capyData.id;
    this.chestGroup.add(this.chestMesh);

    // 首2段（シームレス太首）
    this.neckLowerGroup = new THREE.Group();
    this.neckLowerGroup.position.set(0, 0.07, 0.22);
    this.chestGroup.add(this.neckLowerGroup);

    this.neckMesh = new THREE.Mesh(geos.neck, this.furMat);
    this.neckMesh.castShadow = true;
    this.neckMesh.receiveShadow = true;
    this.neckMesh.userData.capyId = capyData.id;
    this.neckLowerGroup.add(this.neckMesh);

    this.neckUpperGroup = new THREE.Group();
    this.neckUpperGroup.position.set(0, 0.07, 0.08);
    this.neckLowerGroup.add(this.neckUpperGroup);

    // 頭部（3Dスカルプト・極点ゼロ！）
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.06, 0.06);
    this.neckUpperGroup.add(this.headGroup);

    this.headMesh = new THREE.Mesh(geos.head, this.furMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.userData.capyId = capyData.id;
    this.headGroup.add(this.headMesh);

    // 本物のカピバラらしい小さなカップ型耳
    this.leftEar = this._createCapyEar(-1);
    this.rightEar = this._createCapyEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    // 崩れない穏やかアーモンド瞳・斜め鼻孔・自然なY字口・繊細ヒゲ・下顎
    this._buildAuthenticCapyFace();

    // 頭上アクセサリー用スロット（彫刻頭頂にピタッと密着）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(0, HEAD_CROWN_PT.y - 0.006, 0.06);
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 4本足×4関節
    this.frontLegs = [
      this._createArticulatedLeg(-1, true, capyData.id),
      this._createArticulatedLeg( 1, true, capyData.id),
    ];
    this.backLegs = [
      this._createArticulatedLeg(-1, false, capyData.id),
      this._createArticulatedLeg( 1, false, capyData.id),
    ];

    // 選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.74, 0.82, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffd26e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.024;
    this.root.add(this.selectRing);

    // アニメーション＆ステート
    this.time = Math.random() * 12;
    this.walkPhase = Math.random() * 6;
    this.walkBlend = 0;
    this.blinkTimer = 3.2 + Math.random() * 4.4;
    this.isBlinking = false;
    this.lidClose = 0.0;
    this.earWiggle = 0;
    this.tailWagBoost = 0;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;
    this.manualPostureTimer = 0;

    this.headLookTimer = 2.4 + Math.random() * 3.2;
    this.headTargetYaw = 0;
    this.headTargetTilt = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;
    this.stretchBlend = 0;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.84;
    this.inBath = false;
    this.autoBath = false;
    this.bathCancelRequested = false;
    this.pendingMoveAfterBath = null;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this.syncData(capyData, coatInfo);
  }

  _createArticulatedLeg(side, isFront, capyId) {
    const upperPivot = new THREE.Group();
    if (isFront) {
      upperPivot.position.set(side * 0.22, -0.13, 0.12);
      this.chestGroup.add(upperPivot);
    } else {
      upperPivot.position.set(side * 0.24, -0.10, -0.15);
      this.pelvisGroup.add(upperPivot);
    }

    const hipJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.108 : 0.140, 16, 14),
      this.legUpperMat
    );
    hipJoint.scale.set(0.84, 1.08, 1.15);
    hipJoint.castShadow = true;
    hipJoint.userData.capyId = capyId;
    upperPivot.add(hipJoint);

    const upperLen = isFront ? 0.15 : 0.175;
    const upperMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.082 : 0.096, upperLen * 0.65, 8, 14),
      this.legUpperMat
    );
    upperMesh.position.set(0, -upperLen * 0.52, 0);
    upperMesh.castShadow = true;
    upperMesh.userData.capyId = capyId;
    upperPivot.add(upperMesh);

    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -upperLen, 0);
    upperPivot.add(lowerPivot);

    const kneeJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.072 : 0.078, 12, 10),
      this.legLowerMat
    );
    lowerPivot.add(kneeJoint);

    const lowerLen = isFront ? 0.14 : 0.15;
    const lowerMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.066 : 0.070, lowerLen * 0.68, 8, 14),
      this.legLowerMat
    );
    lowerMesh.position.set(0, -lowerLen * 0.52, 0);
    lowerMesh.castShadow = true;
    lowerMesh.userData.capyId = capyId;
    lowerPivot.add(lowerMesh);

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -lowerLen, 0.008);
    lowerPivot.add(anklePivot);

    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), this.pawTipMat);
    heel.scale.set(0.95, 0.52, 1.05);
    heel.position.set(0, -0.018, 0.006);
    anklePivot.add(heel);

    const pawPivot = new THREE.Group();
    pawPivot.position.set(0, -0.022, 0.042);
    anklePivot.add(pawPivot);

    const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), this.pawTipMat);
    pawPad.scale.set(0.98, 0.44, 1.2);
    pawPad.position.set(0, 0, 0.015);
    pawPad.castShadow = true;
    pawPivot.add(pawPad);

    const toes = isFront ? [-0.042, -0.014, 0.014, 0.042] : [-0.035, 0, 0.035];
    toes.forEach((tx) => {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), this.pawTipMat);
      toe.scale.set(0.88, 0.65, 1.35);
      toe.position.set(tx, -0.006, 0.068);
      pawPivot.add(toe);

      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), this.nailMat);
      nail.scale.set(0.8, 0.6, 1.35);
      nail.position.set(tx, -0.010, 0.094);
      pawPivot.add(nail);
    });

    return { upperPivot, lowerPivot, anklePivot, pawPivot, side, isFront };
  }

  /**
   * 本物のカピバラらしい小さく丸く折れたカップ型の耳（クマ耳を卒業！）
   */
  _createCapyEar(side) {
    const earSurf = sampleHeadSurface(side * 0.72, 0.64, -0.26, -0.012);
    const g = new THREE.Group();
    g.position.copy(earSurf.pos);
    g.rotation.set(-0.22, side * 0.58, side * -0.34);

    // 外側の丸いカップ耳殻
    const cupGeo = new THREE.SphereGeometry(0.068, 16, 12, 0, Math.PI * 1.18, 0.12, Math.PI * 0.80);
    const outer = new THREE.Mesh(cupGeo, this.earOuterMat);
    outer.material.side = THREE.DoubleSide;
    outer.scale.set(0.82, 1.06, 0.64);
    outer.rotation.y = side > 0 ? -0.4 : Math.PI + 0.4;
    outer.castShadow = true;
    g.add(outer);

    // 内側の柔らかい耳くぼみ
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), this.earInnerMat);
    inner.scale.set(0.68, 0.86, 0.25);
    inner.position.set(side * 0.006, 0.004, 0.016);
    g.add(inner);

    g.userData.baseRotZ = side * -0.34;
    return g;
  }

  /**
   * カピバラ本来の穏やかな目元・斜め鼻孔・立体上唇に沿うY字口・繊細ヒゲを構築
   */
  _buildAuthenticCapyFace() {
    this.eyeUnits = [];

    const eyeBallGeo = new THREE.SphereGeometry(0.036, 20, 16);
    const hoodGeo = new THREE.CapsuleGeometry(0.011, 0.056, 6, 12);
    const closedArcGeo = new THREE.TorusGeometry(0.038, 0.0085, 8, 18, Math.PI * 0.78);

    [-1, 1].forEach((side) => {
      // カピバラの黄金位置：耳より前・鼻より上・眼窩のくぼみに自然に収まる位置
      const eyeSurf = sampleHeadSurface(side * 0.76, 0.36, 0.30, 0.004);
      const lookTarget = eyeSurf.pos.clone().add(eyeSurf.normal);

      const socket = new THREE.Group();
      socket.position.copy(eyeSurf.pos);
      socket.lookAt(lookTarget);

      // ① 開いている瞳ユニット（飛び出さない穏やかアーモンド瞳＋上まぶたフード）
      const openUnit = new THREE.Group();

      const iris = new THREE.Mesh(eyeBallGeo, this.eyeGlossMat);
      iris.scale.set(1.26, 0.76, 0.44);
      iris.rotation.y = -Math.PI / 2;

      // 優しいまったり目元を作る毛色の上まぶた＆まつげライン
      const browHood = new THREE.Mesh(hoodGeo, this.eyelidMat);
      browHood.rotation.z = Math.PI / 2;
      browHood.position.set(0, 0.022, 0.007);

      const lashLine = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.062, 6, 10), this.lineMat);
      lashLine.rotation.z = Math.PI / 2;
      lashLine.position.set(0, 0.014, 0.011);

      openUnit.add(iris, browHood, lashLine);
      socket.add(openUnit);

      // ② うっとり閉じ目ユニット（ゆず湯・お昼寝・まばたき時に100%綺麗に閉じる優しい弧！）
      const closedUnit = new THREE.Group();
      const cArc = new THREE.Mesh(closedArcGeo, this.lineMat);
      cArc.scale.set(1.18, 0.76, 0.6);
      cArc.position.set(0, 0.012, 0.006);
      cArc.rotation.z = Math.PI + Math.PI * 0.11;
      closedUnit.add(cArc);
      closedUnit.visible = false;
      socket.add(closedUnit);

      // ③ ごきげんにっこり目ユニット（なでられ時・超ごきげん時）
      const happyUnit = new THREE.Group();
      const hArc = new THREE.Mesh(closedArcGeo, this.lineMat);
      hArc.scale.set(1.16, 0.78, 0.6);
      hArc.position.set(0, -0.014, 0.006);
      hArc.rotation.z = Math.PI * 0.11;
      happyUnit.add(hArc);
      happyUnit.visible = false;
      socket.add(happyUnit);

      this.headGroup.add(socket);
      this.eyeUnits.push({ openUnit, closedUnit, happyUnit });

      // ほんのり温もり頬
      const cheekSurf = sampleHeadSurface(side * 0.86, -0.18, 0.34, 0.003);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), this.cheekMat);
      cheek.scale.set(1.2, 0.68, 0.16);
      cheek.position.copy(cheekSurf.pos);
      cheek.lookAt(cheekSurf.pos.clone().add(cheekSurf.normal));
      this.headGroup.add(cheek);
    });

    // --- クンクン動く鼻先＆本物のカピバラらしいY字口＋繊細ヒゲ ---
    this.noseTipGroup = new THREE.Group();
    this.headGroup.add(this.noseTipGroup);

    // 1. 斜めハの字の自然な鼻孔（左右にしっかり離れて配置）
    [-1, 1].forEach((side) => {
      const nSurf = sampleHeadSurface(side * 0.35, 0.25, 0.90, 0.002);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), this.lineMat);
      nostril.scale.set(1.38, 0.52, 0.38);
      nostril.position.copy(nSurf.pos);
      nostril.lookAt(nSurf.pos.clone().add(nSurf.normal));
      nostril.rotateZ(side * -0.34);
      this.noseTipGroup.add(nostril);
    });

    // 2. 鼻の真ん中の浅い人中ライン（彫刻した溝に沿って極細配置）
    const phPts = [0.10, -0.02, -0.14, -0.25].map((uy) =>
      sampleHeadSurface(0, uy, 0.97, 0.002).pos
    );
    this.noseTipGroup.add(createSurfaceCurveMesh(phPts, 0.0052, this.lineMat));

    // 3. 立体ぷっくり上唇パッドの下を縁取る「本物のカピバラY字口ライン」（猫のωを廃止！）
    [-1, 1].forEach((side) => {
      const mouthPts = [
        sampleHeadSurface(0.0,         -0.24, 0.97, 0.002).pos,
        sampleHeadSurface(side * 0.14, -0.29, 0.94, 0.002).pos,
        sampleHeadSurface(side * 0.30, -0.31, 0.89, 0.002).pos,
        sampleHeadSurface(side * 0.46, -0.27, 0.82, 0.002).pos,
      ];
      this.noseTipGroup.add(createSurfaceCurveMesh(mouthPts, 0.0055, this.lineMat));
    });

    // 4. 繊細なヒゲ（左右5本ずつ・ぷっくり上唇パッドの側面から自然に生える）
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: 0x3b2517,
      transparent: true,
      opacity: 0.38,
    });
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 5; i++) {
        const wy = -0.04 - i * 0.055;
        const wz = 0.78 + (i % 2) * 0.05;
        const ws = sampleHeadSurface(side * 0.54, wy, wz, -0.006);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0005, 0.12 + (i % 2) * 0.025, 4), whiskerMat);
        w.position.copy(ws.pos).add(new THREE.Vector3(side * 0.05, -0.004 * i, -0.015));
        w.rotation.z = side * (Math.PI * 0.48 + (i - 2) * 0.06);
        w.rotation.y = side * -0.28;
        this.noseTipGroup.add(w);
      }
    });

    // 5. 奥まった小さな下顎（もぐもぐ咀嚼用）
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.145, 0.32);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), this.jawMat);
    jawMesh.scale.set(1.10, 0.44, 1.42);
    jawMesh.position.set(0, -0.015, 0.07);
    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97d7d, roughness: 0.65 })
    );
    tongue.scale.set(1.0, 0.40, 0.85);
    tongue.position.set(0, 0.012, 0.15);
    this.jawGroup.add(jawMesh, tongue);
    this.headGroup.add(this.jawGroup);
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.58 : 0.0;
  }

  triggerHop(strength = 0.22) {
    if (this.inBath || this.autoBath) return;
    this.hopVel = Math.max(this.hopVel, strength * 13.5);
    this.squishVel = -0.18;
    this.earWiggle = 0.95;
    this.tailWagBoost = 1.6;
  }

  triggerSquish(strength = 0.2) {
    this.squishVel = strength;
    this.petBlissTimer = 2.6;
    this.earWiggle = 1.0;
    this.tailWagBoost = 2.6;
    if (!this.inBath && !this.autoBath && !this.sleeping && this.posture === 'stand') {
      this.hopVel = Math.max(this.hopVel, 2.2);
    }
  }

  triggerShake() {
    this.shakeTimer = 0.8;
    this.earWiggle = 1.0;
    this.tailWagBoost = 1.5;
  }

  setPosture(mode, force = false) {
    if (!force && this.manualPostureTimer > 0) return;
    this.posture = mode;
    if (mode !== 'stand') this.hasTarget = false;
    if (force) {
      this.manualPostureTimer = mode === 'stand' ? 0 : 22;
      this.earWiggle = 0.8;
      this.tailWagBoost = 1.5;
    }
  }

  cycleManualPosture() {
    const order = ['sit', 'lie', 'stretch', 'stand'];
    const idx = order.indexOf(this.posture);
    const next = order[(idx + 1) % order.length];
    this.setPosture(next, true);
    return next;
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.78, young: 0.92, adult: 1.05, master: 1.15 };
    this.baseScale = scaleMap[capyData.stage] || 0.92;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const geos = getCapyCoatGeometries(coatInfo);
      this.rumpMesh.geometry = geos.pelvis;
      this.spineMidMesh.geometry = geos.spineMid;
      this.chestMesh.geometry = geos.chest;
      this.neckMesh.geometry = geos.neck;
      this.headMesh.geometry = geos.head;

      const sheenCol = new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color('#FFF4E2'), 0.55);
      this.furMat.sheenColor = sheenCol;
      this.legUpperMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.14);
      this.legUpperMat.sheenColor = sheenCol;
      this.legLowerMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.44);
      this.legLowerMat.sheenColor = sheenCol;
      this.pawTipMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#23150C'), 0.26);
      this.tailMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18);
      this.tailMat.sheenColor = sheenCol;
      this.earOuterMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.36);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#BD8174'), 0.24);
      this.eyelidMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.24);
      this.jawMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bellyHex || coatInfo.bodyHex), 0.35);
    }

    if (capyData.accessoryId !== this.currentAccessoryId) {
      this.setAccessory(capyData.accessoryId || 'none');
    }

    this.inBath = !!capyData.inBath;
    this.sleeping = !!capyData.sleeping;

    const now = Date.now();
    let expr = 'normal';
    if (capyData.expressionUntil && now < capyData.expressionUntil) {
      expr = capyData.expression;
    } else if (this.sleeping) {
      expr = 'sleep';
    } else if (this.inBath || this.autoBath) {
      expr = 'blissful';
    } else if (this.posture === 'stretch') {
      expr = 'blissful';
    } else if (this.posture === 'graze') {
      expr = 'munch';
    } else if (capyData.bond >= 75 && capyData.hunger > 60) {
      expr = 'happy';
    }
    this.currentExpression = expr;
  }

  setAccessory(accId) {
    this.currentAccessoryId = accId;
    while (this.accessoryMount.children.length > 0) {
      this.accessoryMount.remove(this.accessoryMount.children[0]);
    }
    if (accId === 'none') return;

    const addYuzu = (yOffset = 0.085, scale = 1.0) => {
      const yg = new THREE.Group();
      yg.position.set(0, yOffset, 0);
      yg.scale.setScalar(scale);

      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 22, 18),
        new THREE.MeshPhysicalMaterial({ color: 0xf7b829, roughness: 0.44, clearcoat: 0.35, clearcoatRoughness: 0.3 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      fruit.castShadow = true;
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.014, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.11, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 12, 10),
        new THREE.MeshPhysicalMaterial({ color: 0x5ba349, roughness: 0.55, clearcoat: 0.25 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.052, 0.104, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.048, 0.24),
        new THREE.MeshPhysicalMaterial({ color: 0xfffcf5, roughness: 0.95, sheen: 0.8 })
      );
      towel.position.set(0, 0.022, 0);
      towel.castShadow = true;
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.128, 0.92));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.09, 0.92));
      this.accessoryMount.add(addYuzu(0.26, 0.7));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = -0.1;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.215, 22, 16),
        new THREE.MeshPhysicalMaterial({ color: 0x633d28, roughness: 0.88, sheen: 0.75 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.055, -0.02);
      beret.castShadow = true;
      hatGroup.add(beret);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.168, 0.025, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf7e4c8, roughness: 0.88 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.01, -0.02);
      hatGroup.add(band);
      this.accessoryMount.add(hatGroup);
    } else if (accId === 'flower_crown') {
      const ring = new THREE.Group();
      const flowerColors = [0x7cc4fa, 0xa2dcff, 0x62b0f0];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = new THREE.Group();
        fl.position.set(Math.cos(ang) * 0.185, 0.02, Math.sin(ang) * 0.17);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.046, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.72 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.017, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.015;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      const dg = new THREE.Group();
      const duckMat = new THREE.MeshPhysicalMaterial({ color: 0xffd84d, roughness: 0.28, clearcoat: 0.65 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), duckMat);
      body.scale.set(1.0, 0.85, 1.25);
      body.position.set(0, 0.075, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), duckMat);
      head.position.set(0, 0.158, 0.056);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.056, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.4 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.148, 0.122);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.21, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.82 }));
      stem.position.set(0, 0.092, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshPhysicalMaterial({ color: 0x5ba349, roughness: 0.6, clearcoat: 0.25, side: THREE.DoubleSide }));
      leaf.position.set(0, 0.108, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.22, metalness: 0.72 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.095, 16), goldMat);
      base.position.y = 0.055;
      base.castShadow = true;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.112, 0.125, Math.sin(a) * 0.112);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.84, force = false) {
    if (!force && this.manualPostureTimer > 0) return;
    if (this.autoBath) {
      if (force) {
        this.manualPostureTimer = 0;
        this.pendingMoveAfterBath = { x, z, speed };
        this.bathCancelRequested = true;
      }
      return;
    }
    if (force) this.manualPostureTimer = 0;
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  _lerpLeg(leg, uX, lX, aX, pX, k) {
    leg.upperPivot.rotation.x += (uX - leg.upperPivot.rotation.x) * k;
    leg.lowerPivot.rotation.x += (lX - leg.lowerPivot.rotation.x) * k;
    leg.anklePivot.rotation.x += (aX - leg.anklePivot.rotation.x) * k;
    leg.pawPivot.rotation.x += (pX - leg.pawPivot.rotation.x) * k;
  }

  update(dt) {
    this.time += dt;
    const k = Math.min(1, dt * 7.2);
    const bathing = this.inBath || this.autoBath;

    if (this.manualPostureTimer > 0) {
      this.manualPostureTimer = Math.max(0, this.manualPostureTimer - dt);
    }

    // 1. 確実に綺麗に切り替わる目元（うっとり閉じ目・にっこり目・まばたき・穏やかアーモンド瞳）
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.16 : 3.2 + Math.random() * 4.6;
    }
    if (this.petBlissTimer > 0) this.petBlissTimer = Math.max(0, this.petBlissTimer - dt);
    if (this.tailWagBoost > 0) this.tailWagBoost = Math.max(0, this.tailWagBoost - dt);

    const wantClosed =
      this.sleeping ||
      bathing ||
      this.posture === 'stretch' ||
      this.currentExpression === 'blissful' ||
      this.currentExpression === 'sleep' ||
      this.isBlinking;

    const wantHappy =
      !wantClosed &&
      (this.petBlissTimer > 0 || this.currentExpression === 'happy' || this.currentExpression === 'sparkle');

    this.lidClose += ((wantClosed ? 1 : 0) - this.lidClose) * Math.min(1, dt * 18);

    for (const eu of this.eyeUnits) {
      if (wantClosed || this.lidClose > 0.65) {
        eu.openUnit.visible = false;
        eu.happyUnit.visible = false;
        eu.closedUnit.visible = true;
      } else if (wantHappy) {
        eu.openUnit.visible = false;
        eu.closedUnit.visible = false;
        eu.happyUnit.visible = true;
      } else {
        eu.closedUnit.visible = false;
        eu.happyUnit.visible = false;
        eu.openUnit.visible = true;
        eu.openUnit.scale.y = Math.max(0.15, 1.0 - this.lidClose * 0.9);
      }
    }

    // クンクン鼻先ピクピク
    const sniffAmp = this.sleeping ? 0.002 : (this.posture === 'graze' ? 0.011 : 0.005);
    this.noseTipGroup.position.y = Math.sin(this.time * 4.8) * sniffAmp;
    this.noseTipGroup.rotation.x = Math.sin(this.time * 4.8) * sniffAmp * 2.2;

    const isChewing = this.posture === 'graze' || this.currentExpression === 'munch';
    if (isChewing) {
      this.jawGroup.rotation.x = (Math.sin(this.time * 10.0) * 0.5 + 0.5) * 0.28;
    } else {
      this.jawGroup.rotation.x *= 0.85;
    }

    // 2. ホップ＆弾力
    if (this.hopY > 0 || this.hopVel !== 0) {
      this.hopVel -= 14.5 * dt;
      this.hopY += this.hopVel * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopVel = 0;
        this.squishVel = 0.18;
      }
    }
    const force = -125 * this.squishAmount - 12 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    // 3. 移動
    this.isMoving = false;
    if (this.hasTarget && !bathing && !this.sleeping) {
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        this.isMoving = true;
        const step = Math.min(dist, this.moveSpeed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;

        const targetAngle = Math.atan2(dx, dz);
        let diff = targetAngle - this.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.root.rotation.y += diff * Math.min(1, dt * 5.0);
      } else {
        this.hasTarget = false;
      }
    }

    this.walkBlend += ((this.isMoving ? 1 : 0) - this.walkBlend) * Math.min(1, dt * 10);
    if (this.walkBlend > 0.01) {
      this.walkPhase += dt * (this.moveSpeed > 1.0 ? 11.8 : 8.8);
    }

    // 4. キョロキョロ＆首傾げ
    this.headLookTimer -= dt;
    if (this.headLookTimer <= 0) {
      this.headLookTimer = 2.4 + Math.random() * 3.4;
      this.headTargetYaw = (Math.random() - 0.5) * 0.44;
      this.headTargetTilt = (Math.random() - 0.5) * 0.16;
    }

    // 5. 全身28関節ポーズブレンド
    const wantSit = !this.isMoving && !bathing && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !bathing && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    const wantStretch = !this.isMoving && !bathing && !this.sleeping && this.posture === 'stretch' ? 1 : 0;

    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 3.8);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.4);
    this.stretchBlend += (wantStretch - this.stretchBlend) * Math.min(1, dt * 3.2);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.3 : 1.9)) * 0.016;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.22);
    this.rig.scale.set(
      (1 + this.squishAmount * 0.28 - hopStretch * 0.24 - breathe * 0.2) * sc,
      (1 - this.squishAmount * 0.32 + hopStretch * 0.28 + breathe) * sc,
      (1 + this.squishAmount * 0.22 - breathe * 0.14 + this.stretchBlend * 0.07) * sc
    );

    let spineMidPitch = 0;
    let spineMidYaw = 0;
    let chestPitch = 0;
    let chestYaw = 0;
    let neckLowPitch = 0;
    let neckUpPitch = 0;
    let headPitch = 0;
    let headYaw = this.headTargetYaw;
    let headRoll = this.headTargetTilt;

    const restBackU = 0.20;
    const restBackL = -0.36;
    const restBackA = 0.16;

    this.selectRing.position.y = bathing ? 0.675 : 0.024;

    if (bathing) {
      const bathFloatY = 0.68 - 0.50 * sc;
      const targetBathY = bathFloatY + Math.sin(this.time * 1.25) * 0.022;
      this.rig.position.y += (targetBathY - this.rig.position.y) * Math.min(1, dt * 8);
      this.pelvisGroup.rotation.set(0, 0, Math.sin(this.time * 0.75) * 0.022);
      spineMidPitch = -0.04;
      chestPitch = -0.04;
      neckLowPitch = -0.06;
      neckUpPitch = -0.05;
      headPitch = -0.06 + Math.sin(this.time * 0.85) * 0.025;
      headYaw = Math.sin(this.time * 0.45) * 0.08;
      headRoll = 0;
      this.frontLegs.forEach((l) => this._lerpLeg(l, -0.55, 1.05, -0.35, 0.1, k));
      this.backLegs.forEach((l) => this._lerpLeg(l, 0.75, -1.25, 0.45, -0.1, k));
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.042 + this.hopY;
      this.pelvisGroup.rotation.set(0, w * 0.055, w * 0.034);
      spineMidYaw = -w * 0.045;
      chestYaw = -w * 0.055;
      chestPitch = 0.02 + Math.sin(this.walkPhase * 2) * 0.02;
      neckLowPitch = 0.03;
      neckUpPitch = 0.02;
      headPitch = Math.sin(this.walkPhase * 2 - 0.6) * 0.05;
      headYaw = 0;
      headRoll = -w * 0.028;

      this.frontLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? 0 : Math.PI);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = swing * 0.48 - lift * 0.16;
        const lX = lift * 0.78;
        const aX = -uX * 0.55 - lift * 0.36;
        const pX = lift * 0.32 - Math.max(0, -swing) * 0.18;
        this._lerpLeg(l, uX, lX, aX, pX, k * 1.4);
      });

      this.backLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? Math.PI : 0);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = restBackU + swing * 0.46 - lift * 0.18;
        const lX = restBackL - lift * 0.62;
        const aX = restBackA + lift * 0.42 - swing * 0.22;
        const pX = lift * 0.28;
        this._lerpLeg(l, uX, lX, aX, pX, k * 1.4);
      });
    } else {
      const dropY = -0.115 * this.sitBlend - 0.21 * this.lieBlend - 0.04 * this.stretchBlend;
      this.rig.position.y = dropY + this.hopY;

      const targetPelvisX = -0.36 * this.sitBlend + 0.18 * this.stretchBlend;
      this.pelvisGroup.rotation.x += (targetPelvisX - this.pelvisGroup.rotation.x) * k;
      this.pelvisGroup.rotation.y *= 0.88;
      this.pelvisGroup.rotation.z += ((this.sleeping ? 0.04 : 0) - this.pelvisGroup.rotation.z) * k;

      spineMidPitch = 0.12 * this.sitBlend + 0.16 * this.stretchBlend + (this.posture === 'graze' ? 0.06 : 0);
      chestPitch = 0.16 * this.sitBlend - 0.10 * this.stretchBlend + (this.posture === 'graze' ? 0.10 : 0);

      const fU =  0.08 * this.sitBlend - 1.12 * this.lieBlend - 0.88 * this.stretchBlend;
      const fL =  0.06 * this.sitBlend + 2.02 * this.lieBlend + 0.12 * this.stretchBlend;
      const fA = -0.06 * this.sitBlend - 0.78 * this.lieBlend + 0.52 * this.stretchBlend;
      const fP =  0.00 * this.sitBlend - 0.10 * this.lieBlend + 0.14 * this.stretchBlend;
      this.frontLegs.forEach((l) => this._lerpLeg(l, fU, fL, fA, fP, k));

      const restWeight = Math.max(0, 1 - this.sitBlend - this.lieBlend);
      const bU = restBackU * restWeight - 0.84 * this.sitBlend - 1.05 * this.lieBlend + 0.12 * this.stretchBlend;
      const bL = restBackL * restWeight + 1.38 * this.sitBlend + 1.92 * this.lieBlend - 0.18 * this.stretchBlend;
      const bA = restBackA * restWeight - 0.18 * this.sitBlend - 0.72 * this.lieBlend + 0.06 * this.stretchBlend;
      const bP = 0.00 * restWeight + 0.02 * this.sitBlend - 0.12 * this.lieBlend;
      this.backLegs.forEach((l) => this._lerpLeg(l, bU, bL, bA, bP, k));

      if (this.sleeping) {
        neckLowPitch = 0.14;
        neckUpPitch = 0.10;
        headPitch = 0.14;
        headYaw = 0.16;
        headRoll = 0.08;
      } else if (this.stretchBlend > 0.35) {
        neckLowPitch = -0.18;
        neckUpPitch = -0.14;
        headPitch = -0.10;
        headYaw = 0;
        headRoll = 0;
      } else if (this.petBlissTimer > 0) {
        neckLowPitch = -0.10;
        neckUpPitch = -0.10;
        headPitch = -0.10;
        headYaw = Math.sin(this.time * 4.0) * 0.10;
        headRoll = 0.09;
      } else if (this.posture === 'graze') {
        neckLowPitch = 0.18;
        neckUpPitch = 0.16;
        headPitch = 0.18 + Math.sin(this.time * 8.5) * 0.045;
        headYaw = Math.sin(this.time * 1.8) * 0.12;
        headRoll = 0;
      } else if (this.sitBlend > 0.2) {
        neckLowPitch = -0.04 * this.sitBlend;
        headPitch = -0.06 * this.sitBlend;
      }
    }

    this.spineMidGroup.rotation.x += (spineMidPitch - this.spineMidGroup.rotation.x) * k;
    this.spineMidGroup.rotation.y += (spineMidYaw - this.spineMidGroup.rotation.y) * k;
    this.chestGroup.rotation.x += (chestPitch - this.chestGroup.rotation.x) * k;
    this.chestGroup.rotation.y += (chestYaw - this.chestGroup.rotation.y) * k;

    this.neckLowerGroup.rotation.x += (neckLowPitch - this.neckLowerGroup.rotation.x) * k;
    this.neckLowerGroup.rotation.y += (headYaw * 0.25 - this.neckLowerGroup.rotation.y) * Math.min(1, dt * 4);
    this.neckUpperGroup.rotation.x += (neckUpPitch - this.neckUpperGroup.rotation.x) * k;
    this.neckUpperGroup.rotation.y += (headYaw * 0.25 - this.neckUpperGroup.rotation.y) * Math.min(1, dt * 4.2);

    this.headGroup.rotation.x += (headPitch - this.headGroup.rotation.x) * k;
    this.headGroup.rotation.y += (headYaw * 0.50 - this.headGroup.rotation.y) * Math.min(1, dt * 4.5);
    this.headGroup.rotation.z += (headRoll - this.headGroup.rotation.z) * Math.min(1, dt * 4.5);

    const wagSpeed = this.tailWagBoost > 0 ? 18.0 : this.isMoving ? 11.5 : 4.0;
    const wagAmp = this.sleeping ? 0.04 : this.tailWagBoost > 0 ? 0.50 : this.isMoving ? 0.32 : 0.14;
    this.tailRoot.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailTip.rotation.y = Math.sin(this.time * wagSpeed - 0.9) * wagAmp * 0.85;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z += Math.sin(this.time * 38) * 0.22 * (this.shakeTimer / 0.8);
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.006) this.earWiggle = 0.7;
    const lBase = this.leftEar.userData.baseRotZ ?? 0.34;
    const rBase = this.rightEar.userData.baseRotZ ?? -0.34;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
      const wig = Math.sin(this.time * 28) * 0.24 * this.earWiggle;
      this.leftEar.rotation.z = lBase + wig;
      this.rightEar.rotation.z = rBase - wig;
    } else {
      this.leftEar.rotation.z = lBase;
      this.rightEar.rotation.z = rBase;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 0.36, 0.14);
    return this.headGroup.localToWorld(v);
  }

  dispose() {
    this.furMat.dispose();
    this.legUpperMat.dispose();
    this.legLowerMat.dispose();
    this.pawTipMat.dispose();
    this.nailMat.dispose();
    this.tailMat.dispose();
    this.earOuterMat.dispose();
    this.earInnerMat.dispose();
    this.eyelidMat.dispose();
    this.jawMat.dispose();
    this.lineMat.dispose();
    this.eyeGlossMat.dispose();
    this.cheekMat.dispose();
    this.selectRing.material.dispose();
  }
}
