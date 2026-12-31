/**
 * Which sound goes with which thing that happens on the patio. The game
 * says what happened; this decides what it sounds like.
 */

export function wireSound({ game, sound }) {
  /** How hot the grate is under a piece, for how loud it lands. */
  const heatUnder = (food) => {
    const fire = game.fire;
    /** Only the grate is over the coals: a piece on the tray or the board makes no sizzle. */
    if (game.where.get(food) !== 'grill') return 0;
    return Math.min(1.4, fire.heatAt(food.pos[0], food.pos[2]) * 1.2);
  };
  let beeped = null;

  game.on((e) => {
    switch (e.type) {
      case 'light': sound.play('match'); break;
      case 'pour': sound.play('coals', e.amount / 3); break;
      case 'dump': sound.play('coals', 12); break;
      case 'lid-down': sound.play('lid', true); break;
      case 'lid-up': sound.play('lid', false); break;
      case 'vent': sound.play('knob'); break;
      case 'pickup': sound.play('tongs'); break;
      case 'on-grill': sound.play('splash', heatUnder(e.food), 3); break;
      case 'flip': sound.play('tongs'); if (heatUnder(e.food) > 0.05) sound.play('splash', heatUnder(e.food) * 0.8, 2); break;
      case 'turn': sound.play('tongs'); break;
      case 'tear': sound.play('scrape'); break;
      case 'press': sound.play('splash', 1.2, 4); break;
      case 'flare': sound.play('flare', e.size); break;
      case 'burst': sound.play('land', 1); break;
      case 'oil': sound.play('oil'); break;
      case 'salt': sound.play('salt'); break;
      case 'pepper': sound.play('pepper'); break;
      case 'brush': if (Math.random() < 0.25) sound.play('flip'); break;
      case 'probe-in': sound.play('clink'); beeped = null; break;
      case 'chop': sound.play('chop', e.cut > 0); break;
      case 'plate-add': sound.play('clink'); break;
      case 'set-down': sound.play('land', 0); break;
      case 'chill': sound.play('can'); break;
      case 'tool': sound.play('ui'); break;
      case 'plated': sound.play('bell'); break;
      default: break;
    }
  });

  return {
    update(dt) {
      const fire = game.fire;
      /** The sizzle: wet meat on hot iron, all of it on the grate added up. */
      let sizzle = 0;
      for (const f of game.foods) {
        if (game.where.get(f) !== 'grill' || f.on) continue;
        const wet = f.def.shape === 'slab' ? Math.max(f.profile.wet[0], f.profile.wet[1]) : f.profile.wet[0];
        sizzle += heatUnder(f) * (0.3 + 0.7 * wet) * (f.def.meat === 'bread' ? 0.1 : 0.45);
      }
      sizzle += fire.state.flaring * 0.4;
      if (fire.state.lid) sizzle *= 0.45;
      sound.update(dt, {
        sizzle: Math.min(1, sizzle),
        burner: Math.min(1, fire.total / 70) * (fire.state.lid ? 0.5 : 1),
        stir: 0,
      });
      /** The probe beeps once it has settled on a reading. */
      const p = game.probeIn;
      if (p?.probe && beeped !== p) {
        const truth = p.def.shape === 'round' ? p.profile.temp[0] : p.profile.temp[Math.floor(p.profile.n / 2)];
        if (Math.abs(p.probe.shows - truth) < 0.6) {
          beeped = p;
          sound.play('beep');
        }
      }
    },
  };
}
