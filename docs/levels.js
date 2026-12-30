import { Heart, shortest, turns } from './heart.js';

// a lumpy closed shape: a circle pushed in and out by a few slow waves
export function lump(cx, cy, rx, ry, waves = []) {
  return Array.from({ length: 120 }, (_, i) => {
    const a = i / 120 * 2 * Math.PI, r = 1 + waves.reduce((s, [n, size, at]) => s + size * Math.cos(n * a + at), 0);
    return [cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a)];
  });
}
const W = 220, H = 150;

// join: the two things a single burn has to connect. 'edge' is the outside of the sheet.
export const HEARTS = [
  { name: 'One hole', w: W, h: H, outline: lump(110, 75, 92, 62, [[2, .05, 1], [3, .05, 2.2]]), pacer: { x: 172, y: 52 },
    holes: [{ x: 92, y: 88, rx: 17, ry: 14, tilt: .3 }], loops: [{ hole: 0, turn: 1 }], join: [0, 'edge'],
    ask: 'The wave is chasing its own tail around the hole. Drag across the muscle to burn a line. You get one.' },
  { name: 'The wrong neighbor', w: W, h: H, outline: lump(110, 75, 94, 63, [[2, .04, 2.6], [3, .06, .6]]), pacer: { x: 36, y: 60 },
    holes: [{ x: 112, y: 72, rx: 16, ry: 14 }, { x: 150, y: 71, rx: 9, ry: 11, tilt: .5 }], loops: [{ hole: 0, turn: -1 }], join: [0, 'edge'],
    ask: 'Now there are two holes, and they’re close together. It would be a very short burn.' },
  { name: 'A free ride', w: W, h: H, outline: lump(110, 75, 95, 63, [[2, .06, 0], [5, .02, 1]]), pacer: { x: 180, y: 62 },
    holes: [{ x: 98, y: 66, rx: 17, ry: 13, tilt: -.2 }, { x: 82, y: 108, rx: 19, ry: 9, tilt: .25 }], loops: [{ hole: 0, turn: 1 }], join: [0, 'edge'],
    ask: 'Dead tissue is already dead. Crossing it costs you nothing.' },
  { name: 'Two at once', w: W, h: H, outline: lump(110, 75, 98, 61, [[2, .05, 0], [4, .025, 1.4]]), pacer: { x: 110, y: 32 },
    holes: [{ x: 70, y: 78, rx: 14, ry: 14 }, { x: 148, y: 78, rx: 14, ry: 13 }], loops: [{ hole: 0, turn: 1 }, { hole: 1, turn: -1, from: Math.PI }], join: [0, 1],
    ask: 'Two loops, turning opposite ways, like a pair of gears. Still one burn.' },
  { name: 'Which two?', w: W, h: H, outline: lump(110, 75, 98, 63, [[3, .04, .3], [2, .04, 2]]), pacer: { x: 190, y: 74 },
    holes: [{ x: 62, y: 60, rx: 13, ry: 14 }, { x: 108, y: 104, rx: 13, ry: 9, tilt: .1 }, { x: 146, y: 56, rx: 14, ry: 12 }], loops: [{ hole: 0, turn: -1 }, { hole: 2, turn: 1, from: Math.PI }], join: [0, 2],
    ask: 'Three holes. Watch which ones the wave really goes around before you touch anything.' },
  { name: 'The long way', w: W, h: H, outline: lump(110, 75, 101, 60, [[2, .07, 0]]), pacer: { x: 112, y: 74 },
    holes: [{ x: 44, y: 98, rx: 13, ry: 11, tilt: .5 }, { x: 178, y: 96, rx: 13, ry: 11, tilt: -.5 }], loops: [{ hole: 0, turn: 1 }, { hole: 1, turn: -1, from: Math.PI }], join: [0, 1],
    ask: 'They’re far apart this time. The straight line works. It isn’t the shortest.' },
];

const dice = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Make up a heart, then check it by running it: the loop has to last on its own, and the shortest burn has to stop it.
export function invent(seed) {
  for (let k = 0; k < 60; k++) {
    const r = dice(seed * 1000 + k), between = (a, b) => a + r() * (b - a);
    const level = { name: 'Heart ' + seed, w: W, h: H, outline: lump(110, 75, between(90, 99), between(56, 64), [[2, between(0, .06), between(0, 6)], [3, between(0, .05), between(0, 6)]]), pacer: { x: 110, y: 75 }, holes: [], loops: [] };
    const want = 1 + Math.floor(r() * 3);
    for (let t = 0; t < 80 && level.holes.length < want; t++) {
      const hole = { x: between(45, 175), y: between(45, 105), rx: between(9, 18), ry: between(9, 15), tilt: between(-.8, .8) };
      if (level.holes.every(o => Math.hypot(o.x - hole.x, o.y - hole.y) > Math.max(o.rx, o.ry) + Math.max(hole.rx, hole.ry) + 14)) level.holes.push(hole);
    }
    const big = level.holes.map((h, i) => [h.rx * h.ry, i]).sort((a, b) => b[0] - a[0]).map(x => x[1]), way = r() < .5 ? 1 : -1;
    const pair = level.holes.length > 1 && r() < .6;
    level.loops = [{ hole: big[0], turn: way }]; if (pair) level.loops.push({ hole: big[1], turn: -way, from: Math.PI });
    level.join = pair ? [big[0], big[1]] : [big[0], 'edge'];
    const spot = place(level, r); if (!spot) continue; level.pacer = spot;
    level.ask = pair ? 'Two loops. One burn.' : level.holes.length > 1 ? 'Watch it first. Only one of these holes matters.' : 'One loop. One burn.';
    if (works(level)) return level;
  }
  return HEARTS[seed % HEARTS.length];
}
function place(level, r) {
  const heart = Heart.from(level);
  for (let t = 0; t < 200; t++) {
    const x = Math.floor(20 + r() * 180), y = Math.floor(15 + r() * 120); let ok = true;
    for (let dy = -9; dy <= 9 && ok; dy += 3) for (let dx = -9; dx <= 9; dx += 3) if (heart.dead[heart.at(x + dx, y + dy)]) { ok = false; break; }
    if (ok) return { x, y };
  }
  return null;
}
export function works(level) {
  const heart = Heart.from(level); heart.chase(level.loops);
  for (let i = 0; i < 500; i++) heart.step();
  if (heart.quiet() || level.loops.some(l => turns(heart, l.hole) === 0)) return false;
  heart.burn(shortest(heart, ...level.join).path);
  for (let i = 0; i < 500 && !heart.quiet(); i++) heart.step();
  return heart.quiet();
}
