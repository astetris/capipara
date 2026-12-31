import * as THREE from 'three';

const SEASON_PALETTE = {
  spring: {
    mountainNear: 0x7ea67a,
    mountainFar:  0xa3b7c6,
    treeColors:   [0xffbed2, 0xffd5e3, 0xf4a4bf],
    snowRoof:     false,
  },
  summer: {
    mountainNear: 0x4f8e56,
    mountainFar:  0x6b9fb5,
    treeColors:   [0x4c9e44, 0x5fb552, 0x3f8a3c],
    snowRoof:     false,
  },
  autumn: {
    mountainNear: 0xa86f46,
    mountainFar:  0x8c7f99,
    treeColors:   [0xd9522e, 0xe8892c, 0xf2ba38],
    snowRoof:     false,
  },
  winter: {
    mountainNear: 0xaabcc9,
    mountainFar:  0xc5d4e2,
    treeColors:   [0xdce8f0, 0xebf3f8, 0x4b705c],
    snowRoof:     true,
  },
};

function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.88,
    metalness: opts.metalness ?? 0.0,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
  });
}

function createClouds(radiusMin, radiusMax, heightMin, heightMax, count = 11) {
  const g = new THREE.Group();
  const mat = stdMat(0xffffff, { roughness: 0.96, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const cg = new THREE.Group();
    const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
    const rad = radiusMin + ((i * 37) % 100) / 100 * (radiusMax - radiusMin);
    const y = heightMin + ((i * 53) % 100) / 100 * (heightMax - heightMin);
    cg.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    const sc = 0.85 + (i % 4) * 0.25;
    cg.scale.setScalar(sc);

    const puffs = [[0, 0, 0, 1.3], [-1.05, -0.15, 0.1, 0.92], [1.1, -0.18, -0.1, 0.95], [0.25, 0.35, 0.15, 0.85]];
    for (const [px, py, pz, r] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
      m.scale.set(1.2, 0.68, 0.88);
      m.position.set(px, py, pz);
      cg.add(m);
    }
    g.add(cg);
    clouds.push({ group: cg, ang, rad, y, speed: 0.012 + (i % 3) * 0.005 });
  }
  return { group: g, clouds, mat };
}

function createDistantMountains(nearRad, farRad, nearMat, farMat) {
  const g = new THREE.Group();
  // 近景の山並み
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + 0.15;
    const r = nearRad + (i % 3) * 1.8;
    const h = 4.2 + (i % 4) * 1.5;
    const w = 5.4 + (i % 3) * 1.4;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7), nearMat);
    hill.position.set(Math.cos(ang) * r, h * 0.38 - 0.6, Math.sin(ang) * r);
    hill.scale.set(1.25, 0.88, 1.0);
    hill.rotation.y = ang;
    g.add(hill);
  }
  // 遠景の高い山脈
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const r = farRad + (i % 2) * 2.5;
    const h = 7.4 + (i % 5) * 1.8;
    const w = 7.8 + (i % 3) * 1.6;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(w, h, 6), farMat);
    peak.position.set(Math.cos(ang) * r, h * 0.42 - 0.8, Math.sin(ang) * r);
    peak.scale.set(1.3, 0.95, 1.0);
    peak.rotation.y = ang;
    g.add(peak);
  }
  return g;
}

function makeSimpleTree(crownMat, trunkMat, height = 1.6) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, height * 0.55, 8), trunkMat);
  trunk.position.y = height * 0.275;
  trunk.castShadow = true;
  t.add(trunk);

  const offsets = [[0, height * 0.72, 0, 0.72], [-0.38, height * 0.58, 0.18, 0.50], [0.36, height * 0.60, -0.15, 0.52]];
  for (const [ox, oy, oz, rad] of offsets) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), crownMat);
    b.scale.set(1.08, 0.84, 1.04);
    b.position.set(ox, oy, oz);
    b.castShadow = true;
    t.add(b);
  }
  return t;
}

function makeChalkboardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2c3c33';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#d8b482';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 150);
  ctx.fillStyle = '#fff5df';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAPY CAFE', 128, 42);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#ffd97d';
  ctx.fillText('Yuzu Latte  ... 380', 128, 82);
  ctx.fillStyle = '#cdeac0';
  ctx.fillText('Matcha Cake ... 420', 128, 114);
  ctx.fillStyle = '#ffd0d0';
  ctx.fillText('Onsen Blend ... 350', 128, 142);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeParkSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7b502e';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#f3d8ae';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = '#fff8eb';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAPYBARA PARK', 128, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNorenTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4f6d8a';
  ctx.fillRect(0, 0, 256, 128);
  // 3枚暖簾のスリット
  ctx.fillStyle = '#2d4054';
  ctx.fillRect(83, 28, 5, 100);
  ctx.fillRect(168, 28, 5, 100);
  // ゆずモチーフの丸紋
  ctx.fillStyle = '#f7be38';
  ctx.beginPath();
  ctx.arc(128, 66, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6eb85a';
  ctx.beginPath();
  ctx.ellipse(142, 44, 12, 5, -0.45, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ==========================================
// 1. 🏠 おうち建築（和モダンハウス＋縁側＋窓の中の室内＋竹垣＋里山遠景）
// ==========================================
function buildHomeArchitecture() {
  const root = new THREE.Group();
  root.name = 'capipara_decor_home';

  const woodDark = stdMat(0x6e472b, { roughness: 0.86 });
  const woodWarm = stdMat(0xb67e4c, { roughness: 0.82 });
  const plaster = stdMat(0xf7efe0, { roughness: 0.92 });
  const roofTile = stdMat(0x5b6572, { roughness: 0.82 });
  const snowMat = stdMat(0xf6fafd, { roughness: 0.94 });
  const tatamiMat = stdMat(0xc5c98a, { roughness: 0.92 });
  const glassMat = stdMat(0xd9eff7, { roughness: 0.14, transparent: true, opacity: 0.34 });
  const innerGlowMat = stdMat(0xfff1cf, { emissive: 0xffb85c, emissiveIntensity: 0.25, roughness: 0.9 });
  const lanternMat = stdMat(0xffe7b3, { emissive: 0xffa83e, emissiveIntensity: 0.35, roughness: 0.5 });
  const villageWinMat = stdMat(0xffe6a3, { emissive: 0xffb84d, emissiveIntensity: 0.15, roughness: 0.4 });
  const nearMtnMat = stdMat(0x7ea67a, { roughness: 0.95 });
  const farMtnMat = stdMat(0xa3b7c6, { roughness: 0.96 });

  // --- おうち本体（庭の奥 z = -5.45、縁側手前 z = -3.95） ---
  const house = new THREE.Group();
  house.position.set(0, 0, -5.45);
  root.add(house);

  // 土台＆縁側（濡れ縁）
  const baseFound = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.34, 2.7), stdMat(0x9b968e, { roughness: 0.94 }));
  baseFound.position.set(0, 0.17, 0.05);
  baseFound.receiveShadow = true;
  house.add(baseFound);

  const engawa = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 1.05), woodWarm);
  engawa.position.set(0, 0.38, 1.15);
  engawa.castShadow = true;
  engawa.receiveShadow = true;
  house.add(engawa);

  // 縁側の下支え束石＆飛び石
  [-3.1, -1.5, 0, 1.5, 3.1].forEach((px) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), woodDark);
    leg.position.set(px, 0.17, 1.52);
    house.add(leg);
  });
  const stepStone = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.12, 16), stdMat(0x9b9992, { roughness: 0.92 }));
  stepStone.scale.set(1.3, 1.0, 0.72);
  stepStone.position.set(0, 0.06, 1.98);
  stepStone.receiveShadow = true;
  house.add(stepStone);

  // 室内の箱（奥壁・左右壁・天井・畳床 → 窓越しに見える本物の部屋！）
  const tatami = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 2.2), tatamiMat);
  tatami.position.set(0, 0.39, -0.1);
  house.add(tatami);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.55, 0.22), innerGlowMat);
  backWall.position.set(0, 1.65, -1.25);
  backWall.castShadow = true;
  house.add(backWall);

  [-3.32, 3.32].forEach((sx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 2.45), plaster);
    sideWall.position.set(sx, 1.65, -0.05);
    sideWall.castShadow = true;
    house.add(sideWall);
  });

  // 左右の漆喰袖壁（中央 4.6m を大きな窓＆縁側開口にする）
  [-2.82, 2.82].forEach((wx) => {
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.55, 0.2), plaster);
    frontWing.position.set(wx, 1.65, 0.78);
    frontWing.castShadow = true;
    house.add(frontWing);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.48, 0.24), plaster);
  lintel.position.set(0, 2.68, 0.78);
  house.add(lintel);

  // 窓の奥に見える室内家具（ちゃぶ台・急須・みかん・掛け軸・和風ランプ）
  const chabudai = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 18), woodDark);
  chabudai.position.set(0.35, 0.72, -0.2);
  const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.30, 12), woodDark);
  cLeg.position.set(0.35, 0.55, -0.2);
  const mikan = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), stdMat(0xf5b126, { roughness: 0.55 }));
  mikan.position.set(0.42, 0.82, -0.15);
  const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.12, 0.04), stdMat(0xf2e4c4));
  scroll.position.set(-1.35, 1.72, -1.11);
  const scrollArt = new THREE.Mesh(new THREE.CircleGeometry(0.18, 14), stdMat(0xd96b52));
  scrollArt.position.set(-1.35, 1.78, -1.08);
  const roomLamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), lanternMat);
  roomLamp.position.set(0.1, 2.38, -0.2);
  house.add(chabudai, cLeg, mikan, scroll, scrollArt, roomLamp);

  // 大きな木枠ガラス掃き出し窓（3枚引き戸）
  const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.02), glassMat);
  windowGlass.position.set(0, 1.44, 0.79);
  house.add(windowGlass);

  [-2.22, -0.75, 0.75, 2.22].forEach((mx) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.06, 0.09), woodDark);
    mullion.position.set(mx, 1.44, 0.81);
    house.add(mullion);
  });
  [0.44, 1.10, 1.76, 2.44].forEach((my) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.06, 0.09), woodDark);
    bar.position.set(0, my, 0.81);
    house.add(bar);
  });

  // 軒先の柱＆ゆず柄の暖簾＆吊り提灯
  [-3.32, 3.32].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.58, 0.16), woodDark);
    pillar.position.set(px, 1.65, 1.56);
    pillar.castShadow = true;
    house.add(pillar);
  });
  const eaveBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 0.16), woodDark);
  eaveBeam.position.set(0, 2.86, 1.56);
  house.add(eaveBeam);

  const noren = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 0.76),
    new THREE.MeshStandardMaterial({ map: makeNorenTexture(), roughness: 0.9, side: THREE.DoubleSide })
  );
  noren.position.set(0, 2.42, 1.58);
  house.add(noren);

  const porchLantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), lanternMat);
  porchLantern.scale.set(0.88, 1.25, 0.88);
  porchLantern.position.set(-2.55, 2.38, 1.56);
  house.add(porchLantern);

  const houseGlowLight = new THREE.PointLight(0xffb55a, 0.0, 9.5, 1.5);
  houseGlowLight.position.set(0, 1.85, 1.2);
  house.add(houseGlowLight);

  // 瓦屋根（和風切妻屋根＋冬用雪キャップ）
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 2.95, 0.18);
  const slopeF = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.16, 2.75), roofTile);
  slopeF.position.set(0, 0.56, 0.92);
  slopeF.rotation.x = 0.42;
  slopeF.castShadow = true;
  const slopeB = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.16, 2.55), roofTile);
  slopeB.position.set(0, 0.56, -0.96);
  slopeB.rotation.x = -0.42;
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 8.3, 10), woodDark);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(0, 1.16, -0.02);
  const gable = new THREE.Mesh(new THREE.BoxGeometry(6.9, 1.0, 2.4), plaster);
  gable.position.set(0, 0.35, -0.15);
  roofGroup.add(gable, slopeF, slopeB, ridge);

  const snowRoofF = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.12, 2.6), snowMat);
  snowRoofF.position.set(0, 0.67, 0.95);
  snowRoofF.rotation.x = 0.42;
  const snowRoofB = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.12, 2.4), snowMat);
  snowRoofB.position.set(0, 0.67, -0.98);
  snowRoofB.rotation.x = -0.42;
  const snowCap = new THREE.Group();
  snowCap.add(snowRoofF, snowRoofB);
  roofGroup.add(snowCap);
  house.add(roofGroup);

  // --- お庭の竹垣（左右を囲んでプライベートな和庭園に） ---
  const bambooMat = stdMat(0x9cb36b, { roughness: 0.78 });
  const fenceAngs = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const fx = Math.cos(a) * 5.25;
    const fz = Math.sin(a) * 5.25;
    // おうち背面(z < -3.0)と正面カメラ視界(+z)は開けて左右を囲む
    if (fz < -2.6 || fz > 3.7) continue;
    fenceAngs.push({ fx, fz, a });
  }
  for (const fp of fenceAngs) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.92, 8), bambooMat);
    post.position.set(fp.fx, 0.46, fp.fz);
    post.castShadow = true;
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.45), bambooMat);
    rail1.position.set(fp.fx, 0.70, fp.fz);
    rail1.rotation.y = -fp.a;
    const rail2 = rail1.clone();
    rail2.position.y = 0.34;
    root.add(post, rail1, rail2);
  }

  // 石灯籠（温泉の近くに和の風情）
  const stoneMat = stdMat(0x96948e, { roughness: 0.94 });
  const toro = new THREE.Group();
  toro.position.set(-4.0, 0, -2.5);
  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.22, 6), stoneMat);
  tBase.position.y = 0.11;
  const tPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.78, 8), stoneMat);
  tPost.position.y = 0.56;
  const tLightBox = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 6), lanternMat);
  tLightBox.position.y = 1.08;
  const tCap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 6), stoneMat);
  tCap.position.y = 1.32;
  toro.add(tBase, tPost, tLightBox, tCap);
  root.add(toro);

  // --- 360° 遠景（里山の山並み＋遠くの小さな村の家々＋立体雲） ---
  const mountains = createDistantMountains(17, 25, nearMtnMat, farMtnMat);
  root.add(mountains);

  const villageColors = [0xc96d55, 0x5c7c96, 0x8f6b54];
  [
    { x: -10.5, z: -9.5, ry: 0.5 },
    { x:  10.8, z: -8.8, ry: -0.6 },
    { x: -11.5, z:  4.5, ry: 1.2 },
    { x:  11.8, z:  5.2, ry: -1.1 },
  ].forEach((vp, idx) => {
    const vh = new THREE.Group();
    vh.position.set(vp.x, 0, vp.z);
    vh.rotation.y = vp.ry;
    const vb = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 1.4), plaster);
    vb.position.y = 0.58;
    const vr = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.95, 4), stdMat(villageColors[idx % 3]));
    vr.position.y = 1.6;
    vr.rotation.y = Math.PI / 4;
    const vw = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.36), villageWinMat);
    vw.position.set(0, 0.65, 0.72);
    vh.add(vb, vr, vw);
    root.add(vh);
  });

  const cloudPack = createClouds(16, 26, 6.5, 10.5, 10);
  root.add(cloudPack.group);

  return {
    root,
    clouds: cloudPack.clouds,
    cloudMat: cloudPack.mat,
    nearMtnMat,
    farMtnMat,
    snowCaps: [snowCap],
    glowMats: [
      { mat: innerGlowMat, dayI: 0.14, nightI: 0.78 },
      { mat: lanternMat, dayI: 0.22, nightI: 1.25 },
      { mat: villageWinMat, dayI: 0.08, nightI: 1.15 },
    ],
    pointLights: [{ light: houseGlowLight, dayI: 0.0, nightI: 1.1 }],
    autoFadeWalls: [{ mesh: house, dir: new THREE.Vector3(0, 0, -1) }],
  };
}

// ==========================================
// 2. ☕ カフェ建築（レンガ腰壁・3連アーチ窓・店内照明＋窓の外の並木道＆街並み遠景）
// ==========================================
function buildCafeArchitecture() {
  const root = new THREE.Group();
  root.name = 'capipara_decor_cafe';

  const wallCream = stdMat(0xf7ead6, { roughness: 0.92 });
  const brickMat = stdMat(0xb5694e, { roughness: 0.9 });
  const woodDark = stdMat(0x5c3a23, { roughness: 0.82 });
  const woodLight = stdMat(0xc99662, { roughness: 0.85 });
  const awningRed = stdMat(0xd46050, { roughness: 0.84 });
  const awningCream = stdMat(0xfff5e4, { roughness: 0.86 });
  const glassMat = stdMat(0xe2f4fc, { roughness: 0.1, transparent: true, opacity: 0.24 });
  const lampGlowMat = stdMat(0xfff0c2, { emissive: 0xffba52, emissiveIntensity: 0.35, roughness: 0.4 });
  const streetLampMat = stdMat(0xffeab3, { emissive: 0xffb347, emissiveIntensity: 0.25, roughness: 0.4 });
  const nearMtnMat = stdMat(0x7ea67a, { roughness: 0.95 });
  const farMtnMat = stdMat(0xa3b7c6, { roughness: 0.96 });
  const treeMats = [stdMat(0x5fb552), stdMat(0x4c9e44), stdMat(0x6fc462)];
  const snowMat = stdMat(0xf5fafd, { roughness: 0.94 });

  // カフェ床の温もりある円形ラグ
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.1, 32), stdMat(0xe9cfa8, { roughness: 0.96 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.015, 0.6);
  rug.receiveShadow = true;
  root.add(rug);

  // --- 背面壁（大きな3連窓から外の並木道が見える！） ---
  const backWallGroup = new THREE.Group();
  backWallGroup.position.set(0, 0, -5.2);
  root.add(backWallGroup);

  // 下部レンガ腰壁 (y=0..1.05) + 上部梁 (y=3.1..3.65)
  const backBrick = new THREE.Mesh(new THREE.BoxGeometry(11.0, 1.05, 0.28), brickMat);
  backBrick.position.set(0, 0.525, 0);
  backBrick.receiveShadow = true;
  const backTop = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.58, 0.30), wallCream);
  backTop.position.set(0, 3.38, 0);
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.14, 0.38), woodDark);
  backTrim.position.set(0, 1.06, 0.02);
  backWallGroup.add(backBrick, backTop, backTrim);

  // 窓の間の柱（3つの広い窓開口を作る）
  [-5.35, -2.05, 2.05, 5.35].forEach((px) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.2, 0.30), wallCream);
    col.position.set(px, 2.1, 0);
    const woodCol = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.65, 0.34), woodDark);
    woodCol.position.set(px, 1.82, 0);
    backWallGroup.add(col, woodCol);
  });

  // 3連の大きな格子窓ガラス（外がクリアに見える！）
  [-3.7, 0, 3.7].forEach((wx) => {
    const wWidth = wx === 0 ? 3.7 : 2.88;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(wWidth, 2.0), glassMat);
    pane.position.set(wx, 2.1, 0.02);
    backWallGroup.add(pane);

    // 格子フレーム
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(wWidth, 0.055, 0.07), woodDark);
    hBar.position.set(wx, 2.15, 0.04);
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.02, 0.07), woodDark);
    vBar.position.set(wx, 2.1, 0.04);
    backWallGroup.add(hBar, vBar);

    // 窓の外側のストライプ・オーニング（日よけ庇）
    for (let s = 0; s < 5; s++) {
      const segW = wWidth / 5;
      const aw = new THREE.Mesh(
        new THREE.BoxGeometry(segW, 0.08, 0.85),
        s % 2 === 0 ? awningRed : awningCream
      );
      aw.position.set(wx - wWidth * 0.5 + segW * (s + 0.5), 3.16, -0.45);
      aw.rotation.x = -0.35;
      backWallGroup.add(aw);
    }
  });

  // 左壁（黒板メニュー＆コーヒー瓶棚つき）
  const leftWallGroup = new THREE.Group();
  leftWallGroup.position.set(-5.45, 0, -1.2);
  root.add(leftWallGroup);

  const lBrick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 8.2), brickMat);
  lBrick.position.set(0, 0.525, 0);
  const lWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 8.2), wallCream);
  lWall.position.set(0, 2.35, 0);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.15, 1.85),
    new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(), roughness: 0.85 })
  );
  board.position.set(0.18, 2.15, 0.3);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 2.1), woodLight);
  shelf.position.set(0.22, 1.95, -2.0);
  leftWallGroup.add(lBrick, lWall, board, shelf);

  [0x824c28, 0x5c361c, 0xd49b46, 0x7da864].forEach((jc, idx) => {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10), stdMat(jc, { roughness: 0.45 }));
    jar.position.set(0.24, 2.14, -2.65 + idx * 0.44);
    leftWallGroup.add(jar);
  });

  // 天井の温かいペンダントランプ 3灯
  const cafeLights = [];
  [-2.4, 0, 2.4].forEach((lx) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 6), woodDark);
    cord.position.set(lx, 3.45, -1.6);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 14, 1, true), woodDark);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(lx, 3.04, -1.6);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), lampGlowMat);
    bulb.position.set(lx, 2.94, -1.6);
    root.add(cord, shade, bulb);
  });
  const warmCafeLight = new THREE.PointLight(0xffbe66, 0.25, 12, 1.4);
  warmCafeLight.position.set(0, 2.8, -1.2);
  root.add(warmCafeLight);
  cafeLights.push({ light: warmCafeLight, dayI: 0.22, nightI: 1.35 });

  // --- 窓の外の景色（石畳の並木道・レトロ街灯・季節の並木・ヨーロッパ風の街並み＆丘） ---
  const outside = new THREE.Group();
  root.add(outside);

  const street = new THREE.Mesh(new THREE.BoxGeometry(28, 0.08, 4.6), stdMat(0xc4bba9, { roughness: 0.94 }));
  street.position.set(0, -0.02, -8.2);
  outside.add(street);

  // 窓の外に並ぶ季節の街路樹（ガラス越しに四季が楽しめる！）
  [-6.8, -3.4, 0.2, 3.6, 7.0].forEach((tx, i) => {
    const tr = makeSimpleTree(treeMats[i % 3], woodDark, 2.15 + (i % 2) * 0.25);
    tr.position.set(tx, 0, -7.2 - (i % 2) * 0.6);
    outside.add(tr);
  });

  // 窓外のレトロ街灯 3本
  [-5.1, -1.6, 5.2].forEach((sx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.65, 8), stdMat(0x3a4046, { roughness: 0.7 }));
    post.position.set(sx, 1.32, -6.7);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), streetLampMat);
    globe.position.set(sx, 2.72, -6.7);
    outside.add(post, globe);
  });

  // 通り向かいの可愛らしい街並みシルエット
  const townColors = [0xf2dfc4, 0xe8c7b8, 0xd8e2e6, 0xefe3c8, 0xe6d2c3];
  const roofColors = [0xb8624d, 0x5c758c, 0xa8764b, 0x7b6982];
  const snowCaps = [];
  for (let i = 0; i < 7; i++) {
    const bx = -11.5 + i * 3.85;
    const bh = 2.6 + (i % 3) * 0.85;
    const bld = new THREE.Group();
    bld.position.set(bx, 0, -12.8 - (i % 2) * 1.4);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.9, bh, 2.4), stdMat(townColors[i % townColors.length]));
    body.position.y = bh * 0.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.35, 4), stdMat(roofColors[i % roofColors.length]));
    roof.position.y = bh + 0.65;
    roof.rotation.y = Math.PI / 4;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.78), streetLampMat);
    win.position.set(0, bh * 0.6, 1.22);
    const sCap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.72, 4), snowMat);
    sCap.position.y = bh + 0.98;
    sCap.rotation.y = Math.PI / 4;
    snowCaps.push(sCap);
    bld.add(body, roof, win, sCap);
    outside.add(bld);
  }

  outside.add(createDistantMountains(21, 29, nearMtnMat, farMtnMat));
  const cloudPack = createClouds(16, 26, 6.5, 10.5, 9);
  outside.add(cloudPack.group);

  return {
    root,
    clouds: cloudPack.clouds,
    cloudMat: cloudPack.mat,
    nearMtnMat,
    farMtnMat,
    treeMats,
    snowCaps,
    glowMats: [
      { mat: lampGlowMat, dayI: 0.30, nightI: 1.35 },
      { mat: streetLampMat, dayI: 0.14, nightI: 1.25 },
    ],
    pointLights: cafeLights,
    autoFadeWalls: [
      { mesh: backWallGroup, dir: new THREE.Vector3(0, 0, -1) },
      { mesh: leftWallGroup, dir: new THREE.Vector3(-1, 0, 0) },
    ],
  };
}

// ==========================================
// 3. 🌳 公園建築（公園アーチ・白い東屋・風車・アヒル池・ベンチ＋観覧車＆湖の360°パノラマ）
// ==========================================
function buildParkArchitecture() {
  const root = new THREE.Group();
  root.name = 'capipara_decor_park';

  const woodWarm = stdMat(0xb07948, { roughness: 0.85 });
  const woodDark = stdMat(0x6d4528, { roughness: 0.86 });
  const whitePaint = stdMat(0xfbf8f1, { roughness: 0.88 });
  const roofMint = stdMat(0x6aa89b, { roughness: 0.82 });
  const snowMat = stdMat(0xf5fafd, { roughness: 0.94 });
  const waterMat = stdMat(0x74c6df, { roughness: 0.18, transparent: true, opacity: 0.86 });
  const wheelGlowMat = stdMat(0xfff0b8, { emissive: 0xffc857, emissiveIntensity: 0.35, roughness: 0.4 });
  const nearMtnMat = stdMat(0x7ea67a, { roughness: 0.95 });
  const farMtnMat = stdMat(0xa3b7c6, { roughness: 0.96 });
  const treeMats = [stdMat(0x5fb552), stdMat(0x4c9e44), stdMat(0x72c260)];
  const snowCaps = [];

  // 1. 公園の木製アーチゲート（奥 z = -7.2）
  const gate = new THREE.Group();
  gate.position.set(0, 0, -7.2);
  [-1.35, 1.35].forEach((gx) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.7, 10), woodDark);
    p.position.set(gx, 1.35, 0);
    p.castShadow = true;
    gate.add(p);
  });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.24), woodDark);
  topBar.position.set(0, 2.68, 0);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.72, 0.12),
    new THREE.MeshStandardMaterial({ map: makeParkSignTexture(), roughness: 0.84 })
  );
  sign.position.set(0, 2.52, 0.1);
  gate.add(topBar, sign);
  root.add(gate);

  // 2. 白いあずまや（ガゼボ：左奥 x=-6.4, z=-4.0）
  const gazebo = new THREE.Group();
  gazebo.position.set(-6.4, 0, -4.0);
  const gFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.26, 8), woodWarm);
  gFloor.position.y = 0.13;
  gazebo.add(gFloor);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.15, 8), whitePaint);
    col.position.set(Math.cos(a) * 1.28, 1.28, Math.sin(a) * 1.28);
    col.castShadow = true;
    gazebo.add(col);
  }
  const gRoof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.15, 8), roofMint);
  gRoof.position.y = 2.85;
  gRoof.castShadow = true;
  const gSnow = new THREE.Mesh(new THREE.ConeGeometry(1.62, 0.65, 8), snowMat);
  gSnow.position.y = 3.12;
  snowCaps.push(gSnow);
  gazebo.add(gRoof, gSnow);
  root.add(gazebo);

  // 3. くるくる回る可愛い木製風車（右奥 x=6.8, z=-4.8）
  const mill = new THREE.Group();
  mill.position.set(6.8, 0, -4.8);
  mill.rotation.y = -0.55;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 3.3, 10), whitePaint);
  tower.position.y = 1.65;
  tower.castShadow = true;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.9, 10), stdMat(0xc95e4b));
  cap.position.y = 3.7;
  const bladesPivot = new THREE.Group();
  bladesPivot.position.set(0, 2.95, 0.72);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.25, 10), woodDark);
  hub.rotation.x = Math.PI / 2;
  bladesPivot.add(hub);
  for (let i = 0; i < 4; i++) {
    const bGroup = new THREE.Group();
    bGroup.rotation.z = (i * Math.PI) / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, 0.05), woodDark);
    arm.position.y = 0.85;
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.03), stdMat(0xfff4dc));
    sail.position.set(0.16, 0.98, 0.03);
    bGroup.add(arm, sail);
    bladesPivot.add(bGroup);
  }
  mill.add(tower, cap, bladesPivot);
  root.add(mill);

  // 4. 公園の木製ベンチ 2脚
  [
    { x: -5.8, z: 2.2, ry: 1.2 },
    { x:  5.8, z: -0.6, ry: -1.4 },
  ].forEach((bp) => {
    const bench = new THREE.Group();
    bench.position.set(bp.x, 0, bp.z);
    bench.rotation.y = bp.ry;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.52), woodWarm);
    seat.position.y = 0.46;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.48, 0.08), woodWarm);
    back.position.set(0, 0.78, -0.22);
    back.rotation.x = -0.15;
    [-0.62, 0.62].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.44), woodDark);
      leg.position.set(lx, 0.23, 0);
      bench.add(leg);
    });
    bench.add(seat, back);
    root.add(bench);
  });

  // 5. 蓮の葉とアヒルが浮かぶ小さな公園の池（右側 x=6.3, z=2.5）
  const pond = new THREE.Group();
  pond.position.set(6.3, 0.04, 2.5);
  const pWater = new THREE.Mesh(new THREE.CircleGeometry(1.75, 24), waterMat);
  pWater.rotation.x = -Math.PI / 2;
  pond.add(pWater);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.08, 0), stdMat(0x9b9890));
    rk.scale.set(1.2, 0.58, 1.0);
    rk.position.set(Math.cos(a) * 1.75, 0.08, Math.sin(a) * 1.75);
    pond.add(rk);
  }
  const duck = new THREE.Group();
  duck.position.set(0.35, 0.08, -0.2);
  const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), stdMat(0xffd747, { roughness: 0.45 }));
  dBody.scale.set(1.0, 0.78, 1.28);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), stdMat(0xffd747, { roughness: 0.45 }));
  dHead.position.set(0, 0.14, 0.11);
  duck.add(dBody, dHead);
  pond.add(duck);
  root.add(pond);

  // 6. 公園外周の季節の木々
  [
    [-7.8, -1.2], [-7.4, 4.6], [7.8, -1.8], [7.5, 5.2], [-3.2, -7.8], [3.4, -7.6],
  ].forEach(([tx, tz], i) => {
    const tr = makeSimpleTree(treeMats[i % 3], woodDark, 2.0 + (i % 2) * 0.35);
    tr.position.set(tx, 0, tz);
    root.add(tr);
  });

  // 7. 360°遠景パノラマ（遠くの湖・ゆっくり回る大観覧車・山並み・立体雲）
  const lakeRing = new THREE.Mesh(
    new THREE.RingGeometry(12.5, 34, 40),
    stdMat(0x7ac3dc, { roughness: 0.25, transparent: true, opacity: 0.72 })
  );
  lakeRing.rotation.x = -Math.PI / 2;
  lakeRing.position.y = -0.32;
  root.add(lakeRing);

  // 遠くの観覧車（x=-12, z=-18）
  const ferris = new THREE.Group();
  ferris.position.set(-11.5, 0, -17.5);
  ferris.rotation.y = 0.55;
  const fStandL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 6.2, 8), whitePaint);
  fStandL.position.set(-1.3, 3.0, 0);
  fStandL.rotation.z = -0.36;
  const fStandR = fStandL.clone();
  fStandR.position.x = 1.3;
  fStandR.rotation.z = 0.36;
  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(0, 5.7, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.10, 8, 28), whitePaint);
  ferrisWheel.add(rim);
  const gondolaColors = [0xff8c8c, 0xffd269, 0x7fd4ff, 0x9be28b];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 7.2, 6), whitePaint);
    spoke.rotation.z = a;
    if (i < 6) ferrisWheel.add(spoke);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), stdMat(gondolaColors[i % 4], { emissive: 0xffd480, emissiveIntensity: 0.2 }));
    pod.position.set(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0);
    ferrisWheel.add(pod);
  }
  const hubGlow = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), wheelGlowMat);
  ferrisWheel.add(hubGlow);
  ferris.add(fStandL, fStandR, ferrisWheel);
  root.add(ferris);

  root.add(createDistantMountains(20, 29, nearMtnMat, farMtnMat));
  const cloudPack = createClouds(16, 28, 7.0, 11.5, 12);
  root.add(cloudPack.group);

  return {
    root,
    clouds: cloudPack.clouds,
    cloudMat: cloudPack.mat,
    nearMtnMat,
    farMtnMat,
    treeMats,
    snowCaps,
    bladesPivot,
    ferrisWheel,
    duck,
    glowMats: [{ mat: wheelGlowMat, dayI: 0.20, nightI: 1.45 }],
    pointLights: [],
    autoFadeWalls: [],
  };
}

function cleanHomeBackObstacles(homeWorld) {
  if (!homeWorld?.group) return;
  const furnSet = new Set();
  if (homeWorld.furnitureNodes) {
    const vals = homeWorld.furnitureNodes instanceof Map
      ? homeWorld.furnitureNodes.values()
      : Object.values(homeWorld.furnitureNodes);
    for (const v of vals) {
      if (v?.group) furnSet.add(v.group);
      else if (v?.isObject3D) furnSet.add(v);
    }
  }
  const isProtected = (obj) => {
    let cur = obj;
    while (cur && cur !== homeWorld.group) {
      if (cur.userData?.capyId || furnSet.has(cur) || cur.name?.startsWith('capipara_decor')) return true;
      cur = cur.parent;
    }
    return false;
  };
  homeWorld.group.traverse((obj) => {
    if (!obj.isMesh || isProtected(obj)) return;
    const p = obj.position;
    const gType = obj.geometry?.type;
    // おうち本体(-Z奥)の足元と重なる古い柵柱・背面の丸茂みだけスッキリ片付ける
    if (p.z < -3.0 && Math.abs(p.x) < 4.5 && (gType === 'CylinderGeometry' || gType === 'SphereGeometry')) {
      if (p.y > 0.05) obj.visible = false;
    }
  });
}

class WorldDecorManager {
  constructor({ homeWorld, cafeWorld, parkWorld }) {
    this.homeWorld = homeWorld;
    this.cafeWorld = cafeWorld;
    this.parkWorld = parkWorld;
    this.packs = [];
    this.lastTickMs = performance.now();
    this.lastSeason = null;
    this.lastNightFactor = -1;

    if (homeWorld?.group) {
      cleanHomeBackObstacles(homeWorld);
      this.homePack = buildHomeArchitecture();
      homeWorld.group.add(this.homePack.root);
      this.packs.push(this.homePack);
    }
    if (cafeWorld?.group) {
      this.cafePack = buildCafeArchitecture();
      cafeWorld.group.add(this.cafePack.root);
      this.packs.push(this.cafePack);
    }
    if (parkWorld?.group) {
      this.parkPack = buildParkArchitecture();
      parkWorld.group.add(this.parkPack.root);
      this.packs.push(this.parkPack);
    }
    this.visitPack = null;
  }

  attachToVisitGroup(visitGroup) {
    if (!visitGroup) return;
    if (this.visitPack) {
      this.visitPack.root.parent?.remove(this.visitPack.root);
      this.packs = this.packs.filter((p) => p !== this.visitPack);
    }
    this.visitPack = buildHomeArchitecture();
    visitGroup.add(this.visitPack.root);
    this.packs.push(this.visitPack);
    this.lastSeason = null;
    this.lastNightFactor = -1;
  }

  tick() {
    window.__capiparaUltra?.tick?.();
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTickMs) / 1000);
    if (dt < 0.004) return; // 同一フレーム重複実行防止
    this.lastTickMs = now;

    // 1. 季節パレット同期（山並み・並木・屋根の雪キャップ）
    const season = window.__capiparaSeason?.activeSeason || 'winter';
    const pal = SEASON_PALETTE[season] || SEASON_PALETTE.winter;
    const seasonChanged = season !== this.lastSeason;
    if (seasonChanged) {
      this.lastSeason = season;
      for (const pk of this.packs) {
        pk.nearMtnMat?.color.setHex(pal.mountainNear);
        pk.farMtnMat?.color.setHex(pal.mountainFar);
        if (pk.treeMats) {
          pk.treeMats.forEach((m, i) => m.color.setHex(pal.treeColors[i % pal.treeColors.length]));
        }
        if (pk.snowCaps) {
          pk.snowCaps.forEach((sc) => (sc.visible = !!pal.snowRoof));
        }
      }
    }

    // 2. 時間帯連動（夕方〜夜に窓明かり・提灯・街灯・観覧車ライトがぽわっと点灯！）
    const hour = typeof window.__capiparaHour === 'number' ? window.__capiparaHour : new Date().getHours();
    let nightFactor = 0;
    if (hour >= 19 || hour < 5.5) nightFactor = 1.0;
    else if (hour >= 16.5 && hour < 19) nightFactor = (hour - 16.5) / 2.5;
    else if (hour >= 5.5 && hour < 7.5) nightFactor = 1.0 - (hour - 5.5) / 2.0;

    if (Math.abs(nightFactor - this.lastNightFactor) > 0.02 || seasonChanged) {
      this.lastNightFactor = nightFactor;
      const cloudTint = new THREE.Color(0xffffff).lerp(
        hour >= 16.2 && hour <= 18.8 ? new THREE.Color(0xffc99e) : new THREE.Color(0x6e82a6),
        nightFactor * 0.65
      );
      for (const pk of this.packs) {
        if (pk.cloudMat) pk.cloudMat.color.copy(cloudTint);
        for (const gm of pk.glowMats || []) {
          gm.mat.emissiveIntensity = gm.dayI + (gm.nightI - gm.dayI) * nightFactor;
        }
        for (const pl of pk.pointLights || []) {
          pl.light.intensity = pl.dayI + (pl.nightI - pl.dayI) * nightFactor;
        }
      }
    }

    // 3. 雲・風車・観覧車・池のアヒルのゆったりアニメーション
    const cam = window.__capiparaCamera;
    for (const pk of this.packs) {
      if (!pk.root.parent || !pk.root.parent.visible) continue;
      for (const c of pk.clouds || []) {
        c.ang += c.speed * dt;
        c.group.position.set(Math.cos(c.ang) * c.rad, c.y, Math.sin(c.ang) * c.rad);
      }
      if (pk.bladesPivot) pk.bladesPivot.rotation.z -= dt * 0.55;
      if (pk.ferrisWheel) pk.ferrisWheel.rotation.z += dt * 0.14;
      if (pk.duck) {
        pk.duck.rotation.y += dt * 0.35;
        pk.duck.position.y = 0.08 + Math.sin(now * 0.0022) * 0.025;
      }

      // カメラが壁の裏側へ回り込んだ時は視界を遮らないよう自動で非表示！
      if (cam && pk.autoFadeWalls?.length) {
        const camDir = new THREE.Vector3(cam.position.x, 0, cam.position.z).normalize();
        for (const w of pk.autoFadeWalls) {
          w.mesh.visible = camDir.dot(w.dir) < 0.58;
        }
      }
    }
  }
}

export function initWorldDecor(deps) {
  return new WorldDecorManager(deps);
}
