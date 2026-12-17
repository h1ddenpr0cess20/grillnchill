/**
 * The patio round the grill: the cedar table everything stands on, the
 * fence behind it with a string of bulbs along the top, and the things on
 * the table — the chimney starter, the sheet pan the raw food waits on, the
 * jar of sauce with its brush, the probe thermometer, the tongs, the cooler.
 *
 * Each is built in its own frame, standing on y = 0; the kitchen puts them
 * where the layout says.
 */

import { cast } from './cast.js';
import { extrude, roundRect } from './sdf.js';
import { merge } from './merge.js';
import { brushed, cedar, fence, sackLabel, sauceLabel, walnut } from './textures.js';

/** The chimney: its radius, its height, and how high the coals in it come when it is full. */
export const CHIMNEY = Object.freeze({ r: 3.1, h: 10.5, full: 8.6 });
/** The sheet pan: its size inside the rim, and the rim's height. */
export const TRAY = Object.freeze({ w: 13.5, d: 9.2, rim: 0.7 });

/** A lump of charcoal: an icosahedron pushed about, indexed, its normals its own. */
export function lump(GFX, random, size = 0.45) {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const sx = size * (0.8 + random() * 0.5), sy = size * (0.55 + random() * 0.35), sz = size * (0.8 + random() * 0.5);
  /** Unwelded, each face its own three corners, for the hard facets of broken charcoal. */
  const pos = [], nrm = [];
  const pts = v.map(([x, y, z]) => {
    const l = Math.hypot(x, y, z), j = 0.75 + random() * 0.5;
    return [(x / l) * sx * j, (y / l) * sy * j, (z / l) * sz * j];
  });
  for (const [a, b, c] of f) {
    const A = pts[a], B = pts[b], C = pts[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const P of [A, B, C]) {
      pos.push(...P);
      nrm.push(nx, ny, nz);
    }
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new GFX.Float32BufferAttribute(nrm, 3));
  return g;
}

/**
 * The table: cedar boards running left to right on two deep aprons, wide
 * and deep enough that its edges are never in shot except along the front.
 */
export function buildTable(GFX, { w = 120, d = 64 } = {}) {
  const map = cedar(GFX);
  if (map) map.repeat.set(w / 40, d / 40);
  const top = new GFX.Mesh(new GFX.BoxGeometry(w, 1.6, d), new GFX.MeshPhysicalMaterial({
    name: 'table', color: map ? 0xffffff : 0xa66a44, map, roughness: 0.62, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.6,
  }));
  top.name = 'table';
  top.position.y = -0.8;
  top.receiveShadow = true;
  const group = new GFX.Group();
  group.name = 'table';
  group.add(top);
  const apron = new GFX.Mesh(new GFX.BoxGeometry(w, 3.2, 1.4), new GFX.MeshStandardMaterial({ name: 'table-apron', color: 0x6a3b22, roughness: 0.7 }));
  apron.name = 'table-apron';
  apron.position.set(0, -3.2, d / 2 - 1.6);
  group.add(apron);
  return { group, w, d };
}

/**
 * The fence: weathered boards standing behind the table, a cap rail along
 * the top, and the string of bulbs looped along over it — little glowing
 * globes on a dark wire, each with a bit of a halo.
 */
export function buildFence(GFX, { w = 140, h = 34 } = {}) {
  const group = new GFX.Group();
  group.name = 'fence';
  const map = fence(GFX);
  if (map) map.repeat.set(w / 36, 1);
  const boards = new GFX.Mesh(new GFX.PlaneGeometry(w, h), new GFX.MeshStandardMaterial({
    name: 'fence', color: map ? 0xffffff : 0x5c4638, map, roughness: 0.9, metalness: 0,
  }));
  boards.name = 'fence';
  boards.position.y = h / 2 - 6;
  boards.receiveShadow = true;
  group.add(boards);
  const wood = new GFX.MeshStandardMaterial({ name: 'fence-rail', color: 0x4d382c, roughness: 0.85 });
  const cap = new GFX.Mesh(new GFX.BoxGeometry(w, 0.8, 1.6), wood);
  cap.name = 'fence-cap';
  cap.position.set(0, h - 6 + 0.4, 0.4);
  group.add(cap);

  /** The bulbs, swagged between hooks along the cap. */
  const wire = [];
  const bulbs = [];
  const span = 18, sag = 2.4, top = h - 6 + 1.6;
  for (let x = -w / 2; x < w / 2 - 0.1; x += 0.6) {
    const t = ((((x + w / 2) % span) + span) % span) / span;
    wire.push([x, top - sag * 4 * t * (1 - t), 2.2]);
  }
  const segs = [];
  for (let i = 1; i < wire.length; i++) {
    const [ax, ay, az] = wire[i - 1], [bx, by] = wire[i];
    const len = Math.hypot(bx - ax, by - ay);
    segs.push(new GFX.CylinderGeometry(0.05, 0.05, len, 4).rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).translate((ax + bx) / 2, (ay + by) / 2, az));
  }
  const cord = new GFX.Mesh(merge(GFX, segs), new GFX.MeshBasicMaterial({ name: 'light-cord', color: 0x111111 }));
  cord.name = 'light-cord';
  group.add(cord);
  const glass = new GFX.MeshBasicMaterial({ name: 'bulb', color: 0xffd79a });
  const halo = new GFX.MeshBasicMaterial({ name: 'bulb-halo', color: 0xffb35c, transparent: true, opacity: 0.22, depthWrite: false, blending: GFX.AdditiveBlending });
  const parts = [], halos = [];
  for (let x = -w / 2 + span / 4; x < w / 2; x += span / 4) {
    const t = ((((x + w / 2) % span) + span) % span) / span;
    const y = top - sag * 4 * t * (1 - t) - 0.9;
    parts.push(new GFX.SphereGeometry(0.42, 12, 8).scale(1, 1.25, 1).translate(x, y, 2.2));
    halos.push(new GFX.SphereGeometry(1.1, 12, 8).translate(x, y, 2.2));
    bulbs.push([x, y, 2.2]);
  }
  const lamps = new GFX.Mesh(merge(GFX, parts), glass);
  lamps.name = 'bulbs';
  const glow = new GFX.Mesh(merge(GFX, halos), halo);
  glow.name = 'bulb-halos';
  glow.renderOrder = 5;
  group.add(lamps, glow);
  return { group, bulbs };
}

/**
 * The chimney starter: a steel tube with a ring of air holes round its
 * foot, a heat shield and a wooden handle up one side, and — once it is
 * filled — the top layer of coals showing in its mouth.
 */
export function buildChimney(GFX, random) {
  const group = new GFX.Group();
  group.name = 'chimney';
  const steel = new GFX.MeshStandardMaterial({ name: 'chimney-steel', color: 0xb4b6b8, map: brushed(GFX, 256, '#a8a8a8'), roughness: 0.42, metalness: 0.9 });
  const soot = new GFX.MeshStandardMaterial({ name: 'chimney-inside', color: 0x141210, roughness: 0.9, metalness: 0.2, side: GFX.BackSide });
  const { r, h } = CHIMNEY;
  const tube = new GFX.Mesh(new GFX.CylinderGeometry(r, r, h, 40, 1, true).translate(0, h / 2, 0), steel);
  tube.name = 'chimney-tube';
  tube.castShadow = true;
  const inside = new GFX.Mesh(new GFX.CylinderGeometry(r - 0.06, r - 0.06, h, 40, 1, true).translate(0, h / 2, 0), soot);
  inside.name = 'chimney-inside';
  const lip = new GFX.Mesh(new GFX.TorusGeometry(r, 0.09, 6, 48).rotateX(Math.PI / 2).translate(0, h, 0), steel);
  lip.name = 'chimney-lip';
  group.add(tube, inside, lip);
  /** The air holes: dark ovals round the bottom. */
  const holes = [];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    holes.push(new GFX.CircleGeometry(0.42, 12).scale(1, 1.3, 1).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * (r + 0.01), 1.4, Math.sin(a) * (r + 0.01)));
  }
  const vents = new GFX.Mesh(merge(GFX, holes), new GFX.MeshBasicMaterial({ name: 'chimney-holes', color: 0x080605 }));
  vents.name = 'chimney-holes';
  group.add(vents);
  /** The shield and the handle, out on the cook's side. */
  const shield = new GFX.Mesh(new GFX.CylinderGeometry(r + 0.5, r + 0.5, h * 0.7, 24, 1, true, -0.5, 1.0).translate(0, h * 0.5, 0), steel);
  shield.name = 'chimney-shield';
  const bracket = new GFX.Mesh(merge(GFX, [h * 0.28, h * 0.78].map((y) => new GFX.BoxGeometry(1.7, 0.18, 0.5).translate(r + 1.0, y, 0))), steel);
  bracket.name = 'chimney-bracket';
  const handle = new GFX.Mesh(new GFX.CylinderGeometry(0.42, 0.42, h * 0.62, 16).translate(r + 1.75, h * 0.53, 0), new GFX.MeshPhysicalMaterial({
    name: 'chimney-handle', color: 0xffffff, map: walnut(GFX, { width: 128, height: 256, seed: 7 }), roughness: 0.45, clearcoat: 0.4,
  }));
  handle.name = 'chimney-handle';
  handle.castShadow = true;
  group.add(shield, bracket, handle);

  /** The coals at the top: a heap of lumps, colored by how far they have caught. */
  const parts = [];
  for (let k = 0; k < 26; k++) {
    const a = random() * Math.PI * 2, d = Math.sqrt(random()) * (r - 0.55);
    parts.push(lump(GFX, random, 0.55).translate(Math.cos(a) * d, random() * 0.5, Math.sin(a) * d));
  }
  const heapGeo = merge(GFX, parts);
  const heap = new GFX.Mesh(heapGeo, new GFX.MeshStandardMaterial({ name: 'chimney-coals', color: 0x1a1816, roughness: 0.95, metalness: 0 }));
  heap.name = 'chimney-coals';
  const glow = new GFX.Mesh(heapGeo, new GFX.MeshBasicMaterial({ name: 'chimney-glow', color: 0x000000, transparent: true, depthWrite: false, blending: GFX.AdditiveBlending }));
  glow.name = 'chimney-glow';
  glow.renderOrder = 4;
  const coals = new GFX.Group();
  coals.add(heap, glow);
  coals.position.y = CHIMNEY.full;
  group.add(coals);

  return {
    group, handleAt: [r + 1.75, h * 0.53, 0],
    /** How full it is, 0 to 1, and how far the coals in it have caught. */
    show(full, lit) {
      coals.visible = full > 0.02;
      coals.position.y = 0.6 + (CHIMNEY.full - 0.6) * full;
      const ash = Math.max(0, lit - 0.6) / 0.4;
      heap.material.color.setRGB(0.1 + ash * 0.35, 0.095 + ash * 0.33, 0.09 + ash * 0.3);
      glow.material.color.setRGB(Math.min(1, lit ** 1.6 * 1.1) * 0.9, lit ** 2.2 * 0.34, lit ** 3 * 0.05);
    },
  };
}

/**
 * The sheet pan the raw food waits on: brushed aluminum with a rolled rim,
 * parchment on its floor.
 */
export function buildTray(GFX) {
  const group = new GFX.Group();
  group.name = 'tray';
  const { w, d, rim } = TRAY;
  const field = (x, y, z) => {
    const outer = extrude(roundRect(x, z, w + 0.6, d + 0.6, 0.6), y, 0, rim, 0.1);
    const inner = extrude(roundRect(x, z, w + 0.3, d + 0.3, 0.45), y, 0.08, rim + 1, 0.08);
    const lip = Math.hypot(roundRect(x, z, w + 0.6, d + 0.6, 0.6), y - rim) - 0.12;
    return Math.min(Math.max(outer, -inner), lip);
  };
  const geo = cast(GFX, { distance: field, from: [-w / 2 - 0.6, -0.1, -d / 2 - 0.6], to: [w / 2 + 0.6, rim + 0.3, d / 2 + 0.6], step: 0.12 });
  const pan = new GFX.Mesh(geo, new GFX.MeshStandardMaterial({ name: 'tray', color: 0xd6d8da, map: brushed(GFX, 256, '#c4c4c4'), roughness: 0.38, metalness: 0.85 }));
  pan.name = 'tray';
  pan.receiveShadow = true;
  pan.castShadow = true;
  const paper = new GFX.Mesh(new GFX.PlaneGeometry(w - 0.6, d - 0.8).rotateX(-Math.PI / 2).translate(0, 0.1, 0), new GFX.MeshStandardMaterial({ name: 'parchment', color: 0xe9dcc0, roughness: 0.85 }));
  paper.name = 'parchment';
  paper.receiveShadow = true;
  group.add(pan, paper);
  return { group, floor: 0.11 };
}

/**
 * The barbecue sauce: a squat glass jar of it, mahogany-dark, with its
 * label round the front and a basting brush standing in it.
 */
export function buildSauce(GFX) {
  const group = new GFX.Group();
  group.name = 'sauce';
  const lathe = (points) => new GFX.LatheGeometry(points.map(([x, y]) => new GFX.Vector2(x, y)), 40);
  /**
   * The glass: up the outside, over a rounded lip and back down the inside
   * of the neck to the sauce, so it has a wall to look into rather than an
   * open lathe that shows the table through its mouth.
   */
  const jar = new GFX.Mesh(lathe([[0, 0], [1.5, 0], [1.62, 0.15], [1.65, 2.6], [1.45, 2.9], [1.45, 3.1], [1.42, 3.2], [1.36, 3.22], [1.31, 3.16], [1.31, 2.92], [1.33, 2.8]]),
    new GFX.MeshPhysicalMaterial({ name: 'sauce-jar', color: 0x3c120a, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }));
  jar.name = 'sauce-jar';
  jar.castShadow = true;
  /**
   * The sauce itself, filled to the shoulder: a thick, glossy surface that
   * creeps a little way up the glass, with a darker smear on the inside of
   * the neck where the brush has been wiped.
   */
  const sauce = new GFX.Mesh(lathe([[1.335, 2.86], [1.3, 2.81], [1.18, 2.79], [0.6, 2.78], [0, 2.78]]),
    new GFX.MeshPhysicalMaterial({ name: 'sauce', color: 0x5c1a0c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3, sheenColor: 0x8a2c14 }));
  sauce.name = 'sauce';
  const smear = new GFX.Mesh(new GFX.CylinderGeometry(1.305, 1.305, 0.34, 40, 1, true, Math.PI * 0.3, Math.PI * 0.5).translate(0, 3.0, 0),
    new GFX.MeshPhysicalMaterial({ name: 'sauce-smear', color: 0x4a1409, roughness: 0.25, clearcoat: 0.8, side: GFX.DoubleSide }));
  smear.name = 'sauce-smear';
  group.add(sauce, smear);
  const label = new GFX.Mesh(new GFX.CylinderGeometry(1.67, 1.67, 1.5, 40, 1, true, -Math.PI * 0.55, Math.PI * 1.1).translate(0, 1.35, 0),
    new GFX.MeshStandardMaterial({ name: 'sauce-label', color: 0xffffff, map: sauceLabel(GFX), roughness: 0.6 }));
  label.name = 'sauce-label';
  label.rotation.y = Math.PI / 2;
  group.add(jar, label);
  const brush = new GFX.Group();
  brush.name = 'basting-brush';
  const handle = new GFX.Mesh(new GFX.CylinderGeometry(0.16, 0.2, 6.4, 12).translate(0, 3.2, 0), new GFX.MeshPhysicalMaterial({
    name: 'brush-handle', color: 0xffffff, map: walnut(GFX, { width: 64, height: 256, seed: 17 }), roughness: 0.5, clearcoat: 0.3,
  }));
  handle.name = 'brush-handle';
  const ferrule = new GFX.Mesh(new GFX.CylinderGeometry(0.32, 0.28, 0.6, 16).translate(0, 0.1, 0), new GFX.MeshStandardMaterial({ name: 'brush-ferrule', color: 0xc9a25a, roughness: 0.3, metalness: 1 }));
  const bristles = new GFX.Mesh(new GFX.CylinderGeometry(0.3, 0.42, 1.1, 16).translate(0, -0.75, 0), new GFX.MeshStandardMaterial({ name: 'brush-bristles', color: 0x5a1a0d, roughness: 0.8 }));
  handle.castShadow = true;
  brush.add(handle, ferrule, bristles);
  brush.position.set(0.3, 2.6, 0);
  brush.rotation.z = -0.25;
  group.add(brush);
  return { group, brush, rest: { x: 0.3, y: 2.6, z: 0, tilt: -0.25 } };
}

/**
 * The probe thermometer: a steel spike on a little round head with a
 * readout, lying on the table until it is put into something.
 */
export function buildProbe(GFX) {
  const group = new GFX.Group();
  group.name = 'probe';
  const steel = new GFX.MeshStandardMaterial({ name: 'probe-steel', color: 0xdadcde, roughness: 0.2, metalness: 1 });
  const spike = new GFX.Mesh(new GFX.CylinderGeometry(0.06, 0.09, 4.2, 10).translate(0, -2.1, 0), steel);
  spike.name = 'probe-spike';
  const head = new GFX.Mesh(new GFX.CylinderGeometry(0.85, 0.85, 0.5, 24).rotateX(Math.PI / 2), new GFX.MeshPhysicalMaterial({ name: 'probe-head', color: 0xb8322a, roughness: 0.35, clearcoat: 0.6 }));
  head.name = 'probe-head';
  head.position.y = 0.3;
  const screen = new GFX.Mesh(new GFX.PlaneGeometry(1.1, 0.6), new GFX.MeshBasicMaterial({ name: 'probe-screen', color: 0x9fd6a0 }));
  screen.name = 'probe-screen';
  screen.position.set(0, 0.35, 0.26);
  group.add(spike, head, screen);
  spike.castShadow = head.castShadow = true;
  return { group };
}

/** The tongs: two long steel arms hinged at a ring, scalloped tips, red silicone grips. */
export function buildTongs(GFX) {
  const group = new GFX.Group();
  group.name = 'tongs';
  const steel = new GFX.MeshStandardMaterial({ name: 'tongs-steel', color: 0xd0d2d4, map: brushed(GFX, 128, '#c0c0c0'), roughness: 0.25, metalness: 1 });
  const grip = new GFX.MeshPhysicalMaterial({ name: 'tongs-grip', color: 0x8e221b, roughness: 0.5, clearcoat: 0.3 });
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new GFX.Group();
    const bar = new GFX.Mesh(new GFX.BoxGeometry(0.42, 0.08, 9.5).translate(0, 0, -4.75), steel);
    const tip = new GFX.Mesh(new GFX.BoxGeometry(0.7, 0.3, 0.9).translate(0, -0.12 * s, -9.6), steel);
    const sleeve = new GFX.Mesh(new GFX.BoxGeometry(0.5, 0.16, 3.4).translate(0, 0, -1.9), grip);
    bar.castShadow = tip.castShadow = true;
    arm.add(bar, tip, sleeve);
    arm.position.y = s * 0.3;
    group.add(arm);
    arms.push({ arm, s });
  }
  const ring = new GFX.Mesh(new GFX.TorusGeometry(0.5, 0.08, 6, 16), steel);
  ring.position.z = 0.3;
  group.add(ring);
  return {
    group,
    /** How far the arms are open, 0 shut on something to 1 wide. */
    open(k) {
      for (const { arm, s } of arms) arm.rotation.x = s * (0.02 + 0.06 * k);
    },
  };
}

/**
 * The cooler at the end of the table: a red-and-cream box with a lid, the
 * word on its side, and a cold can sweating on top. This is the "chill".
 */
export function buildCooler(GFX) {
  const group = new GFX.Group();
  group.name = 'cooler';
  const W = 15, D = 9.5, H = 9.2;
  const body = new GFX.Mesh(cast(GFX, {
    distance: (x, y, z) => extrude(roundRect(x, z, W, D, 1.4), y, 0, H, 0.8),
    from: [-W / 2 - 0.3, -0.3, -D / 2 - 0.3], to: [W / 2 + 0.3, H + 0.3, D / 2 + 0.3], step: 0.3,
  }), new GFX.MeshPhysicalMaterial({ name: 'cooler-body', color: 0x2f5f74, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
  body.name = 'cooler-body';
  body.castShadow = true;
  const lid = new GFX.Mesh(cast(GFX, {
    distance: (x, y, z) => extrude(roundRect(x, z, W + 0.3, D + 0.3, 1.5), y, H - 0.2, H + 1.6, 0.7),
    from: [-W / 2 - 0.5, H - 0.5, -D / 2 - 0.5], to: [W / 2 + 0.5, H + 2, D / 2 + 0.5], step: 0.3,
  }), new GFX.MeshPhysicalMaterial({ name: 'cooler-lid', color: 0xefe6d2, roughness: 0.5, clearcoat: 0.3 }));
  lid.name = 'cooler-lid';
  lid.castShadow = true;
  group.add(body, lid);
  const can = new GFX.Group();
  can.name = 'can';
  const tin = new GFX.Mesh(new GFX.CylinderGeometry(1.05, 1.05, 4.6, 32).translate(0, 2.3, 0), new GFX.MeshPhysicalMaterial({
    name: 'can', color: 0xffffff, map: sackLabel(GFX), roughness: 0.25, metalness: 0.4, clearcoat: 1,
  }));
  tin.name = 'can-body';
  tin.castShadow = true;
  const top = new GFX.Mesh(new GFX.CylinderGeometry(0.92, 1.05, 0.25, 32).translate(0, 4.72, 0), new GFX.MeshStandardMaterial({ name: 'can-top', color: 0xd0d0d0, roughness: 0.2, metalness: 1 }));
  can.add(tin, top);
  can.position.set(3.5, H + 1.6, 0.5);
  group.add(can);
  return { group, can, size: [W, H + 1.6 + 4.9, D] };
}

/**
 * A paper sack of lump charcoal, slumped against the fence: just there, the
 * way it would be.
 */
export function buildSack(GFX) {
  const W = 8, D = 4.6, H = 12;
  const geo = cast(GFX, {
    distance: (x, y, z) => {
      const pinch = 1 - 0.18 * Math.max(0, (y - H * 0.75) / (H * 0.25));
      return extrude(roundRect(x / pinch, z, W, D * (1 - 0.12 * (y / H)), 1.8), y, 0, H, 0.9);
    },
    from: [-W / 2 - 0.4, -0.3, -D / 2 - 0.4], to: [W / 2 + 0.4, H + 0.4, D / 2 + 0.4], step: 0.3,
  });
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / W + 0.5;
    uv[i * 2 + 1] = p.getY(i) / H;
  }
  geo.setAttribute('uv', new GFX.Float32BufferAttribute(uv, 2));
  const sack = new GFX.Mesh(geo, new GFX.MeshStandardMaterial({ name: 'sack', color: 0xffffff, map: sackLabel(GFX), roughness: 0.92 }));
  sack.name = 'sack';
  sack.castShadow = true;
  const group = new GFX.Group();
  group.name = 'sack';
  group.add(sack);
  return { group };
}
