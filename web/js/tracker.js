// Follows vehicles from one analysed frame to the next and counts each one once, when its centre crosses the line.
// Only positions are kept: no picture, no plate, no identity.

const centre = b => [b.x + b.w / 2, b.y + b.h / 2];

function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}

export class Counter {
  /**
   * line: {axis: 'x' | 'y', at: 0..1}. 'x' is a vertical line, crossed by vehicles going left or right.
   * width, height: size of the frames, in the same unit as the boxes.
   */
  constructor({ line, width, height, memory = 4 }) {
    this.line = line;
    this.size = { x: width, y: height };
    this.memory = memory; // frames a vehicle may stay undetected before it is forgotten
    this.tracks = [];
    this.forward = 0; // to the right, or downwards
    this.backward = 0; // to the left, or upwards
    this.events = [];
    this.nextId = 1;
  }

  update(boxes, time) {
    const pairs = [];
    this.tracks.forEach((t, i) => {
      // Where the vehicle should be now if it kept its speed.
      const guess = { ...t.box, x: t.box.x + t.vx * t.age, y: t.box.y + t.vy * t.age };
      const [gx, gy] = centre(guess);
      boxes.forEach((b, j) => {
        const [bx, by] = centre(b);
        const far = Math.hypot((bx - gx) / Math.max(guess.w, b.w), (by - gy) / Math.max(guess.h, b.h));
        const reach = t.hits > 1 ? 0.7 : 1; // the speed is unknown after a single sighting
        if (far < reach) pairs.push({ i, j, cost: far - overlap(guess, b) });
      });
    });
    pairs.sort((a, b) => a.cost - b.cost);
    const usedTracks = new Set(), usedBoxes = new Set();
    for (const { i, j } of pairs) {
      if (usedTracks.has(i) || usedBoxes.has(j)) continue;
      usedTracks.add(i); usedBoxes.add(j);
      this.follow(this.tracks[i], boxes[j], time);
    }
    this.tracks.forEach((t, i) => { if (!usedTracks.has(i)) t.age += 1; });
    this.tracks = this.tracks.filter(t => t.age <= this.memory);
    boxes.forEach((b, j) => {
      if (!usedBoxes.has(j)) this.tracks.push({ id: this.nextId++, box: b, vx: 0, vy: 0, age: 1, hits: 1, counted: false, from: centre(b) });
    });
    return this.tracks.filter(t => t.age === 1);
  }

  side(box) {
    const { axis, at } = this.line;
    return centre(box)[axis === 'x' ? 0 : 1] < at * this.size[axis] ? -1 : 1;
  }

  follow(t, box, time) {
    const [ax, ay] = centre(t.box), [bx, by] = centre(box);
    const vx = (bx - ax) / t.age, vy = (by - ay) / t.age;
    const mix = t.hits > 1 ? 0.5 : 1;
    t.vx += (vx - t.vx) * mix; t.vy += (vy - t.vy) * mix;
    t.box = box; t.age = 1; t.hits += 1;
    if (t.counted || t.hits < 3) return;
    const axis = this.line.axis === 'x' ? 0 : 1, length = axis ? box.h : box.w;
    const first = this.side({ x: t.from[0], y: t.from[1], w: 0, h: 0 }), side = this.side(box);
    // A box that shakes on the line has not crossed it: the vehicle must have moved by half its own size.
    if (side === first || Math.abs(centre(box)[axis] - t.from[axis]) < length / 2) return;
    t.counted = true;
    if (side > 0) this.forward += 1; else this.backward += 1;
    this.events.push({ id: t.id, time, direction: side > 0 ? 'forward' : 'backward' });
  }

  get total() { return this.forward + this.backward; }
}
