/**
 * ICE servers for the players' direct (WebRTC) channel: Cloudflare's free STUN always, and
 * Cloudflare Realtime TURN (a relay for players behind strict NATs, e.g. mobile carriers) when the
 * Worker has a TURN key (secrets TURN_KEY_ID and TURN_KEY_API_TOKEN). Credentials are short-lived
 * and handed out only to players seated in a room (see room.ts).
 */

export interface IceServer { urls: string | string[]; username?: string; credential?: string }

export const STUN_ONLY: IceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];
/** How long TURN credentials stay valid (s), and how long a room reuses them (ms). */
const TTL_SEC = 4 * 3600;
const REUSE_MS = 3600 * 1000;

let cache: { at: number; servers: IceServer[] } | null = null;

export async function iceServers(
  env: { TURN_KEY_ID?: string; TURN_KEY_API_TOKEN?: string },
  now = Date.now(),
  doFetch: typeof fetch = fetch,
): Promise<IceServer[]> {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return STUN_ONLY;
  if (cache && now - cache.at < REUSE_MS) return cache.servers;
  try {
    const res = await doFetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: TTL_SEC }),
    });
    if (!res.ok) throw new Error(`TURN ${res.status}`);
    const body = (await res.json()) as { iceServers?: IceServer | IceServer[] };
    const list = Array.isArray(body.iceServers) ? body.iceServers : body.iceServers ? [body.iceServers] : [];
    // Port 53 (DNS) is blocked by browsers for TURN/STUN and only slows gathering down.
    const servers = list
      .map((s) => ({ ...s, urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u)) }))
      .filter((s) => s.urls.length);
    if (!servers.length) throw new Error('TURN: no servers');
    cache = { at: now, servers };
    return servers;
  } catch (e) {
    console.error('ice', String(e));
    return STUN_ONLY;
  }
}

/** For tests. */
export function resetIceCache() {
  cache = null;
}
