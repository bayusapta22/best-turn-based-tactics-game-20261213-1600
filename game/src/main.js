// Banner of the Ember Vale — a turn-based tactics campaign in one canvas.
// Initiative-order activations: heroes and foes interleave by speed.
// Move (blue) -> act (attack / heal / special / wait), with forecast,
// terrain defence, counters, cooldowns and a 3-battle campaign.

import { COLS, ROWS, TERRAIN, HEROES, FOES, BATTLES, DIFFICULTIES, BLESSINGS } from './data.js';
import { rr, drawTile, drawUnit, drawPortrait, hash } from './art.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const BX = 22, BY = 78, TILE = 72;               // board origin + tile size
const PX = 830, PW = 428;                        // right panel
const key = (x, y) => x + ',' + y;
const inB = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- seeded RNG (deterministic for ?seed= and screenshots) ----------
let rngState = 123456789;
function seedRng(n) { rngState = (n >>> 0) || 1; }
function rnd() {
  rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5;
  return ((rngState >>> 0) % 100000) / 100000;
}

// ---------- WebAudio synth (no assets) ----------
let AC = null, muted = false;
function beep(freq, dur = 0.12, type = 'sine', vol = 0.16, slide = 0) {
  if (muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), AC.currentTime + dur);
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio is optional */ }
}
const sfx = {
  select: () => beep(660, 0.07, 'triangle', 0.1),
  move: () => beep(330, 0.14, 'triangle', 0.12, 180),
  hit: () => { beep(180, 0.16, 'sawtooth', 0.18, -90); beep(90, 0.2, 'square', 0.1, -40); },
  crit: () => { beep(880, 0.2, 'sawtooth', 0.16, -500); beep(140, 0.25, 'square', 0.14, -60); },
  miss: () => beep(520, 0.16, 'sine', 0.1, -260),
  heal: () => { beep(523, 0.18, 'sine', 0.12); setTimeout(() => beep(784, 0.22, 'sine', 0.12), 90); },
  nova: () => beep(120, 0.45, 'sawtooth', 0.2, 500),
  death: () => beep(220, 0.4, 'triangle', 0.16, -160),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.15), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.34, 'triangle', 0.14), i * 160)),
  turn: () => beep(440, 0.09, 'triangle', 0.08, 120),
};

// ---------- game state ----------
const G = {
  screen: 'title',           // title | battle | intermission | victory | defeat
  diff: DIFFICULTIES[1],
  battleIdx: 0, round: 1,
  heroes: [], foes: [], units: [],
  order: [], turnPtr: 0, current: null,
  mode: 'move',              // move | action | attack | heal | special | enemy | busy
  reachable: new Map(), moved: false, origin: null,
  cursor: { x: 0, y: 0 }, hover: null, forecastTarget: null,
  log: [], floaters: [], particles: [], buttons: [],
  kills: 0, turnsTaken: 0, blessing: null, shot: 0, banner: null,
  shake: 0, lastWin: null,
};
const alive = (u) => u && u.hp > 0;
const heroesAlive = () => G.heroes.filter(alive);
const foesAlive = () => G.foes.filter(alive);
const unitAt = (x, y) => G.units.find((u) => alive(u) && u.x === x && u.y === y);
const terrainAt = (x, y) => TERRAIN[BATTLES[G.battleIdx].map[y][x]];
const tileChar = (x, y) => BATTLES[G.battleIdx].map[y][x];

function log(msg, color = '#e8ddc8') {
  G.log.push({ msg, color });
  if (G.log.length > 7) G.log.shift();
}
function floater(x, y, text, color, big = false) {
  // Shot scenes render at a fixed clock (1200ms), so stage floaters on it.
  const t0 = G.shot ? 820 : performance.now();
  G.floaters.push({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + 14, text, color, t0, big });
}
function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2,
      vx: (rnd() - 0.5) * 190, vy: -40 - rnd() * 150,
      t0: G.shot ? 900 : performance.now(), life: 650 + rnd() * 450, color, r: 2 + rnd() * 3.4,
    });
  }
}
function showBanner(text, sub, color = '#ffd76b') {
  G.banner = { text, sub, color, t0: G.shot ? 700 : performance.now() };
}

// ---------- campaign setup ----------
function freshHeroes() {
  return HEROES.map((h) => ({
    ...structuredClone(h), side: 'hero', level: 1,
    maxHp: h.hp, maxMp: h.mp, x: 0, y: 0, cd: 0, acted: false, flash: 0,
  }));
}
function startCampaign(diff) {
  G.diff = diff;
  G.heroes = freshHeroes();
  G.kills = 0; G.turnsTaken = 0;
  startBattle(0);
}
function startBattle(idx) {
  G.battleIdx = idx;
  const b = BATTLES[idx];
  b.heroes.forEach(([x, y], i) => { const h = G.heroes[i]; h.x = x; h.y = y; h.cd = 0; h.acted = false; if (h.hp <= 0) h.hp = Math.ceil(h.maxHp / 2); });
  G.foes = b.foes.map((f, i) => {
    const base = FOES[f.kind];
    const hp = Math.round(base.hp * G.diff.hpMul * (1 + idx * 0.08));
    return {
      ...structuredClone(base), id: 'foe' + i, kind: f.kind, name: f.name,
      side: 'foe', level: idx + 1, x: f.x, y: f.y,
      maxHp: hp, hp, maxMp: 0, atk: Math.round(base.atk * G.diff.atkMul) + idx,
      cd: 0, acted: false, flash: 0,
    };
  });
  G.units = [...G.heroes, ...G.foes];
  G.round = 1;
  G.screen = 'battle';
  G.log = [];
  log(b.title, '#ffd76b');
  log('Objective: ' + b.objective, '#ffb37a');
  showBanner(b.title, b.objective);
  newRound();
}
function newRound() {
  G.units.forEach((u) => { u.acted = false; if (u.cd > 0) u.cd--; if (alive(u) && u.side === 'hero') u.mp = Math.min(u.maxMp, u.mp + 2); });
  G.order = G.units.filter(alive).sort((a, b) =>
    b.spd - a.spd || (a.side === b.side ? 0 : a.side === 'hero' ? -1 : 1));
  G.turnPtr = 0;
  advance();
}
function advance() {
  while (G.turnPtr < G.order.length && !alive(G.order[G.turnPtr])) G.turnPtr++;
  if (checkEnd()) return;
  if (G.turnPtr >= G.order.length) {
    G.round++;
    log('— Round ' + G.round + ' —', '#9fd8ff');
    newRound();
    return;
  }
  G.current = G.order[G.turnPtr];
  G.current.acted = false;
  G.cursor = { x: G.current.x, y: G.current.y };
  G.forecastTarget = null;
  if (G.current.side === 'hero') {
    G.mode = 'move';
    G.moved = false;
    G.origin = { x: G.current.x, y: G.current.y };
    G.reachable = reachableTiles(G.current);
    sfx.turn();
  } else {
    G.mode = 'enemy';
    if (!G.shot) setTimeout(() => enemyAct(G.current), 620);
  }
}
function endActivation() {
  if (G.current) G.current.acted = true;
  G.turnPtr++;
  G.turnsTaken++;
  G.mode = 'busy';
  if (checkEnd()) return;
  if (G.shot) return;
  setTimeout(advance, 340);
}
function checkEnd() {
  const captain = G.foes.find((f) => f.boss);
  if (captain && !alive(captain) && G.screen === 'battle') {
    G.lastWin = { battle: G.battleIdx, round: G.round, standing: heroesAlive().length };
    sfx.win();
    burst(captain.x, captain.y, '#ffd76b', 42);
    if (G.battleIdx >= BATTLES.length - 1) {
      G.screen = 'victory';
    } else {
      G.heroes.forEach((h) => { if (alive(h)) h.level++; });
      G.screen = 'intermission';
    }
    return true;
  }
  if (heroesAlive().length === 0 && G.screen === 'battle') {
    G.screen = 'defeat';
    sfx.lose();
    return true;
  }
  return false;
}

// ---------- movement (Dijkstra over terrain costs) ----------
function reachableTiles(u) {
  const best = new Map();
  best.set(key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null });
  const frontier = [{ x: u.x, y: u.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inB(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (!isFinite(t.cost)) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;          // cannot pass through foes
      const cost = cur.cost + t.cost;
      if (cost > u.mov) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // cannot STOP on an occupied tile
  for (const [k, v] of [...best]) {
    const occ = unitAt(v.x, v.y);
    if (occ && occ !== u) best.delete(k);
  }
  return best;
}
function pathTo(tx, ty) {
  const path = [];
  let k = key(tx, ty);
  while (k && G.reachable.has(k)) {
    const node = G.reachable.get(k);
    path.unshift({ x: node.x, y: node.y });
    k = node.prev;
  }
  return path;
}

// ---------- combat maths ----------
function rangeOf(u, fromX = u.x, fromY = u.y) {
  let maxR = u.maxR;
  if (maxR > 1 && tileChar(fromX, fromY) === 'H') maxR += 1;   // hill extends ranged reach
  return { min: u.minR, max: maxR };
}
function inRange(att, def, fromX = att.x, fromY = att.y) {
  const d = Math.abs(fromX - def.x) + Math.abs(fromY - def.y);
  const r = rangeOf(att, fromX, fromY);
  return d >= r.min && d <= r.max;
}
function forecast(att, def, opts = {}) {
  const tDef = terrainAt(def.x, def.y), tAtt = terrainAt(att.x, att.y);
  let hit = 86 + (att.spd - def.spd) * 2 + tAtt.hit - tDef.dodge;
  if (opts.special && att.id === 'finn') hit = 100;
  hit = clamp(hit, 35, 100);
  let dmg = att.atk - def.def - (opts.ignoreTerrain ? 0 : tDef.def);
  if (opts.bonus) dmg += opts.bonus;
  dmg = Math.max(1, dmg);
  const crit = opts.special && att.id === 'finn' ? 100 : att.crit;
  let counter = null;
  if (alive(def) && inRange(def, att) && !opts.noCounter) {
    const cHit = clamp(86 + (def.spd - att.spd) * 2 + tDef.hit - tAtt.dodge, 35, 100);
    counter = { hit: cHit, dmg: Math.max(1, def.atk - att.def - tAtt.def) };
  }
  return { hit, dmg, crit, counter, kill: dmg >= def.hp };
}
function strike(att, def, opts = {}) {
  const f = forecast(att, def, opts);
  const roll = rnd() * 100;
  att.flash = 0.35;
  if (roll > f.hit) {
    floater(def.x, def.y, 'MISS', '#cfd8e6', true);
    log(`${att.name} misses ${def.name} (${f.hit}%).`, '#aebdd4');
    sfx.miss();
    return 0;
  }
  const crit = rnd() * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  def.hp = Math.max(0, def.hp - dmg);
  def.flash = 0.7;
  G.shake = crit ? 7 : 4;
  floater(def.x, def.y, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd76b' : '#ff6b57', true);
  burst(def.x, def.y, crit ? '#ffd76b' : '#ff8a6b', crit ? 22 : 12);
  log(`${att.name} hits ${def.name} for ${dmg}${crit ? ' (critical!)' : ''}. ${def.name} ${def.hp}/${def.maxHp} HP.`,
    att.side === 'hero' ? '#b8e6a8' : '#ffb0a0');
  if (crit) sfx.crit(); else sfx.hit();
  if (!alive(def)) {
    floater(def.x, def.y, 'FALLEN', '#ffffff', true);
    burst(def.x, def.y, '#e8e3f5', 26);
    log(`${def.name} has fallen!`, '#ffd76b');
    if (def.side === 'foe') G.kills++;
    sfx.death();
  }
  return dmg;
}
function healUnit(healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  floater(target.x, target.y, '+' + healed + ' HP', '#7be495', true);
  burst(target.x, target.y, '#7be495', 18);
  log(`${healer.name} mends ${target.name} for ${healed} HP.`, '#a8ecc0');
  sfx.heal();
  return healed;
}

// ---------- player actions ----------
function targetsFor(u, mode) {
  if (mode === 'attack' || (mode === 'special' && !u.healer)) {
    return foesAlive().filter((f) => inRange(u, f));
  }
  if (mode === 'heal' || (mode === 'special' && u.healer)) {
    return heroesAlive().filter((h) => h.hp < h.maxHp && dist(u, h) <= 2);
  }
  return [];
}
function doMove(u, x, y) {
  u.x = x; u.y = y;
  G.moved = true;
  G.mode = 'action';
  G.cursor = { x, y };
  sfx.move();
  log(`${u.name} moves to ${terrainAt(x, y).name}.`);
}
function undoMove() {
  const u = G.current;
  if (!u || !G.moved || G.mode === 'move') return;
  u.x = G.origin.x; u.y = G.origin.y;
  G.moved = false;
  G.mode = 'move';
  G.reachable = reachableTiles(u);
  G.forecastTarget = null;
  sfx.select();
  log(`${u.name} steps back. Move undone.`, '#9fd8ff');
}
function doAttack(att, def) {
  G.mode = 'busy';
  strike(att, def);
  // counterattack if the defender survives and can reach back
  if (alive(def) && alive(att) && inRange(def, att)) {
    setTimeout(() => { if (alive(def) && alive(att)) strike(def, att); }, G.shot ? 0 : 480);
    setTimeout(endActivation, G.shot ? 0 : 980);
  } else {
    setTimeout(endActivation, G.shot ? 0 : 560);
  }
}
function doSpecial(u, target) {
  const sp = u.special;
  u.mp -= sp.mp;
  u.cd = sp.cd;
  G.mode = 'busy';
  log(`${u.name} unleashes ${sp.name}!`, '#ffd76b');
  showBanner(sp.name, u.name + ' — ' + sp.desc, '#ffb37a');
  if (u.id === 'kael') {
    strike(u, target, { bonus: 6, ignoreTerrain: true });
  } else if (u.id === 'finn') {
    strike(u, target, { bonus: 4, special: true });
  } else if (u.id === 'sera') {
    strike(u, target, { bonus: 2 });
    foesAlive().filter((f) => f !== target && dist(f, target) === 1)
      .forEach((f) => strike(u, f, { bonus: -3, noCounter: true }));
    sfx.nova();
  } else if (u.id === 'mira') {
    burst(target.x, target.y, '#ff9a3c', 40);
    sfx.nova(); G.shake = 9;
    foesAlive().filter((f) => Math.abs(f.x - target.x) <= 1 && Math.abs(f.y - target.y) <= 1)
      .forEach((f) => strike(u, f, { bonus: f === target ? 3 : -2, noCounter: true }));
  } else if (u.id === 'elowen') {
    healUnit(u, target, 18);
  }
  setTimeout(endActivation, G.shot ? 0 : 760);
}
function doHeal(u, target) {
  G.mode = 'busy';
  healUnit(u, target, 12);
  setTimeout(endActivation, G.shot ? 0 : 620);
}
function doWait() {
  const u = G.current;
  if (!u) return;
  log(`${u.name} waits, banner held high.`);
  floater(u.x, u.y, 'WAIT', '#9fd8ff');
  endActivation();
}

// ---------- enemy AI ----------
function enemyAct(u) {
  if (!alive(u) || G.current !== u || G.screen !== 'battle') return;
  const reach = reachableTiles(u);
  let best = null;
  // Score every (destination, target) pair: expected damage, kills,
  // finishing the wounded, cover, minus counter risk.
  for (const tile of reach.values()) {
    for (const hero of heroesAlive()) {
      if (!inRange(u, hero, tile.x, tile.y)) continue;
      const ghost = { ...u, x: tile.x, y: tile.y };
      const f = forecast(ghost, hero);
      let score = f.dmg * (f.hit / 100) * 2;
      if (f.kill) score += 60;
      score += (1 - hero.hp / hero.maxHp) * 14;          // hunt the wounded
      if (hero.healer) score += 6;                        // silence the cleric
      score += terrainAt(tile.x, tile.y).def * 3;         // prefer cover
      if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 0.8;
      score -= tile.cost * 0.4;
      if (!best || score > best.score) best = { score, tile, hero };
    }
  }
  if (best) {
    u.x = best.tile.x; u.y = best.tile.y;
    G.cursor = { x: u.x, y: u.y };
    sfx.move();
    const target = best.hero;
    setTimeout(() => {
      if (!alive(u) || !alive(target)) { endActivation(); return; }
      // Captains cleave when heroes crowd them.
      const adjacent = heroesAlive().filter((h) => dist(u, h) === 1);
      if (u.boss && adjacent.length >= 2 && rnd() < 0.75) {
        log(`${u.name} cleaves the whole front line!`, '#ff9a8a');
        showBanner('CLEAVE!', u.name + ' strikes every adjacent hero', '#ff8a6b');
        adjacent.forEach((h) => strike(u, h, { bonus: h === target ? 2 : -3, noCounter: h !== target }));
        G.mode = 'busy';
        setTimeout(endActivation, 820);
      } else {
        doAttack(u, target);
      }
    }, 520);
    return;
  }
  // No attack in reach: advance on the nearest hero, favouring cover.
  let dest = { x: u.x, y: u.y }, bestScore = -Infinity;
  for (const tile of reach.values()) {
    const nearest = Math.min(...heroesAlive().map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    const score = -nearest * 10 + terrainAt(tile.x, tile.y).def * 4 - tile.cost;
    if (score > bestScore) { bestScore = score; dest = tile; }
  }
  u.x = dest.x; u.y = dest.y;
  G.cursor = { x: u.x, y: u.y };
  log(`${u.name} advances through the ${terrainAt(u.x, u.y).name.toLowerCase()}.`, '#ffb0a0');
  sfx.move();
  setTimeout(endActivation, 560);
}

// ---------- input ----------
function tileFromEvent(e) {
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * (W / r.width);
  const my = (e.clientY - r.top) * (H / r.height);
  const tx = Math.floor((mx - BX) / TILE), ty = Math.floor((my - BY) / TILE);
  return { mx, my, tx, ty, onBoard: inB(tx, ty) };
}
cv.addEventListener('mousemove', (e) => {
  const p = tileFromEvent(e);
  G.hover = p.onBoard ? { x: p.tx, y: p.ty } : null;
  if (p.onBoard) G.cursor = { x: p.tx, y: p.ty };
  updateForecastHover();
});
function updateForecastHover() {
  if (G.screen !== 'battle' || !G.current || G.current.side !== 'hero') return;
  if (!['move', 'action', 'attack', 'special'].includes(G.mode)) return;
  const u = G.current;
  if (u.healer && G.mode === 'special') return;
  const hovered = G.hover && unitAt(G.hover.x, G.hover.y);
  if (hovered && hovered.side === 'foe') G.forecastTarget = hovered;
  else if (G.mode === 'attack' || G.mode === 'special') {
    const t = targetsFor(u, G.mode);
    if (t.length && (!G.forecastTarget || !alive(G.forecastTarget))) G.forecastTarget = t[0];
  }
}
cv.addEventListener('click', (e) => {
  const p = tileFromEvent(e);
  // buttons first (drawn last frame)
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (!b.disabled && p.mx >= b.x && p.mx <= b.x + b.w && p.my >= b.y && p.my <= b.y + b.h) {
      sfx.select();
      b.action();
      return;
    }
  }
  if (G.screen !== 'battle' || !p.onBoard) return;
  clickTile(p.tx, p.ty);
});
function clickTile(x, y) {
  const u = G.current;
  if (!u || u.side !== 'hero') return;
  const occ = unitAt(x, y);
  if (G.mode === 'move') {
    if (occ && occ.side === 'foe') { G.forecastTarget = occ; return; }
    if (G.reachable.has(key(x, y))) doMove(u, x, y);
    return;
  }
  if (G.mode === 'action') {
    if (occ && occ.side === 'foe' && inRange(u, occ)) { doAttack(u, occ); return; }
    if (occ && occ.side === 'foe') { G.forecastTarget = occ; return; }
    return;
  }
  if (G.mode === 'attack' && occ && occ.side === 'foe' && inRange(u, occ)) { doAttack(u, occ); return; }
  if (G.mode === 'heal' && occ && occ.side === 'hero' && targetsFor(u, 'heal').includes(occ)) { doHeal(u, occ); return; }
  if (G.mode === 'special' && occ && targetsFor(u, 'special').includes(occ)) { doSpecial(u, occ); return; }
}
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; return; }
  if (G.screen === 'title') {
    if (k === '1') startCampaign(DIFFICULTIES[0]);
    if (k === '2' || k === 'enter') startCampaign(DIFFICULTIES[1]);
    if (k === '3') startCampaign(DIFFICULTIES[2]);
    return;
  }
  if (G.screen !== 'battle') {
    if (k === 'enter' && G.screen === 'intermission') pickBlessing(BLESSINGS[0]);
    if (k === 'r' && (G.screen === 'victory' || G.screen === 'defeat')) G.screen = 'title';
    return;
  }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    e.preventDefault();
    G.cursor.x = clamp(G.cursor.x + moves[k][0], 0, COLS - 1);
    G.cursor.y = clamp(G.cursor.y + moves[k][1], 0, ROWS - 1);
    G.hover = { ...G.cursor };
    updateForecastHover();
    sfx.select();
  } else if (k === 'enter') {
    clickTile(G.cursor.x, G.cursor.y);
  } else if (k === 'escape') {
    if (['attack', 'heal', 'special'].includes(G.mode)) G.mode = 'action';
    else undoMove();
  } else if (k === ' ') {
    e.preventDefault();
    if (G.current && G.current.side === 'hero' && ['move', 'action'].includes(G.mode)) doWait();
  } else if (k === 'tab') {
    e.preventDefault();
    const u = G.current;
    if (u && u.side === 'hero') {
      const pool = ['attack', 'special', 'heal'].includes(G.mode)
        ? targetsFor(u, G.mode) : foesAlive();
      if (pool.length) {
        const cur = pool.findIndex((t) => t.x === G.cursor.x && t.y === G.cursor.y);
        const nxt = pool[(cur + 1) % pool.length];
        G.cursor = { x: nxt.x, y: nxt.y };
        G.hover = { ...G.cursor };
        if (nxt.side === 'foe') G.forecastTarget = nxt;
        sfx.select();
      }
    }
  } else if (k === 'u') undoMove();
  else if (k === 'r') { startCampaign(G.diff); }
});
function pickBlessing(b) {
  G.heroes.forEach((h) => { if (alive(h)) b.apply(h); else { h.hp = Math.ceil(h.maxHp / 2); b.apply(h); } });
  G.blessing = b;
  log('Blessing chosen: ' + b.name, '#ffd76b');
  startBattle(G.battleIdx + 1);
}

// ---------- drawing helpers ----------
function text(str, x, y, size = 16, color = '#f2e8d5', align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,12,8,0.55)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function panel(x, y, w, h, fill = 'rgba(34,24,40,0.92)', stroke = '#8a6a3a') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, x + 4, y + 4, w - 8, h - 8, 9);
  ctx.strokeStyle = 'rgba(216,178,106,0.35)'; ctx.lineWidth = 1; ctx.stroke();
}
function button(x, y, w, h, label, action, opts = {}) {
  const dis = !!opts.disabled;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (dis) { g.addColorStop(0, '#4a4250'); g.addColorStop(1, '#38313f'); }
  else if (opts.primary) { g.addColorStop(0, '#c98a2e'); g.addColorStop(1, '#9a5f18'); }
  else if (opts.danger) { g.addColorStop(0, '#a83a32'); g.addColorStop(1, '#7c2620'); }
  else { g.addColorStop(0, '#4a5a7d'); g.addColorStop(1, '#33415e'); }
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = dis ? '#5c5466' : '#e8c87a'; ctx.lineWidth = 1.8; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 17, dis ? '#9a92a6' : '#fff6e0', 'center', '700');
  G.buttons.push({ x, y, w, h, action, disabled: dis });
}
function bar(x, y, w, h, frac, color, label) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(12,8,16,0.85)'; ctx.fill();
  ctx.strokeStyle = 'rgba(232,200,122,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  if (frac > 0) {
    rr(ctx, x + 2, y + 2, Math.max(4, (w - 4) * clamp(frac, 0, 1)), h - 4, (h - 4) / 2);
    ctx.fillStyle = color; ctx.fill();
  }
  if (label) text(label, x + w / 2, y + h / 2 + 0.5, 13, '#ffffff', 'center', '700');
}
function hpColor(frac) { return frac > 0.55 ? '#57c256' : frac > 0.28 ? '#e8b13c' : '#e04a3a'; }

// ---------- battle rendering ----------
function drawBoard(time) {
  // board frame
  ctx.save();
  if (G.shake > 0.2) ctx.translate((rnd() - 0.5) * G.shake, (rnd() - 0.5) * G.shake);
  panel(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, '#2c1e33', '#a87f42');
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      drawTile(ctx, tileChar(x, y), BX + x * TILE, BY + y * TILE, TILE, x, y, time);
    }
  }
  const u = G.current;
  // move range (blue) + attack reach from any reachable tile (red tint on foes)
  if (u && u.side === 'hero' && G.mode === 'move') {
    for (const t of G.reachable.values()) {
      ctx.fillStyle = 'rgba(64,150,255,0.27)';
      ctx.fillRect(BX + t.x * TILE + 2, BY + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,210,255,0.85)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(BX + t.x * TILE + 2.5, BY + t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    for (const f of foesAlive()) {
      const reachableAttack = [...G.reachable.values()].some((t) => inRange(u, f, t.x, t.y));
      if (reachableAttack) {
        ctx.fillStyle = 'rgba(255,64,48,0.34)';
        ctx.fillRect(BX + f.x * TILE + 2, BY + f.y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = '#ff5a48'; ctx.lineWidth = 2.6;
        ctx.strokeRect(BX + f.x * TILE + 3, BY + f.y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
    // path preview to hovered tile
    if (G.hover && G.reachable.has(key(G.hover.x, G.hover.y))) {
      const path = pathTo(G.hover.x, G.hover.y);
      ctx.fillStyle = '#fff3c4';
      path.forEach((p, i) => {
        if (i === 0) return;
        ctx.beginPath();
        ctx.arc(BX + p.x * TILE + TILE / 2, BY + p.y * TILE + TILE / 2, i === path.length - 1 ? 7 : 4.5, 0, 7);
        ctx.fill();
        ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 1.6; ctx.stroke();
      });
    }
  }
  // targeting ranges
  if (u && u.side === 'hero' && ['action', 'attack', 'special', 'heal'].includes(G.mode)) {
    const mode = G.mode === 'action' ? 'attack' : G.mode;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - u.x) + Math.abs(y - u.y);
      const r = rangeOf(u);
      const inR = mode === 'heal' || (mode === 'special' && u.healer)
        ? d <= 2 : d >= r.min && d <= r.max;
      if (inR) {
        ctx.fillStyle = mode === 'heal' || (mode === 'special' && u.healer)
          ? 'rgba(90,230,140,0.24)' : 'rgba(255,64,48,0.21)';
        ctx.fillRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
    for (const t of targetsFor(u, mode)) {
      const pulse = 3 + Math.sin(time / 180) * 1.4;
      ctx.strokeStyle = t.side === 'foe' ? '#ffcf4d' : '#7be495';
      ctx.lineWidth = pulse;
      ctx.strokeRect(BX + t.x * TILE + 4, BY + t.y * TILE + 4, TILE - 8, TILE - 8);
    }
  }
  // cursor
  if (G.screen === 'battle') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    const cx = BX + G.cursor.x * TILE, cy = BY + G.cursor.y * TILE, L = 15;
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * TILE + dx * 3, cy + sy * TILE + dy * (3 + L));
      ctx.lineTo(cx + sx * TILE + dx * 3, cy + sy * TILE + dy * 3);
      ctx.lineTo(cx + sx * TILE + dx * (3 + L), cy + sy * TILE + dy * 3);
      ctx.stroke();
    }
  }
  // units, back row first
  const sorted = G.units.filter(alive).sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const cx = BX + unit.x * TILE + TILE / 2;
    const baseY = BY + unit.y * TILE + TILE - 7;
    const isCurrent = unit === G.current && G.screen === 'battle';
    if (isCurrent) {
      const pulse = 0.55 + Math.sin(time / 220) * 0.25;
      ctx.fillStyle = `rgba(255,215,107,${pulse * 0.4})`;
      ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 30, 11, 0, 0, 7); ctx.fill();
      // bouncing marker
      const my = BY + unit.y * TILE - 6 + Math.sin(time / 200) * 3;
      ctx.fillStyle = unit.side === 'hero' ? '#ffd76b' : '#ff6b57';
      ctx.beginPath();
      ctx.moveTo(cx - 9, my); ctx.lineTo(cx + 9, my); ctx.lineTo(cx, my + 12);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5c3a10'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    const bob = G.shot ? 0 : Math.sin(time / 420 + unit.x * 1.7 + unit.y) * 1.6;
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - 0.03);
    drawUnit(ctx, unit, cx, baseY, unit.boss ? 1.14 : 0.98,
      { acted: unit.acted && !isCurrent, bob, flash: unit.flash });
    // name + HP above head
    const label = unit.boss ? '★ ' + unit.name.split(' ').pop() : unit.name;
    ctx.font = '700 13px Georgia, serif';
    const tw = ctx.measureText(label).width + 12;
    rr(ctx, cx - tw / 2, BY + unit.y * TILE + 2, tw, 17, 8);
    ctx.fillStyle = unit.side === 'hero' ? 'rgba(24,52,84,0.88)' : 'rgba(84,24,24,0.88)';
    ctx.fill();
    ctx.strokeStyle = unit.boss ? '#ffd76b' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = unit.boss ? 1.8 : 1; ctx.stroke();
    text(label, cx, BY + unit.y * TILE + 11, 13, '#ffffff', 'center', '700');
    bar(cx - 24, BY + unit.y * TILE + TILE - 6, 48, 7, unit.hp / unit.maxHp, hpColor(unit.hp / unit.maxHp));
  }
  ctx.restore();
}

function drawTopBar() {
  panel(12, 10, W - 24, 58, 'rgba(30,20,38,0.95)', '#a87f42');
  text('⚑ BANNER OF THE EMBER VALE', 28, 39, 24, '#ffd76b', 'left', '800');
  const b = BATTLES[G.battleIdx];
  text(b.title, 452, 30, 18, '#f2e8d5', 'left', '700');
  text('Objective: ' + b.objective, 452, 52, 15, '#ffb37a');
  text('ROUND ' + G.round, 1012, 30, 19, '#9fd8ff', 'center', '800');
  const phase = G.current && G.current.side === 'foe' ? 'ENEMY PHASE' : 'HERO PHASE';
  text(G.screen === 'battle' ? phase : G.screen.toUpperCase(), 1012, 52, 14,
    phase === 'ENEMY PHASE' ? '#ff9a8a' : '#a8ecc0', 'center', '700');
  button(1112, 20, 66, 38, muted ? '♪̸ M' : '♪ M', () => { muted = !muted; }, { size: 15 });
  button(1186, 20, 66, 38, '↺ Menu', () => { G.screen = 'title'; }, { size: 15 });
}

function drawTurnRibbon() {
  const y = 662;
  panel(12, y, COLS * TILE + 20, 50, 'rgba(30,20,38,0.95)', '#a87f42');
  text('TURN ORDER', 26, y + 25, 15, '#ffd76b', 'left', '800');
  const upcoming = G.order.slice(G.turnPtr).filter(alive);
  const done = G.order.slice(0, G.turnPtr).filter(alive);
  const seq = [...upcoming, ...done].slice(0, 11);
  seq.forEach((u, i) => {
    const x = 122 + i * 52;
    const isNow = i === 0 && G.screen === 'battle';
    rr(ctx, x, y + 5, 48, 40, 9);
    ctx.fillStyle = isNow ? '#c98a2e' : u.side === 'hero' ? '#2c4a6e' : '#6e2c2c';
    ctx.fill();
    ctx.strokeStyle = isNow ? '#ffe9a8' : u.color; ctx.lineWidth = isNow ? 3 : 1.8; ctx.stroke();
    drawUnit(ctx, u, x + 24, y + 42, 0.5, {});
    text(u.name.split(' ').pop().slice(0, 7), x + 24, y + 12, 10.5, '#ffffff', 'center', '700');
    if (isNow) text('▶', x + 7, y + 12, 11, '#5c3a10', 'center', '800');
  });
  text('Foes ' + foesAlive().length + ' · Heroes ' + heroesAlive().length + '/5',
    12 + COLS * TILE + 8, y + 25, 13.5, '#cbbfa5', 'right', '700');
}

function drawSidePanel(time) {
  panel(PX, BY - 10, PW, ROWS * TILE + 20, 'rgba(30,20,38,0.95)', '#a87f42');
  const focus = (G.hover && unitAt(G.hover.x, G.hover.y)) || G.current;
  if (!focus) return;
  drawPortrait(ctx, focus, PX + 16, BY + 4, 104, 118);
  const tx = PX + 134;
  text(focus.name, tx, BY + 22, 25, focus.side === 'hero' ? '#a8d8ff' : '#ffb0a0', 'left', '800');
  text(`${focus.cls} · Lv ${focus.level}${focus.boss ? ' · ★ CAPTAIN' : ''}`, tx, BY + 46, 15, '#ffd76b', 'left', '700');
  bar(tx, BY + 58, PW - 150, 19, focus.hp / focus.maxHp, hpColor(focus.hp / focus.maxHp),
    `HP ${focus.hp} / ${focus.maxHp}`);
  if (focus.side === 'hero') {
    bar(tx, BY + 82, PW - 150, 17, focus.mp / focus.maxMp, '#5a8ae8', `MP ${focus.mp} / ${focus.maxMp}`);
  } else {
    text('Defeat the captain to win the battle!', tx, BY + 90, 14.5, '#ffb37a');
  }
  const stats = `ATK ${focus.atk}   DEF ${focus.def}   MOV ${focus.mov}   SPD ${focus.spd}   RNG ${focus.minR}–${focus.maxR}   CRIT ${focus.crit}%`;
  text(stats, PX + 16, BY + 140, 16.5, '#f2e8d5', 'left', '700');
  const terr = terrainAt(focus.x, focus.y);
  text(`Standing on ${terr.name}: +${terr.def} defence, ${terr.dodge}% dodge${terr.hit ? ', +' + terr.hit + '% hit' : ''}`,
    PX + 16, BY + 162, 14.5, '#b8e6a8');
  if (focus.side === 'hero' && focus.special) {
    text(`Special: ${focus.special.name} · ${focus.special.mp} MP · ${focus.cd ? 'cooldown ' + focus.cd : 'ready'}`,
      PX + 16, BY + 182, 14, '#e8c8ff', 'left', '700');
  }
  drawForecast();
  drawActions();
  // log
  const ly = BY + 448;
  text('BATTLE LOG', PX + 16, ly, 14, '#ffd76b', 'left', '800');
  G.log.slice(-4).forEach((entry, i) => {
    text(entry.msg.length > 62 ? entry.msg.slice(0, 61) + '…' : entry.msg,
      PX + 16, ly + 20 + i * 18, 13.5, entry.color);
  });
  // party HP strip — the whole banner at a glance
  const py = BY + 528;
  G.heroes.forEach((h, i) => {
    const x = PX + 14 + i * ((PW - 28) / 5);
    const w = (PW - 28) / 5 - 6;
    rr(ctx, x, py, w, 38, 8);
    ctx.fillStyle = h === G.current ? 'rgba(201,138,46,0.5)' : 'rgba(20,14,28,0.9)';
    ctx.fill();
    ctx.strokeStyle = h.color; ctx.lineWidth = 1.6; ctx.stroke();
    text(h.name, x + w / 2, py + 11, 12.5, alive(h) ? '#ffffff' : '#8a8296', 'center', '700');
    bar(x + 5, py + 20, w - 10, 12, h.hp / h.maxHp, hpColor(h.hp / h.maxHp), `${h.hp}/${h.maxHp}`);
  });
  text('Arrows/WASD · Enter · Tab target · Space wait · Esc undo · M mute',
    PX + 16, BY + ROWS * TILE - 2, 12.5, '#9a8fae');
}

function drawForecast() {
  const u = G.current, t = G.forecastTarget;
  const y = BY + 198;
  panel(PX + 14, y, PW - 28, 96, 'rgba(20,14,28,0.95)', '#c98a2e');
  if (!u || u.side !== 'hero' || !t || !alive(t)) {
    text('⚔ COMBAT FORECAST', PX + 28, y + 22, 16, '#ffd76b', 'left', '800');
    text(u && u.side === 'hero'
      ? 'Hover or Tab to a foe to preview the fight.'
      : 'The enemy is moving… hold the banner!',
      PX + 28, y + 52, 15, '#cbbfa5');
    text('Forest +2 DEF · Ruins +2 DEF · Hill +10% hit, +1 range',
      PX + 28, y + 76, 13.5, '#9fd8ff');
    return;
  }
  const special = G.mode === 'special';
  const f = forecast(u, t, special && u.id === 'kael' ? { bonus: 6, ignoreTerrain: true }
    : special && u.id === 'finn' ? { bonus: 4, special: true }
    : special ? { bonus: 2 } : {});
  const inR = inRange(u, t);
  text(`⚔ ${u.name} → ${t.name}${special ? ' · ' + u.special.name : ''}`,
    PX + 28, y + 20, 17, '#ffd76b', 'left', '800');
  text(`HIT ${f.hit}%`, PX + 28, y + 48, 21, '#a8ecc0', 'left', '800');
  text(`DMG ${f.dmg}${f.kill ? '  ★ LETHAL' : ''}`, PX + 150, y + 48, 21,
    f.kill ? '#ffd76b' : '#ffb37a', 'left', '800');
  text(`CRIT ${f.crit}%`, PX + 300, y + 48, 18, '#e8c8ff', 'left', '800');
  text(f.counter
    ? `Counter: ${t.name} hits back ${f.counter.hit}% for ${f.counter.dmg} dmg`
    : 'No counterattack — safe shot!',
    PX + 28, y + 74, 15, f.counter ? '#ffb0a0' : '#a8ecc0');
  if (!inR) text('(move into range first — blue tiles)', PX + PW - 28, y + 20, 13, '#9fd8ff', 'right');
}

function drawActions() {
  const u = G.current;
  const y = BY + 306, bw = (PW - 42) / 2;
  if (!u || G.screen !== 'battle') return;
  if (u.side === 'foe') {
    panel(PX + 14, y, PW - 28, 62, 'rgba(70,26,26,0.92)', '#c0392b');
    text('☠ ENEMY PHASE', PX + PW / 2, y + 22, 20, '#ffb0a0', 'center', '800');
    text(u.name + ' is acting…', PX + PW / 2, y + 46, 15, '#f2e8d5', 'center');
    panel(PX + 14, y + 74, PW - 28, 56, 'rgba(20,14,28,0.95)', '#8a6a3a');
    text(u.boss ? '⚠ Captains CLEAVE every adjacent hero!' : 'Foes hunt your wounded and use cover.',
      PX + PW / 2, y + 94, 15.5, '#ffb37a', 'center', '700');
    text('Forest and ruins blunt their blows. Hold on!',
      PX + PW / 2, y + 116, 14, '#cbbfa5', 'center');
    return;
  }
  const atkTargets = targetsFor(u, 'attack');
  const healTargets = u.healer ? targetsFor(u, 'heal') : [];
  const sp = u.special;
  const spReady = u.mp >= sp.mp && u.cd === 0 && targetsFor(u, 'special').length > 0;
  const hint = {
    move: `▶ ${u.name}: click a BLUE tile to move (red = foes you can reach)`,
    action: `▶ ${u.name}: choose an action, or click a foe in range`,
    attack: `▶ Choose a target in the red zone (Tab cycles)`,
    heal: `▶ Choose a wounded ally to mend (+12 HP)`,
    special: `▶ ${sp.name}: choose a target`,
    busy: '…',
  }[G.mode] || '';
  text(hint, PX + 16, y + 2, 15, '#ffe9a8', 'left', '700');
  button(PX + 14, y + 18, bw, 46,
    `⚔ Attack${atkTargets.length ? ' (' + atkTargets.length + ')' : ''}`,
    () => { G.mode = 'attack'; updateForecastHover(); },
    { danger: true, disabled: G.mode === 'move' || !atkTargets.length, size: 17 });
  button(PX + 28 + bw, y + 18, bw, 46,
    `✦ ${sp.name}`,
    () => { G.mode = 'special'; updateForecastHover(); },
    { primary: true, disabled: G.mode === 'move' || !spReady, size: 15.5 });
  text(`${sp.mp} MP · ${u.cd ? 'cooldown ' + u.cd : 'ready'}`,
    PX + 28 + bw + bw / 2, y + 74, 12, '#cbbfa5', 'center', '700');
  const canWait = ['move', 'action', 'attack', 'heal', 'special'].includes(G.mode);
  if (u.healer) {
    const tw = (PW - 56) / 3;
    button(PX + 14, y + 84, tw, 44, `✚ Heal${healTargets.length ? ' (' + healTargets.length + ')' : ''}`,
      () => { G.mode = 'heal'; }, { disabled: G.mode === 'move' || !healTargets.length, size: 16 });
    button(PX + 28 + tw, y + 84, tw, 44, '⟲ Undo', undoMove,
      { disabled: !G.moved || G.mode === 'move', size: 16 });
    button(PX + 42 + tw * 2, y + 84, tw, 44, '⚑ Wait', doWait,
      { disabled: !canWait, size: 16 });
  } else {
    button(PX + 14, y + 84, bw, 44, '⟲ Undo move', undoMove,
      { disabled: !G.moved || G.mode === 'move', size: 16 });
    button(PX + 28 + bw, y + 84, bw, 44, '⚑ Wait / End turn', doWait,
      { disabled: !canWait, size: 16 });
  }
}

function drawFx(time) {
  G.particles = G.particles.filter((p) => time - p.t0 < p.life);
  for (const p of G.particles) {
    const t = (time - p.t0) / 1000;
    ctx.globalAlpha = 1 - (time - p.t0) / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * t, p.y + p.vy * t + 190 * t * t, p.r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter((f) => time - f.t0 < 1500);
  for (const f of G.floaters) {
    const age = (time - f.t0) / 1500;
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    text(f.text, f.x, f.y - age * 46, f.big ? 27 : 18, f.color, 'center', '800');
  }
  ctx.globalAlpha = 1;
  if (G.banner && time - G.banner.t0 < 2100) {
    const age = (time - G.banner.t0) / 2100;
    const alpha = age < 0.15 ? age / 0.15 : age > 0.8 ? (1 - age) / 0.2 : 1;
    ctx.globalAlpha = alpha;
    panel(190, 96, 560, 92, 'rgba(24,16,32,0.92)', '#c98a2e');
    text(G.banner.text, 470, 130, 32, G.banner.color, 'center', '800');
    text(G.banner.sub, 470, 164, 17, '#f2e8d5', 'center', '700');
    ctx.globalAlpha = 1;
  }
}

// ---------- full screens ----------
function backdrop(time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2c1c3e'); g.addColorStop(0.55, '#40284a'); g.addColorStop(1, '#1d1226');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // ember motes
  for (let i = 0; i < 46; i++) {
    const x = (hash(i, 7) * W + time / (26 + hash(i, 8) * 30)) % W;
    const y = (hash(i, 9) * H - time / (60 + hash(i, 10) * 60)) % H;
    ctx.fillStyle = `rgba(255,${150 + Math.floor(hash(i, 11) * 70)},70,${0.25 + hash(i, 12) * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y < 0 ? y + H : y, 1.4 + hash(i, 13) * 2.2, 0, 7); ctx.fill();
  }
  // distant ridge
  ctx.fillStyle = 'rgba(24,14,34,0.85)';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, H - 60 - hash(x, 3) * 110);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function drawTitle(time) {
  backdrop(time);
  text('⚑', W / 2, 108, 64, '#ffd76b', 'center', '800');
  text('BANNER OF THE EMBER VALE', W / 2, 172, 56, '#ffd76b', 'center', '800');
  text('A turn-based tactics campaign in three battles', W / 2, 214, 22, '#f2e8d5', 'center', '700');
  text('Lead five heroes against the Ash Company. Terrain is armour, the turn order is law,',
    W / 2, 248, 17.5, '#cbbfa5', 'center');
  text('and every battle is won by bringing down its captain.',
    W / 2, 272, 17.5, '#cbbfa5', 'center');
  // hero lineup
  const party = G.heroes.length ? G.heroes : freshHeroes();
  party.forEach((h, i) => {
    const x = 190 + i * 185;
    drawPortrait(ctx, h, x, 306, 150, 168);
    text(h.name, x + 75, 494, 20, '#ffffff', 'center', '800');
    text(h.cls, x + 75, 516, 15, '#ffd76b', 'center', '700');
  });
  DIFFICULTIES.forEach((d, i) => {
    const x = 300 + i * 240;
    button(x, 548, 210, 58, `${i + 1} · ${d.name}`, () => startCampaign(d),
      { primary: d.id === 'normal', size: 20 });
    text(d.desc, x + 105, 624, 13.5, '#cbbfa5', 'center');
  });
  text('Mouse or keyboard: arrows/WASD + Enter · Tab target · Space wait · Esc undo · M mute',
    W / 2, 668, 15, '#9a8fae', 'center');
  text('Blue = move range · Red = attack range · Forecast before every strike · Captains cleave!',
    W / 2, 692, 15, '#ffb37a', 'center', '700');
}
function drawIntermission() {
  backdrop(performance.now());
  const won = BATTLES[G.battleIdx];
  text('★ VICTORY ★', W / 2, 74, 48, '#ffd76b', 'center', '800');
  text(`${won.title} — won in round ${G.lastWin ? G.lastWin.round : G.round}, ` +
       `${G.lastWin ? G.lastWin.standing : heroesAlive().length}/5 heroes standing, ${G.kills} foes felled so far`,
    W / 2, 118, 19, '#f2e8d5', 'center', '700');
  text('The party levels up! Choose one blessing for the road ahead:',
    W / 2, 150, 18, '#ffb37a', 'center', '700');
  // party ledger
  G.heroes.forEach((h, i) => {
    const x = 120 + i * 212;
    drawPortrait(ctx, h, x, 182, 178, 190);
    text(`${h.name} · Lv ${h.level}`, x + 89, 392, 19, '#ffffff', 'center', '800');
    text(h.cls, x + 89, 414, 14.5, '#ffd76b', 'center', '700');
    bar(x + 14, 428, 150, 18, h.hp / h.maxHp, hpColor(h.hp / h.maxHp), `HP ${h.hp}/${h.maxHp}`);
    text(`ATK ${h.atk} · MOV ${h.mov} · SPD ${h.spd}`, x + 89, 462, 14, '#cbbfa5', 'center', '700');
  });
  BLESSINGS.forEach((b, i) => {
    const x = 190 + i * 310;
    panel(x, 500, 280, 132, 'rgba(34,24,44,0.95)', '#c98a2e');
    text(b.icon, x + 140, 534, 34, '#ffd76b', 'center', '800');
    text(b.name, x + 140, 568, 21, '#ffffff', 'center', '800');
    text(b.desc, x + 140, 596, 14, '#cbbfa5', 'center');
    text('Click to choose', x + 140, 618, 13, '#9fd8ff', 'center', '700');
    G.buttons.push({ x, y: 500, w: 280, h: 132, action: () => pickBlessing(b), disabled: false });
  });
  text(`Next: ${BATTLES[G.battleIdx + 1].title} — ${BATTLES[G.battleIdx + 1].intro}`,
    W / 2, 668, 16, '#9fd8ff', 'center', '700');
}
function drawEnd(won) {
  backdrop(performance.now());
  text(won ? '⚑ THE VALE IS FREE ⚑' : '☠ THE BANNER FALLS ☠', W / 2, 150, 52,
    won ? '#ffd76b' : '#ff8a6b', 'center', '800');
  text(won
    ? 'Warlord Cindervane is defeated. Emberwood blooms again, and the road home is open.'
    : 'The Ash Company keeps the Vale… this time. Regroup and try another road.',
    W / 2, 206, 19, '#f2e8d5', 'center', '700');
  text(`Campaign ledger — difficulty ${G.diff.name} · foes felled ${G.kills} · activations ${G.turnsTaken} · heroes standing ${heroesAlive().length}/5`,
    W / 2, 244, 17, '#cbbfa5', 'center');
  G.heroes.forEach((h, i) => {
    const x = 190 + i * 185;
    drawPortrait(ctx, h, x, 290, 150, 168);
    text(`${h.name} · Lv ${h.level}`, x + 75, 478, 18, '#ffffff', 'center', '800');
    bar(x + 12, 492, 126, 17, h.hp / h.maxHp, hpColor(h.hp / h.maxHp), `HP ${h.hp}/${h.maxHp}`);
  });
  button(W / 2 - 260, 556, 240, 58, '↺ Play again', () => startCampaign(G.diff), { primary: true, size: 20 });
  button(W / 2 + 20, 556, 240, 58, '⚑ Title screen', () => { G.screen = 'title'; }, { size: 20 });
}

// ---------- staged screenshot scenes (?shot=1..4) ----------
function stageShot(n) {
  G.shot = n;
  seedRng(960 + n);
  G.diff = DIFFICULTIES[1];
  G.heroes = freshHeroes();
  if (n === 4) {
    G.kills = 7; G.turnsTaken = 31;
    startBattle(0);
    G.heroes.forEach((h, i) => {
      h.level = 2;
      h.hp = [30, 21, 25, 27, 19][i];
    });
    G.lastWin = { battle: 0, round: 5, standing: 5 };
    G.screen = 'intermission';
    return;
  }
  startBattle(1); // Ruins of the Ember Court — richest terrain
  const [kael, sera, mira, elowen, finn] = G.heroes;
  const captain = G.foes.find((f) => f.boss);
  const brute = G.foes.find((f) => f.kind === 'brute');
  G.round = 3;
  G.kills = 2;
  // mid-battle positions (all on legal tiles, nobody overlapping)
  Object.assign(kael, { x: 6, y: 4, hp: 27, level: 2 });
  Object.assign(sera, { x: 4, y: 2, hp: 22, level: 2 });
  Object.assign(mira, { x: 3, y: 5, hp: 25, level: 2 });
  Object.assign(elowen, { x: 4, y: 5, hp: 29, level: 2 });
  Object.assign(finn, { x: 6, y: 6, hp: 18, level: 2 });
  Object.assign(brute, { x: 7, y: 4, hp: 24 });
  Object.assign(captain, { x: 8, y: 4, hp: 41 });
  G.foes.filter((f) => f.kind === 'spear').forEach((f, i) => Object.assign(f, i ? { x: 7, y: 5, hp: 19 } : { x: 7, y: 3, hp: 26 }));
  G.foes.filter((f) => f.kind === 'hexer').forEach((f, i) => Object.assign(f, i ? { x: 9, y: 5 } : { x: 9, y: 3, hp: 15 }));
  G.foes.filter((f) => f.kind === 'archer').forEach((f, i) => Object.assign(f, i ? { x: 10, y: 6 } : { x: 10, y: 2 }));
  // rebuild initiative so the ribbon matches the staged actor
  G.order = G.units.filter(alive).sort((a, b) => b.spd - a.spd);
  G.log = [];
  if (n === 1) {
    setCurrent(kael, 'move');
    G.reachable = reachableTiles(kael);
    G.hover = { x: 4, y: 3 };
    G.cursor = { x: brute.x, y: brute.y };
    G.forecastTarget = brute;
    log('Finn darts through the ruins. Sera takes the high stones.', '#b8e6a8');
    log('Captain Morvain holds the court with 7 ash-company foes.', '#ffb0a0');
    log('Kael to move — blue tiles are his move range.', '#9fd8ff');
    showBanner('', '');
    G.banner = null;
  } else if (n === 2) {
    Object.assign(sera, { x: 6, y: 3, hp: 22 });
    Object.assign(kael, { x: 6, y: 4, hp: 24 });
    setCurrent(sera, 'special');
    G.moved = true;
    G.origin = { x: 4, y: 2 };
    G.cursor = { x: captain.x, y: captain.y };
    G.hover = { x: captain.x, y: captain.y };
    G.forecastTarget = captain;
    log('Sera climbs the ruins — Ember Volley is ready!', '#e8c8ff');
    log('Volley splashes every foe beside Captain Morvain.', '#ffd76b');
    G.banner = null;
  } else if (n === 3) {
    Object.assign(kael, { x: 7, y: 4, hp: 13 });
    Object.assign(brute, { x: 8, y: 5, hp: 24 });
    Object.assign(captain, { x: 8, y: 4, hp: 38 });
    Object.assign(elowen, { x: 5, y: 5, hp: 29 });
    Object.assign(finn, { x: 6, y: 5, hp: 24 });
    setCurrent(captain, 'enemy');
    G.cursor = { x: kael.x, y: kael.y };
    G.hover = { x: captain.x, y: captain.y };
    log('Elowen mends Finn for 12 HP. The banner holds!', '#a8ecc0');
    log('Captain Morvain hits Kael for 14. Kael 13/36 HP.', '#ffb0a0');
    log('Enemy phase — protect the wounded lancer!', '#ff9a8a');
    floater(kael.x, kael.y, '-14', '#ff6b57', true);
    floater(finn.x, finn.y, '+12 HP', '#7be495', true);
    burst(finn.x, finn.y, '#7be495', 20);
    burst(kael.x, kael.y, '#ff8a6b', 16);
    kael.flash = 0.55;
    showBanner('ENEMY PHASE', 'Captain Morvain strikes — Kael is wounded!');
  }
  G.screen = 'battle';
}
function setCurrent(u, mode) {
  G.current = u;
  G.mode = mode;
  G.turnPtr = Math.max(0, G.order.indexOf(u));
  G.order.forEach((o, i) => { o.acted = i < G.turnPtr; });
  u.acted = false;
}

// ---------- main loop / boot ----------
function draw(time) {
  G.buttons = [];
  if (G.shake > 0.2) G.shake *= 0.82; else G.shake = 0;
  if (G.screen === 'title') { drawTitle(time); return; }
  if (G.screen === 'intermission') { drawIntermission(); return; }
  if (G.screen === 'victory') { drawEnd(true); return; }
  if (G.screen === 'defeat') { drawEnd(false); return; }
  backdrop(time);
  drawTopBar();
  drawBoard(time);
  drawSidePanel(time);
  drawTurnRibbon();
  drawFx(time);
}
function frame(now) {
  draw(G.shot ? 1200 : now);
  requestAnimationFrame(frame);
}
const params = new URLSearchParams(location.search);
seedRng(parseInt(params.get('seed') || '20261213', 10));
G.heroes = freshHeroes();
const shot = parseInt(params.get('shot') || '0', 10);
if (shot >= 1 && shot <= 4) stageShot(shot);
// Debug/testing hook (also handy for curious players in the console).
window.__emberVale = { G, startCampaign, startBattle, reachableTiles, forecast, targetsFor, clickTile, doWait, DIFFICULTIES };
requestAnimationFrame(frame);
