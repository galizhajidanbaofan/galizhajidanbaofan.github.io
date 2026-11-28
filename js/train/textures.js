/**
 * 程序化纹理：全部由 canvas 2D 现场绘制，不引入任何外部图片。
 * 低饱和 + 污渍 + 颗粒，贴合"档案回放"的冷调。
 * 所有随机走固定种子，保证每次加载画面一致。
 */
import * as THREE from '../../vendor/three/three.module.js';

let seed = 20261124;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function rr(a, b) { return a + (b - a) * rnd(); }

function make(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  return c;
}

function tex(canvas, rx = 1, ry = 1, opts = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 4;
  t.needsUpdate = true;
  return t;
}

/** 洗手间门牌：磨砂玻璃上烫印的 WC 字样 */
/** 镜子：不跟着灯光跑，自己带一条天花板灯的反射 */
export function mirrorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#7b8894';
  g.fillRect(0, 0, 256, 256);
  const grd = g.createLinearGradient(0, 30, 0, 158);
  grd.addColorStop(0, 'rgba(150,170,190,0.28)');
  grd.addColorStop(0.40, 'rgba(226,238,250,0.88)');
  grd.addColorStop(0.55, 'rgba(206,222,240,0.66)');
  grd.addColorStop(1, 'rgba(120,140,160,0.10)');
  g.fillStyle = grd;
  g.fillRect(0, 38, 256, 116);
  const g2 = g.createLinearGradient(0, 178, 0, 256);
  g2.addColorStop(0, 'rgba(18,24,30,0)');
  g2.addColorStop(1, 'rgba(18,24,30,0.34)');
  g.fillStyle = g2;
  g.fillRect(0, 178, 256, 78);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function wcPlateTexture() {
  return tex(make(256, 128, (g, w, h) => {
    g.fillStyle = '#dde5ec';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#97a4b1';
    g.lineWidth = 9;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#3c4753';
    g.font = 'bold 72px Helvetica, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('WC', w / 2, h / 2 + 3);
  }), 1, 1);
}

/** 细颗粒噪点 */
function grain(ctx, w, h, amount = 18, alpha = 0.06) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

/** 不规则污渍 */
function stain(ctx, w, h, count, color, maxR) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h, r = rr(maxR * 0.2, maxR);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * rr(0.4, 1), rnd() * 6.28, 0, 6.28);
    ctx.fill();
  }
}

/** 地板：老式车厢的深色胶合板，长条纹 */
export function floorTexture() {
  const c = make(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a4038';
    ctx.fillRect(0, 0, w, h);
    const planks = 8;
    for (let i = 0; i < planks; i++) {
      const y = (i / planks) * h;
      const hue = rr(-8, 8);
      ctx.fillStyle = 'rgba(' + (74 + hue) + ',' + (64 + hue) + ',' + (56 + hue) + ',1)';
      ctx.fillRect(0, y, w, h / planks - 1);
      // 木纹
      for (let k = 0; k < 90; k++) {
        ctx.strokeStyle = 'rgba(0,0,0,' + rr(0.02, 0.09) + ')';
        ctx.lineWidth = rr(0.5, 1.6);
        ctx.beginPath();
        const yy = y + rnd() * (h / planks);
        ctx.moveTo(0, yy);
        ctx.bezierCurveTo(w * 0.3, yy + rr(-3, 3), w * 0.7, yy + rr(-3, 3), w, yy + rr(-2, 2));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, y + h / planks - 1, w, 1);
    }
    stain(ctx, w, h, 6, 'rgba(20,14,8,0.22)', 70);
    grain(ctx, w, h, 16);
  });
  return tex(c, 2, 6, { aniso: 8 });
}

/** 墙板：绿皮车内部的米黄漆面 */
export function wallTexture() {
  const c = make(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c6c2b0');
    g.addColorStop(0.55, '#b9b6a4');
    g.addColorStop(1, '#a3a08e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 竖向接缝
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgba(90,84,70,0.16)';
      ctx.fillRect(x, 0, 1.5, h);
    }
    // 划痕
    for (let i = 0; i < 20; i++) {
      ctx.strokeStyle = 'rgba(70,64,52,' + rr(0.03, 0.09) + ')';
      ctx.lineWidth = rr(0.5, 1.4);
      ctx.beginPath();
      const x = rnd() * w, y = rnd() * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x + rr(-40, 40), y + rr(-12, 12));
      ctx.stroke();
    }
    stain(ctx, w, h, 4, 'rgba(120,110,88,0.13)', 60);
    stain(ctx, w, h, 2, 'rgba(60,52,40,0.10)', 40);
    grain(ctx, w, h, 12);
  });
  return tex(c, 6, 2);
}

/** 座椅布面：深蓝格纹人造革/布 */
export function seatTexture() {
  const c = make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2b3a52';
    ctx.fillRect(0, 0, w, h);
    const step = 8;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const v = rnd();
        if (v > 0.55) {
          ctx.fillStyle = 'rgba(120,150,185,' + rr(0.04, 0.12) + ')';
          ctx.fillRect(x, y, step - 1, step - 1);
        } else if (v > 0.3) {
          ctx.fillStyle = 'rgba(10,16,26,' + rr(0.05, 0.14) + ')';
          ctx.fillRect(x, y, step - 1, step - 1);
        }
      }
    }
    stain(ctx, w, h, 3, 'rgba(6,10,18,0.16)', 55);
    stain(ctx, w, h, 2, 'rgba(150,160,170,0.05)', 40);
    grain(ctx, w, h, 6);
  });
  return tex(c, 3, 3);
}

/** 金属：行李架、扶手、灯罩边框 */
export function metalTexture() {
  const c = make(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#70777d');
    g.addColorStop(0.5, '#5c6369');
    g.addColorStop(1, '#4a5056');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + rr(0.01, 0.06) + ')';
      ctx.lineWidth = rr(0.4, 1);
      ctx.beginPath();
      const y = rnd() * h;
      ctx.moveTo(rnd() * w, y);
      ctx.lineTo(rnd() * w, y + rr(-1, 1));
      ctx.stroke();
    }
    stain(ctx, w, h, 6, 'rgba(60,40,20,0.18)', 40);
    grain(ctx, w, h, 8);
  });
  return tex(c, 1, 1);
}

/** 天花板：浅灰白吸音板 */
export function ceilingTexture() {
  const c = make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c8c8c2';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      for (let x = 0; x < w; x += 64) {
        ctx.fillStyle = 'rgba(255,255,255,' + rr(0.02, 0.08) + ')';
        ctx.fillRect(x + 1, y + 1, 62, 62);
        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.fillRect(x, y, 64, 1);
        ctx.fillRect(x, y, 1, 64);
      }
    }
    stain(ctx, w, h, 5, 'rgba(110,105,90,0.10)', 45);
    grain(ctx, w, h, 10);
  });
  return tex(c, 4, 4);
}

/** 车窗玻璃：脏污半透明 */
export function glassTexture() {
  const c = make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(150,170,190,0.10)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + rr(0.015, 0.05) + ')';
      ctx.lineWidth = rr(1, 3);
      ctx.beginPath();
      const x = rnd() * w;
      ctx.moveTo(x, 0);
      ctx.lineTo(x + rr(-50, 50), h);
      ctx.stroke();
    }
    stain(ctx, w, h, 3, 'rgba(80,90,100,0.09)', 70);
  });
  return tex(c, 1, 1);
}

/** 门板：深绿漆铁门 */
export function doorTexture() {
  const c = make(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3d4a41';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);
    stain(ctx, w, h, 10, 'rgba(10,14,12,0.30)', 60);
    stain(ctx, w, h, 8, 'rgba(140,120,80,0.14)', 30);
    for (let i = 0; i < 30; i++) {
      ctx.strokeStyle = 'rgba(200,210,200,' + rr(0.02, 0.07) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const y = rnd() * h;
      ctx.moveTo(0, y); ctx.lineTo(w, y + rr(-2, 2));
      ctx.stroke();
    }
    grain(ctx, w, h, 14);
  });
  return tex(c, 1, 1);
}

/** 报纸/纸张：泛黄带字迹块 */
/** 磨砂玻璃的细颗粒：近白，靠材质 color 相乘出雾面感 */
export function frostTexture() {
  const c = make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f2f4f6';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) {
      const a = rr(0.02, 0.10);
      ctx.fillStyle = 'rgba(120,132,146,' + a.toFixed(3) + ')';
      ctx.fillRect(rr(0, w), rr(0, h), rr(0.6, 1.8), rr(0.6, 1.8));
    }
    ctx.strokeStyle = 'rgba(126,138,152,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 46; i++) {
      const x = rr(-40, w);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + rr(18, 70), h);
      ctx.stroke();
    }
  });
  return tex(c, 1, 1);
}

export function paperTexture(tint = '#e2dcc8') {
  const c = make(256, 320, (ctx, w, h) => {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = 'rgba(60,54,44,' + rr(0.10, 0.35) + ')';
      const lw = rr(20, 90);
      ctx.fillRect(rr(10, w - lw - 10), rr(10, h - 10), lw, rr(1.5, 3));
    }
    stain(ctx, w, h, 10, 'rgba(120,100,60,0.18)', 60);
    grain(ctx, w, h, 12);
  });
  return tex(c, 1, 1);
}

export function timetableTexture() {
  const c = make(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#e9e4d4';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#2a2a26';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(9, 9, w - 18, h - 18);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#1f1f1c';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('旅客列车时刻表', w / 2, 46);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#4a4a44';
    ctx.fillText('CAR 07 · HARD SEAT', w / 2, 64);

    ctx.strokeStyle = '#33332e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(18, 76);
    ctx.lineTo(w - 18, 76);
    ctx.stroke();

    const rows = [
      ['区间', '到达', '发车'],
      ['青石', '23:04', '23:06'],
      ['林场', '23:31', '23:33'],
      ['七桥', '——', '——'],
      ['白鹭', '00:02', '00:04'],
      ['隧道段', '00:2x', '——'],
      ['终点', '——', '——'],
    ];
    const colX = [24, 122, 178];
    for (let i = 0; i < rows.length; i++) {
      const y = 98 + i * 38;
      ctx.textAlign = 'left';
      ctx.fillStyle = i === 0 ? '#26261f' : '#3b3b34';
      ctx.font = i === 0 ? '12px sans-serif' : '13px monospace';
      for (let j = 0; j < 3; j++) ctx.fillText(rows[i][j], colX[j], y);
      ctx.strokeStyle = 'rgba(80,78,68,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, y + 11);
      ctx.lineTo(w - 18, y + 11);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(118,108,90,0.9)';
    ctx.font = '10px sans-serif';
    ctx.fillText('本表仅供参考 · 以调度为准', w / 2, h - 22);

    stain(ctx, w, h, 6, 'rgba(120,100,60,0.16)', 40);
    grain(ctx, w, h, 10);
  });
  return tex(c, 1, 1);
}

export function dustTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 洗手间的白瓷砖：四四一十六块，缝压得深一点 */
export function tileTexture() {
  const c = make(512, 512, (ctx, w, h) => {
    const n = 4, s = w / n;
    ctx.fillStyle = '#9aa3a2';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const v = 231 + Math.round(rr(-9, 9));
        ctx.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 1) + ')';
        ctx.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
        const gr = ctx.createLinearGradient(x * s, y * s, x * s + s, y * s + s);
        gr.addColorStop(0, 'rgba(255,255,255,0.24)');
        gr.addColorStop(0.46, 'rgba(255,255,255,0)');
        gr.addColorStop(1, 'rgba(96,116,126,0.14)');
        ctx.fillStyle = gr;
        ctx.fillRect(x * s + 4, y * s + 4, s - 8, s - 8);
      }
    }
    grain(ctx, w, h, 12);
  });
  return tex(c, 1, 1);
}

/** 地上那圈白粉笔的人形轮廓：头朝画布上方，脚下留白 */
export function chalkBodyTexture() {
  const c = make(512, 1024, (ctx) => {
    const line = (pts, close = false) => {
      for (const pass of [0, 1]) {
        ctx.beginPath();
        const jx = pass ? rr(-2.4, 2.4) : 0;
        const jy = pass ? rr(-2.4, 2.4) : 0;
        pts.forEach((p, i) => {
          const x = p[0] + jx + (pass ? rr(-2, 2) : 0);
          const y = p[1] + jy + (pass ? rr(-2, 2) : 0);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        if (close) ctx.closePath();
        ctx.strokeStyle = pass ? 'rgba(226,234,238,0.5)' : 'rgba(236,244,248,0.92)';
        ctx.lineWidth = pass ? 9 : 15;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    };

    // 全身闭合轮廓：头、颈、肩、张开的双臂、躯干、分开的双腿
    const half = [
      [256, 46], [290, 52], [312, 74], [322, 112], [318, 150],
      [306, 178], [300, 194],
      [352, 212], [386, 254], [406, 306], [432, 358],
      [476, 414], [504, 452], [500, 480], [474, 498], [446, 490],
      [418, 462], [392, 412], [368, 344], [340, 288],
      [322, 330], [326, 424], [338, 512], [352, 596],
      [392, 686], [406, 764], [424, 856], [434, 930],
      [440, 972], [416, 988], [390, 954], [380, 866],
      [356, 782], [314, 700], [280, 640]
    ];
    const outline = half.concat(
      half.slice(1, -1).map((q) => [512 - q[0], q[1]]).reverse()
    );
    line(outline, true);
    // 粉笔的断口：沿线刮掉几段
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 22; i++) {
      const x = rr(80, 430), y = rr(60, 980);
      ctx.beginPath();
      ctx.ellipse(x, y, rr(4, 13), rr(2, 6), rnd() * 6.28, 0, 6.28);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 地砖上的血：一块积着的、几道抹开的、一把甩出去的点 */
export function bloodTexture() {
  const c = make(512, 512, (ctx, w, h) => {
    const pool = (x, y, rx, ry, rot, r, g0, b, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(' + r + ',' + g0 + ',' + b + ',' + a + ')');
      g.addColorStop(0.62, 'rgba(' + r + ',' + g0 + ',' + b + ',' + (a * 0.5).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, 6.28);
      ctx.fill();
    };

    pool(214, 176, 118, 86, 0.5, 78, 12, 12, 0.94);
    pool(232, 196, 66, 48, 0.2, 112, 20, 18, 0.9);

    // 抹开的几道
    for (let i = 0; i < 5; i++) {
      const x = rr(120, 360), y = rr(150, 340);
      pool(x, y, rr(26, 74), rr(7, 18), rnd() * 3.14, 96, 16, 15, 0.5);
    }

    // 甩出去的点，越远越小
    for (let i = 0; i < 220; i++) {
      const a = rnd() * 6.28, d = Math.pow(rnd(), 0.6) * 260;
      const x = 226 + Math.cos(a) * d, y = 200 + Math.sin(a) * d * 0.9;
      if (x < 8 || x > 504 || y < 8 || y > 504) continue;
      const r = Math.max(2.2, 16 * (1 - d / 300) * rr(0.4, 1));
      ctx.fillStyle = 'rgba(' + Math.round(rr(84, 132)) + ',' + Math.round(rr(12, 24)) + ',' + Math.round(rr(12, 22)) + ',0.82)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * rr(0.7, 1.15), rnd() * 6.28, 0, 6.28);
      ctx.fill();
    }

    // 干了的边
    ctx.strokeStyle = 'rgba(52,8,8,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(214, 178, 88, 62, 0.5, 0, 6.28);
    ctx.stroke();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 雾化玻璃镜：奶白偏冷，上沿一条柔光，底下几道水痕 */
export function frostMirrorTexture() {
  const c = make(256, 320, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dde8ef');
    g.addColorStop(0.42, '#c6d5df');
    g.addColorStop(0.72, '#b0bfca');
    g.addColorStop(1, '#9fadb8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const band = ctx.createLinearGradient(0, h * 0.28, 0, h * 0.54);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, 'rgba(255,255,255,0.52)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, h * 0.28, w, h * 0.26);

    for (let i = 0; i < 9; i++) {
      const x = rr(8, w - 8);
      ctx.strokeStyle = 'rgba(118,136,150,' + rr(0.05, 0.15).toFixed(2) + ')';
      ctx.lineWidth = rr(1, 3);
      ctx.beginPath();
      ctx.moveTo(x, rr(0, h * 0.4));
      ctx.lineTo(x + rr(-5, 5), h);
      ctx.stroke();
    }
    grain(ctx, w, h, 8, 0.05);
  });
  return tex(c, 1, 1);
}

export function disposeAll() {
  // 留着占位：纹理随 scene 生命周期存在，页面退出时统一丢
}
