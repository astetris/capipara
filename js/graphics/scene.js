import * as THREE from 'three';

export function createRendererAndScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // フォトモードPNG保存をスマホでも確実にする
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdcf0fa);
  scene.fog = new THREE.FogExp2(0xe8f3f8, 0.022);

  let highQuality = true;

  function applyPixelRatio() {
    const cap = highQuality ? 2.0 : 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  function resize(camera) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    applyPixelRatio();
    renderer.setSize(w, h, false);
    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  }

  function setQuality(isHigh) {
    highQuality = !!isHigh;
    renderer.shadowMap.enabled = highQuality;
    applyPixelRatio();
  }

  applyPixelRatio();
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  return { renderer, scene, resize, setQuality };
}
