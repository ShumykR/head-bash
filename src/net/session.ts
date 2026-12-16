/**
 * One online session: the connection, the lobby state the room reports, and
 * the lockstep driver once a match starts. The host page (main.ts) supplies
 * how to create and show a Game and gets callbacks for everything else.
 */
import { Game } from '../game/game';
import type { GameConfig } from '../game/game';
import { CARS, CAR_BY_ID } from '../cars/defs';
import type { CarDef } from '../cars/types';
import { MAPS, MAP_BY_ID } from '../maps/defs';
import { NetClient } from './client';
import type { ClientOptions, ClientStatus } from './client';
import { Lockstep } from './lockstep';
import type { EndReason, MatchConfig, RejectReason, ServerMsg, StartMsg } from './protocol';
import { perf } from '../debug/perf';
import { PeerLink, webrtcAvailable, type PeerRoute, type PeerState } from './peer';
import type { SigData } from './protocol';

/** Game config for a start message: both clients must build exactly the same Game. */
export function gameConfigFor(start: StartMsg): GameConfig {
  const map = start.config.map === 'random' ? null : MAP_BY_ID[start.config.map];
  return {
    cars: [CAR_BY_ID[start.cars[0]] ?? CARS[0], CAR_BY_ID[start.cars[1]] ?? CARS[1]],
    maps: map ? [map] : MAPS,
    randomMaps: !map,
    randomCars: start.config.random.some(Boolean),
    randomPlayers: start.config.random,
    carPool: CARS,
    carPools: [0, 1].map((p) => {
      const ids = start.config.sets[p];
      const pool = ids?.map((id) => CAR_BY_ID[id]).filter((c): c is CarDef => !!c);
      return pool?.length ? pool : undefined;
    }) as GameConfig['carPools'],
    target: start.config.target,
    roundTime: start.config.roundTime,
    seed: start.seed,
  };
}

type ClientConfig = Partial<Omit<MatchConfig, 'random' | 'sets'>>;

export type LobbyState = Extract<ServerMsg, { t: 'lobby' }>;

export interface SessionHooks {
  /** Create the Game for a match and show it (the session drives its steps). */
  makeGame(cfg: GameConfig): Game;
  onLobby?(l: LobbyState): void;
  onStart?(game: Game, ls: Lockstep): void;
  onEnd?(winner: 0 | 1 | null, scores: [number, number] | null, reason: EndReason): void;
  /** The players' hashes differ at tick `k`: our per-body hashes there (if still kept), for the report. */
  onDesync?(k: number, detail: { counters: number; bodies: number[] } | null): void;
  onPeer?(state: 'left' | 'back', deadline?: number): void;
  onStatus?(s: ClientStatus): void;
  onReject?(r: RejectReason): void;
  /** Rollback replaced the shown game's objects: rebuild what is drawn for them. */
  onViewReset?(game: Game): void;
  /** Rollback stopped: show this (authoritative) game from now on. */
  onFallback?(game: Game): void;
  /** Rollback is correcting a wrong guess (see Lockstep.onCorrection). */
  onCorrection?(phase: 'before' | 'after'): void;
  /** The direct channel opened or closed. */
  onDirect?(state: PeerState, route: PeerRoute | null): void;
}

export class NetSession {
  readonly client: NetClient;
  lobby: LobbyState | null = null;
  ls: Lockstep | null = null;
  /** The game on screen (with rollback, not the one the players' hashes come from). */
  game: Game | null = null;
  /** Show a game that runs ahead on a guess for the other player's input (see Lockstep). */
  rollback = true;
  /** Hashes this client reported, by tick (debugging and the two-browser test). */
  readonly hashes = new Map<number, number>();
  /** Also send inputs straight to the other player over WebRTC (?nortc turns it off). */
  direct = webrtcAvailable();
  /** The direct channel of the current match, if any. */
  link: PeerLink | null = null;
  /** Direct channels opened and failed this session (diagnostics). */
  directOpened = 0;
  directFailed = 0;
  private linkGen = 0;
  /** Setup messages that came while the channel was being made. */
  private sigQueue: SigData[] = [];
  private ice: { at: number; servers: RTCIceServer[] } | null = null;

  constructor(opts: ClientOptions, private readonly hooks: SessionHooks) {
    this.client = new NetClient(opts);
    this.client.onMessage = (m) => this.handle(m);
    this.client.onStatus = (s) => hooks.onStatus?.(s);
    this.client.onReject = (r) => hooks.onReject?.(r);
  }

  get slot() { return this.client.slot; }
  get code() { return this.client.code; }

  /** Create a room (no code) or join one. */
  connect(code?: string) { this.client.connect(code); }
  pick(car: string) { this.client.send({ t: 'pick', car }); }
  /** My own random-car switch and set (null = every car). */
  cars(random: boolean, set: string[] | null) { this.client.send({ t: 'cars', random, set }); }
  config(c: ClientConfig) { this.client.send({ t: 'config', config: c }); }
  ready(r = true) { this.client.send({ t: 'ready', ready: r }); }
  leave() {
    this.closeLink();
    this.client.send({ t: 'leave' });
    this.client.close();
  }

  /** Drive the match one rendered frame with the local player's input bits. */
  frame(dt: number, bits: number) {
    if (!this.ls) return 0;
    if (typeof document !== 'undefined' && document.hidden) {
      this.ls.hidden();
      return 0;
    }
    return this.ls.frame(dt, bits);
  }

  private handle(m: ServerMsg) {
    switch (m.t) {
      case 'lobby':
        this.lobby = m;
        this.hooks.onLobby?.(m);
        break;
      case 'start':
        this.begin(m);
        if (this.slot === 0) void this.openLink(true);
        break;
      case 'resume':
        this.begin(m.start, m);
        if (this.slot === 0) void this.openLink(true);
        break;
      case 'sig':
        // Player 1 answers player 0's offer (a new offer replaces any older channel).
        if ('sdp' in m.d && m.d.sdp.type === 'offer' && this.slot === 1) void this.openLink(false, m.d);
        else if (this.link && this.link.state !== 'closed') void this.link.handle(m.d);
        else this.sigQueue.push(m.d);
        break;
      case 'in':
        this.ls?.receive(m.p, m.k, m.c, m.w, m.a, m.d);
        break;
      case 'peer':
        this.hooks.onPeer?.(m.state, m.deadline);
        // They are back (a reload): a fresh direct channel.
        if (m.state === 'back' && this.slot === 0 && this.ls) void this.openLink(true);
        break;
      case 'desync':
        this.hooks.onDesync?.(m.k, this.ls?.details.get(m.k) ?? null);
        break;
      case 'end':
        this.closeLink();
        this.ls = null;
        this.hooks.onEnd?.(m.winner, m.scores, m.reason);
        break;
      default:
        break;
    }
  }

  /** How inputs travel now: 'p2p' / 'turn' over the direct channel (plus the room), or 'ws' (the room only). */
  get transport(): 'ws' | PeerRoute {
    return this.link?.state === 'open' ? this.link.route ?? 'p2p' : 'ws';
  }

  /** ICE servers from the room server (STUN, and TURN when it has a key); reused for an hour. */
  private async iceServers(): Promise<RTCIceServer[]> {
    if (this.ice && Date.now() - this.ice.at < 3600000) return this.ice.servers;
    const fallback: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];
    try {
      const url = this.client.server.replace(/^ws(s?):/, 'http$1:').replace(/\/+$/, '') + '/api/ice';
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ code: this.code, token: this.client.seatToken }) });
      if (!res.ok) return fallback;
      const body = (await res.json()) as { iceServers?: RTCIceServer[] };
      const servers = Array.isArray(body.iceServers) && body.iceServers.length ? body.iceServers : fallback;
      this.ice = { at: Date.now(), servers };
      return servers;
    } catch {
      return fallback;
    }
  }

  /** Make a new direct channel (player 0 offers; player 1 answers `offer`). */
  private async openLink(initiator: boolean, offer?: SigData) {
    if (!this.direct) return;
    this.closeLink();
    const gen = this.linkGen;
    if (offer) this.sigQueue = [offer];
    const servers = await this.iceServers();
    if (gen !== this.linkGen || !this.ls) return;
    const link: PeerLink = new PeerLink({
      initiator,
      iceServers: servers,
      signal: (d) => this.client.send({ t: 'sig', d }),
      onMessage: (m) => this.ls?.receiveDirect(m),
      onState: (st) => {
        if (st === 'open') this.directOpened++;
        else if (link.received === 0) this.directFailed++;
        this.hooks.onDirect?.(st, link.route);
      },
    });
    this.link = link;
    for (const d of this.sigQueue.splice(0)) await link.handle(d);
  }

  private closeLink() {
    this.linkGen++;
    this.sigQueue = [];
    this.link?.close();
    this.link = null;
  }

  private begin(start: StartMsg, resume?: Extract<ServerMsg, { t: 'resume' }>) {
    const slot = this.client.slot;
    if (slot === null) return;
    // Both games from the very same config object (the rollback copy shares what never changes).
    const cfg = gameConfigFor(start);
    const game = this.hooks.makeGame(cfg);
    const auth = this.rollback ? new Game(cfg) : game;
    this.game = game;
    this.hashes.clear();
    const ls = new Lockstep(auth, slot, start.delay, (msg) => {
      if (msg.t === 'hash') this.hashes.set(msg.k, msg.h);
      this.client.send(msg);
    }, resume && { inputs: resume.inputs, confirmed: resume.confirmed }, this.rollback ? game : undefined);
    this.ls = ls;
    ls.prof = perf;
    if (this.direct) ls.sendDirect = (m) => this.link?.send(m);
    if (this.hooks.onCorrection) ls.onCorrection = (ph) => this.hooks.onCorrection!(ph);
    ls.onViewReset = () => this.hooks.onViewReset?.(game);
    ls.onFallback = (g) => {
      this.game = g;
      this.hooks.onFallback?.(g);
    };
    if (resume) ls.fastForward();
    this.hooks.onStart?.(this.game, ls);
  }
}
