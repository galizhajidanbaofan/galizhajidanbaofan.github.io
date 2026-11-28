/**
 * 第一人称控制器：桌面鼠标锁定 + 键盘，移动端左摇杆 + 右半屏拖动。
 * 碰撞用 Y 轴无关的圆柱-矩形分轴推挤，车厢是规则空间，够用且便宜。
 */
import * as THREE from '../../vendor/three/three.module.js';

const DEG = Math.PI / 180;

export class Player {
  constructor(camera, dom, opts = {}) {
    this.camera = camera;
    this.dom = dom;
    this.eyeHeight = opts.eyeHeight ?? 1.58;
    this.radius = opts.radius ?? 0.26;
    this.walkSpeed = opts.walkSpeed ?? 2.0;
    this.runSpeed = opts.runSpeed ?? 3.4;
    this.sensitivity = opts.sensitivity ?? 0.0022;

    this.yaw = opts.yaw ?? 0;
    this.pitch = 0;
    this.pos = new THREE.Vector3(...(opts.pos ?? [0, this.eyeHeight, 6]));

    this.bounds = { minX: -1.2, maxX: 1.2, minZ: -10, maxZ: 10 };
    this.colliders = [];

    this.keys = new Set();
    this.joy = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    this.look = { active: false, id: -1, lx: 0, ly: 0 };
    this.isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || ('ontouchstart' in window);

    this._bind();
    this._syncCamera();
  }

  setWorld(bounds, colliders) {
    this.bounds = bounds;
    this.colliders = colliders;
  }

  _bind() {
    const dom = this.dom;

    /* ── 桌面 ─────────────────────────────── */
    dom.addEventListener('click', () => {
      if (this.isTouch) return;
      if (document.pointerLockElement !== dom) dom.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      // 锁定那一瞬间浏览器会补报一次巨大的 movement，丢掉它，不然视角会猛甩一下
      this._skipMove = this.locked;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      if (this._skipMove) { this._skipMove = false; return; }
      const mx = Math.max(-140, Math.min(140, e.movementX || 0));
      const my = Math.max(-140, Math.min(140, e.movementY || 0));
      this.yaw -= mx * this.sensitivity;
      this.pitch -= my * this.sensitivity;
      this.pitch = Math.max(-85 * DEG, Math.min(85 * DEG, this.pitch));
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    /* ── 移动端 ───────────────────────────── */
    const stick = document.getElementById('stick');
    const knob = document.getElementById('knob');

    dom.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        const leftZone = t.clientX < window.innerWidth * 0.45;
        if (leftZone && !this.joy.active) {
          this.joy.active = true;
          this.joy.id = t.identifier;
          this.joy.ox = t.clientX;
          this.joy.oy = t.clientY;
          this.joy.x = 0; this.joy.y = 0;
          if (stick) {
            stick.style.left = t.clientX + 'px';
            stick.style.top = t.clientY + 'px';
            stick.classList.add('on');
          }
        } else if (!leftZone && !this.look.active) {
          this.look.active = true;
          this.look.id = t.identifier;
          this.look.lx = t.clientX;
          this.look.ly = t.clientY;
        }
      }
    }, { passive: true });

    dom.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (this.joy.active && t.identifier === this.joy.id) {
          const dx = t.clientX - this.joy.ox;
          const dy = t.clientY - this.joy.oy;
          const max = 56;
          const len = Math.hypot(dx, dy) || 1;
          const k = Math.min(len, max) / max;
          this.joy.x = (dx / len) * k;
          this.joy.y = (dy / len) * k;
          if (knob) {
            knob.style.transform = 'translate(' + (this.joy.x * 34) + 'px,' + (this.joy.y * 34) + 'px)';
          }
        } else if (this.look.active && t.identifier === this.look.id) {
          const dx = t.clientX - this.look.lx;
          const dy = t.clientY - this.look.ly;
          this.look.lx = t.clientX;
          this.look.ly = t.clientY;
          const ldx = Math.max(-90, Math.min(90, dx));
          const ldy = Math.max(-90, Math.min(90, dy));
          this.yaw -= ldx * 0.0038;
          this.pitch -= ldy * 0.0038;
          this.pitch = Math.max(-85 * DEG, Math.min(85 * DEG, this.pitch));
        }
      }
    }, { passive: true });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (this.joy.active && t.identifier === this.joy.id) {
          this.joy.active = false;
          this.joy.id = -1;
          this.joy.x = 0; this.joy.y = 0;
          if (stick) stick.classList.remove('on');
          if (knob) knob.style.transform = 'translate(0,0)';
        }
        if (this.look.active && t.identifier === this.look.id) {
          this.look.active = false;
          this.look.id = -1;
        }
      }
    };
    dom.addEventListener('touchend', endTouch, { passive: true });
    dom.addEventListener('touchcancel', endTouch, { passive: true });
  }

  /** 摇杆/键盘合成一个二维输入 */
  _input() {
    let fx = 0, fz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fz -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) fx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) fx += 1;
    const mag = Math.hypot(fx, fz);
    if (mag > 1) { fx /= mag; fz /= mag; }

    if (this.joy.active) {
      fx += this.joy.x;
      fz += -this.joy.y;
    }
    const m2 = Math.hypot(fx, fz);
    if (m2 > 1) { fx /= m2; fz /= m2; }
    return { fx, fz };
  }

  _blocked(x, z) {
    const r = this.radius;
    for (const c of this.colliders) {
      if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
    }
    return false;
  }

  /**
   * 万一被挤进碰撞体内部，四个方向都是 blocked，人就再也走不动了。
   * 这里按最小穿透量把人推出去；一帧只推一次，仍在别的体里就下一帧接着推。
   */
  _unstick() {
    if (!this._blocked(this.pos.x, this.pos.z)) return;
    const r = this.radius;
    let best = null;
    for (const c of this.colliders) {
      if (this.pos.x <= c.minX - r || this.pos.x >= c.maxX + r) continue;
      if (this.pos.z <= c.minZ - r || this.pos.z >= c.maxZ + r) continue;
      const cands = [
        [c.minX - r - this.pos.x, 0],
        [c.maxX + r - this.pos.x, 0],
        [0, c.minZ - r - this.pos.z],
        [0, c.maxZ + r - this.pos.z],
      ];
      for (const [dx, dz] of cands) {
        const d = Math.abs(dx) + Math.abs(dz);
        if (!best || d < best.d) best = { dx, dz, d };
      }
    }
    if (!best) return;
    this.pos.x += best.dx;
    this.pos.z += best.dz;
    const b = this.bounds;
    this.pos.x = Math.max(b.minX + r, Math.min(b.maxX - r, this.pos.x));
    this.pos.z = Math.max(b.minZ + r, Math.min(b.maxZ - r, this.pos.z));
  }

  update(dt) {
    this._unstick();
    // 把 yaw 收进 ±π，转多少圈都不会漂
    if (this.yaw > Math.PI || this.yaw < -Math.PI) {
      const T = Math.PI * 2;
      this.yaw = ((this.yaw + Math.PI) % T + T) % T - Math.PI;
    }
    const { fx, fz } = this._input();
    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = running ? this.runSpeed : this.walkSpeed;

    // yaw 下的前/右向量
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    const dx = (-sinY * fz + cosY * fx) * speed * dt;
    const dz = (-cosY * fz - sinY * fx) * speed * dt;

    const b = this.bounds;
    let nx = this.pos.x + dx;
    if (nx < b.minX + this.radius) nx = b.minX + this.radius;
    if (nx > b.maxX - this.radius) nx = b.maxX - this.radius;
    if (!this._blocked(nx, this.pos.z)) this.pos.x = nx;

    let nz = this.pos.z + dz;
    if (nz < b.minZ + this.radius) nz = b.minZ + this.radius;
    if (nz > b.maxZ - this.radius) nz = b.maxZ - this.radius;
    if (!this._blocked(this.pos.x, nz)) this.pos.z = nz;

    // 轻微头部起伏，走动时有重量
    const moving = Math.hypot(dx, dz) > 0.0005;
    this.bobT = (this.bobT ?? 0) + (moving ? dt * (running ? 11 : 7.5) : 0);
    const bob = moving ? Math.sin(this.bobT) * 0.018 : 0;

    this._syncCamera(bob);
  }

  _syncCamera(bob = 0) {
    this.camera.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  teleport(x, z, yaw) {
    this.pos.x = x; this.pos.z = z;
    if (typeof yaw === 'number') this.yaw = yaw;
    this._syncCamera();
  }
}
