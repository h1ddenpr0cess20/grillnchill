/**
 * The grill: the fire under the grate and the food on it, in the grill's own
 * frame — x left to right, z toward the cook, y up from the top of the
 * grate, the middle of the grate at the origin.
 *
 * Food on the grate does not slide or bounce. It lies where the tongs put
 * it, and two pieces put down on each other are nudged apart until they are
 * not. Everything else is cooking, which goes on in fixed steps — a tenth of
 * a second — however fast the screen is drawn: food on a grill changes over
 * seconds, and every step is a walk over every cell of every piece.
 *
 * Off the grate — on the tray, the board, the plate — food rests in the
 * room's air, and that is stepped here too, so nothing stops cooking just
 * because it is not over the coals.
 */

import { createFire } from './coals.js';
import { GRATE, footprint, grill, meltOn, rest } from './food.js';

/** How often cooking is worked out, in seconds. */
export const STEP = 0.1;

const now = () => globalThis.performance?.now() ?? Date.now();

export function createGrill({ fire = createFire(), random = Math.random } = {}) {
  /** Food on the grate. */
  const items = [];
  /** Food anywhere else that is still warm, cooling or resting. */
  const resting = new Set();
  const events = [];
  let debt = 0;

  /** Keeps a point on the grate, `r` in from its edge. */
  const clampX = (x, r) => Math.max(-GRATE.halfX + r, Math.min(GRATE.halfX - r, x));
  const clampZ = (z, r) => Math.max(-GRATE.halfZ + r, Math.min(GRATE.halfZ - r, z));

  /**
   * Moved in just far enough that every circle of its footprint is on the
   * grate. Its footprint, not its box: a steak given an eighth of a turn has
   * a box far bigger than the steak, and it would be shoved off the coals.
   */
  function keepOn(food) {
    let lo = -Infinity, hi = Infinity, loZ = -Infinity, hiZ = Infinity;
    for (const f of footprint(food)) {
      const ox = f.x - food.pos[0], oz = f.z - food.pos[2];
      const r = Math.min(f.r, GRATE.halfX, GRATE.halfZ);
      lo = Math.max(lo, -GRATE.halfX + r - ox);
      hi = Math.min(hi, GRATE.halfX - r - ox);
      loZ = Math.max(loZ, -GRATE.halfZ + r - oz);
      hiZ = Math.min(hiZ, GRATE.halfZ - r - oz);
    }
    if (lo <= hi) food.pos[0] = Math.max(lo, Math.min(hi, food.pos[0]));
    else food.pos[0] = clampX(food.pos[0], 0);
    if (loZ <= hiZ) food.pos[2] = Math.max(loZ, Math.min(hiZ, food.pos[2]));
    else food.pos[2] = clampZ(food.pos[2], 0);
  }

  /** Pushes pieces out of each other, a little at a time, the newest giving way. */
  function separate() {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          if (a.on === b || b.on === a) continue;
          if (a.on || b.on) continue;
          for (const fa of footprint(a)) {
            for (const fb of footprint(b)) {
              const dx = fb.x - fa.x, dz = fb.z - fa.z, d = Math.hypot(dx, dz) || 1e-3;
              const want = fa.r + fb.r;
              if (d >= want) continue;
              const push = (want - d) / 2;
              const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0;
              b.pos[0] += ux * push * 1.2;
              b.pos[2] += uz * push * 1.2;
              a.pos[0] -= ux * push * 0.8;
              a.pos[2] -= uz * push * 0.8;
              moved = true;
            }
          }
          keepOn(a);
          keepOn(b);
        }
      }
      if (!moved) break;
    }
  }

  /** On the grate at (x, z). */
  function add(food, x, z) {
    food.pos[0] = x;
    food.pos[2] = z;
    food.pos[1] = food.lift;
    keepOn(food);
    if (!items.includes(food)) items.push(food);
    resting.delete(food);
    food.offAt = null;
    separate();
    events.push({ type: 'on', food });
    return food;
  }

  /** Off the grate, to rest somewhere else. */
  function remove(food) {
    const i = items.indexOf(food);
    if (i < 0) return false;
    items.splice(i, 1);
    food.offAt = 0;
    food.rested = 0;
    resting.add(food);
    for (const other of items) if (other.on === food) remove(other);
    return true;
  }

  function move(food, x, z) {
    food.pos[0] = x;
    food.pos[2] = z;
    keepOn(food);
    separate();
  }

  /** The piece on the grate under (x, z), if any: the topmost, nearest. */
  function at(x, z, reach = 0.4) {
    let best = null, near = Infinity;
    for (const food of items) {
      for (const f of footprint(food)) {
        const d = Math.hypot(f.x - x, f.z - z) - f.r - reach;
        const score = d - (food.on ? 1 : 0);
        if (d < 0 && score < near) {
          near = score;
          best = food;
        }
      }
    }
    return best;
  }

  /** Lays cheese on a burger: it rides on it from then on. */
  function lay(cheese, under) {
    cheese.on = under;
    if (!items.includes(cheese)) items.push(cheese);
    resting.delete(cheese);
    follow(cheese);
  }

  function follow(food) {
    if (!food.on) return;
    const u = food.on;
    food.pos[0] = u.pos[0];
    food.pos[2] = u.pos[2];
    food.pos[1] = u.lift + u.bounds.y * 0.95;
    food.yaw = u.yaw + Math.PI / 4;
  }

  function step(dt) {
    fire.update(dt);
    for (const food of items) {
      if (food.on) {
        follow(food);
        meltOn(food, food.on, dt, fire);
        rest(food, dt);
        continue;
      }
      grill(food, dt, fire, events, random);
    }
    for (const food of resting) {
      rest(food, dt);
      if (food.offAt !== null) food.offAt += dt;
    }
    for (const e of fire.events.splice(0)) events.push(e);
  }

  return {
    fire, items, events,
    add, remove, move, at, lay,
    /** Something off the fire, still to be stepped while it rests: on the board, the plate, the tray. */
    keep(food) {
      if (!items.includes(food)) resting.add(food);
    },
    forget(food) {
      resting.delete(food);
      const i = items.indexOf(food);
      if (i >= 0) items.splice(i, 1);
    },
    /**
     * As long as it takes, in steps of `STEP`, for at most `budget`
     * milliseconds: a hurried clock on a slow machine runs as fast as the
     * machine can step it, and no faster. What could not be stepped is
     * dropped rather than owed. Returns the seconds actually stepped, so
     * the clock the cook sees is the one the food was cooked by.
     */
    update(dt, budget = 6) {
      debt += dt;
      const t0 = now();
      let n = 0;
      while (debt >= STEP && (n < 2 || now() - t0 < budget)) {
        step(STEP);
        debt -= STEP;
        n += 1;
      }
      if (debt > STEP * 2) debt = 0;
      return n * STEP;
    },
    step,
    reset() {
      items.length = 0;
      resting.clear();
      events.length = 0;
      fire.reset();
      debt = 0;
    },
  };
}
