/**
 * 位图贴图加载：真实拍摄的 PBR 素材（ambientCG，CC0），已本地化到 assets/tex/。
 * 站点 CSP 为 img-src 'self'，所以只能同源加载；加载失败时 world.js 会退回程序化纹理。
 */
import * as THREE from '../../vendor/three/three.module.js';

const FILES = {
  floor: 'assets/tex/floor.webp',
  wall: 'assets/tex/wall.webp',
  door: 'assets/tex/door.webp',
  tunnel: 'assets/tex/tunnel.webp',
  linen: 'assets/tex/linen.webp',
  panel: 'assets/tex/panel.webp',
};

export async function loadMaps() {
  const loader = new THREE.TextureLoader();
  const out = {};
  await Promise.all(Object.entries(FILES).map(async ([key, url]) => {
    try {
      const t = await loader.loadAsync(url);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      if (key === 'linen') t.repeat.set(2, 2.6);
      if (key === 'panel') t.repeat.set(1.5, 1.2);
      out[key] = t;
    } catch (err) {
      console.warn('[maps] 贴图缺失，退回程序化：', key, err);
    }
  }));
  return out;
}
