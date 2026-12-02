/**
 * The match report each player's game sends after every match (docs/performance-plan.md §4).
 * Shared by the game (src/debug/telemetry.ts) and the server (server/src/telemetry-core.ts).
 *
 * Anonymous: no names, Telegram ids or IP addresses; `install` is a random id kept in localStorage.
 */

export const TELEMETRY_VERSION = 1;

export type TelemetryMode = 'online' | 'pvp' | 'bot';
/** How the match ended: online as the room said; offline `score` or `aborted` (left before the end). */
export type TelemetryEnd = 'score' | 'forfeit' | 'desync' | 'aborted';

export interface TelemetryDevice {
  ua: string;
  /** 'android' | 'ios' | 'desktop' */
  platform: string;
  /** Device model where it can be learned (Android: Client Hints or Telegram's user agent). */
  model?: string;
  /** OS version where known. */
  os?: string;
  /** Telegram Mini App: the client and, on Android, the performance class Telegram puts in its user agent. */
  tg?: { platform: string; version: string; perf?: string };
  cores?: number;
  memGB?: number;
  /** Screen in CSS pixels and the pixel ratio. */
  screen: [number, number];
  dpr: number;
  /** Screen refresh rate (Hz, measured). */
  hz?: number;
  /** WebGL renderer (GPU), where the browser tells it. */
  gpu?: string;
}

export interface TelemetryRound {
  round: number;
  map: string;
  cars: [string, string];
  /** Round length (seconds of match time) and result. */
  sec?: number;
  result?: 0 | 1 | 'draw';
  sudden?: boolean;
}

export interface TelemetryEvent {
  /** Seconds since the match started. */
  t: number;
  kind: 'error' | 'desync' | 'reconnect' | 'hidden' | 'fallback';
  msg?: string;
  /** desync: the tick and our per-body hashes there (the server pairs both players' reports by room). */
  k?: number;
  detail?: { counters: number; bodies: number[] };
}

export interface TelemetryReport {
  v: number;
  /** Random id of this report (resent reports are stored once). */
  id: string;
  /** Random id of this installation. */
  install: string;
  build: string;
  /** When the report was made (ms since epoch, the device's clock). */
  at: number;
  device: TelemetryDevice;
  match: {
    mode: TelemetryMode;
    room?: string;
    slot?: number;
    /** ms since epoch when the match started. */
    start: number;
    /** Real seconds the match lasted. */
    sec: number;
    end: TelemetryEnd;
    scores?: [number, number];
    winner?: 0 | 1 | null;
    rollback?: boolean;
    rounds: TelemetryRound[];
  };
  /** The frame profiler's report (src/debug/perf.ts): summary + per-second samples. */
  perf: { summary: Record<string, unknown>; samples: Record<string, number>[] };
  /** Online: the network log's per-second samples (src/net/netlog.ts) and counters. */
  net?: {
    samples: Record<string, unknown>[]; rollbacks?: number; mismatches?: number; delay?: number;
    /** Direct channel (WebRTC): how inputs travelled at the end ('ws' | 'p2p' | 'turn'), channels opened / failed, packets in / first. */
    transport?: string; directOpened?: number; directFailed?: number; directIn?: number; directFirst?: number;
  };
  events: TelemetryEvent[];
}

/** Most samples kept per report (one a second: ten minutes). Longer matches keep the latest. */
export const MAX_REPORT_SAMPLES = 600;
