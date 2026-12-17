/**
 * The grill: a tabletop charcoal grill in oxblood enamel — a rectangular
 * firebox on four short legs, a grate of cast-iron bars across it, and a
 * domed lid hinged along the back with a thermometer in its face, a wooden
 * handle and a sliding vent along the front of the box.
 *
 * Everything here is in the grill's own frame, the one the simulation works
 * in: the top of the grate at y = 0, its middle at the origin, the bars
 * running front to back at whole multiples of their pitch. The coals lie on
 * a charcoal grate well below; the legs reach down to the table.
 */

import { cast } from './cast.js';
import { extrude, roundRect } from './sdf.js';
import { merge } from './merge.js';
import { GRATE } from '../sim/food.js';
import { VENTS } from '../sim/coals.js';
import { brushed, dial, walnut } from './textures.js';

/** The firebox: its outside, how far down it goes, and the rolled rim it ends in a little over the grate. */
export const BOX = Object.freeze({ w: 21.0, d: 13.0, round: 1.3, wall: 0.3, bottom: -5.3, rim: 0.45 });
/** Where the coals lie, below the grate. */
export const COAL_Y = -4.35;
/** How far below the grate the table is. */
export const TABLE_Y = -7.7;
/** The hinge along the back of the lid, and how far back the lid swings when it is open. */
export const HINGE = Object.freeze({ y: BOX.rim + 0.05, z: -BOX.d / 2 - 0.05, open: -1.72 });
/** The lid's dome: as high as it stands over the rim. */
export const LID = Object.freeze({ h: 5.4 });
/** The vent along the front of the box: where its slider sits, and how far it travels between shut and open. */
export const VENT = Object.freeze({ x: 6.2, y: -3.6, z: BOX.d / 2 + 0.02, travel: 2.4 });
/** The handle on the front of the lid, in the grill's frame with the lid down. */
export const LID_HANDLE = Object.freeze({ y: 2.2, z: BOX.d / 2 + 1.25, half: 3.4 });

/** The x of every bar of the grate. */
export function barXs() {
  const out = [];
  const n = Math.floor(GRATE.halfX / GRATE.pitch);
  for (let k = -n; k <= n; k++) out.push(k * GRATE.pitch);
  return out;
}

export function buildGrill(GFX) {
  const group = new GFX.Group();
  group.name = 'grill';

  const enamel = new GFX.MeshPhysicalMaterial({
    name: 'grill-enamel', color: 0xffffff, vertexColors: true, roughness: 0.32, metalness: 0.05,
    clearcoat: 1, clearcoatRoughness: 0.18,
  });
  const steel = new GFX.MeshStandardMaterial({
    name: 'grill-steel', color: 0xc9ccd0, map: brushed(GFX, 256, '#b8b8b8'), roughness: 0.28, metalness: 1,
  });
  const iron = new GFX.MeshStandardMaterial({ name: 'grill-iron', color: 0x2a2624, roughness: 0.55, metalness: 0.75 });
  const wood = new GFX.MeshPhysicalMaterial({
    name: 'grill-wood', color: 0xffffff, map: walnut(GFX, { width: 256, height: 256, seed: 41 }), roughness: 0.45, metalness: 0,
    clearcoat: 0.5, clearcoatRoughness: 0.3,
  });

  /**
   * The box, cast in one piece: an open tray with its corners rounded, the
   * walls standing a little out at the top, and a rolled rim all round.
   * Outside it is enamel; inside, where the fire is, it is black and sooty.
   */
  const OX = BOX.w, OZ = BOX.d;
  const flare = (y) => 1 - 0.035 * Math.max(0, (BOX.rim - y) / (BOX.rim - BOX.bottom));
  const boxField = (x, y, z) => {
    const f = flare(y);
    const outer = extrude(roundRect(x / f, z / f, OX, OZ, BOX.round), y, BOX.bottom, BOX.rim, 0.3);
    const inner = extrude(roundRect(x / f, z / f, OX - BOX.wall * 2, OZ - BOX.wall * 2, BOX.round - BOX.wall), y, BOX.bottom + BOX.wall, BOX.rim + 3, 0.25);
    const shell = Math.max(outer, -inner);
    const lip = Math.hypot(roundRect(x, z, OX + 0.06, OZ + 0.06, BOX.round), y - BOX.rim) - 0.14;
    return Math.min(shell, lip);
  };
  const boxGeo = cast(GFX, { distance: boxField, from: [-OX / 2 - 0.5, BOX.bottom - 0.3, -OZ / 2 - 0.5], to: [OX / 2 + 0.5, BOX.rim + 0.4, OZ / 2 + 0.5], step: 0.13 });
  {
    const p = boxGeo.attributes.position, n = boxGeo.attributes.normal;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      /** Inside the walls, facing in: the firebox's black. Everything else, the enamel. */
      const within = roundRect(x, z, OX - BOX.wall * 1.2, OZ - BOX.wall * 1.2, BOX.round) < 0 && y < BOX.rim - 0.05;
      const facingIn = n.getX(i) * x + n.getZ(i) * z < 0 || n.getY(i) > 0.6;
      let c;
      if (within && facingIn) {
        const soot = 0.03 + 0.03 * Math.max(0, (y - BOX.bottom) / 5);
        c = [soot, soot * 0.92, soot * 0.85];
      } else {
        /** Oxblood, a touch darker down low where the heat has worked on it. */
        const k = 0.78 + 0.22 * Math.min(1, (y - BOX.bottom) / 4);
        c = [0.34 * k, 0.045 * k, 0.04 * k];
      }
      col.set(c, i * 3);
    }
    boxGeo.setAttribute('color', new GFX.Float32BufferAttribute(col, 3));
  }
  const box = new GFX.Mesh(boxGeo, enamel);
  box.name = 'grill-box';
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  /** The charcoal grate the coals lie on, low in the box: a few heavy rods. */
  {
    const parts = [];
    for (let x = -9; x <= 9; x += 1.5) parts.push(new GFX.CylinderGeometry(0.09, 0.09, OZ - 1.2, 6).rotateX(Math.PI / 2).translate(x, COAL_Y - 0.25, 0));
    for (const z of [-4.5, 0, 4.5]) parts.push(new GFX.CylinderGeometry(0.1, 0.1, OX - 1.4, 6).rotateZ(Math.PI / 2).translate(0, COAL_Y - 0.38, z));
    const rack = new GFX.Mesh(merge(GFX, parts), iron);
    rack.name = 'coal-grate';
    group.add(rack);
  }

  /** The cooking grate: bars front to back at the pitch the simulation counts in, on rails along the front and back. */
  const xs = barXs();
  {
    const r = GRATE.width / 2;
    const len = GRATE.halfZ * 2 + 0.7;
    const parts = xs.map((x) => new GFX.CylinderGeometry(r, r, len, 8).rotateX(Math.PI / 2).translate(x, -r, 0));
    for (const z of [-GRATE.halfZ - 0.2, GRATE.halfZ + 0.2]) parts.push(new GFX.BoxGeometry(xs.at(-1) * 2 + 0.6, 0.28, 0.3).translate(0, -0.34, z));
    parts.push(new GFX.BoxGeometry(xs.at(-1) * 2 + 0.6, 0.18, 0.16).translate(0, -0.3, 0));
    /** Two lifting handles, wire loops at the ends. */
    for (const s of [-1, 1]) parts.push(new GFX.TorusGeometry(0.9, 0.06, 6, 16, Math.PI).rotateX(-Math.PI / 2).rotateY(s < 0 ? Math.PI / 2 : -Math.PI / 2).translate(s * (xs.at(-1) + 0.2), -0.25, 0));
    const grate = new GFX.Mesh(merge(GFX, parts), iron);
    grate.name = 'grate';
    grate.castShadow = true;
    grate.receiveShadow = true;
    group.add(grate);
  }

  /** Legs, splayed a little, with feet. */
  {
    const parts = [];
    const drop = BOX.bottom - TABLE_Y;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new GFX.CylinderGeometry(0.18, 0.2, drop + 0.4, 12);
        leg.rotateZ(sx * 0.1).rotateX(-sz * 0.1);
        leg.translate(sx * (OX / 2 - 1.9), TABLE_Y + drop / 2 + 0.1, sz * (OZ / 2 - 1.9));
        parts.push(leg);
        parts.push(new GFX.CylinderGeometry(0.42, 0.46, 0.18, 16).translate(sx * (OX / 2 - 1.9 + 0.12), TABLE_Y + 0.09, sz * (OZ / 2 - 1.9 + 0.12)));
      }
    }
    const legs = new GFX.Mesh(merge(GFX, parts), steel);
    legs.name = 'grill-legs';
    legs.castShadow = true;
    group.add(legs);
  }

  /** Side handles: a walnut dowel on two steel brackets at each end. */
  for (const s of [-1, 1]) {
    const brackets = merge(GFX, [-1, 1].map((t) => new GFX.BoxGeometry(1.25, 0.16, 0.22).translate(s * (OX / 2 + 0.55), -1.25, t * 2.1)));
    const b = new GFX.Mesh(brackets, steel);
    b.name = 'grill-side-bracket';
    group.add(b);
    const dowel = new GFX.Mesh(new GFX.CylinderGeometry(0.34, 0.34, 5.4, 16).rotateX(Math.PI / 2), wood);
    dowel.name = 'grill-side-handle';
    dowel.position.set(s * (OX / 2 + 1.1), -1.25, 0);
    dowel.castShadow = true;
    group.add(dowel);
  }

  /**
   * The vent: a row of slots along the front of the box near the bottom,
   * and a steel slider over them with a tab to push. Shut, it covers them;
   * open, it has slid clear.
   */
  const vent = new GFX.Group();
  vent.name = 'vent';
  vent.position.set(VENT.x, VENT.y, VENT.z);
  {
    const slots = new GFX.Mesh(merge(GFX, [0, 1, 2, 3].map((i) => new GFX.BoxGeometry(0.42, 1.0, 0.05).translate(-1.3 + i * 0.75, 0, 0))),
      new GFX.MeshBasicMaterial({ name: 'vent-slots', color: 0x0a0605 }));
    slots.name = 'vent-slots';
    vent.add(slots);
    const slider = new GFX.Group();
    slider.name = 'vent-slider';
    const plate = new GFX.Mesh(new GFX.BoxGeometry(3.3, 1.35, 0.08), steel);
    plate.name = 'vent-plate';
    plate.position.z = 0.08;
    const tab = new GFX.Mesh(new GFX.CylinderGeometry(0.28, 0.28, 0.55, 16).rotateX(Math.PI / 2), wood);
    tab.name = 'vent-tab';
    tab.position.set(1.35, 0, 0.36);
    slider.add(plate, tab);
    vent.add(slider);
    vent.slider = slider;
  }
  group.add(vent);
  /** Where the slider sits for each setting. */
  const ventAt = (v) => -VENT.travel * (1 - (v / (VENTS.length - 1)));
  vent.slider.position.x = ventAt(2);

  /**
   * The lid, hinged along the back. Cast as one domed shell with a flange
   * round its bottom edge that sits on the box's rim. Its pivot is the
   * hinge; the shell is drawn forward of it.
   */
  const lid = new GFX.Group();
  lid.name = 'lid';
  lid.position.set(0, HINGE.y, HINGE.z);
  const shell = new GFX.Group();
  shell.position.set(0, 0, -HINGE.z);
  lid.add(shell);
  {
    const W = OX + 0.18, D = OZ + 0.18;
    const dome = (x, y, z, grow) => extrude(roundRect(x, z, W + grow * 2, D + grow * 2, BOX.round + grow), y, -LID.h, LID.h + grow, LID.h * 0.62 + grow);
    const field = (x, y, z) => {
      const outer = dome(x, y, z, 0), inner = dome(x, y, z, -0.3);
      return Math.max(Math.max(outer, -inner), -y);
    };
    const geo = cast(GFX, { distance: field, from: [-W / 2 - 0.4, -0.1, -D / 2 - 0.4], to: [W / 2 + 0.4, LID.h + 0.4, D / 2 + 0.4], step: 0.13 });
    const p = geo.attributes.position, n = geo.attributes.normal;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const inside = dome(p.getX(i), p.getY(i), p.getZ(i), -0.15) < 0;
      const facingIn = n.getX(i) * p.getX(i) + n.getY(i) * (p.getY(i) - 0.5) + n.getZ(i) * p.getZ(i) < 0;
      const c = inside || facingIn ? [0.035, 0.03, 0.028] : [0.34, 0.045, 0.04];
      col.set(c, i * 3);
    }
    geo.setAttribute('color', new GFX.Float32BufferAttribute(col, 3));
    const mesh = new GFX.Mesh(geo, enamel);
    mesh.name = 'lid-shell';
    mesh.castShadow = true;
    shell.add(mesh);
    lid.shellMesh = mesh;

    /** The handle: a walnut bar on two steel posts out the front of the dome. */
    const posts = new GFX.Mesh(merge(GFX, [-1, 1].map((s) => new GFX.BoxGeometry(0.22, 0.22, 1.2).translate(s * (LID_HANDLE.half - 0.6), LID_HANDLE.y, LID_HANDLE.z - 0.6))), steel);
    posts.name = 'lid-handle-posts';
    const bar = new GFX.Mesh(new GFX.CylinderGeometry(0.36, 0.36, LID_HANDLE.half * 2, 18).rotateZ(Math.PI / 2), wood);
    bar.name = 'lid-handle';
    bar.position.set(0, LID_HANDLE.y, LID_HANDLE.z);
    bar.castShadow = true;
    shell.add(posts, bar);

    /** The thermometer, set into the slope of the dome above the handle, facing the cook. */
    const gauge = new GFX.Group();
    gauge.name = 'lid-gauge';
    const slope = new GFX.Vector3(0, 0.62, 0.78).normalize();
    gauge.position.set(0, LID.h - 1.15, D / 2 - 2.0);
    gauge.lookAt(gauge.position.clone().add(slope));
    const bezel = new GFX.Mesh(new GFX.CylinderGeometry(1.15, 1.2, 0.3, 40).rotateX(Math.PI / 2), steel);
    bezel.name = 'gauge-bezel';
    const face = new GFX.Mesh(new GFX.CircleGeometry(0.98, 40), new GFX.MeshBasicMaterial({ name: 'gauge-face', map: dial(GFX), color: 0xffffff }));
    face.name = 'gauge-face';
    face.position.z = 0.16;
    const needle = new GFX.Mesh(new GFX.BoxGeometry(0.06, 0.82, 0.02).translate(0, 0.33, 0), new GFX.MeshBasicMaterial({ name: 'gauge-needle', color: 0xb3261e }));
    needle.name = 'gauge-needle';
    needle.position.z = 0.19;
    const glass = new GFX.Mesh(new GFX.CircleGeometry(1.0, 40), new GFX.MeshPhysicalMaterial({
      name: 'gauge-glass', color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, clearcoat: 1,
    }));
    glass.name = 'gauge-glass';
    glass.position.z = 0.22;
    gauge.add(bezel, face, needle, glass);
    shell.add(gauge);
    lid.needle = needle;
  }
  group.add(lid);

  /** Hinge knuckles along the back. */
  {
    const knuckles = new GFX.Mesh(merge(GFX, [-7, 7].map((x) => new GFX.CylinderGeometry(0.22, 0.22, 2.0, 12).rotateZ(Math.PI / 2).translate(x, HINGE.y, HINGE.z - 0.05))), steel);
    knuckles.name = 'lid-hinge';
    group.add(knuckles);
  }

  /** How far open the lid is, eased toward what it has been set to: 0 shut, 1 open. */
  let open = 1, openWant = 1;
  /** The needle, eased toward the reading. */
  let reading = 22;

  return {
    group, lid, vent, xs,
    /** Opens or shuts the lid, over a moment. */
    setLid(down) {
      openWant = down ? 0 : 1;
    },
    get open() { return open; },
    setVent(v) {
      vent.slider.position.x = ventAt(v);
    },
    /**
     * Each frame: the lid swinging toward where it was set, and the needle on
     * the gauge toward `air`, the temperature under the lid. The dial reads
     * from 50° at the bottom left round to 400° at the bottom right.
     */
    update(dt, air) {
      open += (openWant - open) * Math.min(1, dt * 7);
      if (Math.abs(open - openWant) < 1e-3) open = openWant;
      lid.rotation.x = HINGE.open * open;
      reading += (air - reading) * Math.min(1, dt * 1.5);
      const t = Math.max(0, Math.min(1, (reading - 50) / 350));
      lid.needle.rotation.z = (0.75 - t * 1.5) * Math.PI;
      return Math.abs(open - openWant) > 1e-3;
    },
  };
}
