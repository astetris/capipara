import * as THREE from 'three';

function createSoftCircleTexture(innerColor, outerColor) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmojiSpriteTexture(emoji) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.font = '68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 48, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.fxLayer = document.getElementById('world-fx-layer');

    this.textures = {
      steam: createSoftCircleTexture('rgba(255,255,255,0.68)', 'rgba(255,255,255,0)'),
      heart: createEmojiSpriteTexture('🧡'),
      sparkle: createEmojiSpriteTexture('✨'),
      splash: createEmojiSpriteTexture('💧'),
      coin: createEmojiSpriteTexture('🪙'),
      zzz: createEmojiSpriteTexture('💤'),
      music: createEmojiSpriteTexture('🎵'),
    };
  }

  spawnSteam(origin) {
    const mat = new THREE.SpriteMaterial({
      map: this.textures.steam,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(
      origin.x + (Math.random() - 0.5) * 1.4,
      origin.y + 0.15,
      origin.z + (Math.random() - 0.5) * 1.4
    );
    const baseSize = 0.45 + Math.random() * 0.35;
    sp.scale.set(baseSize, baseSize, 1);
    this.scene.add(sp);

    this.particles.push({
      sprite: sp,
      vx: (Math.random() - 0.5) * 0.18,
      vy: 0.55 + Math.random() * 0.3,
      vz: (Math.random() - 0.5) * 0.18,
      age: 0,
      life: 2.1 + Math.random() * 0.9,
      grow: 0.45,
      startOpacity: 0.48,
    });
  }

  spawnBurst(type, origin, count = 5) {
    const tex = this.textures[type] || this.textures.sparkle;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(
        origin.x + (Math.random() - 0.5) * 0.7,
        origin.y + Math.random() * 0.4,
        origin.z + (Math.random() - 0.5) * 0.7
      );
      const sz = 0.36 + Math.random() * 0.18;
      sp.scale.set(sz, sz, 1);
      this.scene.add(sp);

      this.particles.push({
        sprite: sp,
        vx: (Math.random() - 0.5) * 0.85,
        vy: 0.95 + Math.random() * 0.75,
        vz: (Math.random() - 0.5) * 0.85,
        age: 0,
        life: 0.95 + Math.random() * 0.45,
        grow: 0.12,
        startOpacity: 1.0,
      });
    }
  }

  /**
   * 3Dワールド座標を画面座標に投影してポップアップ文字を表示
   */
  spawnFloatingText(worldPos, text, camera, color = '#FFF8E8') {
    if (!this.fxLayer || !camera) return;
    const p = worldPos.clone().project(camera);
    if (p.z > 1) return;
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.fxLayer.appendChild(el);
    setTimeout(() => el.remove(), 1350);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const ratio = p.age / p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.sprite.scale.x += p.grow * dt;
      p.sprite.scale.y += p.grow * dt;
      p.sprite.material.opacity = p.startOpacity * (1 - ratio);
    }
  }
}
