/**
 * Match telemetry on the server (docs/performance-plan.md §4): takes the reports games send after
 * each match, checks them, stores one row per report (summary columns + the raw JSON) in SQLite,
 * and answers the admin queries. Platform-free: the Durable Object (telemetry.ts) supplies the
 * SQL storage; tests use node:sqlite.
 */
import { TELEMETRY_VERSION, type TelemetryReport } from '../../src/debug/telemetry-schema';

/** The subset of Durable Object SQL storage used here. */
export interface Sql {
  exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[] };
}

/** Largest request body (compressed) and report (uncompressed) accepted. */
export const MAX_BODY = 64 * 1024;
export const MAX_REPORT = 1024 * 1024;
/** Reports per IP address per hour (the address itself is never stored). */
export const RATE_PER_HOUR = 30;
/** Raw reports are kept this long; summary rows longer. */
const RAW_DAYS = 90;
const ROW_DAYS = 365;
const DAY = 86400000;

const MODES = new Set(['online', 'pvp', 'bot']);
const ENDS = new Set(['score', 'forfeit', 'desync', 'aborted']);

/** Summary columns (besides id, at and raw), in table order. */
const COLUMNS = [
  'dev_at', 'build', 'install', 'platform', 'model', 'os', 'tg_platform', 'tg_perf', 'gpu', 'cores', 'mem_gb', 'dpr',
  'mode', 'room', 'slot', 'end_reason', 'rollback', 'rounds', 'sec', 'frames', 'p50', 'p95', 'p99', 'fps',
  'sim', 'sim_view', 'resync', 'view', 'draw', 'gap', 'long_tasks', 'rtt', 'wait_pct', 'rollbacks', 'mismatches', 'desyncs', 'errors',
  'transport', 'direct_pct',
] as const;
/** Text columns (the rest are numbers). */
const TEXT = new Set(['build', 'install', 'platform', 'model', 'os', 'tg_platform', 'tg_perf', 'gpu', 'mode', 'room', 'end_reason', 'transport']);
type Column = (typeof COLUMNS)[number];

/** Columns the admin stats can group by. */
const GROUPS = new Set(['platform', 'model', 'build', 'gpu', 'mode', 'tg_perf', 'tg_platform', 'os', 'end_reason', 'transport']);
/** Columns the admin list can filter on (exact match). */
const FILTERS = ['platform', 'model', 'build', 'mode', 'end_reason', 'room', 'install', 'tg_perf', 'transport'] as const;

export class TelemetryError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

/** Constant-time key comparison. */
export function sameKey(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Read a request body: at most MAX_BODY bytes, gunzipped when it is gzip (magic 1f 8b), at most MAX_REPORT. */
export async function readBody(bytes: Uint8Array): Promise<string> {
  if (bytes.length > MAX_BODY) throw new TelemetryError(413, 'too_large', 'Report too large');
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    if (bytes.length > MAX_REPORT) throw new TelemetryError(413, 'too_large', 'Report too large');
    return new TextDecoder().decode(bytes);
  }
  const stream = new Response(bytes.slice()).body!.pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_REPORT) throw new TelemetryError(413, 'too_large', 'Report too large');
      parts.push(value);
    }
  } catch (e) {
    if (e instanceof TelemetryError) throw e;
    throw new TelemetryError(400, 'bad_gzip', 'Could not decompress');
  }
  const all = new Uint8Array(size);
  let o = 0;
  for (const p of parts) {
    all.set(p, o);
    o += p.length;
  }
  return new TextDecoder().decode(all);
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Check a report's shape; throws TelemetryError(400) when it is not one. */
export function validate(x: unknown): TelemetryReport {
  const bad = (what: string) => new TelemetryError(400, 'bad_report', `Bad report: ${what}`);
  if (!isObj(x)) throw bad('not an object');
  if (x.v !== TELEMETRY_VERSION) throw bad('version');
  if (typeof x.id !== 'string' || !/^[0-9a-f]{8,64}$/.test(x.id)) throw bad('id');
  if (typeof x.install !== 'string' || x.install.length > 64) throw bad('install');
  if (typeof x.build !== 'string' || x.build.length > 64) throw bad('build');
  if (!isObj(x.device) || typeof x.device.ua !== 'string') throw bad('device');
  const m = x.match;
  if (!isObj(m) || !MODES.has(m.mode) || !ENDS.has(m.end) || !Array.isArray(m.rounds) || m.rounds.length > 200) throw bad('match');
  if (!isObj(x.perf) || !isObj(x.perf.summary) || !Array.isArray(x.perf.samples) || x.perf.samples.length > 4000) throw bad('perf');
  if (x.net !== undefined && (!isObj(x.net) || !Array.isArray(x.net.samples) || x.net.samples.length > 4000)) throw bad('net');
  if (!Array.isArray(x.events) || x.events.length > 100) throw bad('events');
  return x as unknown as TelemetryReport;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);

/** The summary columns of a report. */
export function summarize(r: TelemetryReport): Record<Column, string | number | null> {
  const d = r.device, m = r.match, ps = r.perf.summary as Record<string, any>;
  const pa = isObj(ps.avg) ? ps.avg : {};
  const net = (r.net?.samples ?? []) as Record<string, unknown>[];
  const ns = (k: string) => net.map((s) => num(s[k])).filter((v): v is number => v !== null);
  const fps = (r.perf.samples as Record<string, unknown>[]).map((s) => num(s.fps)).filter((v): v is number => v !== null);
  return {
    dev_at: num(r.at),
    build: str(r.build, 64),
    install: str(r.install, 64),
    platform: str(d.platform, 16),
    model: str(d.model, 60),
    os: str(d.os, 40),
    tg_platform: str(d.tg?.platform, 20),
    tg_perf: str(d.tg?.perf, 12),
    gpu: str(d.gpu, 120),
    cores: num(d.cores),
    mem_gb: num(d.memGB),
    dpr: num(d.dpr),
    mode: str(m.mode, 8),
    room: str(m.room, 8),
    slot: num(m.slot),
    end_reason: str(m.end, 10),
    rollback: m.rollback === undefined ? null : m.rollback ? 1 : 0,
    rounds: m.rounds.length,
    sec: num(m.sec),
    frames: num(ps.frames),
    p50: num(ps.p50),
    p95: num(ps.p95),
    p99: num(ps.p99),
    fps: round1(avg(fps)),
    sim: num(pa.sim),
    sim_view: num(pa.simView),
    resync: num(pa.resync),
    view: num(pa.view),
    draw: num(pa.draw),
    gap: num(pa.gap),
    long_tasks: num(ps.longTasks),
    rtt: round1(avg(ns('rtt'))),
    wait_pct: round1(avg(ns('wait'))),
    rollbacks: num(r.net?.rollbacks),
    mismatches: num(r.net?.mismatches),
    desyncs: r.events.filter((e) => e?.kind === 'desync').length || (m.end === 'desync' ? 1 : 0),
    errors: r.events.filter((e) => e?.kind === 'error').length,
    transport: str(r.net?.transport, 8),
    direct_pct: num(r.net?.directIn) && num(r.net?.directFirst) !== null ? Math.round((r.net!.directFirst! / r.net!.directIn!) * 100) : null,
  };
}

export interface TelemetryDeps {
  sql: Sql;
  now: () => number;
  rand?: () => number;
}

export class TelemetryCore {
  private readonly sql: Sql;
  private readonly rate = new Map<string, { n: number; until: number }>();

  constructor(private readonly deps: TelemetryDeps) {
    this.sql = deps.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      at INTEGER NOT NULL,
      ${COLUMNS.map((c) => `${c} ${TEXT.has(c) ? 'TEXT' : 'REAL'}`).join(',\n      ')},
      raw TEXT
    )`);
    // Columns added after the table was first made.
    let have: Set<string> | null = null;
    try {
      have = new Set(this.sql.exec('SELECT name FROM pragma_table_info(?)', 'reports').toArray().map((r) => String(r.name)));
    } catch { /* not allowed here: try each column */ }
    for (const c of COLUMNS) {
      if (have?.has(c)) continue;
      try {
        this.sql.exec(`ALTER TABLE reports ADD COLUMN ${c} ${TEXT.has(c) ? 'TEXT' : 'REAL'}`);
      } catch { /* already there */ }
    }
    this.sql.exec('CREATE INDEX IF NOT EXISTS reports_at ON reports(at)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS reports_room ON reports(room)');
  }

  /** One report per IP and hour at most RATE_PER_HOUR; throws 429 beyond. */
  limit(ip: string) {
    const now = this.deps.now();
    let r = this.rate.get(ip);
    if (!r || r.until <= now) {
      r = { n: 0, until: now + 3600000 };
      this.rate.set(ip, r);
      if (this.rate.size > 5000) for (const [k, v] of this.rate) if (v.until <= now) this.rate.delete(k);
    }
    if (++r.n > RATE_PER_HOUR) throw new TelemetryError(429, 'rate_limited', 'Too many reports');
  }

  /** Store a report (the body as received). Returns its id and whether it was new. */
  async ingest(body: Uint8Array, ip = ''): Promise<{ id: string; stored: boolean }> {
    if (ip) this.limit(ip);
    const text = await readBody(body);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new TelemetryError(400, 'bad_json', 'Not JSON');
    }
    const rep = validate(parsed);
    const cols = summarize(rep);
    const before = this.sql.exec('SELECT 1 FROM reports WHERE id = ?', rep.id).toArray().length;
    if (!before) {
      this.sql.exec(
        `INSERT OR IGNORE INTO reports (id, at, ${COLUMNS.join(', ')}, raw) VALUES (?, ?, ${COLUMNS.map(() => '?').join(', ')}, ?)`,
        rep.id, this.deps.now(), ...COLUMNS.map((c) => cols[c]), text,
      );
    }
    if ((this.deps.rand ?? Math.random)() < 0.02) this.prune();
    return { id: rep.id, stored: !before };
  }

  /** Drop raw reports after RAW_DAYS and rows after ROW_DAYS. */
  prune() {
    const now = this.deps.now();
    this.sql.exec('UPDATE reports SET raw = NULL WHERE at < ? AND raw IS NOT NULL', now - RAW_DAYS * DAY);
    this.sql.exec('DELETE FROM reports WHERE at < ?', now - ROW_DAYS * DAY);
  }

  // ---- admin -----------------------------------------------------------------------------------

  /** Summary rows, newest first. Filters: since/until (ms or ISO date), exact columns, limit/offset. */
  list(q: URLSearchParams): Record<string, unknown>[] {
    const { where, args } = this.where(q);
    const limit = clampInt(q.get('limit'), 100, 1, 1000);
    const offset = clampInt(q.get('offset'), 0, 0, 1e9);
    return this.sql.exec(`SELECT id, at, ${COLUMNS.join(', ')} FROM reports ${where} ORDER BY at DESC LIMIT ? OFFSET ?`, ...args, limit, offset).toArray();
  }

  /** One report as sent (null when unknown or its raw copy has expired). */
  get(id: string): unknown {
    const row = this.sql.exec('SELECT raw FROM reports WHERE id = ?', id).toArray()[0];
    return row?.raw ? JSON.parse(String(row.raw)) : null;
  }

  /** Aggregates grouped by a column (`by`, default platform), with the same filters as `list`. */
  stats(q: URLSearchParams): Record<string, unknown>[] {
    const by = q.get('by') ?? 'platform';
    if (!GROUPS.has(by)) throw new TelemetryError(400, 'bad_group', `by must be one of ${[...GROUPS].join(', ')}`);
    const { where, args } = this.where(q);
    return this.sql.exec(
      `SELECT ${by} AS key, COUNT(*) AS n, COUNT(DISTINCT install) AS installs,
        ROUND(AVG(p50), 1) AS p50, ROUND(AVG(p95), 1) AS p95, MAX(p95) AS p95_max, ROUND(AVG(p99), 1) AS p99,
        ROUND(AVG(fps), 1) AS fps, ROUND(AVG(sim), 2) AS sim, ROUND(AVG(sim_view), 2) AS sim_view, ROUND(AVG(resync), 2) AS resync,
        ROUND(AVG(view), 2) AS view, ROUND(AVG(draw), 2) AS draw, ROUND(AVG(gap), 2) AS gap,
        ROUND(AVG(rtt), 0) AS rtt, ROUND(AVG(wait_pct), 1) AS wait_pct, ROUND(AVG(rollbacks), 1) AS rollbacks,
        SUM(desyncs) AS desyncs, SUM(errors) AS errors, SUM(long_tasks) AS long_tasks, ROUND(AVG(direct_pct), 0) AS direct_pct
      FROM reports ${where} GROUP BY ${by} ORDER BY n DESC LIMIT 200`,
      ...args,
    ).toArray();
  }

  /** Online matches that ended in a desync, with both players' report ids where both arrived. */
  desyncs(q: URLSearchParams): Record<string, unknown>[] {
    const { where, args } = this.where(q, 'desyncs > 0 AND room IS NOT NULL');
    const rows = this.sql.exec(`SELECT DISTINCT room FROM reports ${where} ORDER BY at DESC LIMIT 100`, ...args).toArray();
    return rows.map((r) => ({
      room: r.room,
      reports: this.sql.exec('SELECT id, at, slot, build, platform, model, end_reason FROM reports WHERE room = ? ORDER BY at', r.room).toArray(),
    }));
  }

  private where(q: URLSearchParams, extra?: string) {
    const conds: string[] = extra ? [extra] : [];
    const args: unknown[] = [];
    const now = this.deps.now();
    const since = parseTime(q.get('since'), now), until = parseTime(q.get('until'), now);
    if (since !== null) { conds.push('at >= ?'); args.push(since); }
    if (until !== null) { conds.push('at < ?'); args.push(until); }
    for (const f of FILTERS) {
      const v = q.get(f);
      if (v !== null) { conds.push(`${f} = ?`); args.push(v); }
    }
    return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', args };
  }
}

function clampInt(v: string | null, def: number, lo: number, hi: number) {
  const n = v === null ? def : Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
}

/** ms since epoch, an ISO date, or a relative "7d" / "12h". */
export function parseTime(v: string | null, now = Date.now()): number | null {
  if (!v) return null;
  const rel = /^(\d+)([dh])$/.exec(v);
  if (rel) return now - Number(rel[1]) * (rel[2] === 'd' ? DAY : 3600000);
  if (/^\d+$/.test(v)) return Number(v);
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new TelemetryError(400, 'bad_time', `Bad time: ${v}`);
  return t;
}
