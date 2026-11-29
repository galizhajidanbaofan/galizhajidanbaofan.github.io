/**
 * 车厢场景装配：渲染器、光照、玩家、视线提示。
 * 这一版只做到「能走、能看、视线会提示」，检视面板留到下一轮。
 */
import * as THREE from '../../vendor/three/three.module.js';
import { buildSeatedCar } from './world.js';
import { buildSleeperCar } from './sleeper.js';
import { buildDiningCar } from './dining.js';
import { buildTunnel } from './tunnel.js';
import { loadMaps } from './maps.js';
import { Player } from './player.js';
import { CLUES } from './clues.js';
import { dustTexture } from './textures.js';

const canvas = document.getElementById('gl');
const isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || ('ontouchstart' in window);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.6 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06080b);
scene.fog = new THREE.Fog(0x06080b, 9, 32);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.04, 140);

const ambient = new THREE.AmbientLight(0x3d4a5c, 0.62);
const hemi = new THREE.HemisphereLight(0x9db2cc, 0x1f242a, 0.55);
scene.add(ambient, hemi);

const maps = await loadMaps();
const car = buildSeatedCar(scene, maps);

// 卧铺车厢接在硬座车头那一侧，中间留一道风挡
const GAP = 1.0;
const CAR_L = 22.4;
const SLEEPER_Z = -(CAR_L + GAP);
const DINING_Z = -(2 * CAR_L + 2 * GAP);
const sleeper = buildSleeperCar(scene, maps);
sleeper.root.position.z = SLEEPER_Z;

// 餐车再接一节，挂在卧铺车头那一头
const dining = buildDiningCar(scene, maps);
dining.root.position.z = DINING_Z;

// 窗外只留一条隧道：三节车各自建的那条叠在一处会互相穿插
const CAR_TUNNEL_OFF = [car, sleeper, dining];
for (const c of CAR_TUNNEL_OFF) {
  const t = c.root.getObjectByName('car-tunnel');
  if (t) t.visible = false;
}
const tunnel = buildTunnel(scene, { z: DINING_Z / 2, len: 3 * CAR_L + 2 * GAP + 10 });

// 平移各节车的挡板到世界坐标；就地改，门的引用才不会断
const shiftCollider = (c, dz) => { c.minZ += dz; c.maxZ += dz; return c; };
const sleeperColliders = sleeper.colliders.map((c) => shiftCollider(c, SLEEPER_Z));
const diningColliders = dining.colliders.map((c) => shiftCollider(c, DINING_Z));

// 风挡两侧的挡板：每两节车之间只能从中间那道口走过去
const gapColliders = [];
for (const pair of [[-CAR_L / 2, SLEEPER_Z + CAR_L / 2], [SLEEPER_Z - CAR_L / 2, DINING_Z + CAR_L / 2]]) {
  const z0 = pair[1] - 0.06, z1 = pair[0] + 0.06;
  gapColliders.push({ minX: -1.5, maxX: -0.50, minZ: z0, maxZ: z1 });
  gapColliders.push({ minX: 0.50, maxX: 1.5, minZ: z0, maxZ: z1 });
}

const worldBounds = {
  minX: -1.5, maxX: 1.5,
  minZ: DINING_Z - CAR_L / 2 + 0.3,
  maxZ: CAR_L / 2 + 1.58,
};
const allColliders = [
  ...car.colliders,
  ...sleeperColliders,
  ...diningColliders,
  ...gapColliders,
];
const allInteractives = [...car.interactives, ...sleeper.interactives, ...dining.interactives];
const allDoors = [...car.doors, ...sleeper.doors, ...dining.doors];
// 拾取目标要把门板也算进去，不然准星对上门也点不动
const allPickables = [...allInteractives, ...allDoors.map((d) => d.leaf)];

// 风挡：两节车之间那一小段，两侧是折棚，地板上补一块过桥板
function buildVestibule(zA, zB) {
  const vest = new THREE.Group();
  const matV = new THREE.MeshLambertMaterial({ color: 0x3b434b, emissive: 0x0a0d11 });
  const matTrim = new THREE.MeshLambertMaterial({ color: 0x4a525a, emissive: 0x0d1116 });
  const matFloor = new THREE.MeshPhongMaterial({ color: 0x4c5258, shininess: 8 });

  const zMid = (zA + zB) / 2;
  const gl = Math.abs(zB - zA) + 0.08;
  const HW = 0.55;
  const H = 2.52;

  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, H, gl), matV);
    side.position.set(sx * HW, H / 2, zMid);
    vest.add(side);
    // 折棚的竖向褶边
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.018, H - 0.14, gl), matTrim);
    fold.position.set(sx * (HW - 0.034), H / 2, zMid);
    vest.add(fold);
  }

  const top = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 0.10, 0.06, gl), matV);
  top.position.set(0, H, zMid);
  vest.add(top);

  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 - 0.08, 0.045, 0.045), matTrim);
    rib.position.set(0, H - 0.055, zA - 0.14 - i * 0.26);
    vest.add(rib);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 0.10, 0.05, gl), matFloor);
  bridge.position.set(0, 0.025, zMid);
  vest.add(bridge);

  // 贯通道应急灯：很暗，只够看出这里是个通道
  const vLight = new THREE.PointLight(0xffd3a0, 2.2, 3.8, 1.5);
  vLight.position.set(0, H - 0.14, zMid);
  vest.add(vLight);

  scene.add(vest);
}
buildVestibule(-CAR_L / 2 + 0.02, SLEEPER_Z + CAR_L / 2 - 0.02);
buildVestibule(SLEEPER_Z - CAR_L / 2 + 0.02, DINING_Z + CAR_L / 2 - 0.02);

const player = new Player(camera, canvas, {
  pos: [0, 1.58, 7.4],
  // 出生就朝车尾，正对洗手间门
  yaw: Math.PI,
  eyeHeight: 1.58,
  walkSpeed: 1.9,
  runSpeed: 3.2,
});
player.setWorld(worldBounds, allColliders);


/* ── 视线拾取：只做到「有反应」，不弹面板 ───────────── */
const raycaster = new THREE.Raycaster();
raycaster.far = 2.6;
const SCREEN_CENTER = new THREE.Vector2(0, 0);

const hintEl = document.getElementById('hint');
const crossEl = document.getElementById('crosshair');
let currentTarget = null;

function pickInteractive() {
  raycaster.setFromCamera(SCREEN_CENTER, camera);
  const hits = raycaster.intersectObjects(allPickables, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node) {
      if (node.userData && node.userData.interactive) return node.userData.interactive;
      node = node.parent;
    }
  }
  return null;
}

function doorIsOpen(id) {
  const d = allDoors.find((x) => x.id === id);
  return !!d && Math.abs(d.target) > 0.01;
}

function refreshHint() {
  if (inspecting) return;
  const target = pickInteractive();
  if (target === currentTarget) return;
  currentTarget = target;
  if (target) {
    hintEl.textContent = target.kind === 'door'
      ? target.name + ' · ' + (doorIsOpen(target.id) ? '关闭' : '打开')
      : target.name;
    hintEl.classList.add('is-on');
    crossEl.classList.add('is-hot');
  } else {
    hintEl.classList.remove('is-on');
    crossEl.classList.remove('is-hot');
  }
}

/* ── 帧循环 ──────────────────────────────────────── */
/* ── 手电：挂世界空间，每帧 lerp，转身时光柱会慢半拍 ── */
const torch = new THREE.SpotLight(0xf6f0e4, 0, 30, Math.PI / 7, 0.86, 0.85);
torch.position.set(0, 1.5, 6.0);
scene.add(torch);
const torchTarget = new THREE.Object3D();
torchTarget.position.set(0, 1.5, 0);
scene.add(torchTarget);
torch.target = torchTarget;

const _camDir = new THREE.Vector3();
const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();

function updateTorch(dt) {
  camera.getWorldDirection(_camDir);
  _tmpA.copy(camera.position).addScaledVector(_camDir, 0.16);
  _tmpA.y -= 0.05;
  torch.position.lerp(_tmpA, 1 - Math.exp(-dt * 16));

  _tmpB.copy(camera.position).addScaledVector(_camDir, 11);
  torchTarget.position.lerp(_tmpB, 1 - Math.exp(-dt * 9));
}

/* ── 光柱里的浮尘 ───────────────────────────────── */
const DUST_N = 220;
const dustPos = new Float32Array(DUST_N * 3);
const dustVel = new Float32Array(DUST_N * 3);
for (let i = 0; i < DUST_N; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 2.6;
  dustPos[i * 3 + 1] = Math.random() * 2.0 + 0.1;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
  dustVel[i * 3] = (Math.random() - 0.5) * 0.014;
  dustVel[i * 3 + 1] = Math.random() * 0.011 + 0.002;
  dustVel[i * 3 + 2] = (Math.random() - 0.5) * 0.014;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({
  map: dustTexture(), color: 0xb9c8d6, size: 0.015, sizeAttenuation: true,
  transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const dust = new THREE.Points(dustGeo, dustMat);
dust.frustumCulled = false;
scene.add(dust);

function updateDust(dt) {
  if (dustMat.opacity <= 0.002) return;
  dust.position.set(player.pos.x, 0, player.pos.z);
  const arr = dustGeo.attributes.position.array;
  for (let i = 0; i < DUST_N; i++) {
    arr[i * 3] += dustVel[i * 3] * dt;
    arr[i * 3 + 1] += dustVel[i * 3 + 1] * dt;
    arr[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
    if (arr[i * 3 + 1] > 2.35) arr[i * 3 + 1] = 0.06;
    if (arr[i * 3] > 1.3) arr[i * 3] = -1.3;
    else if (arr[i * 3] < -1.3) arr[i * 3] = 1.3;
    if (arr[i * 3 + 2] > 1.3) arr[i * 3 + 2] = -1.3;
    else if (arr[i * 3 + 2] < -1.3) arr[i * 3 + 2] = 1.3;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

/* ── 断电演出：一脚跨进卧铺，灯就一盏一盏往下掉 ────── */
const _lampOn = new THREE.Color(0xc4d8ef);
const _lampOff = new THREE.Color(0x0a0e13);
const black = { on: false, done: false, t: 0 };
const BLACKOUT_Z = SLEEPER_Z + CAR_L / 2 - 0.6;

function updateBlackout(dt) {
  if (!black.on) {
    if (player.pos.z < BLACKOUT_Z) {
      black.on = true;
      black.t = 0;
    }
    return;
  }
  if (black.done) return;

  black.t += dt;
  const t = black.t;

  // 1) 四盏灯，从离玩家最近的那盏起，一盏 0.85 秒缓降
  const units = sleeper.lampUnits || [];
  for (let n = 0; n < units.length; n++) {
    const u = units[units.length - 1 - n];
    const start = 0.55 + n * 0.92;
    const k = THREE.MathUtils.clamp((t - start) / 0.85, 0, 1);
    u.light.intensity = u.baseIntensity * (1 - k);
    u.panelMat.color.copy(_lampOn).lerp(_lampOff, k);
  }

  // 餐车那几盏离得远，跟着一起灭，起手早半拍
  const dUnits = dining.lampUnits || [];
  for (let n = 0; n < dUnits.length; n++) {
    const u = dUnits[n];
    const k = THREE.MathUtils.clamp((t - 0.20 - n * 0.30) / 0.50, 0, 1);
    u.light.intensity = u.baseIntensity * (1 - k);
    u.panelMat.color.copy(u.panelBase).multiplyScalar(1 - k);
  }

  // 2) 灯灭完，环境光跟着塌下去
  const ek = THREE.MathUtils.clamp((t - 4.1) / 1.3, 0, 1);
  ambient.intensity = 0.62 - 0.53 * ek;
  hemi.intensity = 0.55 - 0.43 * ek;

  // 3) 手电亮起，光柱里的灰浮出来
  const tk = THREE.MathUtils.clamp((t - 4.9) / 1.8, 0, 1);
  torch.intensity = 42 * tk * tk;
  dustMat.opacity = 0.40 * tk;

  if (t > 7.2) black.done = true;
}

// 开发调试用句柄
window.__train = { player, car, sleeper, dining, tunnel, camera, scene, raycaster, allPickables, allDoors, pickInteractive, openInspect, toggleDoor, openBoard, closeBoard, tryWash, isIdClean: () => idCardClean, black, torch, dust, ambient, hemi };

/* ── 现场的几样东西：能看能点，但不进证据板 ─────── */
const SITE_NOTES = {
  menu: {
    title: '本日供应',
    kind: '张贴物',
    body: [
      '为什么这个菜单上卖的全是各种咖喱蛋包饭？',
    ],
  },
  spice: {
    title: '咖喱粉罐',
    kind: '杂物',
    body: [
      '装咖喱粉的罐子，还在保质期内，有点想偷偷带走啊',
    ],
  },
  orderpad: {
    title: '点单夹',
    kind: '遗留物',
    body: [
      '夹板压着一张点菜单，上面要了四份咖喱炸鸡蛋包饭',
    ],
  },
  icebox: {
    title: '冷藏柜',
    kind: '陈设',
    body: [
      '玻璃门里灯管一闪一闪，里面啥都没有',
    ],
  },
  'wc-toilet': {
    title: '马桶',
    kind: '设施',
    body: [
      '坐圈是凉的，水箱盖歪着，里面是空的，看来很久都没人用过',
    ],
  },
  'wc-mirror': {
    title: '镜子',
    kind: '设施',
    body: [
      '镜面蒙着一层雾，使你看不清自己的样子',
    ],
  },
};

/* ── 洗身份证：捡到并看过之后，两个洗手池都能洗 ────── */
let idCardClean = false;

function tryWash() {
  if (idCardClean || !CLUES.idcard || !seen.has('idcard')) return;
  idCardClean = true;
  Object.assign(CLUES.idcard, CLUES.idcard.clean);

  const card = allInteractives.find((m) => m.userData && m.userData.interactive
    && m.userData.interactive.id === 'idcard');
  if (card) {
    card.visible = false;
    const i = allPickables.indexOf(card);
    if (i >= 0) allPickables.splice(i, 1);
  }
  if (boardOpen) renderBoard();
  openInspect({ id: 'idcard' });
}

/* ── 检视：点一下，弹一张档案卡 ─────────────────── */
const seen = new Set();
let inspecting = false;

const inspectEl = document.getElementById('inspect');
const inspectCode = document.getElementById('inspectCode');
const inspectKind = document.getElementById('inspectKind');
const inspectTitle = document.getElementById('inspectTitle');
const inspectBody = document.getElementById('inspectBody');
const inspectCount = document.getElementById('inspectCount');
const TOTAL_CLUES = Object.keys(CLUES).length;

function seenCount() {
  let n = 0;
  for (const id of seen) if (CLUES[id]) n++;
  return n;
}

function openInspect(info) {
  const c = CLUES[info.id] || SITE_NOTES[info.id];
  if (!c || inspecting) return;
  inspecting = true;
  if (CLUES[info.id]) seen.add(info.id);

  inspectCode.textContent = c.code || '现场';
  inspectKind.textContent = c.kind || '现场';
  inspectTitle.textContent = c.title || info.name;
  inspectBody.innerHTML = (c.body || []).map(function (p) { return '<p>' + p + '</p>'; }).join('');
  inspectCount.textContent = '已记录 ' + seenCount() + ' / ' + TOTAL_CLUES;
  boardNum.textContent = String(seenCount());

  inspectEl.classList.add('is-on');
  inspectEl.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-inspecting');
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeInspect() {
  if (!inspecting) return;
  inspecting = false;
  inspectEl.classList.remove('is-on');
  inspectEl.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('is-inspecting');
}

document.getElementById('inspectClose').addEventListener('click', closeInspect);
inspectEl.addEventListener('click', function (e) { if (e.target === inspectEl) closeInspect(); });
window.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeInspect(); });

function pickAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(allPickables, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node) {
      if (node.userData && node.userData.interactive) return node.userData.interactive;
      node = node.parent;
    }
  }
  return null;
}

let downX = 0, downY = 0, downAt = 0;
canvas.addEventListener('pointerdown', function (e) {
  downX = e.clientX; downY = e.clientY; downAt = performance.now();
});
canvas.addEventListener('pointerup', function (e) {
  if (inspecting) return;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 16) return;
  if (performance.now() - downAt > 700) return;

  // 锁了指针光标就不动了，这时看准星；没锁就按鼠标落点
  const locked = document.pointerLockElement === canvas;
  const info = locked ? pickInteractive() : pickAt(downX, downY);
  if (info && info.kind === 'door') toggleDoor(info);
  else if (info && info.kind === 'sink') tryWash(info);
  else if (info) openInspect(info);
});

// 触屏端：准星下面那行名字本身就能点，免得不小心划出 16px 判成拖视角
function collectTarget(info) {
  if (!info) return;
  if (info.kind === 'door') toggleDoor(info);
  else if (info.kind === 'sink') tryWash(info);
  else openInspect(info);
}

if (isTouch) {
  hintEl.classList.add('is-tappable');
  hintEl.addEventListener('pointerup', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (inspecting || boardOpen || !currentTarget) return;
    collectTarget(currentTarget);
  });
}

/* ── 门：点一下滑开，再点一下滑回；门洞挡板跟着增减 ── */
function updateDoors(dt) {
  for (const d of allDoors) {
    if (Math.abs(d.cur - d.target) < 0.002) continue;
    d.cur += (d.target - d.cur) * (1 - Math.exp(-dt * 6.5));
    d.leaf.position.x = -d.w / 2 - d.w * d.cur;
  }
}

function toggleDoor(info) {
  const d = allDoors.find((x) => x.id === info.id);
  if (!d) return;
  const c = d.collider;

  if (Math.abs(d.target) > 0.01) {
    // 关：人还卡在门洞里就先别关，免得把玩家夹在门上
    if (c) {
      const hw = (c.maxX - c.minX) / 2 + player.radius + 0.04;
      const hd = (c.maxZ - c.minZ) / 2 + player.radius + 0.04;
      if (Math.abs(player.pos.x - (c.minX + c.maxX) / 2) < hw
        && Math.abs(player.pos.z - (c.minZ + c.maxZ) / 2) < hd) return;
    }
    d.target = 0;
    if (c && player.colliders.indexOf(c) < 0) player.colliders.push(c);
  } else {
    d.target = d.max;
    if (c) {
      const i = player.colliders.indexOf(c);
      if (i >= 0) player.colliders.splice(i, 1);
    }
  }

  currentTarget = null; // 清掉缓存，准星上的"打开/关闭"立刻跟着变
  refreshHint();
}

const clock = new THREE.Clock();
let started = false;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (!inspecting) player.update(dt);
  car.update(dt);
  sleeper.update(dt);
  dining.update(dt);
  tunnel.update(dt);
  updateDoors(dt);
  updateTorch(dt);
  updateDust(dt);
  updateBlackout(dt);
  refreshHint();

  renderer.render(scene, camera);

  if (!started) {
    started = true;
    document.getElementById('overlay')?.classList.add('is-gone');
    document.body.classList.add('ready');
  }
}
/* ── 证据板：把见过的物件拍成拍立得贴上去 ───────── */
const boardEl = document.getElementById('board');
const boardGrid = document.getElementById('boardGrid');
const boardSub = document.getElementById('boardSub');
const boardNum = document.getElementById('boardNum');
const boardTotal = document.getElementById('boardTotal');
if (boardTotal) boardTotal.textContent = String(TOTAL_CLUES);
let boardOpen = false;

function postFx(x) {
  for (let i = 0; i < 2000; i++) {
    x.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05).toFixed(3) + ')';
    x.fillRect(Math.random() * 440, Math.random() * 320, 1, 1);
  }
  for (let y = 0; y < 320; y += 3) {
    x.fillStyle = 'rgba(0,0,0,.16)';
    x.fillRect(0, y, 440, 1);
  }
  const vg = x.createRadialGradient(220, 160, 90, 220, 160, 260);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.55)');
  x.fillStyle = vg;
  x.fillRect(0, 0, 440, 320);
}

function grime(x) {
  for (let i = 0; i < 26; i++) {
    const cx = 40 + Math.random() * 360;
    const cy = 40 + Math.random() * 240;
    const r = 12 + Math.random() * 46;
    const gg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    gg.addColorStop(0, 'rgba(74,58,40,.58)');
    gg.addColorStop(0.6, 'rgba(88,70,48,.30)');
    gg.addColorStop(1, 'rgba(88,70,48,0)');
    x.fillStyle = gg;
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
}

function artFor(title, kind, id, dirty) {
  const c = document.createElement('canvas');
  c.width = 440; c.height = 320;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(220, 120, 30, 220, 190, 280);
  g.addColorStop(0, '#39424c');
  g.addColorStop(1, '#12171c');
  x.fillStyle = g;
  x.fillRect(0, 0, 440, 320);
  x.save();
  x.translate(220, 168);
  x.strokeStyle = 'rgba(228,238,248,.52)';
  x.fillStyle = 'rgba(228,238,248,.09)';
  x.lineWidth = 2.6;
  x.lineJoin = 'round';
  if (/纸|报|表|牌|文件/.test(title) || kind === '张贴物' || kind === '标识') {
    x.beginPath(); x.rect(-74, -94, 148, 190); x.fill(); x.stroke();
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      x.moveTo(-54, -68 + i * 26);
      x.lineTo(54 - (i % 3) * 22, -68 + i * 26);
      x.strokeStyle = 'rgba(228,238,248,.24)';
      x.lineWidth = 1.8;
      x.stroke();
    }
  } else if (/包|袋|箱/.test(title) || kind === '行李') {
    x.beginPath();
    x.moveTo(-66, -44); x.lineTo(66, -44); x.lineTo(52, 92); x.lineTo(-52, 92);
    x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.arc(0, -48, 34, Math.PI, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(-66, 10); x.lineTo(66, 10); x.stroke();
  } else {
    x.beginPath(); x.ellipse(0, 26, 58, 66, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.beginPath();
    x.moveTo(-58, 26); x.lineTo(-46, -78); x.lineTo(46, -78); x.lineTo(58, 26);
    x.stroke();
    x.beginPath(); x.ellipse(0, -78, 46, 12, 0, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.ellipse(0, 92, 40, 10, 0, 0, Math.PI * 2); x.stroke();
    if (/杯|壶|瓶/.test(title)) {
      x.beginPath(); x.arc(58, 26, 22, -Math.PI / 2, Math.PI / 2); x.stroke();
    }
  }
  x.restore();
  if (id) {
    const img = new Image();
    img.onload = () => {
      const s = Math.max(440 / img.width, 320 / img.height);
      const w = img.width * s, h = img.height * s;
      x.save();
      x.filter = 'grayscale(.4) contrast(1.05) brightness(.9) sepia(.1)';
      x.drawImage(img, (440 - w) / 2, (320 - h) / 2, w, h);
      x.restore();
      if (dirty) grime(x);
      postFx(x);
    };
    img.onerror = () => {};
    img.src = 'assets/photo/' + id + '.jpg';
  }
  if (dirty) grime(x);
  postFx(x);
  return c;
}

function renderBoard() {
  boardGrid.innerHTML = '';
  Object.keys(CLUES).forEach((k, i) => {
    const c = CLUES[k];
    if (!seen.has(k)) {
      const ph = document.createElement('div');
      ph.className = 'polaroid polaroid--empty';
      ph.textContent = c.code;
      boardGrid.appendChild(ph);
      return;
    }
    const card = document.createElement('div');
    card.className = 'polaroid';
    card.style.setProperty('--rot', (((i * 37) % 7) - 3) + 'deg');
    card.title = isTouch ? '点开记录' : '翻面看记录';

    const flip = document.createElement('div');
    flip.className = 'polaroid__flip';

    const face = document.createElement('div');
    face.className = 'polaroid__face';
    face.appendChild(artFor(c.title, c.kind, c.photo || k, c.dirty));
    const code = document.createElement('span');
    code.className = 'polaroid__code';
    code.textContent = c.code;
    face.appendChild(code);
    flip.appendChild(face);

    const back = document.createElement('div');
    back.className = 'polaroid__back';
    const bhead = document.createElement('div');
    bhead.className = 'polaroid__backhead';
    bhead.textContent = c.code + ' · ' + c.kind;
    back.appendChild(bhead);
    const body = document.createElement('div');
    body.className = 'polaroid__body';
    (c.body || []).forEach((t) => {
      const p = document.createElement('p');
      p.textContent = t;
      body.appendChild(p);
    });
    back.appendChild(body);
    flip.appendChild(back);

    card.appendChild(flip);

    const cap = document.createElement('div');
    cap.className = 'polaroid__cap';
    cap.textContent = c.title;
    card.appendChild(cap);

    card.addEventListener('click', () => {
      if (isTouch) openRecord(k);
      else card.classList.toggle('is-flipped');
    });
    boardGrid.appendChild(card);
  });
  boardSub.textContent = '已归档 ' + seenCount() + ' / ' + TOTAL_CLUES;
}

/* 触屏端：点一张拍立得，直接在板上摊开这张记录，不用翻面 */
const recEl = document.getElementById('rec');
const recCode = document.getElementById('recCode');
const recKind = document.getElementById('recKind');
const recTitle = document.getElementById('recTitle');
const recBody = document.getElementById('recBody');
const recCount = document.getElementById('recCount');
let recOpen = false;

function openRecord(key) {
  const c = CLUES[key];
  if (!c) return;
  recCode.textContent = c.code || '现场';
  recKind.textContent = c.kind || '现场';
  recTitle.textContent = c.title;
  recBody.innerHTML = (c.body || []).map(function (p) { return '<p>' + p + '</p>'; }).join('');
  recCount.textContent = '已归档 ' + seenCount() + ' / ' + TOTAL_CLUES;
  recEl.hidden = false;
  recOpen = true;
}

function closeRecord() {
  if (!recOpen) return;
  recEl.hidden = true;
  recOpen = false;
}

recEl.addEventListener('click', function (e) { if (e.target === recEl) closeRecord(); });
document.getElementById('recClose').addEventListener('click', closeRecord);

function openBoard() {
  renderBoard();
  closeRecord();
  boardEl.classList.add('is-on');
  boardEl.setAttribute('aria-hidden', 'false');
  boardOpen = true;
  if (controlHint) controlHint.textContent = HINT_BOARD;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function closeBoard() {
  closeRecord();
  boardEl.classList.remove('is-on');
  boardEl.setAttribute('aria-hidden', 'true');
  boardOpen = false;
  if (controlHint) controlHint.textContent = HINT_IDLE;
}

/* ── 推理板：把已归档的线索摊开，连起来推 ─────────── */
const INFO_NOTE = {
  code: 'HS-00',
  title: '九号车厢须知',
  kind: '文件',
  lines: [
    '一、本车厢内的时间不会前进，请勿据此计算行程。',
    '二、随身携带的■■■■请自行保管，离开时不得带走他人的物品。',
    '三、车厢里的东西属于更早的乘客，请勿移动、请勿带走。',
  ],
  body: ['一份钉在墙上的打印件，末尾几处被墨水涂黑了。'],
};

const CONCLUSIONS = {
  th01: {
    code: 'TH-01', title: '年代不一', kind: '推论',
    body: ['来自各个时代的物件突兀地齐聚在同一辆火车上，会是巧合吗？'],
  },
  th02: {
    code: 'TH-02', title: '随身物品', kind: '推论',
    body: ['须知中留下的涂黑部分或许就是“随身物品”，这些不同年代的东西应该都是前人离开时留下的'],
  },
  th03: {
    code: 'TH-03', title: '致命伤', kind: '推论',
    body: ['死者死于心脏致命贯穿伤，厕所确认为第一现场，有打斗痕迹'],
  },
};

// 连线配方：need 里的 id 全部选中才成立，一次不多一次不少
const REASON_RULES = [
  { need: ['cup', 'paper', 'bag', 'bottle'], out: 'th01' },   // HS-01 HS-02 HS-03 HS-06
  { need: ['wc-body', 'wc-blood', 'wc-sink'], out: 'th03' },  // HS-08 HS-09 洗手台
  { need: ['hs00', 'th01'], out: 'th02' },                    // 须知 + TH-01
];

const reasonEl = document.getElementById('reason');
const reasonStage = document.getElementById('reasonStage');
const reasonFit = document.getElementById('reasonFit');
const reasonCanvas = document.getElementById('reasonCanvas');
const reasonLines = document.getElementById('reasonLines');
const reasonSub = document.getElementById('reasonSub');
const reasonToastEl = document.getElementById('reasonToast');
const reasonBtn = document.getElementById('reasonBtn');
const reasonNum = document.getElementById('reasonNum');

const REASON_W = 1040;
let woodURL = '';
const REASON_H = 980;
const deduced = new Set();
const picked = [];
const lockedSets = []; // 推理成立后留在线索之间的连线（雾蓝）
let reasonOpen = false;
let toastTimer = 0;
let reasonScale = 1;
let zTop = 2;
const positions = new Map(); // 卡片在板面上的自由位置（画布坐标）

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function reasonNodeList() {
  const list = [{ key: 'hs00', type: 'note', data: INFO_NOTE }];
  const keys = Object.keys(CLUES).filter(function (k) { return seen.has(k); });
  keys.sort(function (a, b) { return hashStr(a) - hashStr(b); });
  keys.forEach(function (k) { list.push({ key: k, type: 'polaroid', data: CLUES[k] }); });
  const done = Array.from(deduced);
  done.sort(function (a, b) { return hashStr(a) - hashStr(b); });
  done.forEach(function (k) { list.push({ key: k, type: 'sticky', data: CONCLUSIONS[k] }); });
  return list;
}

// 须知钉在正中间，线索围着它贴成两左两右四列
function slotPos(i) {
  if (i === 0) return { x: Math.round((REASON_W - 182) / 2), y: 336 };
  const j = i - 1;
  const cols = [40, 246, 640, 846];
  const col = j % 4, row = Math.floor(j / 4);
  return { x: cols[col], y: 26 + row * 188 };
}

// 警局那种软木板/旧木板：横板缝 + 木纹 + 结疤 + 颗粒
function woodTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d');
  g.fillStyle = '#5b3f27'; g.fillRect(0, 0, 1024, 1024);
  const planks = 4, ph = 1024 / planks;
  const tones = ['#6a4a2d', '#5e4027', '#71502f', '#563a24'];
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const grd = g.createLinearGradient(0, y0, 0, y0 + ph);
    grd.addColorStop(0, tones[p % tones.length]);
    grd.addColorStop(0.45, tones[(p + 2) % tones.length]);
    grd.addColorStop(1, tones[(p + 1) % tones.length]);
    g.fillStyle = grd; g.fillRect(0, y0, 1024, ph);
    // 木纹
    for (let k = 0; k < 46; k++) {
      const y = y0 + 6 + Math.random() * (ph - 12);
      g.strokeStyle = 'rgba(30,18,10,' + (0.05 + Math.random() * 0.1).toFixed(3) + ')';
      g.lineWidth = 0.6 + Math.random() * 2.2;
      g.beginPath();
      g.moveTo(-20, y);
      for (let x = 0; x <= 1080; x += 60) {
        g.quadraticCurveTo(x + 30, y + (Math.random() - 0.5) * 9, x + 60, y + (Math.random() - 0.5) * 6);
      }
      g.stroke();
    }
    // 结疤
    if (Math.random() < 0.85) {
      const kx = 80 + Math.random() * 860, ky = y0 + 30 + Math.random() * (ph - 60);
      for (let i = 5; i > 0; i--) {
        g.strokeStyle = 'rgba(28,16,8,' + (0.07 * i).toFixed(3) + ')';
        g.lineWidth = 1.4;
        g.beginPath(); g.ellipse(kx, ky, i * 9, i * 5.5, 0.3, 0, Math.PI * 2); g.stroke();
      }
    }
    // 板缝
    g.strokeStyle = 'rgba(20,12,6,.65)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, y0 + ph - 1); g.lineTo(1024, y0 + ph - 1); g.stroke();
    g.strokeStyle = 'rgba(255,214,168,.10)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, y0 + ph + 2); g.lineTo(1024, y0 + ph + 2); g.stroke();
  }
  // 颗粒与暗角
  for (let i = 0; i < 4200; i++) {
    g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,236,205') + ',' + (Math.random() * 0.05).toFixed(3) + ')';
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 1.4, 1.4);
  }
  const vig = g.createRadialGradient(512, 470, 260, 512, 470, 760);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = vig; g.fillRect(0, 0, 1024, 1024);
  return cv.toDataURL('image/jpeg', 0.86);
}

function updateReasonSub() {
  if (reasonSub) reasonSub.textContent = '选中 ' + picked.length + ' 件 · 已推出 ' + deduced.size + ' 条';
  if (reasonNum) reasonNum.textContent = String(Array.from(deduced).length);
}

function renderReason() {
  if (!reasonCanvas) return;
  Array.prototype.slice.call(reasonCanvas.querySelectorAll('.rn')).forEach(function (n) { n.remove(); });
  const list = reasonNodeList();
  const pickedSet = new Set(picked);
  list.forEach(function (node, i) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'rn ' + (node.type === 'polaroid' ? 'rn--polaroid' : node.type === 'note' ? 'rn--paper' : 'rn--sticky');
    el.dataset.key = node.key;
    const p = positions.get(node.key) || slotPos(i);
    const rot = ((hashStr(node.key) % 7) - 3) * 1.1;
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    el.style.setProperty('--rot', rot.toFixed(1) + 'deg');
    if (pickedSet.has(node.key)) el.classList.add('is-picked');

    if (node.type === 'polaroid') {
      el.innerHTML = '<span class="rn__art"></span><span class="rn__cap"></span><span class="rn__code"></span>';
      el.querySelector('.rn__art').appendChild(artFor(node.data.title, node.data.kind, node.data.photo || node.key, node.data.dirty));
      el.querySelector('.rn__cap').textContent = node.data.title;
      el.querySelector('.rn__code').textContent = node.data.code || '';
    } else if (node.type === 'note') {
      el.innerHTML = '<b class="rn__papertitle"></b><i class="rn__papercode"></i>';
      el.querySelector('.rn__papertitle').textContent = node.data.title;
      el.querySelector('.rn__papercode').textContent = node.data.code;
      node.data.lines.forEach(function (t) {
        const s = document.createElement('span');
        s.className = 'rn__paperline';
        s.textContent = t;
        el.appendChild(s);
      });
    } else {
      el.innerHTML = '<b class="rn__stickycode"></b>';
      el.querySelector('.rn__stickycode').textContent = node.data.code + ' · ' + node.data.title;
      node.data.body.forEach(function (t) {
        const s = document.createElement('span');
        s.className = 'rn__stickytext';
        s.textContent = t;
        el.appendChild(s);
      });
    }

    el.addEventListener('pointerdown', function (e) { startDrag(e, el); });
    reasonCanvas.appendChild(el);
  });
  layoutReason();
  drawReasonLines(false);
  updateReasonSub();
}

function layoutReason() {
  if (!reasonStage || !reasonFit || !reasonCanvas) return;
  if (!woodURL) {
    woodURL = woodTexture();
    reasonCanvas.style.backgroundImage = 'url(' + woodURL + ')';
    reasonCanvas.style.backgroundSize = 'cover';
    reasonCanvas.style.backgroundPosition = 'center';
  }
  const stageW = reasonStage.clientWidth || (window.innerWidth - 40);
  const avail = Math.max(320, stageW - 24);
  const s = Math.min(1, avail / REASON_W);
  reasonFit.style.width = Math.round(REASON_W * s) + 'px';
  reasonFit.style.height = Math.round(REASON_H * s) + 'px';
  reasonCanvas.style.width = REASON_W + 'px';
  reasonCanvas.style.height = REASON_H + 'px';
  reasonCanvas.style.transform = 'scale(' + s + ')';
  if (reasonLines) reasonLines.setAttribute('viewBox', '0 0 ' + REASON_W + ' ' + REASON_H);
  reasonScale = s;
}

/* 卡片可以随意摆；按下不动就算勾选，拖过 4px 才算搬动 */
function startDrag(e, el) {
  if (e.button != null && e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  const key = el.dataset.key;
  const startX = e.clientX, startY = e.clientY;
  const baseX = el.offsetLeft, baseY = el.offsetTop;
  const w = el.offsetWidth, h = el.offsetHeight;
  let moved = false;
  let raf = 0;
  el.style.zIndex = String(++zTop);
  el.setPointerCapture && el.setPointerCapture(e.pointerId);

  function onMove(ev) {
    const dx = (ev.clientX - startX) / reasonScale;
    const dy = (ev.clientY - startY) / reasonScale;
    if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
    moved = true;
    el.classList.add('is-dragging');
    const nx = Math.max(0, Math.min(REASON_W - w, baseX + dx));
    const ny = Math.max(0, Math.min(REASON_H - h, baseY + dy));
    el.style.left = Math.round(nx) + 'px';
    el.style.top = Math.round(ny) + 'px';
    positions.set(key, { x: Math.round(nx), y: Math.round(ny) });
    if (!raf) raf = requestAnimationFrame(function () { raf = 0; drawReasonLines(false); });
  }

  function onUp(ev) {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    el.classList.remove('is-dragging');
    if (moved) { drawReasonLines(false); return; }
    togglePick(key, true);
  }

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

function drawReasonLines(animate) {
  if (!reasonLines) return;
  reasonLines.innerHTML = '';
  // 先把已成立的链条铺上去，再画当前这条红线
  lockedSets.forEach(function (set) {
    for (let i = 1; i < set.length; i++) {
      const a = reasonCanvas.querySelector('.rn[data-key="' + set[i - 1] + '"]');
      const b = reasonCanvas.querySelector('.rn[data-key="' + set[i] + '"]');
      if (!a || !b) continue;
      // 钉好的绳子自然下垂一点
      const ax = a.offsetLeft + a.offsetWidth / 2, ay = a.offsetTop;
      const bx = b.offsetLeft + b.offsetWidth / 2, by = b.offsetTop;
      const sag = Math.min(46, 12 + Math.hypot(bx - ax, by - ay) * 0.06);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', 'M' + ax + ' ' + ay + ' Q' + ((ax + bx) / 2) + ' ' + ((ay + by) / 2 + sag * 2) + ' ' + bx + ' ' + by);
      line.setAttribute('fill', 'none');
      line.setAttribute('class', 'is-locked');
      reasonLines.appendChild(line);
    }
  });
  const pts = [];
  picked.forEach(function (k) {
    const el = reasonCanvas.querySelector('.rn[data-key="' + k + '"]');
    if (el) pts.push({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop });
  });
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    line.style.strokeDasharray = len;
    if (animate) {
      line.style.strokeDashoffset = len;
      requestAnimationFrame(function () {
        line.style.transition = 'stroke-dashoffset .5s ease-out';
        line.style.strokeDashoffset = 0;
      });
    }
    reasonLines.appendChild(line);
  }
}

// 在重心附近挑一块不压住既有卡片的地方
function findFreeSpot(cx, cy, w, h) {
  const boxes = [];
  Array.prototype.slice.call(reasonCanvas.querySelectorAll('.rn')).forEach(function (n) {
    boxes.push({ l: n.offsetLeft, t: n.offsetTop, r: n.offsetLeft + n.offsetWidth, b: n.offsetTop + n.offsetHeight });
  });
  const offsets = [[0, 112], [196, 0], [-196, 0], [0, -124], [196, 112], [-196, 112], [0, 236], [196, -124], [-196, -124], [0, 360]];
  for (let i = 0; i < offsets.length; i++) {
    const x = Math.max(8, Math.min(REASON_W - w - 8, Math.round(cx - w / 2 + offsets[i][0])));
    const y = Math.max(8, Math.min(REASON_H - h - 8, Math.round(cy - h / 2 + offsets[i][1])));
    const hit = boxes.some(function (b) { return x < b.r + 6 && x + w > b.l - 6 && y < b.b + 6 && y + h > b.t - 6; });
    if (!hit) return { x: x, y: y };
  }
  let best = null, bestArea = Infinity;
  for (let y = 8; y <= REASON_H - h - 8; y += 52) {
    for (let x = 8; x <= REASON_W - w - 8; x += 52) {
      let area = 0;
      boxes.forEach(function (b) {
        const ox = Math.min(x + w, b.r) - Math.max(x, b.l);
        const oy = Math.min(y + h, b.b) - Math.max(y, b.t);
        if (ox > 0 && oy > 0) area += ox * oy;
      });
      if (area === 0) return { x: x, y: y };
      if (area < bestArea) { bestArea = area; best = { x: x, y: y }; }
    }
  }
  return best || { x: 8, y: 8 };
}

function togglePick(key, redraw) {
  const i = picked.indexOf(key);
  if (i >= 0) picked.splice(i, 1); else picked.push(key);
  const el = reasonCanvas.querySelector('.rn[data-key="' + key + '"]');
  if (el) el.classList.toggle('is-picked', picked.indexOf(key) >= 0);
  if (redraw !== false) drawReasonLines(true);
  updateReasonSub();
}

function reasonToast(text, ok) {
  if (!reasonToastEl) return;
  clearTimeout(toastTimer);
  reasonToastEl.textContent = text;
  reasonToastEl.classList.toggle('is-ok', !!ok);
  reasonToastEl.classList.add('is-on');
  toastTimer = setTimeout(function () { reasonToastEl.classList.remove('is-on'); }, 2000);
}

function reasonFail() {
  reasonToast('推理失败，理清思路再尝试', false);
  if (reasonEl) {
    reasonEl.classList.remove('is-shake');
    void reasonEl.offsetWidth;
    reasonEl.classList.add('is-shake');
  }
}

function tryDeduce() {
  let rule = null;
  if (picked.length >= 2) {
    const key = picked.slice().sort().join('|');
    rule = REASON_RULES.find(function (r) { return r.need.slice().sort().join('|') === key; }) || null;
  }
  if (!rule || deduced.has(rule.out)) { reasonFail(); return; }
  // 结论贴在所连线索的重心旁边，别飞到板子角落
  let cx = 0, cy = 0, n = 0;
  picked.forEach(function (k) {
    const el = reasonCanvas.querySelector('.rn[data-key="' + k + '"]');
    if (!el) return;
    cx += el.offsetLeft + el.offsetWidth / 2;
    cy += el.offsetTop + el.offsetHeight / 2;
    n++;
  });
  if (n) positions.set(rule.out, findFreeSpot(cx / n, cy / n, 168, 116));
  deduced.add(rule.out);
  lockedSets.push(picked.slice());
  picked.length = 0;
  renderReason();
  const el = reasonCanvas.querySelector('.rn[data-key="' + rule.out + '"]');
  if (el) {
    el.classList.add('is-new');
    setTimeout(function () { el.classList.remove('is-new'); }, 1000);
  }
  reasonToast('推理成立，' + CONCLUSIONS[rule.out].code + ' 已贴到板面', true);
  updateReasonSub();
}

function openReason() {
  if (boardOpen) closeBoard();
  if (recOpen) closeRecord();
  picked.length = 0;
  reasonEl.classList.add('is-on');
  reasonEl.setAttribute('aria-hidden', 'false');
  reasonOpen = true;
  renderReason();
  requestAnimationFrame(function () { layoutReason(); drawReasonLines(false); });
  if (controlHint) controlHint.textContent = HINT_REASON;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function closeReason() {
  if (!reasonOpen) return;
  picked.length = 0;
  reasonEl.classList.remove('is-on');
  reasonEl.setAttribute('aria-hidden', 'true');
  reasonOpen = false;
  if (controlHint) controlHint.textContent = HINT_IDLE;
}

reasonBtn.addEventListener('click', function (e) {
  e.stopPropagation();
  if (reasonOpen) closeReason(); else openReason();
});
document.getElementById('reasonClose').addEventListener('click', closeReason);
document.getElementById('reasonGo').addEventListener('click', tryDeduce);
reasonStage.addEventListener('click', function (e) {
  if (e.target !== reasonStage && !e.target.classList.contains('reason__fit')) return;
  picked.length = 0;
  Array.prototype.slice.call(reasonCanvas.querySelectorAll('.rn.is-picked')).forEach(function (n) { n.classList.remove('is-picked'); });
  drawReasonLines(false);
  updateReasonSub();
});
window.addEventListener('resize', function () { if (reasonOpen) { layoutReason(); drawReasonLines(false); } });

window.__train.reason = {
  open: openReason,
  close: closeReason,
  deduce: tryDeduce,
  pick: function (k) { togglePick(k, true); },
  nodes: reasonNodeList,
  deduced: deduced,
};

document.getElementById('boardBtn').addEventListener('click', function (e) {
  e.stopPropagation();
  if (boardOpen) closeBoard(); else openBoard();
});
document.getElementById('boardClose').addEventListener('click', closeBoard);
window.addEventListener('keydown', function (e) {
  if (e.code === 'Tab') { e.preventDefault(); if (boardOpen) closeBoard(); else openBoard(); }
  else if (e.code === 'CapsLock') { e.preventDefault(); if (reasonOpen) closeReason(); else openReason(); }
  else if (e.code === 'Escape') {
    if (reasonOpen) closeReason();
    else if (boardOpen) { if (recOpen) closeRecord(); else closeBoard(); }
  }
});

frame();

function applyViewport() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  // 手机横屏 aspect 会到 2.1 以上，垂直 FOV 收一点，边上不至于拉变形
  camera.fov = camera.aspect > 1.9 ? 62 : 74;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
applyViewport();
window.addEventListener('resize', applyViewport);

// 从页面切回来时重置计时，避免一次性跳帧
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) clock.getDelta();
});

/* 提示文案按端区分 */
const controlHint = document.getElementById('controlHint');
const HINT_IDLE = isTouch
  ? '拖动移动 · 划屏转视角 · 点名字记录 · 右上角证据板 / 推理'
  : 'W A S D 移动 · 鼠标转视角 · Shift 快走 · Tab 证据板 · Caps 推理';
const HINT_BOARD = isTouch
  ? '点照片打开记录 · 点「合上」收起'
  : '点击照片翻面 · Tab 或 Esc 合上 · ← → 翻页';
const HINT_REASON = isTouch
  ? '点线索连起来 · 两件以上再点「推理」·「合上」收起'
  : '点线索连起来 · 点「推理」得出结论 · Esc 合上';
if (controlHint) controlHint.textContent = HINT_IDLE;

/* 录制时间码：档案回放的外壳，从 00:00:00 起爬 */
const timecodeEl = document.getElementById('timecode');
if (timecodeEl) {
  const t0 = performance.now();
  setInterval(() => {
    const s = Math.floor((performance.now() - t0) / 1000);
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    timecodeEl.textContent = hh + ':' + mm + ':' + ss;
  }, 1000);
}

/* 录像的"不干净"：随机扰动，2.6-6.8 秒一次 */
const glitchEl = document.querySelector('.glitch');
const tearEl = document.createElement('div');
tearEl.className = 'tear';
document.body.appendChild(tearEl);
const grainEl = document.querySelector('.grain');

function glitchShift() {
  canvas.style.animation = 'none';
  const seq = [[-6, 1, 1.008], [5, -1, 1.008], [-3, 0, 1.006], [2, 1, 1.005], [0, 0, 1.004]];
  let i = 0;
  const step = () => {
    const f = seq[i] || seq[seq.length - 1];
    canvas.style.transform = 'translate(' + f[0] + 'px, ' + f[1] + 'px) scale(' + f[2] + ')';
    canvas.style.filter = 'saturate(1.3) contrast(1.18)';
    i++;
    if (i < seq.length) requestAnimationFrame(step);
    else {
      canvas.style.transform = '';
      canvas.style.filter = '';
      canvas.style.animation = '';
    }
  };
  step();
}

function tearSweep() {
  const y = Math.random() * 76 + 6;
  tearEl.style.transition = 'none';
  tearEl.style.top = y + 'vh';
  tearEl.style.opacity = '.9';
  requestAnimationFrame(() => {
    tearEl.style.transition = 'top .26s linear, opacity .26s linear';
    tearEl.style.top = (y + 11) + 'vh';
    tearEl.style.opacity = '0';
  });
}

function noiseBurst() {
  if (!grainEl) return;
  grainEl.style.transition = 'none';
  grainEl.style.opacity = '.3';
  setTimeout(() => {
    grainEl.style.transition = 'opacity .2s';
    grainEl.style.opacity = '';
  }, 90);
}

function flashChroma() {
  if (!glitchEl) return;
  glitchEl.classList.add('is-hot');
  setTimeout(() => glitchEl.classList.remove('is-hot'), 150);
}

let nextFx = performance.now() + 2400 + Math.random() * 2400;

function tickFx() {
  const now = performance.now();
  if (now > nextFx) {
    const r = Math.random();
    if (r < 0.3) { glitchShift(); flashChroma(); }
    else if (r < 0.55) { tearSweep(); }
    else if (r < 0.78) { noiseBurst(); }
    else { glitchShift(); tearSweep(); flashChroma(); }
    nextFx = now + 2600 + Math.random() * 4200;
  }
  requestAnimationFrame(tickFx);
}
tickFx();
