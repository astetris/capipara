import * as THREE from 'three';

const CAPY_VER = '1.6.0';
const textureCache = new Map();
const textureLoader = new THREE.TextureLoader();

function getCapyPhotoTexture(coatId) {
  const id = coatId || 'classic';
  if (textureCache.has(id)) return textureCache.get(id);
  const url = `./assets/capy/capy_${id}.png?v=${CAPY_VER}`;
  const tex = textureLoader.load(
    url,
    () => {},
    undefined,
    () => {
      if (id !== 'classic') {
        textureLoader.load(`./assets/capy/capy_classic.png?v=${CAPY_VER}`, (fb) => {
          fb.colorSpace = THREE.SRGBColorSpace;
          tex.image = fb.image;
          tex.needsUpdate = true;
        });
      }
    }
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(id, tex);
  return tex;
}

let sharedShadowTex = null;
function getSoftShadowTexture() {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  g.addColorStop(0, 'rgba(42, 26, 14, 0.42)');
  g.addColorStop(0.65, 'rgba(42, 26, 14, 0.16)');
  g.addColorStop(1, 'rgba(42, 26, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  sharedShadowTex = tex;
  return tex;
}

const SHARED_PLANE_GEO = new THREE.PlaneGeometry(1.85, 1.85);
const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(1.75, 1.15);

export class CapybaraActor {
  constructor(capyData, coatInfo) {
    this.capyId = capyData.id;
    this.coat = coatInfo;
    this.root = new THREE.Group();
    this.root.userData.capyId = capyData.id;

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

    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.85, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffd26e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.025;
    this.root.add(this.selectRing);

    this.billboard = new THREE.Group();
    this.root.add(this.billboard);

    this.rig = new THREE.Group();
    this.billboard.add(this.rig);

    this.flipGroup = new THREE.Group();
    this.rig.add(this.flipGroup);

    const tex = getCapyPhotoTexture(coatInfo?.id || 'classic');

    this.photoMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.44,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      depthWrite: true,
    });

    this.photoMesh = new THREE.Mesh(SHARED_PLANE_GEO, this.photoMat);
    this.photoMesh.position.set(0, 0.925, 0);
    this.photoMesh.userData.capyId = capyData.id;
    this.flipGroup.add(this.photoMesh);

    this.bodyMesh = this.photoMesh;
    this.headMesh = this.photoMesh;

    this.accessoryMount = new THREE.Group();
    this.accessoryMount.position.set(-0.36, 1.38, 0.08);
    this.flipGroup.add(this.accessoryMount);
    this.currentAccessoryId = null;

    this.time = Math.random() * 12;
    this.facingSign = Math.random() < 0.5 ? 1 : -1;
    this.squishVel = 0;
    this.squishAmount = 0;
    this.shakeTimer = 0;
    this.petBlissTimer = 0;

    this.posture = 'stand';
    this.sitBlend = 0;
    this.lieBlend = 0;

    this.targetPos = new THREE.Vector3();
    this.hasTarget = false;
    this.isMoving = false;
    this.moveSpeed = 0.42;
    this.inBath = false;
    this.sleeping = false;
    this.currentExpression = 'normal';

    this._tmpWorld = new THREE.Vector3();
    this._tmpCam = new THREE.Vector3();

    this.syncData(capyData, coatInfo);
  }

  setSelected(flag) {
    this.selectRing.material.opacity = flag ? 0.58 : 0.0;
  }

  triggerSquish(strength = 0.14) {
    this.squishVel = strength;
    this.petBlissTimer = 2.6;
  }

  triggerShake() {
    this.shakeTimer = 0.75;
  }

  setPosture(mode) {
    this.posture = mode;
    if (mode !== 'stand') this.hasTarget = false;
  }

  syncData(capyData, coatInfo) {
    const scaleMap = { baby: 0.72, young: 0.88, adult: 1.04, master: 1.14 };
    this.baseScale = scaleMap[capyData.stage] || 0.88;

    if (coatInfo && coatInfo.id !== this.coat?.id) {
      this.coat = coatInfo;
      const tex = getCapyPhotoTexture(coatInfo.id);
      this.photoMat.map = tex;
      this.photoMat.emissiveMap = tex;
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

    const addYuzu = (yOffset = 0.09, scale = 1.0) => {
      const yg = new THREE.Group();
      yg.position.set(0, yOffset, 0);
      yg.scale.setScalar(scale);

      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.115, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf4ae24, roughness: 0.56 })
      );
      fruit.scale.set(1.06, 0.92, 1.06);
      yg.add(fruit);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.015, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 })
      );
      stem.position.set(0, 0.115, 0);
      yg.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x589d47, roughness: 0.72 })
      );
      leaf.scale.set(1.35, 0.25, 0.72);
      leaf.position.set(0.056, 0.108, 0.01);
      leaf.rotation.z = 0.35;
      yg.add(leaf);
      return yg;
    };

    if (accId === 'yuzu_towel') {
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.21, 0.06, 18),
        new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.95 })
      );
      towel.scale.set(1.12, 1.0, 0.85);
      towel.position.set(0, 0.025, 0);
      this.accessoryMount.add(towel);
      this.accessoryMount.add(addYuzu(0.14, 0.9));
    } else if (accId === 'double_mikan') {
      this.accessoryMount.add(addYuzu(0.09, 0.92));
      this.accessoryMount.add(addYuzu(0.27, 0.7));
    } else if (accId === 'cafe_hat') {
      const hatGroup = new THREE.Group();
      hatGroup.rotation.z = 0.12;
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 22, 16),
        new THREE.MeshStandardMaterial({ color: 0x5a3723, roughness: 0.88 })
      );
      beret.scale.set(1.12, 0.42, 1.12);
      beret.position.set(0, 0.055, 0);
      hatGroup.add(beret);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.026, 10, 24),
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
        fl.position.set(Math.cos(ang) * 0.18, 0.02, Math.sin(ang) * 0.14);
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.048, 12, 10),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.75 })
        );
        petal.scale.set(1.1, 0.45, 1.1);
        const center = new THREE.Mesh(
          new THREE.SphereGeometry(0.018, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xfff8d6, roughness: 0.6 })
        );
        center.position.y = 0.016;
        fl.add(petal, center);
        ring.add(fl);
      }
      this.accessoryMount.add(ring);
    } else if (accId === 'rubber_duck') {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 })
      );
      body.scale.set(1.2, 0.85, 1.0);
      body.position.set(0, 0.08, 0);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.42 })
      );
      head.position.set(-0.06, 0.16, 0);
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.024, 0.06, 8),
        new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 })
      );
      beak.rotation.z = Math.PI / 2;
      beak.position.set(-0.13, 0.15, 0);
      dg.add(body, head, beak);
      this.accessoryMount.add(dg);
    } else if (accId === 'leaf_umbrella') {
      const ug = new THREE.Group();
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.016, 0.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 })
      );
      stem.position.set(0, 0.085, 0);
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshStandardMaterial({ color: 0x5ba349, roughness: 0.78, side: THREE.DoubleSide })
      );
      leaf.position.set(0, 0.1, 0);
      ug.add(stem, leaf);
      this.accessoryMount.add(ug);
    } else if (accId === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7c531, roughness: 0.35, metalness: 0.35 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.125, 0.1, 16), goldMat);
      base.position.y = 0.055;
      this.accessoryMount.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.085, 8), goldMat);
        tip.position.set(Math.cos(a) * 0.12, 0.13, Math.sin(a) * 0.12);
        this.accessoryMount.add(tip);
      }
    }
  }

  setMoveTarget(x, z, speed = 0.42) {
    this.posture = 'stand';
    this.moveSpeed = speed;
    this.targetPos.set(x, 0, z);
    this.hasTarget = true;
  }

  update(dt) {
    this.time += dt;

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

    this.isMoving = false;
    if (this.hasTarget && !this.inBath && !this.sleeping) {
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.14) {
        this.isMoving = true;
        const step = Math.min(dist, this.moveSpeed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;

        if (cam) {
          const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
          camRight.y = 0;
          camRight.normalize();
          const dotRight = dx * camRight.x + dz * camRight.z;
          if (Math.abs(dotRight) > 0.05) {
            this.facingSign = dotRight > 0 ? -1 : 1;
          }
        }
      } else {
        this.hasTarget = false;
      }
    }

    this.flipGroup.scale.x += (this.facingSign - this.flipGroup.scale.x) * Math.min(1, dt * 10);

    if (this.petBlissTimer > 0) this.petBlissTimer = Math.max(0, this.petBlissTimer - dt);

    const force = -115 * this.squishAmount - 13 * this.squishVel;
    this.squishVel += force * dt;
    this.squishAmount += this.squishVel * dt;

    const wantSit = !this.isMoving && !this.inBath && !this.sleeping && this.posture === 'sit' ? 1 : 0;
    const wantLie = !this.isMoving && !this.inBath && (this.sleeping || this.posture === 'lie') ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * Math.min(1, dt * 3.0);
    this.lieBlend += (wantLie - this.lieBlend) * Math.min(1, dt * 2.8);

    const breathe = Math.sin(this.time * (this.sleeping ? 1.0 : 1.5)) * 0.014;
    const sc = this.baseScale || 1;
    const cozySquashY = 1 - 0.08 * this.sitBlend - 0.16 * this.lieBlend;
    const cozyStretchX = 1 + 0.04 * this.sitBlend + 0.08 * this.lieBlend;

    this.rig.scale.set(
      (1 + this.squishAmount * 0.35 - breathe * 0.3) * cozyStretchX * sc,
      (1 - this.squishAmount * 0.38 + breathe) * cozySquashY * sc,
      sc
    );

    this.shadowMesh.visible = !this.inBath;
    this.shadowMesh.scale.setScalar(sc * (1 + 0.06 * this.lieBlend));

    if (this.inBath) {
      this.rig.position.y = -0.32 + Math.sin(this.time * 1.1) * 0.02;
      this.rig.rotation.z = Math.sin(this.time * 0.7) * 0.025;
    } else if (this.isMoving) {
      const cadence = this.moveSpeed > 0.85 ? 9.5 : 5.2;
      const w = Math.sin(this.time * cadence);
      this.rig.position.y = Math.abs(w) * 0.045;
      this.rig.rotation.z = w * 0.032;
    } else if (this.posture === 'graze' || this.currentExpression === 'munch') {
      const chew = Math.sin(this.time * 7.2) * 0.012;
      this.rig.position.y = -0.05 + chew;
      this.rig.rotation.z = this.facingSign * 0.06 + chew;
    } else {
      const blissTilt = this.petBlissTimer > 0 ? -this.facingSign * 0.05 : 0;
      this.rig.position.y = -0.06 * this.sitBlend - 0.12 * this.lieBlend;
      this.rig.rotation.z += (blissTilt - this.rig.rotation.z) * Math.min(1, dt * 4);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.rig.rotation.z += Math.sin(this.time * 38) * 0.08 * (this.shakeTimer / 0.75);
    }
  }

  getHeadWorldPosition() {
    const v = new THREE.Vector3(-0.32 * this.facingSign, 1.55 * (this.baseScale || 1), 0.1);
    return this.root.localToWorld(v);
  }

  dispose() {
    this.photoMat.dispose();
    this.shadowMesh.material.dispose();
    this.selectRing.material.dispose();
  }
}
