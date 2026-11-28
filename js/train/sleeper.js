/**
 * 卧铺车厢：老式 25 型硬卧的敞开式隔间。
 * 一侧八间隔间（每间三铺 × 两列），另一侧贯通通道；两端各一扇磨砂玻璃门。
 * 全部由代码生成，纹理与硬座车厢共用 textures.js。
 */
import * as THREE from '../../vendor/three/three.module.js';
import * as TX from './textures.js';
import { makeCup, makeShoe, makeComb, makeTrunk, makeFlask } from './props.js';
import { facetGeom, ngon, flat } from './lowpoly.js';

export const SLEEPER = {
  L: 22.4, W: 3.0, H: 2.55,
  lobby: 2.4,        // 两端门厅长度
  bayZ: 2.2,         // 每间隔间沿 z 的长度
  bayCount: 8,
  winSill: 0.95,
  winTop: 1.72,
  berthX: [-1.47, 0.30],   // 铺位沿 x 的两端
  berthLevels: [0.46, 0.98, 1.50],
  berthW: 0.75,      // 每列铺位宽（z）
  gapZ: 0.70,        // 两列铺位之间的站立空隙
};

/* ── 几何合并：同硬座车厢，把一堆盒子压成一个 mesh ── */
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

export function buildSleeperCar(scene, maps = null) {
  const S = SLEEPER;
  const { L, W, H, lobby, bayZ, bayCount, winSill, winTop } = S;
  const halfL = L / 2, halfW = W / 2;
  const bay0 = -halfL + lobby;          // 隔间区起点 z
  const winW = 1.2, colW = 0.5;
  const winH = winTop - winSill;
  const winY = (winSill + winTop) / 2;

  const B = maps || {};
  const T = {
    floor: B.floor || TX.floorTexture(),
    wall: B.wall || TX.wallTexture(),
    metal: TX.metalTexture(),
    ceil: B.ceil || TX.ceilingTexture(),
    glass: TX.glassTexture(),
    frost: TX.frostTexture(),
    paper: TX.paperTexture(),
  };
  if (B.floor) { T.floor = T.floor.clone(); T.floor.needsUpdate = true; T.floor.repeat.set(3.6, 24); }

  // 墙面：按尺寸重算平铺，避免一块墙被拉成一条
  const wallCache = new Map();
  function wallMat(w, h, dens = 1.3, tint = 0x8b96a2, side = THREE.FrontSide) {
    const key = w.toFixed(2) + 'x' + h.toFixed(2) + 'x' + dens + 'x' + tint.toString(16) + 'x' + side;
    if (wallCache.has(key)) return wallCache.get(key);
    const t = T.wall.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, w / dens), Math.max(0.5, h / dens));
    const m = new THREE.MeshLambertMaterial({ map: t, color: tint, side });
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
    metal: new THREE.MeshPhongMaterial({ map: T.metal, shininess: 26, specular: 0x333a40 }),
    panel: B.panel
      ? new THREE.MeshPhongMaterial({ map: B.panel, color: 0x6d6a60, shininess: 12, specular: 0x24201a })
      : new THREE.MeshPhongMaterial({ color: 0x565b56, shininess: 14, specular: 0x1e2226 }),
    berth: B.panel
      ? new THREE.MeshPhongMaterial({ map: B.panel, color: 0x4c4942, shininess: 16, specular: 0x2a251e })
      : new THREE.MeshPhongMaterial({ color: 0x5b646c, shininess: 22, specular: 0x2a3036, emissive: 0x0b0e12 }),
    mat: B.linen
      ? new THREE.MeshLambertMaterial({ map: B.linen, color: 0x585d64 })
      : new THREE.MeshLambertMaterial({ color: 0x6a665c }),
    sheet: B.linen
      ? new THREE.MeshLambertMaterial({ map: B.linen, color: 0x757b84 })
      : new THREE.MeshLambertMaterial({ color: 0x767d80 }),
    towel: B.linen
      ? new THREE.MeshLambertMaterial({ map: B.linen, color: 0x4e5359 })
      : new THREE.MeshLambertMaterial({ color: 0x4e5359 }),
    rack: new THREE.MeshLambertMaterial({ color: 0x2f353b }),
    rackEdge: new THREE.MeshLambertMaterial({ color: 0x4a525a }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xa8bcd6 }),
    frost: new THREE.MeshPhongMaterial({
      map: T.frost, color: 0x9fb1c4, transparent: true, opacity: 0.58,
      emissive: 0x131b24, shininess: 3, specular: 0x0b0f14,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    glowBack: new THREE.MeshBasicMaterial({ color: 0x1f2a36 }),
  };

  // 低多边形：统一分面着色，每块平面各自受光
  for (const k of ['panel', 'berth', 'mat', 'sheet', 'towel', 'rack', 'rackEdge', 'metal']) flat(M[k]);

  const root = new THREE.Group();
  root.name = 'sleeper-car';
  scene.add(root);

  const colliders = [];
  const interactives = [];
  const lamps = [];
  const lights = [];
  const lampUnits = [];   // 断电演出用：每盏灯的灯罩与光源成对

  /* ── 地板 / 天花板 ───────────────────────────── */
  root.add(plane(W, L, M.floor, 0, 0, 0, -Math.PI / 2, 0));
  root.add(plane(W, L, M.ceil, 0, H, 0, Math.PI / 2, 0));

  /* ── 两侧墙：窗台段 + 窗楣段 + 窗柱 ─────────────── */
  for (const side of [-1, 1]) {
    const x = side * halfW;
    const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(plane(L, winSill, wallMat(L, winSill, 1.3, 0x7e8894), x, winSill / 2, 0, 0, ry));
    root.add(plane(L, H - winTop, wallMat(L, H - winTop, 1.3, 0x7e8894), x, (H + winTop) / 2, 0, 0, ry));

    const cols = [];
    // 两端门厅是整段实墙（用墙面材质，不能混进铝合金柱里）
    root.add(plane(lobby, winH, wallMat(lobby, winH, 1.1, 0x7e8894), x, winY, -halfL + lobby / 2, 0, ry));
    root.add(plane(lobby, winH, wallMat(lobby, winH, 1.1, 0x7e8894), x, winY, halfL - lobby / 2, 0, ry));

    for (let i = 0; i < bayCount; i++) {
      const z0 = bay0 + bayZ * i;
      const zc = z0 + bayZ / 2;
      // 窗两侧的柱（每间各留一半，拼起来正好 0.5 宽以上的实体）
      cols.push(boxSpec(0.07, winH, colW, x, winY, z0 + colW / 2));
      cols.push(boxSpec(0.07, winH, colW, x, winY, z0 + bayZ - colW / 2));

      const g = plane(winW, winH, M.glass, x - side * 0.012, winY, zc, 0, ry);
      g.renderOrder = 1;
      root.add(g);

      // 铝合金窗框：上下两条 + 竖向中梃
      cols.push(boxSpec(0.05, 0.055, winW + 0.06, x - side * 0.006, winTop + 0.01, zc));
      cols.push(boxSpec(0.05, 0.055, winW + 0.06, x - side * 0.006, winSill - 0.01, zc));
      cols.push(boxSpec(0.045, winH, 0.04, x - side * 0.02, winY, zc));
    }
    root.add(new THREE.Mesh(mergeGeometries(cols), M.metal));
  }

  /* ── 隔间隔板 ─────────────────────────────────── */
  const panelSpecs = [];
  const berthSpecs = [];
  const matSpecs = [];
  const railSpecs = [];
  const ladderSpecs = [];
  const edgeSpecs = [];
  const trimSpecs = [];
  const blanketSpecs = [];
  const panelX = (S.berthX[0] + S.berthX[1]) / 2;
  const panelW = S.berthX[1] - S.berthX[0];
  const colOffset = S.gapZ / 2 + S.berthW / 2;   // 每列铺位中心相对隔间中心的偏移

  for (let i = 0; i <= bayCount; i++) {
    const zb = bay0 + bayZ * i;
    panelSpecs.push(boxSpec(panelW, 2.30, 0.045, panelX, 1.16, zb));
    // 隔板靠通道的立边包一道铝条，走道里看是一串竖线
    edgeSpecs.push(facetGeom(0.05, 2.24, 0.078, 0.018)
      .applyMatrix4(new THREE.Matrix4().makeTranslation(S.berthX[1] - 0.008, 1.14, zb)));

    // 隔板靠通道那一侧的立边，顺手当上下铺的扶手柱
    if (i > 0 && i < bayCount) {
      // 爬梯：六边形立杆 + 五根六边形横档
      for (const dz of [-0.26, 0.26]) {
        ladderSpecs.push(ngon(0.016, 1.62, 6)
          .applyMatrix4(new THREE.Matrix4().makeTranslation(S.berthX[1] + 0.04, 1.06, zb + dz)));
      }
      for (let k = 0; k < 5; k++) {
        ladderSpecs.push(ngon(0.014, 0.52, 6).applyMatrix4(new THREE.Matrix4().compose(
          new THREE.Vector3(S.berthX[1] + 0.04, 0.34 + k * 0.33, zb),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        )));
      }
    }
  }

  for (let i = 0; i < bayCount; i++) {
    const zc = bay0 + bayZ * i + bayZ / 2;
    for (const dz of [-colOffset, colOffset]) {
      const bz = zc + dz;
      colliders.push({
        minX: S.berthX[0], maxX: S.berthX[1],
        minZ: bz - S.berthW / 2, maxZ: bz + S.berthW / 2,
      });
      for (const lv of S.berthLevels) {
        berthSpecs.push(boxSpec(panelW, 0.05, S.berthW, panelX, lv, bz));
        matSpecs.push(boxSpec(panelW - 0.10, 0.055, S.berthW - 0.09, panelX, lv + 0.045, bz));
        if (lv > 0.5) railSpecs.push(boxSpec(0.03, 0.17, S.berthW - 0.06, S.berthX[1] - 0.02, lv + 0.15, bz));

        // 铺位前沿包一圈铝边
        trimSpecs.push(facetGeom(0.034, 0.030, S.berthW, 0.012)
          .applyMatrix4(new THREE.Matrix4().makeTranslation(S.berthX[1] - 0.017, lv, bz)));

        // 叠好的毯子：压在靠窗那一头，每张歪一点
        if (lv < 1.6) {
          blanketSpecs.push(facetGeom(0.34, 0.075, S.berthW - 0.14, 0.026).applyMatrix4(
            new THREE.Matrix4().compose(
              new THREE.Vector3(S.berthX[0] + 0.80, lv + 0.105, bz + (i % 2 ? 0.035 : -0.03)),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ((i * 7 + (dz > 0 ? 3 : 0)) % 5 - 2) * 0.045, 0)),
              new THREE.Vector3(1, 1, 1)
            )));
        }
      }
    }
  }

  root.add(new THREE.Mesh(mergeGeometries(panelSpecs), M.panel));
  root.add(new THREE.Mesh(mergeGeometries(berthSpecs), M.berth));
  root.add(new THREE.Mesh(mergeGeometries(matSpecs), M.mat));
  root.add(new THREE.Mesh(mergeGeometries(railSpecs), M.metal));
  root.add(new THREE.Mesh(mergeGeometries(ladderSpecs), M.metal));
  root.add(new THREE.Mesh(mergeGeometries(edgeSpecs), M.rackEdge));
  root.add(new THREE.Mesh(mergeGeometries(trimSpecs), M.rackEdge));
  root.add(new THREE.Mesh(mergeGeometries(blanketSpecs),
    flat(new THREE.MeshLambertMaterial({ color: 0xb3b0a6 }))));

  // 枕头：靠窗那一头上铺各一只
  {
    const pillowSpecs = [];
    for (let i = 0; i < bayCount; i++) {
      const zc = bay0 + bayZ * i + bayZ / 2;
      for (const dz of [-colOffset, colOffset]) {
        for (const lv of S.berthLevels) {
          if (lv > 1.4) continue;
          pillowSpecs.push(boxSpec(0.34, 0.10, 0.44, S.berthX[0] + 0.26, lv + 0.09, zc + dz));
        }
      }
    }
    root.add(new THREE.Mesh(mergeGeometries(pillowSpecs), M.sheet));
  }

  /* ── 通道上方的行李架 ─────────────────────────── */
  {
    const rackZ0 = bay0, rackLen = bayZ * bayCount;
    const rackX = (S.berthX[1] + halfW) / 2 + 0.29;
    const parts = [];
    parts.push(boxSpec(0.36, 0.03, rackLen, rackX, 2.06, rackZ0 + rackLen / 2));
    parts.push(boxSpec(0.026, 0.10, rackLen, rackX - 0.17, 2.11, rackZ0 + rackLen / 2));
    for (let k = 0; k <= rackLen; k += 1.1) {
      parts.push(boxSpec(0.34, 0.05, 0.055, rackX, 2.03, rackZ0 + k));
    }
    for (let z = rackZ0 + 1.1; z < rackZ0 + rackLen; z += 2.2) {
      parts.push(boxSpec(0.03, 0.40, 0.03, rackX + 0.14, 1.86, z));
    }
    root.add(new THREE.Mesh(mergeGeometries(parts), M.rackEdge));
  }

  /* ── 隔板上的号牌 & 通道侧窗下的折叠边座 ────────── */
  {
    const seatParts = [];
    for (let i = 0; i < bayCount; i++) {
      const zc = bay0 + bayZ * i + bayZ / 2;
      seatParts.push(boxSpec(0.40, 0.04, 0.62, halfW - 0.24, 0.44, zc));
      seatParts.push(boxSpec(0.04, 0.44, 0.04, halfW - 0.09, 0.22, zc - 0.26));
      seatParts.push(boxSpec(0.04, 0.44, 0.04, halfW - 0.09, 0.22, zc + 0.26));
    }
    root.add(new THREE.Mesh(mergeGeometries(seatParts), M.rack));
  }

  /* ── 门厅陈设：洗手台与开水炉，进门先看见点东西 ─── */
  {
    const put = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };
    const zL = halfL - lobby / 2 - 0.30;

    // 洗手台（左）：柜体、台面、盆、镜子
    put(facetGeom(0.42, 0.78, 0.92, 0.03), M.rack, -1.24, 0.39, zL);
    put(facetGeom(0.46, 0.05, 0.96, 0.018), M.metal, -1.24, 0.805, zL);
    put(facetGeom(0.34, 0.06, 0.72, 0.02), M.rack, -1.24, 0.835, zL);
    // 毛巾杆 + 搭着的毛巾（公共洗手台不放镜子，换成更耐看的挂件）
    put(new THREE.BoxGeometry(0.030, 0.030, 0.76), M.rackEdge, -1.455, 1.54, zL);
    put(new THREE.BoxGeometry(0.022, 0.16, 0.022), M.rackEdge, -1.455, 1.46, zL - 0.30);
    put(new THREE.BoxGeometry(0.022, 0.16, 0.022), M.rackEdge, -1.455, 1.46, zL + 0.30);
    put(new THREE.BoxGeometry(0.055, 0.40, 0.32), M.towel, -1.425, 1.32, zL + 0.16);
    colliders.push({ minX: -1.48, maxX: -1.00, minZ: zL - 0.50, maxZ: zL + 0.50 });

    // 开水炉（右）
    put(facetGeom(0.36, 1.04, 0.52, 0.03), M.rackEdge, 1.30, 0.52, zL);
    put(facetGeom(0.32, 0.08, 0.48, 0.018), M.metal, 1.30, 1.08, zL);
    put(ngon(0.032, 0.05, 6), M.lamp, 1.30, 1.00, zL + 0.22);
    colliders.push({ minX: 1.10, maxX: 1.48, minZ: zL - 0.30, maxZ: zL + 0.30 });

    // 门厅顶灯
    put(new THREE.BoxGeometry(0.50, 0.06, 0.26), M.rackEdge, 0, H - 0.05, zL + 0.55);
    put(new THREE.BoxGeometry(0.42, 0.02, 0.20), M.lamp, 0, H - 0.082, zL + 0.55);
    const lobbyLight = new THREE.PointLight(0xd6e6ff, 3.8, 7.5, 1.35);
    lobbyLight.position.set(0, H - 0.20, zL + 0.55);
    root.add(lobbyLight);
    lights.push(lobbyLight);
  }

  /* ── 两端门：磨砂玻璃，车尾那扇可以推开 ─────────── */
  const doors = [];

  function frostDoor({ x = 0, z, rotY = 0, w = 0.96, h = 2.00, fw = 0.13, open = 0, slide = 0, id = null, name = '车门', max = -0.94 }) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const gw = w - fw * 2, gh = h - fw * 2;

    // 门框：贴墙不动
    g.add(new THREE.Mesh(mergeGeometries([
      boxSpec(w + 0.14, fw, 0.12, 0, h - fw / 2 + 0.07, 0),
      boxSpec(w + 0.14, fw * 1.5, 0.12, 0, fw * 0.75, 0),
      boxSpec(fw, h + 0.07, 0.12, -(w - fw) / 2 - 0.07, h / 2, 0),
      boxSpec(fw, h + 0.07, 0.12, (w - fw) / 2 + 0.07, h / 2, 0),
    ]), M.metal));

    // 门板：绕左侧铰链转，或者沿导轨滑到墙边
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

    leaf.rotation.y = open;
    g.add(leaf);
    root.add(g);

    if (id) {
      g.traverse((o) => {
        if (o.isMesh) o.userData.interactive = { id, name, kind: 'door' };
      });
      const collider = { minX: x - w / 2, maxX: x + w / 2, minZ: z - 0.05, maxZ: z + 0.05 };
      colliders.push(collider);
      doors.push({ id, name, leaf, w, cur: slide, target: slide, max, collider, open: Math.abs(slide) > 0.01 });
    }
    return g;
  }

  // 两端端墙：门洞往右挪，进门正对过道
  const doorX = 0;
  {
    const dw = 0.96, dh = 2.30;
    const dL = doorX - dw / 2, dR = doorX + dw / 2;
    const leftW = dL + halfW;
    const rightW = halfW - dR;
    const DS = THREE.DoubleSide;
    const mwL = wallMat(leftW, H, 0.85, 0x8e99a6, DS);
    const mwR = wallMat(rightW, H, 0.85, 0x8e99a6, DS);
    const mwTop = wallMat(dw, H - dh, 0.85, 0x8e99a6, DS);
    for (const end of [-1, 1]) {
      const z = end * halfL;
      const ry = end < 0 ? 0 : Math.PI;
      root.add(plane(leftW, H, mwL, -(halfW - leftW / 2), H / 2, z, 0, ry));
      root.add(plane(rightW, H, mwR, halfW - rightW / 2, H / 2, z, 0, ry));
      root.add(plane(dw, H - dh, mwTop, doorX, dh + (H - dh) / 2, z, 0, ry));
      colliders.push({ minX: -halfW, maxX: dL, minZ: z - 0.06, maxZ: z + 0.06 });
      colliders.push({ minX: dR, maxX: halfW, minZ: z - 0.06, maxZ: z + 0.06 });
    }
  }

  // 车头那扇关着；朝风挡这头滑开，人从这里进来
  frostDoor({ x: doorX, z: -halfL, rotY: 0, w: 0.96, h: 2.30, fw: 0.12, id: 'door-sl-front', name: '车门' });
  frostDoor({ x: doorX, z: halfL, rotY: Math.PI, w: 0.96, h: 2.30, fw: 0.12, id: 'door-sl-rear', name: '车门' });

  /* ── 窗外隧道：和硬座同一套做法 ─────────────────── */
  const tunnel = new THREE.Group();
  tunnel.name = 'car-tunnel';
  {
    const twCanvas = document.createElement('canvas');
    twCanvas.width = 512; twCanvas.height = 128;
    const g = twCanvas.getContext('2d');
    g.fillStyle = '#3c4652';
    g.fillRect(0, 0, 512, 128);
    g.save();
    g.translate(256, 66);
    g.scale(1.0, 0.42);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, 250);
    grd.addColorStop(0, 'rgba(168,196,226,0.62)');
    grd.addColorStop(0.42, 'rgba(122,152,188,0.24)');
    grd.addColorStop(1, 'rgba(60,70,82,0)');
    g.fillStyle = grd;
    g.fillRect(-256, -128, 512, 256);
    g.restore();
    g.fillStyle = 'rgba(28,34,41,0.5)';
    for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 3, 128);
    g.fillRect(0, 96, 512, 2);

    const twTex = new THREE.CanvasTexture(twCanvas);
    twTex.wrapS = twTex.wrapT = THREE.RepeatWrapping;
    twTex.repeat.set(10, 1);
    twTex.colorSpace = THREE.SRGBColorSpace;

    const tunnelMat = new THREE.MeshBasicMaterial({ map: twTex });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x9fb6d0 });
    const span = 90, TUN_X = 4.6, STRIP_GAP = 9;

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 128;
    {
      const gg = glowCanvas.getContext('2d');
      const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(226,238,255,0.9)');
      gr.addColorStop(0.28, 'rgba(160,190,225,0.42)');
      gr.addColorStop(0.62, 'rgba(110,145,185,0.12)');
      gr.addColorStop(1, 'rgba(80,110,150,0)');
      gg.fillStyle = gr;
      gg.fillRect(0, 0, 128, 128);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, opacity: 0.12,
    });

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(span, 5.0), tunnelMat);
      wall.position.set(side * TUN_X, 1.5, 0);
      wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      tunnel.add(wall);
      for (let k = 0; k < 12; k++) {
        const z = -span / 2 + STRIP_GAP / 2 + k * STRIP_GAP;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.85), lampMat);
        strip.position.set(side * (TUN_X - 0.1), 1.42, z);
        tunnel.add(strip);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), glowMat);
        glow.position.set(side * (TUN_X - 0.12), 1.42, z);
        glow.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        tunnel.add(glow);
      }
    }
    root.add(tunnel);
  }

  /* ── 灯：通道顶上一排方形吸顶灯 ─────────────────── */
  {
    const lampParts = [];
    for (let k = 0; k < bayCount; k += 2) {
      const z = bay0 + bayZ * (k + 1);
      lampParts.push(boxSpec(0.62, 0.06, 0.30, 0.1, H - 0.05, z));

      const pl = new THREE.PointLight(0xd6e6ff, 13.0, 15.0, 1.2);
      pl.position.set(0.45, H - 0.18, z);
      root.add(pl);
      lights.push(pl);

      // 每盏灯的发光面单独一个 mesh：断电时要一盏一盏灭
      const panelMat = new THREE.MeshBasicMaterial({ color: 0xc4d8ef });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.24), panelMat);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(0.1, H - 0.084, z);
      root.add(panel);

      lampUnits.push({ light: pl, panel, panelMat, baseIntensity: 13.0, z });
      lamps.push({ mesh: panel });
    }
    root.add(new THREE.Mesh(mergeGeometries(lampParts), M.rackEdge));
  }

  /* ── 可检视物 ─────────────────────────────────── */
  const addItem = (mesh, info) => {
    mesh.userData.interactive = info;
    interactives.push(mesh);
    root.add(mesh);
    return mesh;
  };

  // 某间下铺上摊着的一张纸
  {
    const zc = bay0 + bayZ * 2 + bayZ / 2;
    const sheet = plane(0.26, 0.34,
      new THREE.MeshLambertMaterial({ map: TX.paperTexture('#c9c2ab') }),
      -0.2, 0.505, zc + colOffset, -Math.PI / 2 + 0.04, 0.28);
    addItem(sheet, { id: 'note', name: '一张纸', kind: '遗留物' });
  }

  // 过道里的一只暖水瓶
  {
    const bottle = makeFlask();
    bottle.position.set(0.92, 0, bay0 + bayZ * 5 + 0.9);
    addItem(bottle, { id: 'thermos', name: '暖水瓶', kind: '遗留物' });
  }

  // 隔板上钉着的号牌
  {
    const zc = bay0 + bayZ * 4;
    const plate = plane(0.13, 0.09,
      new THREE.MeshBasicMaterial({ color: 0x9aa6b2 }),
      panelX + 0.2, 1.98, zc + 0.024, 0, 0);
    addItem(plate, { id: 'plate', name: '铺位号牌', kind: '标识' });
  }

  // 通道尽头掉着的一只鞋
  {
    const shoe = makeShoe();
    shoe.position.set(0.78, 0.03, halfL - lobby - 0.5);
    shoe.rotation.set(0, 0.6, 0);
    addItem(shoe, { id: 'shoe', name: '一只鞋', kind: '遗留物' });
  }

  // 上铺落着一只塑料梳子
  {
    const comb = makeComb();
    comb.position.set(-1.04, 1.548, bay0 + bayZ * 3 + 0.55);
    comb.rotation.y = 0.52;
    addItem(comb, { id: 'comb', name: '塑料梳子', kind: '遗留物' });
  }

  // 窗台上搁着一只搪瓷缸
  {
    const mug = makeCup();
    mug.position.set(-1.42, 0.956, bay0 + bayZ * 6 + 1.12);
    addItem(mug, { id: 'mug', name: '搪瓷缸', kind: '遗留物' });
  }

  // 下铺底下塞着一只行李箱
  {
    const trunk = makeTrunk();
    trunk.position.set(-1.02, 0.108, bay0 + bayZ * 7 + 1.05);
    trunk.rotation.y = -0.08;
    addItem(trunk, { id: 'trunk', name: '行李箱', kind: '行李' });
  }

  // 中铺上摊着一只牛皮纸文件袋
  {
    const folder = plane(0.23, 0.17,
      new THREE.MeshLambertMaterial({ map: TX.paperTexture('#c9bda1') }),
      -1.00, 1.022, bay0 + bayZ * 2 + 0.62, -Math.PI / 2 + 0.03, 0.34);
    addItem(folder, { id: 'folder', name: '文件袋', kind: '遗留物' });
  }

  /* ── 玩家边界与碰撞 ───────────────────────────── */
  const bounds = { minX: -halfW, maxX: halfW, minZ: -halfL + 0.3, maxZ: halfL - 0.3 };

  /* ── 每帧更新 ─────────────────────────────────── */
  const clock = { t: 0 };
  function update(dt) {
    clock.t += dt;
    tunnel.position.z = -((clock.t * 11) % 9);
    for (const l of lamps) {
      if (!l.flicker) continue;
    }
    const sway = Math.sin(clock.t * 1.7 + 1.2) * 0.006 + Math.sin(clock.t * 3.3 + 0.4) * 0.002;
    root.rotation.z = sway * 0.4;
    root.position.x = sway;
  }

  return { root, bounds, colliders, interactives, update, lamps, lights, lampUnits, doors };
}
