/**
 * The game: the fire, the food, the meshes that show them, and the hand that
 * works them.
 *
 * Every place food can be — the sheet pan it comes out on, the grate, the
 * board, the plate — is a frame, a group in the scene, and food is drawn by
 * hanging its mesh off whichever frame it is in at the pose its simulation
 * gives it. Moving food is taking it out of one and putting it in another.
 * Only the grate cooks; everywhere else, food rests in the evening air, its
 * middle still climbing for a while after it comes off (sim/grill.js).
 *
 * The hand is the pointer, and what it holds. Most of the time that is the
 * tongs: click a piece on the grate to turn it over, drag it to move it,
 * right-click to give it an eighth of a turn for a crosshatch. Click the
 * chimney to light it and, once it has caught, again to pick it up and pour
 * the coals where you want them. Click the jar, the salt, the mill or the
 * probe to pick that up instead, and the next clicks are brushing, seasoning
 * or taking a temperature; click it again, or press escape, to put it down.
 * Over the board, with something on it, the hand is the knife.
 */

import { BOARD } from '../scene/board.js';
import { GRATE_Y, LAYOUT, PLATE_SCALE, VIEWS } from '../scene/kitchen.js';
import { PLATE } from '../scene/cookware.js';
import { CHIMNEY as CHIMNEY_SIZE, TRAY } from '../scene/patio.js';
import { CHIMNEY, VENTS } from '../sim/coals.js';
import { GRATE, brush, createFood, faceDown, lift, pose, press, season, turnOver, twist } from '../sim/food.js';
import { createGrill } from '../sim/grill.js';
import { measure, split } from '../geometry/slice.js';
import { cutSolid } from '../food/cuts.js';
import { conjugate, rotate } from '../sim/quat.js';
import { createCoalView } from '../view/coals.js';
import { createFoodViews } from '../view/food.js';
import { DISHES, TARGET, ticket } from './dishes.js';
import { gradeDish, measureDish } from './grade.js';
import { createPointer } from './pointer.js';

/** How far the pointer has to travel before a press is a drag rather than a click. */
const DRAG = 7;
const DRAG_TOUCH = 16;

/** How high over whatever it is above food is carried. */
const CARRY = 2.2;

/**
 * How much faster the clock runs while the cook is waiting: with food over
 * the coals, fast; with only the chimney catching or a steak resting, faster
 * still. The wait stops by itself the moment the food wants the cook (see
 * `reached`): the coals ready to pour, a side seared, a piece nearly at its
 * pull temperature, the first black, a rest done. A flare-up alone does not
 * stop it (they come every few seconds over fat); one that starts to burn
 * the food does. So nothing is missed.
 */
export const FAST = 20;
export const FAST_IDLE = 60;
/** How often, in real seconds, a wait looks to see if it should stop. */
const LOOK = 0.12;
/** The longest a wait runs with nothing coming, in seconds on the game's clock. */
const LONGEST_WAIT = 300;

/** How hard the chimney pours, in fuel a second, while it is tipped over the grill. */
const POUR = 40;

/** How much one click over the grate pours, of the chimney's 160: six or seven clicks empty it. */
const POUR_CLICK = 26;

/** The knife's chop: down, a beat on the board, back up. */
const CHOP = { down: 0.07, up: 0.14 };

export function createGame({ stage, GFX, kitchen }) {
  const camera = kitchen.camera;
  const pointer = createPointer({ GFX, stage, camera });
  const views = createFoodViews(GFX);
  const sim = createGrill();
  const fire = sim.fire;
  const coalView = createCoalView(GFX, kitchen.frames.grill);
  const listeners = new Set();
  const frames = { ...kitchen.frames, hand: kitchen.room };

  /** Everything on the go: the food, where each piece is, and what the hand has. */
  const state = {
    dish: DISHES.ribeye,
    foods: [],
    where: new Map(),
    /** What the hand is holding: nothing, a piece (and where it came from), or a tool. */
    hand: { food: null, from: null, tool: 'tongs', carrying: false },
    probeIn: null,
    /** The last piece touched: the bar's buttons act on it. */
    selected: null,
    /** What has been cut on the board: the piece, its slices, and the cuts made. */
    cut: null,
    plated: false,
    live: false,
    clock: 0,
    fast: false,
    stats: { flips: 0, twists: 0, presses: 0, tears: 0, flares: 0, pokes: 0, lidLifts: 0, cuts: 0 },
  };

  function emit(type, detail = {}) {
    const e = { type, ...detail };
    for (const fn of listeners) fn(e);
  }

  /* ------------------------------------------------------------------ */
  /* Frames and points                                                   */
  /* ------------------------------------------------------------------ */

  const v3 = (x = 0, y = 0, z = 0) => new GFX.Vector3(x, y, z);
  /** A point in the yard into `frame`'s own coordinates. */
  const toFrame = (frame, p) => frame.worldToLocal(p.clone());
  const toWorld = (frame, x, y, z) => frame.localToWorld(v3(x, y, z));

  /** Where the pointer is: over which place, the point it touches there in that place's frame, and the hotspot it is over, if any. */
  let zone = { zone: null, point: null, hot: null };

  /** The things to click that are not a surface: found on the screen, by how near the pointer is to them. */
  function hotspots() {
    const grill = kitchen.grill;
    const out = [];
    const handle = grill.group.getObjectByName('lid-handle');
    if (handle) out.push({ name: 'lid', at: handle.getWorldPosition(v3()), r: 46 });
    const tab = grill.group.getObjectByName('vent-tab');
    if (tab) out.push({ name: 'vent', at: tab.getWorldPosition(v3()), r: 34 });
    const ch = kitchen.chimney.group;
    if (state.hand.tool !== 'chimney') out.push({ name: 'chimney', at: ch.localToWorld(v3(0, CHIMNEY_SIZE.h * 0.55, 0)), r: 70 });
    out.push({ name: 'sauce', at: kitchen.sauce.group.localToWorld(v3(0, 2.4, 0)), r: 46 });
    out.push({ name: 'salt', at: kitchen.props.salt.group.localToWorld(v3(0, 0.6, 0)), r: 40 });
    out.push({ name: 'pepper', at: kitchen.props.mill.group.localToWorld(v3(0, 2.2, 0)), r: 42 });
    if (!state.probeIn && state.hand.tool !== 'probe') out.push({ name: 'probe', at: kitchen.probe.group.localToWorld(v3(0, 0, 0)), r: 40 });
    out.push({ name: 'towel', at: kitchen.props.towel.group.localToWorld(v3(0, 0.3, 0)), r: 54 });
    if (kitchen.cooler.group.visible) out.push({ name: 'can', at: kitchen.cooler.can.localToWorld(v3(0, 2.4, 0)), r: 36 });
    return out;
  }

  function locate() {
    const found = { zone: null, point: null, hot: null, food: null };
    if (!pointer.state.inside) return found;
    const holding = state.hand.food;
    /** A tool in the hand looks for food and surfaces, not for other tools — except its own home, to put it down. */
    const hots = hotspots().filter((h) => !holding || h.name === 'lid' || h.name === 'vent');
    let best = null;
    for (const h of hots) {
      const s = pointer.screen(h.at);
      const d = Math.hypot(s.x - pointer.state.x, s.y - pointer.state.y);
      if (d < h.r && (!best || d / h.r < best.d)) best = { name: h.name, d: d / h.r };
    }
    const g = LAYOUT.grill;
    const pg = pointer.at(GRATE_Y);
    if (pg && Math.abs(pg.x - g.x) < GRATE.halfX + 0.6 && Math.abs(pg.z - g.z) < GRATE.halfZ + 0.6) {
      found.zone = 'grill';
      found.point = toFrame(frames.grill, pg);
    } else {
      const pb = pointer.at(BOARD.h);
      const pt = pointer.at(0.15);
      const pp = pointer.at(PLATE.floor * PLATE_SCALE);
      if (pb && Math.abs(pb.x - LAYOUT.board.x) < BOARD.w / 2 && Math.abs(pb.z - LAYOUT.board.z) < BOARD.d / 2) {
        found.zone = 'board';
        found.point = toFrame(frames.board, pb);
      } else if (pt && Math.abs(pt.x - LAYOUT.tray.x) < TRAY.w / 2 + 0.3 && Math.abs(pt.z - LAYOUT.tray.z) < TRAY.d / 2 + 0.3) {
        found.zone = 'tray';
        found.point = toFrame(frames.tray, pt);
      } else if (pp && Math.hypot(pp.x - LAYOUT.plate.x, pp.z - LAYOUT.plate.z) < PLATE.radius * PLATE_SCALE) {
        found.zone = 'plate';
        found.point = toFrame(frames.plate, pp);
      }
    }
    /** Food under the pointer wins over a tool behind it. */
    if (found.zone) found.food = foodAt(found.zone, found.point);
    if (best && !found.food) found.hot = best.name;
    else if (best && best.name === 'lid') found.hot = best.name;
    return found;
  }

  /** The piece in place `where` under `point` (in its frame), if any. */
  function foodAt(where, point) {
    if (where === 'grill') {
      const f = sim.at(point.x, point.z, 0.2);
      return f && state.where.get(f) === 'grill' ? f : null;
    }
    let best = null, near = Infinity;
    for (const food of state.foods) {
      if (state.where.get(food) !== where) continue;
      const c = Math.cos(-food.yaw), s = Math.sin(-food.yaw);
      const dx = point.x - food.pos[0], dz = point.z - food.pos[2];
      const lx = dx * c + dz * s, lz = -dx * s + dz * c;
      const b = food.bounds;
      const out = Math.max(Math.abs(lx) - b.x, Math.abs(lz) - b.z);
      /** Whatever is stacked on top is found first. */
      const score = out - food.pos[1] * 0.3;
      if (out < 0.25 && score < near) {
        near = score;
        best = food;
      }
    }
    return best;
  }

  /* ------------------------------------------------------------------ */
  /* Setting out an order                                                */
  /* ------------------------------------------------------------------ */

  /** Lays `foods` out on the sheet pan in rows, as they come, each turned the long way left to right. */
  /**
   * Lays `list` out on the tray or the board in rows, with the spare room
   * shared out evenly between the pieces and round the edges, so nothing
   * touches its neighbor or the rim. Only if they do not fit does it close
   * the gaps up.
   */
  function setOut(list, where = 'tray', area = where === 'tray' ? { w: TRAY.w - 0.9, d: TRAY.d - 0.9 } : { w: BOARD.w - 1.4, d: BOARD.d - 1.4 }) {
    const rows = [];
    let row = { items: [], w: 0, d: 0 };
    for (const food of list) {
      const b = food.bounds;
      const w = b.x * 2, d = b.z * 2;
      if (row.items.length && row.w + w + 0.5 * row.items.length > area.w) {
        rows.push(row);
        row = { items: [], w: 0, d: 0 };
      }
      row.items.push({ food, w, d });
      row.w += w;
      row.d = Math.max(row.d, d);
    }
    if (row.items.length) rows.push(row);
    const total = rows.reduce((a, r) => a + r.d, 0);
    const gz = Math.max(0.2, (area.d - total) / (rows.length + 1));
    let z = -(total + gz * (rows.length - 1)) / 2;
    for (const r of rows) {
      const gx = Math.max(0.2, (area.w - r.w) / (r.items.length + 1));
      let x = -(r.w + gx * (r.items.length - 1)) / 2;
      for (const it of r.items) {
        it.food.pos[0] = x + it.w / 2;
        it.food.pos[2] = z + r.d / 2;
        it.food.pos[1] = it.food.lift;
        x += it.w + gx;
      }
      z += r.d + gz;
    }
    for (const food of list) put(food, where);
  }

  function newFood(kind) {
    const food = createFood(kind);
    /** The heel goes on cut side down, so it toasts where it should; everything else as it comes. */
    if (kind === 'heel') {
      food.flipped = true;
      pose(food);
    }
    state.foods.push(food);
    return food;
  }

  /** Into a place: its frame, its list. */
  function put(food, where) {
    /** Nobody serves a steak with the thermometer still in it. */
    if (state.probeIn === food && where === 'plate') probe(food);
    state.where.set(food, where);
    views.move(food, frames[where]);
    for (const rider of riders(food)) {
      state.where.set(rider, where);
      views.move(rider, frames[where]);
    }
  }

  /** What is riding on a piece: cheese on a burger. */
  const riders = (food) => state.foods.filter((f) => f.on === food);

  /** Keeps whatever rides on a piece on top of it, wherever it is. */
  function settleRiders() {
    for (const food of state.foods) {
      if (!food.on || state.where.get(food) === 'grill') continue;
      const u = food.on;
      food.pos[0] = u.pos[0];
      food.pos[2] = u.pos[2];
      food.pos[1] = u.pos[1] - u.lift + u.bounds.y * 0.95;
      food.yaw = u.yaw + Math.PI / 4;
      pose(food);
      food.pos[1] = u.pos[1] - u.lift + u.bounds.y * 0.95;
    }
  }

  function order(id) {
    state.dish = DISHES[id] ?? DISHES.ribeye;
    reset();
  }

  function reset() {
    for (const food of state.foods) views.remove(food);
    state.foods.length = 0;
    state.where.clear();
    sim.reset();
    state.hand = { food: null, from: null, tool: 'tongs', carrying: false };
    state.probeIn = null;
    state.selected = null;
    state.cut = null;
    state.plated = false;
    state.clock = 0;
    state.fast = false;
    state.stats = { flips: 0, twists: 0, presses: 0, tears: 0, flares: 0, pokes: 0, lidLifts: 0, cuts: 0 };
    kitchen.grill.setLid(false);
    kitchen.grill.setVent(fire.state.vent);
    kitchen.release();
    kitchen.show('all');
    const dish = state.dish;
    const tray = dish.tray.map((kind) => newFood(kind));
    setOut(tray, 'tray');
    if (dish.board?.length) setOut(dish.board.map((kind) => newFood(kind)), 'board');
    emit('reset');
  }

  /* ------------------------------------------------------------------ */
  /* The tongs                                                           */
  /* ------------------------------------------------------------------ */

  /** Takes a piece into the hand, off wherever it is. Off the grate, it may tear. */
  function pickUp(food) {
    const from = state.where.get(food);
    if (food.on) {
      /** The cheese comes off the burger on its own only if it has not melted onto it. */
      if (food.melt > 0.35) return pickUp(food.on);
      food.on = null;
    }
    if (from === 'grill') {
      food.pulledAt = food.probe ? food.probe.shows : food.lastRead ?? null;
      const tear = lift(food, fire);
      if (tear > 0.05) {
        state.stats.tears += 1;
        emit('tear', { food, tear });
      }
      sim.remove(food);
    }
    state.hand.food = food;
    state.hand.from = from;
    state.selected = food;
    put(food, 'hand');
    follow();
    if (kitchen.view !== 'all') kitchen.standBack(true);
    emit('pickup', { food, from });
    return true;
  }

  /** The piece in the hand down where the pointer is, or back where it came from. */
  function letGo() {
    const food = state.hand.food;
    if (!food) return;
    const z = zone;
    const back = () => {
      const from = state.hand.from;
      if (from === 'grill') sim.add(food, food.home?.[0] ?? 0, food.home?.[2] ?? 0);
      put(food, from);
      if (from !== 'grill') food.pos = food.home ?? food.pos;
      if (from === 'plate') arrangePlate();
    };
    state.hand.food = null;
    kitchen.standBack(false);
    if (!z.zone) {
      back();
      restore(food, state.hand.from);
      emit('putback', { food });
      return;
    }
    if (z.zone === 'grill') {
      const under = food.kind === 'cheese' ? sim.at(z.point.x, z.point.z, 0.3) : null;
      if (under && under.kind === 'patty') {
        sim.lay(food, under);
        put(food, 'grill');
        emit('cheese', { food, on: under });
        return;
      }
      pose(food);
      sim.add(food, z.point.x, z.point.z);
      put(food, 'grill');
      emit('on-grill', { food, from: state.hand.from });
      return;
    }
    if (z.zone === 'plate') {
      put(food, 'plate');
      if (state.cut?.food === food) state.cut.onPlate = true;
      arrangePlate();
      sim.keep(food);
      emit('plate-add', { food });
      return;
    }
    /** On the board or the tray: where it is dropped, flat, kept apart from what is there. */
    food.pos[0] = z.point.x;
    food.pos[2] = z.point.z;
    pose(food);
    clampInto(food, z.zone);
    put(food, z.zone);
    if (state.cut?.food === food) state.cut.onPlate = false;
    sim.keep(food);
    emit('set-down', { food, where: z.zone });
  }

  /** Puts a piece back where it was, as it was: the grate, at its old place; anywhere else, at its old place there. */
  function restore(food, from) {
    if (!food.home) return;
    if (from === 'grill') return;
    food.pos[0] = food.home[0];
    food.pos[1] = food.home[1];
    food.pos[2] = food.home[2];
  }

  function clampInto(food, where) {
    const area = where === 'tray' ? { w: TRAY.w, d: TRAY.d } : { w: BOARD.w - 0.6, d: BOARD.d - 0.6 };
    const b = food.bounds, c = Math.abs(Math.cos(food.yaw)), s = Math.abs(Math.sin(food.yaw));
    const hx = Math.min(area.w / 2, b.x * c + b.z * s), hz = Math.min(area.d / 2, b.x * s + b.z * c);
    food.pos[0] = Math.max(-area.w / 2 + hx, Math.min(area.w / 2 - hx, food.pos[0]));
    food.pos[2] = Math.max(-area.d / 2 + hz, Math.min(area.d / 2 - hz, food.pos[2]));
  }

  /** Over it goes, with the tongs. Not with cheese melting on it. */
  function flip(food = state.selected) {
    const where = food && state.where.get(food);
    if (!where || state.hand.food === food) return false;
    if (where !== 'grill') {
      /** Off the fire it just turns over where it lies: to season the other side, or to plate it best side up. */
      if (riders(food).length) {
        emit('flip-loaded', { food });
        return false;
      }
      turnOver(food);
      put(food, where);
      state.selected = food;
      emit('flip', { food });
      return true;
    }
    if (riders(food).length) {
      emit('flip-loaded', { food });
      return false;
    }
    const tear = lift(food, fire);
    if (tear > 0.05) {
      state.stats.tears += 1;
      emit('tear', { food, tear });
    }
    turnOver(food);
    sim.move(food, food.pos[0], food.pos[2]);
    state.stats.flips += 1;
    state.selected = food;
    emit('flip', { food });
    return true;
  }

  /** An eighth of a turn where it lies: for crosshatch on the grate, and to line up a steak for the knife on the board. */
  function turn(food = state.selected, dir = 1) {
    if (!food) return false;
    const where = state.where.get(food);
    if (where === 'grill') {
      lift(food, fire);
      twist(food, (dir * Math.PI) / 4);
      sim.move(food, food.pos[0], food.pos[2]);
    } else if (where === 'board' || where === 'tray') {
      if (state.cut?.food === food && state.cut.slices.length > 1) {
        emit('turn-cut');
        return false;
      }
      twist(food, (dir * Math.PI) / 4);
      food.pos[1] = food.lift;
      clampInto(food, where);
    } else return false;
    state.stats.twists += 1;
    state.selected = food;
    emit('turn', { food, where });
    return true;
  }

  /** The spatula, pressed down on a burger: juice out, flames up. */
  function squash(food = state.selected) {
    if (!food || state.where.get(food) !== 'grill' || !press(food, fire)) return false;
    state.stats.presses += 1;
    spatulaPress = 0.35;
    spatulaAt = food;
    emit('press', { food });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* The fire                                                            */
  /* ------------------------------------------------------------------ */

  function lightChimney() {
    if (!fire.light()) return false;
    emit('light');
    return true;
  }

  function chimneyReady() {
    return fire.state.chimney.lit >= 0.6;
  }

  /** The chimney into the hand, to pour; or back down on the table. */
  function takeChimney(on = state.hand.tool !== 'chimney') {
    if (on) {
      if (!fire.state.chimney.burning && fire.state.chimney.fuel > 0) return lightChimney();
      if (fire.state.chimney.fuel <= 0) return false;
      if (!chimneyReady()) {
        emit('chimney-wait', { lit: fire.state.chimney.lit });
        return false;
      }
      setTool('chimney');
      /** Close in on the grate to pour; `setTool` stands back again once the chimney is put down. */
      if (kitchen.view !== 'grill') {
        kitchen.show('grill');
        closedInToPour = true;
      }
      return true;
    }
    setTool('tongs');
    return true;
  }

  /** Everything left in the chimney, poured out in one go: banked on the left for two zones, or spread all over. */
  function dump(where = 'left') {
    const c = fire.state.chimney;
    if (!c.burning && c.fuel > 0 && c.poured === 0) {
      emit('chimney-wait', { lit: 0 });
      return false;
    }
    if (c.fuel <= 0) return false;
    if (!chimneyReady()) {
      emit('chimney-wait', { lit: c.lit });
      return false;
    }
    fire.dump(where);
    emit('dump', { where });
    if (state.hand.tool === 'chimney') setTool('tongs');
    return true;
  }

  function setLid(down = !fire.state.lid) {
    if (!fire.lid(down)) return false;
    kitchen.grill.setLid(down);
    if (!down) state.stats.lidLifts += 1;
    emit(down ? 'lid-down' : 'lid-up');
    return true;
  }

  function setVent(v = (fire.state.vent + 1) % VENTS.length) {
    fire.vent(v);
    kitchen.grill.setVent(fire.state.vent);
    emit('vent', { vent: fire.state.vent, name: VENTS[fire.state.vent].name });
    return true;
  }

  function oilGrate() {
    fire.oil();
    towelWipe = 0.9;
    emit('oil', { hot: fire.power(fire.cellAt(0, 0)) > 0.1 || fire.total > 20 });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Tools                                                               */
  /* ------------------------------------------------------------------ */

  /** Whether the camera closed in on the grill for the pour, and so should stand back after it. */
  let closedInToPour = false;

  function setTool(tool) {
    if (state.hand.food) letGo();
    if (state.hand.tool === tool && tool !== 'tongs') tool = 'tongs';
    const was = state.hand.tool;
    state.hand.tool = tool;
    if (was === 'chimney' && tool !== 'chimney' && closedInToPour) {
      closedInToPour = false;
      if (kitchen.view === 'grill') kitchen.show('all');
    }
    emit('tool', { tool });
  }

  /** What the tool in the hand does to `food`, at `point` in the frame the food is in. */
  function useOn(food, point) {
    const tool = state.hand.tool;
    state.selected = food;
    if (tool === 'brush') {
      const got = brush(food, point.x, point.z, 1.0, 0.3);
      if (got > 0) emit('brush', { food });
      return got > 0;
    }
    if (tool === 'salt' || tool === 'pepper') {
      season(food, tool, 1);
      emit(tool, { food });
      return true;
    }
    if (tool === 'probe') return probe(food);
    return false;
  }

  function probe(food) {
    if (state.probeIn === food) {
      food.lastRead = food.probe?.shows ?? null;
      food.probe = null;
      state.probeIn = null;
      emit('probe-out', { food });
      return true;
    }
    if (state.probeIn) {
      state.probeIn.lastRead = state.probeIn.probe?.shows ?? null;
      state.probeIn.probe = null;
    }
    state.probeIn = food;
    food.probed = true;
    food.probe = { shows: state.probeShows ?? 22 };
    state.stats.pokes += 1;
    emit('probe-in', { food });
    setTool('tongs');
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* The knife                                                           */
  /* ------------------------------------------------------------------ */

  const knife = { x: 0, z: 0, chop: null, mode: 'rest' };

  /** The steak on the board, if there is one to cut: the biggest piece of meat there. */
  function onBoard() {
    return state.foods.find((f) => state.where.get(f) === 'board' && f.kind === 'steak') ?? null;
  }

  /** A cut where the knife is, straight down across the board: z = `z` in the board's frame. */
  function cut(z) {
    const food = onBoard();
    if (!food) return 0;
    /** The probe comes out before the knife goes in. */
    if (state.probeIn === food) probe(food);
    if (!state.cut || state.cut.food !== food) {
      state.cut = { food, slices: [{ solid: cutSolid(food.kind) }], cuts: [], onPlate: false };
    }
    /** The plane, in the steak's own frame. */
    const inv = conjugate(food.rot);
    const n = rotate(inv, [0, 0, 1]);
    const p = rotate(inv, [0 - food.pos[0], 0 - food.pos[1], z - food.pos[2]]);
    const offset = n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
    const next = [];
    let made = 0;
    for (const s of state.cut.slices) {
      const { front, back } = split(s.solid, { normal: n, offset }, { flesh: () => [0.8, 0.3, 0.3] });
      if (front.length && back.length) made += 1;
      for (const solid of [...front, ...back]) {
        if (measure(solid).volume > 0.02) next.push({ solid });
      }
    }
    if (!made) return 0;
    state.cut.slices = next;
    state.cut.cuts.push({ normal: n, offset, along: Math.abs(n[0]) });
    state.stats.cuts += 1;
    spreadSlices();
    return made;
  }

  /** The slices nudged apart along the knife's line, so each cut face shows. */
  function spreadSlices() {
    const c = state.cut;
    if (!c) return;
    const last = c.cuts[c.cuts.length - 1];
    const n = last.normal;
    const info = c.slices.map((s) => {
      const m = measure(s.solid);
      return { s, d: m.centroid[0] * n[0] + m.centroid[1] * n[1] + m.centroid[2] * n[2] };
    }).sort((a, b) => a.d - b.d);
    const mid = (info.length - 1) / 2;
    /**
     * Once it is properly sliced, the slices lean over onto each other like
     * shingles, so the cut faces show — the pink of it is the point. They
     * lean about the knife's line, at their bottom edge, in the steak's own
     * frame (which may be upside down, so "up" is worked out, not assumed).
     */
    const up = rotate(conjugate(c.food.rot), [0, 1, 0]);
    const axis = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]];
    const shingle = info.length >= 3;
    info.forEach((it, i) => {
      const k = (i - mid) * (shingle ? 0.32 : 0.16);
      it.s.shift = [n[0] * k, 0, n[2] * k];
      if (shingle) {
        const m = measure(it.s.solid);
        const half = (Math.abs(up[0]) * (m.max[0] - m.min[0]) + Math.abs(up[1]) * (m.max[1] - m.min[1]) + Math.abs(up[2]) * (m.max[2] - m.min[2])) / 2;
        it.s.pivot = [m.centroid[0] - up[0] * half, m.centroid[1] - up[1] * half, m.centroid[2] - up[2] * half];
        it.s.axis = axis;
        it.s.lean = 0.62;
        /** Leaning lowers its top; lift it a touch so it rests on its neighbor rather than sinking through. */
        it.s.shift[1] = 0.04 * half;
      } else {
        it.s.lean = 0;
      }
    });
    views.slices(c.food, c.slices);
  }

  function chop() {
    if (knife.chop || !onBoard()) return false;
    knife.chop = { t: 0, z: knife.z, cut: false };
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* The plate                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Lays out what is on the plate: a burger stacked in the middle — heel,
   * patty with its cheese, then the top — and everything else round it,
   * left to right, a sliced steak fanned across the middle.
   */
  function arrangePlate() {
    const on = state.foods.filter((f) => state.where.get(f) === 'plate' && !f.on);
    const heel = on.find((f) => f.kind === 'heel');
    const top = on.find((f) => f.kind === 'bun');
    const patty = on.find((f) => f.kind === 'patty');
    let rest = on;
    if (heel) {
      heel.flipped = false;
      heel.yaw = 0;
      pose(heel);
      heel.pos = [0, heel.lift, 0];
      let y = heel.bounds.y * 0.92;
      if (patty) {
        patty.yaw = 0;
        pose(patty);
        patty.pos = [0, y + patty.lift, 0];
        y += patty.bounds.y + (riders(patty).length ? 0.06 : 0);
      }
      if (top) {
        top.flipped = false;
        top.yaw = 0.3;
        pose(top);
        top.pos = [0.15, y + top.lift, -0.05];
      }
      rest = on.filter((f) => f !== heel && f !== top && f !== patty);
    }
    const width = rest.reduce((a, f) => a + Math.min(f.bounds.x, f.bounds.z) * 2 + 0.3, 0);
    let x = heel ? 3.2 : -width / 2;
    for (const f of rest) {
      const long = f.bounds.x >= f.bounds.z;
      const across = Math.min(f.bounds.x, f.bounds.z) * 2 + 0.3;
      if (state.cut?.food !== f) {
        f.yaw = long ? Math.PI / 2 : 0;
        pose(f);
      }
      f.pos = [x + across / 2, f.lift, 0];
      x += across;
    }
    settleRiders();
  }

  function plateIt() {
    if (state.plated) return false;
    const p = measureDish(game);
    if (!p.ready) return false;
    if (state.hand.food) letGo();
    state.plated = true;
    state.fast = false;
    const report = gradeDish(state.dish, p, game);
    kitchen.focus(v3(LAYOUT.plate.x, 1, LAYOUT.plate.z), { radius: PLATE.radius * PLATE_SCALE + 0.6, pitch: 0.9 });
    emit('plated', { report });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* The pointer                                                         */
  /* ------------------------------------------------------------------ */

  let press0 = null;
  let dragging = false;
  let spatulaPress = 0, spatulaAt = null;
  let towelWipe = 0;
  let pouring = false;
  let brushing = false;
  const touchy = () => (press0?.touch ? DRAG_TOUCH : DRAG);

  function onMove(event) {
    pointer.aim(event);
    zone = locate();
    if (press0 && !dragging && Math.hypot(event.clientX - press0.x, event.clientY - press0.y) > touchy()) {
      dragging = true;
      startDrag();
    }
    if (dragging && brushing && zone.food) useOn(zone.food, zone.point);
  }

  function startDrag() {
    let tool = state.hand.tool;
    const z = press0.zone;
    /** A drag on a piece off the grate means move it, whatever is in the hand: the tool goes down, the tongs come up. */
    if (tool !== 'tongs' && tool !== 'brush' && z.food && z.zone !== 'grill' && !state.hand.food) {
      setTool('tongs');
      tool = 'tongs';
    }
    if (tool === 'tongs' && z.food && !state.hand.food) {
      z.food.home = [...z.food.pos];
      pickUp(z.food);
      state.hand.carrying = false;
      return;
    }
    if (tool === 'brush') brushing = true;
    if (tool === 'chimney') pouring = true;
  }

  function onDown(event) {
    if (event.button === 2) return;
    pointer.aim(event);
    zone = locate();
    press0 = { x: event.clientX, y: event.clientY, zone, touch: event.pointerType === 'touch' };
    dragging = false;
    stage.setPointerCapture?.(event.pointerId);
    if (state.hand.tool === 'chimney' && zone.zone === 'grill') pouring = true;
    if (state.hand.tool === 'brush' && zone.food) {
      brushing = true;
      useOn(zone.food, zone.point);
    }
    if (state.live) event.preventDefault?.();
  }

  function onUp(event) {
    if (event.button === 2) return;
    pointer.aim(event);
    zone = locate();
    const was = press0;
    press0 = null;
    pouring = false;
    const wasBrushing = brushing;
    brushing = false;
    if (!was || !state.live) return;
    if (dragging) {
      dragging = false;
      if (state.hand.food && !state.hand.carrying) letGo();
      return;
    }
    if (!wasBrushing || state.hand.tool !== 'brush') click(zone);
  }

  function click(z) {
    const hand = state.hand;
    if (hand.food) {
      letGo();
      return;
    }
    if (z.hot && (!z.food || z.hot === 'lid')) {
      switch (z.hot) {
        case 'lid': setLid(); return;
        case 'vent': setVent(); return;
        case 'chimney': takeChimney(); return;
        case 'sauce': setTool('brush'); return;
        case 'salt': setTool('salt'); return;
        case 'pepper': setTool('pepper'); return;
        case 'probe': setTool('probe'); return;
        case 'towel': oilGrate(); return;
        case 'can': emit('chill'); return;
        default: break;
      }
    }
    if (hand.tool === 'chimney') {
      if (z.zone === 'grill') {
        const got = fire.pour(z.point.x, z.point.z, POUR_CLICK);
        if (got > 0) emit('pour', { x: z.point.x, z: z.point.z, amount: got });
        if (fire.state.chimney.fuel <= 0) setTool('tongs');
      } else setTool('tongs');
      return;
    }
    if (z.food && hand.tool !== 'tongs') {
      useOn(z.food, z.point);
      return;
    }
    if (hand.tool !== 'tongs') {
      /** A tool clicked on nothing goes back where it lives. */
      if (!z.zone || z.zone === 'board' || z.zone === 'tray') setTool('tongs');
      return;
    }
    if (z.zone === 'board' && onBoard() && (!z.food || z.food === onBoard())) {
      chop();
      return;
    }
    if (!z.food) return;
    if (z.zone === 'grill') {
      flip(z.food);
      return;
    }
    /** Off the grate, a click picks a piece up to carry; the next click puts it down. */
    z.food.home = [...z.food.pos];
    pickUp(z.food);
    hand.carrying = true;
  }

  function onContext(event) {
    event.preventDefault();
    pointer.aim(event);
    zone = locate();
    if (!state.live) return;
    if (zone.food) turn(zone.food, event.shiftKey ? -1 : 1);
  }

  function onLeave() {
    pointer.state.inside = false;
    zone = { zone: null, point: null, hot: null, food: null };
  }

  /** Over the board or the grill the wheel closes in on it; back, it stands back. */
  function onWheel(event) {
    if (!state.live) return;
    event.preventDefault();
    if (event.deltaY < 0 && (zone.zone === 'board' || zone.zone === 'grill')) look(zone.zone);
    else if (event.deltaY > 0) look('all');
  }

  function look(name) {
    if (!VIEWS.includes(name)) return false;
    kitchen.standBack(false);
    return kitchen.show(name);
  }

  /** Fast with food over the coals, faster with none. */
  const hurry = () => (state.foods.some((f) => state.where.get(f) === 'grill') ? FAST : FAST_IDLE);

  /**
   * What a wait is waiting for: the next step on the ticket ticked; the
   * chimney ready to pour; and for each piece over the coals, the side down
   * seared, the first black, or the middle a couple of degrees short of
   * where it is pulled. Whatever was already so when the wait began does
   * not count.
   */
  function milestones() {
    const p = measureDish(game);
    /** Pulling it is the cook's to do, and `close` has already said when: the temperature step is not waited for. */
    const done = new Set(ticket(state.dish, p, {}).filter((l) => l.done && l.id !== 'temp').map((l) => l.id));
    const c = fire.state.chimney;
    if (c.lit >= 0.6 && c.fuel > 0 && !(c.poured > 0)) done.add('chimney');
    p.items.forEach((it, i) => {
      if (it.where !== 'grill') return;
      if (it.food.def.shape === 'slab' && it.crust[faceDown(it.food)] >= 0.85) done.add(`turn:${i}`);
      if (it.burnt > 0.08) done.add(`burn:${i}`);
      const pull = TARGET[it.kind]?.pull[0];
      if (it.meat && pull && it.center >= pull - 2) done.add(`close:${i}`);
    });
    return done;
  }
  let waitFrom = null, lookIn = 0, waitedAt = 0;
  function stopWaiting(why) {
    state.fast = false;
    waitFrom = null;
    emit('fast', { on: false, reached: why });
  }
  function reached(dt) {
    if (!state.fast) {
      waitFrom = null;
      return;
    }
    lookIn -= dt;
    if (waitFrom && lookIn > 0) return;
    lookIn = LOOK;
    const now = milestones();
    if (!waitFrom) {
      waitFrom = now;
      waitedAt = state.clock;
      return;
    }
    const what = [...now].find((id) => !waitFrom.has(id));
    if (what) stopWaiting(what.split(':')[0]);
    else if (state.clock - waitedAt > LONGEST_WAIT) stopWaiting('long');
  }

  const KEYS = {
    l: () => setLid(), f: () => flip(zone.food ?? state.selected), r: () => turn(zone.food ?? state.selected),
    p: () => squash(zone.food ?? state.selected), o: () => oilGrate(), b: () => setTool('brush'), t: () => setTool('probe'),
    s: () => setTool('salt'), k: () => setTool('pepper'), c: () => chop(), g: () => takeChimney(),
    1: () => setVent(0), 2: () => setVent(1), 3: () => setVent(2),
    v: () => look(VIEWS[(VIEWS.indexOf(kitchen.view) + 1) % VIEWS.length]),
    ' ': () => {
      state.fast = !state.fast;
      emit('fast', { on: state.fast });
    },
    enter: () => plateIt(),
    escape: () => setTool('tongs'),
  };

  function onKey(event) {
    if (!state.live || /^(input|textarea)$/i.test(event.target.tagName)) return;
    if (event.target.closest?.('button') && (event.key === ' ' || event.key === 'Enter')) return;
    const fn = KEYS[event.key.toLowerCase()];
    if (!fn) return;
    event.preventDefault();
    fn();
  }

  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('pointerleave', onLeave);
  stage.addEventListener('contextmenu', onContext);
  stage.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);

  /* ------------------------------------------------------------------ */
  /* Each frame                                                          */
  /* ------------------------------------------------------------------ */

  /** The piece in the hand, under the pointer, lifted clear of whatever it is over. */
  function follow() {
    const food = state.hand.food;
    if (!food) return;
    const at = pointer.at(zone.zone === 'grill' ? GRATE_Y : zone.zone === 'board' ? BOARD.h : 1.0);
    if (!at) return;
    food.pos[0] = at.x;
    food.pos[1] = at.y + CARRY + food.lift;
    food.pos[2] = at.z;
    settleRiders();
  }

  const smooth = (dt, rate) => 1 - Math.exp(-dt * rate);

  /** The tongs follow the hand: over a piece in reach, and holding one being carried. */
  function updateTongs(dt) {
    const t = kitchen.tongs;
    const food = state.hand.food;
    const over = state.hand.tool === 'tongs' && !food && zone.food && zone.zone === 'grill' ? zone.food : null;
    const show = Boolean(food || over);
    t.group.visible = show;
    if (!show) return;
    const target = food ?? over;
    const frame = frames[state.where.get(target)];
    const tip = toWorld(frame, target.pos[0], target.pos[1] - target.lift + target.bounds.y + 0.15, target.pos[2]);
    const a = 0.62;
    const want = tip.clone().add(v3(0, 9.6 * Math.sin(a), 9.6 * Math.cos(a)));
    t.group.position.lerp(want, smooth(dt, 20));
    t.group.rotation.set(-a, 0, 0);
    t.open(food ? 0 : 0.8);
  }

  /** The chimney: on the table, or in the hand over the grill, tipped while it pours. */
  function updateChimney(dt) {
    const c = fire.state.chimney;
    kitchen.chimney.show(c.fuel / CHIMNEY, c.lit);
    const g = kitchen.chimney.group;
    let want, tilt = 0;
    if (state.hand.tool === 'chimney') {
      const at = pointer.at(GRATE_Y + 5) ?? v3(LAYOUT.grill.x, GRATE_Y + 5, LAYOUT.grill.z);
      want = v3(at.x - 1.5, GRATE_Y + 5, at.z - 1);
      tilt = pouring ? 1.25 : 0.25;
      if (pouring && zone.zone === 'grill' && c.fuel > 0) {
        const got = fire.pour(zone.point.x, zone.point.z, POUR * dt);
        if (got > 0 && Math.random() < 0.3) emit('pour', { x: zone.point.x, z: zone.point.z, amount: got, steady: true });
        if (c.fuel <= 0) {
          pouring = false;
          setTool('tongs');
        }
      }
    } else want = v3(LAYOUT.chimney.x, 0, LAYOUT.chimney.z);
    g.position.lerp(want, smooth(dt, 12));
    g.rotation.z += (tilt - g.rotation.z) * smooth(dt, 8);
  }

  /** The brush, the salt, the mill and the probe: in the hand when they are the tool, home when not. */
  function updateTools(dt) {
    const tool = state.hand.tool;
    const over = (height) => {
      const at = zone.zone ? pointer.at(height) : null;
      return at;
    };
    const brush = kitchen.sauce.brush;
    if (tool === 'brush' && zone.zone) {
      const at = zone.zone === 'grill' ? over(GRATE_Y) : over(1);
      if (at) {
        brush.parent !== kitchen.room && kitchen.room.attach(brush);
        brush.position.lerp(v3(at.x + 0.4, at.y + (brushing ? 1.0 : 1.8), at.z + 0.4), smooth(dt, 18));
        brush.rotation.set(0.3, 0, -0.5);
      }
    } else if (brush.parent === kitchen.room) {
      kitchen.sauce.group.attach(brush);
      const r = kitchen.sauce.rest;
      brush.position.set(r.x, r.y, r.z);
      brush.rotation.set(0, 0, r.tilt);
    }
    const probe = kitchen.probe.group;
    if (state.probeIn) {
      const food = state.probeIn;
      const frame = frames[state.where.get(food)];
      const top = toWorld(frame, food.pos[0] + food.bounds.x * 0.3, food.pos[1] - food.lift + food.bounds.y * 0.5 + 2.2, food.pos[2] + 0.4);
      probe.position.lerp(top, smooth(dt, 16));
      probe.rotation.set(0.35, 0, -0.5);
    } else if (tool === 'probe' && zone.zone) {
      const at = zone.zone === 'grill' ? over(GRATE_Y) : over(1);
      if (at) {
        probe.position.lerp(v3(at.x, at.y + 4.6, at.z), smooth(dt, 18));
        probe.rotation.set(0.2, 0, 0);
      }
    } else {
      probe.position.lerp(v3(LAYOUT.probe.x, 0.9, LAYOUT.probe.z), smooth(dt, 10));
      probe.rotation.set(0, 0, Math.PI / 2);
    }
    for (const [name, key] of [['salt', 'salt'], ['pepper', 'mill']]) {
      const g = kitchen.props[key].group;
      if (tool === name && zone.zone) {
        const at = zone.zone === 'grill' ? over(GRATE_Y) : over(1);
        if (at) g.position.lerp(v3(at.x + 1, at.y + 4, at.z + 1), smooth(dt, 14));
      } else g.position.lerp(v3(LAYOUT[key].x, 0, LAYOUT[key].z), smooth(dt, 10));
    }
    /** The towel, wiped along the grate when it oils it. */
    const towel = kitchen.props.towel.group;
    if (towelWipe > 0) {
      towelWipe -= dt;
      const k = 1 - towelWipe / 0.9;
      const p = toWorld(frames.grill, -GRATE.halfX + 2 + k * (GRATE.halfX * 2 - 4), 0.3, Math.sin(k * Math.PI * 6) * 3);
      towel.position.lerp(p, smooth(dt, 20));
    } else towel.position.lerp(v3(LAYOUT.towel.x, 0, LAYOUT.towel.z), smooth(dt, 10));
    /** The spatula, pressed down on a burger, then back. */
    const sp = kitchen.spatula.group;
    if (spatulaPress > 0 && spatulaAt) {
      spatulaPress -= dt;
      const p = toWorld(frames.grill, spatulaAt.pos[0], spatulaAt.bounds.y + 0.1, spatulaAt.pos[2] + 1.2);
      sp.position.lerp(p, smooth(dt, 25));
      sp.rotation.set(-0.15, Math.PI, 0);
    } else {
      sp.position.lerp(v3(LAYOUT.spatula.x, 0.03, LAYOUT.spatula.z), smooth(dt, 10));
      sp.rotation.set(0, LAYOUT.spatula.yaw, 0);
    }
  }

  /** The knife: over the steak on the board, its edge along the board's width; down when it chops. */
  function updateKnife(dt) {
    const food = onBoard();
    const k = kitchen.knife.group;
    const guide = kitchen.guide;
    guide.visible = false;
    const tongsBusy = state.hand.food || state.hand.tool !== 'tongs';
    if (food && zone.zone === 'board' && !tongsBusy && !knife.chop) {
      knife.mode = 'hover';
      knife.z = zone.point.z;
      knife.x = food.pos[0] + 3.8;
    } else if (!knife.chop) knife.mode = 'rest';
    const height = food ? food.bounds.y + 0.6 : 1;
    let target, tilt = -0.42, flat = false;
    if (knife.chop) {
      const c = knife.chop;
      c.t += dt;
      let h = height;
      if (c.t < CHOP.down) h *= 1 - c.t / CHOP.down;
      else if (c.t < CHOP.down + 0.03) h = 0;
      else h *= Math.min(1, (c.t - CHOP.down - 0.03) / CHOP.up);
      if (!c.cut && c.t >= CHOP.down) {
        c.cut = true;
        const n = cut(c.z);
        emit('chop', { cut: n });
      }
      if (c.t >= CHOP.down + 0.03 + CHOP.up) knife.chop = null;
      tilt = 0;
      target = toWorld(frames.board, knife.x, h, c.z);
    } else if (knife.mode === 'hover') {
      target = toWorld(frames.board, knife.x, height, knife.z);
      guide.visible = true;
      guide.scale.set(food.bounds.x * 2.4, food.bounds.y + 0.2, 1);
      const w = toWorld(frames.board, food.pos[0], (food.bounds.y + 0.2) / 2, knife.z);
      guide.position.copy(w);
      guide.rotation.set(0, 0, 0);
    } else {
      const r = kitchen.knife.rest;
      target = v3(r.x, r.y, r.z);
      flat = true;
    }
    k.position.lerp(target, knife.chop ? 1 : smooth(dt, 18));
    const rx = flat ? -Math.PI / 2 : tilt;
    k.rotation.x += (rx - k.rotation.x) * smooth(dt, 16);
  }

  let fps = 60;
  const game = {
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get dish() { return state.dish; },
    get foods() { return state.foods; },
    get where() { return state.where; },
    get fire() { return fire; },
    get grill() { return sim; },
    get hand() { return state.hand; },
    get zone() { return zone; },
    get selected() { return state.selected; },
    get probeIn() { return state.probeIn; },
    get cut() { return state.cut; },
    get plated() { return state.plated; },
    get clock() { return state.clock; },
    get stats() { return state.stats; },
    get fast() { return state.fast; },
    get hurry() { return hurry(); },
    set fast(on) {
      state.fast = Boolean(on);
      emit('fast', { on: state.fast });
    },
    get live() { return state.live; },
    set live(on) { state.live = Boolean(on); },
    get view() { return kitchen.view; },
    get progress() { return measureDish(game); },
    get quiet() {
      return !state.live || (!fire.state.chimney.burning && fire.total < 0.5 && !state.hand.food && !kitchen.moving);
    },
    get fps() { return fps; },
    /** The food views, for scripts and the console. */
    get views() { return views; },
    order, reset, look, plateIt,
    /**
     * For scripts and the screenshots: `food` straight to `where` — the
     * grate, the board, the tray or the plate — at (x, z) in its frame.
     */
    place(food, where, x = 0, z = 0) {
      const from = state.where.get(food);
      if (from === 'grill' && where !== 'grill') {
        food.pulledAt = food.probe ? food.probe.shows : food.lastRead ?? null;
        sim.remove(food);
      }
      const under = where === 'grill' && food.kind === 'cheese' ? sim.at(x, z, 0.3) : null;
      if (under && under.kind === 'patty') sim.lay(food, under);
      else if (where === 'grill') sim.add(food, x, z);
      else {
        food.pos[0] = x;
        food.pos[2] = z;
        pose(food);
        sim.keep(food);
      }
      put(food, where);
      if (where === 'plate') arrangePlate();
      return food;
    },
    /** For scripts: the tool `tool` used on `food`, at its middle. */
    apply(tool, food, dx = 0, dz = 0) {
      const was = state.hand.tool;
      state.hand.tool = tool;
      useOn(food, { x: food.pos[0] + dx, z: food.pos[2] + dz });
      if (state.hand.tool === tool) state.hand.tool = was;
    },
    /** For scripts: a piece of `kind` set out on the tray. */
    spawn(kind) {
      const food = newFood(kind);
      put(food, 'tray');
      return food;
    },
    cutAt: (z) => cut(z),
    flip, turn, squash, setLid, setVent, oilGrate, setTool, dump, takeChimney, lightChimney, chop, pickUp,
    /** Where a piece is in the yard, for anything that wants to draw over it. */
    worldOf(food) {
      const where = state.where.get(food);
      return toWorld(frames[where], food.pos[0], food.pos[1] - food.lift + food.bounds.y, food.pos[2]);
    },
    update(dt, time) {
      dt = Math.min(dt, 0.1);
      fps += (1 / Math.max(1e-3, dt) - fps) * 0.05;
      const speed = state.fast && !state.plated ? hurry() : 1;
      const sdt = state.live ? dt * speed : 0;
      state.clock += sim.update(sdt);
      for (const e of sim.events.splice(0)) {
        if (e.type === 'flare') state.stats.flares += 1;
        emit(e.type, e);
      }
      if (state.live && !state.plated) reached(dt);
      if (state.probeIn?.probe) state.probeShows = state.probeIn.probe.shows;
      follow();
      settleRiders();
      kitchen.updateCamera(dt);
      const moving = kitchen.grill.update(dt, fire.state.air);
      void moving;
      coalView.update(dt, fire);
      views.update(time);
      updateTongs(dt);
      updateChimney(dt);
      updateTools(dt);
      updateKnife(dt);
      /** The glow off the coals, flickering, and dimmed under a shut lid. */
      const L = kitchen.lights.coals;
      const p = Math.min(2, fire.total / 60);
      L.position.copy(toWorld(frames.grill, 0, -2, 0));
      L.intensity = p * (fire.state.lid ? 25 : 150) * (0.9 + 0.1 * Math.sin(time * 13) * Math.sin(time * 7.3)) + fire.state.flaring * 120;
    },
  };

  reset();
  return game;
}
