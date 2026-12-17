/**
 * Things on the counter round the job: a folded tea towel, which is only
 * there to be there — a kitchen with nothing in it but the job looks like a
 * stage — and the pepper mill, the little pot of salt and the butter, which
 * the cook reaches for.
 */

import { cast } from './cast.js';
import { extrude, planarUV, roundRect } from './sdf.js';
import { flakes, towel, walnut } from './textures.js';
import { floorFrom } from './floor.js';

const v2 = (GFX, points) => points.map(([x, y]) => new GFX.Vector2(x, y));

/** Glazes and metals the props share. */
function finishes(GFX) {
  return {
    gold: new GFX.MeshStandardMaterial({ name: 'gilt', color: 0xd8b26a, roughness: 0.28, metalness: 1 }),
    green: new GFX.MeshPhysicalMaterial({
      name: 'green-glaze', color: 0x1f3d30, roughness: 0.22, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.12,
    }),
    cream: new GFX.MeshPhysicalMaterial({
      name: 'cream-glaze', color: 0xf3ecdd, roughness: 0.26, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.15,
    }),
  };
}

/**
 * A linen towel folded in three: three soft layers, each a hair in from the
 * one under it, and the rolled edge of the cloth where each one folds back on
 * the next — on alternate sides, the way a fold goes. Cast in one piece, so
 * the cloth is soft at every edge.
 */
export function buildTowel(GFX) {
  const W = 7.2, D = 3.6, T = 0.13;
  const map = towel(GFX);
  if (map) {
    map.repeat.set(1, 1);
    map.offset.set(0.5, 0.5);
  }
  const cloth = new GFX.MeshStandardMaterial({
    name: 'towel', color: map ? 0xffffff : 0xece3cf, map, bumpMap: map, bumpScale: 0.6, roughness: 0.96, metalness: 0,
  });
  const distance = (x, y, z) => {
    let d = Infinity;
    for (let k = 0; k < 3; k++) {
      const w = W - k * 0.1, depth = D - k * 0.06;
      /** Each layer sags a touch toward its middle, and the cloth is never quite flat. */
      const lift = k * (T - 0.012) - 0.012 * Math.cos((x / w) * Math.PI) * k;
      d = Math.min(d, extrude(roundRect(x, z, w, depth, 0.18), y, lift, lift + T, T * 0.48));
      if (k > 0) {
        /** The fold: a rolled edge joining this layer to the one under it. */
        const side = k % 2 ? 1 : -1;
        const fold = Math.hypot(x - side * (w / 2 - T * 0.7), y - lift) - T * 0.92;
        d = Math.min(d, Math.max(fold, Math.abs(z) - depth / 2 + 0.1, -side * x + side * (w / 2 - T * 0.7)));
      }
    }
    return d;
  };
  const geometry = planarUV(GFX, cast(GFX, { distance, from: [-3.8, -0.1, -2], to: [3.8, 0.55, 2], step: 0.075 }));
  /** Laid on so the painted towel covers the top layer edge to edge. */
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W, -uv.getY(i) / D);
  const group = new GFX.Group();
  group.name = 'towel';
  const mesh = new GFX.Mesh(geometry, cloth);
  mesh.name = 'towel-fold';
  group.add(mesh);
  return { group };
}

/**
 * A pepper mill turned from walnut: a flared foot with a brass band, a waist
 * to hold it by, the body swelling to the shoulder, and a domed crown with a
 * brass finial that turns it.
 */
export function buildMill(GFX) {
  const grain = walnut(GFX);
  if (grain) grain.repeat.set(2, 1);
  const wood = new GFX.MeshPhysicalMaterial({
    name: 'mill-wood', color: grain ? 0xffffff : 0x4a2f1d, map: grain, roughness: 0.38, metalness: 0,
    clearcoat: 0.55, clearcoatRoughness: 0.3,
  });
  const { gold } = finishes(GFX);
  const body = new GFX.Mesh(new GFX.LatheGeometry(v2(GFX, [
    [0, 0], [0.96, 0], [1.0, 0.06], [1.0, 0.34], [0.9, 0.46], [0.8, 0.8], [0.74, 1.4], [0.74, 2.1],
    [0.8, 2.7], [0.9, 3.2], [0.96, 3.55], [0.96, 3.72], [0.88, 3.82], [0.66, 3.86],
  ]), 40), wood);
  body.name = 'mill-body';
  const crown = new GFX.Mesh(new GFX.LatheGeometry(v2(GFX, [
    [0.62, 3.84], [0.76, 3.9], [0.82, 4.05], [0.78, 4.3], [0.6, 4.58], [0.36, 4.76], [0.16, 4.84], [0, 4.86],
  ]), 40), wood);
  crown.name = 'mill-crown';
  const band = new GFX.Mesh(new GFX.CylinderGeometry(1.005, 1.005, 0.16, 40, 1, true), gold);
  band.name = 'mill-band';
  band.position.y = 0.22;
  const seam = new GFX.Mesh(new GFX.TorusGeometry(0.72, 0.035, 8, 40), gold);
  seam.name = 'mill-seam';
  seam.rotation.x = Math.PI / 2;
  seam.position.y = 3.86;
  const knob = new GFX.Mesh(new GFX.SphereGeometry(0.2, 16, 10), gold);
  knob.name = 'mill-knob';
  knob.scale.set(1, 0.8, 1);
  knob.position.y = 4.98;
  const stem = new GFX.Mesh(new GFX.CylinderGeometry(0.08, 0.12, 0.18, 12), gold);
  stem.name = 'mill-stem';
  stem.position.y = 4.88;
  const group = new GFX.Group();
  group.name = 'pepper-mill';
  group.add(body, crown, band, seam, stem, knob);
  return { group, height: 5 };
}

/**
 * A pinch pot of flaky salt: green glaze outside, cream inside, a gilt line
 * round the rim, and a heap of flakes in it.
 */
export function buildSaltDish(GFX) {
  const { gold, green, cream } = finishes(GFX);
  /** One wall, out and up the outside, then down the inside: two glazes, so two turnings. */
  const outside = new GFX.Mesh(new GFX.LatheGeometry(v2(GFX, [
    [0, 0], [0.9, 0], [0.98, 0.06], [1.0, 0.14], [1.26, 0.42], [1.42, 0.78], [1.48, 1.02],
  ]), 40), green);
  outside.name = 'salt-dish';
  const inside = new GFX.Mesh(new GFX.LatheGeometry(v2(GFX, [
    [1.48, 1.02], [1.36, 1.0], [1.28, 0.74], [1.08, 0.42], [0.7, 0.26], [0, 0.24],
  ]), 40), cream);
  inside.name = 'salt-dish-inside';
  const rim = new GFX.Mesh(new GFX.TorusGeometry(1.43, 0.045, 8, 48), gold);
  rim.name = 'salt-dish-rim';
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.02;

  const map = flakes(GFX);
  if (map) map.repeat.set(2, 2);
  const salt = new GFX.MeshStandardMaterial({
    name: 'salt', color: 0xffffff, map, bumpMap: map, bumpScale: 1.4, roughness: 0.7, metalness: 0,
  });
  const heap = new GFX.Mesh(new GFX.SphereGeometry(1.2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), salt);
  heap.name = 'salt';
  heap.scale.set(1, 0.34, 1);
  heap.position.y = 0.56;
  const group = new GFX.Group();
  group.name = 'salt';
  group.add(outside, inside, rim, heap);
  return { group, height: 1.1 };
}

/**
 * An empty ramekin, for whatever the cook has cut and wants to keep apart
 * until it goes in the pan: cream china with a green band and a gilt rim,
 * `radius` across the rim. Its contents hang off `group`, in its own frame,
 * poured into `dish`.
 */
export function buildRamekin(GFX, { name, radius = 1.5 }) {
  /** How deep it is drawn, for how wide: deep enough to hold half a potato, diced. */
  const DEEP = 1.15;
  const { gold, cream, green } = finishes(GFX);
  const outside = new GFX.Mesh(new GFX.LatheGeometry(v2(GFX, [
    [0, 0], [0.72, 0], [0.78, 0.05], [0.82, 0.12], [0.86, 0.7], [0.88, 0.84],
  ]), 40), cream);
  outside.name = `ramekin-${name}`;
  /** The inside, from the middle of the floor out and up to the rim. */
  const well = [[0, 0.18], [0.6, 0.2], [0.76, 0.3], [0.8, 0.82], [0.88, 0.84]];
  const inside = new GFX.Mesh(new GFX.LatheGeometry(v2(GFX, [...well].reverse()), 40), cream);
  inside.name = `ramekin-${name}-inside`;
  const band = new GFX.Mesh(new GFX.CylinderGeometry(0.865, 0.85, 0.12, 40, 1, true), green);
  band.name = `ramekin-${name}-band`;
  band.position.y = 0.6;
  const rim = new GFX.Mesh(new GFX.TorusGeometry(0.86, 0.035, 8, 48), gold);
  rim.name = `ramekin-${name}-rim`;
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.84;
  for (const m of [outside, inside, band, rim]) m.receiveShadow = true;
  /** Drawn at the size of the little one, and grown: the china, not what goes in it. */
  const k = radius / 0.88;
  const china = new GFX.Group();
  china.scale.set(k, k * DEEP, k);
  china.add(outside, inside, band, rim);
  const group = new GFX.Group();
  group.name = `ramekin-${name}`;
  group.add(china);
  /**
   * What is in it is shown as a pile on its floor, which curves up into the
   * side: inside it, heaped up a little over the rim at most.
   */
  const wellAt = floorFrom(well.map(([r, y]) => [r * k, y * k * DEEP]));
  const dish = {
    base: (x, z) => (Math.hypot(x, z) <= 0.9 * k ? wellAt(Math.hypot(x, z)) : 0),
    holds: (x, z) => Math.hypot(x, z) <= 0.7 * k,
    center: [0, 0],
    spread: 0.3,
    brim: 0.84 * k * DEEP + 0.6,
  };
  return { group, radius, dish };
}


