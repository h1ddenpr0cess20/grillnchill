import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATCH, CHIMNEY, createFire } from '../src/sim/coals.js';

function seeded(seed = 7) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const run = (fire, seconds) => {
  for (let t = 0; t < seconds; t += 0.1) fire.update(0.1);
};

describe('the fire', () => {
  it('catches up the chimney over half a minute, from the match', () => {
    const fire = createFire({ random: seeded() });
    run(fire, 5);
    assert.equal(fire.state.chimney.lit, 0, 'nothing catches before it is lit');
    fire.light();
    run(fire, CATCH / 2);
    assert.ok(fire.state.chimney.lit > 0.3 && fire.state.chimney.lit < 0.7);
    run(fire, CATCH);
    assert.equal(fire.state.chimney.lit, 1);
  });

  it('puts the coals where they were poured, and the heat over them', () => {
    const fire = createFire({ random: seeded() });
    fire.light();
    run(fire, CATCH + 1);
    fire.dump('left');
    assert.equal(fire.state.chimney.fuel, 0);
    assert.ok(Math.abs(fire.layout().amount - CHIMNEY) < 1, 'none of it should go missing');
    assert.ok(fire.layout().left > 0.95, 'it should all be on the left');
    run(fire, 20);
    assert.ok(fire.heatAt(-5, 0) > 0.9, `the hot side is only ${fire.heatAt(-5, 0)}`);
    assert.ok(fire.heatAt(6, 0) < 0.1, `the cool side is ${fire.heatAt(6, 0)}`);
    assert.ok(fire.barAt(-5, 0) > 250, 'the bars over the coals should be hot');
  });

  it('lights slowly from coals poured before the chimney was ready', () => {
    const early = createFire({ random: seeded() }), ready = createFire({ random: seeded() });
    early.light();
    ready.light();
    run(early, 4);
    run(ready, CATCH + 1);
    early.dump('spread');
    ready.dump('spread');
    run(early, 10);
    run(ready, 10);
    assert.ok(early.total < ready.total * 0.6);
  });

  it('fills with heat under a shut lid and spills it when the lid comes up', () => {
    const fire = createFire({ random: seeded() });
    fire.light();
    run(fire, CATCH + 1);
    fire.dump('spread');
    run(fire, 10);
    const open = fire.state.air;
    fire.lid(true);
    run(fire, 90);
    const shut = fire.state.air;
    assert.ok(shut > 160 && shut > open + 100, `the lid only got it to ${shut}`);
    fire.lid(false);
    run(fire, 8);
    assert.ok(fire.state.air < shut - 80);
  });

  it('burns lower with the vent shut', () => {
    const fire = createFire({ random: seeded() });
    fire.light();
    run(fire, CATCH + 1);
    fire.dump('spread');
    run(fire, 10);
    const open = fire.total;
    fire.vent(0);
    assert.ok(fire.total < open * 0.3);
  });

  it('flares where fat pools on hot coals, and a shut lid puts it out', () => {
    const fire = createFire({ random: seeded() });
    fire.light();
    run(fire, CATCH + 1);
    fire.dump('spread');
    run(fire, 10);
    for (let i = 0; i < 20; i++) fire.drip(-2, 0, 0.01);
    let flared = false;
    for (let t = 0; t < 5 && !flared; t += 0.1) {
      fire.update(0.1);
      flared = fire.events.some((e) => e.type === 'flare');
    }
    assert.ok(flared, 'it should have caught');
    assert.ok(fire.flareAt(-2, 0) > 0.3);
    fire.lid(true);
    run(fire, 1.5);
    assert.ok(fire.flareAt(-2, 0) < 0.05, 'the lid should have starved it');
  });
});
