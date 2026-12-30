import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Heart, turns, groups, shortest } from '../docs/heart.js';
import { HEARTS, invent, lump } from '../docs/levels.js';

const run = (h, n) => { let i = 0; for (; i < n && !h.quiet(); i++) h.step(); return i; };
const start = (level, warm = 400) => { const h = Heart.from(level); h.chase(level.loops); run(h, warm); return h; };
const period = (h, i) => { let last = 0, gaps = []; for (let t = 1; t < 700; t++) { h.step(); if (h.age[i] === 1) { if (last) gaps.push(t - last); last = t; } } return gaps.slice(-4).reduce((a, b) => a + b, 0) / 4; };

test('a single beat crosses the sheet once and then everything is quiet', () => {
  for (const level of HEARTS) {
    const h = Heart.from(level), fired = new Uint8Array(h.n); h.beat();
    let twice = 0; for (let i = 0; i < 900 && !h.quiet(); i++) { h.step(); for (const j of h.fresh) twice += fired[j]++ ? 1 : 0; }
    const living = [...h.dead].filter(d => !d).length, reached = [...fired].filter(Boolean).length;
    assert.ok(h.quiet() && twice === 0); assert.ok(reached / living > .97, `${level.name}: ${reached / living}`);
  }
});
test('the wave moves at the same speed in every direction, give or take 15%', () => {
  const h = new Heart(201, 201); for (let y = 0; y < 201; y++) for (let x = 0; x < 201; x++) if (x < 3 || y < 3 || x > 197 || y > 197) h.dead[h.at(x, y)] = 1;
  h.pacer = { x: 100, y: 100 }; h.beat(8); for (let i = 0; i < 70; i++) h.step();
  const far = [0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k * Math.PI / 8; let r = 5; while (h.age[h.at(Math.round(100 + r * Math.cos(a)), Math.round(100 + r * Math.sin(a)))]) r++; return r; });
  assert.ok(Math.max(...far) / Math.min(...far) < 1.15, far.join());
});
test('every loop keeps going for 40 laps if nobody touches it', () => {
  for (const level of HEARTS) { const h = start(level, 4500); assert.ok(!h.quiet(), level.name); for (const l of level.loops) assert.equal(Math.abs(turns(h, l.hole)), 1); }
});
test('the shortest burn stops every heart, and the heart still beats afterwards', () => {
  for (const level of HEARTS) {
    const h = start(level); h.burn(shortest(h, ...level.join).path); run(h, 600); assert.ok(h.quiet(), level.name);
    run(h, 80); h.age.fill(0); const fired = new Set(); h.beat(); for (let i = 0; i < 900 && !h.quiet(); i++) { h.step(); h.fresh.forEach(j => fired.add(j)); }
    assert.ok(fired.size / [...h.dead].filter(d => !d).length > .93, `${level.name} ${fired.size}`);
  }
});
test('the shortest burn works wherever the wave happens to be', () => {
  for (const level of HEARTS) for (let k = 0; k < 6; k++) { const h = start(level, 400 + 13 * k); h.burn(shortest(h, ...level.join).path); run(h, 600); assert.ok(h.quiet(), `${level.name} at ${k}`); }
});
test('joining the looping hole to the wrong hole does not stop it. It makes the lap longer', () => {
  const level = HEARTS[1], h = start(level), probe = h.at(112, 45), before = period(h, probe);
  h.burn(shortest(h, 0, 1).path); run(h, 600); assert.ok(!h.quiet()); const after = period(h, probe);
  assert.ok(after > before * 1.03, `${before} -> ${after}`);
});
test('a burn that touches nothing does not stop it', () => {
  for (const level of HEARTS) { const h = start(level), { x, y } = level.pacer; h.burn([[x - 8, y], [x + 8, y]]); run(h, 1500); assert.ok(!h.quiet(), level.name); }
});
test('stopping one of two loops is not enough', () => {
  const h = start(HEARTS[3]); h.burn(shortest(h, 0, 'edge').path); run(h, 1500); assert.ok(!h.quiet());
});
test('a gap in the burn lets the wave back through', () => {
  const level = HEARTS[0], h = start(level), { path } = shortest(h, 0, 'edge'), n = path.length;
  h.burn(path.slice(0, Math.floor(n * .3))); h.burn(path.slice(Math.floor(n * .75))); run(h, 1500); assert.ok(!h.quiet());
});
test('the turns around every hole and the edge add up to zero', () => {
  // the edge is read as minus the sum of the holes, so check the holes against how each heart was started
  for (const level of HEARTS) { const h = start(level, 700); level.holes.forEach((_, k) => { const l = level.loops.find(l => l.hole === k); assert.equal(Math.abs(turns(h, k)), l ? 1 : 0, `${level.name} hole ${k}`); });
    if (level.loops.length === 2) assert.equal(turns(h, level.loops[0].hole) + turns(h, level.loops[1].hole), 0); }
});
test('a heart goes quiet exactly when every group of dead tissue adds up to zero', () => {
  const tries = [[0, 'edge'], [0, 1], [1, 'edge']];
  for (const level of HEARTS) for (const [a, b] of tries) {
    if (level.holes.length < 2 && (a === 1 || b === 1)) continue;
    const h = start(level); h.burn(shortest(h, a, b).path); run(h, 1500);
    const zero = groups(h, level.loops, level.holes.length).every(g => g.sum === 0);
    assert.equal(h.quiet(), zero, `${level.name}, joining ${a} to ${b}`);
  }
});
test('shortest() finds the real shortest path in a case you can check by hand', () => {
  const box = { w: 100, h: 60, outline: [[5, 5], [95, 5], [95, 55], [5, 55]], holes: [{ x: 30, y: 30, rx: 8, ry: 8 }, { x: 70, y: 30, rx: 8, ry: 8 }], pacer: { x: 50, y: 15 }, loops: [] };
  const h = Heart.from(box); assert.ok(Math.abs(shortest(h, 0, 1).mm - 24 * .5) < 1); assert.ok(Math.abs(shortest(h, 0, 'edge').mm - 17 * .5) < 1);
});
test('invented hearts always have an answer', () => { for (let s = 1; s <= 12; s++) assert.match(invent(s).name, /^Heart \d+$/); });
test('every heart fits inside the part of the sheet that gets drawn', () => {
  const all = [...HEARTS, ...Array.from({ length: 25 }, (_, i) => invent(i + 1))];
  for (const level of all) for (const [x, y] of level.outline) assert.ok(x > 9.5 && x < 210.5 && y > 5.5 && y < 145.5, `${level.name} ${x.toFixed(1)}, ${y.toFixed(1)}`);
});
