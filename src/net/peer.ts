/**
 * The direct channel between the two players of a match: a WebRTC data channel that is unordered
 * and never retransmits (a lost packet is simply superseded by the next one; see
 * Lockstep.sendDirect). It runs next to the room's WebSocket, which keeps relaying every input:
 * the direct channel only makes inputs arrive sooner, and when it cannot connect (strict NATs
 * without a TURN relay, old web views) nothing changes.
 *
 * Setup: player 0 makes the offer; the room passes the setup messages (`sig`) between the players.
 */
import type { DirectMsg } from './lockstep';
import type { SigData } from './protocol';

export type PeerState = 'connecting' | 'open' | 'closed';
/** How the channel runs: straight between the players, or through a TURN relay. */
export type PeerRoute = 'p2p' | 'turn';

/** Seconds to wait for the channel to open before giving up (the room's relay goes on). */
const OPEN_TIMEOUT_MS = 10000;
/** Don't queue more than this in the channel (it would only be stale input). */
const MAX_BUFFERED = 32 * 1024;

export function webrtcAvailable(): boolean {
  return typeof RTCPeerConnection !== 'undefined';
}

export interface PeerOptions {
  initiator: boolean;
  iceServers: RTCIceServer[];
  /** Send a setup message to the other player (through the room). */
  signal: (d: SigData) => void;
  onMessage: (m: DirectMsg) => void;
  onState?: (s: PeerState) => void;
}

export class PeerLink {
  state: PeerState = 'connecting';
  route: PeerRoute | null = null;
  /** Packets sent and received. */
  sent = 0;
  received = 0;
  private readonly pc: RTCPeerConnection;
  private dc: RTCDataChannel | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly o: PeerOptions) {
    this.pc = new RTCPeerConnection({ iceServers: o.iceServers });
    this.pc.onicecandidate = (e) => {
      if (e.candidate && e.candidate.candidate) o.signal({ ice: e.candidate.toJSON() as Extract<SigData, { ice: unknown }>['ice'] });
    };
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'failed' || s === 'closed') this.close();
    };
    this.pc.ondatachannel = (e) => this.useChannel(e.channel);
    this.timer = setTimeout(() => this.state === 'connecting' && this.close(), OPEN_TIMEOUT_MS);
    if (o.initiator) {
      this.useChannel(this.pc.createDataChannel('in', { ordered: false, maxRetransmits: 0 }));
      void this.offer();
    }
  }

  private async offer() {
    try {
      await this.pc.setLocalDescription(await this.pc.createOffer());
      const d = this.pc.localDescription!;
      this.o.signal({ sdp: { type: d.type as 'offer', sdp: d.sdp } });
    } catch {
      this.close();
    }
  }

  /** A setup message from the other player. */
  async handle(d: SigData) {
    if (this.state === 'closed') return;
    try {
      if ('sdp' in d) {
        await this.pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') {
          await this.pc.setLocalDescription(await this.pc.createAnswer());
          const a = this.pc.localDescription!;
          this.o.signal({ sdp: { type: a.type as 'answer', sdp: a.sdp } });
        }
        for (const c of this.pendingIce.splice(0)) await this.pc.addIceCandidate(c);
      } else if (this.pc.remoteDescription) {
        await this.pc.addIceCandidate(d.ice);
      } else this.pendingIce.push(d.ice);
    } catch {
      // A bad candidate is not fatal; a bad description is (the timeout closes it).
    }
  }

  private useChannel(dc: RTCDataChannel) {
    this.dc = dc;
    dc.onopen = () => {
      if (this.state !== 'connecting') return;
      this.state = 'open';
      if (this.timer) clearTimeout(this.timer);
      this.o.onState?.('open');
      void this.findRoute();
    };
    dc.onclose = () => this.close();
    dc.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data.length > 2000) return;
      let m: unknown;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!validDirect(m)) return;
      this.received++;
      this.o.onMessage(m);
    };
  }

  /** Whether the chosen connection goes through a TURN relay. */
  private async findRoute() {
    try {
      const stats = await this.pc.getStats();
      let pairId: string | undefined;
      stats.forEach((s: any) => {
        if (s.type === 'transport' && s.selectedCandidatePairId) pairId = s.selectedCandidatePairId;
      });
      let pair: any;
      stats.forEach((s: any) => {
        if (s.type === 'candidate-pair' && (s.id === pairId || (!pairId && s.nominated && s.state === 'succeeded'))) pair = s;
      });
      if (!pair) return void (this.route = 'p2p');
      const local = stats.get(pair.localCandidateId), remote = stats.get(pair.remoteCandidateId);
      this.route = local?.candidateType === 'relay' || remote?.candidateType === 'relay' ? 'turn' : 'p2p';
    } catch {
      this.route = 'p2p';
    }
  }

  /** Send a packet if the channel is open (and not backed up). */
  send(m: DirectMsg) {
    const dc = this.dc;
    if (this.state !== 'open' || !dc || dc.readyState !== 'open' || dc.bufferedAmount > MAX_BUFFERED) return;
    try {
      dc.send(JSON.stringify(m));
      this.sent++;
    } catch {
      /* closing */
    }
  }

  close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this.timer) clearTimeout(this.timer);
    try { this.dc?.close(); } catch { /* already */ }
    try { this.pc.close(); } catch { /* already */ }
    this.o.onState?.('closed');
  }
}

/** A direct packet from the other player has the right shape (they are not trusted blindly). */
export function validDirect(m: unknown): m is DirectMsg {
  if (!m || typeof m !== 'object') return false;
  const o = m as Record<string, unknown>;
  const int = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
  return int(o.k) && Number.isInteger(o.ack) && (o.ack as number) >= -1
    && (o.w === undefined || int(o.w)) && (o.a === undefined || Number.isInteger(o.a)) && (o.d === undefined || int(o.d))
    && (o.c === undefined || (Array.isArray(o.c) && o.c.length <= 64 && o.c.every((x) => Array.isArray(x) && x.length === 2 && int(x[0]) && int(x[1]) && (x[1] as number) < 8 && (x[0] as number) <= (o.k as number))));
}
