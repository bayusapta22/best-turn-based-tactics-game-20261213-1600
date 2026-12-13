// Canvas art for Banner of the Ember Vale: terrain tiles, unit figures,
// portraits. Pure drawing — no state, no assets, everything procedural.

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Deterministic per-tile pseudo-random in [0,1) so texture never flickers.
export function hash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function grassBase(ctx, x, y, s, gx, gy) {
  const alt = (gx + gy) % 2 === 0;
  const g = ctx.createLinearGradient(x, y, x, y + s);
  if (alt) { g.addColorStop(0, '#7fae4e'); g.addColorStop(1, '#6b9a40'); }
  else { g.addColorStop(0, '#74a247'); g.addColorStop(1, '#608c39'); }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, s, s);
  // speckled blades
  ctx.strokeStyle = 'rgba(46,84,28,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const px = x + 6 + hash(gx, gy, i) * (s - 12);
    const py = y + 8 + hash(gy, gx, i + 20) * (s - 14);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + (hash(gx, gy, i + 40) - 0.5) * 5, py - 5 - hash(gx, gy, i + 60) * 4);
    ctx.stroke();
  }
  if (hash(gx, gy, 99) > 0.78) { // tiny wildflowers
    ctx.fillStyle = hash(gx, gy, 98) > 0.5 ? '#f2d06b' : '#e8e3f5';
    const fx = x + 12 + hash(gx, gy, 97) * (s - 24);
    const fy = y + 12 + hash(gx, gy, 96) * (s - 24);
    for (let p = 0; p < 5; p++) {
      ctx.beginPath();
      ctx.arc(fx + Math.cos(p * 1.257) * 3, fy + Math.sin(p * 1.257) * 3, 2.2, 0, 7);
      ctx.fill();
    }
  }
}

function tree(ctx, cx, cy, s, seed) {
  ctx.fillStyle = 'rgba(30,50,20,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.34, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(cx - 3, cy + s * 0.05, 6, s * 0.3);
  const layers = [['#2e6b34', 0.36, 0.16], ['#3a8040', 0.3, -0.02], ['#4c9a4e', 0.22, -0.2]];
  for (const [col, rad, dy] of layers) {
    ctx.fillStyle = col;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + seed;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * s * rad * 0.55, cy + dy * s + Math.sin(a) * s * rad * 0.4, s * rad * 0.62, 0, 7);
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(cx, cy + dy * s, s * rad * 0.7, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,190,90,0.85)'; // ember fruit
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(cx + (hash(seed * 10, i, 3) - 0.5) * s * 0.5, cy - s * 0.05 + (hash(i, seed * 10, 4) - 0.5) * s * 0.35, 2.4, 0, 7);
    ctx.fill();
  }
}

export function drawTile(ctx, ch, x, y, s, gx, gy, time) {
  if (ch === 'R' || ch === '~') {
    const g = ctx.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, '#2e6ea8'); g.addColorStop(0.5, '#3d8ac4'); g.addColorStop(1, '#2a6296');
    ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(220,242,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + s * (0.25 + i * 0.25) + Math.sin(time / 700 + gx + i * 2) * 2;
      ctx.beginPath();
      for (let px = 0; px <= s; px += 8) {
        const yy = wy + Math.sin((px + time / 6 + gx * 30) / 14) * 2.4;
        if (px === 0) ctx.moveTo(x + px, yy); else ctx.lineTo(x + px, yy);
      }
      ctx.stroke();
    }
    if (ch === '~') { // ford stones
      ctx.fillStyle = '#8b8f8a';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(x + 12 + hash(gx, gy, i) * (s - 24), y + 12 + hash(gy, gx, i) * (s - 24), 8, 5, hash(gx, gy, i + 9), 0, 7);
        ctx.fill();
      }
    }
    return;
  }
  grassBase(ctx, x, y, s, gx, gy);
  if (ch === '=') {
    ctx.fillStyle = '#c2a06b';
    ctx.fillRect(x, y + s * 0.16, s, s * 0.68);
    ctx.fillStyle = '#b28f56';
    ctx.fillRect(x, y + s * 0.16, s, 4); ctx.fillRect(x, y + s * 0.84 - 4, s, 4);
    ctx.fillStyle = 'rgba(120,90,50,0.6)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(x + 8 + hash(gx, gy, i) * (s - 16), y + s * 0.28 + hash(gy, gx, i) * s * 0.44, 5, 3, 0, 0, 7);
      ctx.fill();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#9a8d7a'; ctx.fillRect(x, y, s, s);
    ctx.fillStyle = '#7d6a4f';
    for (let i = 0; i < 5; i++) ctx.fillRect(x + 3, y + 4 + i * (s / 5), s - 6, s / 5 - 5);
    ctx.fillStyle = '#5f4c34';
    ctx.fillRect(x, y, s, 6); ctx.fillRect(x, y + s - 6, s, 6);
    ctx.fillStyle = '#3d2f1e';
    for (const px of [x + 8, x + s - 12]) { ctx.fillRect(px, y - 2, 5, 12); ctx.fillRect(px, y + s - 10, 5, 12); }
  } else if (ch === 'F') {
    tree(ctx, x + s * 0.34, y + s * 0.42, s * 0.95, gx * 3 + gy);
    tree(ctx, x + s * 0.7, y + s * 0.62, s * 0.8, gx + gy * 5);
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(90,70,40,0.35)';
    ctx.beginPath(); ctx.ellipse(x + s / 2, y + s * 0.78, s * 0.42, s * 0.14, 0, 0, 7); ctx.fill();
    const peak = (cx, base, w, h, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, base); ctx.lineTo(cx, base - h); ctx.lineTo(cx + w / 2, base);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.14, base - h * 0.72); ctx.lineTo(cx, base - h); ctx.lineTo(cx + w * 0.14, base - h * 0.72);
      ctx.lineTo(cx + w * 0.05, base - h * 0.64); ctx.lineTo(cx - w * 0.05, base - h * 0.68);
      ctx.closePath(); ctx.fill();
    };
    peak(x + s * 0.36, y + s * 0.82, s * 0.62, s * 0.58, '#8d8578');
    peak(x + s * 0.66, y + s * 0.84, s * 0.56, s * 0.7, '#a39a89');
  } else if (ch === 'U') {
    ctx.fillStyle = '#b8b0a0';
    ctx.fillRect(x + 4, y + s * 0.62, s - 8, s * 0.3);
    ctx.strokeStyle = 'rgba(90,84,70,0.7)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(x + 4 + i * (s - 8) / 4, y + s * 0.62); ctx.lineTo(x + 4 + i * (s - 8) / 4, y + s * 0.92); ctx.stroke();
    }
    const pillar = (px, h) => {
      ctx.fillStyle = '#cfc7b4'; ctx.fillRect(px, y + s * 0.66 - h, 11, h);
      ctx.fillStyle = '#a89f8a'; ctx.fillRect(px - 2, y + s * 0.66 - h, 15, 6);
      ctx.fillRect(px - 2, y + s * 0.62, 15, 6);
      ctx.strokeStyle = 'rgba(90,84,70,0.55)';
      ctx.beginPath(); ctx.moveTo(px + 5, y + s * 0.66 - h + 8); ctx.lineTo(px + 3, y + s * 0.6); ctx.stroke();
    };
    pillar(x + s * 0.18, s * 0.52);
    pillar(x + s * 0.68, s * 0.34);
    ctx.fillStyle = '#bfb6a2';
    ctx.save();
    ctx.translate(x + s * 0.5, y + s * 0.78); ctx.rotate(0.5);
    ctx.fillRect(-14, -5, 28, 10);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(30,40,20,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

// Weapon shapes drawn in the unit's right hand. (hx,hy) = hand, dir = facing.
function drawWeapon(ctx, weapon, hx, hy, dir, scale, glow) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.scale(dir * scale, scale);
  ctx.lineCap = 'round';
  if (weapon === 'lance' || weapon === 'sword') {
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(10, -16); ctx.stroke();
    ctx.fillStyle = glow || '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(10, -16); ctx.lineTo(17, -27); ctx.lineTo(13, -13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(0, -8); ctx.lineTo(9, -7); ctx.closePath(); ctx.fill();
  } else if (weapon === 'bow') {
    ctx.strokeStyle = '#7a5226'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(2, -4, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.2;
    const ex = 2 + Math.cos(1.25) * 15, ey = Math.sin(1.25) * 15;
    ctx.beginPath(); ctx.moveTo(ex, -4 - ey); ctx.lineTo(ex, -4 + ey); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(14, -4); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(14, -7); ctx.lineTo(20, -4); ctx.lineTo(14, -1); ctx.closePath(); ctx.fill();
  } else if (weapon === 'staff') {
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-2, 14); ctx.lineTo(6, -20); ctx.stroke();
    const g = ctx.createRadialGradient(7, -24, 1, 7, -24, 11);
    g.addColorStop(0, '#ffe9b0'); g.addColorStop(0.4, glow || '#ff9a3c'); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(7, -24, 11, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath(); ctx.arc(7, -24, 4.2, 0, 7); ctx.fill();
  } else if (weapon === 'axe') {
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(-4, 12); ctx.lineTo(8, -14); ctx.stroke();
    ctx.fillStyle = '#c8d2dc';
    ctx.beginPath();
    ctx.moveTo(8, -20); ctx.quadraticCurveTo(24, -16, 22, -2); ctx.quadraticCurveTo(14, -6, 8, -6);
    ctx.closePath(); ctx.fill();
  } else if (weapon === 'mace') {
    ctx.strokeStyle = '#8a6a2e'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-3, 10); ctx.lineTo(7, -12); ctx.stroke();
    ctx.fillStyle = '#e8c85a';
    ctx.beginPath(); ctx.arc(9, -16, 6.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(7, -18, 2.4, 0, 7); ctx.fill();
  } else { // dagger
    ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-2, 6); ctx.lineTo(4, -2); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(16, -12); ctx.lineTo(9, 1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// A chibi figure standing at (cx, baseY). opts: {dir, acted, boss, bob, flash}
export function drawUnit(ctx, u, cx, baseY, scale, opts = {}) {
  const dir = opts.dir || (u.side === 'hero' ? 1 : -1);
  const bob = opts.bob || 0;
  const s = scale;
  ctx.save();
  if (opts.acted) ctx.globalAlpha = 0.55;
  // ground shadow + side ring
  ctx.fillStyle = 'rgba(20,30,15,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 20 * s, 6.5 * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? 'rgba(90,200,255,0.95)' : 'rgba(255,90,70,0.95)';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 21 * s, 7.5 * s, 0, 0, 7); ctx.stroke();

  const hipY = baseY - 16 * s + bob;
  // legs / boots
  ctx.strokeStyle = '#3a2e28'; ctx.lineWidth = 5.5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 5 * s, hipY); ctx.lineTo(cx - 7 * s, baseY - 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 5 * s, hipY); ctx.lineTo(cx + 8 * s, baseY - 1); ctx.stroke();
  // cloak behind
  ctx.fillStyle = u.trim;
  ctx.beginPath();
  ctx.moveTo(cx - dir * 4 * s, hipY - 22 * s);
  ctx.quadraticCurveTo(cx - dir * 20 * s, hipY - 6 * s, cx - dir * 15 * s, baseY - 2 * s);
  ctx.lineTo(cx - dir * 2 * s, baseY - 4 * s);
  ctx.closePath(); ctx.fill();
  // torso armour / robe
  const torsoG = ctx.createLinearGradient(cx, hipY - 26 * s, cx, hipY + 4 * s);
  torsoG.addColorStop(0, u.color); torsoG.addColorStop(1, u.trim);
  ctx.fillStyle = torsoG;
  ctx.beginPath();
  ctx.moveTo(cx - 11 * s, hipY + 3 * s);
  ctx.quadraticCurveTo(cx - 13 * s, hipY - 18 * s, cx - 7 * s, hipY - 25 * s);
  ctx.lineTo(cx + 7 * s, hipY - 25 * s);
  ctx.quadraticCurveTo(cx + 13 * s, hipY - 18 * s, cx + 11 * s, hipY + 3 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.4 * s; ctx.stroke();
  // belt + chest emblem
  ctx.fillStyle = 'rgba(40,26,16,0.85)';
  ctx.fillRect(cx - 10 * s, hipY - 4 * s, 20 * s, 4.5 * s);
  ctx.fillStyle = u.side === 'hero' ? '#ffd76b' : '#ff7a5c';
  ctx.beginPath();
  ctx.moveTo(cx, hipY - 21 * s); ctx.lineTo(cx + 4.5 * s, hipY - 14 * s);
  ctx.lineTo(cx, hipY - 8 * s); ctx.lineTo(cx - 4.5 * s, hipY - 14 * s);
  ctx.closePath(); ctx.fill();
  // shield arm (melee heroes / spearmen)
  if (u.weapon === 'lance' || u.weapon === 'sword') {
    ctx.fillStyle = u.trim;
    ctx.beginPath();
    ctx.moveTo(cx - dir * 13 * s, hipY - 22 * s);
    ctx.lineTo(cx - dir * 5 * s, hipY - 22 * s);
    ctx.lineTo(cx - dir * 6 * s, hipY - 6 * s);
    ctx.quadraticCurveTo(cx - dir * 9 * s, hipY - 1 * s, cx - dir * 12 * s, hipY - 6 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 1.6 * s; ctx.stroke();
  }
  // weapon arm
  ctx.strokeStyle = u.color; ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(cx + dir * 8 * s, hipY - 20 * s);
  ctx.lineTo(cx + dir * 15 * s, hipY - 12 * s);
  ctx.stroke();
  drawWeapon(ctx, u.weapon, cx + dir * 15 * s, hipY - 12 * s, dir, s,
    u.weapon === 'staff' ? (u.side === 'hero' ? '#ff9a3c' : '#9a6bff') : null);
  // head
  const headY = hipY - 34 * s;
  ctx.fillStyle = u.side === 'hero' ? '#f2c79b' : '#d9a37e';
  ctx.beginPath(); ctx.arc(cx, headY, 10.5 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.2 * s; ctx.stroke();
  // hair / hood / helm by class
  if (u.boss) {
    ctx.fillStyle = '#2e2e38';
    ctx.beginPath(); ctx.arc(cx, headY - 2 * s, 11 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11 * s, headY - 3 * s, 22 * s, 4 * s);
    ctx.fillStyle = '#e8c85a'; // crown spikes
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 7 * s - 3 * s, headY - 11 * s);
      ctx.lineTo(cx + i * 7 * s, headY - 19 * s);
      ctx.lineTo(cx + i * 7 * s + 3 * s, headY - 11 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#c0392b';
    ctx.beginPath(); ctx.arc(cx, headY - 6 * s, 2.6 * s, 0, 7); ctx.fill();
  } else if (u.weapon === 'staff' || u.weapon === 'dagger') {
    ctx.fillStyle = u.trim; // hood
    ctx.beginPath();
    ctx.arc(cx, headY - 1 * s, 12 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + 13 * s, headY + 8 * s, cx + 8 * s, headY + 9 * s);
    ctx.lineTo(cx - 8 * s, headY + 9 * s);
    ctx.quadraticCurveTo(cx - 13 * s, headY + 8 * s, cx - 12 * s, headY - 1 * s);
    ctx.fill();
    ctx.fillStyle = u.side === 'hero' ? '#f2c79b' : '#d9a37e';
    ctx.beginPath(); ctx.arc(cx + dir * 2 * s, headY + 1 * s, 8 * s, 0, 7); ctx.fill();
  } else if (u.side === 'hero') {
    ctx.fillStyle = { kael: '#5a3d22', sera: '#2e5c33', elowen: '#d8b45a' }[u.id] || '#4a3220';
    ctx.beginPath(); ctx.arc(cx, headY - 2.5 * s, 10.5 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 10.5 * s, headY - 4 * s, 4 * s, 12 * s);
    ctx.fillRect(cx + 6.5 * s, headY - 4 * s, 4 * s, 12 * s);
    if (u.id === 'elowen') { // circlet
      ctx.strokeStyle = '#e8c85a'; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.arc(cx, headY - 3 * s, 9.5 * s, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#4a4a55'; // ash helm
    ctx.beginPath(); ctx.arc(cx, headY - 2 * s, 11 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11 * s, headY - 3 * s, 22 * s, 3.5 * s);
    ctx.fillStyle = '#8a2a2a';
    ctx.fillRect(cx - 2 * s, headY - 15 * s, 4 * s, 6 * s);
  }
  // eyes
  ctx.fillStyle = '#26202a';
  ctx.beginPath(); ctx.arc(cx + dir * 3.5 * s, headY + 1.5 * s, 1.5 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + dir * 8 * s, headY + 1.5 * s, 1.5 * s, 0, 7); ctx.fill();
  if (opts.flash) {
    ctx.globalAlpha = opts.flash;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, hipY - 16 * s, 24 * s, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Big bust portrait for the side panel / intermission cards.
export function drawPortrait(ctx, u, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, u.side === 'hero' ? '#3d4a6b' : '#5c2e35');
  g.addColorStop(1, '#221a30');
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = u.color; ctx.lineWidth = 2.5; ctx.stroke();
  // sunburst behind head
  ctx.save();
  rr(ctx, x, y, w, h, 10); ctx.clip();
  ctx.fillStyle = 'rgba(255,215,107,0.16)';
  const cx = x + w / 2, cy = y + h * 0.42;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * w);
    ctx.lineTo(cx + Math.cos(a + 0.22) * w, cy + Math.sin(a + 0.22) * w);
    ctx.closePath(); ctx.fill();
  }
  drawUnit(ctx, u, cx, y + h * 1.02, h / 62, { dir: 1 });
  ctx.restore();
}
