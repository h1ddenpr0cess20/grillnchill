/**
 * A piece of food, and what cooking does to it.
 *
 * A piece is a kind (see food/cuts.js), a pose — where it is in whatever
 * frame it is in, which way it is turned, and for a slab whether it is face
 * down or face up, for a round how far it has been rolled — a profile of
 * temperatures through it (sim/meat.js), and its map: a cell for every
 * patch of its outside, each with how far it has seared, how much sauce is
 * on it and how far that sauce has cooked.
 *
 * Over the fire, every cell asks what it is facing. A cell facing down,
 * lying on the grate, takes the coals' heat through the gap; one lying on a
 * bar takes the bar's heat by touch, and that is a grill mark. A cell facing
 * up takes only the air — the room's, or the oven's under a closed lid. How
 * hot a cell gets also depends on whether the face it is on is still wet:
 * steam keeps a face cool, and a wet face neither browns nor marks well.
 *
 * What browns is the outside; what cooks is the inside, through the
 * profile, which each face feeds with whatever it faces. Fat renders out of
 * the outside layers as they heat and drips through the grate onto the
 * coals, where it pools and, now and then, catches.
 *
 * Plain numbers, no scene.
 */

import { CELLS, KINDS, bounds, faceOf, surfaceMap } from '../food/cuts.js';
import { ROOM, TAKE, center, createProfile, stepProfile } from './meat.js';
import { axisAngle, multiply, rotate } from './quat.js';

let nextId = 1;

/** The grate: bars running front to back, `pitch` apart, each `width` wide, and its edges. */
export const GRATE = Object.freeze({ pitch: 0.72, width: 0.24, halfX: 9.4, halfZ: 5.4 });

/** How fast a surface browns at a temperature, relative to the steak's crust pace. */
export function searRate(t) {
  return Math.max(0, (t - 115) / 100);
}

/** How fast the sugar in barbecue sauce cooks: well below where meat browns, which is why it burns. */
export function glazeRate(t) {
  return Math.max(0, (t - 85) / 50) ** 2;
}

/** Crust pace: a dry face over a hot fire comes to a deep brown in about a minute and a half. */
const SEAR = 0.04;
const GLAZE = 0.03;

/**
 * Whether a point on the grate, in the grill's frame, lies on a bar: the
 * bars stand at whole multiples of the pitch.
 */
export function onBar(x) {
  const d = Math.abs(x / GRATE.pitch - Math.round(x / GRATE.pitch)) * GRATE.pitch;
  return d < GRATE.width / 2;
}

/** A new piece of `kind`, cold from the cooler, lying face down with its own −y down. */
export function createFood(kind, { start = null } = {}) {
  const def = KINDS[kind];
  const map = surfaceMap(kind);
  /** One over the cells of a face: a brand over every cell of it adds up to one. */
  let cells = 0;
  for (let k = 0; k < map.n; k++) cells += map.inside[k];
  map.inv = map.shape === 'slab' ? 2 / cells : 1 / cells;
  const b = bounds(kind);
  const food = {
    id: nextId++,
    kind,
    def,
    map,
    bounds: b,
    profile: createProfile({
      shape: def.shape,
      size: def.shape === 'slab' ? def.thick : def.radius,
      start: start ?? def.start,
      wet: def.wet,
      /** Bread and cheese are no meat: they warm through at once. */
      diffusivity: def.meat === 'bread' || def.meat === 'cheese' ? 0.004 : undefined,
    }),
    brown: new Float32Array(map.n),
    sauce: new Float32Array(map.n),
    caramel: new Float32Array(map.n),
    /** Where it is, in whatever frame it is in now, and its turn about the vertical. */
    pos: [0, 0, 0],
    yaw: 0,
    /** A slab: whether it is lying on its +y face. A round: how far it has been rolled. */
    flipped: false,
    roll: 0,
    rot: [0, 0, 0, 1],
    /** What it has been given and what has happened to it. */
    salt: [0, 0],
    pepper: [0, 0],
    fat: def.fat,
    pressed: 0,
    torn: 0,
    burst: 0,
    pressure: 0,
    melt: 0,
    /** Seconds over the fire in all, and when it came off it last. */
    grilled: 0,
    offAt: null,
    rested: 0,
    /** How much branding each face has had from the bars, by which way it lay: see `grill`. */
    brands: [{}, {}],
    /** What a probe pushed into it reads, settling toward the truth over a second or two. */
    probe: null,
    /** Bumped whenever its map has moved enough to be worth drawing again. */
    painted: 0,
    changed: 0,
  };
  pose(food);
  return food;
}

/** Works out its rotation, and its height, from its turn and how it lies. */
export function pose(food) {
  const yaw = axisAngle([0, 1, 0], food.yaw);
  if (food.def.shape === 'slab') {
    food.rot = food.flipped ? multiply(yaw, axisAngle([1, 0, 0], Math.PI)) : yaw;
    food.lift = food.flipped ? food.bounds.y : 0;
  } else {
    food.rot = multiply(yaw, axisAngle([1, 0, 0], food.roll));
    food.lift = food.def.radius;
  }
  food.pos[1] = food.lift;
}

/** Which of a slab's faces is down: 0 its −y, 1 its +y. */
export const faceDown = (food) => (food.flipped ? 1 : 0);

/** How big it is on the grate, for keeping pieces out of each other: discs along its length. */
export function footprint(food) {
  const b = food.bounds;
  const along = food.def.shape === 'round' ? b.x : Math.max(b.x, b.z);
  const across = food.def.shape === 'round' ? b.z : Math.min(b.x, b.z);
  const n = Math.max(1, Math.round(along / Math.max(0.4, across)));
  const out = [];
  const c = Math.cos(food.yaw), s = Math.sin(food.yaw);
  const longX = food.def.shape === 'round' || b.x >= b.z;
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : (k / (n - 1) - 0.5) * 2 * (along - across);
    const lx = longX ? t : 0, lz = longX ? 0 : t;
    out.push({ x: food.pos[0] + lx * c + lz * s, z: food.pos[2] - lx * s + lz * c, r: across * 0.92 });
  }
  return out;
}

/**
 * A cell's place and facing in the frame the piece is in: its position's
 * x and z, and its normal's y — up is +1, straight down −1.
 */
function cellWorld(food, k, out) {
  const p = food.map.pos, n = food.map.nrm;
  const local = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]];
  const w = rotate(food.rot, local);
  const nw = rotate(food.rot, [n[k * 3], n[k * 3 + 1], n[k * 3 + 2]]);
  out[0] = food.pos[0] + w[0];
  out[1] = food.pos[1] + w[1];
  out[2] = food.pos[2] + w[2];
  out[3] = nw[1];
  return out;
}

/**
 * What it is like round the piece, for the profile: what each face sees.
 * `over` is the heat and the flames under the piece, and the bars; `air` the
 * air over it; `lid` whether it is shut in.
 */
function envs(food, { heat, flare, air, lid }) {
  const below = {
    radiant: heat > 0.2 || flare > 0.1,
    temp: 0, take: 0,
  };
  const kr = TAKE.coals * Math.min(1, 0.12 + heat * 0.9 + flare);
  const tr = ROOM + 420 * (heat + 2.2 * flare);
  const ka = lid ? TAKE.air : TAKE.still;
  const ta = lid ? air : ROOM + 45 * heat;
  below.take = kr + ka;
  below.temp = (kr * tr + ka * ta) / (kr + ka);
  const above = { radiant: false, take: ka + (flare > 0.2 ? TAKE.coals * 0.2 * flare : 0), temp: ta + 80 * flare };
  return { below, above };
}

/** Room air on every side: on the board, the plate, the tray. */
const STILL = { radiant: false, take: TAKE.still, temp: ROOM };

/**
 * One step of cooking off the fire: it cools — or goes on climbing in the
 * middle, resting — in the room's air.
 */
export function rest(food, dt) {
  stepProfile(food.profile, dt, [STILL, STILL]);
  if (food.offAt !== null) food.rested += dt;
  settleProbe(food, dt);
}

function settleProbe(food, dt) {
  if (!food.probe) return;
  const truth = center(food.profile);
  food.probe.shows += (truth - food.probe.shows) * Math.min(1, dt / 1.1);
}

/**
 * One step of cooking on the grate. `fire` is the fire (sim/coals.js),
 * `events` where to say what happened: a cell of fat let go, a brat split.
 */
export function grill(food, dt, fire, events = [], random = Math.random) {
  const map = food.map;
  const prof = food.profile;
  const { lid, air } = fire.state;
  const w = [0, 0, 0, 0];
  const slab = food.def.shape === 'slab';
  const down = faceDown(food);

  /** First the heat under it as a whole, for the inside. */
  let heat = 0, flare = 0, samples = 0;
  for (const f of footprint(food)) {
    for (const [dx, dz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
      heat += fire.heatAt(f.x + dx * f.r, f.z + dz * f.r);
      flare += fire.flareAt(f.x + dx * f.r, f.z + dz * f.r);
      samples += 1;
    }
  }
  heat /= samples;
  flare /= samples;
  const e = envs(food, { heat, flare, air, lid });
  if (slab) stepProfile(prof, dt, down === 0 ? [e.below, e.above] : [e.above, e.below]);
  else {
    const mix = (a, b, t) => ({ radiant: a.radiant, take: a.take * t + b.take * (1 - t), temp: (a.temp * a.take * t + b.temp * b.take * (1 - t)) / (a.take * t + b.take * (1 - t)) });
    stepProfile(prof, dt, [mix(e.below, e.above, 0.4)]);
  }

  /** Then every cell of its outside, for the crust. */
  const surf = slab ? [prof.temp[0], prof.temp[prof.n - 1]] : [prof.temp[prof.n - 1]];
  const dry = slab ? [1 - prof.wet[0], 1 - prof.wet[1]] : [1 - prof.wet[0]];
  const sear = SEAR * food.def.sear;
  const contactHeight = slab ? Math.max(0.08, food.bounds.y * 0.06) : food.def.radius * 0.4;
  let moved = 0;
  for (let k = 0; k < map.n; k++) {
    if (!map.inside[k]) continue;
    cellWorld(food, k, w);
    const ny = w[3];
    const face = slab ? faceOf(map, k) : 0;
    const ts = surf[face], d = dry[face];
    let t = ts;
    if (ny < -0.3) {
      const fx = w[0], fz = w[2];
      const inside = Math.abs(fx) < GRATE.halfX && Math.abs(fz) < GRATE.halfZ;
      const h = inside ? fire.heatAt(fx, fz) : 0, fl = inside ? fire.flareAt(fx, fz) : 0;
      const facing = -ny;
      t += (30 * h + 260 * fl) * facing * (0.25 + 0.75 * d);
      /** Lying on a bar: the iron's own heat, straight in. A grill mark. */
      const touching = w[1] < contactHeight && facing > 0.85;
      if (inside && touching && onBar(fx)) {
        const bar = 0.13 * Math.max(0, fire.barAt(fx, fz) - ts) * (0.6 + 0.4 * d);
        t += bar;
        /** Which way the piece was lying when it was branded: two ways an eighth of a turn apart is a crosshatch. */
        if (bar > 20) {
          const turn = (((food.yaw % Math.PI) + Math.PI) % Math.PI) / (Math.PI / 4);
          const key = Math.round(turn) % 4;
          food.brands[face][key] = (food.brands[face][key] ?? 0) + dt * searRate(t) * map.inv;
        }
      }
    } else if (ny > 0.3) {
      if (lid) t += 0.15 * Math.max(0, air - ts) * d;
      t += 120 * flare;
    } else {
      t += 70 * flare + (lid ? 0.08 * Math.max(0, air - ts) * d : 0);
    }
    const before = food.brown[k];
    /** Sauce over a cell keeps it from searing, and cooks itself instead. */
    const sauced = food.sauce[k];
    food.brown[k] += dt * sear * searRate(t) * (1 - Math.min(0.85, sauced));
    /** Sauce sits on the outside, in the air: under a shut lid it takes the oven's heat whichever way it faces. */
    if (sauced > 0.01) food.caramel[k] += dt * GLAZE * glazeRate(lid ? t + 0.2 * Math.max(0, air - t) : t);
    moved = Math.max(moved, food.brown[k] - before);
  }
  food.changed += moved;

  /** Fat runs out of the hot outside and through the grate. */
  if (food.fat > 0) {
    const outer = slab ? prof.temp[down === 0 ? 0 : prof.n - 1] : prof.temp[prof.n - 1];
    const render = Math.min(food.fat, dt * 0.0042 * food.def.fat * Math.max(0, (outer - 55) / 40));
    if (render > 0) {
      food.fat -= render;
      /** Fat runs to a few low places on the piece and drips from there, so it pools rather than spreading thin. */
      if (!food.drips) food.drips = [0, 1, 2].map(() => [random() * 2 - 1, random() * 2 - 1]);
      const [u, v] = food.drips[Math.floor(random() * food.drips.length)];
      const spots = footprint(food), spot = spots[Math.floor(((u + 1) / 2) * spots.length) % spots.length];
      fire.drip(spot.x + u * spot.r * 0.7, spot.z + v * spot.r * 0.7, render);
    }
  }

  /** A sausage cooked too hard over too hot a fire splits its skin. */
  if (food.kind === 'brat' && !food.burst) {
    const c = center(prof);
    food.pressure += dt * Math.max(0, c - 70) / 12 * (heat > 0.7 ? 1 : 0.25);
    if (food.pressure > 1) {
      food.burst = 1;
      events.push({ type: 'burst', food });
    }
  }

  /** Cheese on a burger slumps as it melts: from below by the patty, from above by the air, hot air most of all. */
  food.grilled += dt;
  settleProbe(food, dt);
}

/**
 * Cheese lying on something hot: how far it has melted, from 0 a firm slice
 * to 1 draped. Gentle with the lid open; quick under a closed one.
 */
export function meltOn(cheese, under, dt, fire) {
  const { lid, air } = fire.state;
  const top = under ? under.profile.temp[faceDown(under) === 0 ? under.profile.n - 1 : 0] : ROOM;
  const t = Math.max(lid ? air : ROOM + 30, top);
  cheese.melt = Math.min(1, cheese.melt + dt * 0.03 * Math.max(0, (t - 45) / 60));
}

/** Its mean sear over the cells lying on the grate now: whether it will let go cleanly. */
export function release(food) {
  const map = food.map;
  if (food.def.shape !== 'slab') return 1;
  const down = faceDown(food);
  let sum = 0, n = 0;
  for (let k = 0; k < map.n; k++) {
    if (!map.inside[k] || faceOf(map, k) !== down) continue;
    sum += food.brown[k];
    n += 1;
  }
  return n ? sum / n : 1;
}

/**
 * Lifting it off the grate. Meat that has not crusted yet is stuck fast to
 * an unoiled grate, and tears: the bits of its face lying on the bars stay
 * there. Returns how badly it tore, 0 to 1.
 */
export function lift(food, fire) {
  if (food.def.shape !== 'slab' || food.def.meat === 'bread' || food.def.meat === 'cheese') return 0;
  const r = release(food);
  if (r >= 0.35 || fire.state.oiled >= 0.4 || food.grilled < 8) return 0;
  const map = food.map, down = faceDown(food);
  const tear = (0.35 - r) / 0.35;
  const w = [0, 0, 0, 0];
  for (let k = 0; k < map.n; k++) {
    if (!map.inside[k] || faceOf(map, k) !== down) continue;
    cellWorld(food, k, w);
    if (onBar(w[0])) food.brown[k] *= 0.3;
  }
  food.torn = Math.min(1, food.torn + tear * 0.5);
  food.changed += 1;
  return tear;
}

/** Over it goes: a slab onto its other face, a round a quarter turn. */
export function turnOver(food) {
  if (food.def.shape === 'slab') food.flipped = !food.flipped;
  else food.roll += Math.PI / 2;
  pose(food);
}

/** Turned on the grate, about the vertical: an eighth of a turn for a crosshatch. */
export function twist(food, angle = Math.PI / 4) {
  food.yaw += angle;
  pose(food);
}

/**
 * Seasoning shaken over it: onto whichever face is up. `kind` is 'salt' or
 * 'pepper', `amount` in pinches.
 */
export function season(food, kind, amount = 1) {
  const up = food.def.shape === 'slab' ? 1 - faceDown(food) : 0;
  food[kind][up] += amount;
  food.changed += 1;
}

/**
 * A brush of sauce at (x, z) in the frame the piece is in, `radius` round
 * it: onto the cells facing up there.
 */
export function brush(food, x, z, radius = 0.9, amount = 0.35) {
  const map = food.map;
  const w = [0, 0, 0, 0];
  let any = 0;
  for (let k = 0; k < map.n; k++) {
    if (!map.inside[k]) continue;
    cellWorld(food, k, w);
    if (w[3] < 0.2) continue;
    const d = Math.hypot(w[0] - x, w[2] - z);
    if (d > radius) continue;
    const add = amount * (1 - (d / radius) ** 2);
    food.sauce[k] = Math.min(1.2, food.sauce[k] + add);
    any += add;
  }
  if (any > 0) food.changed += 1;
  return any;
}

/**
 * A spatula pressed down on it: juice squeezed out onto the coals — a flare
 * waiting to happen — and none of it coming back.
 */
export function press(food, fire) {
  if (food.def.meat !== 'ground' && food.def.meat !== 'chicken') return false;
  food.pressed += 0.05;
  for (const f of footprint(food)) fire.drip(f.x, f.z, 0.06);
  return true;
}

/** Which cells a pixel of the piece's texture shows, and the state there, for painting. */
export function cellState(food, k) {
  return {
    brown: food.brown[k],
    sauce: food.sauce[k],
    caramel: food.caramel[k],
  };
}

/** The share of a slab's map on face `face` (or a round's whole map) that `test` passes. */
export function shareOf(food, test, face = null) {
  const map = food.map;
  let yes = 0, all = 0;
  for (let k = 0; k < map.n; k++) {
    if (!map.inside[k]) continue;
    if (face !== null && map.shape === 'slab' && faceOf(map, k) !== face) continue;
    all += 1;
    if (test(k)) yes += 1;
  }
  return all ? yes / all : 0;
}

/** How big a cell is, in square units. */
export const CELL_AREA = 1 / (CELLS * CELLS);
