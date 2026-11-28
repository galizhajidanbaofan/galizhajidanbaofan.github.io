/**
 * 餐车：左侧一整段服务吧台（人可以从车尾绕进吧台里侧），右侧是餐桌与长条卡座。
 * 结构照硬座与卧铺的写法，几何合并、分面材质、纹理共用 textures.js。
 */
import * as THREE from '../../vendor/three/three.module.js';
import * as TX from './textures.js';
import { makePlate, makeCup } from './props.js';
import { facetGeom, ngon, flat } from './lowpoly.js';

export const DINING = {
  L: 22.4, W: 3.0, H: 2.55,
  winSill: 0.95, winTop: 1.72,
  counterX: [-0.74, -0.34],   // 吧台柜体沿 x
  counterTop: 1.06,
  backX: [-1.50, -1.36],      // 吧台背后那排柜
  barZ: [-9.40, 7.00],        // 吧台沿 z 的两端，尾端留口进里侧
  tableZ: [-7.0, -3.2, 0.6, 4.4],
  tableLen: 1.60,
  benchX: [0.94, 1.48],
};

function boxSpec(w, h, d, x, y, z, rx = 0, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  return g;
}

function mergeGeometries(list) {
  let vc = 0, ic = 0;
  for (const g of list) { vc += g.attributes.position.count; ic += g.index.count; }
  const pos = new Float32Array(vc * 3);
  const nor = new Float32Array(vc * 3);
  const uv = new Float32Array(vc * 2);
  const idx = new Uint32Array(ic);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    uv.set(g.attributes.uv.array, vo * 2);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    vo += g.attributes.position.count;
    io += gi.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function plane(w, h, mat, x, y, z, rx = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  return m;
}

/* 菜单板：全店只有咖喱蛋包饭，价钱按加蛋、双份、不要饭分档 */
function menuTexture() {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e3d2';
  g.fillRect(0, 0, 384, 512);
  g.fillStyle = 'rgba(120,104,78,.10)';
  for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 384, Math.random() * 512, 2, 1);

  g.fillStyle = '#2b2620';
  g.textAlign = 'center';
  g.font = 'bold 40px serif';
  g.fillText('本 日 供 应', 192, 86);
  g.fillRect(96, 104, 192, 2);

  const rows = [
    ['咖喱蛋包饭', '8'],
    ['咖喱蛋包饭（加蛋）', '9'],
    ['咖喱蛋包饭（双份）', '11'],
    ['咖喱蛋包饭（不要饭）', '7'],
    ['咖喱蛋包饭（少咖喱）', '8'],
    ['汤　　咖喱汤', '2'],
  ];
  g.font = '22px serif';
  g.textAlign = 'left';
  rows.forEach((r, i) => {
    const y = 168 + i * 52;
    g.fillText(r[0], 42, y);
    g.textAlign = 'right';
    g.fillText(r[1], 344, y);
    g.textAlign = 'left';
    g.fillStyle = 'rgba(60,52,40,.28)';
    g.fillRect(42, y + 12, 300, 1);
    g.fillStyle = '#2b2620';
  });
  g.textAlign = 'center';
  g.font = 'italic 18px serif';
  g.fillStyle = 'rgba(60,52,40,.72)';
  g.fillText('厨房只有一位师傅', 192, 470);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildDiningCar(scene, maps = null) {
  const D = DINING;
  const { L, W, H, winSill, winTop } = D;
  const halfL = L / 2, halfW = W / 2;
  const winW = 1.2, colW = 0.5;
  const winH = winTop - winSill;
  const winY = (winSill + winTop) / 2;

  const B = maps || {};
  // 内壁木饰面：polyhaven mocha_oak_veneer，1k 漫反射
  const fallbackWall = TX.wallTexture();
  const wallTex = new THREE.TextureLoader().load('../../assets/tex/mocha.jpg', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
  }, undefined, () => {
    wallTex.image = fallbackWall.image;
    wallTex.needsUpdate = true;
  });
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;

  const panelTex = wallTex.clone();
  panelTex.repeat.set(2.6, 0.9);
  panelTex.needsUpdate = true;

  const T = {
    floor: B.floor || TX.floorTexture(),
    wall: wallTex,
    metal: TX.metalTexture(),
    ceil: B.ceil || TX.ceilingTexture(),
    glass: TX.glassTexture(),
    frost: TX.frostTexture(),
    paper: TX.paperTexture(),
  };
  if (B.floor) { T.floor = T.floor.clone(); T.floor.needsUpdate = true; T.floor.repeat.set(3.6, 24); }

  const wallCache = new Map();
  function wallMat(w, h, dens = 1.3, tint = 0x93795c, side = THREE.FrontSide) {
    const key = w.toFixed(2) + 'x' + h.toFixed(2) + 'x' + dens + 'x' + tint.toString(16) + 'x' + side;
    if (wallCache.has(key)) return wallCache.get(key);
    const t = T.wall.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, w / dens), Math.max(0.5, h / dens));
    const m = new THREE.MeshLambertMaterial({ map: t, color: tint, side, emissive: 0x1d140d });
    wallCache.set(key, m);
    return m;
  }

  const M = {
    floor: new THREE.MeshPhongMaterial({ map: T.floor, color: 0x7d8892, shininess: 14, specular: 0x1c2022 }),
    ceil: new THREE.MeshLambertMaterial({ map: T.ceil }),
    glass: new THREE.MeshPhongMaterial({
      map: T.glass, color: 0x2e4050, transparent: true, opacity: 0.12,
      emissive: 0x0d1218, shininess: 22, specular: 0x2a323c, side: THREE.DoubleSide,
    }),
    metal: new THREE.MeshPhongMaterial({ map: T.metal, color: 0xb4bcc4, shininess: 30, specular: 0x3a424a }),
    steel: new THREE.MeshPhongMaterial({ color: 0x97a1a9, shininess: 46, specular: 0x4a545c }),
    counter: new THREE.MeshPhongMaterial({ map: B.panel || panelTex, color: 0xc0a488, shininess: 16, specular: 0x2a231a }),
    wood: new THREE.MeshPhongMaterial({ map: B.panel || panelTex, color: 0xcaa985, shininess: 22, specular: 0x33281c }),
    bench: new THREE.MeshLambertMaterial({ color: 0x36514b }),
    rack: new THREE.MeshLambertMaterial({ color: 0x2f353b }),
    rackEdge: new THREE.MeshLambertMaterial({ color: 0x4a525a }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xf3d9b0 }),
    frost: new THREE.MeshPhongMaterial({
      map: T.frost, color: 0x9fb1c4, transparent: true, opacity: 0.58,
      emissive: 0x131b24, shininess: 3, specular: 0x0b0f14,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    glowBack: new THREE.MeshBasicMaterial({ color: 0x1f2a36 }),
  };
  for (const k of ['metal', 'steel', 'counter', 'wood', 'bench', 'rack', 'rackEdge']) flat(M[k]);

  const root = new THREE.Group();
  root.name = 'dining-car';
  scene.add(root);

  const colliders = [];
  const interactives = [];
  const lamps = [];
  const lights = [];
  const lampUnits = [];

  root.add(plane(W, L, M.floor, 0, 0, 0, -Math.PI / 2, 0));
  root.add(plane(W, L, M.ceil, 0, H, 0, Math.PI / 2, 0));

  /* ── 两侧墙：窗台段 + 窗楣段 + 窗柱 ─────────────── */
  const bayZ = 2.2, bayCount = 8;
  const bay0 = -halfL + 2.0;
  for (const side of [-1, 1]) {
    const x = side * halfW;
    const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;

    // 吧台那侧不开窗：柜体与酒架贴墙，窗洞会和台面撞在一起
    if (side < 0) {
      root.add(plane(L, H, wallMat(L, H, 1.3, 0x93795c), x, H / 2, 0, 0, ry));
      continue;
    }

    root.add(plane(L, winSill, wallMat(L, winSill, 1.3, 0x93795c), x, winSill / 2, 0, 0, ry));
    root.add(plane(L, H - winTop, wallMat(L, H - winTop, 1.3, 0x93795c), x, (H + winTop) / 2, 0, 0, ry));

    const cols = [];
    root.add(plane(bay0 + halfL, winH, wallMat(bay0 + halfL, winH, 1.1, 0x93795c), x, winY, -halfL + (bay0 + halfL) / 2, 0, ry));
    root.add(plane(halfL - (bay0 + bayZ * bayCount), winH, wallMat(halfL - (bay0 + bayZ * bayCount), winH, 1.1, 0x93795c), x, winY, halfL - (halfL - (bay0 + bayZ * bayCount)) / 2, 0, ry));

    for (let i = 0; i < bayCount; i++) {
      const z0 = bay0 + bayZ * i;
      const zc = z0 + bayZ / 2;
      // 窗间墙墩用木板补，不再用 0.5 米厚的金属柱（贴墙看会糊成一片白墙）
      root.add(plane(colW, winH, wallMat(colW, winH, 0.8, 0x93795c), x, winY, z0 + colW / 2, 0, ry));
      root.add(plane(colW, winH, wallMat(colW, winH, 0.8, 0x93795c), x, winY, z0 + bayZ - colW / 2, 0, ry));
      cols.push(boxSpec(0.05, winH, 0.045, x - side * 0.004, winY, z0 + colW));
      cols.push(boxSpec(0.05, winH, 0.045, x - side * 0.004, winY, z0 + bayZ - colW));
      const g = plane(winW, winH, M.glass, x - side * 0.012, winY, zc, 0, ry);
      g.renderOrder = 1;
      root.add(g);
      cols.push(boxSpec(0.05, 0.055, winW + 0.06, x - side * 0.006, winTop + 0.01, zc));
      cols.push(boxSpec(0.05, 0.055, winW + 0.06, x - side * 0.006, winSill - 0.01, zc));
      cols.push(boxSpec(0.045, winH, 0.04, x - side * 0.02, winY, zc));
    }
    root.add(new THREE.Mesh(mergeGeometries(cols), M.metal));
  }

  /* ── 吧台：柜体、台面、踢脚、脚踏杆 ─────────────── */
  const barZ0 = D.barZ[0], barZ1 = D.barZ[1];
  const barLen = barZ1 - barZ0;
  const barZc = (barZ0 + barZ1) / 2;
  {
    const body = [];
    body.push(facetGeom(0.40, 0.96, barLen, 0.03).applyMatrix4(
      new THREE.Matrix4().makeTranslation(-0.54, 0.58, barZc)));
    body.push(boxSpec(0.05, 0.16, barLen, -0.76, 0.08, barZc));
    body.push(facetGeom(0.46, 0.05, barLen, 0.016).applyMatrix4(
      new THREE.Matrix4().makeTranslation(-0.54, 1.085, barZc)));
    root.add(new THREE.Mesh(mergeGeometries(body), M.counter));

    const trims = [];
    trims.push(boxSpec(0.022, 0.09, barLen, -0.315, 0.92, barZc));
    trims.push(boxSpec(0.030, 0.030, barLen, -0.28, 0.86, barZc));
    for (let z = barZ0 + 1.0; z < barZ1; z += 2.0) {
      trims.push(ngon(0.016, 0.30, 6).applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(-0.275, 0.72, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      )));
    }
    root.add(new THREE.Mesh(mergeGeometries(trims), M.steel));

    colliders.push({ minX: D.counterX[0], maxX: D.counterX[1], minZ: barZ0, maxZ: barZ1 });
  }

  /* ── 吧台背后那排柜：下柜、两排搁板、瓶子上架 ─────── */
  {
    const parts = [], shelves = [], bottles = [];

    parts.push(facetGeom(0.14, 0.98, barLen, 0.02).applyMatrix4(
      new THREE.Matrix4().makeTranslation(-1.43, 0.49, barZc)));
    parts.push(boxSpec(0.05, 0.40, barLen, -1.44, 1.20, barZc));
    parts.push(boxSpec(0.05, 1.16, barLen, -1.47, 1.70, barZc));

    shelves.push(facetGeom(0.15, 0.03, barLen, 0.008).applyMatrix4(
      new THREE.Matrix4().makeTranslation(-1.42, 1.44, barZc)));
    shelves.push(facetGeom(0.15, 0.03, barLen, 0.008).applyMatrix4(
      new THREE.Matrix4().makeTranslation(-1.42, 1.87, barZc)));

    // 瓶子：粗粗几支，排得不算整齐
    for (let z = barZ0 + 0.9; z < barZ1 - 0.6; z += 1.05) {
      const h = 0.20 + ((Math.abs(z) * 7) % 5) * 0.012;
      bottles.push(ngon(0.030, h, 6).applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(-1.415, 1.455 + h / 2, z),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1, 1)
      )));
      bottles.push(ngon(0.011, 0.07, 6).applyMatrix4(
        new THREE.Matrix4().makeTranslation(-1.415, 1.455 + h + 0.035, z)));
      if (((z * 10) | 0) % 3 === 0) {
        const h2 = 0.18 + ((Math.abs(z) * 11) % 4) * 0.01;
        bottles.push(ngon(0.028, h2, 6).applyMatrix4(new THREE.Matrix4().compose(
          new THREE.Vector3(-1.435, 1.885 + h2 / 2, z + 0.42),
          new THREE.Quaternion(),
          new THREE.Vector3(1, 1, 1)
        )));
      }
    }

    root.add(new THREE.Mesh(mergeGeometries(parts), M.counter));
    root.add(new THREE.Mesh(mergeGeometries(shelves), M.rackEdge));
    root.add(new THREE.Mesh(mergeGeometries(bottles), flat(new THREE.MeshPhongMaterial({
      color: 0x4a6b58, shininess: 60, specular: 0x6a7a70,
    }))));

    colliders.push({ minX: -1.50, maxX: -1.36, minZ: barZ0, maxZ: barZ1 });

    // 里侧尽头封住，只留车尾那个口进出
    root.add(plane(1.16, 2.30, wallMat(1.16, 2.30, 0.9, 0x93795c, THREE.DoubleSide),
      -0.92, 1.15, barZ0 - 0.02, 0, 0));
    colliders.push({ minX: -1.50, maxX: -0.34, minZ: barZ0 - 0.08, maxZ: barZ0 + 0.02 });
  }

  /* ── 吧台里的洗手池 ─────────────────────────────── */
  const SINK_Z = -6.0;
  {
    const grp = new THREE.Group();
    const rim = new THREE.Mesh(facetGeom(0.34, 0.06, 0.44, 0.012), M.steel);
    rim.position.set(-0.54, 1.105, SINK_Z);
    grp.add(rim);
    const bowl = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.36), new THREE.MeshPhongMaterial({
      color: 0x2a3138, shininess: 8, specular: 0x1a1f24,
    }));
    bowl.rotation.x = -Math.PI / 2;
    bowl.position.set(-0.54, 1.078, SINK_Z);
    grp.add(bowl);
    const tap = new THREE.Mesh(ngon(0.013, 0.20, 6), M.steel);
    tap.position.set(-0.68, 1.20, SINK_Z);
    grp.add(tap);
    const spout = new THREE.Mesh(ngon(0.011, 0.17, 6), M.steel);
    spout.rotation.z = Math.PI / 2;
    spout.position.set(-0.60, 1.29, SINK_Z);
    grp.add(spout);
    const handle = new THREE.Mesh(ngon(0.010, 0.09, 6), M.steel);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.70, 1.15, SINK_Z + 0.10);
    grp.add(handle);

    grp.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'sink-bar', name: '洗手池', kind: 'sink' }; });
    interactives.push(grp);
    root.add(grp);
  }

  /* ── 橱柜：吧台背后靠墙的一段，锁孔空着 ───────────── */
  const CUP_Z = -2.0;
  {
    const g = new THREE.Group();
    const body = new THREE.Mesh(facetGeom(0.26, 0.92, 1.10, 0.02), M.rack);
    body.position.set(-1.36, 0.46, CUP_Z);
    g.add(body);
    const doors = [];
    for (const dz of [-0.27, 0.27]) {
      const d = new THREE.Mesh(facetGeom(0.035, 0.84, 0.50, 0.008), M.steel);
      d.position.set(-1.235, 0.48, CUP_Z + dz);
      doors.push(d);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.22, 0.016), M.steel);
      h.position.set(-1.215, 0.52, CUP_Z + dz + (dz > 0 ? -0.16 : 0.16));
      g.add(h);
    }
    doors.forEach((d) => g.add(d));
    const lock = new THREE.Mesh(ngon(0.012, 0.02, 6), M.glowBack);
    lock.rotation.z = Math.PI / 2;
    lock.position.set(-1.214, 0.90, CUP_Z + 0.03);
    g.add(lock);

    g.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'cabinet', name: '橱柜', kind: '保留' }; });
    interactives.push(g);
    root.add(g);
  }

  /* ── 冷藏柜：嵌在背柜里，玻璃门里只有鸡蛋 ─────────── */
  const ICE_Z = 3.2;
  {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(facetGeom(0.22, 1.20, 0.86, 0.02), M.steel);
    frame.position.set(-1.37, 0.62, ICE_Z);
    g.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.94), new THREE.MeshPhongMaterial({
      color: 0x1f2c30, shininess: 60, specular: 0x3a4a50, transparent: true, opacity: 0.55,
    }));
    glass.rotation.y = Math.PI / 2;
    glass.position.set(-1.255, 0.66, ICE_Z);
    g.add(glass);
    const eggMat = new THREE.MeshLambertMaterial({ color: 0xd9cfb4 });
    for (let i = 0; i < 6; i++) {
      const egg = new THREE.Mesh(ngon(0.030, 0.05, 8), eggMat);
      egg.position.set(-1.285, 0.32 + (i % 2) * 0.06, ICE_Z - 0.30 + i * 0.10);
      g.add(egg);
    }
    g.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'icebox', name: '冷藏柜', kind: '保留' }; });
    interactives.push(g);
    root.add(g);
  }

  /* ── 右侧：长条卡座 + 餐桌 ───────────────────────── */
  {
    const seatParts = [];
    const backParts = [];
    const trimParts = [];
    for (let z = barZ0; z < barZ1; z += 2.0) {
      const len = Math.min(2.0, barZ1 - z);
      seatParts.push(facetGeom(D.benchX[1] - D.benchX[0], 0.13, len - 0.04, 0.035).applyMatrix4(
        new THREE.Matrix4().makeTranslation((D.benchX[0] + D.benchX[1]) / 2, 0.455, z + len / 2)));
      seatParts.push(boxSpec(D.benchX[1] - D.benchX[0] - 0.06, 0.40, len - 0.06,
        (D.benchX[0] + D.benchX[1]) / 2, 0.20, z + len / 2));
      backParts.push(facetGeom(0.10, 0.62, len - 0.06, 0.03).applyMatrix4(
        new THREE.Matrix4().makeTranslation(D.benchX[1] - 0.05, 0.82, z + len / 2)));
      trimParts.push(boxSpec(0.03, 0.05, len - 0.04, D.benchX[0] + 0.02, 0.44, z + len / 2));
    }
    root.add(new THREE.Mesh(mergeGeometries(seatParts), M.bench));
    root.add(new THREE.Mesh(mergeGeometries(backParts), M.bench));
    root.add(new THREE.Mesh(mergeGeometries(trimParts), M.rackEdge));
    colliders.push({ minX: D.benchX[0], maxX: 1.50, minZ: barZ0, maxZ: barZ1 });
  }

  {
    const topParts = [], legParts = [], diveParts = [];
    D.tableZ.forEach((zc, i) => {
      topParts.push(facetGeom(0.62, 0.055, D.tableLen, 0.05).applyMatrix4(
        new THREE.Matrix4().makeTranslation(0.61, 0.745, zc)));
      legParts.push(ngon(0.036, 0.72, 6).applyMatrix4(
        new THREE.Matrix4().makeTranslation(0.61, 0.36, zc - 0.52)));
      legParts.push(ngon(0.036, 0.72, 6).applyMatrix4(
        new THREE.Matrix4().makeTranslation(0.61, 0.36, zc + 0.52)));
      legParts.push(boxSpec(0.50, 0.03, 0.03, 0.61, 0.20, zc));
      // 桌与桌之间的矮隔板
      if (i < D.tableZ.length - 1) {
        diveParts.push(boxSpec(0.60, 0.42, 0.03, 0.61, 0.64, zc + D.tableLen / 2 + 0.15));
      }
      colliders.push({ minX: 0.30, maxX: 0.92, minZ: zc - D.tableLen / 2, maxZ: zc + D.tableLen / 2 });
    });
    root.add(new THREE.Mesh(mergeGeometries(topParts), M.wood));
    root.add(new THREE.Mesh(mergeGeometries(legParts), M.rackEdge));
    root.add(new THREE.Mesh(mergeGeometries(diveParts), M.counter));
  }

  /* ── 桌上摆件：两副盘子和一只杯 ─────────────────── */
  {
    const plateMat = new THREE.MeshPhongMaterial({ color: 0xcfd4d2, shininess: 40, specular: 0x596064 });
    flat(plateMat);
    D.tableZ.forEach((zc, i) => {
      for (const dz of [-0.36, 0.36]) {
        const p = new THREE.Mesh(ngon(0.115, 0.012, 12), plateMat);
        p.position.set(0.52, 0.784, zc + dz);
        p.scale.set(1, 1, 0.86);
        root.add(p);
      }
      const cup = makeCup();
      cup.position.set(0.78, 0.774, zc + 0.02);
      cup.rotation.y = i * 1.3;
      root.add(cup);
    });
  }

  /* ── 吧台上的三样东西：菜单板、调味罐、点单夹 ─────── */
  {
    // 菜单板：斜靠在台面上，正面朝走道
    const menu = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.40, 0.014), M.counter);
    board.position.set(0, 0.20, 0);
    board.rotation.x = -0.16;
    menu.add(board);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.35), new THREE.MeshLambertMaterial({
      map: menuTexture(),
    }));
    paper.position.set(0, 0.205, 0.009);
    paper.rotation.x = -0.16;
    menu.add(paper);
    const foot = new THREE.Mesh(facetGeom(0.22, 0.03, 0.10, 0.008), M.rackEdge);
    foot.position.set(0, 0.012, 0.02);
    menu.add(foot);
    menu.position.set(-0.30, 1.108, 5.2);
    menu.rotation.y = Math.PI / 2;
    menu.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'menu', name: '菜单', kind: '保留' }; });
    interactives.push(menu);
    root.add(menu);

    // 调味罐：一罐咖喱粉，盖子歪着
    const tin = new THREE.Group();
    const jar = new THREE.Mesh(ngon(0.055, 0.13, 8), new THREE.MeshPhongMaterial({
      color: 0xb1852f, shininess: 26, specular: 0x4a3a1a,
    }));
    jar.position.y = 0.065;
    tin.add(jar);
    const lid = new THREE.Mesh(ngon(0.058, 0.02, 8), M.rackEdge);
    lid.position.set(0.004, 0.136, 0);
    lid.rotation.z = 0.12;
    tin.add(lid);
    tin.position.set(-0.52, 1.112, 1.2);
    tin.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'spice', name: '调味罐', kind: '保留' }; });
    interactives.push(tin);
    root.add(tin);

    // 点单夹：一张压在夹板上的单子
    const pad = new THREE.Group();
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.012, 0.15), M.rackEdge);
    clip.position.y = 0.006;
    pad.add(clip);
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.13), new THREE.MeshLambertMaterial({
      map: TX.paperTexture('#cfc6ae'),
    }));
    bill.rotation.x = -Math.PI / 2;
    bill.position.y = 0.013;
    pad.add(bill);
    pad.position.set(-0.62, 1.112, -0.6);
    pad.rotation.y = 0.22;
    pad.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'orderpad', name: '点单夹', kind: '保留' }; });
    interactives.push(pad);
    root.add(pad);
  }

  /* ── 掉在桌子底下的那张身份证 ───────────────────── */
  {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.004, 0.058), new THREE.MeshPhongMaterial({
      color: 0xbfb6a2, shininess: 20, specular: 0x2a2820,
    }));
    card.position.set(0.30, 0.028, -3.2);
    card.rotation.set(0, 0.62, 0);
    card.traverse((o) => { if (o.isMesh) o.userData.interactive = { id: 'idcard', name: '一张卡', kind: '遗留物' }; });
    interactives.push(card);
    root.add(card);
  }

  /* ── 顶灯：暖色，每段一盏 ───────────────────────── */
  {
    const lampParts = [];
    for (let i = 0; i < 6; i++) {
      const z = -9.5 + i * 3.8;
      lampParts.push(boxSpec(1.10, 0.05, 0.26, 0, H - 0.045, z));
      const pl = new THREE.PointLight(0xffeedd, 16.0, 16.0, 1.2);
      pl.position.set(0, H - 0.20, z);
      root.add(pl);
      lights.push(pl);

      const panelMat = new THREE.MeshBasicMaterial({ color: 0xf3d9b0 });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.00, 0.20), panelMat);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(0, H - 0.072, z);
      root.add(panel);

      lampUnits.push({ light: pl, panel, panelMat, panelBase: panelMat.color.clone(), baseIntensity: 12.0, z });
      lamps.push({ mesh: panel });
    }
    root.add(new THREE.Mesh(mergeGeometries(lampParts), M.rackEdge));

    // 餐桌上方两盏小吊灯
    for (const zc of [D.tableZ[0], D.tableZ[2]]) {
      const cord = new THREE.Mesh(ngon(0.006, 0.34, 6), M.rackEdge);
      cord.position.set(0.61, H - 0.17, zc);
      root.add(cord);
      const shade = new THREE.Mesh(ngon(0.085, 0.10, 8), M.rack);
      shade.position.set(0.61, H - 0.38, zc);
      shade.rotation.x = Math.PI;
      root.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf8e2bc }));
      bulb.position.set(0.61, H - 0.43, zc);
      root.add(bulb);
    }
  }

  /* ── 两端门：磨砂玻璃，车尾那扇可以推开 ─────────── */
  const doors = [];
  function frostDoor({ x = 0, z, rotY = 0, w = 0.96, h = 2.30, fw = 0.12, slide = 0, id = null, name = '车门', max = -0.94 }) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const gw = w - fw * 2, gh = h - fw * 2;
    g.add(new THREE.Mesh(mergeGeometries([
      boxSpec(w + 0.14, fw, 0.12, 0, h - fw / 2 + 0.07, 0),
      boxSpec(w + 0.14, fw * 1.5, 0.12, 0, fw * 0.75, 0),
      boxSpec(fw, h + 0.07, 0.12, -(w - fw) / 2 - 0.07, h / 2, 0),
      boxSpec(fw, h + 0.07, 0.12, (w - fw) / 2 + 0.07, h / 2, 0),
    ]), M.metal));

    const leaf = new THREE.Group();
    leaf.position.set(-w / 2 - w * slide, 0, 0);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(gw + 0.06, gh + 0.06), M.glowBack);
    back.position.set(w / 2, h / 2, -0.02);
    leaf.add(back);

    const fro = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), M.frost);
    fro.position.set(w / 2, h / 2, 0.05);
    fro.renderOrder = 2;
    leaf.add(fro);

    leaf.add(new THREE.Mesh(mergeGeometries([
      boxSpec(w, fw, 0.075, w / 2, h - fw / 2, 0.048),
      boxSpec(w, fw * 1.5, 0.075, w / 2, fw * 0.75, 0.048),
      boxSpec(fw, h, 0.075, fw / 2, h / 2, 0.048),
      boxSpec(fw, h, 0.075, w - fw / 2, h / 2, 0.048),
    ]), M.metal));

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.34, 0.055), M.metal);
    handle.position.set(w - fw * 0.6, h * 0.515, 0.10);
    leaf.add(handle);

    g.add(leaf);
    root.add(g);

    if (id) {
      g.traverse((o) => { if (o.isMesh) o.userData.interactive = { id, name, kind: 'door' }; });
      const collider = { minX: x - w / 2, maxX: x + w / 2, minZ: z - 0.05, maxZ: z + 0.05 };
      colliders.push(collider);
      doors.push({ id, name, leaf, w, cur: slide, target: slide, max, collider });
    }
    return g;
  }

  {
    const dw = 0.96, dh = 2.30;
    const dL = -dw / 2, dR = dw / 2;
    const leftW = dL + halfW;
    const rightW = halfW - dR;
    const DS = THREE.DoubleSide;
    const mwL = wallMat(leftW, H, 0.85, 0x93795c, DS);
    const mwR = wallMat(rightW, H, 0.85, 0x93795c, DS);
    const mwTop = wallMat(dw, H - dh, 0.85, 0x93795c, DS);
    for (const end of [-1, 1]) {
      const z = end * halfL;
      const ry = end < 0 ? 0 : Math.PI;
      root.add(plane(leftW, H, mwL, -(halfW - leftW / 2), H / 2, z, 0, ry));
      root.add(plane(rightW, H, mwR, halfW - rightW / 2, H / 2, z, 0, ry));
      root.add(plane(dw, H - dh, mwTop, 0, dh + (H - dh) / 2, z, 0, ry));
      colliders.push({ minX: -halfW, maxX: dL, minZ: z - 0.06, maxZ: z + 0.06 });
      colliders.push({ minX: dR, maxX: halfW, minZ: z - 0.06, maxZ: z + 0.06 });
    }
  }

  frostDoor({ x: 0, z: -halfL, rotY: 0, w: 0.96, h: 2.30, fw: 0.12 });
  frostDoor({ x: 0, z: halfL, rotY: Math.PI, w: 0.96, h: 2.30, fw: 0.12, id: 'door-dc-rear', name: '车门' });

  /* ── 窗外：贴墙的隧道壁，纹理与灯一起往后跑 ─────── */
  let tunnelLampGroup = null;
  let tunnelTex = null;
  let tunnelScroll = 0;
  {
    const tunnel = new THREE.Group();
    tunnel.name = 'car-tunnel';
    const twCanvas = document.createElement('canvas');
    twCanvas.width = 1024; twCanvas.height = 256;
    const g = twCanvas.getContext('2d');

    // 视口只落在 canvas 第 117~156 行，亮度与细节都压在这一带
    const vg = g.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, '#0f141a');
    vg.addColorStop(0.30, '#232b35');
    vg.addColorStop(0.44, '#414b57');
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

    const twTex = new THREE.CanvasTexture(twCanvas);
    twTex.wrapS = twTex.wrapT = THREE.RepeatWrapping;
    twTex.repeat.set(14, 1);
    twTex.colorSpace = THREE.SRGBColorSpace;

    const tunnelMat = new THREE.MeshBasicMaterial({ map: twTex });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x3f4c5c });
    const span = 96, TUN_X = 4.6, STRIP_GAP = 9;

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
      depthWrite: false, opacity: 0.18,
    });

    const lampGroup = new THREE.Group();
    tunnel.add(lampGroup);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(span, 5.0), tunnelMat);
      wall.position.set(side * TUN_X, 1.5, 0);
      wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      tunnel.add(wall);

      for (let k = 0; k < 12; k++) {
        const z = -span / 2 + STRIP_GAP / 2 + k * STRIP_GAP;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.46), lampMat);
        strip.position.set(side * (TUN_X - 0.05), 1.52, z);
        lampGroup.add(strip);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), glowMat);
        glow.position.set(side * (TUN_X - 0.09), 1.52, z);
        glow.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        lampGroup.add(glow);
      }
    }
    root.add(tunnel);
    tunnelLampGroup = lampGroup;
    tunnelTex = twTex;
  }

  const TUNNEL_SPEED = 6.5;
  const TUNNEL_GAP = 9;

  function update(dt) {
    // 车厢在走，吊灯跟着晃一点
    const t = performance.now() * 0.001;
    root.rotation.z = Math.sin(t * 0.7) * 0.0016;

    // 窗外的隧道壁与壁灯一起往后跑
    tunnelScroll = (tunnelScroll + dt * TUNNEL_SPEED) % TUNNEL_GAP;
    if (tunnelLampGroup) tunnelLampGroup.position.z = -tunnelScroll;
    if (tunnelTex) tunnelTex.offset.x = (tunnelTex.offset.x + (dt * TUNNEL_SPEED) / 6.86) % 1;
  }

  return {
    root,
    bounds: { minX: -halfW, maxX: halfW, minZ: -halfL, maxZ: halfL },
    colliders,
    interactives,
    update,
    lamps,
    lights,
    lampUnits,
    doors,
  };
}
