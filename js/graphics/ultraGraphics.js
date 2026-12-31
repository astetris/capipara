import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 高さマップ(Float32Array 0..1)から本物のタンジェント空間ノーマルマップを生成
 */
function buildNormalMapFromHeight(height, size, strength = 2.4) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;
      const tl = height[ym * size + xm];
      const t  = height[ym * size + x];
      const tr = height[ym * size + xp];
      const l  = height[y  * size + xm];
      const r  = height[y  * size + xp];
      const bl = height[yp * size + xm];
      const b  = height[yp * size + x];
      const br = height[yp * size + xp];

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      const idx = (y * size + x) * 4;
      d[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const pbrPackCache = new Map();

/**
 * 乗算用グレースケール・マイクロディテールマップ + ノーマルマップのPBRセット生成
 * （元のメッシュ色を活かしたまま超リアル質感に昇華させるため、albedoは明度0.86〜1.08の中立トーン）
 */
function getPBRSurfacePack(kind) {
  if (pbrPackCache.has(kind)) return pbrPackCache.get(kind);

  const S = 256;
  const h = new Float32Array(S * S);
  const colCanvas = document.createElement('canvas');
  colCanvas.width = S;
  colCanvas.height = S;
  const ctx = colCanvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const rand = mulberry32(kind.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 91));

  // シームレス周期ノイズ用テーブル
  const G = 32;
  const grid = new Float32Array(G * G);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const sampleSmooth = (u, v, freq) => {
    const x = ((u * freq) % G + G) % G;
    const y = ((v * freq) % G + G) % G;
    const x0 = Math.floor(x) & (G - 1);
    const y0 = Math.floor(y) & (G - 1);
    const x1 = (x0 + 1) & (G - 1);
    const y1 = (y0 + 1) & (G - 1);
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * G + x0] * (1 - sx) + grid[y0 * G + x1] * sx;
    const b = grid[y1 * G + x0] * (1 - sx) + grid[y1 * G + x1] * sx;
    return a * (1 - sy) + b * sy;
  };
  const fbm = (u, v, baseFreq = 6) =>
    sampleSmooth(u, v, baseFreq) * 0.55 +
    sampleSmooth(u, v, baseFreq * 2) * 0.30 +
    sampleSmooth(u, v, baseFreq * 4) * 0.15;

  let normalStrength = 2.0;
  let repeat = 2;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let hv = 0.5;
      let lum = 236;

      if (kind === 'wood') {
        normalStrength = 1.8;
        repeat = 2;
        const warp = fbm(u, v, 4) * 0.25;
        const ring = Math.sin((u * 14 + warp * 8) * Math.PI * 2) * 0.5 + 0.5;
        const fiber = sampleSmooth(u, v, 24) * 0.25;
        const plank = Math.abs(((u * 4) % 1) - 0.5) > 0.485 ? -0.35 : 0;
        hv = Math.max(0, Math.min(1, ring * 0.55 + fiber + 0.2 + plank));
        lum = 212 + hv * 42 + plank * 75;
      } else if (kind === 'brick') {
        normalStrength = 3.2;
        repeat = 3;
        const row = Math.floor(v * 8);
        const shift = (row % 2) * 0.5;
        const bu = (u * 4 + shift) % 1;
        const bv = (v * 8) % 1;
        const mortar = bu < 0.06 || bu > 0.94 || bv < 0.11 || bv > 0.89;
        const rough = fbm(u, v, 10);
        hv = mortar ? 0.12 : 0.72 + rough * 0.24;
        lum = mortar ? 172 : 216 + rough * 38;
      } else if (kind === 'roof_tile') {
        normalStrength = 3.4;
        repeat = 4;
        const wave = Math.sin(u * 10 * Math.PI * 2) * 0.5 + 0.5;
        const step = (v * 8) % 1;
        const edge = step < 0.12 ? -0.25 : 0;
        hv = Math.max(0, Math.min(1, wave * 0.55 + step * 0.35 + edge + 0.1));
        lum = 198 + hv * 52;
      } else if (kind === 'tatami') {
        normalStrength = 2.0;
        repeat = 4;
        const weave = Math.sin(v * 64 * Math.PI * 2) * 0.35 + Math.sin(u * 16 * Math.PI * 2) * 0.12;
        const n = fbm(u, v, 8) * 0.2;
        hv = 0.5 + weave * 0.35 + n;
        lum = 224 + weave * 22 + n * 20;
      } else if (kind === 'stone') {
        normalStrength = 3.0;
        repeat = 2;
        const n = fbm(u, v, 6);
        const cr = Math.abs(sampleSmooth(u, v, 14) - 0.5);
        hv = Math.max(0, Math.min(1, n * 0.78 + cr * 0.45));
        lum = 196 + hv * 56;
      } else if (kind === 'grass') {
        normalStrength = 2.2;
        repeat = 7;
        const n1 = fbm(u, v, 8);
        const blades = sampleSmooth(u * 2, v * 2, 20);
        hv = n1 * 0.55 + blades * 0.45;
        lum = 204 + hv * 50;
      } else if (kind === 'soil') {
        normalStrength = 2.6;
        repeat = 5;
        const n1 = fbm(u, v, 7);
        const pebble = sampleSmooth(u, v, 24);
        hv = n1 * 0.65 + pebble * 0.35;
        lum = 208 + hv * 44;
      } else if (kind === 'foliage') {
        normalStrength = 2.4;
        repeat = 3;
        const leaf = fbm(u, v, 10);
        const detail = sampleSmooth(u, v, 22);
        hv = leaf * 0.5 + detail * 0.5;
        lum = 202 + hv * 52;
      } else {
        // plaster / fabric
        normalStrength = 1.2;
        repeat = 3;
        const n = fbm(u, v, 9);
        hv = 0.45 + n * 0.3;
        lum = 232 + (n - 0.5) * 26;
      }

      h[y * S + x] = hv;
      const cVal = Math.max(120, Math.min(255, Math.round(lum)));
      const idx = (y * S + x) * 4;
      d[idx] = cVal;
      d[idx + 1] = cVal;
      d[idx + 2] = cVal;
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = 4;

  const normalMap = buildNormalMapFromHeight(h, S, normalStrength);
  normalMap.repeat.set(repeat, repeat);

  const pack = { map, normalMap };
  pbrPackCache.set(kind, pack);
  return pack;
}

// ==========================================
// カスタムGLSL リアル大気スカイドーム＆太陽/月＆瞬く星空
// ==========================================
function createSkyDome() {
  const uniforms = {
    uTopColor:     { value: new THREE.Color(0x3a82d6) },
    uMidColor:     { value: new THREE.Color(0x90cbf2) },
    uHorizonColor: { value: new THREE.Color(0xe6f2f8) },
    uSunDir:       { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
    uSunColor:     { value: new THREE.Color(0xfff4d6) },
    uStarAlpha:    { value: 0.0 },
    uTime:         { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uStarAlpha;
      uniform float uTime;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.88, h));

        // 太陽/月のハロー＆ディスク
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float glow = pow(sunDot, 12.0) * 0.42 + pow(sunDot, 180.0) * 0.85;
        float disk = smoothstep(0.9982, 0.9994, sunDot);
        col += uSunColor * (glow + disk * 1.15);

        // 夜空の瞬く星々
        if (uStarAlpha > 0.01 && dir.y > 0.06) {
          vec3 cell = floor(dir * 160.0);
          float rnd = hash31(cell);
          if (rnd > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.6 + rnd * 90.0);
            float star = smoothstep(0.06, 0.35, dir.y) * twinkle * uStarAlpha;
            col += vec3(0.95, 0.97, 1.0) * star * 1.3;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(58, 32, 20), mat);
  mesh.name = 'capipara_ultra_sky';
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

// ==========================================
// カスタムGLSL リアル水面シェーダー（波紋＋空フレネル反射＋キラキラ光沢）
// ==========================================
function createWaterShaderMaterial(isOnsen = true) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime:       { value: 0 },
      uDeepColor:  { value: new THREE.Color(isOnsen ? 0x3b9aa8 : 0x3486b0) },
      uShallowCol: { value: new THREE.Color(isOnsen ? 0x89dfe0 : 0x7fd0e8) },
      uSkyColor:   { value: new THREE.Color(0xcceaff) },
      uSunDir:     { value: new THREE.Vector3(0.4, 0.75, -0.5).normalize() },
      uSunColor:   { value: new THREE.Color(0xfff5db) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        float r = length(uv - 0.5);
        p.z += sin(r * 22.0 - uTime * 2.4) * 0.012 + cos((uv.x + uv.y) * 18.0 + uTime * 1.9) * 0.008;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowCol;
      uniform vec3 uSkyColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 c = vUv - 0.5;
        float dist = length(c) * 2.0;

        // 2層のさざ波から擬似法線を算出
        float w1 = sin(dist * 18.0 - uTime * 2.6) * 0.06;
        float w2 = cos((vWorldPos.x * 5.2 + vWorldPos.z * 4.7) + uTime * 2.1) * 0.05;
        float w3 = sin((vWorldPos.x * 8.1 - vWorldPos.z * 6.5) - uTime * 1.7) * 0.035;
        vec3 N = normalize(vec3(w1 + w2, 1.0, w2 - w3));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // フレネル反射（斜めから見るほど空を美しく映す）
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float spec = pow(max(dot(N, H), 0.0), 72.0) * 1.15;

        // 泡＆コースティクス風の柔らかな輝き
        float caustic = smoothstep(0.55, 0.95, sin(vWorldPos.x * 9.0 + uTime * 1.5) * cos(vWorldPos.z * 9.0 - uTime * 1.2) * 0.5 + 0.5);
        vec3 baseCol = mix(uDeepColor, uShallowCol, clamp(dist * 0.72 + caustic * 0.25, 0.0, 1.0));
        vec3 col = mix(baseCol, uSkyColor, clamp(fresnel * 0.62 + 0.14, 0.0, 0.78));
        col += uSunColor * spec;

        // 縁のほんのり白い湯気・泡リング
        float rimFoam = smoothstep(0.84, 0.98, dist) * 0.24;
        col = mix(col, vec3(0.95, 0.99, 1.0), rimFoam);

        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });
}

// ==========================================
// 風に揺れる立体3D草むら（InstancedMesh 1ドローコール・季節色連動）
// ==========================================
function createAnimatedGrassField(count, innerR, outerR, excludeCircles = []) {
  // 2枚クロスした草ブレード1株のジオメトリ
  const g1 = new THREE.PlaneGeometry(0.14, 0.28, 1, 2);
  g1.translate(0, 0.14, 0);
  const posAttr = g1.attributes.position;
  // 先端を少しすぼめて自然な草葉シルエットに
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y > 0.22) posAttr.setX(i, posAttr.getX(i) * 0.15);
    else if (y > 0.10) posAttr.setX(i, posAttr.getX(i) * 0.72);
  }
  g1.computeVertexNormals();

  const uniforms = {
    uTime: { value: 0 },
    uBaseColor: { value: new THREE.Color(0x4c8d3b) },
    uTipColor:  { value: new THREE.Color(0x9bd46b) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      varying float vH;
      varying float vSeed;
      void main() {
        vH = clamp(position.y / 0.28, 0.0, 1.0);
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = fract(sin(dot(worldBase.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 p = position;
        float sway = sin(uTime * 1.9 + worldBase.x * 0.9 + worldBase.z * 0.7 + vSeed * 6.28) * 0.075 * vH * vH;
        p.x += sway;
        p.z += sway * 0.5;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      varying float vH;
      varying float vSeed;
      void main() {
        vec3 col = mix(uBaseColor, uTipColor, smoothstep(0.0, 1.0, vH));
        col *= (0.86 + vSeed * 0.26);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(g1, mat, count);
  mesh.name = 'capipara_ultra_grass';
  const dummy = new THREE.Object3D();
  const rand = mulberry32(4242);
  let placed = 0;

  for (let tries = 0; tries < count * 4 && placed < count; tries++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand() * (outerR * outerR - innerR * innerR) + innerR * innerR);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;

    let blocked = false;
    for (const ex of excludeCircles) {
      if (Math.hypot(x - ex.x, z - ex.z) < ex.r) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    dummy.position.set(x, 0.0, z);
    dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI, (rand() - 0.5) * 0.22);
    const sc = 0.72 + rand() * 0.75;
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed++, dummy.matrix);
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  return { mesh, uniforms };
}

class UltraGraphicsEngine {
  constructor({ scene, renderer, homeWorld, cafeWorld, parkWorld }) {
    this.scene = scene;
    this.renderer = renderer || null;
    this.homeWorld = homeWorld;
    this.cafeWorld = cafeWorld;
    this.parkWorld = parkWorld;

    this.time = 0;
    this.lastTickMs = performance.now();
    this.lastHourBucket = -99;
    this.lastSeason = null;
    this.waterMaterials = [];
    this.grassFields = [];
    this.upgradedGroups = new WeakSet();

    // 1. レンダラーを映画級トーンマッピング＆ソフトシャドウへ最適化
    if (this.renderer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (typeof this.renderer.setPixelRatio === 'function') {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      }
      this._buildDynamicIBL();
    }

    // 2. リアルタイム360°大気スカイドーム＋遠景フォグ追加
    if (this.scene) {
      this.sky = createSkyDome();
      this.scene.add(this.sky.mesh);
      this.scene.fog = new THREE.FogExp2(0xdcebf4, 0.0155);
      // lighting.js の setHex() 互換のため THREE.Color を維持（スカイドームがその手前に描画される）
      if (!this.scene.background || !this.scene.background.isColor) {
        this.scene.background = new THREE.Color(0xdeedf5);
      }

      // 既存ライトの影解像度を2048px＆自然バイアスへ強化
      this.scene.traverse((obj) => {
        if (obj.isDirectionalLight && obj.castShadow) {
          obj.shadow.mapSize.set(2048, 2048);
          obj.shadow.bias = -0.0004;
          obj.shadow.normalBias = 0.025;
          if (obj.shadow.map) {
            obj.shadow.map.dispose();
            obj.shadow.map = null;
          }
        }
      });
    }

    // 3. おうちの庭＆公園に風揺れ立体3D草むらを追加
    if (this.homeWorld?.group) {
      const homeGrass = createAnimatedGrassField(1100, 3.65, 8.2, [
        { x: 0, z: -5.2, r: 4.3 },    // おうち本体＆縁側
        { x: -2.15, z: -0.65, r: 2.0 }, // 温泉
      ]);
      this.homeWorld.group.add(homeGrass.mesh);
      this.grassFields.push(homeGrass);
    }

    if (this.parkWorld?.group) {
      const parkGrass = createAnimatedGrassField(900, 4.2, 10.6, [
        { x: 6.3, z: 2.5, r: 2.3 },   // 公園の池
        { x: -6.4, z: -4.0, r: 2.2 }, // あずまや
        { x: 6.8, z: -4.8, r: 1.8 },  // 風車
      ]);
      this.parkWorld.group.add(parkGrass.mesh);
      this.grassFields.push(parkGrass);
    }

    // 4. 全ワールドの既存メッシュをPBRノーマルマップ＆GLSL水面へ自動アップグレード
    this.upgradeGroup(this.homeWorld?.group);
    this.upgradeGroup(this.cafeWorld?.group);
    this.upgradeGroup(this.parkWorld?.group);
  }

  /**
   * リアルタイム簡易IBL（環境反射マップ）を生成して scene.environment に設定
   * → 瞳・水面・瓦・木・金属・ガラスに一気に生きた立体感と環境光反射が宿る！
   */
  _buildDynamicIBL() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skySphere = new THREE.Mesh(
        new THREE.SphereGeometry(20, 24, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: `
            varying vec3 vP;
            void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
          `,
          fragmentShader: `
            varying vec3 vP;
            void main() {
              float y = vP.y;
              vec3 sky = mix(vec3(0.95, 0.94, 0.90), vec3(0.42, 0.72, 0.98), smoothstep(0.0, 0.7, max(y, 0.0)));
              vec3 gnd = mix(vec3(0.55, 0.50, 0.42), vec3(0.28, 0.34, 0.24), smoothstep(0.0, 0.6, max(-y, 0.0)));
              vec3 col = y >= 0.0 ? sky : gnd;
              float sun = pow(max(dot(vP, normalize(vec3(0.45, 0.65, 0.4))), 0.0), 18.0);
              col += vec3(1.0, 0.94, 0.80) * sun * 1.4;
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        })
      );
      envScene.add(skySphere);
      const rt = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = rt.texture;
      pmrem.dispose();
    } catch (e) {
      console.warn('[UltraGraphics] IBL生成スキップ:', e);
    }
  }

  /**
   * グループ内の全メッシュを自動解析してリアルPBRノーマルマップ＆GLSL水面へアップグレード
   */
  upgradeGroup(group) {
    if (!group || this.upgradedGroups.has(group)) return;
    this.upgradedGroups.add(group);

    const tmpHsl = { h: 0, s: 0, l: 0 };

    group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (obj.userData?.capyId || obj.userData?._ultraDone) return;
      // カピバラ本体・スカイドーム・草むら・すでにカスタムテクスチャ持ちは保護
      let cur = obj;
      while (cur && cur !== group) {
        if (cur.userData?.capyId || cur.name === 'capipara_ultra_sky' || cur.name === 'capipara_ultra_grass') return;
        cur = cur.parent;
      }

      const mat = obj.material;
      if (Array.isArray(mat) || !mat.isMeshStandardMaterial) return;
      if (mat.map && !mat.userData?._allowPbr) return; // 看板・黒板・暖簾など専用画像テクスチャは維持

      mat.color.getHSL(tmpHsl);
      const gType = obj.geometry?.type || '';

      // 1. 水面（温泉＆池の半透明シアン円）をカスタムGLSL水面シェーダーへ昇格！
      if (mat.transparent && mat.opacity > 0.65 && tmpHsl.h >= 0.46 && tmpHsl.h <= 0.60 && gType === 'CircleGeometry') {
        const wMat = createWaterShaderMaterial(true);
        obj.material = wMat;
        obj.userData._ultraDone = true;
        this.waterMaterials.push(wMat);
        return;
      }

      // 透明ガラスや発光ランプは環境反射だけ強化
      if (mat.transparent || (mat.emissiveIntensity && mat.emissiveIntensity > 0.15)) {
        mat.envMapIntensity = 1.25;
        obj.userData._ultraDone = true;
        return;
      }

      // 2. 色＆形状から最適なリアルPBR素材を自動判定
      let kind = 'plaster';
      let rough = mat.roughness;
      let nScale = 0.72;

      if (tmpHsl.h >= 0.18 && tmpHsl.h <= 0.44 && tmpHsl.s > 0.18) {
        const isGround = gType === 'CylinderGeometry' && (obj.geometry.parameters?.radiusTop || 0) > 4;
        kind = isGround ? 'grass' : 'foliage';
        rough = isGround ? 0.94 : 0.86;
        nScale = isGround ? 0.85 : 0.75;
      } else if (tmpHsl.h >= 0.14 && tmpHsl.h <= 0.22 && tmpHsl.l > 0.55) {
        kind = 'tatami';
        rough = 0.90;
      } else if (tmpHsl.h >= 0.01 && tmpHsl.h <= 0.06 && tmpHsl.s > 0.25 && tmpHsl.l > 0.35 && tmpHsl.l < 0.62) {
        kind = 'brick';
        rough = 0.88;
        nScale = 0.95;
      } else if (tmpHsl.h >= 0.05 && tmpHsl.h <= 0.13 && tmpHsl.s > 0.20) {
        const isYard = gType === 'CircleGeometry' && (obj.geometry.parameters?.radius || 0) > 2.2;
        kind = isYard ? 'soil' : 'wood';
        rough = isYard ? 0.95 : 0.78;
        nScale = isYard ? 0.85 : 0.65;
      } else if (tmpHsl.h >= 0.54 && tmpHsl.h <= 0.66 && tmpHsl.l < 0.52) {
        kind = 'roof_tile';
        rough = 0.74;
        nScale = 1.0;
      } else if (tmpHsl.s < 0.14 && tmpHsl.l > 0.32 && tmpHsl.l < 0.75) {
        kind = 'stone';
        rough = 0.90;
        nScale = 0.92;
      } else {
        kind = 'plaster';
        rough = 0.90;
        nScale = 0.45;
      }

      const pack = getPBRSurfacePack(kind);
      // 共有マテリアル汚染を避けるためクローンしてからPBRマップを付与
      const cloned = mat.clone();
      cloned.map = pack.map;
      cloned.normalMap = pack.normalMap;
      cloned.normalScale = new THREE.Vector2(nScale, nScale);
      cloned.bumpMap = null;
      cloned.roughness = rough;
      cloned.envMapIntensity = kind === 'roof_tile' ? 1.15 : kind === 'wood' ? 0.9 : 0.68;
      cloned.needsUpdate = true;

      obj.material = cloned;
      obj.userData._ultraDone = true;
    });
  }

  _updateSkyAndAtmosphere(hour) {
    if (!this.sky) return;
    const u = this.sky.uniforms;

    // 時間帯のキーフレーム（朝・昼・夕方・夜）を滑らかに補間
    let top, mid, hor, sunCol, fogCol, starA, sunEl, sunAz;
    if (hour >= 5 && hour < 8.5) {
      const t = (hour - 5) / 3.5;
      top = new THREE.Color(0x2d4a7c).lerp(new THREE.Color(0x3b86db), t);
      mid = new THREE.Color(0xef9c82).lerp(new THREE.Color(0x95cef5), t);
      hor = new THREE.Color(0xffd2a8).lerp(new THREE.Color(0xe6f3fa), t);
      sunCol = new THREE.Color(0xffba78).lerp(new THREE.Color(0xfff5dc), t);
      fogCol = hor.clone();
      starA = Math.max(0, 1 - t * 2.2);
      sunEl = 0.12 + t * 0.55;
      sunAz = -1.2 + t * 0.8;
    } else if (hour >= 8.5 && hour < 16.0) {
      top = new THREE.Color(0x2f7dd4);
      mid = new THREE.Color(0x88c9f2);
      hor = new THREE.Color(0xe6f2f8);
      sunCol = new THREE.Color(0xfff8e6);
      fogCol = new THREE.Color(0xdeedf5);
      starA = 0.0;
      const t = (hour - 8.5) / 7.5;
      sunEl = 0.68 + Math.sin(t * Math.PI) * 0.45;
      sunAz = -0.4 + t * 1.4;
    } else if (hour >= 16.0 && hour < 19.2) {
      const t = (hour - 16.0) / 3.2;
      top = new THREE.Color(0x2f7dd4).lerp(new THREE.Color(0x162244), t);
      mid = new THREE.Color(0xf29f6d).lerp(new THREE.Color(0x2d3a64), t);
      hor = new THREE.Color(0xffb878).lerp(new THREE.Color(0x4b425c), t);
      sunCol = new THREE.Color(0xff9c52).lerp(new THREE.Color(0xdbe8ff), t);
      fogCol = hor.clone();
      starA = Math.max(0, (t - 0.55) / 0.45);
      sunEl = Math.max(0.06, 0.55 * (1 - t));
      sunAz = 1.0 + t * 0.6;
    } else {
      top = new THREE.Color(0x0b142c);
      mid = new THREE.Color(0x17274a);
      hor = new THREE.Color(0x27385c);
      sunCol = new THREE.Color(0xdde9ff); // 優しい月明かり
      fogCol = new THREE.Color(0x1d2d4e);
      starA = 1.0;
      sunEl = 0.62;
      sunAz = 0.6;
    }

    // 冬の昼間だけわずかに澄んだ雪空トーンへ寄せる
    const season = window.__capiparaSeason?.activeSeason || 'winter';
    if (season === 'winter' && starA < 0.3) {
      hor.lerp(new THREE.Color(0xebf2f7), 0.38);
      fogCol.lerp(new THREE.Color(0xe6eff5), 0.42);
    }

    u.uTopColor.value.copy(top);
    u.uMidColor.value.copy(mid);
    u.uHorizonColor.value.copy(hor);
    u.uSunColor.value.copy(sunCol);
    u.uStarAlpha.value = starA;
    u.uSunDir.value.set(Math.cos(sunAz) * Math.cos(sunEl), Math.sin(sunEl), -Math.sin(sunAz) * Math.cos(sunEl)).normalize();

    if (this.scene?.fog?.color) {
      this.scene.fog.color.copy(fogCol);
    }
    if (this.scene?.background?.isColor) {
      this.scene.background.copy(hor);
    }
    const cam = window.__capiparaCamera;
    if (cam && cam.far < 180) {
      cam.far = 220;
      cam.updateProjectionMatrix();
    }

    // 全水面シェーダーへ空と太陽の色を同期
    for (const wm of this.waterMaterials) {
      wm.uniforms.uSkyColor.value.copy(mid);
      wm.uniforms.uSunDir.value.copy(u.uSunDir.value);
      wm.uniforms.uSunColor.value.copy(sunCol);
    }
  }

  _updateGrassSeason(season) {
    const pal = {
      spring: { base: 0x5c9b46, tip: 0xb2e37d },
      summer: { base: 0x3b7d31, tip: 0x7ec956 },
      autumn: { base: 0x916e32, tip: 0xdba94c },
      winter: { base: 0x7c9888, tip: 0xdbe8ef },
    }[season] || { base: 0x4c8d3b, tip: 0x9bd46b };

    for (const gf of this.grassFields) {
      gf.uniforms.uBaseColor.value.setHex(pal.base);
      gf.uniforms.uTipColor.value.setHex(pal.tip);
    }
  }

  tick() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTickMs) / 1000);
    if (dt < 0.004) return;
    this.lastTickMs = now;
    this.time += dt;

    if (this.sky) {
      this.sky.uniforms.uTime.value = this.time;
    }
    for (const wm of this.waterMaterials) {
      wm.uniforms.uTime.value = this.time;
    }
    for (const gf of this.grassFields) {
      gf.uniforms.uTime.value = this.time;
    }

    // 季節や時間変化に連動
    const hour = typeof window.__capiparaHour === 'number' ? window.__capiparaHour : new Date().getHours();
    const season = window.__capiparaSeason?.activeSeason || 'winter';
    const hourBucket = Math.round(hour * 10);
    if (hourBucket !== this.lastHourBucket || season !== this.lastSeason) {
      this.lastHourBucket = hourBucket;
      this.lastSeason = season;
      this._updateSkyAndAtmosphere(hour);
      this._updateGrassSeason(season);
    }

    // フレンド訪問中や模様替え後の新規オブジェクトも自動PBRアップグレード
    if (window.__capiparaVisit?.active && window.__capiparaVisit.group) {
      this.upgradeGroup(window.__capiparaVisit.group);
    }
    // 家具ノードの入れ替え（模様替え）にも対応
    const hNodes = this.homeWorld?.furnitureNodes;
    if (hNodes) {
      const vals = hNodes instanceof Map ? hNodes.values() : Object.values(hNodes);
      for (const n of vals) {
        const grp = n?.group || n;
        if (grp?.isObject3D && !this.upgradedGroups.has(grp)) {
          this.upgradeGroup(grp);
        }
      }
    }
  }
}

export function initUltraGraphics(deps) {
  return new UltraGraphicsEngine(deps);
}
