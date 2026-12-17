/**
 * Celsius or Fahrenheit: the cook's choice, remembered. The game thinks in
 * Celsius throughout; this is only how a temperature is written down.
 */

const KEY = 'grillnchill:units';

function stored() {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'c' || v === 'f') return v;
  } catch {
  }
  /** A browser in the United States starts in Fahrenheit. */
  const lang = globalThis.navigator?.language ?? '';
  return /^en-US$/i.test(lang) ? 'f' : 'c';
}

let mode = typeof localStorage === 'undefined' ? 'c' : stored();
const listeners = new Set();

export const units = {
  get c() { return mode === 'c'; },
  /** A temperature as the cook reads it: `52°` or `126°`. */
  temp(t, mark = true) {
    const v = mode === 'c' ? t : t * 9 / 5 + 32;
    return `${Math.round(v)}°${mark ? '' : ''}`;
  },
  /** A Celsius temperature in the cook's units, as a number. */
  value(t) {
    return mode === 'c' ? t : t * 9 / 5 + 32;
  },
  /** Prose with Celsius temperatures in it — `pull it at 47–53°` — written in the cook's units. */
  text(s) {
    if (mode === 'c') return s;
    const f = (t) => Math.round(+t * 9 / 5 + 32);
    return s.replace(/(\d+)(?:–(\d+))?°/g, (_, a, b) => (b ? `${f(a)}–${f(b)}°` : `${f(a)}°`));
  },
  toggle() {
    mode = mode === 'c' ? 'f' : 'c';
    try {
      localStorage.setItem(KEY, mode);
    } catch {
    }
    for (const fn of listeners) fn(mode);
  },
  on(fn) {
    listeners.add(fn);
  },
};
