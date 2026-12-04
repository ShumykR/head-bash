import { readFileSync } from 'node:fs';
// Checks /api/ice on a running room server: a seated player gets ICE servers, and TURN ones when
// the server has a Cloudflare TURN key (pass --want-turn; secrets can take a few seconds to spread).
//   node scripts/ice-check.mjs wss://… [--want-turn]
const base = (process.argv[2] ?? 'ws://localhost:8787').replace(/\/$/, '');
const wantTurn = process.argv.includes('--want-turn');
const PROTO = Number(/export const PROTO = (\d+)/.exec(readFileSync(new URL('../../src/net/protocol.ts', import.meta.url), 'utf8'))[1]);
const http = base.replace(/^ws(s?):/, 'http$1:');

async function servers() {
  const ws = new WebSocket(base + '/ws/new');
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.send(JSON.stringify({ t: 'hello', proto: PROTO, build: 'ice-check', name: 'Ice' }));
  const w = await new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('no welcome')), 5000);
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'welcome') { clearTimeout(timer); res(m); } };
  });
  const res = await fetch(http + '/api/ice', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ code: w.code, token: w.token }) });
  ws.close();
  if (!res.ok) throw new Error(`/api/ice answered ${res.status}`);
  return (await res.json()).iceServers ?? [];
}

const urls = (list) => list.flatMap((s) => [s.urls].flat());
let list = [];
for (let i = 0; i < (wantTurn ? 20 : 1); i++) {
  list = await servers();
  if (!wantTurn || urls(list).some((u) => u.startsWith('turn'))) break;
  await new Promise((r) => setTimeout(r, 3000));
}
console.log('ICE servers:', urls(list).join(' '));
if (!list.length) { console.error('no ICE servers'); process.exit(1); }
if (wantTurn && !urls(list).some((u) => u.startsWith('turn'))) { console.error('TURN key set, but /api/ice gave no TURN servers (wrong key id or token?)'); process.exit(1); }
console.log(wantTurn ? 'TURN OK' : 'ICE OK');
