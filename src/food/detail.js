/**
 * The fine grain of each ingredient: what its surface looks like closer in
 * than the simulation's cells — the fibers of a steak, the coarse grind of a
 * patty, the pores of chicken skin, the wrinkles of a casing, the kernels of
 * an ear of corn, the seeds on a bun and the holes in its crumb.
 *
 * Worked out once per piece, `scale` pixels to a cell of its map, as three
 * fields over its texture: how much lighter or darker each pixel is than the
 * cell it lies in (`lum`), how high it stands (`bump`, for the bump map),
 * and how readily it chars (`char`) — so a crust blackens in specks and a
 * kernel of corn chars as a whole kernel. `seed` marks sesame, `fat` a
 * steak's marbling and its cap.
 *
 * No GFX, no document: plain numbers, so it can be checked under Node.
 */

import { CELLS, KINDS, fatAt } from './cuts.js';
import { vnoise } from './noise.js';

/** A hash of two integers, 0 to 1. */
function hash(i, j, s = 0) {
  const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/** The nearest of a jittered grid of points `step` apart, for pores and seeds: its distance, and its own random. */
function nearest(x, z, step, s) {
  const gi = Math.floor(x / step), gj = Math.floor(z / step);
  let best = Infinity, r = 0, angle = 0, dx0 = 0, dz0 = 0;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const i = gi + di, j = gj + dj;
      const px = (i + 0.2 + 0.6 * hash(i, j, s)) * step, pz = (j + 0.2 + 0.6 * hash(j, i, s + 3)) * step;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) {
        best = d;
        r = hash(i, j, s + 9);
        angle = hash(i, j, s + 5) * Math.PI;
        dx0 = x - px;
        dz0 = z - pz;
      }
    }
  }
  return { d: best, r, angle, dx: dx0, dz: dz0 };
}

/** The fields for a piece of `kind` with map `map`, at `scale` pixels a cell. */
export function detailOf(kind, map, scale = 4) {
  const def = KINDS[kind];
  const W = map.w * scale, H = map.h * scale;
  const n = W * H;
  const lum = new Float32Array(n).fill(1);
  const bump = new Float32Array(n).fill(0.5);
  const char = new Float32Array(n).fill(0.5);
  const seed = new Float32Array(n);
  const fat = new Float32Array(n);
  const slab = map.shape === 'slab';
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const k = py * W + px;
      const cx = (px + 0.5) / scale, cy = (py + 0.5) / scale;
      let x, z, face = 0, a = 0, t = 0;
      if (slab) {
        face = cx >= map.half.w ? 1 : 0;
        x = (cx % map.half.w) / CELLS - map.half.w / (2 * CELLS);
        z = cy / CELLS - map.half.h / (2 * CELLS);
      } else {
        a = (cx / map.w) * Math.PI * 2;
        t = -def.length / 2 + (cy / map.h) * def.length;
        /** Round things are laid out as an unrolled sleeve: x along, z round. */
        x = t;
        z = a * def.radius;
      }
      let l = 1, b = 0.5, c = 0.5, s = 0;
      const meat = def.meat;
      if (meat === 'beef') {
        /** Muscle fibers along the grain, and the open texture of meat between them. */
        const fiber = vnoise(x * 0.8 + face * 5, z * 11 + 3, 1.3);
        const fine = vnoise(x * 7 + 2, z * 7 + face, 4.1);
        l = 1 + 0.07 * fiber + 0.045 * fine;
        b = 0.5 + 0.22 * fiber + 0.15 * fine;
        c = 0.5 + 0.5 * vnoise(x * 9 + 7, z * 9 + 1, 2.2 + face);
      } else if (meat === 'ground') {
        /** Ground beef: lumps of meat, flecks of fat, and the odd fissure where the patty was pressed. */
        /** The grinder pushes it out in strands: ridges of meat with dark crevices between, packed every which way. */
        const w1 = 1 - Math.min(1, Math.abs(vnoise(x * 5 + face * 3, z * 5, 0.7)) * 6);
        const w2 = 1 - Math.min(1, Math.abs(vnoise(x * 7 + 11, z * 7 + face, 3.3)) * 6);
        const crevice = Math.max(w1, w2 * 0.8);
        const grain = vnoise(x * 11 + 1, z * 11 + face * 2, 5.5);
        l = 1.1 - 0.45 * crevice * crevice + 0.1 * grain;
        b = 0.75 - 0.6 * crevice + 0.12 * grain;
        c = 0.4 + 0.6 * (1 - crevice);
      } else if (meat === 'chicken') {
        /** Skin: dimpled with pores, and puckered where it shrank as it rendered. */
        const pore = nearest(x, z, 0.16, 11 + face);
        const pucker = vnoise(x * 2.6 + face, z * 2.6, 6.6);
        const dip = pore.d < 0.03 ? 1 - pore.d / 0.03 : 0;
        l = 1 + 0.05 * pucker - 0.06 * dip + 0.03 * vnoise(x * 9, z * 9, 2);
        b = 0.5 + 0.35 * pucker - 0.25 * dip;
        c = 0.5 + 0.5 * pucker;
      } else if (meat === 'pork') {
        /** A casing: fine wrinkles round it, a few long creases, a sheen. */
        const wrinkle = Math.sin(t * 34 + vnoise(t * 2, a * 2, 3) * 4);
        const crease = vnoise(t * 0.7, a * 3, 8.1);
        l = 1 + 0.03 * wrinkle + 0.05 * crease;
        b = 0.5 + 0.12 * wrinkle + 0.2 * crease;
        c = 0.5 + 0.4 * vnoise(t * 4, a * 4, 1.9);
      } else if (meat === 'corn') {
        /** Kernels in rows round the cob, each a little dome with a dark crevice round it, each charring on its own. */
        const rows = 16, along = 0.3;
        const u = (a / (Math.PI * 2)) * rows;
        const row = Math.floor(u);
        const v = (t + def.length / 2) / along + (row % 2) * 0.5;
        const col = Math.floor(v);
        const fu = u - row - 0.5, fv = v - col - 0.5;
        const d = Math.hypot(fu / 0.48, fv / 0.46);
        const dome = Math.max(0, 1 - d * d);
        const kr = hash(row, col, 21);
        /** The ends of the cob taper to small, crowded kernels; past the last of them it is bare cob. */
        const end = Math.min(1, (def.length / 2 - Math.abs(t)) / 0.5);
        l = d > 0.92 ? 0.5 : (0.9 + 0.16 * Math.sqrt(dome)) * (0.95 + 0.1 * kr);
        if (end < 0.2) l *= 0.8;
        b = d > 0.92 ? 0.1 : 0.3 + 0.7 * Math.sqrt(dome);
        c = d > 0.92 ? 0.2 : kr;
      } else if (meat === 'bread') {
        const cutFace = (kind === 'bun' && face === 0) || (kind === 'heel' && face === 1);
        if (cutFace) {
          /** The crumb: an open web of air holes. */
          const holes = vnoise(x * 9 + 3, z * 9 + 1, 1.1) + 0.5 * vnoise(x * 22, z * 22, 4.2);
          const hole = holes > 0.45 ? Math.min(1, (holes - 0.45) * 4) : 0;
          l = 1 - 0.22 * hole + 0.03 * vnoise(x * 30, z * 30, 2);
          b = 0.6 - 0.45 * hole;
          c = 0.5 + 0.5 * vnoise(x * 5, z * 5, 3);
        } else {
          /** The crust: smooth, a little mottled; on a top bun, sesame seeds. */
          l = 1 + 0.04 * vnoise(x * 3, z * 3, 5) + 0.02 * vnoise(x * 14, z * 14, 6);
          b = 0.5 + 0.1 * vnoise(x * 3, z * 3, 5);
          if (kind === 'heel' && face === 0) {
            /** The bottom of a bun: paler, a dusting of flour, a darker ring where it baked against the tray. */
            const rr = Math.hypot(x, z) / 2.45;
            const dust = nearest(x, z, 0.09, 51);
            l = 1.04 - 0.1 * Math.max(0, rr - 0.7) / 0.3 + 0.04 * vnoise(x * 4, z * 4, 2.2);
            if (dust.r > 0.6 && dust.d < 0.02) l += 0.12;
            b = 0.5 + 0.12 * vnoise(x * 6, z * 6, 1.1);
          }
          if (kind === 'bun' && face === 1) {
            const p = nearest(x, z, 0.42, 31);
            const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
            const ex = (p.dx * ca + p.dz * sa) / 0.1, ez = (-p.dx * sa + p.dz * ca) / 0.048;
            const e = ex * ex + ez * ez;
            if (e < 1 && Math.hypot(x, z) < 2.1) {
              s = Math.min(1, (1 - e) * 3);
              b = 0.5 + 0.45 * Math.sqrt(1 - e);
            }
          }
        }
      } else if (meat === 'cheese') {
        l = 1 + 0.025 * vnoise(x * 5, z * 5, 7);
        b = 0.5 + 0.08 * vnoise(x * 5, z * 5, 7);
      }
      lum[k] = l;
      bump[k] = Math.max(0, Math.min(1, b));
      char[k] = Math.max(0, Math.min(1, c));
      seed[k] = s;
      if (kind === 'steak') fat[k] = fatAt(kind, x, z, face);
      else if (meat === 'ground') {
        /** Flecks of fat through the grind, rendering away as it cooks. */
        const fleck = nearest(x + 0.03 * vnoise(x * 20, z * 20, 1.4), z, 0.2, 41 + face);
        const size = 0.018 + 0.03 * (fleck.r - 0.55);
        fat[k] = fleck.r > 0.55 && fleck.d < size ? 0.55 * Math.min(1, (size - fleck.d) / 0.01) : 0;
      }
    }
  }
  return { W, H, scale, lum, bump, char, seed, fat };
}

/** How hard the bump map is pressed, per kind of food. */
export const BUMP = Object.freeze({ beef: 0.9, ground: 1.6, chicken: 1.2, pork: 0.6, corn: 2.4, bread: 1.1, cheese: 0.3 });
