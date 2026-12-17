/**
 * The coal bed, drawn: lumps of charcoal lying on the coal grate, as many in
 * each cell of the fire as there is fuel there, black until they catch, then
 * graying over with ash and glowing orange through it — brightest where the
 * fire is working hardest, flickering, and yellow-white under a flare-up.
 *
 * The lumps are one mesh, so the whole bed is one draw, with a second mesh
 * over the same shapes for the glow, added on top of whatever the light
 * makes of the first. Which lumps show is worked out again only when the
 * fuel in a cell changes enough to add or take one away; their colors a
 * dozen times a second.
 */

import { BED } from '../sim/coals.js';
import { COAL_Y } from '../scene/grill.js';
import { lump } from '../scene/patio.js';
import { seeded } from '../scene/textures.js';

/** Lumps a cell holds at most, and the fuel at which each one shows. */
const SLOTS = 6;
const SHOWS = [0.05, 0.35, 0.7, 1.05, 1.5, 2.0];

export function createCoalView(GFX, frame) {
  const random = seeded(77);
  const { nx, nz } = BED;
  const cells = nx * nz;
  const parts = [];
  /** Per lump: its cell, its slot, where its vertices are, and where it sits. */
  const lumps = [];
  let v = 0;
  for (let k = 0; k < cells; k++) {
    const i = k % nx, j = (k / nx) | 0;
    for (let s = 0; s < SLOTS; s++) {
      const g = lump(GFX, random, 0.42 + random() * 0.18);
      g.rotateY(random() * Math.PI * 2).rotateX((random() - 0.5) * 0.8);
      const x = i - nx / 2 + 0.15 + random() * 0.7, z = j - nz / 2 + 0.15 + random() * 0.7;
      const y = COAL_Y + 0.25 + (s >= 3 ? 0.4 : 0) + random() * 0.15;
      g.translate(x, y, z);
      const count = g.attributes.position.count;
      lumps.push({ k, s, from: v, count, at: [x, y, z], flick: random() * 10, tone: 0.8 + random() * 0.4 });
      v += count;
      parts.push(g);
    }
  }
  /** Merged by hand, keeping each lump's original positions to put back. */
  const pos = new Float32Array(v * 3), nrm = new Float32Array(v * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nrm.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const home = pos.slice();
  const base = new Float32Array(v * 3), glow = new Float32Array(v * 3);
  const position = new GFX.Float32BufferAttribute(pos, 3);
  const normal = new GFX.Float32BufferAttribute(nrm, 3);
  const make = (colors) => {
    const g = new GFX.BufferGeometry();
    g.setAttribute('position', position);
    g.setAttribute('normal', normal);
    g.setAttribute('color', new GFX.Float32BufferAttribute(colors, 3));
    g.computeBoundingSphere();
    return g;
  };
  const coals = new GFX.Mesh(make(base), new GFX.MeshStandardMaterial({ name: 'coals', color: 0xffffff, vertexColors: true, roughness: 0.95, metalness: 0 }));
  coals.name = 'coals';
  coals.receiveShadow = true;
  const shine = new GFX.Mesh(make(glow), new GFX.MeshBasicMaterial({
    name: 'coal-glow', color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, blending: GFX.AdditiveBlending,
  }));
  shine.name = 'coal-glow';
  shine.renderOrder = 3;
  frame.add(coals, shine);

  /** How many lumps each cell shows now. */
  const shown = new Int8Array(cells).fill(-1);
  let since = 1;
  let clock = 0;

  function place(fire) {
    let moved = false;
    for (let k = 0; k < cells; k++) {
      let n = 0;
      while (n < SLOTS && fire.fuel[k] >= SHOWS[n]) n += 1;
      if (n === shown[k]) continue;
      shown[k] = n;
      moved = true;
      for (let s = 0; s < SLOTS; s++) {
        const L = lumps[k * SLOTS + s];
        const on = s < n;
        for (let q = L.from; q < L.from + L.count; q++) {
          for (let a = 0; a < 3; a++) pos[q * 3 + a] = on ? home[q * 3 + a] : L.at[a];
        }
      }
    }
    if (moved) position.needsUpdate = true;
  }

  function paint(fire) {
    const air = fire.state.vent;
    for (const L of lumps) {
      const k = L.k;
      if (L.s >= shown[k]) continue;
      const lit = fire.lit[k];
      const p = fire.power(k);
      const fl = fire.flare[k];
      /** Ash comes over a coal as it burns: black, then a dusty gray. */
      const ash = Math.min(1, lit * 1.2) * (0.55 + 0.45 * Math.min(1, (2.4 - fire.fuel[k]) / 1.6));
      const g = (0.03 + ash * 0.3) * L.tone;
      const flick = 0.75 + 0.25 * Math.sin(clock * (3 + L.tone * 2) + L.flick) * Math.sin(clock * 1.7 + L.flick * 3);
      const heat = Math.min(1.6, p * 1.2 * (0.55 + 0.15 * air)) * flick + fl * 1.5;
      const r = Math.min(1.4, heat * 0.95), gg = Math.min(1, heat * heat * 0.3 + fl * 0.5), b = Math.min(1, heat ** 3 * 0.05 + fl * 0.3);
      /** The top of the lump glows less than its underside and its cracks; the normal's y says which is which. */
      for (let q = L.from; q < L.from + L.count; q++) {
        const up = nrm[q * 3 + 1];
        const cover = 0.45 + 0.55 * Math.max(0, -up + 0.4);
        base[q * 3] = g;
        base[q * 3 + 1] = g * 0.97;
        base[q * 3 + 2] = g * 0.94;
        glow[q * 3] = r * cover;
        glow[q * 3 + 1] = gg * cover;
        glow[q * 3 + 2] = b * cover;
      }
    }
    coals.geometry.attributes.color.needsUpdate = true;
    shine.geometry.attributes.color.needsUpdate = true;
  }

  return {
    update(dt, fire) {
      clock += dt;
      since += dt;
      if (since < 1 / 14) return;
      since = 0;
      place(fire);
      paint(fire);
    },
  };
}
