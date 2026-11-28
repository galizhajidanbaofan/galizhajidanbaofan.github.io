/**
 * 硬座车厢：整节由代码生成，不加载任何外部模型。
 * 尺寸取自老式 25 型客车内部：长 22.4m、宽 3.0m、高 2.55m。
 */
import * as THREE from '../../vendor/three/three.module.js';
import * as TX from './textures.js';
import { makeCup, makeBag, makeLighter } from './props.js';
import { facetGeom, ngon, flat } from './lowpoly.js';

export const CAR = {
  L: 22.4,
  W: 3.0,
  H: 2.55,
  bay: 2.2,
  bayCount: 8,
  winSill: 0.80,
  winTop: 1.92,
};

/* ── 几何合并：把一堆盒子压成一个 mesh，省 draw call ── */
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

/* 低多边形：摆好位置的倒角棱柱，可以直接并进 mergeGeometries */
function facetSpec(w, h, d, x, y, z, cut = 0.04, rx = 0, ry = 0) {
  const g = facetGeom(w, h, d, cut);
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

export function buildSeatedCar(scene, maps = null) {
  const { L, W, H, bay, bayCount, winSill, winTop } = CAR;
  const halfL = L / 2, halfW = W / 2;

  const B = maps || {};
  const T = {
    floor: B.floor || TX.floorTexture(),
    wall: B.wall || TX.wallTexture(),
    seat: TX.seatTexture(),
    metal: TX.metalTexture(),
    ceil: B.ceil || TX.ceilingTexture(),
    glass: TX.glassTexture(),
    door: B.door || TX.doorTexture(),
    frost: TX.frostTexture(),
    paper: TX.paperTexture(),
  };
  // 位图的平铺密度按真实尺寸重算；程序化纹理自带 repeat，不动它。
  if (B.floor) T.floor.repeat.set(3.6, 24);
  if (B.door) T.door.repeat.set(1, 1);

  const M = {
    floor: new THREE.MeshPhongMaterial({ map: T.floor, color: 0x828e98, shininess: 14, specular: 0x1c2022 }),
    wall: new THREE.MeshLambertMaterial({ map: T.wall, color: 0xb2ada0 }),
    seat: flat(new THREE.MeshLambertMaterial({ map: T.seat })),
    metal: flat(new THREE.MeshPhongMaterial({ map: T.metal, shininess: 26, specular: 0x333a40 })),
    ceil: new THREE.MeshLambertMaterial({ map: T.ceil }),
    glass: new THREE.MeshPhongMaterial({
      map: T.glass, color: 0x2e4050, transparent: true, opacity: 0.12,
      emissive: 0x0d1218, shininess: 22, specular: 0x2a323c, side: THREE.DoubleSide,
    }),
    door: new THREE.MeshPhongMaterial({ map: T.door, color: 0x6c7783, shininess: 30, specular: 0x2a3138 }),
    frost: new THREE.MeshPhongMaterial({
      map: T.frost, color: 0x9fb1c4, transparent: true, opacity: 0.58,
      emissive: 0x131b24, shininess: 3, specular: 0x0b0f14,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    glowBack: new THREE.MeshBasicMaterial({ color: 0x1f2a36, side: THREE.DoubleSide }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xa8bcd6 }),
    lampOff: new THREE.MeshBasicMaterial({ color: 0x2a2f36 }),
    linen: new THREE.MeshLambertMaterial({ color: 0x6b6456 }),
    red: new THREE.MeshPhongMaterial({ color: 0x7a2a21, shininess: 34, specular: 0x2a1a16 }),
    rack: flat(new THREE.MeshLambertMaterial({ color: 0x2f353b })),
    rackEdge: flat(new THREE.MeshLambertMaterial({ color: 0x4a525a })),
    rackPlate: flat(new THREE.MeshLambertMaterial({ color: 0x3c444b, emissive: 0x2b333a })),
  };

  const root = new THREE.Group();
  root.name = 'seated-car';
  scene.add(root);

  const colliders = [];
  const interactives = [];
  const lamps = [];   // {mesh, light, base}

  const addItem = (mesh, info) => {
    mesh.userData.interactive = info;
    interactives.push(mesh);
    root.add(mesh);
    return mesh;
  };

  /* ── 地板 / 天花板 ───────────────────────────── */
  root.add(plane(W, L, M.floor, 0, 0.001, 0, -Math.PI / 2));
  root.add(plane(W, L, M.ceil, 0, H - 0.001, 0, Math.PI / 2));

  /* ── 侧墙：窗台 / 窗楣 / 窗间柱，窗洞留空 ───────── */
  const winW = 1.7;
  const winGap = 2.2 - winW; // 0.5
  const firstZ = -7.7;
  const winCenters = [];
  for (let i = 0; i < bayCount; i++) winCenters.push(firstZ + i * bay);

  const sillH = winSill;
  const lintelH = H - winTop;
  const holeH = winTop - winSill;

  // 墙板按"一米对一米"的比例给纹理，不然窄墙面上的纹理会挤成一排竖流苏
  const wallBase = T.wall;
  const wallMats = new Map();
  function wallMat(w, h, dens = 1.3, tint = 0x8b96a2, side = THREE.FrontSide) {
    const key = w.toFixed(2) + 'x' + h.toFixed(2) + 'x' + dens + 'x' + tint.toString(16) + 'x' + side;
    if (wallMats.has(key)) return wallMats.get(key);
    const t = wallBase.clone();
    t.needsUpdate = true;
    t.repeat.set(Math.max(1, w / dens), Math.max(0.5, h / dens));
    const m = new THREE.MeshLambertMaterial({ map: t, color: tint, side });
    wallMats.set(key, m);
    return m;
  }

  const frameSpecs = [];
  const curtainSpecs = [];
  const hookSpecs = [];
  for (const side of [-1, 1]) {
    const x = side * halfW;
    const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;

    root.add(plane(L, sillH, wallMat(L, sillH), x, sillH / 2, 0, 0, ry));
    root.add(plane(L, lintelH, wallMat(L, lintelH), x, winTop + lintelH / 2, 0, 0, ry));

    // 窗柱：两端各一段 + 窗与窗之间 7 段
    const cols = [];
    cols.push([-halfL, winCenters[0] - winW / 2]);
    for (let i = 0; i < bayCount - 1; i++) {
      cols.push([winCenters[i] + winW / 2, winCenters[i + 1] - winW / 2]);
    }
    cols.push([winCenters[bayCount - 1] + winW / 2, halfL]);

    for (const [z0, z1] of cols) {
      const w = z1 - z0;
      if (w <= 0.001) continue;
      root.add(plane(w, holeH, wallMat(w, holeH), x, (winSill + winTop) / 2, (z0 + z1) / 2, 0, ry));

      // 低多边形细节：窗间立柱上的挂钩
      if (w > 0.12) {
        const hg = ngon(0.0085, 0.055, 6);
        hg.applyMatrix4(new THREE.Matrix4().makeTranslation(x - side * 0.06, 1.62, (z0 + z1) / 2));
        hookSpecs.push(hg);
      }
    }

    // 玻璃 + 中梃
    for (const zc of winCenters) {
      const g = plane(winW - 0.04, holeH - 0.04, M.glass, x - side * 0.015, (winSill + winTop) / 2, zc, 0, ry);
      g.renderOrder = 2;
      root.add(g);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, holeH, 0.045), M.metal);
      bar.position.set(x - side * 0.03, (winSill + winTop) / 2, zc);
      root.add(bar);

      // 低多边形细节：窗顶卷起来的窗帘
      {
        const cg = ngon(0.030, winW - 0.30, 6);
        cg.applyMatrix4(new THREE.Matrix4().compose(
          new THREE.Vector3(x - side * 0.070, winTop - 0.105, zc),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        ));
        curtainSpecs.push(cg);
      }

      // 铝合金窗框：四条边，比玻璃略靠车内
      const fx = x - side * 0.024;
      const midY = (winSill + winTop) / 2;
      for (const zz of [zc - winW / 2, zc + winW / 2]) {
        frameSpecs.push(boxSpec(0.06, holeH + 0.08, 0.055, fx, midY, zz, 0, 0));
      }
      for (const yy of [winSill - 0.02, winTop + 0.02]) {
        frameSpecs.push(boxSpec(0.06, 0.06, winW + 0.07, fx, yy, zc, 0, 0));
      }
    }
  }

  root.add(new THREE.Mesh(mergeGeometries(frameSpecs), M.metal));
  // 窗顶压条：一条深色横线，把窗户和窗楣分开
  const sillStrip = [];
  for (const side of [-1, 1]) {
    sillStrip.push(boxSpec(0.05, 0.035, L - 2.2, side * (halfW - 0.03), winTop + 0.03, 0, 0, 0));
  }
  root.add(new THREE.Mesh(mergeGeometries(sillStrip), M.rack));
  root.add(new THREE.Mesh(mergeGeometries(curtainSpecs), flat(new THREE.MeshLambertMaterial({ color: 0x46505f }))));
  root.add(new THREE.Mesh(mergeGeometries(hookSpecs), M.metal));

  /* ── 端墙 + 车门 ─────────────────────────────── */
  // 车头端墙给门留出洞来，门推开后才看得见下一节车厢
  {
    const dw = 0.96, dh = 2.30;
    const sideW = (W - dw) / 2;
    const DS = THREE.DoubleSide;
    const mw = wallMat(sideW, H, 0.85, 0xa9b5c1, DS);
    root.add(plane(sideW, H, mw, -(dw / 2 + sideW / 2), H / 2, -halfL, 0, 0));
    root.add(plane(sideW, H, mw, dw / 2 + sideW / 2, H / 2, -halfL, 0, 0));
    root.add(plane(dw, H - dh, wallMat(dw, H - dh, 0.85, 0xa9b5c1, DS), 0, dh + (H - dh) / 2, -halfL, 0, 0));
  }
  // 车尾端墙同样留门洞，洗手间的门才不会像贴上去的
  {
    const dw = 0.78, dh = 2.00;
    const sideW = (W - dw) / 2;
    const DS = THREE.DoubleSide;
    const mw = wallMat(sideW, H, 0.85, 0x9aa6b2, DS);
    root.add(plane(sideW, H, mw, -(dw / 2 + sideW / 2), H / 2, halfL, 0, Math.PI));
    root.add(plane(sideW, H, mw, dw / 2 + sideW / 2, H / 2, halfL, 0, Math.PI));
    root.add(plane(dw, H - dh, wallMat(dw, H - dh, 0.85, 0x9aa6b2, DS), 0, dh + (H - dh) / 2, halfL, 0, Math.PI));
  }

  const doors = [];

  /**
   * 磨砂玻璃门：金属框 + 半透玻璃芯 + 门后一块很暗的透光板。
   * 在局部坐标里搭（门面朝 +z），再由 group 摆到墙上的位置和朝向。
   * 传了 id 的就是能开的那扇：点一下沿导轨滑到墙边，门洞的挡板同时撤掉。
   */
  function addFrostDoor({ x = 0, z, rotY = 0, w = 0.96, h = 2.00, fw = 0.13, open = 0, slide = 0, id = null, name = '车门', max = 0.94 }) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const gw = w - fw * 2, gh = h - fw * 2;

    // 门板可以绕左铰链推（open），也可以顺着导轨滑到墙边（slide）
    const leaf = new THREE.Group();
    leaf.position.set(-w / 2 - w * slide, 0, 0);

    const back = new THREE.Mesh(new THREE.PlaneGeometry(gw + 0.06, gh + 0.06), M.glowBack);
    back.position.set(w / 2, h / 2, -0.03);
    leaf.add(back);

    const fro = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), M.frost);
    fro.position.set(w / 2, h / 2, 0.05);
    fro.renderOrder = 2;
    leaf.add(fro);

    leaf.add(new THREE.Mesh(mergeGeometries([
      boxSpec(w, fw, 0.07, w / 2, h - fw / 2, 0.045),
      boxSpec(w, fw * 1.5, 0.07, w / 2, fw * 0.75, 0.045),
      boxSpec(fw, h, 0.07, fw / 2, h / 2, 0.045),
      boxSpec(fw, h, 0.07, w - fw / 2, h / 2, 0.045),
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

  // 车头：通往卧铺车厢的滑门，关着，要点一下才开
  addFrostDoor({ z: -halfL, rotY: 0, w: 0.96, h: 2.30, fw: 0.12, id: 'door-hs-front', name: '车门' });

  // 车尾：洗手间的门，同一款，窄一点，门上贴一块门牌；这扇也能开
  const rearDoor = addFrostDoor({
    x: 0, z: halfL, rotY: Math.PI, w: 0.78, h: 2.00, fw: 0.11,
    id: 'door-hs-wc', name: '洗手间门',
  });
  const wcPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.13),
    new THREE.MeshBasicMaterial({ map: TX.wcPlateTexture(), color: 0x7c8894 })
  );
  // 门牌挂在门扇上，随门一起滑
  const wcDoor = doors.find((d) => d.id === 'door-hs-wc');
  wcPlate.position.set(0.39, 1.30, 0.075);
  if (wcDoor) wcDoor.leaf.add(wcPlate);
  else rearDoor.add(wcPlate);

  /* ── 车尾洗手间：门后一小间，白瓷砖 ─────────────── */
  const WC = { w: 1.44, d: 1.90, h: 2.20, z0: halfL, z1: halfL + 1.90 };
  {
    const wcHalf = WC.w / 2;
    const wcMid = (WC.z0 + WC.z1) / 2;
    const tileBase = TX.tileTexture();

    const tileMat = (w, h, tint = 0xc9d2d2, shin = 24) => {
      const t = tileBase.clone();
      t.needsUpdate = true;
      t.repeat.set(Math.max(1, w / 0.62), Math.max(1, h / 0.62));
      return new THREE.MeshPhongMaterial({ map: t, color: tint, shininess: shin, specular: 0x2f3a3d });
    };

    const wc = new THREE.Group();
    wc.name = 'wc-room';
    root.add(wc);

    // 地面、天花板、三面墙（正面是车厢端墙，已经有洞）
    wc.add(plane(WC.w, WC.d, tileMat(WC.w, WC.d, 0xa9b4b3, 34), 0, 0.004, wcMid, -Math.PI / 2));
    wc.add(plane(WC.w, WC.d, new THREE.MeshLambertMaterial({ color: 0xb6bdbd }), 0, WC.h, wcMid, Math.PI / 2));
    wc.add(plane(WC.d, WC.h, tileMat(WC.d, WC.h), -wcHalf, WC.h / 2, wcMid, 0, Math.PI / 2));
    wc.add(plane(WC.d, WC.h, tileMat(WC.d, WC.h), wcHalf, WC.h / 2, wcMid, 0, -Math.PI / 2));
    wc.add(plane(WC.w, WC.h, tileMat(WC.w, WC.h), 0, WC.h / 2, WC.z1, 0, Math.PI));

    colliders.push({ minX: -wcHalf - 0.08, maxX: -wcHalf + 0.02, minZ: WC.z0 - 0.1, maxZ: WC.z1 + 0.05 });
    colliders.push({ minX: wcHalf - 0.02, maxX: wcHalf + 0.08, minZ: WC.z0 - 0.1, maxZ: WC.z1 + 0.05 });
    colliders.push({ minX: -wcHalf - 0.08, maxX: wcHalf + 0.08, minZ: WC.z1 - 0.05, maxZ: WC.z1 + 0.08 });

    const ceramic = new THREE.MeshPhongMaterial({ color: 0xe9edee, shininess: 74, specular: 0x4a555a });
    const dark = new THREE.MeshBasicMaterial({ color: 0x272c30 });
    const steel = new THREE.MeshPhongMaterial({ color: 0x9aa5ac, shininess: 60, specular: 0x505a60 });

    // 马桶：靠后墙左侧
    {
      const g = new THREE.Group();
      g.position.set(-0.40, 0, WC.z1 - 0.26);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.165, 0.26, 14), ceramic);
      base.position.y = 0.13;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.20, 16), ceramic);
      bowl.position.y = 0.31;
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.145, 16), dark);
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.404;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.024, 8, 20), ceramic);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.412;
      const seat = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.026, 8, 20), new THREE.MeshPhongMaterial({ color: 0xcfd2cf, shininess: 40 }));
      seat.rotation.x = Math.PI / 2;
      seat.position.y = 0.438;
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.18), ceramic);
      tank.position.set(0, 0.66, 0.16);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.21), ceramic);
      lid.position.set(0, 0.905, 0.165);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.016, 12), steel);
      knob.position.set(0.13, 0.930, 0.16);
      g.add(base, bowl, hole, rim, seat, tank, lid, knob);
      addItem(g, { id: 'wc-toilet', name: '马桶', kind: '设施' });
      colliders.push({ minX: -0.64, maxX: -0.16, minZ: WC.z1 - 0.55, maxZ: WC.z1 + 0.02 });
    }

    // 洗手台：挂墙，靠后墙右侧；台面崩了一角
    {
      const g = new THREE.Group();
      g.position.set(0.42, 0, WC.z1 - 0.02);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.32), ceramic);
      top.position.set(0, 0.842, -0.19);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.02), ceramic);
      apron.position.set(0, 0.80, -0.35);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.07, 16), new THREE.MeshPhongMaterial({ color: 0xd6dcdd, shininess: 80 }));
      basin.position.set(0, 0.815, -0.19);
      const basinHole = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), dark);
      basinHole.rotation.x = -Math.PI / 2;
      basinHole.position.set(0, 0.7815, -0.19);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.020, 0.17, 10), steel);
      faucet.position.set(0, 0.945, -0.32);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10), steel);
      spout.rotation.x = Math.PI / 2;
      spout.position.set(0, 1.022, -0.27);
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.13), ceramic);
      chip.position.set(0.16, 0.030, -0.44);
      chip.rotation.set(0.06, 0.6, 0.14);
      const crackMat = new THREE.MeshBasicMaterial({ color: 0x39403f, transparent: true, opacity: 0.55 });
      const crackA = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.008), crackMat);
      crackA.rotation.set(-Math.PI / 2, 0, 0.7);
      crackA.position.set(0.02, 0.872, -0.16);
      const crackB = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.006), crackMat);
      crackB.rotation.set(-Math.PI / 2, 0, -0.5);
      crackB.position.set(0.06, 0.872, -0.24);
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(0.07, 14),
        new THREE.MeshBasicMaterial({ color: 0x3f4a48, transparent: true, opacity: 0.34 })
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(-0.08, 0.872, -0.18);
      const brkA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.30), steel);
      brkA.position.set(-0.16, 0.78, -0.12);
      const brkB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.30), steel);
      brkB.position.set(0.16, 0.78, -0.12);
      g.add(top, apron, basin, basinHole, faucet, spout, chip, crackA, crackB, puddle, brkA, brkB);
      addItem(g, { id: 'wc-sink', name: '洗手台', kind: '设施' });
      colliders.push({ minX: 0.20, maxX: 0.66, minZ: WC.z1 - 0.42, maxZ: WC.z1 + 0.02 });

      // 镜子：雾化玻璃，压在洗手台上方的后墙，右下角一道斜裂
      const mirror = new THREE.Mesh(
        new THREE.PlaneGeometry(0.50, 0.62),
        new THREE.MeshPhongMaterial({
          map: TX.frostMirrorTexture(), color: 0xf0f5f8, emissive: 0x2b3a46,
          transparent: true, opacity: 0.97, shininess: 12, specular: 0x1a2026,
          side: THREE.DoubleSide, depthWrite: false,
        })
      );
      mirror.position.set(0.42, 1.50, WC.z1 - 0.014);
      mirror.rotation.set(0, Math.PI, 0);
      const frameMat = new THREE.MeshPhongMaterial({ color: 0x4d565c, shininess: 40, specular: 0x2a3136 });
      for (const f of [[0.56, 0.035, 0, 1.83], [0.56, 0.035, 0, 1.17], [0.035, 0.70, -0.272, 1.50], [0.035, 0.70, 0.272, 1.50]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(f[0], f[1], 0.026), frameMat);
        b.position.set(0.42 + f[2], f[3], WC.z1 - 0.024);
        wc.add(b);
      }
      addItem(mirror, { id: 'wc-mirror', name: '镜子', kind: '设施' });
    }

    // 地上：粉笔的人形轮廓（头朝门），血迹从躯干下面洇开
    {
      const body = new THREE.Mesh(
        new THREE.PlaneGeometry(0.82, 1.50),
        new THREE.MeshBasicMaterial({
          map: TX.chalkBodyTexture(), transparent: true, opacity: 0.94,
          depthWrite: false, side: THREE.DoubleSide,
        })
      );
      body.position.set(-0.02, 0.006, WC.z0 + 0.86);
      body.rotation.set(-Math.PI / 2, 0, 0);
      addItem(body, { id: 'wc-body', name: '痕迹固定线', kind: '现场' });

      const blood = new THREE.Mesh(
        new THREE.PlaneGeometry(1.00, 1.00),
        new THREE.MeshBasicMaterial({
          map: TX.bloodTexture(), transparent: true, opacity: 0.88,
          depthWrite: false, side: THREE.DoubleSide,
        })
      );
      blood.position.set(0.04, 0.008, WC.z0 + 0.92);
      blood.rotation.set(-Math.PI / 2, 0, 1.1);
      addItem(blood, { id: 'wc-blood', name: '血迹', kind: '现场' });
    }

    // 顶上一盏灯，冷白，照得瓷砖发青
    {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.10), new THREE.MeshPhongMaterial({ color: 0x3a4045, shininess: 30 }));
      box.position.set(0, WC.h - 0.03, wcMid);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.075), new THREE.MeshBasicMaterial({ color: 0xdfeaf2 }));
      panel.rotation.x = Math.PI / 2;
      panel.position.set(0, WC.h - 0.056, wcMid);
      const pl = new THREE.PointLight(0xd8e8f6, 2.1, 3.2, 1.7);
      pl.position.set(0, WC.h - 0.12, wcMid);
      wc.add(box, panel, pl);
    }
  }

  /* ── 座椅：每 bay 左右各一组，面对中间小桌 ───────── */
  const seatSpecs = [];
  const headSpecs = [];
  const tableSpecs = [];
  const legSpecs = [];
  const trimSpecs = [];

  const seatInner = 0.52;   // 过道边
  const seatOuter = halfW - 0.06;
  const seatW = seatOuter - seatInner;
  const seatCx = (seatInner + seatOuter) / 2;

  for (let i = 0; i < bayCount; i++) {
    const zc = winCenters[i];
    for (const side of [-1, 1]) {
      const cx = side * seatCx;
      for (const dir of [-1, 1]) {
        const z = zc + dir * 0.66;
        // 三人座：座面与靠背各分三段，中间留缝
        const segN = 3, segGap = 0.022;
        const segW = (seatW - segGap * (segN - 1)) / segN;
        for (let s = 0; s < segN; s++) {
          const sx = cx - seatW / 2 + segW / 2 + s * (segW + segGap);
          // 低多边形：座面与靠背切掉四角，边缘变成一块块平面
          seatSpecs.push(facetSpec(segW, 0.11, 0.46, sx, 0.44, z, 0.08, 0, 0));
          seatSpecs.push(facetSpec(segW, 0.54, 0.09, sx, 0.70, z + dir * 0.20, 0.07, dir * 0.16, 0));
          seatSpecs.push(facetSpec(segW, 0.05, 0.11, sx, 0.97, z + dir * 0.215, 0.03, dir * 0.16, 0));
          // 白布头巾：套在靠背顶上，硬座车厢最好认的一样东西
          headSpecs.push(facetSpec(segW * 0.88, 0.098, 0.166, sx, 0.951, z + dir * 0.212, 0.02, dir * 0.16, 0));
        }
        // 四条细腿，让座椅下方透过去
        for (const lx of [-seatW / 2 + 0.07, seatW / 2 - 0.07]) {
          for (const lz of [z - 0.16, z + 0.16]) {
            seatSpecs.push(facetSpec(0.045, 0.38, 0.045, cx + lx, 0.19, lz, 0.016, 0, 0));
          }
        }
      }
      // 中间小桌
      tableSpecs.push(facetSpec(0.56, 0.045, 0.62, cx, 0.735, zc, 0.075, 0, 0));
      legSpecs.push(facetSpec(0.05, 0.70, 0.05, cx - 0.2, 0.36, zc, 0.02, 0, 0));
      legSpecs.push(facetSpec(0.05, 0.70, 0.05, cx + 0.2, 0.36, zc, 0.02, 0, 0));
      // 桌沿一圈铝包边
      trimSpecs.push(facetSpec(0.56, 0.016, 0.022, cx, 0.763, zc - 0.30, 0.006, 0, 0));
      trimSpecs.push(facetSpec(0.56, 0.016, 0.022, cx, 0.763, zc + 0.30, 0.006, 0, 0));
      trimSpecs.push(facetSpec(0.022, 0.016, 0.60, cx - 0.27, 0.763, zc, 0.006, 0, 0));
      trimSpecs.push(facetSpec(0.022, 0.016, 0.60, cx + 0.27, 0.763, zc, 0.006, 0, 0));

      // 碰撞：整组座椅 + 桌子合成一个盒
      colliders.push({
        minX: side < 0 ? -halfW : seatInner,
        maxX: side < 0 ? -seatInner : halfW,
        minZ: zc - 0.92,
        maxZ: zc + 0.92,
      });
    }
  }

  const seatMesh = new THREE.Mesh(mergeGeometries(seatSpecs), M.seat);
  seatMesh.name = 'seats';
  root.add(seatMesh);

  root.add(new THREE.Mesh(mergeGeometries(headSpecs), flat(new THREE.MeshLambertMaterial({ color: 0xcac3b3 }))));



  const tableMesh = new THREE.Mesh(mergeGeometries(tableSpecs),
    flat(new THREE.MeshPhongMaterial({ color: 0x4a4238, shininess: 40, specular: 0x2a2620 })));
  root.add(tableMesh);

  const legMesh = new THREE.Mesh(mergeGeometries(legSpecs), M.metal);
  root.add(legMesh);
  root.add(new THREE.Mesh(mergeGeometries(trimSpecs), M.rackEdge));

  /* ── 行李架 ──────────────────────────────────── */
  const rackSpecs = [];
  const railSpecs = [];
  for (const side of [-1, 1]) {
    const x = side * (halfW - 0.20);
    // 底板（比之前窄一点，压在上方不至于低头一片黑）
    rackSpecs.push(facetSpec(0.36, 0.03, L - 2.4, x, 2.03, 0, 0.022, 0, 0));
    // 前沿栏杆
    railSpecs.push(boxSpec(0.026, 0.10, L - 2.4, x - side * 0.17, 2.07, 0, 0, 0));
    // 底部加强筋：从下面看是一道道横梁，而不是一块板
    for (let z = -9.9; z <= 9.91; z += 1.1) {
      railSpecs.push(facetSpec(0.34, 0.05, 0.055, x, 1.996, z, 0.022, 0, 0));
    }
    // 支架
    for (const z of [-9.2, -6.2, -3.2, 0, 3.2, 6.2, 9.2]) {
      railSpecs.push(facetSpec(0.03, 0.40, 0.03, x + side * 0.16, 1.81, z, 0.015, 0, 0));
    }
  }
  root.add(new THREE.Mesh(mergeGeometries(rackSpecs), M.rackPlate));
  root.add(new THREE.Mesh(mergeGeometries(railSpecs), M.rackEdge));

  // 车尾通过台补一盏弱光，不然回头看见的是一堵黑墙
  const headLight = new THREE.PointLight(0x9fb6cf, 6.5, 7.0, 1.3);
  headLight.position.set(0, 1.80, -halfL + 1.0);
  root.add(headLight);
  const tailLight = new THREE.PointLight(0x9fb6cf, 6.8, 8.0, 1.35);
  tailLight.position.set(0, H - 0.40, halfL - 1.2);
  root.add(tailLight);

  /* ── 顶灯：每 bay 一根灯管，其中一根接触不良 ───────── */
  const lampLightZ = [];
  for (let i = 0; i < bayCount; i++) {
    const zc = winCenters[i];
    const shade = new THREE.Mesh(facetGeom(0.24, 0.05, 1.70, 0.035), M.lamp.clone());
    shade.position.set(0, H - 0.085, zc);
    shade.material.transparent = true;
    root.add(shade);

    // 灯罩外壳：贴住天花板，两侧是深色铁皮，别做成一根横梁
    const shell = new THREE.Mesh(facetGeom(0.30, 0.075, 1.80, 0.05), M.rack);
    shell.position.set(0, H - 0.038, zc);
    root.add(shell);

    lamps.push({ mesh: shade, light: null, base: 1.0, z: zc, flicker: i === 2 });
    if (i % 2 === 0) lampLightZ.push(zc);
  }

  // 点光源：只在偶数 bay 放，手机端 4 个足够
  const lights = [];
  for (const z of lampLightZ) {
    const pl = new THREE.PointLight(0xd6e6ff, 11, 12.5, 1.2);
    pl.position.set(0, H - 0.16, z);
    root.add(pl);
    lights.push(pl);
  }

  /* ── 竖直扶手（车门两侧） ────────────────────────── */
  for (const x of [-0.72, 0.72]) {
    const bar = new THREE.Mesh(ngon(0.022, 1.35, 6), M.rack);
    bar.position.set(x, 1.55, -halfL + 0.45);
    root.add(bar);
  }

  /* ── 窗外：隧道壁循环滚动，制造行驶感 ─────────────── */
  const tunnel = new THREE.Group();
  tunnel.name = 'car-tunnel';
  // 隧道壁：带竖向坡度与横向接缝的混凝土，滚动时才看得见"在走"
  const twCanvas = document.createElement('canvas');
  twCanvas.width = 512; twCanvas.height = 128;
  {
    const g = twCanvas.getContext('2d');
    g.fillStyle = '#3c4652';
    g.fillRect(0, 0, 512, 128);
    // 一盏灯照在墙上的光斑：与灯条同步滚动，窗外才有"在走"的感觉
    g.save();
    g.translate(256, 66);
    g.scale(1.0, 0.42);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, 168);
    grd.addColorStop(0, 'rgba(168,196,226,0.62)');
    grd.addColorStop(0.42, 'rgba(122,152,188,0.24)');
    grd.addColorStop(1, 'rgba(60,70,82,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.fill();
    g.restore();
    let seed = 9173;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let i = 0; i < 420; i++) {
      const a = 0.02 + rnd() * 0.05;
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      g.fillRect(rnd() * 512, rnd() * 128, 2 + rnd() * 26, 1 + rnd() * 4);
    }
    for (let x = 0; x < 512; x += 64) {
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x, 0, 3, 128);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 96, 512, 2);
  }
  const twTex = new THREE.CanvasTexture(twCanvas);
  twTex.wrapS = THREE.RepeatWrapping;
  twTex.wrapT = THREE.RepeatWrapping;
  twTex.repeat.set(10, 1);
  twTex.colorSpace = THREE.SRGBColorSpace;
  const tunnelMat = new THREE.MeshBasicMaterial({ map: twTex });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x9fb6d0 });
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x262c33 });
  const span = 90;
  const TUN_X = 4.6;
  const STRIP_GAP = 9;

  // 柔光贴图：灯条周围一圈光晕，不然灯就是窗上的一块白贴纸
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  {
    const g = glowCanvas.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(226,238,255,0.9)');
    grd.addColorStop(0.28, 'rgba(160,190,225,0.42)');
    grd.addColorStop(0.62, 'rgba(110,145,185,0.12)');
    grd.addColorStop(1, 'rgba(80,110,150,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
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

  /* ── 可检视物：先放几件本来就该在车上的东西 ───────── */

  // 小桌上一只搪瓷杯
  {
    const cup = makeCup();
    cup.position.set(-seatCx, 0.776, winCenters[3]);
    addItem(cup, { id: 'cup', name: '搪瓷杯', kind: '遗留物' });
  }

  // 座位上一份摊开的报纸
  {
    const paper = plane(0.27, 0.37, new THREE.MeshLambertMaterial({ map: TX.paperTexture('#cfc7ae') }),
      seatCx - 0.12, 0.502, winCenters[5] - 0.66, -Math.PI / 2 + 0.05, 0.35);
    addItem(paper, { id: 'paper', name: '报纸', kind: '遗留物' });
  }

  // 行李架上的一只帆布包
  {
    const bag = makeBag();
    // 包身半高 0.15，架面顶在 2.045；横过来放，包长大致顺着货架方向
    bag.position.set(-(halfW - 0.20), 2.198, winCenters[1] + 0.4);
    bag.rotation.y = Math.PI / 2 + 0.10;
    addItem(bag, { id: 'bag', name: '帆布包', kind: '行李' });
  }

  // 地上滚落的一只打火机
  {
    const lig = makeLighter();
    lig.position.set(0.34, 0.0305, winCenters[6] + 0.9);
    lig.rotation.set(Math.PI * 0.5, 0.8, 0.05);
    addItem(lig, { id: 'lighter', name: '打火机', kind: '遗留物' });
  }

  // 车头端墙上钉着一张列车时刻表（挂在门右侧，门往左滑开时不会盖住它）
  {
    const sheet = plane(0.26, 0.39,
      new THREE.MeshLambertMaterial({ map: TX.timetableTexture() }),
      0.86, 1.46, -halfL + 0.03, 0, 0);
    addItem(sheet, { id: 'timetable', name: '时刻表', kind: '张贴物' });
  }

  // 小桌上喝剩半瓶的水
  {
    const bottle = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.20, 8),
      new THREE.MeshPhongMaterial({
        color: 0xbcd2dc, shininess: 90, specular: 0xdfe9f0,
        transparent: true, opacity: 0.42, depthWrite: false,
      })
    );
    body.position.y = 0.10;
    bottle.add(body);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.11, 12),
      new THREE.MeshPhongMaterial({ color: 0x8fa8b4, shininess: 60, transparent: true, opacity: 0.5 })
    );
    water.position.y = 0.055;
    bottle.add(water);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.031, 0.031, 0.026, 12),
      new THREE.MeshPhongMaterial({ color: 0x2f6a8a, shininess: 70 })
    );
    cap.position.y = 0.213;
    bottle.add(cap);
    bottle.position.set(-seatCx + 0.06, 0.772, winCenters[0] - 0.12);
    addItem(bottle, { id: 'bottle', name: '半瓶水', kind: '遗留物' });
  }

  // 座椅底下塞着一只编织袋
  {
    const sack = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.30, 0.26),
      new THREE.MeshLambertMaterial({ color: 0x8e897a })
    );
    sack.position.set(seatCx + 0.14, 0.15, winCenters[2] + 0.68);
    sack.rotation.y = 0.22;
    addItem(sack, { id: 'sack', name: '编织袋', kind: '行李' });
  }

  /* ── 与玩家相关：可行走边界 ───────────────────────── */
  const bounds = { minX: -halfW, maxX: halfW, minZ: -halfL + 0.3, maxZ: halfL - 0.3 };

  /* ── 每帧更新：灯管闪、隧道滚动、轻微晃动 ────────── */
  const clock = { t: 0 };
  function update(dt) {
    clock.t += dt;
    // 隧道滚动
    tunnel.position.z = -((clock.t * 11) % STRIP_GAP);

    // 一根接触不良的灯管
    for (const l of lamps) {
      if (!l.flicker) continue;
      const n = Math.sin(clock.t * 13.1) * Math.sin(clock.t * 4.7) * Math.sin(clock.t * 31.3);
      const v = n > -0.45 ? 1 : 0.08;
      l.mesh.material.color.setScalar(0.86 * v + 0.06);
    }

    // 行驶中的轻微晃动，让画面不呆
    const sway = Math.sin(clock.t * 1.7) * 0.006 + Math.sin(clock.t * 3.3) * 0.002;
    root.rotation.z = sway * 0.4;
    root.position.x = sway;
  }

  return { root, bounds, colliders, interactives, update, lamps, lights, doors };
}
