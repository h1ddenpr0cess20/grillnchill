/**
 * The cook's conscience: a short line when something on the grill wants
 * attention that the cook may not have noticed. Read off the same state the
 * food is cooked from; one note at a time, held long enough to be read.
 */

import { TARGET } from '../game/dishes.js';
import { summarize } from '../game/grade.js';
import { faceDown } from '../sim/food.js';
import { units } from './units.js';

const HOLD = 2.5;

export function createNotes({ game, root = document.body }) {
  const note = document.createElement('p');
  note.id = 'note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  root.appendChild(note);

  let shown = null, since = 0, check = 0;
  let told = null, toldFor = 0;
  const tell = (line, seconds = 2.6) => {
    told = line;
    toldFor = seconds;
    check = 0;
  };
  const name = (food) => food.def.name;
  /** What a pinch or a twist did: which side, and what is still to do — the same faces `season` salts (sim/food.js). */
  const seasoning = (what, food) => {
    const slab = food.def.shape === 'slab';
    const up = slab ? 1 - faceDown(food) : 0;
    const salted = food.salt[up] >= 1, peppered = food.pepper[up] >= 1;
    if (!slab) return salted && peppered ? 'Seasoned.' : what === 'salt' ? 'A pinch of salt. Now the pepper.' : 'Pepper on. Now the salt.';
    const other = 1 - up;
    if (salted && peppered) {
      return food.salt[other] >= 1 && food.pepper[other] >= 1 ? 'Seasoned, both sides.' : 'Salt and pepper on this side. Flip it (F) and do the other.';
    }
    return what === 'salt' ? 'A pinch of salt on this side. Now the pepper.' : 'Pepper on this side. Now the salt.';
  };
  /** Why a wait stopped by itself: what wants the cook now. */
  const REACHED = {
    chimney: 'The top coals have ashed over. Pick up the chimney (G) and pour.',
    fire: 'The coals are hot. Food on.',
    turn: 'That side is seared. Turn it over.',
    burn: 'It is starting to burn. Move it off the coals.',
    close: 'Nearly at temperature. Probe it, and get ready to pull it.',
    sear: 'Seared both sides.',
    rest: 'Rested. Slice it.',
    cheese: 'The cheese has melted.',
    toast: 'The bun is toasted. Take it off.',
    skin: 'The skin is crisp.',
    sauce: 'Glazed.',
    roll: 'Browned all round.',
    corn: 'The corn is charred.',
    long: 'Five minutes on the clock.',
  };
  game.on((e) => {
    if (e.type === 'fast' && e.reached && REACHED[e.reached]) tell(REACHED[e.reached], 3.2);
    else if (e.type === 'light') tell('Lit. Give it a minute to catch — the top coals go gray when it is ready.', 3.2);
    else if (e.type === 'chimney-wait') tell(e.lit > 0 ? `Not yet — only ${Math.round(e.lit * 100)}% caught. Wait for the top to ash over.` : 'Light the chimney first.');
    else if (e.type === 'dump') tell(e.where === 'left' ? 'Banked on the left: sear over there, finish on the right.' : 'Spread out: hot everywhere.', 2.6);
    else if (e.type === 'tear') tell(`The ${name(e.food)} stuck and tore. Oil the grate, and let it crust before you move it.`, 3.4);
    else if (e.type === 'flare') tell('Flare-up! Move the food off the flames, or drop the lid to smother them.', 2.4);
    else if (e.type === 'burst') tell('A brat split — it was too hot. Over to the cool side with the others.', 3);
    else if (e.type === 'press') tell('Hear that hiss? That was the juice.', 2);
    else if (e.type === 'flip-loaded') tell('Cheese on — leave it be. Lid down to melt it.');
    else if (e.type === 'turn-cut') tell('It is cut — the slices stay as they are.');
    else if (e.type === 'oil') tell(e.hot ? 'Grate oiled — the meat will let go now.' : 'Oiled. Better done once the grate is hot.', 2);
    else if (e.type === 'probe-in') tell(`Probe in the ${name(e.food)}.`, 1.4);
    else if (e.type === 'cheese') tell('Cheese on. Lid down and it melts in a minute.', 2.2);
    else if (e.type === 'chill') tell('Ahh. Chill.', 1.6);
    else if (e.type === 'salt' || e.type === 'pepper') tell(seasoning(e.type, e.food), 2.2);
  });

  /** The most pressing thing, or nothing, in order of how much it is costing the dish. */
  function pressing() {
    if (game.plated) return null;
    const fire = game.fire;
    const on = game.foods.filter((f) => game.where.get(f) === 'grill' && !f.on);
    if (fire.state.flaring > 0.6 && on.length) return 'Flames! Move it to the cool side or drop the lid.';
    for (const f of on) {
      const it = summarize(f, 'grill');
      if (it.burnt > 0.08) return `The ${name(f)} is burning — turn it, or move it off the coals.`;
      if (it.sauceBurnt > 0.2) return 'The sauce is burning — sugar chars fast. Cool side, lid down.';
      const t = TARGET[f.kind];
      if (it.meat && f.probe && f.probe.shows > t.pull[1] + 2) return `${units.temp(f.probe.shows)} — pull the ${name(f)}!`;
      if (f.kind === 'brat' && f.pressure > 0.7 && !f.burst) return 'That brat is about to split — cooler side.';
    }
    if (on.length && fire.total < 3) return 'The fire is out — or it never got going.';
    if (fire.state.lid && fire.state.air > 300) return 'It is roaring under that lid — close the vent down.';
    if (fire.state.vent === 0 && fire.total > 5) return 'The vent is shut — the fire is choking.';
    const steak = game.foods.find((f) => f.kind === 'steak' && game.where.get(f) === 'board');
    if (steak && steak.rested < 60 && steak.offAt !== null && steak.grilled > 30) return 'Let it rest before you cut — space to wait.';
    return null;
  }

  return {
    update(dt) {
      since += dt;
      check -= dt;
      toldFor -= dt;
      if (check > 0) return;
      check = 0.4;
      const want = toldFor > 0 ? told : pressing();
      if (want === shown) return;
      if (shown && since < HOLD) return;
      shown = want;
      since = 0;
      note.hidden = !want;
      if (want) {
        note.textContent = want;
        note.classList.remove('in');
        void note.offsetWidth;
        note.classList.add('in');
      }
    },
  };
}
