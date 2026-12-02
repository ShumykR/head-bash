/**
 * Durable Object holding the match telemetry (one instance, "telemetry", SQLite storage):
 *
 *   POST /api/telemetry                  → a game's report after a match (anonymous; see telemetry-core.ts)
 *   GET  /api/admin/reports?…            → summary rows (filters: since, until, platform, model, build, mode, end_reason, room, install; limit, offset)
 *   GET  /api/admin/reports/<id>         → one report as sent
 *   GET  /api/admin/stats?by=model&…     → aggregates per platform / model / build / gpu / …
 *   GET  /api/admin/desyncs?…            → online matches that desynced, with both players' reports
 *
 * Admin calls need `Authorization: Bearer <ADMIN_KEY>` (a Worker secret).
 */
import { DurableObject } from 'cloudflare:workers';
import { TelemetryCore, TelemetryError, sameKey } from './telemetry-core';
import type { Env } from './worker';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-allow-headers': 'content-type, authorization' };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });

export class Telemetry extends DurableObject<Env> {
  private core: TelemetryCore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.core = new TelemetryCore({ sql: ctx.storage.sql, now: () => Date.now() });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    try {
      if (path === '/api/telemetry') {
        if (req.method !== 'POST') return json({ error: { code: 'method', message: 'POST only' } }, 405);
        const len = Number(req.headers.get('content-length') ?? 0);
        if (len > 64 * 1024) throw new TelemetryError(413, 'too_large', 'Report too large');
        const body = new Uint8Array(await req.arrayBuffer());
        const res = await this.core.ingest(body, req.headers.get('cf-connecting-ip') ?? '');
        return json({ ok: true, ...res });
      }

      if (path.startsWith('/api/admin/')) {
        if (!this.env.ADMIN_KEY) return json({ error: { code: 'admin_disabled', message: 'ADMIN_KEY is not set on this server' } }, 503);
        const key = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
        if (!sameKey(key, this.env.ADMIN_KEY)) return json({ error: { code: 'unauthorized', message: 'Authorization: Bearer <ADMIN_KEY>' } }, 401);
        const q = url.searchParams;
        if (path === '/api/admin/reports') return json({ reports: this.core.list(q) });
        const one = /^\/api\/admin\/reports\/([0-9a-f]{8,64})$/.exec(path);
        if (one) {
          const r = this.core.get(one[1]);
          return r ? json(r) : json({ error: { code: 'not_found', message: 'No such report (or its raw copy expired)' } }, 404);
        }
        if (path === '/api/admin/stats') return json({ stats: this.core.stats(q) });
        if (path === '/api/admin/desyncs') return json({ desyncs: this.core.desyncs(q) });
      }
      return json({ error: { code: 'not_found', message: 'Not found' } }, 404);
    } catch (e) {
      if (e instanceof TelemetryError) return json({ error: { code: e.code, message: e.message } }, e.status);
      console.error('telemetry', e);
      return json({ error: { code: 'internal', message: 'Internal error' } }, 500);
    }
  }
}
