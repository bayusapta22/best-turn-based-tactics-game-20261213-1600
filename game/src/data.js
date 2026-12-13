// Banner of the Ember Vale — static game data: terrain, classes, battles.
// Everything here is plain data; main.js owns the rules that read it.

export const COLS = 11;
export const ROWS = 8;

// Terrain legend for the ASCII maps below.
// cost: movement points to enter (Infinity = impassable)
// def: damage soaked by a defender standing here
// dodge: hit-chance penalty for attackers shooting into this tile
// hit: hit-chance bonus for a unit attacking FROM this tile
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, dodge: 0, hit: 0 },
  '=': { name: 'Old Road', cost: 1, def: 0, dodge: 0, hit: 0 },
  F: { name: 'Emberwood', cost: 2, def: 2, dodge: 15, hit: 0 },
  H: { name: 'High Hill', cost: 2, def: 1, dodge: 5, hit: 10 },
  U: { name: 'Sunken Ruins', cost: 1, def: 2, dodge: 10, hit: 0 },
  B: { name: 'Stone Bridge', cost: 1, def: 0, dodge: 0, hit: 0 },
  R: { name: 'Vale River', cost: Infinity, def: 0, dodge: 0, hit: 0 },
  '~': { name: 'Ashen Ford', cost: 3, def: 0, dodge: 0, hit: 0 },
};

// The five heroes. `special` is the MP ability; `weapon` drives the drawn gear.
export const HEROES = [
  { id: 'kael', name: 'Kael', cls: 'Lancer', weapon: 'lance', color: '#e8b13c', trim: '#8a5a14',
    hp: 36, mp: 10, atk: 12, def: 6, mov: 5, spd: 9, minR: 1, maxR: 1, crit: 10,
    special: { name: 'Piercing Charge', mp: 4, cd: 2, desc: '+6 dmg, ignores terrain defence' },
    blurb: 'Banner-lord of the Vale. Holds the line.' },
  { id: 'sera', name: 'Sera', cls: 'Archer', weapon: 'bow', color: '#4fae62', trim: '#1f5c33',
    hp: 27, mp: 10, atk: 11, def: 3, mov: 5, spd: 12, minR: 2, maxR: 3, crit: 15,
    special: { name: 'Ember Volley', mp: 5, cd: 3, desc: 'Hits target and every foe beside it' },
    blurb: 'Never misses twice. Hills are her friends.' },
  { id: 'mira', name: 'Mira', cls: 'Pyromancer', weapon: 'staff', color: '#c84b8a', trim: '#6e1f49',
    hp: 25, mp: 16, atk: 14, def: 2, mov: 4, spd: 8, minR: 1, maxR: 2, crit: 10,
    special: { name: 'Ember Nova', mp: 6, cd: 3, desc: 'Blast: full dmg to a 3x3 area' },
    blurb: 'The Vale’s last ember-witch.' },
  { id: 'elowen', name: 'Elowen', cls: 'Cleric', weapon: 'mace', color: '#e8e3d5', trim: '#b08a2e',
    hp: 29, mp: 16, atk: 8, def: 4, mov: 5, spd: 10, minR: 1, maxR: 2, crit: 5, healer: true,
    special: { name: 'Radiant Mend', mp: 5, cd: 2, desc: 'Heal an ally for 18 HP' },
    blurb: 'Keeps the banner standing. Heal: 12 HP.' },
  { id: 'finn', name: 'Finn', cls: 'Rogue', weapon: 'dagger', color: '#3f7fbf', trim: '#1c3f63',
    hp: 30, mp: 10, atk: 11, def: 3, mov: 6, spd: 14, minR: 1, maxR: 1, crit: 30,
    special: { name: 'Shadow Strike', mp: 4, cd: 2, desc: 'Guaranteed critical, +4 dmg' },
    blurb: 'First in the turn order, last to be seen.' },
];

// Enemy archetypes. Captains are the objective in every battle.
export const FOES = {
  spear:  { cls: 'Ash Spearman', weapon: 'lance', color: '#8a4a3a', trim: '#4a241c',
            hp: 26, mp: 0, atk: 10, def: 4, mov: 4, spd: 7, minR: 1, maxR: 1, crit: 5 },
  brute:  { cls: 'Cinder Brute', weapon: 'axe', color: '#6e3a5c', trim: '#38182c',
            hp: 38, mp: 0, atk: 13, def: 3, mov: 4, spd: 5, minR: 1, maxR: 1, crit: 10 },
  archer: { cls: 'Ash Archer', weapon: 'bow', color: '#5c6e3a', trim: '#2e381c',
            hp: 22, mp: 0, atk: 10, def: 2, mov: 4, spd: 9, minR: 2, maxR: 3, crit: 10 },
  hexer:  { cls: 'Hexer', weapon: 'staff', color: '#4a3a7a', trim: '#241a44',
            hp: 21, mp: 0, atk: 12, def: 2, mov: 4, spd: 8, minR: 1, maxR: 2, crit: 5 },
  captain:{ cls: 'Captain', weapon: 'sword', color: '#b02a2a', trim: '#5c1010',
            hp: 52, mp: 0, atk: 14, def: 6, mov: 5, spd: 10, minR: 1, maxR: 1, crit: 15, boss: true },
};

const foe = (kind, name, x, y) => ({ kind, name, x, y });

// Three battles. Heroes always deploy on the west edge (listed per battle),
// foes hold the east. Objective every time: defeat the captain.
export const BATTLES = [
  {
    title: 'Battle I — The Ford of Ashes',
    objective: 'Defeat Captain Varg at the ford',
    intro: 'Ash-company raiders hold the river crossing. Break them, and the Vale road is ours.',
    map: [
      '..F....R.F.',
      '.F..H..R...',
      '....F..B.F.',
      '==..====B==',
      '.H...F.R...',
      '...U...R.H.',
      '.F...F.R...',
      '..H....R.F.',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 4], [1, 1]],
    foes: [
      foe('spear', 'Pell', 7, 2), foe('spear', 'Dorn', 7, 5),
      foe('archer', 'Wisp', 9, 1), foe('archer', 'Hale', 9, 6),
      foe('brute', 'Ghor', 8, 4), foe('hexer', 'Sable', 9, 3),
      foe('captain', 'Captain Varg', 9, 4),
    ],
  },
  {
    title: 'Battle II — Ruins of the Ember Court',
    objective: 'Defeat Captain Morvain in the ruins',
    intro: 'The old court is a fortress of broken pillars. Morvain waits on the high stones.',
    map: [
      '.F..U...F..',
      '..U..H..U..',
      'F...UU...F.',
      '.H.U....U..',
      '====..====H',
      '..U..F..U..',
      '.F..U.H..F.',
      '..H...U..F.',
    ],
    heroes: [[1, 4], [0, 3], [0, 6], [1, 5], [1, 2]],
    foes: [
      foe('spear', 'Rook', 7, 3), foe('spear', 'Bram', 7, 5),
      foe('brute', 'Ossa', 8, 4), foe('archer', 'Fen', 10, 2),
      foe('archer', 'Lark', 10, 6), foe('hexer', 'Vesper', 9, 3),
      foe('hexer', 'Noct', 9, 5), foe('captain', 'Captain Morvain', 9, 4),
    ],
  },
  {
    title: 'Battle III — Bannerfall Ridge',
    objective: 'Defeat Warlord Cindervane — end the war',
    intro: 'Cindervane’s whole company holds the ridge. Win here and the Ember Vale is free.',
    map: [
      '..F.H..F.H.',
      '.H...R...F.',
      '..F..R.H...',
      '=====B==.H.',
      '.U...R...U.',
      '...H.R.F...',
      '.F...R..H..',
      '..H..R..F..',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 4], [1, 6]],
    foes: [
      foe('spear', 'Pell the Younger', 7, 2), foe('spear', 'Dorn', 7, 5),
      foe('brute', 'Ghor', 8, 3), foe('brute', 'Magra', 8, 5),
      foe('archer', 'Wisp', 10, 1), foe('archer', 'Hale', 10, 6),
      foe('hexer', 'Sable', 9, 2), foe('hexer', 'Vesper', 9, 5),
      foe('captain', 'Warlord Cindervane', 9, 3),
    ],
  },
];

export const DIFFICULTIES = [
  { id: 'story', name: 'Story', hpMul: 0.8, atkMul: 0.8, desc: 'A gentle tale. Foes hit softer.' },
  { id: 'normal', name: 'Normal', hpMul: 1, atkMul: 1, desc: 'The intended campaign.' },
  { id: 'hard', name: 'Hard', hpMul: 1.25, atkMul: 1.2, desc: 'Captains earn their scars.' },
];

// Intermission blessings: pick one after each won battle.
export const BLESSINGS = [
  { id: 'vigor', name: 'Banner of Vigor', icon: '♥', desc: 'Every hero: +6 max HP and heal 50%.',
    apply: (h) => { h.maxHp += 6; h.hp = Math.min(h.maxHp, h.hp + Math.ceil(h.maxHp / 2)); } },
  { id: 'edge', name: 'Ember Edge', icon: '⚔', desc: 'Every hero: +2 attack, +5 crit.',
    apply: (h) => { h.atk += 2; h.crit += 5; } },
  { id: 'stride', name: 'Windstride', icon: '➤', desc: 'Every hero: +1 move, +2 speed, +4 MP.',
    apply: (h) => { h.mov += 1; h.spd += 2; h.maxMp += 4; h.mp = h.maxMp; } },
];
