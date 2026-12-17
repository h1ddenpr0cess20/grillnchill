/**
 * The menu: what each order is, what comes out on the sheet pan for it, the
 * steps on its ticket, and what the food has to say before a step is done.
 *
 * A step is read off the food and the fire, never ticked by the cook: the
 * fire is two-zone when the coals lie mostly on one side, a steak is seared
 * when its faces are, and done when its middle says so. `ticket` turns the
 * measurements (see grade.js) into the ticket's lines.
 */

/** Temperatures, in °C at the middle of the meat. */
export const TARGET = Object.freeze({
  /** A ribeye pulled here climbs a few degrees resting, to medium-rare. */
  steak: { pull: [45, 50], eat: [52, 57], name: 'medium-rare' },
  /** Ground beef has to be cooked through: 71° is safe. */
  patty: { pull: [69, 78], eat: [71, 80], name: 'cooked through' },
  /** Thighs are safe at 74 and better at 80–85, the fat and the gristle rendered. */
  thigh: { pull: [77, 90], eat: [78, 90], name: 'tender' },
  /** Bratwurst: cooked through at 68–71, and not past 77 or it bursts dry. */
  brat: { pull: [66, 76], eat: [68, 77], name: 'juicy' },
  corn: { pull: [45, 95], eat: [45, 95], name: 'hot' },
  bun: { pull: [22, 120], eat: [22, 120], name: 'warm' },
  heel: { pull: [22, 120], eat: [22, 120], name: 'warm' },
  cheese: { pull: [22, 120], eat: [22, 120], name: 'melted' },
});

/** How long a steak wants to rest, in seconds on the game's clock. */
export const REST = 180;

export const DISHES = Object.freeze({
  ribeye: {
    id: 'ribeye', no: 1, menu: 'Ribeye', name: 'Ribeye, medium-rare',
    blurb: 'two-zone fire, hard sear, crosshatch, rest it, slice against the grain',
    tag: 'Sear it hot, finish it cool, pull it at 48°, and let it rest before the knife goes in.',
    tray: ['steak'],
    steps: [
      { id: 'fire', what: 'Light the chimney, two-zone fire', short: 'fire' },
      { id: 'season', what: 'Salt & pepper both sides', short: 'season' },
      { id: 'sear', what: 'Sear over the coals, marks both sides', short: 'sear' },
      { id: 'temp', what: 'Pull it at 45–50°', short: 'temp' },
      { id: 'rest', what: 'Rest it three minutes', short: 'rest' },
      { id: 'slice', what: 'Slice it against the grain', short: 'slice' },
      { id: 'plate', what: 'Plate it', short: 'plate' },
    ],
  },
  burger: {
    id: 'burger', no: 2, menu: 'Cheeseburger', name: 'Cheeseburger',
    blurb: 'hot fire, cheese under the lid, toast the bun — and don’t press it',
    tag: 'A crust on the patty, cheese draped, a toasted bun — cooked through to 71°, still juicy.',
    tray: ['patty', 'cheese', 'bun', 'heel'],
    steps: [
      { id: 'fire', what: 'Light the chimney, pour the coals', short: 'fire' },
      { id: 'sear', what: 'Crust both sides of the patty', short: 'sear' },
      { id: 'cheese', what: 'Cheese on, lid down to melt it', short: 'cheese' },
      { id: 'toast', what: 'Toast the bun, cut sides down', short: 'toast' },
      { id: 'temp', what: 'Cook it through to 71°', short: 'temp' },
      { id: 'plate', what: 'Build it on the plate', short: 'plate' },
    ],
  },
  chicken: {
    id: 'chicken', no: 3, menu: 'BBQ chicken', name: 'BBQ chicken thighs',
    blurb: 'indirect heat under the lid, crisp the skin, sauce at the very end',
    tag: 'Cook them through on the cool side with the lid down, crisp the skin, and glaze — don’t burn — the sauce.',
    tray: ['thigh', 'thigh'],
    steps: [
      { id: 'fire', what: 'Two-zone fire, lid and vents', short: 'fire' },
      { id: 'season', what: 'Season the skin', short: 'season' },
      { id: 'temp', what: 'Through to 77–90°, indirect', short: 'temp' },
      { id: 'skin', what: 'Crisp the skin over the coals', short: 'skin' },
      { id: 'sauce', what: 'Sauce at the end and glaze it', short: 'sauce' },
      { id: 'plate', what: 'Plate them', short: 'plate' },
    ],
  },
  brats: {
    id: 'brats', no: 4, menu: 'Brats & corn', name: 'Brats & sweet corn',
    blurb: 'keep them turning, keep them whole, char the corn in spots',
    tag: 'Brats browned all the way round and juicy at 68–74° without splitting, and an ear of corn charred in spots.',
    tray: ['brat', 'brat', 'corn'],
    steps: [
      { id: 'fire', what: 'Light the chimney, pour the coals', short: 'fire' },
      { id: 'roll', what: 'Brown the brats all the way round', short: 'brown' },
      { id: 'temp', what: 'Brats to 68–74°, unsplit', short: 'temp' },
      { id: 'corn', what: 'Char the corn in spots', short: 'corn' },
      { id: 'plate', what: 'Plate it all', short: 'plate' },
    ],
  },
  cookout: {
    id: 'cookout', no: 5, menu: 'Cookout', name: 'The cookout',
    blurb: 'freestyle — the whole cooler: burger, brats, corn, a thigh',
    tag: 'Everything out at once. Cook what you like, how you like; it is marked on what it is.',
    tray: ['patty', 'cheese', 'bun', 'heel'],
    board: ['brat', 'thigh', 'corn'],
    free: true,
    steps: [
      { id: 'fire', what: 'Build the fire', short: 'fire' },
      { id: 'cook', what: 'Cook it — safely, and well', short: 'cook' },
      { id: 'plate', what: 'Plate what you like', short: 'plate' },
    ],
  },
});

export const MENU = Object.freeze(['ribeye', 'burger', 'chicken', 'brats', 'cookout']);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const deg = (t) => `${Math.round(t)}°`;

/**
 * The ticket's lines for `dish` from the measurements `p`: per step, how
 * far it has got (0 to 1), what to say about it, and whether it is done.
 * `words` lets the screen say the moves its own way.
 */
export function ticket(dish, p, words = {}) {
  const lines = [];
  const say = (id, fill, how, done) => lines.push({ id, fill: clamp01(fill), how, done: Boolean(done) });
  const f = p.fire;
  const t$ = words.temp ?? deg;
  for (const step of dish.steps) {
    const id = step.id;
    if (id === 'fire') {
      if (!f.started) say(id, 0, words.light ?? 'click the chimney to light it', false);
      else if (!f.poured) say(id, f.lit, f.lit < 0.6 ? `catching… ${Math.round(f.lit * 100)}%` : words.pour ?? 'ready — pick it up and pour', false);
      else {
        const zones = dish.id === 'ribeye' || dish.id === 'chicken';
        const ok = zones ? f.twoZone : f.amount > 60;
        say(id, ok ? 1 : 0.7, zones ? (f.twoZone ? 'two zones: hot left, cool right' : 'bank the coals to one side') : f.hot ? 'hot' : 'coming up', ok && f.hot > 0.3);
      }
      continue;
    }
    if (id === 'plate') {
      say(id, p.plated ? 1 : p.ready ? 0.5 : 0, p.plated ? 'served' : p.ready ? 'ready when you are' : '', p.plated);
      continue;
    }
    const meat = p.main;
    if (!meat) {
      say(id, 0, '', false);
      continue;
    }
    if (id === 'season') {
      const both = dish.id === 'chicken' ? meat.seasonedUp : meat.seasoned;
      say(id, meat.seasonShare, both ? 'seasoned' : meat.seasonShare > 0 ? 'and the other side' : words.season ?? 'the salt, then the mill', both);
    } else if (id === 'sear') {
      const fill = Math.min(meat.crust[0], meat.crust[1]);
      say(id, fill, meat.crosshatch ? 'crosshatched' : meat.marked ? 'marked' : fill > 0 ? `${Math.round(fill * 100)}%` : words.flip ?? 'over the coals', fill > 0.8);
    } else if (id === 'temp') {
      const t = p.mainTemp;
      const [lo, hi] = TARGET[meat.kind].pull;
      const off = meat.where !== 'grill';
      const probed = meat.probed;
      const how = !probed ? (words.probe ?? 'probe it to know') : off ? `pulled at ${t$(meat.pulledAt ?? t)}` : `${t$(t)} — pull at ${t$(lo)}–${t$(hi)}`;
      /** Pulled in the window, when it was read as it came off; otherwise, at least not taken off raw. */
      const pulled = meat.pulledAt;
      const inWindow = pulled == null ? meat.peakCenter >= lo : pulled >= lo - 1 && pulled <= hi + 1;
      say(id, t / lo, how, off && inWindow && meat.grilled > 20);
    } else if (id === 'rest') {
      const r = meat.where === 'grill' ? 0 : meat.rested;
      say(id, r / REST, meat.where === 'grill' ? '' : r >= REST ? 'rested' : `${Math.floor(r / 60)}:${String(Math.floor(r % 60)).padStart(2, '0')} — ${words.wait ?? 'space to wait'}`, r >= REST);
    } else if (id === 'slice') {
      const s = p.slices;
      say(id, s.count / 6, s.count === 0 ? (words.slice ?? 'on the board: turn it so the grain runs toward you, then cut') : `${s.count} slices${s.against < 0.7 ? ' — with the grain!' : ''}`, s.count >= 5);
    } else if (id === 'cheese') {
      const c = p.byKind.cheese?.[0];
      say(id, c ? c.melt : 0, !c ? '' : c.onPatty ? (c.melt > 0.75 ? 'melted' : 'lid down to melt it') : 'onto the patty on the grill', c && c.melt > 0.75);
    } else if (id === 'toast') {
      const b = [...(p.byKind.bun ?? []), ...(p.byKind.heel ?? [])];
      const t = b.length ? Math.min(...b.map((x) => x.toast)) : 0;
      say(id, t / 0.6, t > 1.6 ? 'scorched' : t > 0.6 ? 'toasted' : 'cut sides down, briefly', t > 0.6);
    } else if (id === 'skin') {
      const all = p.byKind.thigh ?? [];
      const s = all.length ? Math.min(...all.map((x) => x.crust[1])) : 0;
      say(id, s, s > 0.8 ? 'crisp' : 'skin side down over the coals', s > 0.8);
    } else if (id === 'sauce') {
      const all = p.byKind.thigh ?? [];
      const g = all.length ? Math.min(...all.map((x) => x.glaze)) : 0;
      const burnt = all.some((x) => x.sauceBurnt > 0.2);
      say(id, g, burnt ? 'it is burning!' : g > 0.6 ? 'glazed' : all.some((x) => x.sauced > 0.3) ? 'let it set' : words.brush ?? 'the jar, then brush it on', g > 0.6);
    } else if (id === 'roll') {
      const all = p.byKind.brat ?? [];
      const e = all.length ? Math.min(...all.map((x) => x.even)) : 0;
      say(id, e, e > 0.75 ? 'browned all round' : 'keep them turning', e > 0.75);
    } else if (id === 'corn') {
      const c = p.byKind.corn?.[0];
      const ch = c ? c.char : 0;
      say(id, ch / 0.5, ch > 0.5 ? 'charred' : 'turn it now and then', ch > 0.5);
    } else if (id === 'cook') {
      const cooked = p.items.filter((x) => x.safe).length;
      say(id, cooked / Math.max(1, p.items.filter((x) => x.meat).length), `${cooked} done`, cooked > 0);
    } else say(id, 0, '', false);
  }
  return lines;
}
