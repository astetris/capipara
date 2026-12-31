import * as THREE from 'three';

const LS_SEASON_PREF = 'capipara_season_pref';

export const SEASON_META = {
  spring: {
    id: 'spring',
    icon: '🌸',
    label: '春',
    grassTint: new THREE.Color(0x98cf72),
    bushTint: new THREE.Color(0xf6b5c8),
    groundTint: new THREE.Color(0xe6d3b3),
    particleColor: 0xffb7cc,
    particleSize: 0.24,
    fallSpeed: 0.42,
    swayAmp: 0.85,
  },
  summer: {
    id: 'summer',
    icon: '🌻',
    label: '夏',
    grassTint: new THREE.Color(0x5eb848),
    bushTint: new THREE.Color(0x4a9e42),
    groundTint: new THREE.Color(0xdec08d),
    particleColor: 0xfff08a,
    particleSize: 0.20,
    fallSpeed: -0.18, // 陽だまり・光の粒はふわっと上昇
    swayAmp: 0.55,
  },
  autumn: {
    id: 'autumn',
    icon: '🍁',
    label: '秋',
    grassTint: new THREE.Color(0xc59a4a),
    bushTint: new THREE.Color(0xd96838),
    groundTint: new THREE.Color(0xd8b482),
    particleColor: 0xe86c36,
    particleSize: 0.26,
    fallSpeed: 0.48,
    swayAmp: 1.05,
  },
  winter: {
    id: 'winter',
    icon: '❄️',
    label: '冬',
    grassTint: new THREE.Color(0xdce8f0),
    bushTint: new THREE.Color(0xcfe0eb),
    groundTint: new THREE.Color(0xe8eff4),
    particleColor: 0xffffff,
    particleSize: 0.22,
    fallSpeed: 0.52,
    swayAmp: 0.65,
  },
};

function detectRealSeason() {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

function makeParticleSprite(kind) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  if (kind === 'spring') {
    // 桜の花びら
    ctx.fillStyle = '#ffd1e0';
    ctx.beginPath();
    ctx.ellipse(32, 32, 18, 11, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9ebb';
    ctx.beginPath();
    ctx.ellipse(29, 32, 8, 5, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'autumn') {
    // 紅葉の葉
    ctx.fillStyle = '#e8682e';
    ctx.beginPath();
    ctx.ellipse(32, 32, 19, 10, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5b041';
    ctx.beginPath();
    ctx.ellipse(34, 30, 10, 5, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'winter') {
    // ふんわり雪の結晶
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 26);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(235,246,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 夏の陽だまりキラキラ
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 24);
    g.addColorStop(0, 'rgba(255,252,200,0.95)');
    g.addColorStop(0.5, 'rgba(255,235,120,0.55)');
    g.addColorStop(1, 'rgba(255,235,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMat(hex, rough = 0.88) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0.0 });
}

function buildSeasonalProps(season) {
  const g = new THREE.Group();
  g.name = 'capipara_season_props';

  const spots = [
    { x: -4.9, z: -1.8, s: 1.00 },
    { x:  4.9, z: -1.8, s: 1.04 },
    { x: -4.8, z:  2.0, s: 0.92 },
    { x:  4.8, z:  2.0, s: 0.96 },
  ];

  if (season === 'spring') {
    const trunkMat = makeMat(0x6e4a33);
    const crownMats = [makeMat(0xffc2d4), makeMat(0xffd6e4), makeMat(0xf7a8c2)];
    spots.forEach((p, i) => {
      const tree = new THREE.Group();
      tree.position.set(p.x, 0, p.z);
      tree.scale.setScalar(p.s);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 1.5, 10), trunkMat);
      trunk.position.y = 0.75;
      trunk.castShadow = true;
      tree.add(trunk);
      const offsets = [[0, 1.75, 0, 0.85], [-0.48, 1.52, 0.22, 0.60], [0.46, 1.58, -0.2, 0.62]];
      offsets.forEach(([ox, oy, oz, rad], j) => {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), crownMats[(i + j) % 3]);
        blob.scale.set(1.1, 0.82, 1.05);
        blob.position.set(ox, oy, oz);
        blob.castShadow = true;
        tree.add(blob);
      });
      g.add(tree);
    });
  } else if (season === 'summer') {
    const stemMat = makeMat(0x4f9440);
    const petalMat = makeMat(0xf8c628, 0.65);
    const centerMat = makeMat(0x5c361a, 0.9);
    const flowerSpots = [
      [-3.8, -2.5], [-4.3, -1.5], [-3.9, 1.9], [3.9, -2.4],
      [4.4, -1.2], [4.0, 1.8], [-1.6, -4.1], [1.8, -4.0],
    ];
    flowerSpots.forEach(([fx, fz], i) => {
      const fl = new THREE.Group();
      fl.position.set(fx, 0, fz);
      fl.rotation.y = Math.atan2(-fx, -fz);
      const h = 0.85 + (i % 3) * 0.18;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, h, 8), stemMat);
      stem.position.y = h * 0.5;
      fl.add(stem);
      const head = new THREE.Group();
      head.position.set(0, h, 0.03);
      const center = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 14), centerMat);
      center.rotation.x = Math.PI / 2;
      head.add(center);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), petalMat);
        pet.scale.set(0.65, 1.45, 0.35);
        pet.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, -0.01);
        pet.rotation.z = a - Math.PI / 2;
        head.add(pet);
      }
      fl.add(head);
      g.add(fl);
    });
  } else if (season === 'autumn') {
    const trunkMat = makeMat(0x5e3d28);
    const leafMats = [makeMat(0xd94f2b), makeMat(0xe8832a), makeMat(0xf0b432)];
    spots.forEach((p, i) => {
      const tree = new THREE.Group();
      tree.position.set(p.x, 0, p.z);
      tree.scale.setScalar(p.s);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 1.5, 10), trunkMat);
      trunk.position.y = 0.75;
      trunk.castShadow = true;
      tree.add(trunk);
      const offsets = [[0, 1.75, 0, 0.84], [-0.46, 1.52, 0.24, 0.58], [0.46, 1.56, -0.2, 0.60]];
      offsets.forEach(([ox, oy, oz, rad], j) => {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), leafMats[(i + j) % 3]);
        blob.scale.set(1.08, 0.85, 1.05);
        blob.position.set(ox, oy, oz);
        blob.castShadow = true;
        tree.add(blob);
      });
      g.add(tree);
    });
  } else if (season === 'winter') {
    const snowMat = makeMat(0xf5f9fc, 0.92);
    const pineMat = makeMat(0x3f6b56, 0.9);
    const eyeMat = makeMat(0x2a1a10, 0.4);
    const yuzuMat = makeMat(0xf6b225, 0.55);

    // 雪かぶりモミの木 3本
    [spots[0], spots[1], spots[2], spots[3]].forEach((p) => {
      const pine = new THREE.Group();
      pine.position.set(p.x, 0, p.z);
      pine.scale.setScalar(p.s);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.7, 8), makeMat(0x5b3d28));
      tr.position.y = 0.35;
      pine.add(tr);
      [0.9, 1.45, 1.95].forEach((py, idx) => {
        const rad = 0.78 - idx * 0.19;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 0.82, 12), pineMat);
        cone.position.y = py;
        cone.castShadow = true;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.74, 0.38, 12), snowMat);
        cap.position.y = py + 0.24;
        pine.add(cone, cap);
      });
      g.add(pine);
    });

    // ゆず乗せミニ雪だるま 2体！
    [
      { x: -3.5, z: 1.5, ry: 0.9 },
      { x:  3.6, z: 1.2, ry: -0.9 },
    ].forEach((sp) => {
      const sm = new THREE.Group();
      sm.position.set(sp.x, 0, sp.z);
      sm.rotation.y = sp.ry;
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), snowMat);
      b1.position.y = 0.34;
      b1.castShadow = true;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), snowMat);
      b2.position.y = 0.82;
      b2.castShadow = true;
      // 目
      [-0.08, 0.08].forEach((ex) => {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
        e.position.set(ex, 0.86, 0.24);
        sm.add(e);
      });
      // 頭上のミニゆず
      const yz = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), yuzuMat);
      yz.scale.set(1.06, 0.92, 1.06);
      yz.position.y = 1.15;
      sm.add(b1, b2, yz);
      g.add(sm);
    });
  }

  return g;
}

class SeasonSystem {
  constructor(scene) {
    this.scene = scene;
    this.pref = localStorage.getItem(LS_SEASON_PREF) || 'auto';
    this.activeSeason = null;
    this.propsGroup = null;
    this.time = 0;

    // 舞い散る季節パーティクル（1ドローコールの軽量Points）
    this.count = 72;
    this.pSeeds = [];
    const positions = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      const x = (Math.random() - 0.5) * 13;
      const y = 0.5 + Math.random() * 6.5;
      const z = (Math.random() - 0.5) * 13;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.pSeeds.push({
        baseX: x,
        baseZ: z,
        phase: Math.random() * Math.PI * 2,
        spd: 0.75 + Math.random() * 0.6,
      });
    }
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.pMat = new THREE.PointsMaterial({
      size: 0.24,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      alphaTest: 0.05,
    });
    this.points = new THREE.Points(this.pGeo, this.pMat);
    this.points.frustumCulled = false;
    if (this.scene) this.scene.add(this.points);

    this.spriteCache = {};
    this.tintedGroups = new WeakSet();
    this._refreshSeason(true);
    this._syncButtonUI();
  }

  getResolvedSeason() {
    if (this.pref && this.pref !== 'auto' && SEASON_META[this.pref]) {
      return this.pref;
    }
    const st = window.__capiparaStore?.getState?.();
    const adminSeason =
      window.__capiparaAdminSeason ||
      st?.globalConfig?.seasonEvent ||
      st?.serverConfig?.seasonEvent ||
      st?.config?.seasonEvent ||
      'auto';
    if (adminSeason && adminSeason !== 'auto' && SEASON_META[adminSeason]) {
      return adminSeason;
    }
    return detectRealSeason();
  }

  setPreference(pref) {
    this.pref = pref || 'auto';
    try { localStorage.setItem(LS_SEASON_PREF, this.pref); } catch {}
    this._refreshSeason(true);
    this._syncButtonUI();
    return this.getResolvedSeason();
  }

  cycleSeason() {
    const order = ['auto', 'spring', 'summer', 'autumn', 'winter'];
    const idx = order.indexOf(this.pref);
    const next = order[(idx + 1) % order.length];
    const resolved = this.setPreference(next);
    const meta = SEASON_META[resolved];
    return {
      pref: next,
      season: resolved,
      label: next === 'auto' ? `自動（いまは${meta.icon}${meta.label}）` : `${meta.icon} ${meta.label}の景色`,
    };
  }

  _syncButtonUI() {
    const btn = document.getElementById('btn-season-toggle');
    if (!btn) return;
    const meta = SEASON_META[this.getResolvedSeason()] || SEASON_META.winter;
    btn.textContent = meta.icon;
    btn.title = this.pref === 'auto'
      ? `季節: 自動(${meta.label}) / タップで切替`
      : `季節: ${meta.label} / タップで切替`;
  }

  _refreshSeason(force = false) {
    const resolved = this.getResolvedSeason();
    if (!force && resolved === this.activeSeason) return;
    this.activeSeason = resolved;
    const meta = SEASON_META[resolved] || SEASON_META.winter;

    // 季節3Dオブジェ（桜・ひまわり・紅葉・雪だるま）差し替え
    if (this.propsGroup && this.scene) {
      this.scene.remove(this.propsGroup);
    }
    this.propsGroup = buildSeasonalProps(resolved);
    if (this.scene) this.scene.add(this.propsGroup);

    // パーティクル見た目更新
    if (!this.spriteCache[resolved]) {
      this.spriteCache[resolved] = makeParticleSprite(resolved);
    }
    this.pMat.map = this.spriteCache[resolved];
    this.pMat.color.setHex(meta.particleColor);
    this.pMat.size = meta.particleSize;
    this.pMat.needsUpdate = true;

    this._syncButtonUI();
  }

  _applyTintToWorldGroup(worldGroup, furnitureNodes) {
    if (!worldGroup) return;
    const meta = SEASON_META[this.activeSeason] || SEASON_META.winter;
    const furnitureSet = new Set();
    if (furnitureNodes && typeof furnitureNodes === 'object') {
      const vals = furnitureNodes instanceof Map ? furnitureNodes.values() : Object.values(furnitureNodes);
      for (const n of vals) {
        if (n?.group) furnitureSet.add(n.group);
        else if (n?.isObject3D) furnitureSet.add(n);
      }
    }

    const isExcluded = (obj) => {
      let cur = obj;
      while (cur && cur !== worldGroup) {
        if (cur.userData?.capyId || furnitureSet.has(cur) || (cur.name === 'capipara_season_props' || cur.name?.startsWith('capipara_decor'))) return true;
        cur = cur.parent;
      }
      return false;
    };

    const tmpHsl = { h: 0, s: 0, l: 0 };
    worldGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.material || !obj.material.color) return;
      if (isExcluded(obj)) return;
      if (!obj.userData._seasonOrigColor) {
        obj.userData._seasonOrigColor = obj.material.color.clone();
      }
      const orig = obj.userData._seasonOrigColor;
      orig.getHSL(tmpHsl);

      // 緑系の芝生・茂み（Hue 0.18〜0.46）を季節色へ自然にブレンド
      if (tmpHsl.h >= 0.18 && tmpHsl.h <= 0.46 && tmpHsl.s > 0.18) {
        const isBush = obj.geometry?.type === 'SphereGeometry' || obj.geometry?.type === 'DodecahedronGeometry';
        const target = isBush ? meta.bushTint : meta.grassTint;
        const blend = this.activeSeason === 'winter' ? 0.72 : 0.58;
        obj.material.color.copy(orig).lerp(target, blend);
      } else if (tmpHsl.h >= 0.06 && tmpHsl.h <= 0.16 && tmpHsl.l > 0.48 && obj.receiveShadow) {
        // 中央の明るい土広場（冬だけうっすら雪化粧）
        const blend = this.activeSeason === 'winter' ? 0.48 : 0.14;
        obj.material.color.copy(orig).lerp(meta.groundTint, blend);
      }
    });
  }

  update(dt, worldGroup = null, furnitureNodes = null, showProps = true) {
    this.time += dt;
    const prev = this.activeSeason;
    this._refreshSeason(false);

    if (this.propsGroup) {
      this.propsGroup.visible = !!showProps;
    }
    this.points.visible = true;

    if (worldGroup && (prev !== this.activeSeason || !this.tintedGroups.has(worldGroup))) {
      this._applyTintToWorldGroup(worldGroup, furnitureNodes);
      this.tintedGroups.add(worldGroup);
    }

    // 季節パーティクルの優雅な落下・揺らぎ
    const meta = SEASON_META[this.activeSeason] || SEASON_META.winter;
    const pos = this.pGeo.attributes.position;
    for (let i = 0; i < this.count; i++) {
      const sd = this.pSeeds[i];
      let y = pos.getY(i) - meta.fallSpeed * sd.spd * dt;
      if (meta.fallSpeed >= 0 && y < 0.15) y = 6.2 + Math.random() * 1.4;
      if (meta.fallSpeed < 0 && y > 6.8) y = 0.4 + Math.random() * 1.0;
      const x = sd.baseX + Math.sin(this.time * 0.9 * sd.spd + sd.phase) * meta.swayAmp;
      const z = sd.baseZ + Math.cos(this.time * 0.7 * sd.spd + sd.phase) * meta.swayAmp * 0.7;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  forceRetint() {
    this.tintedGroups = new WeakSet();
  }
}

export function initSeasonSystem({ scene }) {
  const sys = new SeasonSystem(scene);
  document.getElementById('btn-season-toggle')?.addEventListener('click', () => {
    const info = sys.cycleSeason();
    sys.forceRetint();
    window.__capiparaSound?.playPop?.();
    window.__capiparaShowToast?.(`季節の景色：${info.label}`);
  });
  return sys;
}
