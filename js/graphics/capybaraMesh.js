import * as THREE from 'three';

const CAPY_VER = '1.6.1';
const textureCache = new Map();
const textureLoader = new THREE.TextureLoader();

function loadCapyTex(coatId, blink = false) {
  const id = coatId || 'classic';
  const key = blink ? `${id}_blink` : id;
  if (textureCache.has(key)) return textureCache.get(key);
  const suffix = blink ? '_blink' : '';
  const url = `./assets/capy/capy_${id}${suffix}.png?v=${CAPY_VER}`;
  const tex = textureLoader.load(
    url,
    () => {},
    undefined,
    () => {
      textureLoader.load(`./assets/capy/capy_classic.png?v=${CAPY_VER}`, (fb) => {
        fb.colorSpace = THREE.SRGBColorSpace;
        tex.image = fb.image;
        tex.needsUpdate = true;
      });
    }
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

let sharedShadowTex = null;
function getSoftShadowTexture() {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(38, 22, 10, 0.40)');
  g.addColorStop(0.62, 'rgba(38, 22, 10, 0.14)');
  g.addColorStop(1, 'rgba(38, 22, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(c);
  return sharedShadowTex;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gauss(x, mu, sigma) {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

const PLANE_SIZE = 1.88;
const GRID_SEGS = 22;
const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(1.7, 1.05);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

    // 地面の柔らかいコンタクトシャドウ
    this.shadowMesh = new THREE.Mesh(
      SHARED_SHADOW_GEO,
      new THREE.MeshBasicMaterial({
        map: getSoftShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.02;
    this.root.add(this.shadowMesh);

    // 選択リング
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.84, 36),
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

    // カメラ水平追従ビルボード
    this.billboard = new THREE.Group();
    this.root.add(this.billboard);

    this.rig = new THREE.Group();
    this.billboard.add(this.rig);

    this.flipGroup = new THREE.Group();
    this.rig.add(this.flipGroup);

    // 個体ごとの可動22x22メッシュ（Live2D風スキン変形用）
    this.meshGeo = new THREE.PlaneGeometry(PLANE_SIZE, PLANE_SIZE, GRID_SEGS, GRID_SEGS);
    this._precomputeRigWeights();

    this.openTex = loadCapyTex(coatInfo?.id || 'classic', false);
    this.blinkTex = loadCapyTex(coatInfo?.id || 'classic', true);
    this.showingBlink = false;

    this.photoMat = new THREE.MeshStandardMaterial({
      map: this.openTex,
      emissiveMap: this.openTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.42,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.18,
      side: THREE.DoubleSide,
      depthWrite: true,
    });

    this.photoMesh = new THREE.Mesh(this.meshGeo, this.photoMat);
    this.photoMesh.position.set(0, PLANE_SIZE * 0.5, 0);
    this.photoMesh.userData.capyId = capyData.id;
    this.flipGroup.add(this.photoMesh);

    this.bodyMesh = this.photoMesh;
    this.headMesh = this.photoMesh;

    // 頭上アクセサリー用スロット（頭の動きに完全追従）
    this.accBaseLocal = new THREE.Vector3(-0.33, 1.38, 0.07);
    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.copy(this.accBaseLocal);
    this.flipGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    // アニメーション＆元気行動ステート
    this.time = Math.random() * 14;
    this.walkPhase = Math.random() * 6;
    this.walkBlend = 0;
    this.facingSign = Math.random() < 0.5 ? 1 : -1;

    this.blinkTimer = 2.6 + Math.random() * 3.8;
    this.isBlinking = false;
    this.earWiggle = 0;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;
    this.headPitch = 0;
    this.headPitchTarget = 0;
    this.headIdleTimer = 1.8 + Math.random() * 2.4;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.85;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this._tmpWorld = new THREE.Vector3();
    this._tmpCam = new THREE.Vector3();

    this.syncData(capyData, coatInfo);
  }

  /**
   * 22x22グリッドの各頂点に対して、前脚2本・後脚2本・頭/首・鼻先・耳・胴体の
   * スキンウェイトを事前計算（毎フレーム超高速にLive2D風変形するため）
   */
  _precomputeRigWeights() {
    const pos = this.meshGeo.attributes.position;
    const uv = this.meshGeo.attributes.uv;
    const count = pos.count;

    this.basePos = new Float32Array(pos.array);
    this.wLegFR = new Float32Array(count); // 左前（奥）
    this.wLegFL = new Float32Array(count); // 右前（手前）
    this.wLegBR = new Float32Array(count); // 左後（奥）
    this.wLegBL = new Float32Array(count); // 右後（手前）
    this.wHead  = new Float32Array(count);
    this.wSnout = new Float32Array(count);
    this.wEar   = new Float32Array(count);
    this.wTorso = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const u = uv.getX(i); // 0=左(鼻側) .. 1=右(お尻側)
      const v = uv.getY(i); // 0=足元 .. 1=頭頂

      // 脚の縦方向ウェイト（足元ほど大きく揺れ、付け根 v=0.38 でゼロになる）
      const legV = smoothstep(0.39, 0.06, v);
      this.wLegFR[i] = legV * gauss(u, 0.32, 0.075);
      this.wLegFL[i] = legV * gauss(u, 0.47, 0.085);
      this.wLegBR[i] = legV * gauss(u, 0.66, 0.085);
      this.wLegBL[i] = legV * gauss(u, 0.81, 0.095);

      // 頭＆首（左側上部）
      this.wHead[i] = smoothstep(0.50, 0.24, u) * smoothstep(0.34, 0.56, v);

      // 鼻先（クンクン＆もぐもぐ用）
      this.wSnout[i] = smoothstep(0.28, 0.12, u) * gauss(v, 0.58, 0.12);

      // 耳（ピクピク用）
      this.wEar[i] = gauss(u, 0.33, 0.10) * smoothstep(0.70, 0.85, v);

      // 胴体（呼吸＆ぷに弾力）
      this.wTorso[i] = smoothstep(0.26, 0.54, v);
    }
  }

  _setEyeState(closed) {
    if (this.showingBlink === closed) return;
    this.showingBlink = closed;
    const t = closed ? this.blinkTex : this.openTex;
    this.photoMat.map = t;
    this.photoMat.emissiveMap = t;
    this.photoMat.needsUpdate = true;
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.58 : 0.0;
  }

  triggerHop(strength = 0.22) {
    if (this.inBath) return;
    this.hopVel = Math.max(this.hopVel, strength * 14);
    this.squishVel = -0.18;
    this.earWiggle = 0.95;
  }

  triggerSquish(strength = 0.16) {
    this.squishVel = strength;
    this.petBlissTimer = 2.6;
    this.earWiggle = 1.0;
    if (!this.inBath && !this.sleeping) {
      this.hopVel = Math.max(this.hopVel, 2.4);
    }
  }

  triggerShake() {
    this.shakeTimer = 0.85;
    this.earWiggle = 1.0;
  }

  setPosture(mode) {
    this.posture = mode;
    if (mode !== 'stand') this.hasTarget = false;
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.74, young: 0.88, adult: 1.04, master: 1.14 };
    this.baseScale = scaleMap[capyData.stage] || 0.88;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      this.openTex = loadCapyTex(coatInfo.id, false);
      this.blinkTex = loadCapyTex(coatInfo.id, true);
      const t = this.showingBlink ? this.blinkTex : this.openTex;
      this.photoMat.map = t;
      this.photoMat.emissiveMap = t;
      this.photoMat.needsUpdate = true;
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
    } else if (this.inBath) {
      expr = 'blissful';
    } else if (this.posture === 'graze') {
      expr = 'munch';
    } else if (capyData.hunger < 25 || capyData.clean < 25) {
      expr = 'pout';
    } else if (capyData.bond >= 80 && capyData.hunger > 70) {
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
        new THREE.SphereGeometry(0.11, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf4ae24, roughness: 0.56 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.015, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.11, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x589d47, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.054, 0.102, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.20, 0.058, 18),
        new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.95 })
      );
      towel.scale.set(1.12, 1.0, 0.85);
      towel.position.set(0, 0.022, 0);
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.135, 0.9));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.085, 0.9));
      this.accessoryMount.add(addYuzu(0.26, 0.68));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = 0.12;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x5a3723, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.05, 0);
      hatGroup.add(beret);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.165, 0.024, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf4dec1, roughness: 0.88 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.005, 0);
      hatGroup.add(band);
      this.accessoryMount.add(hatGroup);
    } else if (accId === 'flower_crown') {
      const ring = new THREE.Group();
      const flowerColors = [0x7cc4fa, 0x9bd7ff, 0x62b0f0];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fl = new THREE.Group();
        fl.position.set(Math.cos(ang) * 0.17, 0.02, Math.sin(ang) * 0.13);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.046, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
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
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      body.scale.set(1.2, 0.85, 1.0);
      body.position.set(0, 0.075, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 }));
      head.position.set(-0.055, 0.15, 0);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 8), new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 }));
      beak.rotation.z = Math.PI / 2;
      beak.position.set(-0.12, 0.145, 0);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.19, 8), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 }));
      stem.position.set(0, 0.08, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0x5ba349, roughness: 0.78, side: THREE.DoubleSide }));
      leaf.position.set(0, 0.095, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.095, 16), goldMat);
      base.position.y = 0.05;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.08, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.115, 0.125, Math.sin(a) * 0.115);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.88) {
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  update(dt) {
    this.time += dt;

    // 1. カメラ水平ビルボード追従
    const cam = window.__capiparaCamera;
    if (cam) {
      this.root.getWorldPosition(this._tmpWorld);
      cam.getWorldPosition(this._tmpCam);
      const camYaw = Math.atan2(
        this._tmpCam.x - this._tmpWorld.x,
        this._tmpCam.z - this._tmpWorld.z
      );
      this.billboard.rotation.y = camYaw - this.root.rotation.y;
    }

    // 2. 生き生きとした移動＆方向転換
    this.isMoving = false;
    if (this.hasTarget && !this.inBath && !this.sleeping) {
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        this.isMoving = true;
        const step = Math.min(dist, this.moveSpeed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;

        if (cam) {
          const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
          camRight.y = 0;
          camRight.normalize();
          const dotRight = dx * camRight.x + dz * camRight.z;
          if (Math.abs(dotRight) > 0.04) {
            this.facingSign = dotRight > 0 ? -1 : 1;
          }
        }
      } else {
        this.hasTarget = false;
      }
    }

    // 左右反転を滑らかに補間
    this.flipGroup.scale.x += (this.facingSign - this.flipGroup.scale.x) * Math.min(1, dt * 11);

    // 3. まばたき・閉じ目テクスチャ切替
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.16 : 2.6 + Math.random() * 4.2;
    }
    if (this.petBlissTimer > 0) this.petBlissTimer = Math.max(0, this.petBlissTimer - dt);

    const eyesClosed =
      this.sleeping ||
      this.inBath ||
      this.petBlissTimer > 0 ||
      this.currentExpression === 'blissful' ||
      this.currentExpression === 'sleep' ||
      this.isBlinking;
    this._setEyeState(eyesClosed);

    // 4. ホップ物理・弾力・歩行サイクル
    if (this.hopY > 0 || this.hopVel !== 0) {
      this.hopVel -= 14.5 * dt;
      this.hopY += this.hopVel * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopVel = 0;
        this.squishVel = 0.16; // 着地でぽよん！
      }
    }

    const force = -125 * this.squishAmount - 13 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    this.walkBlend += ((this.isMoving ? 1 : 0) - this.walkBlend) * Math.min(1, dt * 10);
    if (this.walkBlend > 0.01) {
      const freq = this.moveSpeed > 1.1 ? 12.5 : 8.8;
      this.walkPhase += dt * freq;
    }

    // 頭の自然な動き目標（草はみ・なでうっとり・キョロキョロ・歩行うなずき）
    this.headIdleTimer -= dt;
    if (this.headIdleTimer <= 0) {
      this.headIdleTimer = 1.6 + Math.random() * 2.5;
      this.headPitchTarget = (Math.random() - 0.45) * 0.15;
    }

    let desiredHeadPitch = this.headPitchTarget;
    if (this.petBlissTimer > 0) desiredHeadPitch = -0.18; // うっとり上向き
    else if (this.inBath) desiredHeadPitch = -0.12 + Math.sin(this.time * 0.9) * 0.04;
    else if (this.sleeping) desiredHeadPitch = 0.18;
    else if (this.posture === 'graze' || this.currentExpression === 'munch') {
      desiredHeadPitch = 0.30 + Math.sin(this.time * 9.0) * 0.045;
    } else if (this.isMoving) {
      desiredHeadPitch = 0.04 + Math.sin(this.walkPhase * 2) * 0.065;
    }
    this.headPitch += (desiredHeadPitch - this.headPitch) * Math.min(1, dt * 6.5);

    if (this.earWiggle <= 0.01 && Math.random() < 0.008) {
      this.earWiggle = 0.75;
    }
    if (this.earWiggle > 0.01) {
      this.earWiggle = Math.max(0, this.earWiggle - dt * 2.6);
    }

    // 5. 座り・伏せ補間
    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 4.0);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 3.5);

    // 6. Live2D風 22x22 頂点スキン変形（4本脚の歩行＋首の回転＋鼻クンクン＋耳ピク＋呼吸！）
    const pos = this.meshGeo.attributes.position;
    const base = this.basePos;
    const count = pos.count;

    const pFL = this.walkPhase;
    const pFR = this.walkPhase + Math.PI;
    const pBL = this.walkPhase + Math.PI * 1.2;
    const pBR = this.walkPhase + Math.PI * 0.2;

    const strideX = 0.135 * this.walkBlend;
    const liftY = 0.09 * this.walkBlend;

    const flDx = Math.sin(pFL) * strideX;
    const flDy = Math.max(0, Math.cos(pFL)) * liftY;
    const frDx = Math.sin(pFR) * strideX;
    const frDy = Math.max(0, Math.cos(pFR)) * liftY;
    const blDx = Math.sin(pBL) * strideX;
    const blDy = Math.max(0, Math.cos(pBL)) * liftY;
    const brDx = Math.sin(pBR) * strideX;
    const brDy = Math.max(0, Math.cos(pBR)) * liftY;

    // 頭の回転ピボット（平面中心基準：首の付け根あたり）
    const pivotX = -0.10;
    const pivotY = 0.12;
    const headAng = this.headPitch; // 正で左向き頭が下へ下がる（左向き画像なので+角度=反時計回り=下向き！）
    const cosH = Math.cos(headAng);
    const sinH = Math.sin(headAng);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.4 : 2.2)) * 0.018;
    const isChewing = this.posture === 'graze' || this.currentExpression === 'munch';
    const sniffAmp = isChewing ? 0.032 : 0.008;
    const sniffY = Math.sin(this.time * (isChewing ? 13.0 : 4.2)) * sniffAmp;
    const earFlickY = Math.sin(this.time * 32.0) * 0.038 * this.earWiggle;

    // 座り/伏せ時の脚の折り畳み量
    const tuckFrontY = 0.16 * this.lieBlend;
    const tuckBackY = 0.15 * Math.max(this.sitBlend, this.lieBlend);

    for (let i = 0; i < count; i++) {
      let x = base[i * 3];
      let y = base[i * 3 + 1];
      const z = base[i * 3 + 2];

      // 4本脚の歩行＆折り畳み変形
      const wfl = this.wLegFL[i];
      const wfr = this.wLegFR[i];
      const wbl = this.wLegBL[i];
      const wbr = this.wLegBR[i];

      x += wfl * flDx + wfr * frDx + wbl * blDx + wbr * brDx;
      y += wfl * (flDy + tuckFrontY) + wfr * (frDy + tuckFrontY) + wbl * (blDy + tuckBackY) + wbr * (brDy + tuckBackY);

      // 頭＆首のスムーズ回転
      const wh = this.wHead[i];
      if (wh > 0.001) {
        const rx = x - pivotX;
        const ry = y - pivotY;
        const nx = pivotX + rx * cosH - ry * sinH;
        const ny = pivotY + rx * sinH + ry * cosH;
        x += (nx - x) * wh;
        y += (ny - y) * wh;
      }

      // 鼻先のもぐもぐ・クンクン＆耳ピクピク＆呼吸
      y += this.wSnout[i] * sniffY + this.wEar[i] * earFlickY + this.wTorso[i] * breathe;

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;

    // 頭上アクセサリーも頭の回転にピタッと同期！
    const ax = this.accBaseLocal.x - pivotX;
    const ay = (this.accBaseLocal.y - PLANE_SIZE * 0.5) - pivotY;
    this.accessoryMount.position.set(
      pivotX + ax * cosH - ay * sinH,
      PLANE_SIZE * 0.5 + pivotY + ax * sinH + ay * cosH + breathe,
      this.accBaseLocal.z
    );
    this.accessoryMount.rotation.z = headAng * 0.9;

    // 7. 全体のホップ・スケール・入浴・身震い
    const sc = this.baseScale || 1;
    const hopStretch = Math.max(0, this.hopY * 0.25);
    this.rig.scale.set(
      (1 + this.squishAmount * 0.32 - hopStretch * 0.35) * sc,
      (1 - this.squishAmount * 0.34 + hopStretch * 0.4) * sc,
      sc
    );

    const walkBob = Math.abs(Math.sin(this.walkPhase)) * 0.055 * this.walkBlend;
    this.shadowMesh.visible = !this.inBath;
    const shadowFade = Math.max(0.55, 1 - this.hopY * 0.6);
    this.shadowMesh.scale.setScalar(sc * shadowFade);

    if (this.inBath) {
      this.rig.position.y = -0.34 + Math.sin(this.time * 1.3) * 0.024;
      this.rig.rotation.z = Math.sin(this.time * 0.8) * 0.028;
    } else {
      const sitDrop = -0.09 * this.sitBlend - 0.16 * this.lieBlend;
      this.rig.position.y = sitDrop + walkBob + this.hopY;
      this.rig.rotation.z = Math.sin(this.walkPhase) * 0.03 * this.walkBlend;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.rig.rotation.z += Math.sin(this.time * 42) * 0.1 * (this.shakeTimer / 0.85);
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(-0.34 * this.facingSign, (1.52 + this.hopY) * (this.baseScale || 1), 0.1);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.meshGeo.dispose();
    this.photoMat.dispose();
    this.shadowMesh.material.dispose();
    this.selectRing.material.dispose();
  }
}
