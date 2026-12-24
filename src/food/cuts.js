/**
 * What goes on the grill, by kind: its shape, how it is laid out for
 * searing, how thick it is to the heat, how much fat it has to give up, and
 * what color it is raw, cooked, browned and burnt, inside and out.
 *
 * Two families of shape. A slab — a steak, a patty, a chicken thigh, a bun,
 * a slice of cheese — is an outline in the plane, star-shaped round its
 * middle, stood up to a thickness with its edges rounded over; it lies on
 * one face or the other, and cooks through its thickness. A round — a
 * bratwurst, an ear of corn — lies along x, and rolls; it cooks from its skin
 * in toward its middle.
 *
 * Every piece's surface is laid out on a grid — its map — that the searing
 * is written to cell by cell: for a slab, its −y face and its +y face side by
 * side, each seen from straight above; for a round, unrolled, angle across
 * and length down. So a bar of the grate under a steak browns a line of
 * cells, the steak turned a quarter browns a line across it, and the map is
 * what is drawn on the steak, as a texture. Each cell knows where it is on
 * the piece and which way it faces, so it can be asked what is under it.
 *
 * Plain numbers, no GFX.
 */

import { hex, mix, ramp } from './color.js';
import { poledGrid, vertexNormals } from './mesh.js';
import { vnoise } from './noise.js';
import { solidFromBuffers } from '../geometry/slice.js';

/** How fine the maps are: cells to a unit. Eight is a cell an eighth of an inch across, finer than a bar of the grate. */
export const CELLS = 8;

/**
 * Doneness by the hottest each part has been — the way a cut face reads.
 * Beef goes from the purple-red of raw through red and rosy pink to tan and
 * gray-brown; chicken from glassy pink to white; pork from pink to the pale
 * of cooked sausage.
 */
const BEEF_INSIDE = ramp([
  [38, hex(0x9b2a3c)],
  [46, hex(0xb52f3e)],
  [52, hex(0xc93c49)],
  [56, hex(0xd65a63)],
  [60, hex(0xd98080)],
  [64, hex(0xcfa192)],
  [69, hex(0xb5978a)],
  [76, hex(0x9a7f71)],
]);
const GROUND_INSIDE = ramp([
  [40, hex(0xc0545a)],
  [55, hex(0xc96a6a)],
  [62, hex(0xc28f86)],
  [68, hex(0xa98374)],
  [74, hex(0x8f6c5c)],
]);
const CHICKEN_INSIDE = ramp([
  [45, hex(0xe9b0aa)],
  [60, hex(0xeec1b6)],
  [68, hex(0xf0dccd)],
  [74, hex(0xf3e6d6)],
  [90, hex(0xe7d4bd)],
]);
const PORK_INSIDE = ramp([
  [40, hex(0xe2a49b)],
  [58, hex(0xe6bcae)],
  [66, hex(0xecd5c6)],
  [76, hex(0xe9d6c4)],
]);

/** The outside as it sears: the sear goes 0 raw, 1 a deep crust, 1.6 dark, past 2.1 burnt. */
const BEEF_SEAR = ramp([
  [0, hex(0xab353a)],
  [0.25, hex(0x8a4c3c)],
  [0.55, hex(0x713e22)],
  [0.9, hex(0x5c3115)],
  [1.3, hex(0x502b11)],
  [1.7, hex(0x30190b)],
  [2.2, hex(0x120c08)],
]);
const GROUND_SEAR = ramp([
  [0, hex(0xc55a5c)],
  [0.25, hex(0x9a6150)],
  [0.55, hex(0x7f4d32)],
  [0.9, hex(0x613820)],
  [1.3, hex(0x452712)],
  [1.7, hex(0x2a180c)],
  [2.2, hex(0x120c08)],
]);
const SKIN_SEAR = ramp([
  [0, hex(0xecc9ad)],
  [0.3, hex(0xe6c08a)],
  [0.6, hex(0xd9a050)],
  [0.95, hex(0xb8742e)],
  [1.3, hex(0x87481c)],
  [1.7, hex(0x4a2810)],
  [2.2, hex(0x150d08)],
]);
const CASING_SEAR = ramp([
  [0, hex(0xd8b4a2)],
  [0.3, hex(0xcf9a72)],
  [0.6, hex(0xb8743f)],
  [1.0, hex(0x8c4d22)],
  [1.4, hex(0x5c3013)],
  [1.8, hex(0x2e190b)],
  [2.2, hex(0x120c08)],
]);
const KERNEL_SEAR = ramp([
  [0, hex(0xf0c847)],
  [0.35, hex(0xf2c640)],
  [0.7, hex(0xd99a2c)],
  [1.1, hex(0x9a5a1c)],
  [1.6, hex(0x4a2a10)],
  [2.2, hex(0x1a120a)],
]);
/** A bun's baked crust: golden from the oven already, and darker over the coals. */
const BUN_CRUST = ramp([
  [0, hex(0xc98a45)],
  [0.5, hex(0xb36f30)],
  [1.0, hex(0x86481c)],
  [1.5, hex(0x4e2810)],
  [2.1, hex(0x170e08)],
]);

const CRUMB_TOAST = ramp([
  [0, hex(0xeed6a6)],
  [0.35, hex(0xe6bf7a)],
  [0.7, hex(0xcf9348)],
  [1.05, hex(0xa9692a)],
  [1.45, hex(0x6c3a16)],
  [1.9, hex(0x2c1a0c)],
  [2.3, hex(0x140e0a)],
]);
const CHEESE = ramp([
  [0, hex(0xf6b52c)],
  [1, hex(0xf5ad22)],
  [1.6, hex(0xc77a1c)],
  [2.2, hex(0x5a3010)],
]);

/** Raw meat goes gray-brown on its outside where it has cooked but not browned. */
const COOKED_FACE = { beef: hex(0x8a6152), ground: hex(0x946a5a), chicken: hex(0xe8d2b8), pork: hex(0xdcb59a) };

/** Barbecue sauce, glossy and red-brown, going sticky and dark as its sugar cooks, and black when it burns. */
const SAUCE = ramp([
  [0, hex(0x7a2312)],
  [0.5, hex(0x6a1e0e)],
  [1.0, hex(0x4e1a0b)],
  [1.4, hex(0x33140a)],
  [1.8, hex(0x150c08)],
]);

/** Fat on a steak: creamy raw, rendering to amber and then to crisp brown where it sears. */
const FAT_SEAR = ramp([
  [0, hex(0xf2e4cf)],
  [0.5, hex(0xe8c58c)],
  [1.0, hex(0xc98a3e)],
  [1.5, hex(0x7c4519)],
  [2.2, hex(0x24130a)],
]);

/**
 * Where a steak's fat is, at (x, z) on either face, 0 to 1: the seams of
 * marbling through the eye, and the cap of fat that curls round one side.
 * Fixed for the piece; painted under the sear.
 */
export function fatAt(kind, x, z, face = 0) {
  if (kind !== 'steak') return 0;
  const outline = outlineOf(kind);
  const a = Math.atan2(z, x), r = Math.hypot(x, z), R = outline(a);
  if (r > R) return 0;
  const seam = Math.abs(vnoise(x * 1.5 + 9, z * 1.5 + 2, 3.1 + face * 0.2)) + 0.4 * Math.abs(vnoise(x * 4 + 1, z * 4 + 5, 7.7));
  let f = seam < 0.1 ? (1 - seam / 0.1) * 0.85 : 0;
  /** The seam of fat that rings the eye, between it and the cap muscle round the far side. */
  const side0 = Math.exp(-(Math.atan2(Math.sin(a - 2.4), Math.cos(a - 2.4)) ** 2) / 1.6);
  const ring = Math.abs(r / R - 0.66 - 0.04 * vnoise(x * 2, z * 2, 5.5));
  const broken = vnoise(x * 2.2 + 4, z * 2.2 + 8, 6.1);
  if (side0 > 0.25 && broken > -0.15 && ring < 0.022) f = Math.max(f, (1 - ring / 0.022) * 0.75 * Math.min(1, side0 * 1.6, (broken + 0.15) * 4));
  /** And the fine marbling: short white threads all through the eye. */
  const thread = Math.abs(vnoise(x * 5.5 + 2, z * 9 + 6, 2.9 + face * 0.3));
  if (thread < 0.08 && vnoise(x * 3 + 1, z * 3 + 3, 4.4) > 0) f = Math.max(f, 0.5 * Math.min(1, (1 - thread / 0.08) * 2));
  /** The cap: a band in from the edge, round the far side. */
  const side = Math.exp(-(Math.atan2(Math.sin(a - 2.4), Math.cos(a - 2.4)) ** 2) / 0.9);
  const band = (R - r) / Math.max(0.1, R);
  if (band < 0.14 * side + 0.02) f = Math.max(f, 0.85 * Math.min(1, (0.14 * side + 0.02 - band) * 40));
  else if (band < 0.2 * side + 0.03 && Math.abs(vnoise(x * 3, z * 3, 9)) < 0.15) f = Math.max(f, 0.5);
  return f;
}

/** A seeded little jitter per cell, so a crust browns in mottles rather than painted on. */
function jitter(i, j, seed = 0) {
  const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Outline radius by angle, round the middle: each kind its own silhouette. */
const OUTLINES = {
  /** A ribeye: the round eye, the cap curling round one side, a tail. */
  steak: (a) => {
    const base = 1 + 0.16 * Math.cos(a) * Math.cos(a) - 0.1 * Math.sin(a) ** 2;
    const tail = 0.13 * Math.exp(-((a - 2.7) ** 2) / 0.2);
    const notch = -0.07 * Math.exp(-((a + 1.9) ** 2) / 0.12);
    return 3.1 * base + tail * 3.1 + notch * 3.1 + 0.16 * vnoise(Math.cos(a) * 1.6 + 3, Math.sin(a) * 1.6 + 1, 0.5) + 0.05 * vnoise(Math.cos(a) * 5 + 2, Math.sin(a) * 5, 1.5);
  },
  patty: (a) => 2.25 + 0.08 * vnoise(Math.cos(a) * 2 + 1, Math.sin(a) * 2 + 7, 2.2) + 0.035 * vnoise(Math.cos(a) * 9 + 3, Math.sin(a) * 9, 4.4),
  thigh: (a) => {
    /** A boneless thigh, opened out: lobed, ragged, never round. */
    const lobe = 1 + 0.24 * Math.cos(a) ** 2 - 0.14 * Math.sin(2 * a + 0.6) + 0.08 * Math.cos(3 * a + 1.1);
    return 2.05 * lobe + 0.3 * vnoise(Math.cos(a) * 1.5 + 5, Math.sin(a) * 1.5 + 2, 3.3) + 0.06 * vnoise(Math.cos(a) * 7, Math.sin(a) * 7, 8.8);
  },
  bun: () => 2.45,
  cheese: (a) => {
    /** A square, corners just softened. */
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    return 1.7 / Math.max(c, s, 0.001) * (1 - 0.03 * (Math.min(c, s) / Math.max(c, s)) ** 4);
  },
};

/**
 * Every kind. `shape` slab or round; for a slab, its thickness `thick`,
 * how round its edge is (`edge`) and how domed its top (`dome`); for a round,
 * `length` and `radius`. `start` is how cold it comes out of the cooler.
 * `fat` is how much it has to render, `wet` how wet its outside starts.
 * `sear` paces its browning against meat's, and `meat` says which colors.
 */
export const KINDS = Object.freeze({
  steak: {
    name: 'ribeye', shape: 'slab', thick: 1.25, edge: 0.2, dome: 0.04, start: 8, fat: 0.6, wet: 1, sear: 1, meat: 'beef',
    /** The muscle fibers run along x: slicing across them is what makes a steak tender to eat. */
    grain: [1, 0, 0],
  },
  patty: { name: 'patty', shape: 'slab', thick: 0.78, edge: 0.28, dome: 0.14, start: 6, fat: 1, wet: 1, sear: 1.05, meat: 'ground' },
  thigh: { name: 'chicken thigh', shape: 'slab', thick: 0.95, edge: 0.32, dome: 0.22, start: 6, fat: 0.85, wet: 1, sear: 0.95, meat: 'chicken', skin: 1 },
  bun: { name: 'bun', shape: 'slab', thick: 0.55, edge: 0.3, dome: 1.25, start: 22, fat: 0, wet: 0, sear: 1.7, meat: 'bread', half: 'top' },
  heel: { name: 'bun', shape: 'slab', thick: 0.62, edge: 0.32, dome: 0.12, start: 22, fat: 0, wet: 0, sear: 1.7, meat: 'bread', half: 'bottom', outline: 'bun' },
  cheese: { name: 'cheese', shape: 'slab', thick: 0.09, edge: 0.03, dome: 0, start: 8, fat: 0, wet: 0, sear: 0.6, meat: 'cheese' },
  brat: { name: 'bratwurst', shape: 'round', length: 5.6, radius: 0.62, start: 6, fat: 0.7, wet: 0.7, sear: 1, meat: 'pork' },
  corn: { name: 'corn', shape: 'round', length: 7.2, radius: 0.95, start: 18, fat: 0, wet: 0.8, sear: 0.8, meat: 'corn', kernels: true },
});

export const KIND_NAMES = Object.freeze(Object.keys(KINDS));

const outlineOf = (kind) => OUTLINES[KINDS[kind].outline ?? kind];

/**
 * The height of a slab's top at a fraction `f` of the way out from the
 * middle (0) to the rim (1): its thickness, domed up in the middle, with a
 * little lumpiness for meat.
 */
function topHeight(def, f, a) {
  const lumps = def.meat === 'chicken' ? 0.16 * vnoise(Math.cos(a) * f * 2.2 + 1, Math.sin(a) * f * 2.2 + 4, 1.7) + 0.04 * vnoise(Math.cos(a) * f * 7, Math.sin(a) * f * 7, 3)
    : def.meat === 'beef' ? 0.025 * vnoise(Math.cos(a) * f * 4 + 2, Math.sin(a) * f * 4 + 9, 0.3) : 0;
  return def.thick + def.dome * def.thick * (1 - f * f) + lumps;
}

/**
 * A slab as a closed solid: rings round its outline from the top's middle,
 * out over its top, round its rounded edge and back in under its flat bottom.
 * The bottom sits at y = 0 and the middle of its outline at the origin.
 */
function slabSolid(kind) {
  const def = KINDS[kind];
  const outline = outlineOf(kind);
  const M = def.meat === 'cheese' ? 48 : 72;
  const TOP = 7, EDGE = def.meat === 'cheese' ? 3 : 7, BOTTOM = 6;
  const rows = [];
  /** Each row is a fraction out along the outline, and a height. */
  for (let j = 1; j <= TOP; j++) rows.push({ f: j / TOP, top: true });
  for (let j = 1; j < EDGE; j++) rows.push({ edge: j / EDGE });
  for (let j = BOTTOM; j >= 1; j--) rows.push({ f: j / BOTTOM, bottom: true });

  const points = [[0, topHeight(def, 0, 0), 0]];
  for (const row of rows) {
    for (let i = 0; i < M; i++) {
      const a = (i / M) * Math.PI * 2;
      const R = outline(a), e = Math.min(def.edge, R * 0.3), inner = R - e;
      const c = Math.cos(a), s = Math.sin(a);
      let r, y;
      if (row.top) {
        r = inner * row.f;
        y = topHeight(def, row.f, a);
      } else if (row.bottom) {
        r = inner * row.f;
        y = 0;
      } else {
        /** Round the edge: from the top's rim out and down a quarter circle, the wall, and a quarter circle in to the bottom's. */
        const top = topHeight(def, 1, a);
        const phi = row.edge * Math.PI;
        r = inner + e * Math.sin(phi);
        y = phi < Math.PI / 2 ? top - e + e * Math.cos(phi) : e + e * Math.cos(phi);
      }
      points.push([c * r, y, s * r]);
    }
  }
  points.push([0, 0, 0]);
  const positions = Float64Array.from(points.flat());
  /** The grid winds the first pole's fan one way: a top pole wants it the other. */
  const index = poledGrid(M, rows.length);
  const normals = vertexNormals(positions, index);
  return solidFromBuffers({ positions, normals, index, color: () => [1, 1, 1] });
}

/** A round's radius at `x` along it and angle `a` round it: a sausage's blunt ends, or the bumps of an ear's kernels. */
function roundRadius(def, x, a) {
  const half = def.length / 2;
  const R = def.radius;
  if (def.kernels) {
    /** An ear of corn: fatter at the stalk end, tapering, its ends blunt. */
    const t = (x + half) / def.length;
    const taper = 1 - 0.18 * t * t;
    const end = Math.min(1, (half - Math.abs(x)) / 0.35);
    const rows = 14, pitch = 0.3;
    const ka = Math.cos(a * rows), kx = Math.cos(((x + (Math.floor((a / (Math.PI * 2)) * rows) % 2) * pitch * 0.5) / pitch) * Math.PI * 2);
    const bump = 0.045 * Math.max(0, ka) * (0.5 + 0.5 * kx);
    return (R * taper + bump) * Math.sqrt(Math.max(0, end * (2 - end)));
  }
  const d = Math.abs(x) - (half - R);
  const cap = d > 0 ? Math.sqrt(Math.max(0, 1 - (d / R) ** 2)) : 1;
  const bend = 1 + 0.02 * vnoise(x * 1.3 + 4, a, 1);
  return R * cap * bend;
}

/** A round as a closed solid: rings round its length, its two ends closed to a point. */
function roundSolid(kind) {
  const def = KINDS[kind];
  const M = def.kernels ? 84 : 40, S = def.kernels ? 90 : 46;
  const half = def.length / 2;
  const points = [[-half, 0, 0]];
  for (let j = 1; j <= S; j++) {
    /** Bunched at the ends, where the curve is. */
    const t = j / (S + 1), u = 0.5 - 0.5 * Math.cos(t * Math.PI);
    const x = -half + u * def.length;
    for (let i = 0; i < M; i++) {
      const a = (i / M) * Math.PI * 2;
      const r = roundRadius(def, x, a);
      points.push([x, Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  points.push([half, 0, 0]);
  const positions = Float64Array.from(points.flat());
  const index = poledGrid(M, S);
  const normals = vertexNormals(positions, index);
  return solidFromBuffers({ positions, normals, index, color: () => [1, 1, 1] });
}

/** The solid for a kind, in its own frame: a slab's bottom at y = 0, a round's axis along x through the origin. */
export function cutSolid(kind) {
  return KINDS[kind].shape === 'slab' ? slabSolid(kind) : roundSolid(kind);
}

/** The box round a kind, in its own frame. */
export function bounds(kind) {
  const def = KINDS[kind];
  if (def.shape === 'round') return { x: def.length / 2, y: def.radius, z: def.radius };
  const outline = outlineOf(kind);
  let x = 0, z = 0;
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2, r = outline(a);
    x = Math.max(x, Math.abs(Math.cos(a) * r));
    z = Math.max(z, Math.abs(Math.sin(a) * r));
  }
  return { x, y: def.thick * (1 + def.dome), z };
}

/**
 * A kind's map: its grid, and for every cell where it sits on the piece
 * and which way it faces. Slab: the −y face on the left half, the +y face
 * on the right, each laid out in x and z. Round: angle across, length down.
 */
export function surfaceMap(kind) {
  const def = KINDS[kind];
  const b = bounds(kind);
  if (def.shape === 'slab') {
    const half = { w: Math.ceil(b.x * 2 * CELLS) + 2, h: Math.ceil(b.z * 2 * CELLS) + 2 };
    const w = half.w * 2, h = half.h;
    const n = w * h;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), inside = new Uint8Array(n);
    const outline = outlineOf(kind);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const top = i >= half.w;
        const x = ((i % half.w) + 0.5) / CELLS - half.w / 2 / CELLS;
        const z = (j + 0.5) / CELLS - half.h / 2 / CELLS;
        const k = j * w + i;
        const a = Math.atan2(z, x), R = outline(a), r = Math.hypot(x, z);
        inside[k] = r <= R ? 1 : 0;
        const f = Math.min(1, r / Math.max(1e-6, R - Math.min(def.edge, R * 0.3)));
        pos[k * 3] = x;
        pos[k * 3 + 1] = top ? topHeight(def, f, a) : 0;
        pos[k * 3 + 2] = z;
        nrm[k * 3 + 1] = top ? 1 : -1;
      }
    }
    return { kind, shape: 'slab', w, h, half, pos, nrm, inside, n };
  }
  const w = Math.round(Math.PI * 2 * def.radius * CELLS), h = Math.round(def.length * CELLS);
  const n = w * h;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), inside = new Uint8Array(n).fill(1);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const a = ((i + 0.5) / w) * Math.PI * 2;
      const x = -def.length / 2 + ((j + 0.5) / h) * def.length;
      const r = roundRadius(def, x, a);
      const k = j * w + i;
      pos[k * 3] = x;
      pos[k * 3 + 1] = Math.cos(a) * r;
      pos[k * 3 + 2] = Math.sin(a) * r;
      nrm[k * 3 + 1] = Math.cos(a);
      nrm[k * 3 + 2] = Math.sin(a);
    }
  }
  return { kind, shape: 'round', w, h, pos, nrm, inside, n };
}

/**
 * Where on a kind's map a point of its surface is drawn from, as texture
 * coordinates: `(x, y, z)` and its normal, in the piece's own frame. A
 * slab's top and bottom each come from their own half; its edge from
 * whichever face it is nearer.
 */
export function mapUV(kind, map, x, y, z, ny) {
  const def = KINDS[kind];
  if (def.shape === 'round') {
    let a = Math.atan2(z, y);
    if (a < 0) a += Math.PI * 2;
    return [a / (Math.PI * 2), 1 - (x + def.length / 2) / def.length];
  }
  const top = ny > 0.35 || (ny > -0.35 && y > def.thick / 2);
  /** The sides take their color from just in from the rim, so the rounded edge reads as one band, not rings. */
  if (Math.abs(ny) <= 0.35) {
    const r = Math.hypot(x, z);
    if (r > 1e-6) {
      /** From just in from the rim at the middle of the side to a little further in at its top and bottom, so the texture still runs smoothly over it. */
      const away = Math.min(1, Math.abs(y - def.thick / 2) / Math.max(0.05, def.thick / 2));
      const k = (outlineOf(kind)(Math.atan2(z, x)) * (0.95 - 0.08 * away)) / r;
      x *= k;
      z *= k;
    }
  }
  const hw = map.half.w, hh = map.half.h;
  const u = (x * CELLS + hw / 2) / hw, v = (z * CELLS + hh / 2) / hh;
  const cu = Math.max(0.5 / hw, Math.min(1 - 0.5 / hw, u));
  return [((top ? hw : 0) + cu * hw) / (hw * 2), 1 - Math.max(0, Math.min(1, v))];
}

/** Which way the cells of a map's cell `k` face, as a face of a slab: 0 its −y face, 1 its +y. */
export const faceOf = (map, k) => (map.shape === 'slab' ? ((k % map.w) >= map.half.w ? 1 : 0) : 0);

/**
 * The color of a cell of a piece's outside: how far it has seared, how far
 * the meat under it has cooked, the sauce on it and how far that has
 * cooked, a fleck of pepper or salt. Linear RGB.
 */
export function surfaceColor(kind, { brown = 0, cooked = 0, sauce = 0, caramel = 0, melt = 0, seed = 0, pepper = 0, salt = 0, fat = 0, cut = true, i = 0, j = 0 }, out = [0, 0, 0]) {
  const def = KINDS[kind];
  const wobble = 0.86 + 0.28 * jitter(i, j, seed);
  const b = brown * wobble;
  let c;
  if (def.meat === 'beef' || def.meat === 'ground') {
    const raw = (def.meat === 'beef' ? BEEF_SEAR : GROUND_SEAR)(0);
    c = (def.meat === 'beef' ? BEEF_SEAR : GROUND_SEAR)(b);
    /** Cooked but hardly browned reads gray-brown, not raw red. */
    if (b < 0.5) mix(c, mix(raw, COOKED_FACE[def.meat === 'beef' ? 'beef' : 'ground'], Math.min(1, cooked)), Math.max(0, 1 - b / 0.5) * 0.9, c);
  } else if (def.meat === 'chicken') {
    c = SKIN_SEAR(b);
    if (b < 0.3) mix(c, COOKED_FACE.chicken, Math.min(1, cooked) * (1 - b / 0.3) * 0.7, c);
  } else if (def.meat === 'pork') {
    c = CASING_SEAR(b);
  } else if (def.meat === 'corn') {
    /** Kernels char one by one, not as a sheet: a spotty pattern over the ear. */
    const spot = jitter(Math.floor(i / 2), Math.floor(j / 2.5), seed + 3);
    c = KERNEL_SEAR(b * (0.55 + spot * 0.9));
  } else if (def.meat === 'bread') {
    c = cut ? CRUMB_TOAST(b) : BUN_CRUST(b);
  } else {
    c = CHEESE(b + melt * 0.1);
  }
  out[0] = c[0];
  out[1] = c[1];
  out[2] = c[2];
  /** Fat shows pale on raw meat; seared, it browns into the crust and all but disappears. */
  if (fat > 0) mix(out, FAT_SEAR(b * 0.9), fat * (1 - Math.min(0.85, b * 0.8)), out);
  if (sauce > 0.02) mix(out, SAUCE(caramel), Math.min(1, sauce) * 0.92, out);
  /**
   * Grains of pepper and flakes of salt, scattered by a jitter over pairs of
   * pixels so each is big enough to see from across the table: a pinch is a
   * visible dusting, a second pinch more, up to a heavy hand. Seared, salt
   * melts into the crust and pepper toasts darker.
   */
  const r = jitter(i >> 1, j >> 1, seed + 11);
  const pep = Math.min(0.14, pepper * 0.06);
  const sal = Math.min(0.12, salt * 0.055) * (1 - Math.min(0.7, brown * 0.6));
  if (pepper > 0 && r < pep) {
    const k = jitter(i >> 1, j >> 1, seed + 23);
    mix(out, k < 0.5 ? [0.018, 0.014, 0.012] : [0.09, 0.06, 0.04], 0.9, out);
  } else if (salt > 0 && r > 1 - sal) mix(out, [0.95, 0.94, 0.9], 0.7, out);
  return out;
}

/** The color inside a piece of `kind` that has been as hot as `peak`, for a face the knife makes. */
export function insideColor(kind, peak, x = 0, y = 0, z = 0) {
  const def = KINDS[kind];
  const m = 1 + 0.04 * vnoise(x * 7.1 + 3.3, y * 7.1 + 8.1, z * 7.1 + 1.7);
  let c;
  if (def.meat === 'beef') {
    c = BEEF_INSIDE(peak);
    /** Marbling: thin seams of fat through a ribeye, pale against the red. */
    const seam = Math.abs(vnoise(x * 1.6 + 9, y * 4 + 2, z * 1.6 + 5)) + 0.35 * Math.abs(vnoise(x * 6 + 1, y * 6, z * 6 + 3));
    const gate = vnoise(x * 1.1 + 4, y * 2 + 7, z * 1.1 + 2);
    if (gate > -0.25 && seam < 0.1) c = mix(c, hex(0xf0dfc8), 0.7 * Math.min(1, (gate + 0.25) * 3) * (1 - seam / 0.1));
  } else if (def.meat === 'ground') c = GROUND_INSIDE(peak);
  else if (def.meat === 'chicken') c = CHICKEN_INSIDE(peak);
  else if (def.meat === 'pork') c = PORK_INSIDE(peak);
  else if (def.meat === 'corn') c = hex(0xf4d36a);
  else if (def.meat === 'bread') c = hex(0xf0dcae);
  else c = hex(0xf6b52c);
  return [c[0] * m, c[1] * m, c[2] * m];
}
