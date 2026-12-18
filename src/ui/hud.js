/**
 * The bar along the bottom: the fire, the tongs, the tools, and the clock.
 * Everything here can also be done on the table itself — the chimney is
 * clicked, the lid lifted by its handle, the vent pushed, the jar and the
 * salt picked up — so the bar is for the cook who would rather press
 * something, and for a phone. Over it, which way the camera is looking:
 * the whole table, or the board or the grill close up. And over the meat
 * with the probe in it, what the probe reads.
 */

import { CHIMNEY, VENTS } from '../sim/coals.js';
import { FAST } from '../game/game.js';
import { units } from './units.js';

export function createHud({ game, root = document.body }) {
  const bar = document.createElement('div');
  bar.id = 'bar';
  bar.innerHTML = `
    <div class="views" role="radiogroup" aria-label="Look at">
      <button class="chip" role="radio" aria-checked="true" data-view="all" title="The whole table (V)">all</button>
      <button class="chip" role="radio" aria-checked="false" data-view="board" title="Close in on the board (V)">board</button>
      <button class="chip" role="radio" aria-checked="false" data-view="grill" title="Close in on the grill (V)">grill</button>
    </div>
    <div class="group heat" role="group" aria-label="The fire">
      <button class="chip" data-act="chimney" title="Light the chimney, then pick it up to pour (G)">light</button>
      <button class="chip" data-act="zones" title="Pour it all on the left: a hot side and a cool side" hidden>two-zone</button>
      <button class="chip" data-act="spread" title="Pour it all over the grate: hot everywhere" hidden>spread</button>
      <button class="chip" data-act="vent" title="The vent: shut, half or open (1 2 3)">vent <b data-out="vent">open</b></button>
      <button class="chip" data-act="lid" title="Lid up or down (L)">lid <b data-out="lid">up</b></button>
      <div class="thermo" aria-label="Under the lid">
        <span class="chip label">lid</span>
        <span class="temp" data-out="air">22°</span>
      </div>
    </div>
    <div class="group moves" role="group" aria-label="Tongs">
      <button class="chip" data-act="flip" title="Turn it over (F, or click it)"><span class="glyph" aria-hidden="true">⟲</span> flip</button>
      <button class="chip" data-act="turn" title="An eighth of a turn, for a crosshatch (R, or right-click)"><span class="glyph" aria-hidden="true">↻</span> ⅛ turn</button>
      <button class="chip" data-act="press" title="Press it with the spatula (P) — you will regret it">press</button>
      <button class="chip" data-act="oil" title="Oil the grate with the towel (O)">oil grate</button>
    </div>
    <div class="group tools" role="group" aria-label="In the hand">
      <button class="chip" data-tool="brush" aria-pressed="false" title="Pick up the sauce brush (B)">sauce</button>
      <button class="chip" data-tool="salt" aria-pressed="false" title="Pick up the salt (S)">salt</button>
      <button class="chip" data-tool="pepper" aria-pressed="false" title="Pick up the pepper mill (K)">pepper</button>
      <button class="chip" data-tool="probe" aria-pressed="false" title="Pick up the probe (T)">probe</button>
      <button class="chip" data-act="fast" aria-pressed="false" title="Hurry the clock while you wait (space)">wait ×${FAST}</button>
      <button class="chip" data-act="units" title="Celsius or Fahrenheit">°C</button>
    </div>
  `;
  root.appendChild(bar);

  const hint = document.createElement('p');
  hint.id = 'hint';
  hint.setAttribute('role', 'status');
  root.appendChild(hint);

  /** What the probe reads, over the meat it is in. */
  const tag = document.createElement('p');
  tag.id = 'probe-tag';
  tag.hidden = true;
  root.appendChild(tag);

  const out = (name) => bar.querySelector(`[data-out="${name}"]`);
  const act = (name) => bar.querySelector(`[data-act="${name}"]`);

  bar.addEventListener('click', (event) => {
    const view = event.target.closest('button[data-view]');
    if (view) game.look(view.dataset.view);
    const tool = event.target.closest('button[data-tool]');
    if (tool) game.setTool(tool.dataset.tool);
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    const name = button.dataset.act;
    if (name === 'chimney') game.takeChimney();
    else if (name === 'zones') game.dump('left');
    else if (name === 'spread') game.dump('spread');
    else if (name === 'vent') game.setVent();
    else if (name === 'lid') game.setLid();
    else if (name === 'flip') game.flip();
    else if (name === 'turn') game.turn();
    else if (name === 'press') game.squash();
    else if (name === 'oil') game.oilGrate();
    else if (name === 'fast') game.fast = !game.fast;
    else if (name === 'units') units.toggle();
  });
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) bar.addEventListener(type, (e) => e.stopPropagation());

  const views = bar.querySelector('.views');
  const measure = () => {
    const top = Math.min(bar.getBoundingClientRect().top, views.getBoundingClientRect().top);
    document.documentElement.style.setProperty('--bar-top', `${Math.max(0, Math.round(window.innerHeight - top))}px`);
  };
  new ResizeObserver(measure).observe(bar);
  window.addEventListener('resize', measure);
  new MutationObserver(measure).observe(document.body, { attributes: true, attributeFilter: ['data-shape', 'data-short'] });
  measure();

  const HINTS = {
    lid: 'click the handle to lift or lower the lid',
    vent: 'click the vent to open or shut it: more air, a hotter fire',
    chimney: 'click to light the chimney · once it has caught, click again to pick it up and pour',
    sauce: 'click to pick up the brush · then drag it over the food',
    salt: 'click to pick up the salt · then click the food, a pinch a click',
    pepper: 'click to pick up the mill · then click the food, a twist a click',
    probe: 'click to pick up the probe · then click the meat to push it in',
    towel: 'click to oil the grate — so the meat lets go',
    can: 'chill',
  };
  const TOOL = {
    brush: 'drag over the food to brush on sauce · esc to put it down',
    salt: 'click the food for a pinch — the side facing up · F turns it over · esc to put it down',
    pepper: 'click the food for a twist — the side facing up · F turns it over · esc to put it down',
    probe: 'click a piece of meat to push the probe in',
    chimney: 'hold down over the grate to pour, where you want the coals · click off the grill to set it down',
  };

  let looking = null, lastTool = null;
  const show = (name, on) => {
    const b = act(name);
    if (b.hidden !== !on) b.hidden = !on;
  };
  const text = (el, t) => {
    if (el.textContent !== t) el.textContent = t;
  };

  return {
    covers: () => [bar.getBoundingClientRect(), views.getBoundingClientRect()],
    update(screen) {
      if (looking !== game.view) {
        looking = game.view;
        for (const b of views.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.view === looking));
      }
      const fire = game.fire;
      const c = fire.state.chimney;
      const hand = game.hand;
      /** The chimney's button says what clicking the chimney would do now. */
      const chimney = act('chimney');
      const ready = c.lit >= 0.6;
      text(chimney, c.fuel <= 0 ? 'chimney empty' : !c.burning ? 'light chimney' : !ready ? `catching ${Math.round(c.lit * 100)}%` : hand.tool === 'chimney' ? 'set it down' : 'pour coals');
      chimney.disabled = c.fuel <= 0 || (c.burning && !ready);
      chimney.dataset.state = !c.burning ? 'cold' : ready ? 'ready' : 'catching';
      show('zones', c.burning && ready && c.fuel > 0 && c.fuel >= CHIMNEY * 0.5);
      show('spread', c.burning && ready && c.fuel > 0 && c.fuel >= CHIMNEY * 0.5);
      text(out('vent'), VENTS[fire.state.vent].name);
      text(out('lid'), fire.state.lid ? 'down' : 'up');
      act('lid').setAttribute('aria-pressed', String(fire.state.lid));
      const air = fire.state.air;
      text(out('air'), units.temp(air));
      out('air').dataset.hot = air > 260 ? 'smoking' : air > 150 ? 'hot' : air > 60 ? 'warm' : 'cold';
      act('units').textContent = units.c ? '°C' : '°F';

      const sel = game.selected;
      const onGrill = sel && game.where.get(sel) === 'grill';
      act('flip').disabled = !sel || !['grill', 'board', 'tray', 'plate'].includes(game.where.get(sel));
      act('turn').disabled = !sel || !['grill', 'board', 'tray'].includes(game.where.get(sel));
      act('press').disabled = !onGrill || !['patty', 'thigh'].includes(sel.kind);
      act('fast').setAttribute('aria-pressed', String(game.fast));
      const hurry = `wait ×${game.hurry}`;
      if (act('fast').textContent !== hurry) act('fast').textContent = hurry;
      if (lastTool !== hand.tool) {
        lastTool = hand.tool;
        for (const b of bar.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === hand.tool));
        document.body.dataset.tool = hand.tool;
      }

      /** What the pointer is over, and what it would do there. */
      const z = game.zone;
      let line = '';
      if (TOOL[hand.tool]) line = TOOL[hand.tool];
      else if (hand.food) line = 'drop it on the grate, the board, the tray or the plate · click to put it down';
      else if (z.hot) line = HINTS[z.hot] ?? '';
      else if (z.food && z.zone === 'grill') line = `${z.food.def.name}: click to flip · drag to move · right-click for an eighth turn${['patty', 'thigh'].includes(z.food.kind) ? ' · P to press' : ''}`;
      else if (z.zone === 'board' && game.foods.some((f) => f.kind === 'steak' && game.where.get(f) === 'board')) line = 'click to cut where the blade is · right-click to turn the steak · drag it to the plate';
      else if (z.food) line = `${z.food.def.name}: click to pick it up · drag it where it goes · F to turn it over`;
      else if (z.zone === 'grill') line = fire.total < 1 ? 'no fire yet — the chimney first' : 'the grate: hot over the coals, cooler where there are none';
      text(hint, line);

      /** The probe's reading, over the meat it is in. */
      const food = game.probeIn;
      if (food && food.probe && screen) {
        const at = screen(game.worldOf(food));
        tag.hidden = false;
        tag.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y - 64)}px) translate(-50%, -100%)`;
        text(tag, units.temp(food.probe.shows));
      } else tag.hidden = true;
    },
  };
}
