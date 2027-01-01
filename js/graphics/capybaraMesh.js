import * as THREE from 'three';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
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
// 1. カピバラ全身一体プロファイル（お尻 -0.68 〜 鼻先 +0.90 + 前後ドームキャップ）
//    首のくびれ・段差ゼロで、どっしり樽ボディから太い首〜長い四角丸マズルへ滑らかに繋がる
// ==========================================
const CAPY_STATIONS = [
  { z: -0.68, cy: 0.51, rx: 0.27,  ry: 0.23,  box: 0.16, trap: 0.05, topFlat: 0.06, botFlat: 0.08 }, // お尻丸み
  { z: -0.52, cy: 0.55, rx: 0.365, ry: 0.30,  box: 0.20, trap: 0.06, topFlat: 0.10, botFlat: 0.14 }, // 後ろ腰
  { z: -0.26, cy: 0.57, rx: 0.395, ry: 0.315, box: 0.24, trap: 0.06, topFlat: 0.12, botFlat: 0.16 }, // どっしり胴体
  { z:  0.02, cy: 0.57, rx: 0.38,  ry: 0.305, box: 0.24, trap: 0.06, topFlat: 0.12, botFlat: 0.15 }, // お腹中央
  { z:  0.22, cy: 0.60, rx: 0.34,  ry: 0.285, box: 0.24, trap: 0.08, topFlat: 0.12, botFlat: 0.12 }, // 胸・肩
  { z:  0.38, cy: 0.67, rx: 0.285, ry: 0.255, box: 0.26, trap: 0.10, topFlat: 0.16, botFlat: 0.08 }, // 太いシームレス首
  { z:  0.52, cy: 0.76, rx: 0.26,  ry: 0.235, box: 0.32, trap: 0.14, topFlat: 0.24, botFlat: 0.10 }, // 後頭・頬
  { z:  0.66, cy: 0.78, rx: 0.248, ry: 0.222, box: 0.38, trap: 0.17, topFlat: 0.28, botFlat: 0.12 }, // 目・頬ライン
  { z:  0.80, cy: 0.775, rx: 0.212, ry: 0.20,  box: 0.44, trap: 0.17, topFlat: 0.26, botFlat: 0.16 }, // 長い鼻先
  { z:  0.90, cy: 0.765, rx: 0.178, ry: 0.175, box: 0.46, trap: 0.14, topFlat: 0.22, botFlat: 0.18 }, // 鼻前面フチ
];

function evalProfile(z) {
  if (z <= CAPY_STATIONS[0].z) return CAPY_STATIONS[0];
  const last = CAPY_STATIONS[CAPY_STATIONS.length - 1];
  if (z >= last.z) return last;

  for (let i = 0; i < CAPY_STATIONS.length - 1; i++) {
    const a = CAPY_STATIONS[i];
    const b = CAPY_STATIONS[i + 1];
    if (z >= a.z && z <= b.z) {
      const raw = (z - a.z) / Math.max(1e-6, b.z - a.z);
      // 滑らか補間（コサイン風スムース）で断面変化の折れをゼロに
      const t = raw * raw * (3 - 2 * raw);
      return {
        z,
        cy:      a.cy      + (b.cy      - a.cy)      * t,
        rx:      a.rx      + (b.rx      - a.rx)      * t,
        ry:      a.ry      + (b.ry      - a.ry)      * t,
        box:     a.box     + (b.box     - a.box)     * t,
        trap:    a.trap    + (b.trap    - a.trap)    * t,
        topFlat: a.topFlat + (b.topFlat - a.topFlat) * t,
        botFlat: a.botFlat + (b.botFlat - a.botFlat) * t,
      };
    }
  }
  return last;
}

/**
 * 単位立方体座標 (bx, by, bz ∈ [-0.5, 0.5]) → シームレス全身カピバラ座標 (x, y, z)
 * ・側面は滑らかな長尺チューブ
 * ・鼻前面(bz=+0.5)＆お尻後面(bz=-0.5)は楕円グリッドのドーム（極点シワ完全ゼロ！）
 */
function mapCubeToCapyBody(bx, by, bz) {
  const dx = bx * 2; // [-1, 1]
  const dy = by * 2; // [-1, 1]
  const dz = bz * 2; // [-1, 1]

  // 楕円ディスクマッピング（側面境界と100%一致）
  const sx = dx * Math.sqrt(Math.max(0, 1 - 0.5 * dy * dy));
  const sy = dy * Math.sqrt(Math.max(0, 1 - 0.5 * dx * dx));
  const r = Math.min(1, Math.hypot(sx, sy));

  const zMin = CAPY_STATIONS[0].z; // -0.68
  const zMax = CAPY_STATIONS[CAPY_STATIONS.length - 1].z; // +0.90
  let zBase = zMin + (dz * 0.5 + 0.5) * (zMax - zMin);
  let z = zBase;

  // 鼻前面のふんわりドーム (+0.90 → +0.98) & お尻の丸みドーム (-0.68 → -0.79)
  const dome = Math.sqrt(Math.max(0, 1 - r * r));
  if (dz > 0.999) {
    z = zMax + 0.082 * dome;
  } else if (dz < -0.999) {
    z = zMin - 0.115 * dome;
  }

  const sl = evalProfile(zBase);
  const p = 1 - sl.box * 0.34;
  let lx = 0;
  let ly = 0;

  if (r > 1e-5) {
    const ca = sx / r;
    const sa = sy / r;
    lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * sl.rx * r;
    ly = Math.sign(sa) * Math.pow(Math.abs(sa), p) * sl.ry * r;

    // 頭上・背中のやさしいフラット感
    if (ly > 0 && sl.topFlat > 0) {
      const th = sl.ry * (1 - sl.topFlat) * r;
      if (ly > th) ly = th + (ly - th) * 0.38;
    }
    if (ly < 0 && sl.botFlat > 0) {
      const th = -sl.ry * (1 - sl.botFlat) * r;
      if (ly < th) ly = th + (ly - th) * 0.42;
    }
    // 上をわずかに細く、頬〜下唇側をふっくらさせるカピバラ断面
    const ny = clamp(ly / Math.max(0.01, sl.ry), -1, 1);
    lx *= (1 - sl.trap * ny);
  }

  // 微細スカルプト：頬のやさしい丸み＆眼窩の控えめなくぼみ＆鼻先の上唇パッド
  let x = lx;
  let y = sl.cy + ly;

  // 頬（咬筋）の愛らしいふくらみ
  const cheekZone = gauss(z, 0.57, 0.11) * gauss(dy, -0.25, 0.48) * clamp((Math.abs(dx) - 0.4) / 0.6, 0, 1);
  x += Math.sign(x) * 0.024 * cheekZone;

  // 眼窩のほんのりくぼみ（目が飛び出さず自然に収まる）
  const eyeSocket = gauss(z, 0.66, 0.065) * gauss(dy, 0.42, 0.25) * clamp((Math.abs(dx) - 0.5) / 0.5, 0, 1);
  x -= Math.sign(x) * 0.012 * eyeSocket;

  // 鼻前面のぷっくり上唇パッド＆中央の人中溝（やりすぎない上品な立体感）
  if (dz > 0.999 && dy < 0.28) {
    const padH = gauss(dy, -0.14, 0.30);
    const lrPad = gauss(Math.abs(dx), 0.36, 0.26);
    const groove = gauss(dx, 0.0, 0.11);
    z += padH * (0.018 * lrPad - 0.010 * groove);
  }

  return new THREE.Vector3(x, y, z);
}

/**
 * 頭部表面の厳密位置＆外向き法線を算出（目・耳・鼻孔・口を1mmのズレなく配置）
 */
function sampleSideSurfaceAt(z, theta, offset = 0.0) {
  const zMin = CAPY_STATIONS[0].z;
  const zMax = CAPY_STATIONS[CAPY_STATIONS.length - 1].z;
  const bz = ((z - zMin) / (zMax - zMin) - 0.5);
  // 角度 theta に対応する立方体側面の (bx, by)
  const ca = Math.cos(theta);
  const sa = Math.sin(theta);
  const invMax = 0.5 / Math.max(Math.abs(ca), Math.abs(sa), 1e-5);
  const bx = ca * invMax;
  const by = sa * invMax;

  const p = mapCubeToCapyBody(bx, by, bz);

  // 接線から正確な外向き法線を算出
  const epsT = 0.015;
  const c1 = Math.cos(theta + epsT), s1 = Math.sin(theta + epsT);
  const m1 = 0.5 / Math.max(Math.abs(c1), Math.abs(s1), 1e-5);
  const c2 = Math.cos(theta - epsT), s2 = Math.sin(theta - epsT);
  const m2 = 0.5 / Math.max(Math.abs(c2), Math.abs(s2), 1e-5);
  const dT = mapCubeToCapyBody(c1 * m1, s1 * m1, bz).sub(mapCubeToCapyBody(c2 * m2, s2 * m2, bz));
  const dZ = mapCubeToCapyBody(bx, by, clamp(bz + 0.008, -0.499, 0.499))
    .sub(mapCubeToCapyBody(bx, by, clamp(bz - 0.008, -0.499, 0.499)));

  const normal = new THREE.Vector3().crossVectors(dT, dZ).normalize();
  const sl = evalProfile(z);
  const outward = new THREE.Vector3(p.x, p.y - sl.cy, 0);
  if (normal.dot(outward) < 0) normal.negate();

  return { pos: p.clone().addScaledVector(normal, offset), normal };
}

function sampleFrontNoseSurface(dx, dy, offset = 0.0) {
  const bx = dx * 0.5;
  const by = dy * 0.5;
  const p = mapCubeToCapyBody(bx, by, 0.5);
  const eps = 0.012;
  const dX = mapCubeToCapyBody(clamp(bx + eps, -0.5, 0.5), by, 0.5)
    .sub(mapCubeToCapyBody(clamp(bx - eps, -0.5, 0.5), by, 0.5));
  const dY = mapCubeToCapyBody(bx, clamp(by + eps, -0.5, 0.5), 0.5)
    .sub(mapCubeToCapyBody(bx, clamp(by - eps, -0.5, 0.5), 0.5));
  const normal = new THREE.Vector3().crossVectors(dX, dY).normalize();
  if (normal.z < 0) normal.negate();
  return { pos: p.clone().addScaledVector(normal, offset), normal };
}

/**
 * 同一座標の頂点法線を平均化して6面境界のシェーディング継ぎ目を100%消す
 */
function computeWeldedSmoothNormals(geo) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const acc = new Map();

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 5000)}_${Math.round(pos.getY(i) * 5000)}_${Math.round(pos.getZ(i) * 5000)}`;
    let v = acc.get(key);
    if (!v) {
      v = [0, 0, 0];
      acc.set(key, v);
    }
    v[0] += norm.getX(i);
    v[1] += norm.getY(i);
    v[2] += norm.getZ(i);
  }
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 5000)}_${Math.round(pos.getY(i) * 5000)}_${Math.round(pos.getZ(i) * 5000)}`;
    const v = acc.get(key);
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    norm.setXYZ(i, v[0] / len, v[1] / len, v[2] / len);
  }
  norm.needsUpdate = true;
}

// 6本ボーンのZアンカー位置（headBone=5 は z>=0.48 で完全100%剛体 → 目・耳・鼻・ゆずが絶対ズレない！）
const SPINE_BONE_Z = [-0.28, -0.06, 0.16, 0.30, 0.40, 0.48];

function buildSeamlessBodyGeometry() {
  const geo = new THREE.BoxGeometry(1, 1, 1, 16, 16, 46);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const count = pos.count;

  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const colors = new Float32Array(count * 3);
  colors.fill(1.0);

  for (let i = 0; i < count; i++) {
    const bx = pos.getX(i);
    const by = pos.getY(i);
    const bz = pos.getZ(i);

    const p = mapCubeToCapyBody(bx, by, bz);
    pos.setXYZ(i, p.x, p.y, p.z);

    // 毛流れUV：側面・背中・お腹すべて「u＝前後(鼻→お尻)」に統一 → 木目ゼロ＆自然な毛流れ！
    if (Math.abs(bz) > 0.499) {
      // 鼻前面＆お尻後面：縦の短いベルベット毛並み（極点シワなし）
      uv.setXY(i, p.y * 1.55, p.x * 1.55);
    } else if (Math.abs(by) > 0.499) {
      // 背中＆お腹：uを前後Zに揃えて側面と完全に毛流れを一致させる
      uv.setXY(i, p.z * 1.35, p.x * 1.35);
    } else {
      // 左右側面（頬・首・脇腹）：uを前後Zに揃える
      uv.setXY(i, p.z * 1.35, p.y * 1.35);
    }

    // 6本ボーンへの滑らかなスキンウェイト計算
    const z = p.z;
    let bA = 0;
    let bB = 0;
    let wA = 1;
    let wB = 0;

    if (z <= SPINE_BONE_Z[0]) {
      bA = 0; wA = 1;
    } else if (z >= SPINE_BONE_Z[5]) {
      bA = 5; wA = 1;
    } else {
      for (let k = 0; k < 5; k++) {
        if (z >= SPINE_BONE_Z[k] && z <= SPINE_BONE_Z[k + 1]) {
          const t = smoothstep(SPINE_BONE_Z[k], SPINE_BONE_Z[k + 1], z);
          bA = k;
          bB = k + 1;
          wA = 1 - t;
          wB = t;
          break;
        }
      }
    }

    skinIndices[i * 4]     = bA;
    skinIndices[i * 4 + 1] = bB;
    skinIndices[i * 4 + 2] = 0;
    skinIndices[i * 4 + 3] = 0;
    skinWeights[i * 4]     = wA;
    skinWeights[i * 4 + 1] = wB;
    skinWeights[i * 4 + 2] = 0;
    skinWeights[i * 4 + 3] = 0;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  computeWeldedSmoothNormals(geo);
  return geo;
}

/**
 * 3D位置に応じた本物のカピバラ毛色グラデーションを頂点カラーに書き込み（全9毛色対応）
 */
function paintBodyCoatColors(geo, coatInfo) {
  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#B58050');
  const bellyCol = new THREE.Color(coatInfo?.bellyHex || '#DFC09B');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#5C3C26');
  const backCol = bodyCol.clone().multiplyScalar(0.82);
  const cheekCol = bodyCol.clone().lerp(bellyCol, 0.32);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const sl = evalProfile(clamp(z, -0.68, 0.90));
    const ny = clamp((y - sl.cy) / Math.max(0.05, sl.ry), -1, 1);

    tmp.copy(bodyCol);
    // 背中側をほんのり濃く、お腹・喉下をやわらかく明るく
    if (ny > 0.15) {
      tmp.lerp(backCol, clamp((ny - 0.15) / 0.85, 0, 1) * 0.58);
    } else if (ny < -0.10) {
      const bellyTarget = z > 0.42 ? cheekCol : bellyCol;
      tmp.lerp(bellyTarget, clamp((-ny - 0.10) / 0.85, 0, 1) * 0.78);
    }

    // 鼻先〜鼻筋にかけて本物のカピバラらしい落ち着いた濃色グラデーション
    if (z > 0.70) {
      const sb = clamp((z - 0.70) / 0.27, 0, 1);
      const topBias = 0.65 + 0.35 * clamp((ny + 0.4) / 1.2, 0, 1);
      tmp.lerp(snoutCol, Math.pow(sb, 1.35) * topBias * 0.72);
    }

    // 目の周りにごくうっすら優しい陰影
    const eyeShade = gauss(z, 0.66, 0.06) * gauss(ny, 0.36, 0.24) * clamp((Math.abs(x) - 0.14) / 0.12, 0, 1);
    tmp.lerp(snoutCol, eyeShade * 0.22);

    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
}

// ==========================================
// 2. つなぎ目ゼロの連続SkinnedMesh脚ビルダー（人形関節ゼロ！）
//    付け根(y=+0.08)〜太もも〜ひざ〜すね〜足首〜足裏(y=-upperLen-lowerLen-0.055)まで1本の滑らかメッシュ
// ==========================================
function buildSeamlessLegGeometry(isFront, upperLen, lowerLen) {
  const totalDrop = upperLen + lowerLen + 0.055;
  const rings = 18;
  const radSegs = 20;

  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];
  const colors = [];

  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0=上端(胴体内部+0.09) .. 1=足裏(-totalDrop)
    const y = 0.09 - t * (totalDrop + 0.09);

    // カピバラらしい自然な脚の太さプロファイル（付け根は広く胴体に馴染み、足首でキュッと締まる）
    let radX, radZ, zShift = 0;
    if (r === 0) {
      radX = 0.005; radZ = 0.005;
    } else if (r === rings) {
      radX = 0.005; radZ = 0.005; zShift = 0.028;
    } else if (t < 0.22) {
      // 付け根のふんわりフレア（胴体と滑らかに溶け込む）
      const k = t / 0.22;
      radX = (isFront ? 0.105 : 0.125) * (0.65 + 0.35 * Math.sin(k * Math.PI * 0.5));
      radZ = (isFront ? 0.115 : 0.145) * (0.65 + 0.35 * Math.sin(k * Math.PI * 0.5));
    } else if (t < 0.84) {
      const k = (t - 0.22) / 0.62;
      radX = (isFront ? 0.092 : 0.108) * (1 - 0.34 * k);
      radZ = (isFront ? 0.098 : 0.118) * (1 - 0.34 * k);
    } else {
      // ぷにっと安定した足首〜足裏
      const k = (t - 0.84) / 0.16;
      radX = 0.064 * (1 + 0.10 * Math.sin(k * Math.PI));
      radZ = 0.072 * (1 + 0.28 * Math.sin(k * Math.PI));
      zShift = 0.028 * k;
    }

    // 3ボーン（0:上腕/太もも, 1:前腕/すね, 2:足首）への滑らかなスキンウェイト
    const kneeY = -upperLen;
    const ankleY = -(upperLen + lowerLen);
    let b0 = 0, b1 = 1, w0 = 1, w1 = 0;

    if (y >= kneeY + 0.065) {
      b0 = 0; w0 = 1;
    } else if (y >= kneeY - 0.065) {
      const blend = smoothstep(kneeY + 0.065, kneeY - 0.065, y);
      b0 = 0; b1 = 1; w0 = 1 - blend; w1 = blend;
    } else if (y >= ankleY + 0.045) {
      b0 = 1; w0 = 1;
    } else {
      const blend = smoothstep(ankleY + 0.045, ankleY - 0.025, y);
      b0 = 1; b1 = 2; w0 = 1 - blend; w1 = blend;
    }

    for (let s = 0; s <= radSegs; s++) {
      const u = s / radSegs;
      const ang = u * Math.PI * 2;
      const vx = Math.cos(ang) * radX;
      const vz = Math.sin(ang) * radZ + zShift;

      positions.push(vx, y, vz);
      // 脚の毛流れは上から下へ（u方向）
      uvs.push(y * 1.45, u * 0.8);
      skinIndices.push(b0, b1, 0, 0);
      skinWeights.push(w0, w1, 0, 0);
      colors.push(1, 1, 1);
    }
  }

  const stride = radSegs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radSegs; s++) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = r * stride + (s + 1);
      const d = (r + 1) * stride + (s + 1);
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function paintLegCoatColors(geo, coatInfo, upperLen, lowerLen) {
  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  const bodyCol = new THREE.Color(coatInfo?.bodyHex || '#B58050');
  const snoutCol = new THREE.Color(coatInfo?.snoutHex || '#5C3C26');
  const pawCol = snoutCol.clone().lerp(new THREE.Color('#28180E'), 0.25);
  const totalDrop = upperLen + lowerLen + 0.055;
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clamp((0.05 - y) / (totalDrop + 0.05), 0, 1);
    tmp.copy(bodyCol);
    if (t > 0.35) {
      tmp.lerp(snoutCol, clamp((t - 0.35) / 0.45, 0, 1) * 0.55);
    }
    if (t > 0.78) {
      tmp.lerp(pawCol, clamp((t - 0.78) / 0.22, 0, 1) * 0.75);
    }
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
}

// ==========================================
// 3. v2.2.xで好評だった「豊かでリアルなカピバラ毛並み」テクスチャ＆Sobelノーマルマップ復活＆進化！
//    （横方向uに流れる42,000本の多層毛並み：アンダーコート＋本毛＋明るい差し毛）
// ==========================================
let sharedRichFurPack = null;
function getRichCapyFurPack() {
  if (sharedRichFurPack) return sharedRichFurPack;

  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // 乗算用ベース（頂点カラーの毛色を鮮やかに活かしつつ、毛束の陰影をしっかり出す！）
  ctx.fillStyle = '#d6d2cc';
  ctx.fillRect(0, 0, W, H);

  const rand = seededRand(2026231);
  ctx.lineCap = 'round';

  // 1層目：深みのあるアンダーコートの毛束陰影（u＝横方向に流れる）
  for (let i = 0; i < 16000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 12 + rand() * 22;
    const dy = (rand() - 0.5) * 3.0;
    const v = 135 + Math.floor(rand() * 48);
    ctx.strokeStyle = `rgba(${v},${v - 4},${v - 8},0.30)`;
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + dy);
    ctx.stroke();
  }

  // 2層目：カピバラ特有のハリのある中毛ストローク
  for (let i = 0; i < 20000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 9 + rand() * 18;
    const dy = (rand() - 0.5) * 2.4;
    const v = 185 + Math.floor(rand() * 45);
    ctx.strokeStyle = `rgba(${v},${v - 2},${v - 5},0.32)`;
    ctx.lineWidth = 0.85 + rand() * 0.95;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + dy);
    ctx.stroke();
  }

  // 3層目：光を受けてきらめく明るい差し毛（リアルなフサフサ感の決定打！）
  for (let i = 0; i < 12000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 8 + rand() * 15;
    const dy = (rand() - 0.5) * 2.0;
    const v = 232 + Math.floor(rand() * 23);
    ctx.strokeStyle = `rgba(${v},${v},${v - 4},0.34)`;
    ctx.lineWidth = 0.65 + rand() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + dy);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  // 512x256 へダウンサンプルした上でSobel法線変換（くっきり繊細な毛並み立体凹凸）
  const NW = 512, NH = 256;
  const hc = document.createElement('canvas');
  hc.width = NW;
  hc.height = NH;
  const hctx = hc.getContext('2d');
  hctx.drawImage(c, 0, 0, NW, NH);
  const src = hctx.getImageData(0, 0, NW, NH).data;

  const nc = document.createElement('canvas');
  nc.width = NW;
  nc.height = NH;
  const nctx = nc.getContext('2d');
  const nImg = nctx.createImageData(NW, NH);
  const nd = nImg.data;
  const strength = 2.05;

  for (let y = 0; y < NH; y++) {
    const ym = (y - 1 + NH) % NH;
    const yp = (y + 1) % NH;
    for (let x = 0; x < NW; x++) {
      const xm = (x - 1 + NW) % NW;
      const xp = (x + 1) % NW;
      const lum = (xx, yy) => src[(yy * NW + xx) * 4] / 255.0;
      const dx = (lum(xp, ym) + 2 * lum(xp, y) + lum(xp, yp)) - (lum(xm, ym) + 2 * lum(xm, y) + lum(xm, yp));
      const dy = (lum(xm, yp) + 2 * lum(x, yp) + lum(xp, yp)) - (lum(xm, ym) + 2 * lum(x, ym) + lum(xp, ym));
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * NW + x) * 4;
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
  normalMap.anisotropy = 4;

  sharedRichFurPack = { map, normalMap };
  return sharedRichFurPack;
}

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

  ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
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

function createSurfaceCurveMesh(points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 16, radius, 8, false);
  return new THREE.Mesh(geo, mat);
}

// 頭ボーンのバインド位置（ここを基準に耳・目・鼻・口・頭上ゆずをローカル配置）
const HEAD_BONE_RIG = new THREE.Vector3(0, 0.74, 0.48);
const HEAD_CROWN_SURFACE = sampleSideSurfaceAt(0.58, Math.PI / 2, 0.0).pos;

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    const furPack = getRichCapyFurPack();
    const sheenCol = new THREE.Color(coatInfo?.bodyHex || '#B58050').lerp(new THREE.Color('#FFF4E2'), 0.52);

    // 豊かでリアルな毛並みマテリアル（頂点カラー × 多層毛並み × ノーマルマップ × 物理sheen）
    this.furMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: furPack.map,
      normalMap: furPack.normalMap,
      normalScale: new THREE.Vector2(0.64, 0.64),
      roughness: 0.90,
      metalness: 0.0,
      sheen: 0.96,
      sheenRoughness: 0.60,
      sheenColor: sheenCol,
      envMapIntensity: 0.68,
    });

    this.pawTipMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color('#23150C'), 0.28),
      roughness: 0.78,
      clearcoat: 0.16,
    });
    this.nailMat = new THREE.MeshStandardMaterial({
      color: 0x20130b,
      roughness: 0.40,
      metalness: 0.06,
    });
    this.tailMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18),
      map: furPack.map,
      normalMap: furPack.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.91,
      sheen: 0.88,
      sheenColor: sheenCol,
    });
    this.earOuterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.34),
      map: furPack.map,
      roughness: 0.90,
      sheen: 0.8,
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
      sheen: 0.85,
      sheenColor: sheenCol,
    });
    this.lineMat = new THREE.MeshPhysicalMaterial({
      color: 0x24130a,
      roughness: 0.36,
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
      opacity: 0.12,
    });

    // ==========================================
    // 1. 胴体〜首〜頭の6本ボーン階層 + 1枚連続SkinnedMesh（芋虫の段々ゼロ！）
    // ==========================================
    this.pelvisGroup = new THREE.Bone();
    this.pelvisGroup.position.set(0, 0.52, -0.26);

    this.spineMidGroup = new THREE.Bone();
    this.spineMidGroup.position.set(0, 0.01, 0.20);
    this.pelvisGroup.add(this.spineMidGroup);

    this.chestGroup = new THREE.Bone();
    this.chestGroup.position.set(0, 0.01, 0.22);
    this.spineMidGroup.add(this.chestGroup);

    this.neckLowerGroup = new THREE.Bone();
    this.neckLowerGroup.position.set(0, 0.06, 0.14);
    this.chestGroup.add(this.neckLowerGroup);

    this.neckUpperGroup = new THREE.Bone();
    this.neckUpperGroup.position.set(0, 0.06, 0.10);
    this.neckLowerGroup.add(this.neckUpperGroup);

    this.headGroup = new THREE.Bone();
    this.headGroup.position.set(0, 0.08, 0.08);
    this.neckUpperGroup.add(this.headGroup);

    this.rig.add(this.pelvisGroup);

    // 1枚連続の胴体〜頭SkinnedMesh生成＆バインド
    this.bodyGeo = buildSeamlessBodyGeometry();
    paintBodyCoatColors(this.bodyGeo, coatInfo);

    this.bodyMesh = new THREE.SkinnedMesh(this.bodyGeo, this.furMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.frustumCulled = false;
    this.bodyMesh.userData.capyId = capyData.id;
    this.rig.add(this.bodyMesh);

    const bodySkeleton = new THREE.Skeleton([
      this.pelvisGroup,
      this.spineMidGroup,
      this.chestGroup,
      this.neckLowerGroup,
      this.neckUpperGroup,
      this.headGroup,
    ]);
    this.rig.updateMatrixWorld(true);
    this.bodyMesh.bind(bodySkeleton);
    this.headMesh = this.bodyMesh;

    // 控えめで可愛い2段しっぽ（お尻にちょこんと）
    this.tailRoot = new THREE.Group();
    this.tailRoot.position.set(0, -0.04, -0.49);
    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), this.tailMat);
    tailBase.scale.set(0.95, 0.85, 1.12);
    tailBase.castShadow = true;
    tailBase.userData.capyId = capyData.id;
    this.tailRoot.add(tailBase);

    this.tailTip = new THREE.Group();
    this.tailTip.position.set(0, 0.004, -0.036);
    const tailTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), this.tailMat);
    tailTipMesh.scale.set(0.9, 0.84, 1.15);
    tailTipMesh.position.set(0, 0.004, -0.014);
    tailTipMesh.castShadow = true;
    this.tailTip.add(tailTipMesh);
    this.tailRoot.add(this.tailTip);
    this.pelvisGroup.add(this.tailRoot);

    // 2. カピバラらしい小さなカップ型両耳 + 穏やかな目・鼻・口・ヒゲ（すべてheadGroupのローカル座標に厳密配置）
    this.leftEar = this._createCapyEar(-1);
    this.rightEar = this._createCapyEar(1);
    this.headGroup.add(this.leftEar, this.rightEar);

    this._buildCleanCapyFace();

    // 頭上アクセサリー用スロット（頭頂表面にピタッと密着）
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(
      0,
      (HEAD_CROWN_SURFACE.y - HEAD_BONE_RIG.y) - 0.008,
      (0.58 - HEAD_BONE_RIG.z)
    );
    this.headGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // 3. つなぎ目ゼロの4本足（各1本連続SkinnedMesh＋4ボーン：人形関節の切れ目ゼロ！）
    this.frontLegs = [
      this._createSeamlessSkinnedLeg(-1, true, capyData.id, coatInfo),
      this._createSeamlessSkinnedLeg( 1, true, capyData.id, coatInfo),
    ];
    this.backLegs = [
      this._createSeamlessSkinnedLeg(-1, false, capyData.id, coatInfo),
      this._createSeamlessSkinnedLeg( 1, false, capyData.id, coatInfo),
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

    // アニメーション＆行動ステート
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

  /**
   * つなぎ目ゼロの1本連続SkinnedMesh脚（4関節：肩/股 -> ひじ/ひざ -> 足首 -> 足指）
   */
  _createSeamlessSkinnedLeg(side, isFront, capyId, coatInfo) {
    const legRoot = new THREE.Group();
    const upperLen = isFront ? 0.175 : 0.195;
    const lowerLen = isFront ? 0.165 : 0.165;

    if (isFront) {
      legRoot.position.set(side * 0.21, -0.14, 0.06);
      this.chestGroup.add(legRoot);
    } else {
      legRoot.position.set(side * 0.23, -0.10, -0.14);
      this.pelvisGroup.add(legRoot);
    }

    const upperPivot = new THREE.Bone();
    upperPivot.position.set(0, 0, 0);

    const lowerPivot = new THREE.Bone();
    lowerPivot.position.set(0, -upperLen, 0);
    upperPivot.add(lowerPivot);

    const anklePivot = new THREE.Bone();
    anklePivot.position.set(0, -lowerLen, 0);
    lowerPivot.add(anklePivot);

    const pawPivot = new THREE.Bone();
    pawPivot.position.set(0, -0.042, 0.032);
    anklePivot.add(pawPivot);

    legRoot.add(upperPivot);

    const legGeo = buildSeamlessLegGeometry(isFront, upperLen, lowerLen);
    paintLegCoatColors(legGeo, coatInfo, upperLen, lowerLen);

    const legMesh = new THREE.SkinnedMesh(legGeo, this.furMat);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    legMesh.frustumCulled = false;
    legMesh.userData.capyId = capyId;
    legRoot.add(legMesh);

    const legSkel = new THREE.Skeleton([upperPivot, lowerPivot, anklePivot, pawPivot]);
    this.rig.updateMatrixWorld(true);
    legMesh.bind(legSkel);

    // 足指と小さな蹄状爪（pawPivotの子にして自然接地）
    const toes = isFront ? [-0.038, -0.013, 0.013, 0.038] : [-0.032, 0, 0.032];
    toes.forEach((tx) => {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.pawTipMat);
      toe.scale.set(0.88, 0.62, 1.35);
      toe.position.set(tx, -0.004, 0.046);
      pawPivot.add(toe);

      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), this.nailMat);
      nail.scale.set(0.78, 0.58, 1.35);
      nail.position.set(tx, -0.008, 0.072);
      pawPivot.add(nail);
    });

    return { upperPivot, lowerPivot, anklePivot, pawPivot, legGeo, upperLen, lowerLen, side, isFront };
  }

  _toHeadLocal(rigVec) {
    return rigVec.clone().sub(HEAD_BONE_RIG);
  }

  _createCapyEar(side) {
    const theta = side === 1 ? 0.92 : Math.PI - 0.92;
    const earSurf = sampleSideSurfaceAt(0.51, theta, -0.012);
    const g = new THREE.Group();
    g.position.copy(this._toHeadLocal(earSurf.pos));
    g.rotation.set(-0.20, side * 0.56, side * -0.32);

    const cupGeo = new THREE.SphereGeometry(0.066, 16, 12, 0, Math.PI * 1.18, 0.12, Math.PI * 0.80);
    const outer = new THREE.Mesh(cupGeo, this.earOuterMat);
    outer.material.side = THREE.DoubleSide;
    outer.scale.set(0.82, 1.04, 0.62);
    outer.rotation.y = side > 0 ? -0.4 : Math.PI + 0.4;
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), this.earInnerMat);
    inner.scale.set(0.68, 0.86, 0.24);
    inner.position.set(side * 0.005, 0.004, 0.015);
    g.add(inner);

    g.userData.baseRotZ = side * -0.32;
    return g;
  }

  _buildCleanCapyFace() {
    this.eyeUnits = [];

    const eyeBallGeo = new THREE.SphereGeometry(0.036, 20, 16);
    const hoodGeo = new THREE.CapsuleGeometry(0.011, 0.056, 6, 12);
    const closedArcGeo = new THREE.TorusGeometry(0.038, 0.0085, 8, 18, Math.PI * 0.78);

    [-1, 1].forEach((side) => {
      // カピバラらしい高配置＆鼻先を長く見せる黄金の目位置 (z = 0.65)
      const eyeTheta = side === 1 ? 0.44 : Math.PI - 0.44;
      const eyeSurf = sampleSideSurfaceAt(0.65, eyeTheta, 0.004);
      const localPos = this._toHeadLocal(eyeSurf.pos);
      const localLook = localPos.clone().add(eyeSurf.normal);

      const socket = new THREE.Group();
      socket.position.copy(localPos);
      socket.lookAt(localLook);

      // ① 開いている瞳ユニット（潤みダークブラウン＋穏やか上まぶた）
      const openUnit = new THREE.Group();
      const iris = new THREE.Mesh(eyeBallGeo, this.eyeGlossMat);
      iris.scale.set(1.26, 0.76, 0.44);
      iris.rotation.y = -Math.PI / 2;

      const browHood = new THREE.Mesh(hoodGeo, this.eyelidMat);
      browHood.rotation.z = Math.PI / 2;
      browHood.position.set(0, 0.022, 0.007);

      const lashLine = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.062, 6, 10), this.lineMat);
      lashLine.rotation.z = Math.PI / 2;
      lashLine.position.set(0, 0.014, 0.011);

      openUnit.add(iris, browHood, lashLine);
      socket.add(openUnit);

      // ② うっとり閉じ目ユニット（ゆず湯・お昼寝・まばたき時に綺麗に閉じる）
      const closedUnit = new THREE.Group();
      const cArc = new THREE.Mesh(closedArcGeo, this.lineMat);
      cArc.scale.set(1.18, 0.76, 0.6);
      cArc.position.set(0, 0.012, 0.006);
      cArc.rotation.z = Math.PI + Math.PI * 0.11;
      closedUnit.add(cArc);
      closedUnit.visible = false;
      socket.add(closedUnit);

      // ③ ごきげんにっこり目ユニット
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
      const cheekTheta = side === 1 ? -0.18 : Math.PI + 0.18;
      const cheekSurf = sampleSideSurfaceAt(0.67, cheekTheta, 0.003);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), this.cheekMat);
      cheek.scale.set(1.2, 0.68, 0.16);
      const cLocal = this._toHeadLocal(cheekSurf.pos);
      cheek.position.copy(cLocal);
      cheek.lookAt(cLocal.clone().add(cheekSurf.normal));
      this.headGroup.add(cheek);
    });

    // --- クンクン動く鼻先＆穏やかなカピバラのY字口＆繊細ヒゲ（飛び出す下顎は完全廃止！） ---
    this.noseTipGroup = new THREE.Group();
    this.headGroup.add(this.noseTipGroup);

    // 1. 広めハの字の自然な鼻孔
    [-1, 1].forEach((side) => {
      const nSurf = sampleFrontNoseSurface(side * 0.44, 0.28, 0.003);
      const nLocal = this._toHeadLocal(nSurf.pos);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), this.lineMat);
      nostril.scale.set(1.36, 0.52, 0.38);
      nostril.position.copy(nLocal);
      nostril.lookAt(nLocal.clone().add(nSurf.normal));
      nostril.rotateZ(side * -0.34);
      this.noseTipGroup.add(nostril);
    });

    // 2. 人中ライン（鼻の真ん中）
    const phPts = [0.14, -0.02, -0.18, -0.34].map((dy) =>
      this._toHeadLocal(sampleFrontNoseSurface(0, dy, 0.003).pos)
    );
    this.noseTipGroup.add(createSurfaceCurveMesh(phPts, 0.0052, this.lineMat));

    // 3. 穏やかなカピバラY字口ライン（立体上唇の下をすっきり縁取る）
    [-1, 1].forEach((side) => {
      const mouthPts = [
        this._toHeadLocal(sampleFrontNoseSurface(0.0,         -0.33, 0.003).pos),
        this._toHeadLocal(sampleFrontNoseSurface(side * 0.18, -0.40, 0.003).pos),
        this._toHeadLocal(sampleFrontNoseSurface(side * 0.40, -0.43, 0.003).pos),
        this._toHeadLocal(sampleFrontNoseSurface(side * 0.62, -0.38, 0.003).pos),
      ];
      this.noseTipGroup.add(createSurfaceCurveMesh(mouthPts, 0.0055, this.lineMat));
    });

    // 4. 繊細なヒゲ（左右4本ずつ）
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: 0x3b2517,
      transparent: true,
      opacity: 0.38,
    });
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 4; i++) {
        const wz = 0.82 + i * 0.02;
        const wTheta = side === 1 ? -0.14 - i * 0.07 : Math.PI + 0.14 + i * 0.07;
        const ws = sampleSideSurfaceAt(wz, wTheta, -0.004);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0005, 0.115 + (i % 2) * 0.02, 4), whiskerMat);
        w.position.copy(this._toHeadLocal(ws.pos)).add(new THREE.Vector3(side * 0.048, -0.004 * i, -0.01));
        w.rotation.z = side * (Math.PI * 0.48 + (i - 1.5) * 0.065);
        w.rotation.y = side * -0.26;
        this.noseTipGroup.add(w);
      }
    });

    // 5. もぐもぐ咀嚼時だけ小さく動く口（通常時は完全に非表示なので二重あごゼロ！）
    const chewPos = this._toHeadLocal(sampleFrontNoseSurface(0, -0.46, 0.004).pos);
    this.chewMouthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xc96b6b, roughness: 0.7 })
    );
    this.chewMouthMesh.scale.set(1.15, 0.65, 0.35);
    this.chewMouthMesh.position.copy(chewPos);
    this.chewMouthMesh.visible = false;
    this.headGroup.add(this.chewMouthMesh);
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
      paintBodyCoatColors(this.bodyGeo, coatInfo);
      for (const l of [...this.frontLegs, ...this.backLegs]) {
        paintLegCoatColors(l.legGeo, coatInfo, l.upperLen, l.lowerLen);
      }

      const sheenCol = new THREE.Color(coatInfo.bodyHex).lerp(new THREE.Color('#FFF4E2'), 0.52);
      this.furMat.sheenColor = sheenCol;
      this.pawTipMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#23150C'), 0.28);
      this.tailMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.18);
      this.tailMat.sheenColor = sheenCol;
      this.earOuterMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color(coatInfo.bodyHex), 0.34);
      this.earInnerMat.color.set(coatInfo.snoutHex).lerp(new THREE.Color('#BD8174'), 0.24);
      this.eyelidMat.color.set(coatInfo.bodyHex).lerp(new THREE.Color(coatInfo.snoutHex), 0.24);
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

    // 1. 目元・表情の自然な切り替え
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

    // クンクン鼻先ピクピク＆もぐもぐ時だけの可愛い小口
    const sniffAmp = this.sleeping ? 0.0015 : (this.posture === 'graze' ? 0.009 : 0.004);
    this.noseTipGroup.position.y = Math.sin(this.time * 4.8) * sniffAmp;

    const isChewing = this.posture === 'graze' || this.currentExpression === 'munch';
    if (isChewing) {
      const open = Math.sin(this.time * 10.5) > 0.05;
      this.chewMouthMesh.visible = open;
    } else {
      this.chewMouthMesh.visible = false;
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
      this.headTargetYaw = (Math.random() - 0.5) * 0.42;
      this.headTargetTilt = (Math.random() - 0.5) * 0.14;
    }

    // 5. 全身SkinnedMeshのしなやかポーズブレンド
    const wantSit = !this.isMoving && !bathing && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !bathing && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    const wantStretch = !this.isMoving && !bathing && !this.sleeping && this.posture === 'stretch' ? 1 : 0;

    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 3.8);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.4);
    this.stretchBlend += (wantStretch - this.stretchBlend) * Math.min(1, dt * 3.2);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.3 : 1.9)) * 0.015;
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.22);
    this.rig.scale.set(
      (1 + this.squishAmount * 0.26 - hopStretch * 0.22 - breathe * 0.2 + (bathing ? 0.04 : 0)) * sc,
      (1 - this.squishAmount * 0.30 + hopStretch * 0.26 + breathe - (bathing ? 0.04 : 0)) * sc,
      (1 + this.squishAmount * 0.20 - breathe * 0.14 + this.stretchBlend * 0.07) * sc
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

    const restBackU = 0.18;
    const restBackL = -0.34;
    const restBackA = 0.16;

    this.selectRing.position.y = bathing ? (0.675 - this.root.position.y) : 0.024;

    if (bathing) {
      // ワールド水面(y=0.66)基準で、root.position.yのかさ上げを相殺して肩〜あご下までどっぷり浸かる！
      // ベビー(0.78)〜看板マスター(1.15)まで脚とお腹は完全に水面下、背中すれすれ＋お顔＆ゆずが可愛く出る高さ
      const targetWorldBaseY = 0.685 - 0.755 * sc;
      const bob = Math.sin(this.time * 1.25) * 0.016;
      const targetRigY = (targetWorldBaseY - this.root.position.y) + bob;
      this.rig.position.y += (targetRigY - this.rig.position.y) * Math.min(1, dt * 8.5);

      // お尻を湯船の底へどっしり落とし、背骨〜首をゆるく起こしてお顔を水面の上へ乗せるしゃがみ姿勢
      const targetPelvisX = -0.22;
      this.pelvisGroup.rotation.x += (targetPelvisX - this.pelvisGroup.rotation.x) * k;
      this.pelvisGroup.rotation.y *= 0.90;
      this.pelvisGroup.rotation.z = Math.sin(this.time * 0.75) * 0.020;

      spineMidPitch = 0.09;
      chestPitch = 0.10;
      neckLowPitch = -0.09;
      neckUpPitch = -0.08;
      headPitch = -0.04 + Math.sin(this.time * 0.85) * 0.020;
      headYaw = Math.sin(this.time * 0.45) * 0.09;
      headRoll = Math.sin(this.time * 0.6) * 0.03;

      // 4本足すべてをお腹の下・お尻の横へ深く折り畳んでしゃがむ（香箱温泉スタイル）
      this.frontLegs.forEach((l) => this._lerpLeg(l, -1.14, 1.98, -0.76, -0.10, k));
      this.backLegs.forEach((l) => this._lerpLeg(l, -0.98, 1.82, -0.70, -0.12, k));
    } else if (this.isMoving) {
      const w = Math.sin(this.walkPhase);
      this.rig.position.y = Math.abs(w) * 0.040 + this.hopY;
      this.pelvisGroup.rotation.set(0, w * 0.05, w * 0.032);
      spineMidYaw = -w * 0.04;
      chestYaw = -w * 0.05;
      chestPitch = 0.02 + Math.sin(this.walkPhase * 2) * 0.018;
      neckLowPitch = 0.025;
      neckUpPitch = 0.02;
      headPitch = Math.sin(this.walkPhase * 2 - 0.6) * 0.045;
      headYaw = 0;
      headRoll = -w * 0.026;

      this.frontLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? 0 : Math.PI);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = swing * 0.44 - lift * 0.15;
        const lX = lift * 0.72;
        const aX = -uX * 0.52 - lift * 0.34;
        const pX = lift * 0.28 - Math.max(0, -swing) * 0.16;
        this._lerpLeg(l, uX, lX, aX, pX, k * 1.4);
      });

      this.backLegs.forEach((l, idx) => {
        const ph = this.walkPhase + (idx === 0 ? Math.PI : 0);
        const swing = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        const uX = restBackU + swing * 0.42 - lift * 0.16;
        const lX = restBackL - lift * 0.58;
        const aX = restBackA + lift * 0.38 - swing * 0.20;
        const pX = lift * 0.25;
        this._lerpLeg(l, uX, lX, aX, pX, k * 1.4);
      });
    } else {
      const dropY = -0.11 * this.sitBlend - 0.20 * this.lieBlend - 0.04 * this.stretchBlend;
      this.rig.position.y = dropY + this.hopY;

      const targetPelvisX = -0.34 * this.sitBlend + 0.16 * this.stretchBlend;
      this.pelvisGroup.rotation.x += (targetPelvisX - this.pelvisGroup.rotation.x) * k;
      this.pelvisGroup.rotation.y *= 0.88;
      this.pelvisGroup.rotation.z += ((this.sleeping ? 0.04 : 0) - this.pelvisGroup.rotation.z) * k;

      spineMidPitch = 0.11 * this.sitBlend + 0.14 * this.stretchBlend + (this.posture === 'graze' ? 0.05 : 0);
      chestPitch = 0.15 * this.sitBlend - 0.08 * this.stretchBlend + (this.posture === 'graze' ? 0.09 : 0);

      const fU =  0.08 * this.sitBlend - 1.05 * this.lieBlend - 0.82 * this.stretchBlend;
      const fL =  0.06 * this.sitBlend + 1.88 * this.lieBlend + 0.12 * this.stretchBlend;
      const fA = -0.06 * this.sitBlend - 0.72 * this.lieBlend + 0.48 * this.stretchBlend;
      const fP =  0.00 * this.sitBlend - 0.10 * this.lieBlend + 0.14 * this.stretchBlend;
      this.frontLegs.forEach((l) => this._lerpLeg(l, fU, fL, fA, fP, k));

      const restWeight = Math.max(0, 1 - this.sitBlend - this.lieBlend);
      const bU = restBackU * restWeight - 0.80 * this.sitBlend - 1.00 * this.lieBlend + 0.10 * this.stretchBlend;
      const bL = restBackL * restWeight + 1.32 * this.sitBlend + 1.82 * this.lieBlend - 0.16 * this.stretchBlend;
      const bA = restBackA * restWeight - 0.16 * this.sitBlend - 0.68 * this.lieBlend + 0.06 * this.stretchBlend;
      const bP = 0.00 * restWeight + 0.02 * this.sitBlend - 0.12 * this.lieBlend;
      this.backLegs.forEach((l) => this._lerpLeg(l, bU, bL, bA, bP, k));

      if (this.sleeping) {
        neckLowPitch = 0.12;
        neckUpPitch = 0.10;
        headPitch = 0.12;
        headYaw = 0.15;
        headRoll = 0.08;
      } else if (this.stretchBlend > 0.35) {
        neckLowPitch = -0.16;
        neckUpPitch = -0.12;
        headPitch = -0.08;
        headYaw = 0;
        headRoll = 0;
      } else if (this.petBlissTimer > 0) {
        neckLowPitch = -0.09;
        neckUpPitch = -0.09;
        headPitch = -0.09;
        headYaw = Math.sin(this.time * 4.0) * 0.10;
        headRoll = 0.08;
      } else if (this.posture === 'graze') {
        neckLowPitch = 0.16;
        neckUpPitch = 0.14;
        headPitch = 0.16 + Math.sin(this.time * 8.5) * 0.04;
        headYaw = Math.sin(this.time * 1.8) * 0.10;
        headRoll = 0;
      } else if (this.sitBlend > 0.2) {
        neckLowPitch = -0.04 * this.sitBlend;
        headPitch = -0.05 * this.sitBlend;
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
    const wagAmp = this.sleeping ? 0.04 : this.tailWagBoost > 0 ? 0.48 : this.isMoving ? 0.30 : 0.14;
    this.tailRoot.rotation.y = Math.sin(this.time * wagSpeed) * wagAmp;
    this.tailTip.rotation.y = Math.sin(this.time * wagSpeed - 0.9) * wagAmp * 0.85;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.headGroup.rotation.z += Math.sin(this.time * 38) * 0.20 * (this.shakeTimer / 0.8);
    }

    if (this.earWiggle <= 0.01 && Math.random() < 0.006) this.earWiggle = 0.7;
    const lBase = this.leftEar.userData.baseRotZ ?? 0.32;
    const rBase = this.rightEar.userData.baseRotZ ?? -0.32;
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
      const wig = Math.sin(this.time * 28) * 0.22 * this.earWiggle;
      this.leftEar.rotation.z = lBase + wig;
      this.rightEar.rotation.z = rBase - wig;
    } else {
      this.leftEar.rotation.z = lBase;
      this.rightEar.rotation.z = rBase;
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(0, 0.32, 0.18);
    return this.headGroup.localToWorld(v);
  }

  dispose() {
    this.bodyGeo.dispose();
    for (const l of [...this.frontLegs, ...this.backLegs]) {
      l.legGeo.dispose();
    }
    this.furMat.dispose();
    this.pawTipMat.dispose();
    this.nailMat.dispose();
    this.tailMat.dispose();
    this.earOuterMat.dispose();
    this.earInnerMat.dispose();
    this.eyelidMat.dispose();
    this.lineMat.dispose();
    this.eyeGlossMat.dispose();
    this.cheekMat.dispose();
    this.selectRing.material.dispose();
  }
}
