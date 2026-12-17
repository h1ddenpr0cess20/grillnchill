/**
 * The fire: a chimney of charcoal lit at the top, poured out onto the floor
 * of the grill wherever the cook holds it, and burning down from there.
 *
 * The floor of the firebox is a grid of cells in the grill's own frame —
 * x left to right, z toward the cook, the middle of the grate at the origin.
 * Each cell holds however much charcoal is lying there (in layers: one is
 * the floor covered once, two is coals banked up) and how far that charcoal
 * has caught. A lit cell burns at a pace set by the air it gets, lights the
 * cells round it slowly, and goes to ash as its fuel runs out.
 *
 * What the food feels is the heat coming up through the grate: each cell's
 * glow spread out round it, so the edge of a bed of coals is soft rather
 * than a step, and a bank of coals on one side leaves the other side cool —
 * the two zones a grill cook works between. The bars of the grate take that
 * heat too, more slowly, and are what brand the marks. Under a closed lid the
 * air fills with heat as well, an oven round the food; open it and the heat
 * pours out.
 *
 * Fat dripping onto coals burns. Enough of it pooled in one place catches as
 * a flare-up: a burst of flame right under the food, far hotter than the
 * coals, for a few seconds — and a closed lid starves it.
 *
 * Plain numbers, no scene.
 */

import { ROOM } from './meat.js';

/** The firebox floor, in cells a unit across. */
export const BED = Object.freeze({ nx: 20, nz: 12, cell: 1 });

/** How much charcoal a chimney holds, in cell-layers: enough to cover two-thirds of the floor once. */
export const CHIMNEY = 160;

/** How long a chimney takes to catch all the way up, from the match. */
export const CATCH = 26;

/** The vent's three settings: how much air each lets in. */
export const VENTS = Object.freeze([
  { name: 'shut', air: 0.12 },
  { name: 'half', air: 0.62 },
  { name: 'open', air: 1 },
]);

/** How fast a lit layer of coal burns away at full air: about half an hour — a chimney of lump keeps a kettle cooking for most of an hour. */
const BURN = 1 / 1800;

/** How long a coal takes to catch from a lit one beside it. */
const SPREAD = 0.04;

/** How the glow spreads round a cell: the soft edge of a bed of coals, in cells. */
const SIGMA = 1.15;

/**
 * Radiant heat up at the grate from a whole floor of coals one layer deep,
 * full air, is 1: a hot fire. Two layers banked is about 1.7.
 */
const LAYER = (amount) => Math.min(2.6, amount) ** 0.8;

/** How long the bars take to come up to the fire's heat. */
const BAR_LAG = 14;

/** How fast the air under a closed lid fills with heat, and how fast it spills out when it opens. */
const LID_FILL = 22;
const LID_SPILL = 2.5;

/** Grease on a cell catches past this, if the coals under it are hot enough. */
const FLASH = 0.03;

export function createFire({ nx = BED.nx, nz = BED.nz, random = Math.random } = {}) {
  const cells = nx * nz;
  const fuel = new Float32Array(cells);
  const lit = new Float32Array(cells);
  const grease = new Float32Array(cells);
  const flare = new Float32Array(cells);
  /** The heat at the grate over each cell, and the bars' temperature there. */
  const flux = new Float32Array(cells);
  const bars = new Float32Array(cells).fill(ROOM);
  const glow = new Float32Array(cells);

  /** The blur's weights, out to three sigma. */
  const reach = Math.ceil(SIGMA * 3);
  const kernel = [];
  let ksum = 0;
  for (let dz = -reach; dz <= reach; dz++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const w = Math.exp(-(dx * dx + dz * dz) / (2 * SIGMA * SIGMA));
      kernel.push([dx, dz, w]);
      ksum += w;
    }
  }
  for (const k of kernel) k[2] /= ksum;

  const state = {
    chimney: { fuel: CHIMNEY, lit: 0, burning: false, poured: 0 },
    vent: 2,
    lid: false,
    /** The air under the lid, and the oil on the bars: fresh oil is 1. */
    air: ROOM,
    oiled: 0,
    /** How long the flare-ups have been burning, all told, and the biggest now. */
    flaring: 0,
  };
  const events = [];

  const index = (i, j) => j * nx + i;
  /** The cell under a point in the grill's frame. */
  function cellAt(x, z) {
    const i = Math.floor(x + nx / 2), j = Math.floor(z + nz / 2);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return -1;
    return index(i, j);
  }

  /** The air coming in: the vent's, and less of it with the lid down. */
  const air = () => VENTS[state.vent].air * (state.lid ? 0.8 : 1);

  /** How hard a cell is burning: how much is there, how much of it is lit, and the air. */
  const power = (k) => LAYER(fuel[k]) * lit[k] * air();

  /** Light the chimney: it catches from the bottom up over half a minute or so. */
  function light() {
    const c = state.chimney;
    if (c.burning || c.fuel <= 0) return false;
    c.burning = true;
    events.push({ type: 'light' });
    return true;
  }

  /**
   * Pours `amount` of the chimney out over the point (x, z), spread a little
   * round it: the coals tumble out and roll. They go down as lit as the
   * chimney was — poured too early, they are mostly black and slow to come
   * up. Returns how much went.
   */
  function pour(x, z, amount = 6) {
    const c = state.chimney;
    const take = Math.min(amount, c.fuel);
    if (take <= 0) return 0;
    c.fuel -= take;
    c.poured += take;
    let left = take;
    const spots = 7;
    for (let s = 0; s < spots && left > 0; s++) {
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 1.3;
      const k = cellAt(x + Math.cos(a) * r, z + Math.sin(a) * r * 0.8);
      const share = s === spots - 1 ? left : take / spots;
      left -= share;
      if (k < 0) continue;
      /** A heap only gets so high before it rolls off onto the next cell. */
      const room = Math.max(0, 2.4 - fuel[k]);
      const put = Math.min(room, share);
      const was = fuel[k];
      fuel[k] += put;
      lit[k] = was + put > 0 ? (lit[k] * was + c.lit * put) / (was + put) : 0;
      if (put < share) {
        const n = cellAt(x + (random() - 0.5) * 3.2, z + (random() - 0.5) * 2.6);
        if (n >= 0) {
          const w = fuel[n];
          fuel[n] += share - put;
          lit[n] = (lit[n] * w + c.lit * (share - put)) / (w + share - put);
        }
      }
    }
    events.push({ type: 'pour', amount: take, x, z });
    if (c.fuel <= 0) {
      c.burning = false;
      events.push({ type: 'chimney-empty' });
    }
    return take;
  }

  /** All the chimney out at once, over one side, or spread across the floor. */
  function dump(where = 'left') {
    const want = where === 'left' ? { x0: -nx / 2 + 0.8, x1: -0.6 } : { x0: -nx / 2 + 1, x1: nx / 2 - 1 };
    let guard = 0;
    while (state.chimney.fuel > 0 && guard++ < 200) {
      const x = want.x0 + random() * (want.x1 - want.x0);
      const z = -nz / 2 + 1 + random() * (nz - 2);
      pour(x, z, 3);
    }
  }

  /** Fat dripping from food at (x, z): it pools on the coals under it. */
  function drip(x, z, amount) {
    const k = cellAt(x, z);
    if (k < 0) return;
    grease[k] += amount;
  }

  function setVent(v) {
    state.vent = Math.max(0, Math.min(VENTS.length - 1, v));
    return state.vent;
  }

  function setLid(on) {
    if (state.lid === Boolean(on)) return false;
    state.lid = Boolean(on);
    events.push({ type: on ? 'lid-down' : 'lid-up' });
    return true;
  }

  function oil() {
    state.oiled = 1;
  }

  function update(dt) {
    const c = state.chimney;
    if (c.burning) c.lit = Math.min(1, c.lit + dt / CATCH);

    const a = air();
    let total = 0, burning = 0;
    for (let k = 0; k < cells; k++) {
      if (fuel[k] <= 0) continue;
      /** Lit coal comes the rest of the way up by itself, and lights its neighbors. */
      if (lit[k] > 0) lit[k] = Math.min(1, lit[k] + dt * 0.03 * a * (0.3 + lit[k]));
      else {
        const i = k % nx, j = (k / nx) | 0;
        let near = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = i + di, jj = j + dj;
          if (ii >= 0 && jj >= 0 && ii < nx && jj < nz) near = Math.max(near, lit[index(ii, jj)]);
        }
        if (near > 0.5) lit[k] = Math.min(1, dt * SPREAD * near * a);
      }
      const p = power(k);
      fuel[k] = Math.max(0, fuel[k] - p * BURN * dt);
      if (fuel[k] <= 0.01) {
        fuel[k] = 0;
        lit[k] = 0;
      }
      total += p;
      if (p > 0.05) burning += 1;
      /** Grease on hot coals: it smokes away, or catches. */
      if (grease[k] > 0) {
        if (p > 0.25 && grease[k] > FLASH && !state.lid && random() < dt * 3) {
          flare[k] = Math.min(3, flare[k] + grease[k] * 14);
          events.push({ type: 'flare', cell: k, x: (k % nx) - nx / 2 + 0.5, z: ((k / nx) | 0) - nz / 2 + 0.5, size: grease[k] });
          grease[k] = 0;
        } else grease[k] = Math.max(0, grease[k] - dt * (p > 0.1 ? 0.0008 : 0.0002));
      }
    }
    /** A flare-up burns out in a few seconds; under a closed lid, starved of air, in a moment. */
    let flaring = 0;
    for (let k = 0; k < cells; k++) {
      if (flare[k] <= 0) continue;
      flare[k] *= Math.exp(-dt * (state.lid ? 3.5 : 0.55));
      if (flare[k] < 0.03) flare[k] = 0;
      flaring = Math.max(flaring, flare[k]);
    }
    state.flaring = flaring;

    /** The glow at the grate: every cell's heat spread round it, flames and all. */
    for (let k = 0; k < cells; k++) glow[k] = power(k) + flare[k] * 2.2;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        let sum = 0;
        for (const [dx, dz, w] of kernel) {
          const ii = i + dx, jj = j + dz;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          sum += glow[index(ii, jj)] * w;
        }
        const k = index(i, j);
        flux[k] = sum;
        const want = ROOM + 330 * sum;
        bars[k] += ((want - bars[k]) / BAR_LAG) * dt;
      }
    }

    /**
     * The air under the lid: a closed lid holds the fire's heat round the
     * food, as an oven does; open, it is only warm air rising off the coals.
     */
    const mean = total / cells;
    const want = state.lid ? ROOM + 330 * Math.min(1.4, mean) ** 0.6 : ROOM + 45 * Math.min(1.4, mean);
    state.air += (want - state.air) * Math.min(1, dt / (state.lid || want > state.air ? LID_FILL : LID_SPILL));
    state.oiled = Math.max(0, state.oiled - dt / 400);
    state.burning = burning;
  }

  /** Bilinear read of a field at (x, z) in the grill's frame. */
  function sample(field, x, z) {
    const fx = Math.max(0, Math.min(nx - 1.001, x + nx / 2 - 0.5));
    const fz = Math.max(0, Math.min(nz - 1.001, z + nz / 2 - 0.5));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = field[index(i, j)], b = field[index(i + 1, j)], c = field[index(i, j + 1)], d = field[index(i + 1, j + 1)];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  return {
    nx, nz, fuel, lit, grease, flare, flux, bars, state, events,
    light, pour, dump, drip, oil, update, cellAt,
    vent: setVent,
    lid: setLid,
    /** The heat up through the grate at (x, z): 1 is a hot fire. */
    heatAt: (x, z) => sample(flux, x, z),
    /** The bars' temperature at (x, z). */
    barAt: (x, z) => sample(bars, x, z),
    /** How hard the flames of a flare-up are licking at (x, z). */
    flareAt: (x, z) => sample(flare, x, z),
    power,
    /** How much is burning, all told: none, and the grill is cold. */
    get total() {
      let t = 0;
      for (let k = 0; k < cells; k++) t += power(k);
      return t;
    },
    /** How much charcoal is in the grill, lit or not. */
    get poured() { return state.chimney.poured; },
    /** How the fire is laid: how much of it is left of the middle, and how much of the floor it covers. */
    layout() {
      let left = 0, all = 0, covered = 0;
      for (let k = 0; k < cells; k++) {
        if (fuel[k] <= 0.05) continue;
        all += fuel[k];
        covered += 1;
        if ((k % nx) < nx / 2) left += fuel[k];
      }
      return { left: all ? left / all : 0, cover: covered / cells, amount: all };
    },
    reset() {
      fuel.fill(0);
      lit.fill(0);
      grease.fill(0);
      flare.fill(0);
      flux.fill(0);
      bars.fill(ROOM);
      Object.assign(state, { chimney: { fuel: CHIMNEY, lit: 0, burning: false, poured: 0 }, vent: 2, lid: false, air: ROOM, oiled: 0, flaring: 0 });
      events.length = 0;
    },
  };
}
