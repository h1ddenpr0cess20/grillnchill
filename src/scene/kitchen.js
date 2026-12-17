/**
 * The patio, at the end of a summer day: a cedar table against the back
 * fence, string lights along the top of it, and on the table the grill on
 * the right, the board on the left, the sheet pan of raw food behind the
 * board, the chimney starter behind the grill, the sauce, the salt and the
 * pepper to hand, the plate out in front; on a phone, the cooler and the
 * sack of charcoal at the back too.
 *
 * Everything is placed here and nowhere else. The simulations work in the
 * frames of the things they are about — the grill's, the board's, the
 * tray's, the plate's — and this is what puts those frames in the yard.
 */

import { BOARD, buildBoard, buildGuide, buildKnife } from './board.js';
import { PLATE, buildPlate, buildSpatula } from './cookware.js';
import { BOX, LID, TABLE_Y, buildGrill } from './grill.js';
import { CHIMNEY, TRAY, buildChimney, buildCooler, buildFence, buildProbe, buildSack, buildSauce, buildTable, buildTongs, buildTray } from './patio.js';
import { buildMill, buildSaltDish, buildTowel } from './props.js';
import { dusk, seeded } from './textures.js';

/**
 * Where each thing stands on the table, in the yard's frame: one way for a
 * wide window, the board beside the grill, and another for a tall one, the
 * board above it — and where the fence is behind them.
 */
export const LAYOUTS = Object.freeze({
  wide: {
    grill: { x: 12, z: 0.6 },
    board: { x: -11.6, z: 3.8 },
    tray: { x: -13.3, z: -8.8 },
    chimney: { x: 29.6, z: -7.8 },
    sauce: { x: -3.2, z: -8.6 },
    salt: { x: -21.8, z: 9.6 },
    mill: { x: -21.8, z: 4.2 },
    towel: { x: 28.8, z: 6.2, yaw: 1.5 },
    plate: { x: -1.2, z: 12.4 },
    probe: { x: 10.7, z: 11.8 },
    spatula: { x: -9.4, z: 13.8, yaw: -Math.PI / 2 },
    /** No room in the wide shot for the cooler and the sack without shrinking the grill: they stay in the shed. */
    cooler: null,
    sack: null,
    fence: -14.6,
  },
  tall: {
    /** The grill at the back, so its lid opens over the fence and nothing else; the board, the tray and the plate in front of it. */
    grill: { x: 0, z: -24 },
    board: { x: 0, z: -6.8 },
    tray: { x: -0.2, z: 5.2 },
    chimney: { x: 16.8, z: -28 },
    sauce: { x: -14, z: -27.4 },
    salt: { x: 10.8, z: -9.4 },
    mill: { x: 10.8, z: -4.2 },
    towel: { x: -11.2, z: -5.4, yaw: 0 },
    plate: { x: 0, z: 17.4 },
    probe: { x: -9.5, z: 14.2 },
    spatula: { x: 9.6, z: 14.4, yaw: Math.PI / 2 },
    cooler: { x: -21, z: -36 },
    sack: { x: 27, z: -36 },
    fence: -40.5,
  },
});

/** What the camera can be looking at: the whole table, or the board or the grill close up. */
export const VIEWS = Object.freeze(['all', 'board', 'grill']);

/**
 * The layout in use. Everything reads its place from here, live; `arrange`
 * changes it, in place, when the window changes shape.
 */
export const LAYOUT = structuredClone(LAYOUTS.wide);

/** The grate's height over the table. */
export const GRATE_Y = -TABLE_Y;

/** The plate, a size up from a breakfast plate: a dinner plate for a steak. */
export const PLATE_SCALE = 1.12;

/**
 * How much of each edge of the screen the page's panels take, as a share of
 * the frame — the shot is framed inside what is left. Each panel is cut off
 * along whichever edge loses the least more to it than is lost already, the
 * biggest first. `panels` are screen rectangles, in pixels.
 */
export function panelMargins(width, height, panels, gap = 12) {
  const m = { left: gap, right: gap, top: gap, bottom: gap };
  const list = panels.filter((r) => r && r.width > 0 && r.height > 0).sort((a, b) => b.width * b.height - a.width * a.height);
  for (const r of list) {
    const cuts = [
      ['left', r.right + gap, height],
      ['right', width - r.left + gap, height],
      ['top', r.bottom + gap, width],
      ['bottom', height - r.top + gap, width],
    ].map(([edge, depth, along]) => [edge, depth, Math.max(0, depth - m[edge]) * along]);
    const [edge, depth] = cuts.reduce((a, b) => (b[2] < a[2] ? b : a));
    m[edge] = Math.max(m[edge], depth);
  }
  return { left: (m.left / width) * 2, right: (m.right / width) * 2, top: (m.top / height) * 2, bottom: (m.bottom / height) * 2 };
}

export function buildKitchen({ stage, GFX }) {
  const room = new GFX.Group();
  room.name = 'patio';
  const random = seeded(31);

  const table = buildTable(GFX);
  room.add(table.group);
  const fence = buildFence(GFX);
  room.add(fence.group);

  const grill = buildGrill(GFX);
  room.add(grill.group);

  const board = buildBoard(GFX);
  room.add(board.group);
  /** The knife lies along the back of the board until it is picked up. */
  const knife = buildKnife(GFX);
  knife.rest = { x: 0, y: BOARD.h + 0.03, z: 0 };
  knife.group.rotation.set(-Math.PI / 2, 0, 0);
  room.add(knife.group);
  const guide = buildGuide(GFX);
  room.add(guide);

  const tray = buildTray(GFX);
  room.add(tray.group);
  const chimney = buildChimney(GFX, random);
  room.add(chimney.group);
  const sauce = buildSauce(GFX);
  room.add(sauce.group);
  const probe = buildProbe(GFX);
  probe.group.rotation.set(0, 0, Math.PI / 2);
  room.add(probe.group);
  const tongs = buildTongs(GFX);
  tongs.group.visible = false;
  room.add(tongs.group);
  const spatula = buildSpatula(GFX);
  spatula.group.rotation.order = 'YXZ';
  room.add(spatula.group);
  const cooler = buildCooler(GFX);
  room.add(cooler.group);
  const sack = buildSack(GFX);
  room.add(sack.group);

  const plate = buildPlate(GFX);
  plate.group.scale.setScalar(PLATE_SCALE);
  room.add(plate.group);

  const props = { towel: buildTowel(GFX), mill: buildMill(GFX), salt: buildSaltDish(GFX) };
  for (const p of Object.values(props)) room.add(p.group);

  /**
   * The frames the simulations work in, as groups: food hangs off whichever
   * it is in, at the pose its simulation gives it.
   */
  const frames = {
    grill: grill.group,
    board: new GFX.Group(),
    tray: new GFX.Group(),
    plate: new GFX.Group(),
  };
  frames.board.name = 'board-frame';
  frames.tray.name = 'tray-frame';
  frames.plate.name = 'plate-frame';
  room.add(frames.board, frames.tray, frames.plate);

  /** Told whenever the stations move, so anything that remembers where they were can catch up. */
  const arranged = new Set();
  let shape = null;

  /** Puts everything where `name`'s layout says. */
  function arrange(name) {
    if (name === shape) return false;
    shape = name;
    Object.assign(LAYOUT, structuredClone(LAYOUTS[name]));
    fence.group.position.set(0, 0, LAYOUT.fence);
    table.group.position.set(0, 0, LAYOUT.fence + table.d / 2 - 1);
    grill.group.position.set(LAYOUT.grill.x, GRATE_Y, LAYOUT.grill.z);
    board.group.position.set(LAYOUT.board.x, 0, LAYOUT.board.z);
    frames.board.position.set(LAYOUT.board.x, BOARD.h, LAYOUT.board.z);
    Object.assign(knife.rest, { x: LAYOUT.board.x + 1.9, z: LAYOUT.board.z - BOARD.d / 2 + 1.05 });
    knife.group.position.set(knife.rest.x, knife.rest.y, knife.rest.z);
    tray.group.position.set(LAYOUT.tray.x, 0, LAYOUT.tray.z);
    frames.tray.position.set(LAYOUT.tray.x, tray.floor, LAYOUT.tray.z);
    chimney.group.position.set(LAYOUT.chimney.x, 0, LAYOUT.chimney.z);
    chimney.group.rotation.y = name === 'wide' ? Math.PI * 0.6 : Math.PI;
    sauce.group.position.set(LAYOUT.sauce.x, 0, LAYOUT.sauce.z);
    probe.group.position.set(LAYOUT.probe.x, 0.9, LAYOUT.probe.z);
    spatula.group.position.set(LAYOUT.spatula.x, 0.03, LAYOUT.spatula.z);
    spatula.group.rotation.set(0, LAYOUT.spatula.yaw, 0);
    cooler.group.visible = Boolean(LAYOUT.cooler);
    if (LAYOUT.cooler) cooler.group.position.set(LAYOUT.cooler.x, 0, LAYOUT.cooler.z);
    cooler.group.rotation.y = 0.1;
    sack.group.visible = Boolean(LAYOUT.sack);
    if (LAYOUT.sack) sack.group.position.set(LAYOUT.sack.x, 0, LAYOUT.sack.z);
    sack.group.rotation.y = -0.4;
    plate.group.position.set(LAYOUT.plate.x, 0, LAYOUT.plate.z);
    frames.plate.position.set(LAYOUT.plate.x, PLATE.floor * PLATE_SCALE, LAYOUT.plate.z);
    for (const [key, p] of Object.entries(props)) {
      p.group.position.set(LAYOUT[key].x, 0, LAYOUT[key].z);
      p.group.rotation.y = LAYOUT[key].yaw ?? 0;
    }
    for (const fn of arranged) fn(name);
    return true;
  }
  arrange('wide');

  stage.setObject(room);
  const lights = light({ stage, GFX, fence });

  for (const name of ['cut-guide', 'bulb-halos', 'chimney-glow', 'coal-glow']) {
    room.traverse((o) => {
      if (o.name === name) o.castShadow = o.receiveShadow = false;
    });
  }

  const camera = stage._camera;
  const controls = stage._controls;
  /**
   * The camera is the kitchen's, not the orbit controls': switched off, they
   * still re-aim it at their own target every frame, so they are told to stop.
   */
  controls.enabled = false;
  controls.update = () => false;

  /**
   * What has to be in shot. For the whole table: the grill with its lid
   * handle and its vent, the board, the tray, the chimney, the sauce, the
   * salt and pepper, the probe and the plate. Closer in, just the one
   * station: the board with room over it for the knife, or the grate with
   * the front of the box for the vent and the lid's handle.
   */
  function gather(name) {
    const keep = [];
    const corners = (x0, x1, y0, y1, z0, z1) => {
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) keep.push(new GFX.Vector3(x, y, z));
    };
    const around = (at, half, height) => corners(at.x - half, at.x + half, 0, height, at.z - half, at.z + half);
    const gx = LAYOUT.grill.x, gz = LAYOUT.grill.z;
    if (name === 'board') {
      corners(LAYOUT.board.x - BOARD.w / 2 - 0.3, LAYOUT.board.x + BOARD.w / 2 + 0.3, 0, BOARD.h + 2.5, LAYOUT.board.z - BOARD.d / 2 - 0.3, LAYOUT.board.z + BOARD.d / 2 + 0.3);
      return keep;
    }
    if (name === 'grill') {
      corners(gx - BOX.w / 2, gx + BOX.w / 2, GRATE_Y, GRATE_Y + 1.2, gz - BOX.d / 2, gz + BOX.d / 2 + 0.6);
      corners(gx - 4, gx + 4, GRATE_Y - 4.2, GRATE_Y - 3, gz + BOX.d / 2, gz + BOX.d / 2 + 0.5);
      return keep;
    }
    corners(gx - BOX.w / 2 - 1.6, gx + BOX.w / 2 + 1.6, 0, GRATE_Y + 1, gz - BOX.d / 2, gz + BOX.d / 2 + 0.6);
    /** The lid, standing open behind the box: it has to be in shot, clear of the menu, not under it. */
    corners(gx - BOX.w / 2, gx + BOX.w / 2, GRATE_Y, GRATE_Y + BOX.d + 0.6, gz - BOX.d / 2 - LID.h - 0.6, gz - BOX.d / 2);
    corners(LAYOUT.board.x - BOARD.w / 2, LAYOUT.board.x + BOARD.w / 2, 0, BOARD.h + 2.5, LAYOUT.board.z - BOARD.d / 2, LAYOUT.board.z + BOARD.d / 2);
    corners(LAYOUT.tray.x - TRAY.w / 2 - 0.3, LAYOUT.tray.x + TRAY.w / 2 + 0.3, 0, 2.4, LAYOUT.tray.z - TRAY.d / 2 - 0.3, LAYOUT.tray.z + TRAY.d / 2 + 0.3);
    around(LAYOUT.chimney, CHIMNEY.r + 0.5, CHIMNEY.h);
    around(LAYOUT.sauce, 1.7, 3.2);
    around(LAYOUT.salt, 1.5, 1.1);
    around(LAYOUT.mill, 1.0, 5.0);
    around(LAYOUT.probe, 2.2, 1.2);
    around(LAYOUT.plate, PLATE.radius * PLATE_SCALE, 0.8);
    return keep;
  }

  /** A wide window too low for the full ticket and bar: a phone turned on its side. */
  const isShort = (width, height) => width / height >= 0.85 && height < 520;

  /**
   * How steeply each shot looks down. The grate close up is nearly overhead,
   * so the marks read and a piece lands where it was aimed; the whole table
   * is seen from lower, so the fence and the lights are in the back of it.
   */
  const pitchOf = (name) => (name === 'all' ? (shape === 'tall' ? 0.98 : 0.84) : name === 'grill' ? 1.06 : 1.04);
  const FOV = 34;
  const scratch = new GFX.Vector3();
  const target = new GFX.Vector3();

  function place(dist, pitch) {
    camera.position.set(target.x, target.y + Math.sin(pitch) * dist, target.z + Math.cos(pitch) * dist);
    camera.near = Math.max(0.5, dist / 60);
    camera.far = dist * 6;
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  }

  /**
   * Inside the frame, clear of the margins the page's own panels take — and,
   * closed in on a station, no bigger on the screen than `most`, in pixels.
   */
  function fits(keep, margin, most = null) {
    let left = Infinity, right = -Infinity, lo = Infinity, hi = -Infinity;
    for (const p of keep) {
      const ndc = scratch.copy(p).project(camera);
      if (ndc.x < -1 + margin.left || ndc.x > 1 - margin.right || ndc.y < -1 + margin.bottom || ndc.y > 1 - margin.top) return false;
      left = Math.min(left, ndc.x);
      right = Math.max(right, ndc.x);
      lo = Math.min(lo, ndc.y);
      hi = Math.max(hi, ndc.y);
    }
    if (!most) return true;
    return ((right - left) / 2) * most.width <= most.w && ((hi - lo) / 2) * most.height <= most.h;
  }

  /** The most a station closed in on takes of the screen, in pixels. */
  const CLOSE = { w: 900, h: 640 };

  let covers = () => [];
  let awayCovers = () => [];
  const margins = (width, height, panels = covers()) => panelMargins(width, height, panels);

  function frame(name, margin, into, width, height) {
    fit(gather(name), pitchOf(name), margin, name === 'all' ? null : { ...CLOSE, width, height }, into);
  }

  /**
   * The nearest the camera can stand with every corner that matters on
   * screen, then slid along the table until the slack is shared on both
   * sides of the shot, and asked again from there.
   */
  function fit(keep, pitch, margin, most, into) {
    camera.fov = FOV;
    const middle = new GFX.Box3().setFromPoints(keep).getCenter(new GFX.Vector3());
    const want = (margin.bottom - margin.top) / 2;
    const side = (margin.left - margin.right) / 2;
    const reach = Math.tan((FOV / 2) * (Math.PI / 180));
    const shift = { x: -side * reach * camera.aspect, z: (want * reach) / Math.sin(pitch) };
    const at = (dist) => {
      target.set(middle.x + shift.x * dist, 0, middle.z + shift.z * dist);
      place(dist, pitch);
    };
    let dist = 20;
    for (let pass = 0; pass < 6; pass++) {
      let near = 2, far = 2000;
      for (let i = 0; i < 26; i++) {
        dist = Math.sqrt(near * far);
        at(dist);
        if (fits(keep, margin, most)) far = dist;
        else near = dist;
      }
      dist = far;
      at(dist);
      let lo = Infinity, hi = -Infinity, left = Infinity, right = -Infinity;
      for (const p of keep) {
        const ndc = scratch.copy(p).project(camera);
        lo = Math.min(lo, ndc.y);
        hi = Math.max(hi, ndc.y);
        left = Math.min(left, ndc.x);
        right = Math.max(right, ndc.x);
      }
      const off = (lo + hi) / 2 - want;
      const offX = (left + right) / 2 - side;
      if (Math.abs(off) < 0.004 && Math.abs(offX) < 0.004) break;
      shift.z -= (off * reach) / Math.sin(pitch);
      shift.x += offX * reach * camera.aspect;
    }
    at(dist);
    into.position.copy(camera.position);
    into.target.copy(target);
  }

  const shots = Object.fromEntries(VIEWS.map((name) => [name, { position: new GFX.Vector3(), target: new GFX.Vector3() }]));
  let view = 'all';
  let backed = false;
  const shotNow = () => shots[backed ? 'all' : view];
  const look = { position: new GFX.Vector3(), target: new GFX.Vector3() };
  let away = null;
  let moving = false;
  let framed = '';

  function frameHome({ glide = false } = {}) {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    arrange(w / h < 0.85 ? 'tall' : 'wide');
    if (typeof document !== 'undefined') {
      document.body.dataset.shape = shape;
      if (isShort(w, h)) document.body.dataset.short = 'true';
      else delete document.body.dataset.short;
    }
    if (away) aim();
    const margin = margins(w, h);
    const key = JSON.stringify([w, h, shape, margin].map((v) => (typeof v === 'object' ? Object.values(v).map((n) => n.toFixed(3)) : v)));
    if (key !== framed) {
      framed = key;
      for (const name of VIEWS) frame(name, margin, shots[name], w, h);
      if (!away && !glide) {
        look.position.copy(shotNow().position);
        look.target.copy(shotNow().target);
      }
    }
    moving = true;
    updateCamera(0);
  }

  function show(name) {
    if (!VIEWS.includes(name) || name === view) return false;
    view = name;
    moving = true;
    for (const fn of viewed) fn(name);
    return true;
  }

  function standBack(on) {
    if (backed === Boolean(on)) return;
    backed = Boolean(on);
    moving = true;
  }

  function focus(point, { radius = 6, pitch = 0.98 } = {}) {
    away = { point: point.clone(), radius, pitch, position: new GFX.Vector3(), target: new GFX.Vector3() };
    aim();
  }

  function aim() {
    if (!away) return;
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    const { point: p, radius: r } = away;
    const keep = [];
    for (const x of [p.x - r, p.x + r]) for (const y of [0, p.y + 2]) for (const z of [p.z - r, p.z + r]) keep.push(new GFX.Vector3(x, y, z));
    fit(keep, away.pitch, margins(w, h, awayCovers()), { ...CLOSE, width: w, height: h }, away);
    moving = true;
    updateCamera(0);
  }

  function release() {
    away = null;
    moving = true;
  }

  function updateCamera(dt) {
    if (!moving && !away) return;
    const want = away ?? shotNow();
    const k = dt > 0 ? 1 - Math.exp(-dt * (away ? 3.2 : 5.5)) : 0;
    look.position.lerp(want.position, k);
    look.target.lerp(want.target, k);
    const dist = look.position.distanceTo(look.target);
    camera.near = Math.max(0.5, dist / 60);
    camera.far = dist * 6;
    camera.updateProjectionMatrix();
    camera.position.copy(look.position);
    camera.lookAt(look.target);
    camera.updateMatrixWorld(true);
    if (look.position.distanceToSquared(want.position) < 1e-6 && look.target.distanceToSquared(want.target) < 1e-6) moving = false;
  }

  const viewed = new Set();

  frameHome();
  const observer = new ResizeObserver(() => frameHome());
  observer.observe(stage);

  return {
    room, camera, focus, release, updateCamera, show, standBack, frames, lights,
    frame: frameHome,
    set covers(fn) {
      covers = fn;
      framed = '';
      frameHome();
    },
    set awayCovers(fn) {
      awayCovers = fn;
      aim();
    },
    get shape() { return shape; },
    get view() { return view; },
    get moving() { return moving; },
    onArrange(fn) {
      arranged.add(fn);
      return () => arranged.delete(fn);
    },
    onView(fn) {
      viewed.add(fn);
      return () => viewed.delete(fn);
    },
    grill, board, knife, guide, tray, chimney, sauce, probe, tongs, spatula, cooler, sack, plate, props, table, fence,
  };
}

/**
 * The light at the end of the day: a low gold sun from the left as the key,
 * the one that casts; a cool blue sky over everything; the string of bulbs
 * along the fence, warm; and the coals' own glow up out of the grill, which
 * the game turns up and down with the fire.
 */
function light({ stage, GFX, fence }) {
  const scene = stage._scene;
  const renderer = stage._renderer;
  try {
    const env = dusk(GFX);
    if (env) {
      const pmrem = new GFX.PMREMGenerator(renderer);
      scene.environment = pmrem.fromEquirectangular(env).texture;
      pmrem.dispose();
    }
  } catch {
  }
  scene.environmentIntensity = 0.55;

  scene.traverse((o) => {
    if (o.isHemisphereLight) {
      o.color.set(0xb8c4e8);
      o.groundColor.set(0x6a4a34);
      o.intensity = 0.55;
    }
  });

  const key = stage._key;
  key.color.set(0xffc98e);
  key.intensity = 2.3;
  key.position.set(-30, 22, 12);
  key.target.position.set(0, 0, 0);
  key.target.updateMatrixWorld();
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 2;
  const cam = key.shadow.camera;
  cam.left = -46;
  cam.right = 46;
  cam.top = 32;
  cam.bottom = -32;
  cam.near = 1;
  cam.far = 110;
  cam.updateProjectionMatrix();

  scene.traverse((o) => {
    if (o.isDirectionalLight && o !== key) {
      o.color.set(0x9fb2e8);
      o.intensity = 0.35;
      o.position.set(20, 16, 14);
    }
  });

  /** Two warm pools from the bulbs, one over each end of the table. */
  const strings = [];
  for (const x of [-22, 20]) {
    const p = new GFX.PointLight(0xffc27a, 120, 70, 2);
    p.name = 'string-light';
    p.position.set(x, 26, -8);
    scene.add(p);
    strings.push(p);
  }
  void fence;

  /** The coals' glow: up out of the grill, orange, as bright as the fire. */
  const coals = new GFX.PointLight(0xff7a2e, 0, 40, 2);
  coals.name = 'coal-light';
  scene.add(coals);

  if (stage._ground) stage._ground.visible = false;
  return { key, strings, coals };
}
