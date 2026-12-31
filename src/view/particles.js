/**
 * Smoke, flame and sparks over the fire.
 *
 * Smoke comes up off the chimney while it catches and off fat hitting the
 * coals — thin and blue-gray most of the time, a thick yellow-gray billow
 * with a flare-up — and leaks out round a shut lid. Flame licks up through
 * the grate where a flare-up is burning. Sparks are the spit when fat lands
 * on a hot coal, and the shower when the chimney is poured out. Grains of
 * salt and pepper fall from the shaker and the mill onto the food.
 *
 * A fixed pool of sprites, reused; nothing is made or thrown away per frame.
 * Positions are given in the yard's frame.
 */

import { puff } from '../scene/textures.js';

const SOFT = 90;
const FLAMES = 40;
const SPARKS = 50;
const GRAINS = 60;

export function createParticles({ GFX, room }) {
  const texture = puff(GFX);
  const make = (additive, name) => {
    const material = new GFX.SpriteMaterial({
      name, map: texture, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false,
      blending: additive ? GFX.AdditiveBlending : GFX.NormalBlending,
    });
    const sprite = new GFX.Sprite(material);
    sprite.name = name;
    sprite.visible = false;
    sprite.renderOrder = 6;
    room.add(sprite);
    return { sprite, life: 0, age: 0, vel: [0, 0, 0], size: [1, 1], peak: 0, kind: null };
  };
  const pools = {
    soft: Array.from({ length: SOFT }, () => make(false, 'smoke')),
    flame: Array.from({ length: FLAMES }, () => make(true, 'flame')),
    spark: Array.from({ length: SPARKS }, () => make(true, 'spark')),
    grain: Array.from({ length: GRAINS }, () => make(false, 'grain')),
  };
  const all = [...pools.soft, ...pools.flame, ...pools.spark, ...pools.grain];
  let live = 0;

  function free(pool) {
    let best = null;
    for (const p of pool) {
      if (!p.sprite.visible) return p;
      if (!best || p.age / p.life > best.age / best.life) best = p;
    }
    return best;
  }

  const jitter = (s) => (Math.random() - 0.5) * s;

  /** One of `kind` at (x, y, z): 'smoke', 'thick', 'steam', 'flame', 'spark', 'salt' or 'pepper'. */
  function emit(kind, x, y, z, scale = 1) {
    const pool = kind === 'flame' ? pools.flame : kind === 'spark' ? pools.spark : kind === 'salt' || kind === 'pepper' ? pools.grain : pools.soft;
    const p = free(pool);
    p.kind = kind;
    p.age = 0;
    if (!p.sprite.visible) live += 1;
    p.sprite.visible = true;
    p.sprite.position.set(x, y, z);
    const m = p.sprite.material;
    if (kind === 'smoke') {
      p.life = 3 + Math.random() * 1.5;
      p.vel = [jitter(0.6) + 0.35, 2.2 + Math.random() * 1.2, jitter(0.6)];
      p.size = [1.4 * scale, 7 * scale + Math.random() * 2];
      p.peak = 0.13 + Math.random() * 0.07;
      m.color.set(0x9aa0aa);
    } else if (kind === 'thick') {
      p.life = 2.6 + Math.random();
      p.vel = [jitter(0.8) + 0.3, 3 + Math.random() * 1.5, jitter(0.8)];
      p.size = [2 * scale, 8 * scale + Math.random() * 2];
      p.peak = 0.3 + Math.random() * 0.12;
      m.color.set(0x7f7464);
    } else if (kind === 'steam') {
      p.life = 1.4 + Math.random() * 0.8;
      p.vel = [jitter(0.5), 2 + Math.random(), jitter(0.5)];
      p.size = [0.8 * scale, 3 * scale];
      p.peak = 0.12;
      m.color.set(0xffffff);
    } else if (kind === 'flame') {
      p.life = 0.35 + Math.random() * 0.3;
      p.vel = [jitter(0.8), 5 + Math.random() * 4, jitter(0.8)];
      p.size = [1.6 * scale, 0.5 * scale];
      p.peak = 0.75;
      m.color.setRGB(1, 0.45 + Math.random() * 0.25, 0.12);
    } else if (kind === 'salt' || kind === 'pepper') {
      /** A grain dropped from about four inches up: it falls, and is gone on the food. */
      p.life = 0.42 + Math.random() * 0.12;
      p.vel = [jitter(1.2), -2 - Math.random() * 2, jitter(1.2)];
      p.size = kind === 'salt' ? [0.16, 0.16] : [0.2, 0.2];
      p.peak = 1;
      m.color.set(kind === 'salt' ? 0xf4f1ea : 0x1c1612);
    } else {
      p.life = 0.5 + Math.random() * 0.5;
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3;
      p.vel = [Math.cos(a) * s, 5 + Math.random() * 6, Math.sin(a) * s];
      p.size = [0.18, 0.08];
      p.peak = 1;
      m.color.set(0xffc070);
    }
    m.opacity = 0;
  }

  return {
    emit,
    /** `count` of `kind` scattered over a `spread`-wide patch round (x, y, z). */
    burst(kind, x, y, z, count = 6, spread = 1.5, scale = 1) {
      for (let k = 0; k < count; k++) emit(kind, x + jitter(spread), y, z + jitter(spread), scale);
    },
    get live() { return live; },
    update(dt) {
      if (live === 0) return;
      for (const p of all) {
        if (!p.sprite.visible) continue;
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) {
          p.sprite.visible = false;
          live -= 1;
          continue;
        }
        if (p.kind === 'spark') p.vel[1] -= 14 * dt;
        else if (p.kind === 'salt' || p.kind === 'pepper') p.vel[1] -= 20 * dt;
        else {
          p.vel[0] *= 1 - dt * 0.4;
          p.vel[2] *= 1 - dt * 0.4;
        }
        p.sprite.position.x += p.vel[0] * dt;
        p.sprite.position.y += p.vel[1] * dt;
        p.sprite.position.z += p.vel[2] * dt;
        const size = p.size[0] + (p.size[1] - p.size[0]) * k;
        p.sprite.scale.set(size, p.kind === 'flame' ? size * 1.6 : size, 1);
        const fade = p.kind === 'salt' || p.kind === 'pepper' ? (k > 0.85 ? (1 - k) / 0.15 : 1) : p.kind === 'spark' ? 1 - k : p.kind === 'flame' ? Math.min(1, k * 8) * (1 - k) : Math.min(1, k * 5) * (1 - k) * (1 - k);
        p.sprite.material.opacity = p.peak * fade;
        if (p.kind === 'flame') p.sprite.material.color.g = Math.max(0.15, p.sprite.material.color.g - dt * 0.8);
        p.sprite.material.rotation += dt * 0.4;
      }
    },
  };
}
