import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUMP, detailOf } from '../src/food/detail.js';
import { KINDS, fatAt, surfaceColor } from '../src/food/cuts.js';
import { vnoise } from '../src/food/noise.js';
import { summarize } from '../src/game/grade.js';
import { createFood } from '../src/sim/food.js';
import { units } from '../src/ui/units.js';

describe('the noise', () => {
  it('is balanced about zero, so a threshold near zero means what it says', () => {
    const values = [];
    for (let i = 0; i < 4000; i++) values.push(vnoise(i * 0.731 + 0.1, i * 0.377 + 5.3, (i % 17) * 0.61));
    values.sort((a, b) => a - b);
    const median = values[values.length >> 1];
    assert.ok(Math.abs(median) < 0.08, `median ${median}`);
    assert.ok(values[0] >= -1 && values[values.length - 1] <= 1);
    assert.ok(values[Math.floor(values.length * 0.9)] > 0.3, 'it reaches well above zero');
  });

  it('is the same on every call', () => {
    assert.equal(vnoise(1.25, 2.5, 3.75), vnoise(1.25, 2.5, 3.75));
  });
});

describe('the grain of each ingredient', () => {
  for (const kind of Object.keys(KINDS)) {
    it(`${kind}: every field in range, and some texture to it`, () => {
      const food = createFood(kind);
      const d = detailOf(kind, food.map, 2);
      assert.equal(d.lum.length, d.W * d.H);
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < d.lum.length; k++) {
        assert.ok(Number.isFinite(d.lum[k]) && d.lum[k] > 0.3 && d.lum[k] < 1.6);
        assert.ok(d.bump[k] >= 0 && d.bump[k] <= 1);
        assert.ok(d.char[k] >= 0 && d.char[k] <= 1);
        assert.ok(d.fat[k] >= 0 && d.fat[k] <= 1);
        lo = Math.min(lo, d.bump[k]);
        hi = Math.max(hi, d.bump[k]);
      }
      if (kind !== 'cheese') assert.ok(hi - lo > 0.1, `${kind} has relief (${lo}–${hi})`);
      assert.ok(BUMP[KINDS[kind].meat] > 0);
    });
  }

  it('a ribeye is marbled through, with a cap of fat round one side', () => {
    const food = createFood('steak');
    const d = detailOf('steak', food.map, 2);
    let fatty = 0, inside = 0;
    for (let k = 0; k < d.fat.length; k++) {
      inside += 1;
      if (d.fat[k] > 0.3) fatty += 1;
    }
    const share = fatty / inside;
    assert.ok(share > 0.04 && share < 0.3, `marbling share ${share}`);
    /** Out at the far side, in the cap; dead center, red meat. */
    assert.ok(fatAt('steak', -2.27, 2.08) > 0.5);
    assert.ok(fatAt('steak', 3.4, 0) === 0, 'nothing past the outline');
  });

  it('fat browns into the crust: pale on raw meat, nearly gone on a seared face', () => {
    const lean = (brown) => surfaceColor('steak', { brown, fat: 0 });
    const fatty = (brown) => surfaceColor('steak', { brown, fat: 0.8 });
    const gap = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    assert.ok(gap(lean(0), fatty(0)) > 3 * gap(lean(1.6), fatty(1.6)));
  });
});

describe('the units', () => {
  it('rewrites Celsius in prose as Fahrenheit, ranges and all', () => {
    const was = units.c;
    if (was) units.toggle();
    assert.equal(units.text('Pull it at 47–53°, rest it'), 'Pull it at 117–127°, rest it');
    assert.equal(units.text('cooked through to 71°'), 'cooked through to 160°');
    units.toggle();
    assert.equal(units.text('Pull it at 47–53°'), 'Pull it at 47–53°');
    if (!was) units.toggle();
  });
});

describe('the marking of a crust', () => {
  it('grill marks are meant to be dark: black lines alone are not charred', () => {
    const food = createFood('steak');
    const map = food.map;
    for (let k = 0; k < map.n; k++) {
      if (!map.inside[k]) continue;
      /** Every fourth column a black brand; between them, a deep brown. */
      food.brown[k] = (k % map.w) % 4 === 0 ? 3 : 1.1;
    }
    const s = summarize(food, 'plate');
    assert.equal(s.burnt, 0);
    assert.ok(s.crust[0] > 0.9 && s.crust[1] > 0.9);
  });

  it('a face gone black all over is charred', () => {
    const food = createFood('steak');
    food.brown.fill(2.8);
    assert.ok(summarize(food, 'plate').burnt > 0.9);
  });
});
