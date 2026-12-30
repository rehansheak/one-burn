// A sheet of heart muscle, one small square at a time.
// Every square is READY, FIRING or RESTING. A ready square fires when enough of its neighbours are firing.
// That's the whole model. The idea goes back to Moe, Rheinboldt and Abildskov in 1964.

export const FIRE = 5;         // steps a square stays lit
export const REST = 46;        // steps it then ignores everybody
export const NEEDED = 7;       // firing neighbours it takes to set a square off
export const MM = 0.5;         // one square is half a millimetre of heart
export const OUT = 1, HOLE = 2, BURN = 3; // three ways for a square to be dead. 0 is living muscle

const REACH = [];
for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++)
  if ((dx || dy) && dx * dx + dy * dy <= 9) REACH.push([dx, dy]);

export class Heart {
  constructor(w, h) {
    this.w = w; this.h = h; this.n = w * h;
    this.dead = new Uint8Array(this.n);
    this.age = new Uint8Array(this.n);     // 0 ready, 1..FIRE firing, then resting until FIRE+REST
    this.heard = new Uint8Array(this.n);   // how many firing neighbours, counted fresh each step
    this.island = new Int16Array(this.n);  // which hole a dead square belongs to, -1 for none
    this.island.fill(-1);
    this.lit = []; this.steps = 0; this.fresh = [];
    this.reach = REACH.map(([dx, dy]) => dy * w + dx);
  }
  at(x, y) { return y * this.w + x; }

  // Anything within 3 squares of the border is always dead, so neighbours never wrap round the edge.
  static from(level) {
    const heart = new Heart(level.w, level.h);
    for (let y = 0; y < heart.h; y++) for (let x = 0; x < heart.w; x++) {
      const i = heart.at(x, y), rim = x < 3 || y < 3 || x >= heart.w - 3 || y >= heart.h - 3;
      if (rim || !inside(level.outline, x + .5, y + .5)) { heart.dead[i] = OUT; continue; }
      level.holes.forEach((hole, k) => { if (inHole(hole, x + .5, y + .5)) { heart.dead[i] = HOLE; heart.island[i] = k; } });
    }
    heart.pacer = level.pacer;
    return heart;
  }

  step() {
    const { dead, age, heard, reach } = this, last = FIRE + REST;
    for (const i of this.lit) for (const d of reach) heard[i + d]++;
    const next = [], fresh = [], seen = this.lit;
    // only squares near a firing one can change from ready, so look nowhere else
    for (const i of seen) for (const d of reach) {
      const j = i + d;
      if (heard[j] >= NEEDED && !dead[j] && age[j] === 0) { age[j] = 255; fresh.push(j); }
      heard[j] = 0;
    }
    for (let i = 0; i < this.n; i++) if (age[i] && age[i] !== 255) age[i] = age[i] >= last ? 0 : age[i] + 1;
    for (const i of seen) if (age[i] && age[i] <= FIRE) next.push(i);
    for (const i of fresh) { age[i] = 1; next.push(i); }
    this.lit = next; this.fresh = fresh; this.steps++;
    return fresh.length;
  }

  // the natural pacemaker: a small patch that fires on its own
  beat(r = 4) {
    const { x, y } = this.pacer; let any = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const i = this.at(x + dx, y + dy);
      if (dx * dx + dy * dy <= r * r && !this.dead[i] && !this.age[i]) { this.age[i] = 1; this.lit.push(i); any++; }
    }
    return any;
  }

  // Start a wave that is already chasing its own tail around a hole. turn = 1 or -1.
  // Squares just behind the front are resting, so it can only run one way.
  chase(loops, gap = 0) {
    const holes = loops.map(l => ({ ...l, c: this.middle(l.hole) }));
    for (let y = 3; y < this.h - 3; y++) for (let x = 3; x < this.w - 3; x++) {
      const i = this.at(x, y); if (this.dead[i]) continue;
      let best = null, d = 1e9;
      for (const l of holes) { const q = Math.hypot(x - l.c.x, y - l.c.y) - l.c.r; if (q < d) { d = q; best = l; } }
      let a = Math.atan2(y - best.c.y, x - best.c.x) - (best.from || 0);
      a = ((a * -best.turn) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const behind = a * (best.c.r + 6) + gap;
      this.age[i] = behind < FIRE + REST ? 1 + Math.floor(behind) : 0;
    }
    this.lit = []; for (let i = 0; i < this.n; i++) if (this.age[i] && this.age[i] <= FIRE) this.lit.push(i);
  }
  middle(k) {
    let n = 0, sx = 0, sy = 0;
    for (let i = 0; i < this.n; i++) if (this.island[i] === k) { n++; sx += i % this.w; sy += Math.floor(i / this.w); }
    return { x: sx / n, y: sy / n, r: Math.sqrt(n / Math.PI) };
  }

  // Burn a line through these points. Returns how many millimetres of living muscle it crossed.
  burn(points, r = 1.5) {
    let living = 0;
    const kill = (x, y) => {
      for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
        if (xx < 0 || yy < 0 || xx >= this.w || yy >= this.h) continue;
        const i = this.at(xx, yy);
        if (!this.dead[i] && Math.hypot(xx + .5 - x, yy + .5 - y) <= r) { this.dead[i] = BURN; this.age[i] = 0; }
      }
    };
    const before = this.dead.slice(), alive = (x, y) => { const i = this.at(Math.floor(x), Math.floor(y)); return x >= 0 && y >= 0 && x < this.w && y < this.h && !before[i]; };
    for (let k = 0; k < points.length; k++) {
      const [x0, y0] = points[Math.max(0, k - 1)], [x1, y1] = points[k], L = Math.hypot(x1 - x0, y1 - y0), m = Math.max(1, Math.ceil(L * 2));
      for (let s = 0; s <= m; s++) { const x = x0 + (x1 - x0) * s / m, y = y0 + (y1 - y0) * s / m; if (s && alive(x, y)) living += L / m; kill(x, y); }
    }
    this.lit = this.lit.filter(i => !this.dead[i]);
    return living * MM;
  }
  quiet() { return this.lit.length === 0; }
}

// How many times a wave is going round each hole, read straight off the squares, the way you'd read a clock.
// Walk once around the rim of the hole and add up how the timing changes. One full lap is +1 or -1.
export function turns(heart, k, pad = 4) {
  const { w, h, dead, age, island } = heart, cycle = FIRE + REST;
  const seen = new Uint8Array(heart.n), ring = [], body = [];
  for (let i = 0; i < heart.n; i++) if (island[i] === k) { body.push(i); seen[i] = 1; }
  if (!body.length) return 0;
  const c = heart.middle(k);
  let edge = body;
  for (let p = 0; p < pad; p++) { const next = []; for (const i of edge) for (const d of [1, -1, w, -w]) { const j = i + d; if (!seen[j]) { seen[j] = 1; next.push(j); } } edge = next; }
  for (const i of edge) if (!dead[i]) ring.push([Math.atan2(Math.floor(i / w) - c.y, i % w - c.x), age[i]]);
  ring.sort((a, b) => a[0] - b[0]);
  // the front is the one place where "just fired" sits next to "ready"
  let up = 0, down = 0;
  for (let q = 0; q < ring.length; q++) {
    const a = ring[q][1], b = ring[(q + 1) % ring.length][1];
    if (a === 0 && b > 0 && b <= FIRE) up++;
    if (b === 0 && a > 0 && a <= FIRE) down++;
  }
  return Math.sign(up - down) * Math.min(1, Math.abs(up - down));
}

// After a burn, some dead patches are joined. Group them, and add up the turns each hole started with.
// Laps can't appear or vanish while the wave is running, so a group's number is just the sum of its parts.
export function groups(heart, loops, holes) {
  const { w, dead, island, n } = heart, tag = new Int32Array(n), found = []; let id = 0;
  for (let s = 0; s < n; s++) {
    if (!dead[s] || tag[s]) continue;
    const g = { holes: new Set(), edge: false }, todo = [s]; tag[s] = ++id;
    while (todo.length) {
      const i = todo.pop(); if (dead[i] === OUT) g.edge = true; if (island[i] >= 0) g.holes.add(island[i]);
      for (const d of [1, -1, w, -w]) { const j = i + d; if (j >= 0 && j < n && dead[j] && !tag[j]) { tag[j] = id; todo.push(j); } }
    }
    if (g.edge || g.holes.size) found.push(g);
  }
  const start = Array.from({ length: holes }, (_, k) => loops.find(l => l.hole === k)?.turn || 0), edge = -start.reduce((a, b) => a + b, 0);
  return found.map(g => ({ holes: [...g.holes], edge: g.edge, sum: [...g.holes].reduce((a, k) => a + start[k], g.edge ? edge : 0) }));
}

// The shortest burn that joins two things. Dead squares are free to cross, because there's nothing left to burn.
// `goal` is a hole number, or 'edge'. This is Dijkstra's shortest path with a bucket queue.
export function shortest(heart, from, goal) {
  const { w, dead, island, n } = heart, far = new Float64Array(n).fill(1e9), back = new Int32Array(n).fill(-1);
  const heap = [], put = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k) { const p = k - 1 >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const take = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let k = 0; for (;;) { let a = 2 * k + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[k][0] <= heap[a][0]) break; [heap[a], heap[k]] = [heap[k], heap[a]]; k = a; } } return top; };
  for (let i = 0; i < n; i++) if (island[i] === from) { far[i] = 0; put(0, i); }
  const moves = []; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) === 1 || Math.abs(dx * dy) === 1 || Math.abs(dx * dy) === 2) moves.push([dx, dy, Math.hypot(dx, dy)]);
  while (heap.length) {
    const [c, i] = take(); if (c > far[i]) continue;
    if (goal === 'edge' ? dead[i] === OUT : island[i] === goal) {
      const path = []; for (let j = i; j >= 0; j = back[j]) path.unshift([j % w + .5, Math.floor(j / w) + .5]);
      return { mm: c * MM, path };
    }
    const x = i % w, y = Math.floor(i / w);
    for (const [dx, dy, L] of moves) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= heart.h) continue;
      const j = Y * w + X, cost = c + (dead[j] && dead[i] ? 0 : dead[j] || dead[i] ? L / 2 : L);
      if (cost < far[j]) { far[j] = cost; back[j] = i; put(cost, j); }
    }
  }
  return null;
}

export function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
export function inHole(hole, x, y) {
  const c = Math.cos(hole.tilt || 0), s = Math.sin(hole.tilt || 0), dx = x - hole.x, dy = y - hole.y;
  return ((dx * c + dy * s) / hole.rx) ** 2 + ((dy * c - dx * s) / hole.ry) ** 2 <= 1;
}
