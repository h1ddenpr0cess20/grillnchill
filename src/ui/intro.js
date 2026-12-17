/**
 * The first screen: the menu — what goes on the grill — and how the
 * hands work, over the kitchen, and the button that starts it, which is also
 * what lets the page make sound.
 */

import { DISHES, MENU } from '../game/dishes.js';

const CHOSEN = 'grillnchill:dish';

const POINTER = `
  <li><b>Fire</b><span>click the chimney to light it. When the top coals have grayed over, click it again to pick it up, and hold the button down over the grate to pour — or <i>two-zone</i> to bank it all on the left, <i>spread</i> for all over. Coals where you pour them are where the heat is: one side hot for searing, the other cool for finishing.</span></li>
  <li><b>Lid &amp; vent</b><span>click the lid's handle, or <kbd>L</kbd>: down, it is an oven, and it smothers flare-ups. The vent on the front, or <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>: more air, a hotter fire.</span></li>
  <li><b>Tongs</b><span>drag food from the tray to the grate. Click it on the grate to flip it; right-click, or <kbd>R</kbd>, for an eighth of a turn — marks one way, then the other, is a crosshatch. Move it too soon on a dry grate and it tears: click the towel, or <kbd>O</kbd>, to oil the grate. <kbd>P</kbd> presses a burger — don't.</span></li>
  <li><b>In the hand</b><span>click the salt, the mill, the sauce jar or the probe to pick it up, then click the food — or drag the brush over it. Click the tool again, or <kbd>esc</kbd>, to put it down. The probe reads the middle: pull before it hits the number, it climbs a few degrees resting.</span></li>
  <li><b>Board</b><span>put a steak on the board to rest, then click to cut where the blade is. The grain runs along it: right-click to turn it so the grain runs toward you, then slice across.</span></li>
  <li><b>Plate</b><span>drag everything to the plate — a burger builds itself — and <kbd>enter</kbd> to serve.</span></li>
  <li><b>Look &amp; wait</b><span>roll the wheel over the grill or the board to close in, back to stand back, or <kbd>V</kbd>. <kbd>space</kbd> hurries the clock while you wait for the coals, the lid or the rest.</span></li>
`;

/** The same, for a finger: no right button, no keys, and the bar along the bottom for everything. */
const TOUCH = `
  <li><b>Fire</b><span>tap the chimney to light it. When it has caught, tap <i>two-zone</i> to bank the coals on the left, or <i>spread</i> for all over — or pick it up and drag over the grate to pour where you like.</span></li>
  <li><b>Lid &amp; vent</b><span>tap the lid's handle or <i>lid</i>; tap the vent or <i>vent</i>. Down, the lid is an oven, and it smothers flare-ups.</span></li>
  <li><b>Tongs</b><span>drag food from the tray to the grate; tap it to flip it; <i>⅛ turn</i> for a crosshatch. <i>oil grate</i> so it doesn't stick.</span></li>
  <li><b>In the hand</b><span>tap <i>salt</i>, <i>pepper</i>, <i>sauce</i> or <i>probe</i>, then tap the food — or drag the brush over it. Tap it again to put it down.</span></li>
  <li><b>Board &amp; plate</b><span>rest a steak on the board, turn it so the grain runs toward you, and tap to slice. Drag everything to the plate and tap <i>serve</i>.</span></li>
  <li><b>Look &amp; wait</b><span>tap <i>board</i> or <i>grill</i> over the bar to close in, <i>all</i> to stand back; <i>wait</i> hurries the clock.</span></li>
`;

/** The last dish ordered on this browser, if it remembers. */
function remembered() {
  try {
    const id = localStorage.getItem(CHOSEN);
    return DISHES[id] ? id : 'ribeye';
  } catch {
    return 'ribeye';
  }
}

/** `onStart(dish)` is called with the id of the dish picked; `current()` says which is on the rail now, if any. */
export function createIntro({ root = document.body, onStart, current = () => null }) {
  /** A screen with no mouse over it is read the touch instructions. */
  const touch = globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false;
  const scrim = document.createElement('section');
  scrim.id = 'intro';
  scrim.setAttribute('aria-label', 'Grill n Chill');
  scrim.innerHTML = `
    <div class="sheet">
      <p class="scrawl left" aria-hidden="true">Low &amp; slow<br>or hot &amp; fast.</p>
      <p class="scrawl right" aria-hidden="true">Lighting coals<br>&amp; cracking cans<br>since 6 p.m.</p>
      <svg class="crest" viewBox="0 0 120 64" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
          <path d="M40 54 C 22 48, 16 30, 22 12" />
          <path d="M80 54 C 98 48, 104 30, 98 12" />
        </g>
        <g fill="currentColor">
          <ellipse cx="22" cy="20" rx="2.6" ry="6" transform="rotate(-24 22 20)" />
          <ellipse cx="21" cy="32" rx="2.6" ry="6" transform="rotate(-44 21 32)" />
          <ellipse cx="27" cy="43" rx="2.6" ry="6" transform="rotate(-62 27 43)" />
          <ellipse cx="98" cy="20" rx="2.6" ry="6" transform="rotate(24 98 20)" />
          <ellipse cx="99" cy="32" rx="2.6" ry="6" transform="rotate(44 99 32)" />
          <ellipse cx="93" cy="43" rx="2.6" ry="6" transform="rotate(62 93 43)" />
        </g>
        <text x="60" y="44" text-anchor="middle">GC</text>
      </svg>
      <h1>Grill n Chill</h1>
      <p class="kicker"><span>live fire · one charcoal grill</span></p>
      <p class="motto">Lump charcoal · Hard seared · Properly rested</p>
      <div class="page">
        <p class="lede">Summer evening, the coals are in the sack. What are we grilling?</p>
        <ul class="menu" role="radiogroup" aria-label="The menu">
          ${MENU.map((id) => {
    const d = DISHES[id];
    return `<li><button type="button" role="radio" aria-checked="false" data-dish="${id}"><span class="no">${d.no}</span><b>${d.menu}</b><i>${d.blurb}</i></button></li>`;
  }).join('')}
        </ul>
        <details class="hands"><summary>How the hands work</summary><ul class="how">${touch ? TOUCH : POINTER}</ul></details>
      </div>
      <button class="start" type="button">fire it up</button>
      <p class="small chip">coals: gray, not black <i>|</i> lid: down to bake <i>|</i> steak: rest it</p>
    </div>
  `;
  root.appendChild(scrim);
  for (const type of ['pointerdown', 'pointerup', 'pointermove']) scrim.addEventListener(type, (e) => e.stopPropagation());

  const button = scrim.querySelector('.start');
  let chosen = remembered();
  /** The dish picked, lit, and the button saying what pressing it does: start that, or go back to the one cooking. */
  function pick(id) {
    chosen = id;
    for (const b of scrim.querySelectorAll('[data-dish]')) b.setAttribute('aria-checked', String(b.dataset.dish === id));
    button.textContent = current() === id ? 'back to the grill' : `fire it up · ${DISHES[id].menu}`;
  }
  scrim.querySelector('.menu').addEventListener('click', (event) => {
    const b = event.target.closest('[data-dish]');
    if (b) pick(b.dataset.dish);
  });
  pick(chosen);

  button.addEventListener('click', () => {
    scrim.hidden = true;
    try {
      localStorage.setItem(CHOSEN, chosen);
    } catch {
    }
    onStart?.(chosen);
  });
  requestAnimationFrame(() => button.focus({ preventScroll: true }));

  return {
    get open() { return !scrim.hidden; },
    show() {
      scrim.hidden = false;
      pick(current() ?? chosen);
      button.focus({ preventScroll: true });
    },
  };
}
