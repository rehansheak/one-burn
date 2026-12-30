import { Heart, groups, shortest, FIRE, REST, MM } from './heart.js';
import { HEARTS, invent } from './levels.js';

const $ = id => document.getElementById(id), view = $('heart'), pen = view.getContext('2d'), strip = $('trace'), ink = strip.getContext('2d');
const MS = 2.4;                 // one step of the model, in made-up milliseconds, so the first loop runs near a real one
const PACE = Math.round(800 / MS); // the natural beat: 75 a minute
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const BOX = { x: 9, y: 5, w: 202, h: 141 }; // the part of the grid worth looking at
let level, heart, fibres, probe, lead, hist = [], stroke = null, burned = null, used = 0, phase = 'loop', since = 0, wait = 0, lap = 0, lastFire = 0, fast = 0, heard, best = null, showBest = false, counting = false, now = 0, scale = 1;
const done = new Set(JSON.parse(read('done') || '[]'));
function read(k) { try { return localStorage.getItem('one-burn-' + k); } catch { return null; } }
function keep(k, v) { try { localStorage.setItem('one-burn-' + k, v); } catch { /* private window */ } }

// ---- drawing the muscle as pen strokes. They run around the holes, the way real fibres do ----
function weave() {
  const { w, h, dead, n } = heart, d = new Float32Array(n).fill(1e3);
  for (let i = 0; i < n; i++) if (dead[i]) d[i] = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; d[i] = Math.min(d[i], d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + 1.41, d[i - w + 1] + 1.41); }
  for (let y = h - 2; y; y--) for (let x = w - 2; x; x--) { const i = y * w + x; d[i] = Math.min(d[i], d[i + 1] + 1, d[i + w] + 1, d[i + w + 1] + 1.41, d[i + w - 1] + 1.41); }
  fibres = []; let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  for (let y = 3; y < h - 3; y += 1.55) for (let x = 3 + (y / 1.55 % 2) * 1.1; x < w - 3; x += 2.3) {
    const X = x + (rnd() - .5) * 1.1, Y = y + (rnd() - .5) * .7, i = Math.floor(Y) * w + Math.floor(X); if (dead[i]) continue;
    let gx = 0, gy = 0; for (let s = 1; s <= 3; s++) { const a = Math.floor(X), b = Math.floor(Y); if (a > s && a < w - s - 1 && b > s && b < h - s - 1) { gx += d[i + s] - d[i - s]; gy += d[i + s * w] - d[i - s * w]; } }
    const a = Math.atan2(gx, -gy) + (rnd() - .5) * .5 + (Math.abs(gx) + Math.abs(gy) < 2 ? .5 : 0), L = 1.5 + rnd() * 1.1;
    fibres.push([X - Math.cos(a) * L, Y - Math.sin(a) * L, X + Math.cos(a) * L, Y + Math.sin(a) * L, i]);
  }
}
const SHADES = [['#c9a196', .42], ['#120e0d', 1.5], ['#3a1f1b', 1.15], ['#6b3a31', .92], ['#925c50', .75], ['#ab7c70', .62], ['#bd9287', .5]];
const shade = age => !age ? 0 : age <= FIRE ? 1 : 2 + Math.min(4, Math.floor((age - FIRE - 1) / REST * 5));
function draw() {
  const W = view.width, s = scale; pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, W, view.height); pen.setTransform(s, 0, 0, s, -BOX.x * s, -BOX.y * s);
  // the sheet itself, laid on the chart paper
  pen.lineJoin = pen.lineCap = 'round'; pen.beginPath(); level.outline.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y)); pen.closePath();
  pen.fillStyle = '#fdf6f2'; pen.fill(); pen.lineWidth = 1.1; pen.strokeStyle = '#1d1a18'; pen.stroke();
  const rows = SHADES.map(() => []); for (const f of fibres) if (!heart.dead[f[4]]) rows[shade(heart.age[f[4]])].push(f);
  for (const k of [0, 6, 5, 4, 3, 2, 1]) { pen.strokeStyle = SHADES[k][0]; pen.lineWidth = SHADES[k][1]; pen.beginPath(); for (const [a, b, c, d] of rows[k]) { pen.moveTo(a, b); pen.lineTo(c, d); } pen.stroke(); }
  for (const o of level.holes) { pen.beginPath(); pen.ellipse(o.x, o.y, o.rx, o.ry, o.tilt || 0, 0, 7); pen.fillStyle = '#fcf0ea'; pen.fill(); pen.lineWidth = 1; pen.strokeStyle = '#1d1a18'; pen.stroke(); pen.beginPath(); pen.ellipse(o.x, o.y, o.rx - 2.2, o.ry - 2.2, o.tilt || 0, .4, 5.2); pen.lineWidth = .4; pen.stroke(); }
  pen.beginPath(); pen.arc(level.pacer.x, level.pacer.y, 1.7, 0, 7); pen.fillStyle = '#1d1a18'; pen.fill();
  if (showBest && best) { pen.setLineDash([2.4, 2.6]); path(best.path); pen.strokeStyle = '#1b4fa8'; pen.lineWidth = 1.5; pen.stroke(); pen.setLineDash([]); }
  const line = stroke || burned; if (line) scorch(line, !!stroke);
  if (counting) tally();
}
function path(p) { pen.beginPath(); p.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y)); }
function scorch(line, live) {
  if (live) { path(line); pen.lineWidth = 1; pen.strokeStyle = '#b4481c'; pen.stroke(); return; }
  path(line); pen.lineWidth = 5; pen.strokeStyle = '#b4481c33'; pen.stroke(); let q = 0;
  for (let k = 1; k < line.length; k++) { const [a, b] = line[k - 1], [c, d] = line[k], L = Math.hypot(c - a, d - b); for (; q < L; q += 2.4) { const x = a + (c - a) * q / L, y = b + (d - b) * q / L; pen.beginPath(); pen.arc(x, y, 1.9, 0, 7); pen.fillStyle = '#b4481c'; pen.fill(); pen.beginPath(); pen.arc(x, y, .9, 0, 7); pen.fillStyle = '#3a1509'; pen.fill(); } q -= L; }
}
function tally() {
  pen.textAlign = 'center'; pen.textBaseline = 'middle';
  const write = (t, x, y, size) => { pen.font = `700 ${size}px Plex, Arial`; pen.lineWidth = 3; pen.strokeStyle = '#fcf0ea'; const s = t > 0 ? '+1' : t < 0 ? '−1' : '0'; pen.strokeText(s, x, y); pen.fillStyle = '#1b4fa8'; pen.fillText(s, x, y); };
  const [ex, ey] = level.outline.reduce((a, b) => b[0] + b[1] < a[0] + a[1] ? b : a), still = phase !== 'loop' && phase !== 'watch';
  for (const g of groups(heart, level.loops, level.holes.length)) {
    const spots = g.edge ? [[ex - 3, ey - 4]] : [g.holes.map(k => level.holes[k]).reduce((m, o) => [m[0] + o.x / g.holes.length, m[1] + o.y / g.holes.length], [0, 0])];
    write(still ? 0 : g.sum, ...spots[0], 12);
  }
}

// ---- the trace. Two pretend electrodes, one at each end, and the difference between them ----
function wire() { lead = new Float32Array(heart.n); for (let y = 0; y < heart.h; y++) for (let x = 0; x < heart.w; x++) lead[y * heart.w + x] = 260 / (400 + (x - 8) ** 2 + (y - 10) ** 2) - 260 / (400 + (x - 212) ** 2 + (y - 130) ** 2); }
let slow = 0;
function sample() { let v = 0; for (const i of heart.lit) v += lead[i]; slow += (v - slow) * .02; hist.push(v - slow); if (hist.length > 1400) hist.shift(); }
function write() {
  const W = strip.width, H = strip.height, k = devicePixelRatio || 1, end = $('rate').getBoundingClientRect().left * k - 14 * k; ink.clearRect(0, 0, W, H);
  ink.beginPath(); const px = 1.1 * k; for (let i = 0; i < hist.length; i++) { const x = end - (hist.length - 1 - i) * px; if (x < -5) continue; const y = H * .5 - hist[i] * H * .0165; i && x > -4 ? ink.lineTo(x, y) : ink.moveTo(x, y); }
  ink.lineWidth = 2 * k; ink.lineJoin = 'round'; ink.strokeStyle = '#1d1a18'; ink.stroke();
}

// ---- the story of one heart ----
function open(next) {
  level = next; heart = Heart.from(level); weave(); wire(); heart.chase(level.loops); probe = heart.at(level.pacer.x, level.pacer.y);
  best = shortest(heart, ...level.join); stroke = burned = null; used = 0; phase = 'loop'; since = wait = lap = fast = lastFire = 0; slow = 0; hist = []; showBest = false; heard = null;
  for (let i = 0; i < 260; i++) { tick(); }
  $('ask').textContent = level.ask; say(''); $('next').hidden = true; $('best').disabled = true; view.classList.remove('spent'); picks(); fit();
}
function tick() {
  heart.step(); now++; sample();
  if (heart.age[probe] === 1) { if (lastFire && now - lastFire > FIRE + REST) { lap = now - lastFire; if (phase === 'loop' && !burned) fast = lap; } lastFire = now; }
  if (phase === 'watch') {
    since++;
    if (heart.quiet()) { phase = 'hush'; wait = 0; lap = 0; }
    else if (since === 340) verdict(false);
  } else if (phase === 'hush') { if (++wait === 110) { phase = 'beat'; wait = 0; heard = new Uint8Array(heart.n); heart.age.fill(0); heart.beat(); } }
  else if (phase === 'beat') {
    if (heard) for (const i of heart.fresh) heard[i] = 1;
    if (++wait === PACE) { wait = 0; lap = PACE; if (heard) { verdict(true); heard = null; } heart.beat(); }
  }
}
function verdict(quiet) {
  const mm = Math.round(used), par = Math.round(best.mm); $('best').disabled = false;
  if (!quiet) {
    phase = 'loop'; const slower = fast && lap > fast * 1.03 ? Math.round((lap / fast - 1) * 100) : 0;
    const why = used < 1 ? 'That burn only touched dead tissue.' : slower ? `Still going, just ${slower}% slower. You made the thing it circles bigger, so the lap got longer.` : 'Still going. The wave found a way around your burn.';
    say(why, level.loops.length > 1 ? 'Real hearts do this too: burn one loop and the other keeps the race alive.' : slower ? 'A burn only stops the wave if it joins the right two things.' : 'A burn in the middle of the muscle is only something new to go around.'); return;
  }
  const all = [...heart.dead].filter(d => !d).length, got = heard.reduce((a, b) => a + b, 0) / all;
  if (got < .9) { say(`It’s quiet, but ${Math.round((1 - got) * 100)}% of the muscle never hears the beat now. You cut it off.`, 'Try a burn that leaves a way through.'); return; }
  const over = used - best.mm;
  say(over < 2.5 ? `Stopped with ${mm} mm. That’s about as short as it gets.` : `Stopped. You burned ${mm} mm, and ${par} would have done it.`, over < 2.5 ? 'The dot is the natural pacemaker, back in charge at 75 a minute.' : 'Every millimetre is muscle that won’t squeeze again, so shorter is better.');
  const k = HEARTS.indexOf(level); if (k >= 0) { done.add(k); keep('done', JSON.stringify([...done])); } $('next').hidden = false; picks();
}
function say(a, b = '') { const p = $('said'); p.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; p.append(s); } }
function picks() {
  const nav = $('picks'); nav.textContent = '';
  [...HEARTS.map((l, i) => [l.name, () => open(l), l === level, done.has(i)]), ['Make up a new one', fresh, !HEARTS.includes(level), false]].forEach(([t, f, on, ok]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; b.setAttribute('aria-current', on); if (ok) b.className = 'done'; nav.append(b); });
}
function fresh() { say('Growing a heart and checking that it can be fixed…'); setTimeout(() => open(invent(1 + Math.floor(Math.random() * 9999))), 30); }

// ---- your hand ----
const spot = e => { const r = view.getBoundingClientRect(), s = r.width / BOX.w; return [(e.clientX - r.left) / s + BOX.x, (e.clientY - r.top) / s + BOX.y]; };
view.onpointerdown = e => { if (burned || phase !== 'loop') return; view.setPointerCapture(e.pointerId); stroke = [spot(e)]; };
view.onpointermove = e => { if (!stroke) return; const p = spot(e), q = stroke[stroke.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1) stroke.push(p); };
view.onpointerup = view.onpointercancel = e => {
  if (!stroke) return; const line = stroke; stroke = null;
  if (e.type === 'pointercancel' || line.length < 3) return; // a tap isn't a burn
  burned = line; used = heart.burn(line); phase = 'watch'; since = 0; view.classList.add('spent'); say('Burned. Watch…');
};
$('again').onclick = () => open(level);
$('count').onclick = () => { counting = !counting; $('count').textContent = counting ? 'Hide the turns' : 'Count the turns'; };
$('best').onclick = () => { showBest = !showBest; };
$('next').onclick = () => { const k = HEARTS.indexOf(level); k >= 0 && k < HEARTS.length - 1 ? open(HEARTS[k + 1]) : fresh(); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); };

function fit() {
  const k = Math.min(2, devicePixelRatio || 1), r = view.getBoundingClientRect(); view.width = Math.round(r.width * k); view.height = Math.round(view.width * BOX.h / BOX.w); scale = view.width / BOX.w;
  strip.width = Math.round(strip.clientWidth * (devicePixelRatio || 1)); strip.height = Math.round(strip.clientHeight * (devicePixelRatio || 1));
}
addEventListener('resize', fit);
let before = 0, owed = 0;
function frame(t) {
  const dt = Math.min(50, t - before); before = t; owed += dt * (calm.matches ? .03 : .062); // about 60 steps a second, whatever the screen does
  while (owed >= 1) { owed--; tick(); }
  draw(); write(); $('rate').firstChild.textContent = lap ? Math.round(60000 / (lap * MS)) : phase === 'hush' ? '0' : $('rate').firstChild.textContent;
  requestAnimationFrame(frame);
}
open(HEARTS[0]); document.fonts?.ready.then(fit); requestAnimationFrame(frame);
