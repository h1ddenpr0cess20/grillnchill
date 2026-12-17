import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOIL, TAKE, center, createProfile, juiceLost, shareOver, stepProfile } from '../src/sim/meat.js';

const coals = { temp: 440, take: TAKE.coals, radiant: true };
const air = { temp: 45, take: TAKE.still };
const room = { temp: 22, take: TAKE.still };

function cook(p, seconds, envs) {
  for (let t = 0; t < seconds; t += 0.1) stepProfile(p, 0.1, envs);
}

describe('the inside of a piece of meat', () => {
  it('heats from the face over the coals inward, the middle last', () => {
    const p = createProfile({ size: 1.25, start: 8 });
    cook(p, 60, [coals, air]);
    assert.ok(p.temp[0] > p.temp[5] && p.temp[5] > p.temp[10], 'heat should fall off inward');
    assert.ok(center(p) < 15, 'the middle should hardly have moved in a minute');
  });

  it('holds a wet face at boiling until it has dried', () => {
    const p = createProfile({ size: 1.25, start: 8, wet: 1 });
    cook(p, 8, [coals, air]);
    assert.ok(p.wet[0] > 0 && p.wet[0] < 1, 'the face should be drying');
    assert.ok(p.temp[0] <= BOIL + 1e-3, `a wet face got to ${p.temp[0]}`);
    cook(p, 90, [coals, air]);
    assert.equal(p.wet[0], 0);
    assert.ok(p.temp[0] > BOIL, 'a dry face should go past boiling');
  });

  it('cooks a thin piece through sooner than a thick one', () => {
    const time = (size) => {
      const p = createProfile({ size, start: 8 });
      let t = 0, flip = 0;
      while (center(p) < 50 && t < 2000) {
        stepProfile(p, 0.1, flip ? [air, coals] : [coals, air]);
        t += 0.1;
        if (Math.abs(t % 45) < 0.05) flip ^= 1;
      }
      return t;
    };
    assert.ok(time(0.75) < time(1.25) * 0.7);
  });

  it('goes on climbing in the middle off the fire, and remembers how hot it got', () => {
    const p = createProfile({ size: 1.25, start: 8 });
    let t = 0, flip = 0;
    while (center(p) < 48) {
      stepProfile(p, 0.1, flip ? [air, coals] : [coals, air]);
      t += 0.1;
      if (Math.abs(t % 45) < 0.05) flip ^= 1;
    }
    const pulled = center(p);
    let most = pulled;
    for (let r = 0; r < 120; r += 0.1) {
      stepProfile(p, 0.1, [room, room]);
      most = Math.max(most, center(p));
    }
    assert.ok(most > pulled + 3 && most < pulled + 12, `carried over from ${pulled.toFixed(1)} to ${most.toFixed(1)}`);
    for (let i = 0; i < p.n; i++) assert.ok(p.peak[i] >= p.temp[i] - 1e-4);
  });

  it('gives up more juice the further it is cooked', () => {
    const at = (want) => {
      const p = createProfile({ size: 1.25, start: 8 });
      let flip = 0, t = 0;
      while (center(p) < want) {
        stepProfile(p, 0.1, flip ? [air, coals] : [coals, air]);
        t += 0.1;
        if (Math.abs(t % 45) < 0.05) flip ^= 1;
      }
      return p;
    };
    const rare = at(48), done = at(70);
    assert.ok(juiceLost(done) > juiceLost(rare) * 1.4);
    assert.ok(shareOver(done, 65) > shareOver(rare, 65));
  });

  it('cooks a round from its skin in', () => {
    const p = createProfile({ shape: 'round', size: 0.62, start: 6 });
    cook(p, 40, [{ temp: 250, take: TAKE.coals * 0.5, radiant: true }]);
    assert.ok(p.temp[p.n - 1] > p.temp[0]);
  });
});
