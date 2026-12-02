// A real browser plays a match against the bot, sends its telemetry report to a local room server,
// and the report is read back through the admin API.
//   npm run telemetry-e2e          (starts `wrangler dev` and Vite; ONLINE_SERVER=wss://… uses a deployed server, with ADMIN_KEY set)
import { chromium } from 'playwright';
import { SERVER, WEB, LOCAL_ADMIN_KEY, startServers, until } from './online-env.mjs';

const stop = await startServers();
const HTTP = SERVER.replace(/^ws/, 'http');
// A deployed server (ONLINE_SERVER) needs the real key; the local one has its own.
const KEY = process.env.ONLINE_SERVER ? process.env.ADMIN_KEY || process.env.HEADBASH_ADMIN_KEY : LOCAL_ADMIN_KEY;
const admin = (p) => fetch(`${HTTP}/api/admin/${p}`, { headers: { authorization: `Bearer ${KEY}` } }).then(async (r) => {
  if (!r.ok) throw new Error(`${p}: ${r.status} ${await r.text()}`);
  return r.json();
});
let failed = false;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${WEB}/?autostart=1&mode=bot&time=30&server=${encodeURIComponent(SERVER)}`);
  await page.waitForFunction(() => window.__ready && window.__telemetry?.active, null, { timeout: 30000 });
  await page.waitForTimeout(8000);
  const sent = await page.evaluate(async () => {
    const rep = window.__telemetry.finish('aborted');
    await window.__telemetry.flush();
    return { id: rep?.id, left: window.__telemetry.queue().length };
  });
  if (!sent.id) throw new Error('no report was made');
  if (sent.left) throw new Error(`the report stayed in the queue (${sent.left})`);
  let lastErr = null;
  const row = await until(async () => {
    try {
      const raw0 = await admin(`reports/${sent.id}`);
      return (await admin(`reports?install=${encodeURIComponent(raw0.install)}`)).reports.find((r) => r.id === sent.id);
    } catch (e) { lastErr = e; throw e; }
  }, 10000, 'report row').catch((e) => { throw new Error(`${e.message} (${lastErr?.message ?? 'not listed'})`); });
  console.log('row:', JSON.stringify({ platform: row.platform, gpu: row.gpu, mode: row.mode, end: row.end_reason, p50: row.p50, p95: row.p95, fps: row.fps, sim: row.sim, view: row.view, draw: row.draw, gap: row.gap }));
  const raw = await admin(`reports/${sent.id}`);
  if (row.mode !== 'bot' || row.end_reason !== 'aborted' || !(row.p95 > 0) || !(raw.perf.samples.length >= 5)) throw new Error('report incomplete');
  const stats = await admin('stats?by=platform&since=1h');
  console.log('stats:', JSON.stringify(stats.stats.map((s) => ({ key: s.key, n: s.n, p95: s.p95 }))));
  const unauth = await fetch(`${HTTP}/api/admin/stats`, { headers: { authorization: 'Bearer wrong' } });
  if (unauth.status !== 401) throw new Error(`wrong key answered ${unauth.status}`);
  if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
  console.log('OK: report sent, stored and read back');
} catch (e) {
  failed = true;
  console.error('FAIL:', e.message);
} finally {
  await browser.close();
  stop();
}
process.exit(failed ? 1 : 0);
