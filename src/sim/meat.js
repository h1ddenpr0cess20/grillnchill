/**
 * The inside of a piece of food on the grill: how hot it is all the way
 * through, and how hot each part of it has ever been.
 *
 * Heat goes into food from its surfaces and creeps inward; nothing else gets
 * it there. So the inside is a line of temperatures through the thickness —
 * a slab's, from the face on the local −y side to the one on +y, or a
 * sausage's, from its middle out to its skin — stepped forward by plain
 * conduction, with each surface pulled toward whatever it faces: the coals
 * under it, the air over it, the room once it is off the fire.
 *
 * A surface that is still wet cannot get hotter than water boils. The heat
 * that would have taken it past that goes into drying it instead, and only a
 * dry surface goes on up to where it browns — which is why a steak patted dry
 * sears and one straight out of its wrapper steams.
 *
 * How done meat is is a matter of the hottest it ever got, not how hot it is
 * now — the gray band under a crust does not go pink again as it cools — so
 * every layer keeps its peak as well. Resting is the same model with both
 * faces in room air: the outside is hotter than the middle, so the middle
 * goes on climbing for a while after it comes off. That is carryover, and it
 * is not put in; it falls out.
 *
 * Temperatures are in °C. Plain numbers, no scene.
 */

export const ROOM = 22;

/** Water boils: a wet surface stops here. */
export const BOIL = 100;

/**
 * However dry, a face does not go on much past this: juice keeps coming up
 * through it and boiling off under the crust, and the crust itself is a poor
 * conductor. The heat past it is spent there, browning, not driven inward.
 */
export const CRUST = 104;

/**
 * How fast heat moves through meat, in square units a second — about two
 * and a half times real, so a thick steak is done in a few minutes rather
 * than ten.
 */
export const DIFFUSIVITY = 7.2e-4;

/**
 * How much a surface takes from what it faces, per unit of difference and
 * per unit of thickness under it. Glowing coals are a fierce radiator; air,
 * even the hot air under a closed lid, is a gentle one.
 */
export const TAKE = Object.freeze({ coals: 0.0105, air: 0.0034, still: 0.0026 });

/** How much water a degree of heat past boiling dries off a face: a hard sear dries one in about half a minute. */
const DRYING = 0.0008;

/** A face slowly wets again from inside, while there is juice in there to come out. */
const WEEP = 0.0035;

/**
 * How hot a wet surface gets in air at `t`: evaporation keeps it well under
 * the air — a steak in a 150° oven sits in the sixties until it dries.
 */
export function wetBulb(t) {
  return Math.max(ROOM, Math.min(BOIL, 36 + 0.24 * (t - ROOM)));
}

/**
 * A line of temperatures through a piece. `shape` is 'slab' — node 0 on the
 * local −y face, the last on +y — or 'round', node 0 in the middle and the
 * last at the skin. `size` is the thickness of a slab or the radius of a
 * round.
 */
export function createProfile({ shape = 'slab', size = 1, nodes = 21, start = 8, wet = 1, diffusivity = DIFFUSIVITY } = {}) {
  const n = Math.max(5, nodes);
  const temp = new Float32Array(n).fill(start);
  const peak = new Float32Array(n).fill(start);
  const dx = shape === 'slab' ? size / (n - 1) : size / (n - 1);
  return {
    shape, size, n, dx, diffusivity,
    temp, peak,
    /** Surface water on each face (slab: [−y, +y]; round: one skin). 1 dripping, 0 dry. */
    wet: shape === 'slab' ? [wet, wet] : [wet, wet],
    /** Which nodes are surfaces. */
    get faces() { return shape === 'slab' ? [0, n - 1] : [n - 1]; },
  };
}

/**
 * One step of `dt` seconds. `env` is what each face sees — `{ temp, take }`
 * — two for a slab (its −y face, its +y face), one for a round. Heat
 * spent drying is spent; a face with no water left warms freely.
 */
export function stepProfile(p, dt, env) {
  const { n, dx, temp } = p;
  const a = p.diffusivity;
  /** Explicit steps, small enough to stay stable whatever the surfaces are doing. */
  const limit = Math.min((0.4 * dx * dx) / a, 0.5);
  const steps = Math.max(1, Math.ceil(dt / limit));
  const h = dt / steps;
  const next = new Float32Array(n);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) {
      let lap;
      if (p.shape === 'slab') {
        const l = i > 0 ? temp[i - 1] : temp[i + 1];
        const r = i < n - 1 ? temp[i + 1] : temp[i - 1];
        lap = (l - 2 * temp[i] + r) / (dx * dx);
      } else if (i === 0) {
        /** The middle of a round: the same on every side, so it takes from all round. */
        lap = (4 * (temp[1] - temp[0])) / (dx * dx);
      } else {
        const r = i * dx;
        const out = i < n - 1 ? temp[i + 1] : temp[i - 1];
        lap = (temp[i - 1] - 2 * temp[i] + out) / (dx * dx) + (out - temp[i - 1]) / (2 * dx * r);
      }
      next[i] = temp[i] + a * lap * h;
    }
    const faces = p.faces;
    for (let f = 0; f < faces.length; f++) {
      const e = env[f] ?? env[0];
      const i = faces[f];
      /** The face's share of what it faces, as heat into the outermost layer. */
      let gain = (e.take / dx) * (e.temp - next[i]) * h;
      /**
       * Wet, it holds at boiling in front of coals; in hot air, which takes
       * the steam away as fast as it comes, it holds a good deal lower.
       */
      const hold = e.radiant ? BOIL : Math.min(BOIL, wetBulb(e.temp));
      if (p.wet[f] > 0 && next[i] + gain > hold) {
        const over = next[i] + gain - hold;
        p.wet[f] = Math.max(0, p.wet[f] - over * DRYING * (e.radiant ? 1 : 0.35));
        gain = Math.max(0, hold - next[i]);
      }
      if (next[i] + gain > CRUST) gain = Math.max(0, CRUST - next[i]);
      next[i] += gain;
      /** Juice finds its way back to a face that is not being dried. */
      if (next[i] < BOIL - 5) p.wet[f] = Math.min(1, p.wet[f] + WEEP * h);
    }
    temp.set(next);
  }
  for (let i = 0; i < n; i++) if (temp[i] > p.peak[i]) p.peak[i] = temp[i];
}

/** The temperature in the middle: what a probe pushed in to the center reads. */
export function center(p) {
  if (p.shape === 'round') return p.temp[0];
  const m = (p.n - 1) / 2;
  return (p.temp[Math.floor(m)] + p.temp[Math.ceil(m)]) / 2;
}

/** The coolest anywhere inside: where an undercooked piece is undercooked. */
export function coolest(p) {
  let lo = Infinity;
  for (const t of p.temp) lo = Math.min(lo, t);
  return lo;
}

/**
 * The hottest a point at `depth` in from the −y face (a slab) or `r` out
 * from the middle (a round) has been, read between the nodes.
 */
export function peakAt(p, at) {
  const f = Math.max(0, Math.min(p.n - 1, at / p.dx));
  const i = Math.floor(f), j = Math.min(p.n - 1, i + 1);
  return p.peak[i] + (p.peak[j] - p.peak[i]) * (f - i);
}

/** The same for how hot it is now. */
export function tempAt(p, at) {
  const f = Math.max(0, Math.min(p.n - 1, at / p.dx));
  const i = Math.floor(f), j = Math.min(p.n - 1, i + 1);
  return p.temp[i] + (p.temp[j] - p.temp[i]) * (f - i);
}

/**
 * How much of the piece, by thickness (by volume, for a round), has been at
 * or past `t`. For a slab, the share of its depth; for a round, of its
 * cross-section.
 */
export function shareOver(p, t) {
  let over = 0, all = 0;
  for (let i = 0; i < p.n; i++) {
    const w = p.shape === 'round' ? Math.max(0.25, i) : (i === 0 || i === p.n - 1 ? 0.5 : 1);
    all += w;
    if (p.peak[i] >= t) over += w;
  }
  return over / all;
}

/**
 * How much of its juice the meat has wrung out of itself: muscle tightens
 * and squeezes as it passes sixty, and hard past seventy — so it is read off
 * how hot each layer has been.
 */
export function juiceLost(p) {
  let lost = 0, all = 0;
  for (let i = 0; i < p.n; i++) {
    const w = p.shape === 'round' ? Math.max(0.25, i) : 1;
    const t = p.peak[i];
    const k = t < 50 ? 0 : t < 60 ? (t - 50) * 0.006 : t < 70 ? 0.06 + (t - 60) * 0.018 : t < 85 ? 0.24 + (t - 70) * 0.012 : 0.42 + (t - 85) * 0.004;
    lost += Math.min(0.6, k) * w;
    all += w;
  }
  return lost / all;
}
