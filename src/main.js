import '@fontsource/caveat/latin-500.css';
import '@fontsource/oswald/latin-400.css';
import '@fontsource/oswald/latin-500.css';
import '@fontsource/playfair-display/latin-400-italic.css';
import '@fontsource/playfair-display/latin-700.css';
import './styles.css';
import './vendor/gfx/stage.js';

import { wireSound } from './audio/cues.js';
import { createSound } from './audio/sound.js';
import { createGame } from './game/game.js';
import { buildKitchen } from './scene/kitchen.js';
import { createCard } from './ui/card.js';
import { createHud } from './ui/hud.js';
import { createIntro } from './ui/intro.js';
import { createMenu } from './ui/menu.js';
import { createNotes } from './ui/notes.js';
import { createResult } from './ui/result.js';
import { createParticles } from './view/particles.js';
import { createPointer } from './game/pointer.js';

const stage = document.querySelector('three-d-stage');
const { GFX } = await stage.ready;

/**
 * The labels on the jar, the sack and the thermometer are painted with the
 * page's own faces, so they are fetched first — from here, not the network —
 * and a moment is all they get: a slow load paints them in Georgia rather
 * than wait.
 */
await Promise.race([
  Promise.all(['700 40px "Playfair Display"', 'italic 400 40px "Playfair Display"', '500 40px Oswald'].map((f) => document.fonts.load(f))),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]).catch(() => {});

const kitchen = buildKitchen({ stage, GFX });
const game = createGame({ stage, GFX, kitchen });
const hud = createHud({ game });
const card = createCard({ game });
const notes = createNotes({ game });
const sound = createSound();
const cues = wireSound({ game, sound });
const particles = createParticles({ GFX, room: kitchen.room });
const screen = createPointer({ GFX, stage, camera: kitchen.camera }).screen;

/**
 * The camera frames the patio round the ticket and the bar, wherever they
 * are, and again whenever either changes shape.
 */
/** The corner menu, when it is in its corner rather than folded into the bar. */
const menuCovers = () => {
  const nav = document.getElementById('menu');
  return nav && nav.parentNode === document.body ? [nav.getBoundingClientRect()] : [];
};
kitchen.covers = () => [...card.covers(), ...hud.covers(), ...menuCovers()];
{
  let queued = false;
  const reframe = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      kitchen.frame({ glide: true });
    });
  };
  const panels = new ResizeObserver(reframe);
  for (const el of [document.getElementById('ticket'), document.getElementById('bar')]) panels.observe(el);
}

const grill = kitchen.frames.grill;
const at = new GFX.Vector3();
/** A point on the grate, in the yard. */
const onGrate = (x, y, z) => grill.localToWorld(at.set(x, y, z));

game.on((e) => {
  if (e.type === 'flare') {
    const p = onGrate(e.x, -2.5, e.z);
    particles.burst('flame', p.x, p.y, p.z, 6, 1.2, 1.2);
    particles.burst('thick', p.x, p.y + 3, p.z, 3, 1.5);
  }
  if (e.type === 'pour' || e.type === 'dump') {
    const p = onGrate(e.x ?? -5, -3.6, e.z ?? 0);
    particles.burst('spark', p.x, p.y, p.z, e.type === 'dump' ? 30 : 6, e.type === 'dump' ? 10 : 2.5);
    particles.burst('smoke', p.x, p.y + 1, p.z, 2, 3);
  }
  if (e.type === 'on-grill' || e.type === 'flip' || e.type === 'press') {
    const f = e.food;
    if (game.where.get(f) === 'grill' && game.fire.heatAt(f.pos[0], f.pos[2]) > 0.3) {
      const p = onGrate(f.pos[0], 0.4, f.pos[2]);
      particles.burst('steam', p.x, p.y, p.z, e.type === 'press' ? 8 : 4, 2);
      if (e.type === 'press') particles.burst('spark', p.x, p.y - 2, p.z, 10, 2);
    }
  }
  if (e.type === 'salt' || e.type === 'pepper') {
    /** The grains fall from the shaker or the mill, wherever it is held, onto the food under it. */
    const g = (e.type === 'salt' ? kitchen.props.salt : kitchen.props.mill).group;
    const from = g.localToWorld(at.set(0, e.type === 'salt' ? 0.2 : 0, 0)).clone();
    particles.burst(e.type, from.x - 1, from.y - 0.5, from.z - 1, 22, 2.2);
  }
  if (e.type === 'plated') document.body.dataset.plated = 'true';
  if (e.type === 'reset') delete document.body.dataset.plated;
});

let started = false;
const intro = createIntro({
  current: () => (started && !game.plated ? game.dish.id : null),
  onStart(id) {
    sound.start();
    if (!started || game.plated || id !== game.dish.id) game.order(id);
    started = true;
    game.live = true;
    document.body.dataset.playing = 'true';
  },
});
function menu() {
  game.live = false;
  intro.show();
}
const result = createResult({ game, onMenu: menu });
const showing = (el) => Number(getComputedStyle(el).opacity) > 0.05;
kitchen.awayCovers = () => [...(showing(document.getElementById('ticket')) ? card.covers() : []), ...result.covers()];
{
  const panel = document.getElementById('result');
  new ResizeObserver(() => kitchen.frame({ glide: true })).observe(panel);
  panel.addEventListener('animationend', () => kitchen.frame({ glide: true }));
}
card.onChange = menu;
createMenu({ game, sound, intro });
kitchen.frame({ glide: true });

document.addEventListener('click', (event) => {
  const button = event.target.closest?.('button');
  if (button && event.detail > 0) button.blur();
}, true);

/** Full rate while anything is happening; a few frames a second while nothing is. */
stage.pace = () => (game.quiet && particles.live === 0 ? 12 : 60);

/**
 * The smoke that is always there once there is a fire: off the chimney
 * while it catches, off the fat on the coals, round the edge of a shut lid;
 * and the flames of a flare-up, licking up through the grate for as long as
 * it burns.
 */
const owed = { chimney: 0, grill: 0, lid: 0, flame: 0 };
function ambient(dt) {
  const fire = game.fire;
  const c = fire.state.chimney;
  const ch = kitchen.chimney.group;
  if (c.burning && c.fuel > 0) {
    owed.chimney += dt * (2.5 - c.lit * 1.6);
    while (owed.chimney >= 1) {
      owed.chimney -= 1;
      const top = ch.localToWorld(at.set(0, 10.6, 0));
      particles.emit(c.lit < 0.5 ? 'thick' : 'smoke', top.x + (Math.random() - 0.5) * 2, top.y, top.z + (Math.random() - 0.5) * 2, 0.8);
      if (c.lit > 0.55 && Math.random() < 0.6) particles.emit('flame', top.x + (Math.random() - 0.5) * 3, top.y - 0.5, top.z + (Math.random() - 0.5) * 3, 0.8);
    }
  }
  const total = fire.total;
  if (total > 1) {
    /** Smoke off the grate: fat rendering onto the coals, from under whatever is cooking. */
    const on = game.foods.filter((f) => game.where.get(f) === 'grill' && !f.on);
    owed.grill += dt * (0.4 + on.reduce((a, f) => a + fire.heatAt(f.pos[0], f.pos[2]) * (f.fat > 0 ? 1.6 : 0.5), 0));
    while (owed.grill >= 1) {
      owed.grill -= 1;
      const f = on[Math.floor(Math.random() * on.length)];
      const x = f ? f.pos[0] : (Math.random() - 0.5) * 16, z = f ? f.pos[2] : (Math.random() - 0.5) * 9;
      if (fire.state.lid) {
        /** Under the lid it leaks out at the back and round the edges. */
        const p = onGrate((Math.random() - 0.5) * 18, 1.0, -6.8);
        particles.emit('smoke', p.x, p.y, p.z, 0.7);
      } else {
        const p = onGrate(x, 0.6, z);
        particles.emit('smoke', p.x, p.y, p.z, 0.7);
      }
    }
    /** Flames where a flare-up is burning. */
    if (!fire.state.lid && fire.state.flaring > 0.15) {
      owed.flame += dt * 40;
      let guard = 0;
      while (owed.flame >= 1 && guard++ < 8) {
        owed.flame -= 1;
        let k = -1, best = 0;
        for (let tries = 0; tries < 16; tries++) {
          const q = Math.floor(Math.random() * fire.flare.length);
          if (fire.flare[q] > best) {
            best = fire.flare[q];
            k = q;
          }
        }
        if (k < 0 || best < 0.15) continue;
        const x = (k % fire.nx) - fire.nx / 2 + Math.random(), z = Math.floor(k / fire.nx) - fire.nz / 2 + Math.random();
        const p = onGrate(x, -2.2, z);
        particles.emit('flame', p.x, p.y, p.z, Math.min(1.8, 0.7 + best * 0.5));
      }
    } else owed.flame = 0;
  }
}

stage.onFrame = (dt, time) => {
  game.update(dt, time);
  cues.update(dt);
  if (game.live) ambient(Math.min(dt, 0.1) * (game.fast ? 2 : 1));
  particles.update(dt);
  hud.update(screen);
  card.update();
  notes.update(dt);
};

window.kitchen = kitchen;
window.game = game;
window.sound = sound;
window.particles = particles;
