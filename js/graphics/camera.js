import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class CameraRig {
  constructor(domElement) {
    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      90
    );
    this.camera.position.set(0, 4.2, 7.6);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.55;
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 13.5;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.465; // 床下めり込み防止
    this.controls.target.set(0, 0.9, 0);

    // 空間境界（壁・天井めり込み防止の自動クランプ領域）
    this.bounds = {
      minX: -9.5,
      maxX: 9.5,
      minY: 0.75,
      maxY: 9.5,
      minZ: -9.5,
      maxZ: 10.5,
    };

    // 滑らかなカメラ遷移用ターゲット
    this.transition = null;
    this.defaultPreset = {
      pos: new THREE.Vector3(0, 4.2, 7.6),
      target: new THREE.Vector3(0, 0.85, 0),
    };
  }

  setScenePreset(sceneKey, immediate = false) {
    if (sceneKey === 'park') {
      this.defaultPreset = {
        pos: new THREE.Vector3(0.4, 4.6, 8.9),
        target: new THREE.Vector3(0, 0.75, -0.3),
      };
      this.controls.maxDistance = 15.5;
    } else if (sceneKey === 'cafe') {
      this.defaultPreset = {
        pos: new THREE.Vector3(0.5, 5.4, 9.6),
        target: new THREE.Vector3(0, 0.9, -0.4),
      };
      this.controls.maxDistance = 15.0;
    } else {
      this.defaultPreset = {
        pos: new THREE.Vector3(0, 4.1, 7.4),
        target: new THREE.Vector3(0, 0.85, 0),
      };
      this.controls.maxDistance = 13.0;
    }

    if (immediate) {
      this.camera.position.copy(this.defaultPreset.pos);
      this.controls.target.copy(this.defaultPreset.target);
      this.transition = null;
      this.controls.update();
    } else {
      this.flyTo(this.defaultPreset.pos, this.defaultPreset.target, 0.75);
    }
  }

  resetView() {
    this.flyTo(this.defaultPreset.pos, this.defaultPreset.target, 0.55);
  }

  focusOnPoint(point, distance = 3.6, heightOffset = 1.15) {
    const dir = new THREE.Vector3()
      .subVectors(this.camera.position, this.controls.target)
      .setY(0)
      .normalize();
    if (dir.lengthSq() < 0.01) dir.set(0.25, 0, 1).normalize();
    const nextTarget = new THREE.Vector3(point.x, point.y + 0.55, point.z);
    const nextPos = new THREE.Vector3(
      point.x + dir.x * distance,
      Math.max(1.3, point.y + heightOffset),
      point.z + dir.z * distance
    );
    this.flyTo(nextPos, nextTarget, 0.6);
  }

  flyTo(pos, target, duration = 0.65) {
    this.transition = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: pos.clone(),
      endTarget: target.clone(),
      elapsed: 0,
      duration,
    };
  }

  update(dt) {
    if (this.transition) {
      this.transition.elapsed += dt;
      const rawT = Math.min(1, this.transition.elapsed / this.transition.duration);
      const t = 1 - Math.pow(1 - rawT, 3); // easeOutCubic
      this.camera.position.lerpVectors(this.transition.startPos, this.transition.endPos, t);
      this.controls.target.lerpVectors(this.transition.startTarget, this.transition.endTarget, t);
      if (rawT >= 1) this.transition = null;
    }

    this.controls.update();

    // ターゲットの移動範囲制限
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -4.8, 4.8);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.3, 2.8);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -4.8, 4.8);

    // 壁・床めり込み防止の自動クランプ（必要時は自然にズームイン）
    const p = this.camera.position;
    p.x = THREE.MathUtils.clamp(p.x, this.bounds.minX, this.bounds.maxX);
    p.y = THREE.MathUtils.clamp(p.y, this.bounds.minY, this.bounds.maxY);
    p.z = THREE.MathUtils.clamp(p.z, this.bounds.minZ, this.bounds.maxZ);
  }
}
