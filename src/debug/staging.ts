/**
 * The staging build's debug setup (https://head-bash-staging.headbash.workers.dev/, built by CI with
 * VITE_STAGING=1; `?staging` turns it on anywhere). Everything diagnostic is on by default:
 * debug buttons (🐞 📍 📝), the stats panel (also offline), the physics wireframe, a corner badge
 * with the build, a toolbar to switch each of them, and an on-screen event log (direct channel,
 * corrections, reconnects, desyncs, errors, telemetry) mirrored to the console.
 */

export const STAGING: boolean = (() => {
  try {
    if ((import.meta as any).env?.VITE_STAGING === '1') return true;
    return typeof location !== 'undefined' && new URLSearchParams(location.search).has('staging');
  } catch {
    return false;
  }
})();

const LOG_LINES = 10;

export interface StagingToggle {
  label: string;
  get: () => boolean;
  set: (on: boolean) => void;
}

export class StagingUI {
  private readonly log: HTMLDivElement;
  private readonly lines: string[] = [];
  private readonly t0 = performance.now();
  private logOn = true;

  constructor(root: HTMLElement, build: string, toggles: StagingToggle[]) {
    const bar = document.createElement('div');
    bar.className = 'stg-bar';
    const badge = document.createElement('span');
    badge.className = 'stg-badge';
    badge.textContent = `STAGING ${build}`;
    bar.appendChild(badge);
    const all: StagingToggle[] = [...toggles, { label: 'журнал', get: () => this.logOn, set: (on) => { this.logOn = on; this.log.style.display = on ? '' : 'none'; } }];
    for (const t of all) {
      const b = document.createElement('button');
      b.className = 'stg-btn';
      const paint = () => {
        b.textContent = t.label;
        b.classList.toggle('on', t.get());
      };
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        t.set(!t.get());
        paint();
      });
      paint();
      bar.appendChild(b);
    }
    root.appendChild(bar);
    this.log = document.createElement('div');
    this.log.className = 'stg-log';
    root.appendChild(this.log);
  }

  /** A line in the on-screen log (and the console). */
  say(msg: string) {
    const t = ((performance.now() - this.t0) / 1000).toFixed(1);
    this.lines.push(`${t} ${msg}`);
    if (this.lines.length > LOG_LINES) this.lines.shift();
    this.log.textContent = this.lines.join('\n');
    console.info(`[hb ${t}] ${msg}`);
  }
}
