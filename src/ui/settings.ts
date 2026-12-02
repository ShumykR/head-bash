import type { BotLevel } from '../ai/bot';
import { STAGING } from '../debug/staging';

export interface Settings {
  target: number;
  roundTime: number;
  bot: BotLevel;
  p1: string;
  p2: string;
  map: string; // map id or 'random'
  /** New random car for each player every round. */
  randomCars: boolean;
  /** Show the debug buttons during a match: bug report 🐞, moment mark 📍, note 📝 (and their F9 / F7 / F8 keys). */
  debugButtons: boolean;
  /** Name shown to the other player online. */
  name: string;
  /** The player switched the debug buttons themselves (otherwise the default applies, even to settings saved earlier). */
  debugChosen?: boolean;
  /** The network panel is open in online matches (a tap on the ping badge toggles it). */
  netStats?: boolean;
  /** Send an anonymous diagnostics report after each match (on unless turned off). */
  telemetry: boolean;
  /** Battery saver: draw at most 60 frames a second (on 90/120 Hz screens). */
  fps60?: boolean;
  /** The one-time note about diagnostics was shown. */
  telemetryNoticed?: boolean;
}

const KEY = 'hba-settings-v1';
export const DEFAULTS: Settings = {
  target: 5, roundTime: 30, bot: 'normal', p1: 'sparrow', p2: 'bulldog', map: 'random', randomCars: true, debugButtons: false, name: '', telemetry: true,
  // The staging build: every diagnostic on (src/debug/staging.ts).
  ...(STAGING ? { debugButtons: true, netStats: true } : {}),
};

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // Older saves carried the old default (shown); keep the value only if the player chose it.
    if (!saved.debugChosen) delete saved.debugButtons;
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* ignore */ }
}
