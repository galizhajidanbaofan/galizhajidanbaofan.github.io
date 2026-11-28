import * as THREE from '../../vendor/three/three.module.js';

/* ──────────────────────────────────────────────
   整列车共用的一条隧道。
   每节车各建一条、三条平面叠在同一处会互相穿插闪面。
   ────────────────────────────────────────────── */

const TUN_X = 4.6;
const GAP = 9;
const SPEED = 6.5;
const TILE = 6.86; // 贴图一个循环对应的世界长度（米）

function paintWall() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 256;
  const g = cv.getContext('2d');

  // 视口只落在 canvas 第 117~156 行，亮度与细节都压在这一带
  const vg = g.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0, '#0f141a');
  vg.addColorStop(0.30, '#232b35');
  vg.addColorStop(0.44, '#54616f');
  vg.addColorStop(0.58, '#3b4550');
  vg.addColorStop(0.74, '#252d36');
  vg.addColorStop(1, '#141920');
  g.fillStyle = vg;
  g.fillRect(0, 0, 1024, 256);

  // 电缆桥架与检修平台的水平线
  g.fillStyle = 'rgba(8,11,15,0.78)';
  g.fillRect(0, 108, 1024, 5);
  g.fillStyle = 'rgba(170,190,212,0.14)';
  g.fillRect(0, 106, 1024, 2);
  g.fillStyle = 'rgba(6,9,12,0.62)';
  g.fillRect(0, 152, 1024, 4);
  g.fillStyle = 'rgba(190,206,226,0.10)';
  g.fillRect(0, 151, 1024, 1);
  g.fillStyle = 'rgba(10,13,17,0.5)';
  g.fillRect(0, 196, 1024, 3);

  for (let x = 0; x < 1024; x += 256) {
    g.fillStyle = 'rgba(9,12,16,0.85)';
    g.fillRect(x, 0, 7, 256);
    g.fillStyle = 'rgba(150,172,196,0.10)';
    g.fillRect(x + 7, 0, 2, 256);
  }

  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 1024, y = rnd() * 256;
    const w = 6 + rnd() * 46, h = 3 + rnd() * 26;
    g.fillStyle = rnd() > 0.55 ? 'rgba(38,48,58,0.55)' : 'rgba(74,86,99,0.30)';
    g.fillRect(x, y, w, h);
  }
  return cv;
}

export function buildTunnel(scene, opts = {}) {
  const z = opts.z || 0;
  const len = opts.len || 80;

  const group = new THREE.Group();
  group.name = 'tunnel';
  group.position.z = z;

  const cv = paintWall();
  const LAMP_SPAN = len + 36;      // 灯铺得比车长一些，滚动时两端不会露空
  const PL = LAMP_SPAN + GAP * 4;  // 墙面再长两倍灯距，灯滚到边上也还在墙上
  const repeatX = PL / TILE;

  const walls = [];
  for (const side of [-1, 1]) {
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(PL, 5.0), mat);
    wall.position.set(side * TUN_X, 1.5, 0);
    wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(wall);
    walls.push({ tex, dir: side < 0 ? 1 : -1 });
  }

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  {
    const gg = glowCanvas.getContext('2d');
    const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(214,230,248,0.75)');
    gr.addColorStop(0.3, 'rgba(150,178,208,0.34)');
    gr.addColorStop(0.66, 'rgba(104,134,168,0.10)');
    gr.addColorStop(1, 'rgba(80,110,150,0)');
    gg.fillStyle = gr;
    gg.fillRect(0, 0, 128, 128);
  }
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowMat = new THREE.MeshBasicMaterial({
    map: glowTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, opacity: 0.42,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xd8e7f8 });

  const lampGroup = new THREE.Group();
  group.add(lampGroup);

  const half = LAMP_SPAN / 2;
  for (const side of [-1, 1]) {
    for (let lampZ = -half; lampZ <= half; lampZ += GAP) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.46), lampMat);
      strip.position.set(side * (TUN_X - 0.05), 1.52, lampZ);
      lampGroup.add(strip);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), glowMat);
      glow.position.set(side * (TUN_X - 0.09), 1.52, lampZ);
      glow.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      lampGroup.add(glow);
    }
  }

  scene.add(group);

  let scroll = 0;
  function update(dt) {
    scroll = (scroll + dt * SPEED) % GAP;
    lampGroup.position.z = -scroll;
    for (const w of walls) {
      w.tex.offset.x = (w.tex.offset.x + w.dir * (dt * SPEED) / TILE) % 1;
    }
  }

  return { root: group, update };
}
