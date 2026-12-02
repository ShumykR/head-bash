import { describe, expect, it } from 'vitest';
import { validDirect } from '../src/net/peer';
import { parseClientMsg, validSig } from '../src/net/protocol';
import { iceServers, resetIceCache, STUN_ONLY } from '../server/src/ice';

describe('direct channel messages', () => {
  it('accepts well-formed direct packets only', () => {
    expect(validDirect({ k: 10, ack: -1 })).toBe(true);
    expect(validDirect({ k: 10, ack: 5, c: [[7, 1], [9, 0]], w: 12, a: -3, d: 2 })).toBe(true);
    expect(validDirect({ k: 10, ack: 5, c: [[11, 1]] })).toBe(false); // a change past k
    expect(validDirect({ k: 10, ack: 5, c: [[7, 9]] })).toBe(false); // not input bits
    expect(validDirect({ k: -1, ack: 0 })).toBe(false);
    expect(validDirect({ k: 1.5, ack: 0 })).toBe(false);
    expect(validDirect('x')).toBe(false);
  });

  it('lets long setup messages through, but nothing else that long', () => {
    const sdp = 'v=0\r\n' + 'a=x\r\n'.repeat(1500);
    expect(parseClientMsg(JSON.stringify({ t: 'sig', d: { sdp: { type: 'offer', sdp } } }))).not.toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: 'sig', d: { ice: { candidate: 'candidate:1 1 udp 1 1.2.3.4 5 typ host', sdpMid: '0', sdpMLineIndex: 0 } } }))).not.toBeNull();
    expect(validSig({ sdp: { type: 'pranswer', sdp: 'x' } })).toBe(false);
    expect(validSig({ ice: { candidate: 1 } })).toBe(false);
    expect(validSig({ sdp: { type: 'offer', sdp: 'x' }, extra: 1 })).toBe(false);
    expect(parseClientMsg(JSON.stringify({ t: 'pick', car: 'x', pad: 'y'.repeat(5000) }))).toBeNull();
  });
});

describe('ICE servers', () => {
  it('STUN only without a TURN key; TURN credentials (port 53 dropped) with one, cached', async () => {
    resetIceCache();
    expect(await iceServers({})).toEqual(STUN_ONLY);
    let calls = 0;
    const fake = (async () => {
      calls++;
      return new Response(JSON.stringify({ iceServers: [
        { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
        { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
      ] }));
    }) as unknown as typeof fetch;
    const env = { TURN_KEY_ID: 'id', TURN_KEY_API_TOKEN: 'tok' };
    const s = await iceServers(env, 1000, fake);
    expect(s).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
    ]);
    await iceServers(env, 2000, fake);
    expect(calls).toBe(1);
    resetIceCache();
    const failing = (async () => new Response('no', { status: 401 })) as unknown as typeof fetch;
    expect(await iceServers(env, 3000, failing)).toEqual(STUN_ONLY);
  });
});
