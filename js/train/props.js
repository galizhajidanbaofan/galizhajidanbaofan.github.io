import * as THREE from '../../vendor/three/three.module.js';
import { facetGeom, ngon, flat } from './lowpoly.js';

// 圆角盒：挤出圆角矩形轮廓，倒角收边，比纯 BoxGeometry 多一层高光
export function roundedBox(w, h, d, r = 0.03) {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 6,
  });
  g.translate(0, 0, -d / 2);
  g.computeVertexNormals();
  return g;
}

// 搪瓷杯：车削内壁 + 外壁、杯口翻边、把手、杯底残茶
export function makeCup() {
  const g = new THREE.Group();
  const enamel = flat(new THREE.MeshPhongMaterial({ color: 0xd9d3c5, shininess: 46, specular: 0x2a2a2a }));
  const red = flat(new THREE.MeshPhongMaterial({ color: 0x8d3b31, shininess: 30 }));
  const pts = [];
  const R = 0.041, Ht = 0.098, wall = 0.0035;
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(R - 0.006, 0));
  pts.push(new THREE.Vector2(R - 0.002, 0.004));
  pts.push(new THREE.Vector2(R, 0.012));
  pts.push(new THREE.Vector2(R, Ht - 0.006));
  pts.push(new THREE.Vector2(R + 0.0022, Ht));
  pts.push(new THREE.Vector2(R - wall, Ht - 0.001));
  pts.push(new THREE.Vector2(R - wall, 0.016));
  pts.push(new THREE.Vector2(R - wall - 0.004, 0.012));
  pts.push(new THREE.Vector2(R - wall - 0.004, 0.010));
  // 低多边形：车削只留 10 段，杯身是一圈竖着的平面
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), enamel);
  g.add(body);
  // 杯口一圈暗红描边
  const rimPts = [
    new THREE.Vector2(R - 0.005, Ht - 0.012),
    new THREE.Vector2(R + 0.001, Ht - 0.009),
    new THREE.Vector2(R + 0.001, Ht - 0.002),
    new THREE.Vector2(R - 0.005, Ht),
  ];
  const rim = new THREE.Mesh(new THREE.LatheGeometry(rimPts, 10), red);
  g.add(rim);
  // 把手：半个环
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0050, 3, 8, Math.PI), enamel);
  handle.position.set(R - 0.006, Ht * 0.52, 0);
  handle.rotation.z = Math.PI;
  g.add(handle);
  // 杯底残茶
  const tea = new THREE.Mesh(
    new THREE.CircleGeometry(R - wall - 0.005, 10),
    new THREE.MeshPhongMaterial({ color: 0x2a1d14, shininess: 90, specular: 0x555555 })
  );
  tea.rotation.x = -Math.PI / 2;
  tea.position.y = 0.011;
  g.add(tea);
  return g;
}

// 打火机：机身倒角 + 顶盖 + 砂轮 + 火石孔
export function makeLighter() {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(facetGeom(0.034, 0.052, 0.015, 0.009),
    flat(new THREE.MeshPhongMaterial({ color: 0x8d6b3d, shininess: 96, specular: 0x9a8a6a })));
  g.add(shell);
  const cap = new THREE.Mesh(facetGeom(0.034, 0.017, 0.015, 0.006),
    flat(new THREE.MeshPhongMaterial({ color: 0x9d9a92, shininess: 130, specular: 0xbbbbbb })));
  cap.position.y = 0.0345;
  g.add(cap);
  const wheel = new THREE.Mesh(ngon(0.0042, 0.008, 6),
    flat(new THREE.MeshPhongMaterial({ color: 0x3a3a3c, shininess: 60 })));
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0.004, 0.0405, 0.006);
  g.add(wheel);
  return g;
}

// 帆布包：圆角主体 + 提手 + 翻盖 + 侧缝
export function makeBag() {
  const g = new THREE.Group();
  const canvasMat = flat(new THREE.MeshLambertMaterial({ color: 0x46442f }));
  const body = new THREE.Mesh(facetGeom(0.50, 0.30, 0.24, 0.055), canvasMat);
  g.add(body);
  const strapMat = flat(new THREE.MeshLambertMaterial({ color: 0x433f30 }));
  for (const sx of [-0.15, 0.15]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 3, 8, Math.PI), strapMat);
    strap.position.set(sx, 0.148, 0);
    g.add(strap);
  }
  const flap = new THREE.Mesh(facetGeom(0.48, 0.13, 0.012, 0.02), flat(new THREE.MeshLambertMaterial({ color: 0x5d5b47 })));
  flap.position.set(0, 0.10, 0.126);
  flap.rotation.x = -0.12;
  g.add(flap);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.006, 0.002), strapMat);
  seam.position.set(0, 0.032, 0.122);
  g.add(seam);
  return g;
}


// 单只皮鞋：鞋底 + 鞋身 + 鞋头包边
export function makeShoe() {
  const g = new THREE.Group();
  const sole = new THREE.Mesh(facetGeom(0.092, 0.018, 0.245, 0.012),
    flat(new THREE.MeshLambertMaterial({ color: 0x1b1917 })));
  sole.position.y = 0.009;
  g.add(sole);
  const leather = flat(new THREE.MeshPhongMaterial({ color: 0x2c2723, shininess: 34, specular: 0x3a3530 }));
  const upper = new THREE.Mesh(facetGeom(0.086, 0.062, 0.175, 0.018), leather);
  upper.position.set(0, 0.048, -0.028);
  g.add(upper);
  const toe = new THREE.Mesh(facetGeom(0.084, 0.05, 0.085, 0.016), leather);
  toe.position.set(0, 0.036, 0.062);
  g.add(toe);
  const heel = new THREE.Mesh(ngon(0.030, 0.03, 8), leather);
  heel.position.set(0, 0.022, -0.082);
  g.add(heel);
  return g;
}

// 塑料梳子：梳背 + 十七根齿
export function makeComb() {
  const g = new THREE.Group();
  const mat = flat(new THREE.MeshPhongMaterial({ color: 0x2f4048, shininess: 88, specular: 0x7a8c98 }));
  const back = new THREE.Mesh(facetGeom(0.135, 0.008, 0.026, 0.003), mat);
  back.position.z = -0.006;
  g.add(back);
  const teeth = [];
  for (let i = 0; i < 13; i++) {
    const b = new THREE.BoxGeometry(0.0048, 0.0085, 0.0205);
    b.translate(-0.0576 + i * 0.0096, 0, 0.0115);
    teeth.push(b);
  }
  const merged = mergeAll(teeth);
  g.add(new THREE.Mesh(merged, mat));
  return g;
}

// 行李箱：圆角箱体 + 两道绑带 + 提手 + 四角护铁
export function makeTrunk() {
  const g = new THREE.Group();
  const bodyMat = flat(new THREE.MeshPhongMaterial({ color: 0x6a5744, shininess: 22, specular: 0x2a241e }));
  const bandMat = flat(new THREE.MeshLambertMaterial({ color: 0x8a6a3c }));
  const ironMat = flat(new THREE.MeshPhongMaterial({ color: 0x9b9c98, shininess: 96, specular: 0x9a9a9a }));
  const body = new THREE.Mesh(facetGeom(0.58, 0.215, 0.40, 0.045), bodyMat);
  g.add(body);
  for (const sx of [-0.16, 0.16]) {
    const band = new THREE.Mesh(facetGeom(0.036, 0.226, 0.406, 0.008), bandMat);
    band.position.x = sx;
    g.add(band);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 3, 8, Math.PI), bandMat);
  handle.position.set(0, 0.108, 0);
  g.add(handle);
  for (const sx of [-0.288, 0.288]) for (const sz of [-0.198, 0.198]) {
    const cap = new THREE.Mesh(facetGeom(0.024, 0.045, 0.024, 0.006), ironMat);
    cap.position.set(sx, 0.008, sz);
    g.add(cap);
  }
  return g;
}

function mergeAll(geos) {
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    pos.set(p, o * 3); nor.set(n, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// 老式暖水瓶：收腰瓶身 + 提梁 + 软木塞 + 底圈
export function makeFlask() {
  const g = new THREE.Group();
  const shell = flat(new THREE.MeshPhongMaterial({ color: 0x8b3a30, shininess: 74, specular: 0x4a2a24 }));
  const pts = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(0.071, 0));
  pts.push(new THREE.Vector2(0.075, 0.02));
  pts.push(new THREE.Vector2(0.075, 0.09));
  pts.push(new THREE.Vector2(0.072, 0.16));
  pts.push(new THREE.Vector2(0.070, 0.24));
  pts.push(new THREE.Vector2(0.066, 0.285));
  pts.push(new THREE.Vector2(0.050, 0.298));
  pts.push(new THREE.Vector2(0.048, 0.300));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), shell);
  g.add(body);
  const rimMat = flat(new THREE.MeshPhongMaterial({ color: 0x9ba0a6, shininess: 120, specular: 0xaaaaaa }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0748, 0.004, 3, 10), rimMat);
  band.position.y = 0.022;
  band.rotation.x = Math.PI / 2;
  g.add(band);
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.028, 8),
    flat(new THREE.MeshLambertMaterial({ color: 0x9d8a6b })));
  cork.position.y = 0.311;
  g.add(cork);
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0075, 3, 9, Math.PI * 1.05), rimMat);
  bail.position.set(0, 0.255, 0);
  bail.rotation.set(0, Math.PI / 2, Math.PI * 0.5);
  g.add(bail);
  return g;
}

// 铺位号牌：金属圆牌 + 压印环 + 挂鼻
export function makePlate() {
  const g = new THREE.Group();
  const discMat = flat(new THREE.MeshPhongMaterial({ color: 0x6b6f74, shininess: 120, specular: 0xaaaaaa }));
  const ringMat = flat(new THREE.MeshPhongMaterial({ color: 0x50545a, shininess: 90 }));
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.006, 10), discMat);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.004, 3, 10), ringMat);
  ring.position.z = 0.004;
  g.add(ring);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 3, 7), ringMat);
  eye.position.set(0, 0.098, 0);
  g.add(eye);
  return g;
}
