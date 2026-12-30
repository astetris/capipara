import * as THREE from 'three';
import { getSharedClayBumpTexture } from './faceTexture.js';

export function clayMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.84,
    metalness: opts.metalness ?? 0.0,
    bumpMap: opts.noBump ? null : getSharedClayBumpTexture(),
    bumpScale: opts.bumpScale ?? 0.006,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

function makeYuzuFloat(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 12),
    clayMat(0xf5b52b, { roughness: 0.62 })
  );
  ball.scale.set(1.06, 0.9, 1.06);
  g.add(ball);
  const leaf = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    clayMat(0x5ba349, { roughness: 0.75 })
  );
  leaf.scale.set(1.3, 0.25, 0.7);
  leaf.position.set(0.05, 0.1, 0);
  g.add(leaf);
  return g;
}

/**
 * マイホーム配置用家具の3Dビルダー
 * 戻り値: { group, waterMesh?, floatingItems?, lampLight? }
 */
export function buildFurniture(furnitureId) {
  const group = new THREE.Group();
  const result = { group, floatingItems: [] };

  if (furnitureId === 'hinoki_tub') {
    const woodMat = clayMat(0xd59b62, { roughness: 0.82 });
    const bandMat = clayMat(0x7c502e, { roughness: 0.75 });
    const waterMat = clayMat(0x7fd2db, { roughness: 0.22, transparent: true, opacity: 0.84, noBump: true });

    // 外枠（開いた円柱）
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.28, 0.82, 28, 1, true), woodMat);
    outer.position.y = 0.41;
    outer.castShadow = true;
    outer.receiveShadow = true;
    group.add(outer);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.28, 1.18, 0.78, 28, 1, true),
      clayMat(0xb87e49, { roughness: 0.85 })
    );
    inner.material.side = THREE.BackSide;
    inner.position.y = 0.4;
    group.add(inner);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.085, 12, 32), woodMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.81;
    rim.castShadow = true;
    group.add(rim);

    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.12, 24), woodMat);
    bottom.position.y = 0.06;
    group.add(bottom);

    // タガ（木桶の締め帯2本）
    [0.24, 0.58].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.33 + hy * 0.1, 0.032, 8, 32), bandMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      group.add(hoop);
    });

    // 温泉水面
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.28, 28), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.66;
    group.add(water);
    result.waterMesh = water;

    // ぷかぷか浮かぶゆず
    const yuzus = [
      makeYuzuFloat(-0.68, 0.66, 0.42),
      makeYuzuFloat(0.74, 0.66, -0.35),
      makeYuzuFloat(0.55, 0.66, 0.62),
    ];
    yuzus.forEach((y) => {
      group.add(y);
      result.floatingItems.push(y);
    });
  } else if (furnitureId === 'stone_onsen') {
    const stoneMat = clayMat(0x8a8985, { roughness: 0.92 });
    const stoneLight = clayMat(0xa5a29c, { roughness: 0.9 });
    const waterMat = clayMat(0x6ec9d6, { roughness: 0.2, transparent: true, opacity: 0.86, noBump: true });

    // 岩をリング状に並べる
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 1.48 + (i % 2) * 0.08;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.42 + (i % 3) * 0.06, 1),
        i % 2 === 0 ? stoneMat : stoneLight
      );
      rock.scale.set(1.15, 0.78, 1.05);
      rock.position.set(Math.cos(a) * r, 0.32, Math.sin(a) * r);
      rock.rotation.y = a;
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    // 湯口（竹筒）
    const bambooMat = clayMat(0x74a357, { roughness: 0.72 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.15, 12), bambooMat);
    post.position.set(0, 0.58, -1.55);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 12), bambooMat);
    spout.rotation.x = Math.PI * 0.42;
    spout.position.set(0, 1.02, -1.28);
    group.add(post, spout);

    const water = new THREE.Mesh(new THREE.CircleGeometry(1.42, 32), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.58;
    group.add(water);
    result.waterMesh = water;

    const yuzus = [
      makeYuzuFloat(-0.72, 0.58, 0.45),
      makeYuzuFloat(0.68, 0.58, 0.5),
      makeYuzuFloat(-0.55, 0.58, -0.68),
      makeYuzuFloat(0.75, 0.58, -0.35),
    ];
    yuzus.forEach((y) => {
      group.add(y);
      result.floatingItems.push(y);
    });
  } else if (furnitureId === 'cushion_beige') {
    const cushion = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 24, 18),
      clayMat(0xf5dfbe, { roughness: 0.92 })
    );
    cushion.scale.set(1.15, 0.34, 1.05);
    cushion.position.y = 0.28;
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    group.add(cushion);

    const button = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14),
      clayMat(0xc48b58, { roughness: 0.8 })
    );
    button.position.y = 0.61;
    group.add(button);
  } else if (furnitureId === 'kotatsu') {
    const quilt = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.48, 2.15),
      clayMat(0xd96c5b, { roughness: 0.92 })
    );
    quilt.position.y = 0.24;
    quilt.castShadow = true;
    quilt.receiveShadow = true;
    group.add(quilt);

    const top = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.1, 1.75),
      clayMat(0x8c5630, { roughness: 0.72 })
    );
    top.position.y = 0.53;
    top.castShadow = true;
    group.add(top);

    // みかんかご
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.2, 0.14, 16),
      clayMat(0xc99658, { roughness: 0.88 })
    );
    basket.position.set(0.2, 0.64, 0.1);
    group.add(basket);
    group.add(makeYuzuFloat(0.13, 0.72, 0.08));
    group.add(makeYuzuFloat(0.27, 0.72, 0.14));
  } else if (furnitureId === 'nemophila_pot') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.38, 0.75),
      clayMat(0xc68a58, { roughness: 0.86 })
    );
    box.position.y = 0.19;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.08, 0.62),
      clayMat(0x5e422e, { roughness: 0.95 })
    );
    soil.position.y = 0.38;
    group.add(soil);

    const blueColors = [0x6bbcf8, 0x8fd0ff, 0x55a8ef];
    for (let i = 0; i < 14; i++) {
      const fx = -0.52 + (i % 7) * 0.175 + ((i % 2) - 0.5) * 0.05;
      const fz = i < 7 ? -0.14 : 0.15;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.02, 0.22, 6),
        clayMat(0x5fa154)
      );
      stem.position.set(fx, 0.48, fz);
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 8),
        clayMat(blueColors[i % 3], { roughness: 0.7 })
      );
      fl.scale.set(1.1, 0.45, 1.1);
      fl.position.set(fx, 0.6, fz);
      group.add(stem, fl);
    }
  } else if (furnitureId === 'bamboo_lantern') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.18, 16),
      clayMat(0x6e4b2e)
    );
    base.position.y = 0.09;
    group.add(base);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.92, 16),
      clayMat(0x7ca658, { roughness: 0.76 })
    );
    body.position.y = 0.62;
    body.castShadow = true;
    group.add(body);

    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.42, 14),
      clayMat(0xffe19c, { emissive: 0xffb347, emissiveIntensity: 0.85, roughness: 0.4 })
    );
    glow.position.y = 0.74;
    group.add(glow);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.26, 16),
      clayMat(0x6e4b2e)
    );
    cap.position.y = 1.18;
    cap.castShadow = true;
    group.add(cap);

    const lamp = new THREE.PointLight(0xffbd66, 0.4, 7.5, 1.6);
    lamp.position.set(0, 0.85, 0);
    group.add(lamp);
    result.lampLight = lamp;
  }

  } else if (furnitureId === 'wood_capy_statue') {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.22, 18), clayMat(0x7d4e2a));
    pedestal.position.y = 0.11;
    pedestal.castShadow = true;
    const wBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), clayMat(0xb67d4a, { roughness: 0.72 }));
    wBody.scale.set(0.85, 0.85, 1.35);
    wBody.position.set(0, 0.44, -0.05);
    wBody.castShadow = true;
    const wHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.34), clayMat(0xb67d4a, { roughness: 0.72 }));
    wHead.position.set(0, 0.64, 0.28);
    wHead.castShadow = true;
    group.add(pedestal, wBody, wHead);
  } else if (furnitureId === 'yuzu_toy_ball') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 16), clayMat(0xf7b933, { roughness: 0.48 }));
    ball.position.y = 0.38;
    ball.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 10, 24), clayMat(0x63a651));
    band.position.y = 0.38;
    group.add(ball, band);
  } else if (furnitureId === 'hammock_bed') {
    const frameMat = clayMat(0x8c5a34);
    [-0.95, 0.95].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.15, 10), frameMat);
      post.position.set(px, 0.57, 0);
      post.castShadow = true;
      group.add(post);
    });
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.8, 18, 1, true, 0, Math.PI), clayMat(0xf9ebd2, { roughness: 0.95 }));
    cloth.material.side = THREE.DoubleSide;
    cloth.rotation.z = Math.PI / 2;
    cloth.rotation.x = Math.PI;
    cloth.position.y = 0.72;
    cloth.castShadow = true;
    group.add(cloth);
  }

  return result;
}

/**
 * カフェ用テーブル＆イス（丸いクレイカフェデザイン）
 */
export function buildCafeTable() {
  const g = new THREE.Group();
  const wood = clayMat(0xc88d57);
  const darkWood = clayMat(0x7a4e2d);
  const seatMat = clayMat(0xf4dec1);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.1, 22), wood);
  top.position.y = 0.78;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.74, 12), darkWood);
  leg.position.y = 0.37;
  leg.castShadow = true;
  g.add(leg);

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.08, 16), darkWood);
  foot.position.y = 0.04;
  g.add(foot);

  // テーブル上のミニラテカップ
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.13, 14), clayMat(0xfffdf8, { roughness: 0.4 }));
  cup.position.set(0.18, 0.89, 0.1);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.078, 12), clayMat(0x8a5430, { roughness: 0.35 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(0.18, 0.956, 0.1);
  g.add(cup, coffee);

  // イス2脚
  [-0.95, 0.95].forEach((cx) => {
    const chair = new THREE.Group();
    chair.position.set(cx, 0, 0);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.09, 16), seatMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    const cleg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.44, 10), darkWood);
    cleg.position.y = 0.22;
    chair.add(seat, cleg);
    g.add(chair);
  });

  return g;
}

/**
 * カフェカウンター＆バリスタマシン
 */
export function buildCafeCounter(espressoLevel = 0) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 1.25), clayMat(0xb67b48));
  base.position.y = 0.525;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.14, 1.42), clayMat(0xf5e5cf, { roughness: 0.65 }));
  counterTop.position.y = 1.1;
  counterTop.castShadow = true;
  g.add(counterTop);

  // エスプレッソマシン（レベルに応じて豪華に）
  const machineColor = espressoLevel >= 2 ? 0xd9a13b : 0x56524e;
  const machine = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.62), clayMat(machineColor, { roughness: 0.42, metalness: 0.2 }));
  machine.position.set(-1.35, 1.52, -0.05);
  machine.castShadow = true;
  g.add(machine);

  // ケーキショーケース
  const glassCase = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.68, 0.75),
    clayMat(0xdff5fa, { transparent: true, opacity: 0.48, roughness: 0.15, noBump: true })
  );
  glassCase.position.set(1.2, 1.5, 0.05);
  g.add(glassCase);

  // ショーケース内のミニスイーツ
  [0xf5b22b, 0x7ab86b, 0xf29688].forEach((col, i) => {
    const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.18, 12), clayMat(col));
    cake.position.set(0.75 + i * 0.44, 1.28, 0.05);
    g.add(cake);
  });

  // 看板ボード
  const signPost = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.12), clayMat(0x523522));
  signPost.position.set(0, 2.55, -0.45);
  g.add(signPost);

  return g;
}

/**
 * 可愛らしい丸いクレイ風お客さんメッシュ（カフェ来店表示用）
 */
export function buildGuestMesh(colorHex = 0x78a9d6) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 8, 14), clayMat(colorHex));
  body.position.y = 0.62;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), clayMat(0xffe1c6));
  head.position.y = 1.24;
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), clayMat(0x4a3326));
  hair.position.set(0, 1.26, -0.02);
  g.add(hair);

  // つぶらな両目
  const eyeMat = clayMat(0x2a1810, { noBump: true });
  [-0.09, 0.09].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eye.position.set(ex, 1.22, 0.24);
    g.add(eye);
  });

  return g;
}
