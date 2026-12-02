/**
 * Match telemetry: after every match (online, against the bot, two players on one device) the game
 * sends one anonymous report to the room server: the device, the rounds, the frame profile and,
 * online, the network log. On by default; the player can turn it off in the settings.
 *
 * Delivery: a finished report goes into a small queue in localStorage first, then is posted; it
 * leaves the queue once the server took it (or refused it as bad). Whatever could not be sent is
 * retried at the next start. Reports carry a random id, so one sent twice is stored once.
 */
import type { Game, GameEvent } from '../game/game';
import type { FrameProfiler } from './perf';
import {
  MAX_REPORT_SAMPLES, TELEMETRY_VERSION,
  type TelemetryDevice, type TelemetryEnd, type TelemetryEvent, type TelemetryMode, type TelemetryReport, type TelemetryRound,
} from './telemetry-schema';

const QUEUE_KEY = 'hba-telemetry-queue';
const INSTALL_KEY = 'hba-install-id';
/** Reports kept for a later try at most. */
const QUEUE_MAX = 5;
/** Errors and other events kept per match at most. */
const EVENTS_MAX = 30;
/** Matches shorter than this (seconds) are not worth a report. */
const MIN_SEC = 5;

interface Queued { url: string; body: string }

export interface MatchInfo {
  mode: TelemetryMode;
  /** The room server (ws:// or wss:// URL): the report goes there. */
  server: string;
  room?: string;
  slot?: number;
  rollback?: boolean;
}

interface NetSource {
  samples: unknown[];
  rollbacks?: number;
  mismatches?: number;
  delay?: number;
  transport?: string;
  directOpened?: number;
  directFailed?: number;
  directIn?: number;
  directFirst?: number;
}

export interface TelemetryDeps {
  build: string;
  perf: FrameProfiler;
  /** Whether the player allows sending (read at the end of each match). */
  enabled: () => boolean;
  tg?: { platform: string; version: string } | null;
  /** For tests: where reports go. */
  post?: (url: string, body: string) => Promise<number>;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
  /** Each send attempt: the HTTP status (0 = no network), for the staging log. */
  onSend?: (status: number, queued: number) => void;
}

/** The report endpoint of a room server (ws[s]://host → http[s]://host/api/telemetry). */
export function telemetryUrl(server: string): string {
  return server.replace(/^ws(s?):/, 'http$1:').replace(/\/+$/, '') + '/api/telemetry';
}

export class Telemetry {
  device: TelemetryDevice;
  private info: MatchInfo | null = null;
  private startedAt = 0;
  private rounds = new Map<number, TelemetryRound>();
  private events: TelemetryEvent[] = [];
  private net: NetSource | null = null;
  private game: Game | null = null;
  private sending: Promise<void> | null = null;
  private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null;
  private readonly now: () => number;

  constructor(private readonly deps: TelemetryDeps) {
    this.store = deps.storage !== undefined ? deps.storage : safeStorage();
    this.now = deps.now ?? Date.now;
    this.device = basicDevice(deps.tg ?? null);
  }

  /** At start-up: learn the device model where possible, and send what earlier runs left unsent. */
  async init() {
    await moreDevice(this.device);
    void this.flush();
  }

  get active() { return !!this.info; }
  /** The online room of the open report, if any. */
  get room() { return this.info?.room ?? null; }

  /** A match starts (any report still open is closed as aborted first). */
  begin(game: Game, info: MatchInfo) {
    if (this.info) this.finish('aborted');
    this.info = info;
    this.game = game;
    this.startedAt = this.now();
    this.rounds.clear();
    this.events = [];
    this.net = null;
    // The first round started inside Game's constructor, before anyone listened.
    if (game.map) this.roundEvent({ type: 'roundStart', round: game.match.round, map: game.map }, game);
  }

  /** The game shown changed (online: rollback fell back to the authoritative game). */
  setGame(game: Game, why: TelemetryEvent['kind'] = 'fallback') {
    this.game = game;
    this.event(why);
  }

  /** Online: the match's network log. */
  setNet(net: NetSource | null) {
    this.net = net;
  }

  /** Every game event (from the game on screen). Rounds are keyed by number, so a re-run (rollback) only overwrites. */
  roundEvent(e: GameEvent, game: Game) {
    if (!this.info) return;
    if (e.type === 'roundStart') {
      this.rounds.set(e.round, { round: e.round, map: e.map.id, cars: [game.cars[0]?.def.id ?? '', game.cars[1]?.def.id ?? ''] });
    } else if (e.type === 'suddenDeath') {
      const r = this.rounds.get(game.match.round);
      if (r) r.sudden = true;
    } else if (e.type === 'roundEnd') {
      // MatchState.record has already moved to the next round number.
      const r = this.rounds.get(game.match.round - 1) ?? this.rounds.get(game.match.round);
      if (r) {
        r.result = e.result;
        r.sec = Math.round(game.roundClock * 10) / 10;
      }
    }
  }

  event(kind: TelemetryEvent['kind'], extra: Partial<TelemetryEvent> = {}) {
    if (!this.info || this.events.length >= EVENTS_MAX) return;
    this.events.push({ t: Math.round((this.now() - this.startedAt) / 100) / 10, kind, ...extra });
  }

  error(msg: string) {
    this.event('error', { msg: msg.slice(0, 400) });
  }

  /**
   * The match is over: build the report, queue it and send it. `final` (page closing) only queues,
   * synchronously; the next start sends it.
   */
  finish(end: TelemetryEnd, result: { winner?: 0 | 1 | null; scores?: [number, number] } = {}, final = false) {
    const info = this.info;
    if (!info) return null;
    this.info = null;
    const sec = (this.now() - this.startedAt) / 1000;
    const game = this.game;
    this.game = null;
    if (!this.deps.enabled() || sec < MIN_SEC) return null;
    const perf = this.deps.perf.report();
    const rep: TelemetryReport = {
      v: TELEMETRY_VERSION,
      id: randomId(16),
      install: this.installId(),
      build: this.deps.build,
      at: this.now(),
      device: this.device,
      match: {
        mode: info.mode,
        ...(info.room ? { room: info.room } : {}),
        ...(info.slot !== undefined ? { slot: info.slot } : {}),
        start: this.startedAt,
        sec: Math.round(sec * 10) / 10,
        end,
        scores: result.scores ?? (game ? [game.match.scores[0], game.match.scores[1]] : undefined),
        winner: result.winner !== undefined ? result.winner : game?.match.winner ?? null,
        ...(info.rollback !== undefined ? { rollback: info.rollback } : {}),
        rounds: [...this.rounds.values()].sort((a, b) => a.round - b.round),
      },
      perf: { summary: perf.summary as unknown as Record<string, unknown>, samples: perf.samples.slice(-MAX_REPORT_SAMPLES) as unknown as Record<string, number>[] },
      events: this.events,
    };
    if (this.net) {
      rep.net = {
        samples: (this.net.samples as Record<string, unknown>[]).slice(-MAX_REPORT_SAMPLES),
        ...(this.net.rollbacks !== undefined ? { rollbacks: this.net.rollbacks } : {}),
        ...(this.net.mismatches !== undefined ? { mismatches: this.net.mismatches } : {}),
        ...(this.net.delay !== undefined ? { delay: this.net.delay } : {}),
        ...(this.net.transport !== undefined ? { transport: this.net.transport } : {}),
        ...(this.net.directOpened !== undefined ? { directOpened: this.net.directOpened, directFailed: this.net.directFailed, directIn: this.net.directIn, directFirst: this.net.directFirst } : {}),
      };
    }
    this.net = null;
    this.enqueue({ url: telemetryUrl(info.server), body: JSON.stringify(rep) });
    if (!final) void this.flush();
    return rep;
  }

  /** Send everything queued, oldest first; stop at the first network failure. (One run at a time: a second call waits for it.) */
  flush(): Promise<void> {
    if (!this.sending) this.sending = this.send().finally(() => (this.sending = null));
    return this.sending;
  }

  private async send() {
    {
      for (;;) {
        const q = this.queue();
        if (!q.length) return;
        let status = 0;
        try {
          status = await (this.deps.post ?? postReport)(q[0].url, q[0].body);
        } catch {
          status = 0;
        }
        this.deps.onSend?.(status, q.length);
        // Taken (2xx) or refused as bad (4xx except rate limiting): done with it. Otherwise later.
        if (!(status >= 200 && status < 300) && !(status >= 400 && status < 500 && status !== 429)) return;
        const rest = this.queue();
        const i = rest.findIndex((x) => x.body === q[0].body);
        if (i >= 0) rest.splice(i, 1);
        this.save(rest);
      }
    }
  }

  queue(): Queued[] {
    try {
      const q = JSON.parse(this.store?.getItem(QUEUE_KEY) ?? '[]');
      return Array.isArray(q) ? q : [];
    } catch {
      return [];
    }
  }

  private enqueue(item: Queued) {
    const q = this.queue();
    q.push(item);
    this.save(q.slice(-QUEUE_MAX));
  }

  private save(q: Queued[]) {
    // A full storage drops the oldest reports.
    for (let n = q.length; n >= 0; n--) {
      try {
        this.store?.setItem(QUEUE_KEY, JSON.stringify(q.slice(q.length - n)));
        return;
      } catch { /* too big: keep fewer */ }
    }
  }

  private installId(): string {
    try {
      let id = this.store?.getItem(INSTALL_KEY);
      if (!id) {
        id = randomId(12);
        this.store?.setItem(INSTALL_KEY, id);
      }
      return id;
    } catch {
      return 'none';
    }
  }
}

/** POST a report, gzip-compressed where the browser can. A "simple" request: no CORS preflight. */
async function postReport(url: string, body: string): Promise<number> {
  let data: BodyInit = body;
  if (typeof CompressionStream !== 'undefined') {
    try {
      data = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    } catch { /* send it plain */ }
  }
  const size = typeof data === 'string' ? data.length : (data as Blob).size;
  // keepalive (the request survives the page closing) allows 64 KB at most.
  const res = await fetch(url, { method: 'POST', body: data, headers: { 'content-type': 'text/plain' }, keepalive: size < 60000 });
  return res.status;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function randomId(n: number): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, n * 2);
}

// ---- the device ---------------------------------------------------------------------------------

/** What can be read at once. */
export function basicDevice(tg: { platform: string; version: string } | null): TelemetryDevice {
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  const ua: string = nav.userAgent ?? '';
  const d: TelemetryDevice = {
    ua,
    platform: platformOf(ua, nav.maxTouchPoints ?? 0),
    screen: typeof screen !== 'undefined' ? [screen.width, screen.height] : [0, 0],
    dpr: typeof devicePixelRatio !== 'undefined' ? Math.round(devicePixelRatio * 1000) / 1000 : 1,
  };
  if (nav.hardwareConcurrency) d.cores = nav.hardwareConcurrency;
  if (nav.deviceMemory) d.memGB = nav.deviceMemory;
  const fromUa = parseUa(ua);
  if (fromUa.model) d.model = fromUa.model;
  if (fromUa.os) d.os = fromUa.os;
  if (tg) d.tg = { platform: tg.platform, version: tg.version, ...(fromUa.tgPerf ? { perf: fromUa.tgPerf } : {}) };
  const gpu = gpuName();
  if (gpu) d.gpu = gpu;
  return d;
}

/** What needs asking (Chromium's Client Hints: the model the user agent no longer carries). */
async function moreDevice(d: TelemetryDevice) {
  try {
    const uad = (navigator as any).userAgentData;
    if (!uad?.getHighEntropyValues) return;
    const v = await uad.getHighEntropyValues(['model', 'platformVersion']);
    if (v.model && !d.model) d.model = String(v.model).slice(0, 60);
    if (v.platformVersion && !d.os) d.os = `${uad.platform ?? ''} ${v.platformVersion}`.trim();
  } catch { /* not allowed */ }
}

export function platformOf(ua: string, touchPoints = 0): string {
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  return 'desktop';
}

/**
 * Model, OS version and Telegram's performance class from a user agent, where they are there:
 * Telegram for Android: "Telegram-Android/11.4.2 (Samsung SM-A515F; Android 13; SDK 33; AVERAGE)";
 * older Android browsers: "Linux; Android 10; SM-A515F)" (newer ones say "K" instead of the model).
 */
export function parseUa(ua: string): { model?: string; os?: string; tgPerf?: string } {
  const tg = /Telegram-Android\/[\d.]+ \(([^;]+); Android ([^;]+); SDK \d+; (\w+)\)/.exec(ua);
  if (tg) return { model: tg[1].trim(), os: `Android ${tg[2].trim()}`, tgPerf: tg[3] };
  const and = /Android ([\d.]+)(?:; ([^;)]+))?/.exec(ua);
  if (and) {
    const model = and[2]?.trim().replace(/ Build\/.*$/, '');
    return { os: `Android ${and[1]}`, ...(model && model !== 'K' && !/^wv$/.test(model) ? { model } : {}) };
  }
  const ios = /(?:iPhone|CPU) OS ([\d_]+)/.exec(ua);
  if (ios) return { os: `iOS ${ios[1].replace(/_/g, '.')}` };
  return {};
}

function gpuName(): string | undefined {
  try {
    if (typeof document === 'undefined') return undefined;
    const gl = document.createElement('canvas').getContext('webgl') as WebGLRenderingContext | null;
    if (!gl) return undefined;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name ? String(name).slice(0, 120) : undefined;
  } catch {
    return undefined;
  }
}
