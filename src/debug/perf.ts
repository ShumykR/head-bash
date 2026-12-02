/**
 * Frame profiler: where each frame's time goes, kept per match.
 *
 * Code that does work in a frame adds its time to a section (`perf.add('sim', ms)`); the frame loop
 * calls `perf.frame()` once per frame. Each second becomes a sample (average ms per frame for each
 * section, the frame length, the worst frame), and every frame length goes into a histogram for the
 * whole match, so percentiles need no list of all frames.
 *
 * Sections:
 * - `sim`     — the game simulation (offline: Game.frame; online: the authoritative game's ticks and hashes);
 * - `simView` — online with rollback: the shown game's ticks (guesses and re-runs);
 * - `resync`  — online with rollback: copying the authoritative state into the shown game;
 * - `view`    — the renderer updating sprites, particles and the HUD (GameView.render);
 * - `draw`    — Pixi drawing the scene (WebGL);
 * - the rest of the frame (`gap`) is the browser: compositing, garbage collection, other tabs, waiting for vsync.
 *
 * Measuring costs a few `performance.now()` calls per frame; nothing here touches the simulation.
 */

export const SECTIONS = ['sim', 'simView', 'resync', 'view', 'draw'] as const;
export type Section = (typeof SECTIONS)[number];

export interface PerfSample {
  /** Seconds since the match started. */
  t: number;
  /** Frames this second. */
  fps: number;
  /** Frame length: average and worst (ms). */
  frame: number;
  worst: number;
  /** Average ms per frame spent in each section. */
  sim: number;
  simView: number;
  resync: number;
  view: number;
  draw: number;
  /** Frame length not spent in any section (ms per frame). */
  gap: number;
  /** Longest stretch of our own work in one frame this second (ms). */
  workMax: number;
  /** Browser long tasks (> 50 ms) this second, where the browser reports them (Chromium). */
  longTasks?: number;
  /** JavaScript heap in use (MB), Chromium only. */
  heapMB?: number;
}

/** Coarse frame-length buckets for reports (upper edges, ms): < 8, < 17, < 25, < 34, < 50, < 100, 100+. */
export const HIST_EDGES = [8, 17, 25, 34, 50, 100] as const;
/** The fine histogram: one bucket per ms, the last one for everything longer. */
const FINE = 250;
/** Frames longer than this are a hidden tab or a suspended app, not a slow frame. */
const PAUSE_MS = 1000;
/** Samples kept: an hour. */
const MAX_SAMPLES = 3600;

export interface PerfSummary {
  frames: number;
  /** Frame length percentiles (ms, to the nearest ms). */
  p50: number;
  p95: number;
  p99: number;
  /** Frames per coarse bucket (see HIST_EDGES). */
  hist: number[];
  /** Average ms per frame for each section over the match. */
  avg: Record<Section | 'gap', number>;
  longTasks: number;
  /** Seconds the page was hidden or suspended (left out of everything above). */
  pausedSec: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export class FrameProfiler {
  readonly samples: PerfSample[] = [];
  /** Frame lengths: index = whole ms (the last bucket holds everything longer). */
  readonly fine = new Uint32Array(FINE + 1);
  private started: number;
  private last = 0;
  // This frame.
  private cur = zero();
  // This second.
  private sec = zero();
  private secT = 0;
  private secFrames = 0;
  private secWorst = 0;
  private secWorkMax = 0;
  private secLong = 0;
  // The match.
  private total = zero();
  private totalT = 0;
  private frames = 0;
  private longTotal = 0;
  private paused = 0;

  constructor(private readonly clock: () => number = defaultNow) {
    this.started = clock();
  }

  /** A new match: forget everything. */
  reset() {
    this.samples.length = 0;
    this.fine.fill(0);
    this.started = this.clock();
    this.last = 0;
    this.cur = zero();
    this.sec = zero();
    this.total = zero();
    this.secT = this.secFrames = this.secWorst = this.secWorkMax = this.secLong = 0;
    this.totalT = this.frames = this.longTotal = this.paused = 0;
  }

  /** Time spent in a section during the current frame (ms). */
  add(s: Section, ms: number) {
    this.cur[s] += ms;
  }

  /** Time a piece of work into a section. */
  time<T>(s: Section, fn: () => T): T {
    const t0 = this.clock();
    try {
      return fn();
    } finally {
      this.cur[s] += this.clock() - t0;
    }
  }

  /** A long task the browser reported (counted into the current second). */
  longTask() {
    this.secLong++;
    this.longTotal++;
  }

  /**
   * Once per frame, at its start: closes the previous frame (from the previous call to this one).
   * Returns that frame's length in ms (0 for the first one and after a pause).
   */
  frame(): number {
    const t = this.clock();
    const prev = this.last;
    this.last = t;
    const cur = this.cur;
    this.cur = zero();
    if (!prev) return 0;
    const ms = t - prev;
    if (ms > PAUSE_MS) {
      // A hidden tab or a suspended app: not a frame.
      this.paused += ms / 1000;
      return 0;
    }
    let work = 0;
    for (const s of SECTIONS) {
      work += cur[s];
      this.sec[s] += cur[s];
      this.total[s] += cur[s];
    }
    this.fine[Math.min(FINE, Math.floor(ms))]++;
    this.frames++;
    this.totalT += ms;
    this.secT += ms;
    this.secFrames++;
    if (ms > this.secWorst) this.secWorst = ms;
    if (work > this.secWorkMax) this.secWorkMax = work;
    if (this.secT >= 1000) this.closeSecond(t);
    return ms;
  }

  private closeSecond(t: number) {
    const n = this.secFrames, s = this.sec;
    const sample: PerfSample = {
      t: Math.round((t - this.started) / 100) / 10,
      fps: n,
      frame: r1(this.secT / n),
      worst: Math.round(this.secWorst),
      sim: r1(s.sim / n),
      simView: r1(s.simView / n),
      resync: r1(s.resync / n),
      view: r1(s.view / n),
      draw: r1(s.draw / n),
      gap: 0,
      workMax: r1(this.secWorkMax),
    };
    sample.gap = r1(Math.max(0, sample.frame - (s.sim + s.simView + s.resync + s.view + s.draw) / n));
    if (this.secLong) sample.longTasks = this.secLong;
    const mem = (globalThis as any).performance?.memory;
    if (mem?.usedJSHeapSize) sample.heapMB = Math.round(mem.usedJSHeapSize / 1048576);
    this.samples.push(sample);
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
    this.sec = zero();
    this.secT = this.secFrames = this.secWorst = this.secWorkMax = this.secLong = 0;
  }

  /** The latest full second, if any. */
  get latest(): PerfSample | undefined {
    return this.samples[this.samples.length - 1];
  }

  /** Frame length (ms) below which the given share of frames falls. */
  percentile(p: number): number {
    if (!this.frames) return 0;
    const want = Math.ceil(this.frames * p);
    let seen = 0;
    for (let i = 0; i <= FINE; i++) {
      seen += this.fine[i];
      if (seen >= want) return i + 1;
    }
    return FINE;
  }

  /** Frames per coarse bucket (HIST_EDGES). */
  hist(): number[] {
    const out = new Array(HIST_EDGES.length + 1).fill(0);
    for (let i = 0; i <= FINE; i++) {
      if (!this.fine[i]) continue;
      let b = HIST_EDGES.findIndex((e) => i < e);
      if (b < 0) b = HIST_EDGES.length;
      out[b] += this.fine[i];
    }
    return out;
  }

  summary(): PerfSummary {
    const n = Math.max(1, this.frames), tot = this.total;
    const avg = {} as Record<Section | 'gap', number>;
    let work = 0;
    for (const s of SECTIONS) {
      avg[s] = r1(tot[s] / n);
      work += tot[s];
    }
    avg.gap = r1(Math.max(0, (this.totalT - work) / n));
    return {
      frames: this.frames,
      p50: this.percentile(0.5),
      p95: this.percentile(0.95),
      p99: this.percentile(0.99),
      hist: this.hist(),
      avg,
      longTasks: this.longTotal,
      pausedSec: Math.round(this.paused),
    };
  }

  /** The match's profile as plain data (for logs and reports). */
  report() {
    return { summary: this.summary(), samples: this.samples };
  }
}

function zero(): Record<Section, number> {
  return { sim: 0, simView: 0, resync: 0, view: 0, draw: 0 };
}

function defaultNow() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** The game's one profiler. */
export const perf = new FrameProfiler();

/** Count browser long tasks where supported (Chromium). Call once at start-up. */
export function watchLongTasks(p: FrameProfiler = perf) {
  try {
    if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;
    new PerformanceObserver((list) => {
      for (let i = list.getEntries().length; i > 0; i--) p.longTask();
    }).observe({ type: 'longtask', buffered: false });
  } catch {
    /* not supported */
  }
}
