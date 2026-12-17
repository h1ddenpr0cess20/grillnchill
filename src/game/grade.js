/**
 * Reading the food: what every piece says about itself — how hot its middle
 * got, how much of each face crusted, whether the bars branded it twice, how
 * much of its juice is gone — and, when the plate goes up, the marks.
 *
 * `measureDish` is read every frame by the ticket and once at the end by
 * `gradeDish`, so the ticket and the verdict never disagree.
 */

import { faceOf } from '../food/cuts.js';
import { center, juiceLost } from '../sim/meat.js';
import { REST, TARGET } from './dishes.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const MEATS = new Set(['beef', 'ground', 'chicken', 'pork']);
/** How much branding off the bars one way counts as a set of marks. */
const BRANDED = 2.5;

/** The hottest the middle of a piece has been. */
export function peakCenter(food) {
  const p = food.profile;
  if (p.shape === 'round') return p.peak[0];
  const m = (p.n - 1) / 2;
  return (p.peak[Math.floor(m)] + p.peak[Math.ceil(m)]) / 2;
}

/** Everything about one piece that the ticket or the marks might ask. */
export function summarize(food, where) {
  const map = food.map;
  const slab = map.shape === 'slab';
  const faces = slab ? 2 : 1;
  const crusted = [0, 0], cells = [0, 0], brown = [0, 0];
  let all = 0, sauced = 0, caramel = 0, sauceBurnt = 0;
  const each = [[], []];
  for (let k = 0; k < map.n; k++) {
    if (!map.inside[k]) continue;
    const f = slab ? faceOf(map, k) : 0;
    const b = food.brown[k];
    /** A sausage or an ear browns round its middle; the rounded tips never lie on the grate, and nobody minds. */
    const row = (k / map.w) | 0;
    const tip = !slab && (row < map.h * 0.1 || row >= map.h * 0.9);
    if (!tip) {
      cells[f] += 1;
      brown[f] += b;
      if (b >= 0.55) crusted[f] += 1;
    }
    each[f].push(b);
    if (food.sauce[k] > 0.25) {
      sauced += 1;
      caramel += food.caramel[k];
      if (food.caramel[k] > 2.0) sauceBurnt += 1;
    }
    all += 1;
  }
  /**
   * Charred is the crust between the grill marks gone black: the marks
   * themselves are meant to be dark. So only the paler three fifths of each
   * face is looked at, which is the crust between the bars.
   */
  let burnt = 0, looked = 0;
  for (const list of each) {
    if (!list.length) continue;
    list.sort((a, b) => a - b);
    const n = Math.ceil(list.length * 0.6);
    for (let i = 0; i < n; i++) if (list[i] > 2.2) burnt += 1;
    looked += n;
  }
  const crust = [crusted[0] / Math.max(1, cells[0]), crusted[faces - 1] / Math.max(1, cells[faces - 1])];
  const meanBrown = [brown[0] / Math.max(1, cells[0]), brown[faces - 1] / Math.max(1, cells[faces - 1])];
  const brandsOf = (f) => Object.values(food.brands[f] ?? {}).filter((v) => v >= BRANDED).length;
  const ways = slab ? [brandsOf(0), brandsOf(1)] : [brandsOf(0), brandsOf(0)];
  const s = food.salt, pp = food.pepper;
  const meanCaramel = sauced ? caramel / sauced : 0;
  return {
    food, kind: food.kind, where,
    meat: MEATS.has(food.def.meat),
    center: center(food.profile),
    peakCenter: peakCenter(food),
    crust, meanBrown,
    burnt: burnt / Math.max(1, looked),
    marked: ways.some((w) => w >= 1),
    markedBoth: ways.every((w) => w >= 1),
    crosshatch: ways.some((w) => w >= 2),
    crosshatchBoth: ways.every((w) => w >= 2),
    sauced: sauced / Math.max(1, all),
    glaze: (sauced / Math.max(1, all)) * clamp01(meanCaramel / 0.6) * (meanCaramel > 2 ? 0.4 : 1),
    sauceBurnt: sauceBurnt / Math.max(1, sauced),
    /** A bun's cut face: the top's underside, the heel's top. */
    toast: food.kind === 'bun' ? meanBrown[0] : food.kind === 'heel' ? meanBrown[1] : 0,
    even: slab ? Math.min(crust[0], crust[1]) : crust[0],
    char: meanBrown[0],
    seasonShare: (Math.min(1, s[0]) + Math.min(1, s[faces - 1]) + Math.min(1, pp[0]) + Math.min(1, pp[faces - 1])) / 4,
    seasoned: s[0] >= 1 && s[faces - 1] >= 1 && pp[0] >= 1 && pp[faces - 1] >= 1,
    seasonedUp: s[faces - 1] >= 1,
    melt: food.melt,
    onPatty: food.on?.kind === 'patty',
    rested: food.offAt === null ? 0 : food.rested,
    grilled: food.grilled,
    probed: Boolean(food.probed),
    pulledAt: food.pulledAt ?? null,
    torn: food.torn,
    burst: food.burst,
    pressed: food.pressed,
    juice: juiceLost(food.profile),
    safe: MEATS.has(food.def.meat) ? peakCenter(food) >= (TARGET[food.kind]?.eat[0] ?? 70) : true,
  };
}

/** The main thing on a dish's ticket: the piece its temperature step is about. */
const MAIN = Object.freeze({ ribeye: 'steak', burger: 'patty', chicken: 'thigh', brats: 'brat', cookout: null });

/** Everything the ticket and the marks read, off the food and the fire as they are now. */
export function measureDish(game) {
  const fire = game.fire;
  const c = fire.state.chimney;
  const layout = fire.layout();
  const items = game.foods.map((f) => summarize(f, game.where.get(f)));
  const byKind = {};
  for (const it of items) (byKind[it.kind] ??= []).push(it);
  const mainKind = MAIN[game.dish.id] ?? items.find((it) => it.meat)?.kind;
  /** Of several, the one furthest from done is the one the ticket follows. */
  const mains = byKind[mainKind] ?? [];
  const main = mains.length ? mains.reduce((a, b) => (b.peakCenter < a.peakCenter ? b : a)) : null;
  const probe = game.probeIn;
  const mainTemp = main ? (probe === main.food && main.food.probe ? main.food.probe.shows : main.food.lastRead ?? main.center) : 0;
  const cut = game.cut;
  const slices = { count: 0, against: 1, even: 1 };
  if (cut && cut.slices.length > 1) {
    slices.count = cut.slices.length;
    slices.against = cut.cuts.reduce((a, k) => a + k.along, 0) / cut.cuts.length;
    /** How regular they are: the gaps between neighboring cuts along the knife's line, against their mean. */
    const offs = cut.cuts.map((k) => k.offset).sort((a, b) => a - b);
    const gaps = offs.slice(1).map((o, i) => o - offs[i]);
    if (gaps.length > 1) {
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
      slices.even = clamp01(1 - sd / Math.max(0.05, mean));
      slices.width = mean;
    } else slices.width = gaps[0] ?? 0;
  }
  const plate = items.filter((it) => it.where === 'plate');
  return {
    fire: {
      started: c.burning || c.poured > 0,
      lit: c.lit,
      poured: c.poured > 0,
      amount: layout.amount,
      twoZone: layout.amount > 40 && layout.left > 0.75,
      spread: layout.cover > 0.6,
      hot: Math.min(1, fire.total / 60),
      lid: fire.state.lid,
      air: fire.state.air,
    },
    items, byKind, main, mainTemp, slices, plate,
    plated: game.plated,
    ready: plate.length > 0,
  };
}

/* ------------------------------------------------------------------ */
/* Marks                                                               */
/* ------------------------------------------------------------------ */

/** Full marks inside [lo, hi], falling off `per` points a degree outside it. */
function window(t, [lo, hi], points, per = points / 8) {
  if (t >= lo && t <= hi) return points;
  const off = t < lo ? lo - t : t - hi;
  return Math.max(0, points - off * per);
}

const round = (v) => Math.max(0, Math.round(v));
const deg = (t) => `${Math.round(t)}°`;

function donenessNote(it) {
  const t = TARGET[it.kind];
  /** Judged on the figure the cook is shown, so 57° never reads as past 57°. */
  const peak = Math.round(it.peakCenter);
  if (!it.meat) return '';
  if (peak < t.eat[0] - 6) return `${deg(peak)} in the middle — underdone`;
  if (peak < t.eat[0]) return `${deg(peak)} — a touch under`;
  if (peak <= t.eat[1]) return `${deg(peak)} — ${t.name}, spot on`;
  if (peak <= t.eat[1] + 6) return `${deg(peak)} — a little past ${t.name}`;
  return `${deg(peak)} — overcooked`;
}

function crustNote(it) {
  const c = Math.min(it.crust[0], it.crust[1]);
  if (it.burnt > 0.15) return 'charred black in places';
  if (c > 0.85) return 'a deep crust, edge to edge';
  if (c > 0.6) return 'well browned';
  if (c > 0.3) return 'patchy — it wanted longer over the coals';
  return 'pale — no real sear';
}

/** The marks for a plate of `dish`, from `p` (measureDish). */
export function gradeDish(dish, p, game) {
  const parts = [];
  const add = (key, label, score, max, note) => parts.push({ key, label, score: round(score), max, note });
  const plated = (kind) => p.plate.filter((it) => it.kind === kind);
  const best = (list) => list.reduce((a, b) => (!a || b.peakCenter > a.peakCenter ? b : a), null);

  if (dish.id === 'ribeye') {
    const s = plated('steak')[0] ?? p.byKind.steak?.[0];
    const t = s.peakCenter;
    add('done', 'doneness', window(t, TARGET.steak.eat, 30, 3), 30, donenessNote(s));
    const crust = Math.min(s.crust[0], s.crust[1]);
    add('crust', 'crust', 20 * clamp01(crust / 0.85) - 20 * clamp01(s.burnt * 3), 20, crustNote(s));
    const marks = s.crosshatchBoth ? 10 : s.crosshatch ? 8 : s.markedBoth ? 6 : s.marked ? 3 : 0;
    add('marks', 'grill marks', marks, 10, s.crosshatchBoth ? 'crosshatched, both sides' : s.crosshatch ? 'crosshatched on one side' : s.markedBoth ? 'marked — give it an eighth turn for a crosshatch' : s.marked ? 'marked on one side' : 'no marks');
    const r = clamp01(s.rested / REST);
    add('rest', 'rest', 10 * r, 10, r >= 1 ? 'rested properly' : s.rested < 30 ? 'cut straight off the fire — the juice ran out' : `rested ${Math.round(s.rested)} s — not long enough`);
    const sl = p.slices;
    const sliceScore = sl.count < 2 ? 0 : 15 * clamp01(sl.count / 5) * (0.25 + 0.75 * clamp01((sl.against - 0.3) / 0.6)) * (0.7 + 0.3 * sl.even);
    add('slice', 'slicing', sliceScore, 15, sl.count < 2 ? 'served whole' : sl.against < 0.6 ? 'cut with the grain — chewy' : sl.even < 0.6 ? 'against the grain, but ragged widths' : `${sl.count} even slices, against the grain`);
    add('season', 'seasoning', 10 * s.seasonShare, 10, s.seasoned ? 'salt and pepper, both sides' : s.seasonShare > 0 ? 'seasoned on one side only' : 'unseasoned');
    const juicy = clamp01(1 - (s.juice - 0.12) / 0.22) * (1 - s.torn);
    add('juice', 'juiciness', 5 * juicy, 5, s.torn > 0.2 ? 'torn on the grate — oil it, and let it release' : juicy > 0.7 ? 'juicy' : juicy > 0.35 ? 'a little dry' : 'dried out');
  } else if (dish.id === 'burger') {
    const pt = plated('patty')[0] ?? p.byKind.patty?.[0];
    add('done', 'doneness', window(pt.peakCenter, TARGET.patty.eat, 25, 3), 25, donenessNote(pt));
    add('crust', 'crust', 20 * clamp01(Math.min(pt.crust[0], pt.crust[1]) / 0.8) - 15 * clamp01(pt.burnt * 3), 20, crustNote(pt));
    const ch = p.byKind.cheese?.[0];
    const melt = ch && ch.onPatty ? ch.melt : 0;
    add('cheese', 'cheese', 15 * clamp01(melt / 0.8), 15, !ch || !ch.onPatty ? 'no cheese on it' : melt > 0.8 ? 'draped and melted' : melt > 0.4 ? 'softened — lid down next time' : 'barely warm');
    const buns = [...plated('bun'), ...plated('heel')];
    const toast = buns.length ? buns.reduce((a, b) => a + window(b.toast, [0.5, 1.3], 1, 1.2), 0) / 2 : 0;
    add('bun', 'bun', 15 * toast, 15, buns.length < 2 ? 'missing half its bun' : toast > 0.8 ? 'toasted golden' : buns.some((b) => b.toast > 1.6) ? 'scorched' : 'untoasted');
    /** Ground beef cooked through gives up a good third of its juice whatever you do; past that it dries. */
    const juicy = clamp01(1 - (pt.juice - 0.3) / 0.16) * clamp01(1 - pt.pressed * 2);
    add('juice', 'juiciness', 15 * juicy, 15, pt.pressed > 0.05 ? 'pressed — the juice went into the fire' : juicy > 0.7 ? 'juicy' : juicy > 0.35 ? 'a little dry' : 'dry');
    const built = plated('heel').length && plated('patty').length && plated('bun').length;
    add('build', 'build', built ? 10 : 3, 10, built ? 'heel, patty, cheese, top' : 'not built');
  } else if (dish.id === 'chicken') {
    const all = plated('thigh').length ? plated('thigh') : p.byKind.thigh;
    const n = all.length;
    const mean = (fn) => all.reduce((a, it) => a + fn(it), 0) / Math.max(1, n);
    add('done', 'doneness', mean((it) => window(it.peakCenter, TARGET.thigh.eat, 30, 4)), 30, all.some((it) => !it.safe) ? 'pink at the bone — not safe' : donenessNote(best(all)));
    add('skin', 'skin', 20 * mean((it) => clamp01(it.crust[1] / 0.8)) - 10 * mean((it) => clamp01(it.burnt * 3)), 20, mean((it) => it.crust[1]) > 0.8 ? 'crisp and rendered' : 'soft skin');
    const glaze = mean((it) => it.glaze), burnt = mean((it) => it.sauceBurnt);
    add('sauce', 'glaze', 25 * clamp01(glaze / 0.6) * (1 - clamp01(burnt * 2)), 25, burnt > 0.25 ? 'the sauce burnt — it went on too early' : glaze > 0.6 ? 'sticky, lacquered glaze' : glaze > 0.1 ? 'sauced, but it never set' : 'no sauce');
    add('season', 'seasoning', 10 * mean((it) => clamp01(it.food.salt[1]) * 0.6 + clamp01(it.food.pepper[1]) * 0.4), 10, mean((it) => it.food.salt[1]) >= 1 ? 'seasoned' : 'unseasoned');
    /** Thighs are forgiving: all that connective tissue keeps them juicy well past done; only far past it do they dry. */
    const juicy = mean((it) => clamp01(1 - (it.juice - 0.42) / 0.14));
    add('juice', 'juiciness', 15 * juicy, 15, juicy > 0.7 ? 'juicy' : juicy > 0.35 ? 'a little dry' : 'dry');
  } else if (dish.id === 'brats') {
    const brats = plated('brat').length ? plated('brat') : p.byKind.brat;
    const mean = (fn) => brats.reduce((a, it) => a + fn(it), 0) / Math.max(1, brats.length);
    add('done', 'doneness', mean((it) => window(it.peakCenter, TARGET.brat.eat, 30, 3)), 30, donenessNote(best(brats)));
    add('brown', 'browning', 25 * mean((it) => clamp01(it.even / 0.8)) - 10 * mean((it) => clamp01(it.burnt * 3)), 25, mean((it) => it.even) > 0.8 ? 'browned all the way round' : 'one-sided — keep them turning');
    const split = brats.filter((it) => it.burst).length;
    add('whole', 'unsplit', 20 * (1 - split / Math.max(1, brats.length)), 20, split ? `${split} split open — too hot, too long` : 'casings snappy and whole');
    const corn = plated('corn')[0] ?? p.byKind.corn?.[0];
    const ch = corn ? corn.char : 0;
    add('corn', 'corn', 15 * window(ch, [0.35, 1.1], 1, 1.4), 15, ch > 1.4 ? 'burnt' : ch > 0.35 ? 'charred in spots, sweet' : ch > 0.15 ? 'lightly charred — a little more' : 'barely touched');
    const all = plated('brat').length === 2 && plated('corn').length === 1;
    add('plate', 'plating', all ? 10 : 4, 10, all ? 'all of it' : 'something missing');
  } else {
    const on = p.plate.filter((it) => it.kind !== 'cheese');
    const meats = on.filter((it) => it.meat);
    const quality = (it) => {
      if (!it.meat) return it.kind === 'corn' ? window(it.char, [0.35, 1.1], 1, 1.4) : window(it.toast, [0.4, 1.4], 1, 1.2);
      const t = TARGET[it.kind];
      return 0.45 * window(it.peakCenter, t.eat, 1, 0.1) + 0.35 * clamp01(it.even / 0.75) + 0.2 * (1 - clamp01(it.burnt * 3));
    };
    const q = on.length ? on.reduce((a, it) => a + quality(it), 0) / on.length : 0;
    add('cook', 'cooking', 70 * q, 70, meats.some((it) => !it.safe) ? 'something is undercooked — that is a risk' : q > 0.8 ? 'all of it done right' : 'uneven');
    add('safe', 'safety', meats.every((it) => it.safe) ? 15 : 0, 15, meats.every((it) => it.safe) ? 'everything safe to eat' : 'undercooked meat on the plate');
    const kinds = new Set(on.map((it) => it.kind)).size;
    add('spread', 'spread', Math.min(15, kinds * 4), 15, `${kinds} different things`);
  }

  const total = Math.max(0, Math.min(100, parts.reduce((a, x) => a + x.score, 0)));
  const stars = total >= 92 ? 5 : total >= 78 ? 4 : total >= 60 ? 3 : total >= 40 ? 2 : 1;
  const verdict = total >= 92 ? 'Pitmaster. Pull up a chair.' : total >= 78 ? 'That is a proper cookout.' : total >= 60 ? 'Good eating, a few things to work on.' : total >= 40 ? 'Edible. The dog is interested.' : 'Order pizza.';
  void game;
  return { dish: dish.id, parts, total, stars, verdict };
}
