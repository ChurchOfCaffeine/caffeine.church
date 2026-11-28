import * as THREE from 'three/webgpu';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

const rgb = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const LEAD = '#0a0604';

function grain(ctx, w, h, amount, rand) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

export function texture(c, { repeat, color = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

export function stone({ rows = 8, cols = 4, base = [62, 54, 47], seed = 1 } = {}) {
  const w = 512, h = 512;
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  ctx.fillStyle = rgb(base);
  ctx.fillRect(0, 0, w, h);
  const bh = h / rows, bw = w / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let k = -1; k <= cols; k++) {
      const v = (rand() - 0.5) * 22;
      ctx.fillStyle = rgb(base.map((ch) => ch + v));
      ctx.fillRect(k * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  for (let i = 0; i < 160; i++) {
    const dark = rand() < 0.6;
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.07)' : 'rgba(150,120,90,0.05)';
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 6 + rand() * 40, 4 + rand() * 20, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, w, h, 26, rand);
  return c;
}

export function vault() {
  const c = stone({ rows: 10, cols: 5, base: [30, 21, 16], seed: 21 });
  const ctx = c.getContext('2d');
  const rand = rng(5);
  ctx.shadowColor = 'rgba(255,190,80,0.9)';
  for (let i = 0; i < 26; i++) {
    const x = rand() * 512, y = rand() * 512, r = 3 + rand() * 5;
    ctx.shadowBlur = r * 2;
    ctx.fillStyle = '#e8b858';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = k % 2 ? r * 0.4 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.fill();
  }
  return c;
}

export function floor(seed = 7) {
  const w = 1024, h = 1024, n = 4, s = w / n;
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const light = (x + y) % 2 === 0;
      const base = light ? [52, 44, 38] : [18, 14, 12];
      const v = (rand() - 0.5) * 10;
      ctx.fillStyle = rgb(base.map((ch) => ch + v));
      ctx.fillRect(x * s, y * s, s, s);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x * s, y * s, s, s);
      ctx.clip();
      for (let i = 0; i < 7; i++) {
        ctx.strokeStyle = light ? 'rgba(210,190,160,0.08)' : 'rgba(160,120,80,0.07)';
        ctx.lineWidth = 0.5 + rand() * 2;
        ctx.beginPath();
        const sx = x * s + rand() * s, sy = y * s + rand() * s;
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(sx + (rand() - 0.5) * s, sy + (rand() - 0.5) * s, sx + (rand() - 0.5) * s, sy + (rand() - 0.5) * s, sx + (rand() - 0.5) * s * 1.5, sy + (rand() - 0.5) * s * 1.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.strokeStyle = 'rgba(5,3,2,0.9)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke();
  }
  grain(ctx, w, h, 18, rand);
  return c;
}

export function wood(seed = 3, base = [46, 24, 12]) {
  const w = 512, h = 512;
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  ctx.fillStyle = rgb(base);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 180; i++) {
    const y = rand() * h, amp = 1 + rand() * 4, freq = 0.004 + rand() * 0.01, ph = rand() * 6;
    ctx.strokeStyle = rand() < 0.7 ? `rgba(0,0,0,${0.08 + rand() * 0.2})` : `rgba(140,80,40,${0.05 + rand() * 0.08})`;
    ctx.lineWidth = 0.5 + rand() * 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const yy = y + Math.sin(x * freq + ph) * amp;
      x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  grain(ctx, w, h, 14, rand);
  return c;
}

export function carpet() {
  const w = 256, h = 512;
  const [c, ctx] = canvas(w, h);
  const rand = rng(11);
  ctx.fillStyle = '#3a0608';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(200,150,60,0.35)';
  ctx.lineWidth = 3;
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(w / 2, y); ctx.lineTo(w / 2 + 40, y + 32); ctx.lineTo(w / 2, y + 64); ctx.lineTo(w / 2 - 40, y + 32);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(200,150,60,0.6)';
  ctx.fillRect(14, 0, 6, h);
  ctx.fillRect(w - 20, 0, 6, h);
  ctx.fillStyle = 'rgba(200,150,60,0.3)';
  ctx.fillRect(28, 0, 2, h);
  ctx.fillRect(w - 30, 0, 2, h);
  grain(ctx, w, h, 30, rand);
  return c;
}

function leaded(ctx, draw, fill, width = 6) {
  ctx.beginPath();
  draw();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = width;
  ctx.stroke();
}

function strip(ctx, draw, color, width) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath(); draw();
  ctx.strokeStyle = LEAD; ctx.lineWidth = width + 6; ctx.stroke();
  ctx.beginPath(); draw();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

const MOTIFS = {
  cup(ctx) {
    for (const dx of [-22, 0, 22]) {
      strip(ctx, () => { ctx.moveTo(dx, -22); ctx.bezierCurveTo(dx - 14, -40, dx + 14, -52, dx, -76); }, '#f6e8c4', 8);
    }
    leaded(ctx, () => { ctx.ellipse(0, 54, 74, 13, 0, 0, Math.PI * 2); }, '#8c4a12');
    strip(ctx, () => { ctx.arc(50, 12, 17, -Math.PI / 2, Math.PI / 2); }, '#6a3010', 9);
    leaded(ctx, () => { ctx.moveTo(-48, -12); ctx.lineTo(48, -12); ctx.lineTo(40, 38); ctx.quadraticCurveTo(0, 62, -40, 38); ctx.closePath(); }, '#7a0f0a');
    leaded(ctx, () => { ctx.ellipse(0, -12, 48, 10, 0, 0, Math.PI * 2); }, '#2b1406');
  },
  bean(ctx) {
    leaded(ctx, () => { ctx.ellipse(0, 0, 40, 62, 0.25, 0, Math.PI * 2); }, '#4a220a');
    strip(ctx, () => { ctx.moveTo(-10, -54); ctx.bezierCurveTo(-24, -18, 18, 14, 8, 56); }, '#1a0c05', 6);
  },
  moka(ctx) {
    strip(ctx, () => { ctx.moveTo(-26, -44); ctx.lineTo(-50, -38); ctx.lineTo(-46, 2); ctx.lineTo(-22, -4); }, '#1a0c05', 10);
    leaded(ctx, () => { ctx.moveTo(-32, 62); ctx.lineTo(32, 62); ctx.lineTo(24, 10); ctx.lineTo(-24, 10); ctx.closePath(); }, '#c8a060');
    leaded(ctx, () => { ctx.rect(-17, 0, 34, 10); }, '#6a5030');
    leaded(ctx, () => { ctx.moveTo(-22, 0); ctx.lineTo(22, 0); ctx.lineTo(30, -50); ctx.lineTo(-30, -50); ctx.closePath(); }, '#d4b070');
    leaded(ctx, () => { ctx.moveTo(30, -50); ctx.lineTo(46, -58); ctx.lineTo(27, -36); ctx.closePath(); }, '#d4b070');
    leaded(ctx, () => { ctx.moveTo(-30, -50); ctx.lineTo(30, -50); ctx.lineTo(0, -64); ctx.closePath(); }, '#a07a40');
    leaded(ctx, () => { ctx.arc(0, -70, 6, 0, Math.PI * 2); }, '#1a0c05');
  },
  press(ctx) {
    strip(ctx, () => { ctx.moveTo(0, -52); ctx.lineTo(0, -84); }, '#b8b0a0', 6);
    leaded(ctx, () => { ctx.arc(0, -88, 9, 0, Math.PI * 2); }, '#1a0c05');
    strip(ctx, () => { ctx.moveTo(32, -30); ctx.bezierCurveTo(62, -30, 62, 40, 32, 40); }, '#1a0c05', 10);
    leaded(ctx, () => { ctx.rect(-30, -40, 60, 30); }, '#d49a2a');
    leaded(ctx, () => { ctx.rect(-30, -10, 60, 66); }, '#2b1406');
    leaded(ctx, () => { ctx.rect(-34, -52, 68, 12); }, '#8c8478');
    leaded(ctx, () => { ctx.rect(-36, 56, 72, 8); }, '#8c8478');
  },
  cherry(ctx) {
    strip(ctx, () => { ctx.moveTo(-64, 64); ctx.bezierCurveTo(-20, 20, 10, -10, 64, -64); }, '#4a3210', 10);
    const leaves = [[-30, 10, -0.9], [10, -26, 2.3], [34, -40, -0.6], [-8, 36, 2.6]];
    for (const [x, y, a] of leaves) leaded(ctx, () => { ctx.ellipse(x, y, 30, 12, a, 0, Math.PI * 2); }, '#2f5a1a');
    const cherries = [[-40, 46], [-26, 50], [-34, 34], [16, 2], [28, 8], [22, -8], [48, -44]];
    for (const [x, y] of cherries) leaded(ctx, () => { ctx.arc(x, y, 11, 0, Math.PI * 2); }, '#a3160c', 4);
  },
  eye(ctx) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      strip(ctx, () => { ctx.moveTo(Math.cos(a) * 68, Math.sin(a) * 68); ctx.lineTo(Math.cos(a) * 92, Math.sin(a) * 92); }, '#f0c050', 6);
    }
    leaded(ctx, () => { ctx.moveTo(-62, 0); ctx.quadraticCurveTo(0, -48, 62, 0); ctx.quadraticCurveTo(0, 48, -62, 0); ctx.closePath(); }, '#f0e0c0');
    leaded(ctx, () => { ctx.arc(0, 0, 24, 0, Math.PI * 2); }, '#7a3a10');
    leaded(ctx, () => { ctx.ellipse(0, 0, 9, 16, 0.2, 0, Math.PI * 2); }, '#0a0604', 3);
  },
  portafilter(ctx) {
    leaded(ctx, () => { ctx.moveTo(30, -20); ctx.lineTo(96, -30); ctx.lineTo(98, -12); ctx.lineTo(32, 0); ctx.closePath(); }, '#1a0c05');
    leaded(ctx, () => { ctx.rect(-14, 26, 10, 18); ctx.rect(4, 26, 10, 18); }, '#8c8478');
    leaded(ctx, () => { ctx.arc(0, -8, 42, 0, Math.PI * 2); }, '#b8b0a0');
    leaded(ctx, () => { ctx.arc(0, -8, 31, 0, Math.PI * 2); }, '#2b1406');
    strip(ctx, () => { ctx.moveTo(-6, 48); ctx.lineTo(-6, 76); ctx.moveTo(8, 48); ctx.lineTo(8, 76); }, '#4a220a', 6);
  },
  grinder(ctx) {
    strip(ctx, () => { ctx.moveTo(0, -32); ctx.lineTo(0, -58); ctx.lineTo(46, -58); }, '#1a0c05', 7);
    leaded(ctx, () => { ctx.arc(46, -58, 9, 0, Math.PI * 2); }, '#7a0f0a');
    leaded(ctx, () => { ctx.moveTo(-32, -10); ctx.lineTo(32, -10); ctx.lineTo(22, -32); ctx.lineTo(-22, -32); ctx.closePath(); }, '#b8b0a0');
    leaded(ctx, () => { ctx.rect(-38, -10, 76, 72); }, '#7a3a10');
    leaded(ctx, () => { ctx.rect(-22, 32, 44, 16); }, '#2b1406');
    leaded(ctx, () => { ctx.arc(0, 40, 4, 0, Math.PI * 2); }, '#d4a848', 2);
  },
};

export const MOTIF_NAMES = Object.keys(MOTIFS);
const GLASS = ['#7a0f0a', '#a3260c', '#c8641a', '#d49a2a', '#5a2a0c', '#8c4a12', '#e0b050', '#4a0a14', '#123040', '#a01818'];

function medallion(ctx, cx, cy, R, motif) {
  leaded(ctx, () => { ctx.arc(cx, cy, R, 0, Math.PI * 2); }, '#c88a30', 9);
  const g = ctx.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, R * 0.86);
  g.addColorStop(0, '#f8e0a0');
  g.addColorStop(1, '#c8782a');
  leaded(ctx, () => { ctx.arc(cx, cy, R * 0.86, 0, Math.PI * 2); }, g, 5);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(R / 105, R / 105);
  MOTIFS[motif](ctx);
  ctx.restore();
}

export function stainedGlass(motif, seed) {
  const w = 256, h = 640;
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  const cols = 4, rows = 10;
  const pts = [];
  for (let j = 0; j <= rows; j++) {
    const row = [];
    for (let i = 0; i <= cols; i++) {
      const edge = i === 0 || i === cols || j === 0 || j === rows;
      row.push([
        (i / cols) * w + (edge ? 0 : (rand() - 0.5) * 34),
        (j / rows) * h + (edge ? 0 : (rand() - 0.5) * 34),
      ]);
    }
    pts.push(row);
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const q = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
      leaded(ctx, () => { ctx.moveTo(...q[0]); for (const p of q.slice(1)) ctx.lineTo(...p); ctx.closePath(); }, GLASS[(rand() * GLASS.length) | 0], 5);
    }
  }
  medallion(ctx, w / 2, h * 0.4, w * 0.4, motif);
  medallion(ctx, w / 2, h * 0.82, w * 0.2, 'bean');
  grain(ctx, w, h, 34, rand);
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = 12;
  ctx.strokeRect(0, 0, w, h);
  return c;
}

export function roseWindow() {
  const S = 1024, R = S / 2 - 6;
  const [c, ctx] = canvas(S, S);
  const rand = rng(99);
  ctx.translate(S / 2, S / 2);
  const rings = [0.3, 0.46, 0.62, 0.8, 1.0];
  const sectors = 24;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < sectors; s++) {
      const a0 = (s / sectors) * Math.PI * 2, a1 = ((s + 1) / sectors) * Math.PI * 2;
      const color = r === 3 ? (s % 2 ? '#123040' : '#4a0a14') : GLASS[(rand() * 7) | 0];
      leaded(ctx, () => { ctx.arc(0, 0, rings[r + 1] * R, a0, a1); ctx.arc(0, 0, rings[r] * R, a1, a0, true); ctx.closePath(); }, color, 5);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    leaded(ctx, () => {
      ctx.moveTo(0, -0.3 * R);
      ctx.quadraticCurveTo(0.13 * R, -0.55 * R, 0, -0.79 * R);
      ctx.quadraticCurveTo(-0.13 * R, -0.55 * R, 0, -0.3 * R);
    }, i % 2 ? '#d49a2a' : '#c8641a', 7);
    leaded(ctx, () => { ctx.ellipse(0, -0.55 * R, 0.035 * R, 0.06 * R, 0, 0, Math.PI * 2); }, '#2b1406', 4);
    leaded(ctx, () => { ctx.arc(0, -0.9 * R, 0.075 * R, 0, Math.PI * 2); }, '#e0b050', 6);
    ctx.restore();
  }
  ctx.strokeStyle = LEAD;
  for (const r of [0.3, 0.8, 1.0]) {
    ctx.lineWidth = r === 1 ? 16 : 10;
    ctx.beginPath(); ctx.arc(0, 0, r * R, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.translate(-S / 2, -S / 2);
  medallion(ctx, S / 2, S / 2, 0.3 * R, 'cup');
  grain(ctx, S, S, 30, rand);
  return c;
}

function engrave(ctx, text, x, y) {
  ctx.fillStyle = 'rgba(255,240,215,0.28)';
  ctx.fillText(text, x + 2, y + 3);
  ctx.fillStyle = '#1a120c';
  ctx.fillText(text, x, y);
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function tablet(item, seed) {
  const w = 768, h = 1152;
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  ctx.fillStyle = '#7a6e5e';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(220,200,170,0.05)';
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 10 + rand() * 80, 6 + rand() * 40, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30,20,12,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    let x = rand() * w, y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (rand() - 0.5) * 60;
      y += rand() * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  grain(ctx, w, h, 30, rand);

  const cx = w / 2;
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(50, h - 44);
  ctx.lineTo(50, cx);
  ctx.arc(cx, cx, cx - 50, Math.PI, 0);
  ctx.lineTo(w - 50, h - 44);
  ctx.closePath();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 150px "Cinzel Decorative", serif';
  engrave(ctx, item.num, cx, 320);

  ctx.strokeStyle = '#1a120c';
  ctx.lineWidth = 4;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 34, 392);
    ctx.lineTo(cx + s * 150, 392);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(cx, 392, 14, 21, 0.2, 0, Math.PI * 2);
  ctx.stroke();

  let y = 490;
  ctx.font = '700 54px Cinzel, serif';
  for (const line of wrap(ctx, item.name, 600)) {
    engrave(ctx, line, cx, y);
    y += 64;
  }
  y += 36;
  ctx.font = 'italic 44px "IM Fell English", serif';
  for (const line of wrap(ctx, item.body, 590)) {
    engrave(ctx, line, cx, y);
    y += 56;
  }
  return c;
}

export function lettering(text, { w = 2048, h = 160, size = 96, color = '#d4a848', glow = 'rgba(230,160,40,0.9)', font = 'Cinzel', weight = 600, spacing = 18 } = {}) {
  const [c, ctx] = canvas(w, h);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.font = `${weight} ${size}px "${font}", serif`;
  const fit = (w * 0.94) / ctx.measureText(text).width;
  if (fit < 1) {
    size = Math.floor(size * fit);
    ctx.font = `${weight} ${size}px "${font}", serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = glow;
  ctx.shadowBlur = size * 0.35;
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2);
  ctx.shadowBlur = 0;
  ctx.fillText(text, w / 2, h / 2);
  return c;
}

export function banner(seed, numeral) {
  const w = 256, h = 768;
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w / 2, h - 110);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#1e0204');
  g.addColorStop(0.5, '#4a0608');
  g.addColorStop(1, '#1e0204');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 6) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + rand() * 0.12})`;
    ctx.fillRect(x, 0, 3, h);
  }
  ctx.strokeStyle = '#b8862c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(14, 14); ctx.lineTo(w - 14, 14); ctx.lineTo(w - 14, h - 22); ctx.lineTo(w / 2, h - 128); ctx.lineTo(14, h - 22);
  ctx.closePath();
  ctx.stroke();
  ctx.save();
  ctx.translate(w / 2, 250);
  ctx.strokeStyle = '#d4a848';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 84, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    const b = -Math.PI / 2 + (((i + 3) % 7) / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 84, Math.sin(a) * 84); ctx.lineTo(Math.cos(b) * 84, Math.sin(b) * 84); ctx.stroke();
  }
  ctx.fillStyle = '#2a1206';
  ctx.beginPath(); ctx.ellipse(0, 0, 28, 42, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, -38); ctx.bezierCurveTo(-16, -10, 12, 10, 6, 38); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#d4a848';
  ctx.textAlign = 'center';
  ctx.font = '900 88px "Cinzel Decorative", serif';
  ctx.fillText(numeral, w / 2, 470);
  grain(ctx, w, h, 16, rand);
  return c;
}

export function sigil() {
  const S = 1024, R = S / 2 - 20;
  const [c, ctx] = canvas(S, S);
  ctx.translate(S / 2, S / 2);
  ctx.strokeStyle = '#ffb040';
  ctx.fillStyle = '#ffb040';
  ctx.shadowColor = '#ff8a10';
  ctx.shadowBlur = 18;
  ctx.lineWidth = 7;
  for (const r of [1, 0.86, 0.3]) {
    ctx.beginPath(); ctx.arc(0, 0, r * R, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const a = -Math.PI / 2 + ((i * 3) % 7) / 7 * Math.PI * 2;
    const x = Math.cos(a) * 0.86 * R, y = Math.sin(a) * 0.86 * R;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  const words = 'IN CAFFEINE VERITAS ✦ VENI VIDI BIBISTI ✦ THE BEAN AWAKENS ALL ✦ '.split('');
  ctx.font = '600 46px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  words.forEach((ch, i) => {
    const a = (i / words.length) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -0.93 * R);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.ellipse(0, 0, 0.13 * R, 0.21 * R, 0.25, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-0.03 * R, -0.19 * R); ctx.bezierCurveTo(-0.09 * R, -0.05 * R, 0.07 * R, 0.05 * R, 0.03 * R, 0.19 * R); ctx.stroke();
  return c;
}

export function flame() {
  const w = 64, h = 128;
  const [c, ctx] = canvas(w, h);
  ctx.translate(w / 2, h * 0.68);
  ctx.scale(1, 2.1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.25, 'rgba(255,200,90,0.9)');
  g.addColorStop(0.6, 'rgba(230,110,20,0.35)');
  g.addColorStop(1, 'rgba(120,30,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-w / 2, -h, w, h * 2);
  return c;
}

export function glow(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.25)') {
  const S = 128;
  const [c, ctx] = canvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return c;
}

export function shaft() {
  const w = 64, h = 256;
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const fall = Math.pow(1 - y / h, 1.6);
    for (let x = 0; x < w; x++) {
      const side = Math.sin((x / (w - 1)) * Math.PI);
      const v = 255 * fall * side * side;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
