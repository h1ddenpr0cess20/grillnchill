import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { KINDS, cutSolid, mapUV, surfaceMap } from '../src/food/cuts.js';
import { measure } from '../src/geometry/slice.js';
import { CATCH } from '../src/sim/coals.js';
import { brush, createFood, lift, onBar, release, shareOf, turnOver, twist } from '../src/sim/food.js';
import { createGrill } from '../src/sim/grill.js';
import { center } from '../src/sim/meat.js';

function seeded(seed = 3) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** A grill with a two-zone fire going: the coals all on the left. */
function lit(where = 'left') {
  const grill = createGrill({ random: seeded() });
  grill.fire.light();
  for (let t = 0; t < CATCH + 1; t += 0.1) grill.step(0.1);
  grill.fire.dump(where);
  for (let t = 0; t < 30; t += 0.1) grill.step(0.1);
  return grill;
}
const run = (grill, seconds) => {
  for (let t = 0; t < seconds; t += 0.1) grill.step(0.1);
};

describe('a cut', () => {
  for (const kind of Object.keys(KINDS)) {
    it(`makes a closed ${kind} with room inside it`, () => {
      const s = cutSolid(kind);
      const p = s.pos, key = (i) => `${p[i]},${p[i + 1]},${p[i + 2]}`;
      const edges = new Set();
      for (let t = 0; t < p.length; t += 9) for (let e = 0; e < 3; e++) edges.add(`${key(t + e * 3)}|${key(t + ((e + 1) % 3) * 3)}`);
      for (const e of edges) {
        const [a, b] = e.split('|');
        assert.ok(edges.has(`${b}|${a}`), 'an edge is open');
      }
      assert.ok(measure(s).volume > 0.5);
    });
  }

  it('maps a slab\'s two faces to the two halves of its map', () => {
    const map = surfaceMap('steak');
    const [u0] = mapUV('steak', map, 0, 0, 0, -1);
    const [u1] = mapUV('steak', map, 0, 1.25, 0, 1);
    assert.ok(u0 < 0.5 && u1 > 0.5);
  });
});

describe('a steak on the grill', () => {
  it('takes marks where the bars are and a lighter crust between them', () => {
    const grill = lit();
    const steak = createFood('steak');
    grill.add(steak, -5, 0);
    run(grill, 45);
    const marks = shareOf(steak, (k) => steak.brown[k] > 0.9 && onBar(steak.pos[0] + steak.map.pos[k * 3]), 0);
    const between = shareOf(steak, (k) => steak.brown[k] > 0.9 && !onBar(steak.pos[0] + steak.map.pos[k * 3]), 0);
    assert.ok(marks > between * 2, `marks ${marks}, between ${between}`);
    assert.equal(shareOf(steak, (k) => steak.brown[k] > 0.1, 1), 0, 'the top should not have browned');
  });

  it('crosshatches when it is turned on the bars', () => {
    const grill = lit();
    const once = createFood('steak'), turned = createFood('steak');
    grill.add(once, -5.5, -2.6);
    grill.add(turned, -5.5, 2.6);
    run(grill, 40);
    twist(turned, Math.PI / 4);
    run(grill, 40);
    /** Branded one way only, against branded two ways an eighth of a turn apart. */
    const ways = (f) => Object.values(f.brands[0]).filter((v) => v >= 2.5).length;
    assert.equal(ways(once), 1, JSON.stringify(once.brands));
    assert.equal(ways(turned), 2, JSON.stringify(turned.brands));
    assert.deepEqual(turned.brands[1], {}, 'the top was never on the bars');
  });

  it('cooks through on the hot side, and hardly at all on the cool one', () => {
    const grill = lit();
    const hot = createFood('steak'), cool = createFood('steak');
    grill.add(hot, -5.5, -2.6);
    grill.add(cool, 5.5, 2.6);
    for (let k = 0; k < 6; k++) {
      run(grill, 40);
      turnOver(hot);
      turnOver(cool);
    }
    assert.ok(center(hot.profile) > center(cool.profile) + 15);
  });

  it('tears if it is turned before it has crusted on a dry grate, and lets go on an oiled one', () => {
    const dry = lit(), oiled = lit();
    oiled.fire.oil();
    const a = createFood('steak'), b = createFood('steak');
    dry.add(a, -5, 0);
    oiled.add(b, -5, 0);
    run(dry, 12);
    run(oiled, 12);
    assert.ok(release(a) < 0.35);
    assert.ok(lift(a, dry.fire) > 0, 'it should have stuck');
    assert.ok(a.torn > 0);
    assert.equal(lift(b, oiled.fire), 0);
    const c = createFood('steak');
    const late = lit();
    late.add(c, -5, 0);
    run(late, 70);
    assert.equal(lift(c, late.fire), 0, 'a crusted steak lets go by itself');
  });
});

describe('the rest of the cookout', () => {
  it('burns sauce brushed on over the coals, and glazes it over the cool side with the lid down', () => {
    const grill = lit();
    const hot = createFood('thigh'), cool = createFood('thigh');
    grill.add(hot, -5.5, 0);
    grill.add(cool, 5.5, 0);
    run(grill, 60);
    brush(hot, hot.pos[0], hot.pos[2], 3, 1);
    brush(cool, cool.pos[0], cool.pos[2], 3, 1);
    turnOver(hot);
    grill.fire.lid(true);
    run(grill, 150);
    const burnt = (f) => shareOf(f, (k) => f.sauce[k] > 0.2 && f.caramel[k] > 1.6);
    const glazed = (f) => shareOf(f, (k) => f.sauce[k] > 0.2 && f.caramel[k] > 0.4);
    assert.ok(burnt(hot) > burnt(cool) + 0.2, `hot ${burnt(hot)}, cool ${burnt(cool)}`);
    assert.ok(glazed(cool) > 0.3, `the cool side only glazed ${glazed(cool)}`);
  });

  it('splits a bratwurst cooked hard over a hot fire, not one taken gently', () => {
    const grill = lit();
    const hard = createFood('brat'), gentle = createFood('brat');
    grill.add(hard, -5.5, -2);
    grill.add(gentle, 5.0, 2);
    for (let k = 0; k < 40; k++) {
      run(grill, 15);
      turnOver(hard);
      turnOver(gentle);
    }
    assert.equal(hard.burst, 1);
    assert.equal(gentle.burst, 0);
  });

  it('melts cheese faster under a shut lid', () => {
    const open = lit('spread'), shut = lit('spread');
    shut.fire.lid(true);
    const pa = createFood('patty'), pb = createFood('patty');
    open.add(pa, 0, 0);
    shut.add(pb, 0, 0);
    const ca = createFood('cheese'), cb = createFood('cheese');
    open.lay(ca, pa);
    shut.lay(cb, pb);
    run(open, 25);
    run(shut, 25);
    assert.ok(cb.melt > ca.melt * 2 && cb.melt > 0.5, `shut ${cb.melt}, open ${ca.melt}`);
  });

  it('drips fat from a burger onto the coals, and that flares', () => {
    const grill = lit('spread');
    for (let i = 0; i < 4; i++) grill.add(createFood('patty'), -6 + i * 4, 0);
    let flares = 0;
    for (let t = 0; t < 120; t += 0.1) {
      grill.step(0.1);
      flares += grill.events.splice(0).filter((e) => e.type === 'flare').length;
    }
    assert.ok(flares > 0);
  });
});

describe('on the grate', () => {
  it('an eighth of a turn leaves a steak where it was, over the coals', () => {
    const grill = createGrill({ random: seeded() });
    const steak = createFood('steak');
    grill.add(steak, -5.6, -2.6);
    const [x, z] = [steak.pos[0], steak.pos[2]];
    twist(steak);
    grill.move(steak, steak.pos[0], steak.pos[2]);
    assert.ok(Math.hypot(steak.pos[0] - x, steak.pos[2] - z) < 0.6, `moved to ${steak.pos[0]}, ${steak.pos[2]}`);
  });

  it('nothing hangs off the edge of the grate', () => {
    const grill = createGrill({ random: seeded() });
    const corn = createFood('corn');
    grill.add(corn, 40, 40);
    assert.ok(Math.abs(corn.pos[0]) + corn.bounds.x < 10.6 && Math.abs(corn.pos[2]) < 6);
  });
});

