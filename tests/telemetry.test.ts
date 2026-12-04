import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { TelemetryCore, TelemetryError, parseTime, type Sql } from '../server/src/telemetry-core';
import { Telemetry, parseUa, platformOf, telemetryUrl } from '../src/debug/telemetry';
import { FrameProfiler } from '../src/debug/perf';
import { Game } from '../src/game/game';
import { CARS } from '../src/cars/defs';
import { MAPS } from '../src/maps/defs';
import type { TelemetryReport } from '../src/debug/telemetry-schema';

/** Durable Object SQL storage on node:sqlite. */
function memSql(): Sql {
  const db = new DatabaseSync(':memory:');
  return {
    exec(q, ...b) {
      const st = db.prepare(q);
      if (/^\s*SELECT/i.test(q)) return { toArray: () => st.all(...(b as any[])) as Record<string, unknown>[] };
      st.run(...(b as any[]));
      return { toArray: () => [] };
    },
  };
}

function report(over: Partial<TelemetryReport> = {}, match: Partial<TelemetryReport['match']> = {}): TelemetryReport {
  return {
    v: 1, id: Math.random().toString(16).slice(2, 14).padEnd(12, '0'), install: 'inst1', build: 'abc123', at: 1,
    device: { ua: 'x', platform: 'android', model: 'SM-A515F', screen: [915, 412], dpr: 2.6, tg: { platform: 'android', version: '8.0', perf: 'AVERAGE' } },
    match: { mode: 'online', room: 'ABCDE', slot: 0, start: 1, sec: 60, end: 'score', rounds: [{ round: 1, map: 'desert', cars: ['a', 'b'], sec: 20, result: 0 }], ...match },
    perf: { summary: { frames: 3600, p50: 17, p95: 25, p99: 40, avg: { sim: 2, simView: 1.5, resync: 0.1, view: 1, draw: 1, gap: 11 }, longTasks: 2 }, samples: [{ t: 1, fps: 58 }, { t: 2, fps: 60 }] },
    net: { samples: [{ rtt: 80, wait: 2 }, { rtt: 100, wait: 0 }], rollbacks: 12, mismatches: 0 },
    events: [{ t: 3, kind: 'error', msg: 'boom' }],
    ...over,
  };
}
const body = (r: unknown, gz = true) => new Uint8Array(gz ? gzipSync(JSON.stringify(r)) : new TextEncoder().encode(JSON.stringify(r)));

describe('telemetry server', () => {
  let now = Date.parse('2026-12-01T12:00:00Z');
  const core = () => new TelemetryCore({ sql: memSql(), now: () => now, rand: () => 1 });

  it('stores a gzipped or plain report once, with summary columns', async () => {
    const t = core();
    const r = report();
    expect(await t.ingest(body(r))).toEqual({ id: r.id, stored: true });
    expect(await t.ingest(body(r, false))).toEqual({ id: r.id, stored: false });
    const rows = t.list(new URLSearchParams());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: r.id, model: 'SM-A515F', tg_perf: 'AVERAGE', p95: 25, fps: 59, sim: 2, sim_view: 1.5, rtt: 90, wait_pct: 1, rollbacks: 12, errors: 1, desyncs: 0, rounds: 1 });
    expect(t.get(r.id)).toEqual(r);
  });

  it('refuses what is not a report, too big, or too frequent', async () => {
    const t = core();
    await expect(t.ingest(new TextEncoder().encode('nope'))).rejects.toMatchObject({ status: 400 });
    await expect(t.ingest(body({ ...report(), v: 99 }))).rejects.toMatchObject({ code: 'bad_report' });
    await expect(t.ingest(body(report({}, { mode: 'hack' as any })))).rejects.toMatchObject({ code: 'bad_report' });
    await expect(t.ingest(new Uint8Array(70 * 1024))).rejects.toMatchObject({ status: 413 });
    // A small gzip that unpacks to more than 1 MB.
    await expect(t.ingest(new Uint8Array(gzipSync(' '.repeat(2 * 1024 * 1024))))).rejects.toMatchObject({ status: 413 });
    for (let i = 0; i < 30; i++) await t.ingest(body(report()), '1.2.3.4');
    await expect(t.ingest(body(report()), '1.2.3.4')).rejects.toBeInstanceOf(TelemetryError);
    await t.ingest(body(report()), '5.6.7.8');
  });

  it('filters, groups and pairs desynced matches', async () => {
    const t = core();
    await t.ingest(body(report({ device: { ua: 'y', platform: 'ios', screen: [390, 844], dpr: 3 } })));
    now += 1000;
    const a = report({ events: [{ t: 9, kind: 'desync', k: 600, detail: { counters: 1, bodies: [1, 2] } }] }, { room: 'QWERT', end: 'desync', slot: 0 });
    const b = report({ events: [] }, { room: 'QWERT', end: 'desync', slot: 1 });
    await t.ingest(body(a));
    await t.ingest(body(b));
    expect(t.list(new URLSearchParams('platform=ios'))).toHaveLength(1);
    expect(t.list(new URLSearchParams('limit=1'))).toHaveLength(1);
    const stats = t.stats(new URLSearchParams('by=platform'));
    expect(stats.find((s) => s.key === 'android')).toMatchObject({ n: 2, installs: 1, desyncs: 2 });
    expect(() => t.stats(new URLSearchParams('by=raw'))).toThrow(TelemetryError);
    const d = t.desyncs(new URLSearchParams());
    expect(d).toHaveLength(1);
    expect((d[0].reports as unknown[]).length).toBe(2);
    expect(t.list(new URLSearchParams(`since=${now}`))).toHaveLength(2);
  });

  it('adds columns that a table made by an older version lacks', async () => {
    const sql = memSql();
    sql.exec('CREATE TABLE reports (id TEXT PRIMARY KEY, at INTEGER NOT NULL, build TEXT, raw TEXT)');
    const t = new TelemetryCore({ sql, now: () => now, rand: () => 1 });
    const r = report({ net: { samples: [], transport: 'p2p', directIn: 100, directFirst: 80 } });
    await t.ingest(body(r));
    expect(t.list(new URLSearchParams('transport=p2p'))[0]).toMatchObject({ id: r.id, transport: 'p2p', direct_pct: 80 });
  });

  it('forgets raw reports after 90 days and rows after a year', async () => {
    const t = core();
    const r = report();
    await t.ingest(body(r));
    now += 91 * 86400000;
    t.prune();
    expect(t.get(r.id)).toBeNull();
    expect(t.list(new URLSearchParams())).toHaveLength(1);
    now += 300 * 86400000;
    t.prune();
    expect(t.list(new URLSearchParams())).toHaveLength(0);
  });

  it('reads times as ms, ISO dates or "7d"', () => {
    const n = Date.parse('2026-12-08T00:00:00Z');
    expect(parseTime('7d', n)).toBe(Date.parse('2026-12-01T00:00:00Z'));
    expect(parseTime('2026-12-01', n)).toBe(Date.parse('2026-12-01'));
    expect(parseTime('123', n)).toBe(123);
    expect(parseTime(null, n)).toBeNull();
  });
});

describe('telemetry client', () => {
  function client(enabled = true) {
    let t = 1_000_000;
    const store = new Map<string, string>();
    const sent: { url: string; body: string }[] = [];
    let status = 200;
    const tel = new Telemetry({
      build: 'abc', perf: new FrameProfiler(() => t), enabled: () => enabled, tg: null,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
      post: async (url, body) => { if (status) sent.push({ url, body }); return status; },
      now: () => t,
    });
    return { tel, sent, advance: (ms: number) => (t += ms), setStatus: (s: number) => (status = s) };
  }
  const game = () => new Game({ cars: [CARS[0], CARS[1]], maps: [MAPS[0]], randomMaps: false, target: 1, roundTime: 30, seed: 5 });

  it('reports a played match with its rounds and sends it to the room server', async () => {
    const { tel, sent, advance } = client();
    const g = game();
    tel.begin(g, { mode: 'bot', server: 'wss://example.workers.dev' });
    g.on((e) => tel.roundEvent(e, g));
    for (let i = 0; i < 60 * 120 && !g.match.over; i++) {
      g.inputs[0] = 1;
      g.inputs[1] = -1;
      g.step();
    }
    advance(30000);
    tel.error('oops');
    const rep = tel.finish('score')!;
    await tel.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://example.workers.dev/api/telemetry');
    expect(JSON.parse(sent[0].body)).toEqual(rep);
    expect(rep.match).toMatchObject({ mode: 'bot', end: 'score', sec: 30 });
    expect(rep.match.rounds[0]).toMatchObject({ round: 1, map: MAPS[0].id, cars: [CARS[0].id, CARS[1].id] });
    expect(rep.match.rounds.some((r) => r.result !== undefined && r.sec! > 0)).toBe(true);
    expect(rep.events[0]).toMatchObject({ kind: 'error', msg: 'oops' });
    expect(tel.queue()).toEqual([]);
    expect(tel.active).toBe(false);
  });

  it('keeps reports the server did not take, and sends them later', async () => {
    const { tel, sent, advance, setStatus } = client();
    setStatus(503);
    for (let i = 0; i < 7; i++) {
      tel.begin(game(), { mode: 'pvp', server: 'ws://localhost:8787' });
      advance(10000);
      tel.finish('aborted');
      await tel.flush();
    }
    expect(tel.queue()).toHaveLength(5); // the oldest dropped
    setStatus(200);
    sent.length = 0;
    await tel.flush();
    expect(sent).toHaveLength(5);
    expect(sent[0].url).toBe('http://localhost:8787/api/telemetry');
    expect(tel.queue()).toEqual([]);
  });

  it('sends nothing when turned off or for a match of a few seconds', async () => {
    const off = client(false);
    off.tel.begin(game(), { mode: 'pvp', server: 'wss://x' });
    off.advance(60000);
    expect(off.tel.finish('score')).toBeNull();
    const short = client();
    short.tel.begin(game(), { mode: 'pvp', server: 'wss://x' });
    short.advance(2000);
    expect(short.tel.finish('aborted')).toBeNull();
    expect(off.tel.queue().length + short.tel.queue().length).toBe(0);
  });

  it('reads the device from user agents', () => {
    expect(parseUa('Mozilla/5.0 (Linux; Android 13; K) AppleWebKit/537.36 Telegram-Android/11.4.2 (Samsung SM-A515F; Android 13; SDK 33; AVERAGE)'))
      .toEqual({ model: 'Samsung SM-A515F', os: 'Android 13', tgPerf: 'AVERAGE' });
    expect(parseUa('Mozilla/5.0 (Linux; Android 13; K) AppleWebKit/537.36 Chrome/120 Mobile')).toEqual({ os: 'Android 13' });
    expect(parseUa('Mozilla/5.0 (Linux; Android 9; SM-J600F Build/PPR1) AppleWebKit')).toEqual({ os: 'Android 9', model: 'SM-J600F' });
    expect(parseUa('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)')).toEqual({ os: 'iOS 17.5' });
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios');
    expect(platformOf('Mozilla/5.0 (Windows NT 10.0)')).toBe('desktop');
    expect(telemetryUrl('wss://a.b.dev/')).toBe('https://a.b.dev/api/telemetry');
  });
});
