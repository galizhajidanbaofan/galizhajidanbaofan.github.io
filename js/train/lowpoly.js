import * as THREE from '../../vendor/three/three.module.js';

/**
 * 低多边形通用件。
 * 思路是「少面、硬边、看得见分面」：圆角弧全部换成切角，
 * 圆柱降到 6 边，材质打开 flatShading，让每块平面各自受光。
 */

/**
 * 倒角棱柱：截面是 8 边形（四角各切一刀），沿 z 挤出。
 * 侧面逐面独立顶点，法线是硬的，并进 mergeGeometries 也不会被抹平。
 */
export function facetGeom(w, h, d, cut = 0.04) {
  const cx = Math.min(cut, w * 0.45);
  const cy = Math.min(cut, h * 0.45);
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const pts = [
    [-hw + cx, -hh], [hw - cx, -hh], [hw, -hh + cy], [hw, hh - cy],
    [hw - cx, hh], [-hw + cx, hh], [-hw, hh - cy], [-hw, -hh + cy],
  ];
  const pos = [], nor = [], uv = [], idx = [];
  const push = (x, y, z, nx, ny, nz, u, v) => {
    pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v);
    return pos.length / 3 - 1;
  };
  // 侧面：8 个四边形
  for (let i = 0; i < 8; i++) {
    const a = pts[i], b = pts[(i + 1) % 8];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const len = Math.hypot(ex, ey) || 1;
    const nx = ey / len, ny = -ex / len;
    const u0 = i / 8, u1 = (i + 1) / 8;
    const i0 = push(a[0], a[1], -hd, nx, ny, 0, u0, 0);
    const i1 = push(b[0], b[1], -hd, nx, ny, 0, u1, 0);
    const i2 = push(b[0], b[1], hd, nx, ny, 0, u1, Math.max(d, 0.02) / 0.4);
    const i3 = push(a[0], a[1], hd, nx, ny, 0, u0, Math.max(d, 0.02) / 0.4);
    idx.push(i0, i1, i2, i0, i2, i3);
  }
  // 两个端盖：中心扇形
  for (const s of [-1, 1]) {
    const z = s * hd;
    const c = push(0, 0, z, 0, 0, s, 0.5, 0.5);
    for (let i = 0; i < 8; i++) {
      const a = pts[i], b = pts[(i + 1) % 8];
      const i0 = push(a[0], a[1], z, 0, 0, s, 0.5 + a[0] / w, 0.5 + a[1] / h);
      const i1 = push(b[0], b[1], z, 0, 0, s, 0.5 + b[0] / w, 0.5 + b[1] / h);
      if (s > 0) idx.push(c, i0, i1); else idx.push(c, i1, i0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** 低段数圆柱：默认 6 边 */
export function ngon(r, h, sides = 6, rTop = r) {
  return new THREE.CylinderGeometry(rTop, r, h, sides, 1, false);
}

/** 材质切成分面着色 */
export function flat(mat) {
  mat.flatShading = true;
  mat.needsUpdate = true;
  return mat;
}
