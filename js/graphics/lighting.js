import * as THREE from 'three';
import { getLightingPalette } from '../core/clock.js?v=2.3.1';

export class LightingRig {
  constructor(scene) {
    this.scene = scene;

    // 柔らかいクレイ陰影のための環境光
    this.hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xc7a782, 0.95);
    this.hemiLight.position.set(0, 18, 0);
    scene.add(this.hemiLight);

    // 影を落とす主光（1灯のみに限定してモバイル負荷を軽減）
    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 1.45);
    this.sunLight.position.set(7, 13, 8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 36;
    const d = 10.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    scene.add(this.sunLight);

    // 反対側からのほのかな照り返し（影が黒く潰れないようにする）
    this.fillLight = new THREE.DirectionalLight(0xffeedd, 0.32);
    this.fillLight.position.set(-8, 5, -7);
    scene.add(this.fillLight);

    // 夕方〜夜に自動でともる暖色ポイントライト
    this.warmLamp = new THREE.PointLight(0xffbe73, 0, 15, 1.5);
    this.warmLamp.position.set(0, 3.6, 0.4);
    scene.add(this.warmLamp);

    this.extraLamps = [];
    this.lastHour = -1;
  }

  registerExtraLamp(light, baseIntensity = 1.1) {
    this.extraLamps.push({ light, baseIntensity });
  }

  clearExtraLamps() {
    this.extraLamps = [];
  }

  updateByTime(decimalHour, force = false) {
    if (!force && Math.abs(decimalHour - this.lastHour) < 0.005) return;
    this.lastHour = decimalHour;

    const pal = getLightingPalette(decimalHour);

    this.scene.background?.setHex(pal.skyHex);
    if (this.scene.fog) {
      if (!window.__capiparaUltra) this.scene.fog.color?.setHex(pal.fogHex);
    }

    this.hemiLight.color.setHex(pal.hemiSkyHex);
    this.hemiLight.groundColor.setHex(pal.hemiGroundHex);
    this.hemiLight.intensity = pal.hemiIntensity;

    this.sunLight.color.setHex(pal.sunHex);
    this.sunLight.intensity = pal.sunIntensity;
    this.sunLight.position.set(pal.sunPos[0], pal.sunPos[1], pal.sunPos[2]);

    this.warmLamp.intensity = pal.lampIntensity * 1.15;
    for (const item of this.extraLamps) {
      item.light.intensity = pal.lampIntensity * item.baseIntensity;
    }
  }
}
