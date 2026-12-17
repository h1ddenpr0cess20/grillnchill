/**
 * Food as meshes. Every piece is its solid (food/cuts.js) wearing a texture
 * painted from its own map: one pixel a cell, the sear, the sauce, the salt
 * and pepper of that cell, so grill marks are exactly where the bars were,
 * and a crosshatch is the bars twice.
 *
 * Painting is a walk over every cell and an upload, so a piece is painted
 * again only once it has changed enough to show — a few times a second over
 * the fire, never while it lies still on the board.
 *
 * A steak cut on the board is drawn as its slices: each the piece of the
 * solid the knife left, its outside in the same texture, its cut faces in a
 * texture of their own painted from how hot each depth of the meat got —
 * the band of gray under the crust, the pink, the red middle.
 */

import { cutSolid, insideColor, mapUV, surfaceColor } from '../food/cuts.js';
import { BUMP, detailOf } from '../food/detail.js';
import { vnoise } from '../food/noise.js';
import { center, peakAt } from '../sim/meat.js';
import { measure } from '../geometry/slice.js';

/** Pixels of texture to a cell of a piece's map. */
const SCALE = 4;

const toByte = (v) => Math.round(255 * Math.max(0, Math.min(1, v)) ** (1 / 2.2));

/** Food from the cooler lies on the tray at this temperature; food that has been cooked reads as cooked under the crust. */
const cookedAt = (t) => Math.max(0, Math.min(1, (t - 45) / 25));

function canvasOf(w, h) {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return { el, ctx: el.getContext('2d') };
}

export function createFoodViews(GFX) {
  const views = new Map();
  /** Each kind's solid, built once and shared by every piece of that kind. */
  const solids = new Map();
  const solidOf = (kind) => {
    if (!solids.has(kind)) solids.set(kind, cutSolid(kind));
    return solids.get(kind);
  };

  /** A solid's triangles as a geometry, with texture coordinates off the kind's map. */
  function geometryOf(food, solid, which = 'skin') {
    const tris = solid.pos.length / 9;
    const keep = [];
    for (let t = 0; t < tris; t++) if ((solid.cap[t] ? 'cap' : 'skin') === which) keep.push(t);
    const n = keep.length * 3;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const b = food.bounds;
    keep.forEach((t, m) => {
      for (let c = 0; c < 3; c++) {
        const i = t * 3 + c, o = m * 3 + c;
        const x = solid.pos[i * 3], y = solid.pos[i * 3 + 1], z = solid.pos[i * 3 + 2];
        pos.set([x, y, z], o * 3);
        nrm.set([solid.nrm[i * 3], solid.nrm[i * 3 + 1], solid.nrm[i * 3 + 2]], o * 3);
        if (which === 'skin') {
          const [u, v] = mapUV(food.kind, food.map, x, y, z, solid.nrm[i * 3 + 1]);
          uv[o * 2] = u;
          uv[o * 2 + 1] = v;
        } else {
          uv[o * 2] = Math.max(0, Math.min(1, y / b.y));
          uv[o * 2 + 1] = 1 - Math.max(0, Math.min(1, (z + b.z) / (2 * b.z)));
        }
      }
    });
    const g = new GFX.BufferGeometry();
    g.setAttribute('position', new GFX.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new GFX.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new GFX.Float32BufferAttribute(uv, 2));
    g.computeBoundingSphere();
    return g;
  }

  function materialFor(food, map) {
    const meat = food.def.meat;
    const glossy = meat === 'cheese' ? { roughness: 0.42, clearcoat: 0.3 } : meat === 'bread' ? { roughness: 0.62, clearcoat: 0.18 } : { roughness: 0.48, clearcoat: 0.45 };
    return new GFX.MeshPhysicalMaterial({
      name: `food-${food.kind}`, color: 0xffffff, map, metalness: 0, clearcoatRoughness: 0.35,
      sheen: meat === 'bread' ? 0.4 : 0, sheenColor: new GFX.Color(0xffe2b0), ...glossy,
    });
  }

  /** The texture a piece's outside is painted on: its map, a pixel a cell. */
  function surfaceTexture(food, detail) {
    const c = canvasOf(detail.W, detail.H);
    if (!c) return { tex: null, c: null, img: null, bump: null };
    const tex = new GFX.CanvasTexture(c.el);
    tex.colorSpace = GFX.SRGBColorSpace;
    tex.anisotropy = 8;
    /** The relief, painted once: it is the ingredient's, not the cooking's. */
    const b = canvasOf(detail.W, detail.H);
    const bi = b.ctx.createImageData(detail.W, detail.H);
    for (let k = 0; k < detail.W * detail.H; k++) {
      const v = Math.round(detail.bump[k] * 255);
      bi.data[k * 4] = bi.data[k * 4 + 1] = bi.data[k * 4 + 2] = v;
      bi.data[k * 4 + 3] = 255;
    }
    b.ctx.putImageData(bi, 0, 0);
    const bump = new GFX.CanvasTexture(b.el);
    bump.anisotropy = 8;
    return { tex, c, img: c.ctx.createImageData(detail.W, detail.H), bump };
  }

  function build(food, frame) {
    const solid = solidOf(food.kind);
    const geometry = geometryOf(food, solid, 'skin');
    const detail = detailOf(food.kind, food.map, SCALE);
    const { tex, c, img, bump } = surfaceTexture(food, detail);
    const material = materialFor(food, tex);
    if (bump) {
      material.bumpMap = bump;
      material.bumpScale = BUMP[food.def.meat] ?? 1;
    }
    const mesh = new GFX.Mesh(geometry, material);
    mesh.name = `food-${food.kind}-${food.id}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const group = new GFX.Group();
    group.name = `food-${food.id}`;
    group.add(mesh);
    frame.add(group);
    const view = {
      food, group, mesh, geometry, tex, canvas: c, img,
      base: food.kind === 'cheese' ? geometry.attributes.position.array.slice() : null,
      painted: -1, paintedAt: -Infinity, melt: -1, slices: null, frame, detail,
      cells: new Float32Array(food.map.n * 4),
    };
    views.set(food.id, view);
    paint(view);
    return view;
  }

  /**
   * Paints a piece onto its texture. First every cell's state — its sear,
   * its sauce — with the cells outside the outline given their neighbors',
   * so a rounded edge samples meat and not black; then every pixel, from the
   * cells round it blended, worked through the ingredient's own grain: a
   * crust that blackens in specks, kernels that char one at a time, seeds,
   * pores, fibers, the marbling.
   */
  function paint(view) {
    const { food, img, canvas, tex, detail, cells } = view;
    if (!img) return;
    const map = food.map;
    const prof = food.profile;
    const slab = map.shape === 'slab';
    /** Per cell: brown, sauce, caramel, and whether it is known (inside, or bled from inside). */
    for (let k = 0; k < map.n; k++) {
      const on = map.inside[k];
      cells[k * 4] = on ? food.brown[k] : 0;
      cells[k * 4 + 1] = on ? food.sauce[k] : 0;
      cells[k * 4 + 2] = on ? food.caramel[k] : 0;
      cells[k * 4 + 3] = on ? 1 : 0;
    }
    if (slab) {
      for (let pass = 1; pass <= 3; pass++) {
        for (let k = 0; k < map.n; k++) {
          if (cells[k * 4 + 3]) continue;
          const i = k % map.w, j = (k / map.w) | 0;
          let b = 0, sa = 0, ca = 0, m = 0;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ii = i + di, jj = j + dj;
            if (ii < 0 || jj < 0 || ii >= map.w || jj >= map.h) continue;
            if ((ii >= map.half.w) !== (i >= map.half.w)) continue;
            const q = (jj * map.w + ii) * 4;
            if (!cells[q + 3] || cells[q + 3] > pass) continue;
            b += cells[q]; sa += cells[q + 1]; ca += cells[q + 2]; m += 1;
          }
          if (m) {
            cells[k * 4] = b / m; cells[k * 4 + 1] = sa / m; cells[k * 4 + 2] = ca / m;
            cells[k * 4 + 3] = pass + 1;
          }
        }
      }
    }
    const under = slab ? [cookedAt(peakAt(prof, prof.dx * 2)), cookedAt(peakAt(prof, prof.dx * (prof.n - 3)))] : [cookedAt(prof.peak[prof.n - 3])];
    const { W, H, scale, lum, char, seed, fat } = detail;
    const data = img.data;
    const out = [0, 0, 0];
    const meat = food.def.meat;
    const corn = meat === 'corn';
    const torn = food.torn;
    const downFace = food.flipped ? 1 : 0;
    /** A bun's cut face is crumb; the rest of it is crust. */
    const cutFace = food.kind === 'bun' ? [true, false] : food.kind === 'heel' ? [false, true] : [true, true];
    for (let py = 0; py < H; py++) {
      const fy = Math.max(0, Math.min(map.h - 1.001, (py + 0.5) / scale - 0.5));
      const j0 = Math.floor(fy), ty = fy - j0;
      for (let px = 0; px < W; px++) {
        const p = py * W + px;
        let fx = (px + 0.5) / scale - 0.5;
        let face = 0, hi = map.w - 1.001;
        if (slab) {
          face = (px / scale) >= map.half.w ? 1 : 0;
          hi = face ? map.w - 1.001 : map.half.w - 1.001;
          fx = Math.max(face ? map.half.w : 0, Math.min(hi, fx));
        } else fx = ((fx % map.w) + map.w) % map.w;
        const i0 = Math.min(Math.floor(fx), map.w - 1), tx = fx - Math.floor(fx);
        const i1 = slab ? Math.min(i0 + 1, Math.floor(hi + 1)) : (i0 + 1) % map.w;
        const j1 = Math.min(j0 + 1, map.h - 1);
        const a = (j0 * map.w + i0) * 4, b = (j0 * map.w + Math.min(i1, map.w - 1)) * 4, c = (j1 * map.w + i0) * 4, d = (j1 * map.w + Math.min(i1, map.w - 1)) * 4;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        let brown = cells[a] * w00 + cells[b] * w10 + cells[c] * w01 + cells[d] * w11;
        const sauce = cells[a + 1] * w00 + cells[b + 1] * w10 + cells[c + 1] * w01 + cells[d + 1] * w11;
        const caramel = cells[a + 2] * w00 + cells[b + 2] * w10 + cells[c + 2] * w01 + cells[d + 2] * w11;
        /** The grain of the thing decides where a crust goes darker first. */
        const ch = char[p];
        brown *= corn ? 0.3 + 1.4 * ch : 1 + (ch - 0.5) * 0.45 * Math.min(1, brown);
        surfaceColor(food.kind, {
          brown, cooked: under[face], sauce, caramel: caramel * (0.85 + 0.3 * ch), melt: food.melt,
          seed: food.id * 7 + face, pepper: food.pepper[face], salt: food.salt[face], fat: fat[p], cut: cutFace[face],
          i: corn ? i0 : px, j: corn ? j0 : py,
        }, out);
        const l = lum[p];
        out[0] *= l; out[1] *= l; out[2] *= l;
        if (seed[p] > 0) {
          /** Sesame: ivory, toasting gold, a shade behind the crust. */
          const t = Math.min(1, brown * 0.45);
          const sr = 0.86 - 0.35 * t, sg = 0.76 - 0.4 * t, sb = 0.5 - 0.35 * t;
          const k = seed[p];
          out[0] += (sr - out[0]) * k; out[1] += (sg - out[1]) * k; out[2] += (sb - out[2]) * k;
        }
        if (food.kind === 'brat' && food.burst) {
          const u = Math.abs(px / W - 0.5);
          if (u < 0.03 && py > H * 0.18 && py < H * 0.82) {
            const k = 1 - u / 0.03;
            out[0] += (0.66 - out[0]) * k; out[1] += (0.45 - out[1]) * k; out[2] += (0.36 - out[2]) * k;
          }
        }
        if (torn > 0 && slab && face === downFace && vnoise(px * 0.21, py * 0.21, food.id) > 0.55 - torn * 0.3) {
          out[0] = out[0] * 0.45 + 0.36; out[1] = out[1] * 0.45 + 0.12; out[2] = out[2] * 0.45 + 0.1;
        }
        data[p * 4] = toByte(out[0]);
        data[p * 4 + 1] = toByte(out[1]);
        data[p * 4 + 2] = toByte(out[2]);
        data[p * 4 + 3] = 255;
      }
    }
    canvas.ctx.putImageData(img, 0, 0);
    tex.needsUpdate = true;
    view.painted = food.changed;
    /** Sauce glazes it: the more of it there is, the shinier. */
    let sauced = 0;
    for (let k = 0; k < map.n; k++) sauced += food.sauce[k];
    view.mesh.material.clearcoat = Math.min(1, (meat === 'bread' ? 0.18 : 0.45) + (sauced / map.n) * 1.5);
    view.mesh.material.clearcoatRoughness = sauced > 0 ? 0.15 : 0.35;
  }

  /**
   * Cheese melts by slumping: the middle settles onto whatever is under it,
   * the corners and edges past the burger's edge droop down over it.
   */
  function drape(view) {
    const { food, geometry, base } = view;
    const m = food.melt;
    if (Math.abs(m - view.melt) < 0.01) return;
    view.melt = m;
    const pos = geometry.attributes.position;
    const under = food.on;
    const reach = under ? Math.min(under.bounds.x, under.bounds.z) * 0.92 : 1.6;
    const top = under ? under.bounds.y * 0.1 : 0;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      const r = Math.hypot(x, z);
      const over = Math.max(0, r - reach);
      const droop = m * (over * 0.9 + over * over * 0.4);
      const sag = m * top * Math.max(0, 1 - r / reach) * -0.5;
      const pull = 1 - m * 0.04;
      pos.array[i * 3] = x * pull;
      pos.array[i * 3 + 1] = y * (1 - m * 0.35) - droop + sag;
      pos.array[i * 3 + 2] = z * pull;
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  function pose(view) {
    const { food, group } = view;
    group.position.set(food.pos[0], food.pos[1], food.pos[2]);
    group.quaternion.set(food.rot[0], food.rot[1], food.rot[2], food.rot[3]);
  }

  /**
   * The faces the knife made, painted for one slice: across is how deep into
   * the meat, from its −y face to its +y face, and down is across the slab.
   * `x` is where along the steak the cut is, for the marbling.
   */
  function fleshTexture(food, x) {
    const W = 64, H = 128;
    const c = canvasOf(W, H);
    if (!c) return null;
    const img = c.ctx.createImageData(W, H);
    const prof = food.profile, b = food.bounds;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const f = (i + 0.5) / W;
        const y = f * b.y, z = (1 - (j + 0.5) / H) * 2 * b.z - b.z;
        const at = Math.min(1, f) * prof.dx * (prof.n - 1);
        let col = insideColor(food.kind, peakAt(prof, at), x, y, z);
        /** The cut ends of the fibers, a fine stipple; juice beading where it is pinkest. */
        const grain = 1 + 0.06 * vnoise(y * 26 + x * 3, z * 26, 3.3) + 0.03 * vnoise(y * 60, z * 60, 1.1);
        col = col.map((v) => v * grain);
        /** The crust, a hair thick at either face, the color of the outside. */
        const edge = Math.min(f, 1 - f) * b.y;
        if (edge < 0.06) {
          const k = 1 - edge / 0.06;
          col = col.map((v, q) => v * (1 - 0.7 * k) + [0.09, 0.04, 0.02][q] * k * 0.7);
        }
        const k = (j * W + i) * 4;
        img.data[k] = toByte(col[0]);
        img.data[k + 1] = toByte(col[1]);
        img.data[k + 2] = toByte(col[2]);
        img.data[k + 3] = 255;
      }
    }
    c.ctx.putImageData(img, 0, 0);
    const tex = new GFX.CanvasTexture(c.el);
    tex.colorSpace = GFX.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  /**
   * Draws a piece as the slices it has been cut into: each a solid in the
   * piece's own frame, and where along it the slice now lies apart from the
   * others. Replaces whatever slices were drawn before.
   */
  function slices(food, list) {
    const view = views.get(food.id);
    if (!view) return;
    view.mesh.visible = false;
    if (view.slices) for (const s of view.slices) view.group.remove(s.group);
    view.slices = list.map(({ solid, shift = [0, 0, 0], tilt = 0, lean = 0, pivot = null, axis = null }) => {
      const outer = new GFX.Group();
      const group = new GFX.Group();
      outer.add(group);
      const skin = new GFX.Mesh(geometryOf(food, solid, 'skin'), view.mesh.material);
      skin.castShadow = true;
      skin.receiveShadow = true;
      const m = measure(solid);
      const flesh = new GFX.Mesh(geometryOf(food, solid, 'cap'), new GFX.MeshPhysicalMaterial({
        name: 'flesh', color: 0xffffff, map: fleshTexture(food, m.centroid[0]), roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.25,
      }));
      flesh.receiveShadow = true;
      group.add(skin, flesh);
      if (lean && pivot && axis) {
        /** Leaned about its own bottom edge: moved to the pivot, turned, moved back. */
        const len = Math.hypot(axis[0], axis[1], axis[2]) || 1;
        outer.position.set(pivot[0] + shift[0], pivot[1] + shift[1], pivot[2] + shift[2]);
        outer.setRotationFromAxisAngle(new GFX.Vector3(axis[0] / len, axis[1] / len, axis[2] / len), lean);
        group.position.set(-pivot[0], -pivot[1], -pivot[2]);
      } else {
        outer.position.set(shift[0], shift[1], shift[2]);
        outer.rotation.z = tilt;
      }
      view.group.add(outer);
      return { group: outer, solid };
    });
  }

  return {
    views,
    /** Starts drawing `food`, hung off `frame`. */
    add(food, frame) {
      const view = views.get(food.id) ?? build(food, frame);
      if (view.frame !== frame) {
        frame.add(view.group);
        view.frame = frame;
      }
      pose(view);
      return view;
    },
    /** Moves a piece's mesh to another frame. */
    move(food, frame) {
      const view = views.get(food.id);
      if (!view) return this.add(food, frame);
      frame.add(view.group);
      view.frame = frame;
      pose(view);
      return view;
    },
    remove(food) {
      const view = views.get(food.id);
      if (!view) return;
      view.group.parent?.remove(view.group);
      view.geometry.dispose?.();
      views.delete(food.id);
    },
    clear() {
      for (const view of views.values()) view.group.parent?.remove(view.group);
      views.clear();
    },
    slices,
    get(food) {
      return views.get(food.id) ?? null;
    },
    /**
     * Each frame: every piece to its pose; and any piece that has changed
     * enough since it was last painted, painted again, a few at most a frame.
     */
    update(time) {
      /** One a frame, and the one longest waiting first, so a slow frame rate never leaves a piece out. */
      let next = null;
      for (const view of views.values()) {
        pose(view);
        if (view.base) drape(view);
        const due = view.food.changed - view.painted > 0.01 && time - view.paintedAt > 0.25;
        const cooking = time - view.paintedAt > 1.2 && view.food.offAt === null && view.food.grilled > 0 && !view.slices;
        if ((due || cooking) && (!next || view.paintedAt < next.paintedAt)) next = view;
      }
      if (next) {
        paint(next);
        next.paintedAt = time;
      }
    },
    /** For a probe's readout over a piece: where its middle is. */
    middle(food) {
      return center(food.profile);
    },
  };
}
