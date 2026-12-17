import { Application, Container, Sprite, TilingSprite, Graphics, Text, Texture } from 'pixi.js';
import { Vec2 } from 'planck';
import { ART_PPM, CAR_PPM } from '../physics/constants';
import { randomPlayers, type Game, type GameEvent } from '../game/game';
import type { Car } from '../cars/car';
import type { CarDef, CarPalette, CarPoly, Gait, ProjectileKind } from '../cars/types';
import { carPalette, driverPalette, generateAmmoGrid, generateBackGrid, generateCarGrid, generateHeadGrid, generateGaitGrids, generatePoseGrids, generateLinkGrid, generateRiderGrid, generateWheelGrid, riderPalette, tone, wheelPalette } from '../cars/sprite';
import { FX_MAT, FX_PARAMS, boltPts, fxDir } from '../cars/fx';
import { generateClouds, generateLayer, generateSky, generateTerrain, THEMES } from '../maps/art';
import { Ambience, haloGrid } from './ambience';
import { BgLife } from './bglife';
import { LiquidView } from './liquid';
import type { MapDef } from '../maps/types';
import { PROP_PAL, crateGrid, hazardStripGrid, padGrid, plateGrid, sawGrid, spikesGrid, wallGrid } from '../maps/props';
import { SUDDEN_INFO } from '../maps/sudden';
import { BIGROCKET_LEN, DECOR_PAL, ballGrid, decorGrid, flailGrid, itemGrid, placedDecor, shotGrid } from '../maps/decor';
import { isPropDecor } from '../maps/arena';
import { ITEMS, PROJECTILES, abilityHint, abilityIcon } from '../game/abilities';
import { Cam, fitCamera, lerpCam } from './camera';
import { Particles } from './particles';
import { pixelText } from './pixeltext';
import { gridTexture, rgbaTexture, whiteTexture } from './textures';
import { hex, hueShift, toHex } from './color';
import type { InputManager } from '../input/input';
import { drawPhysicsDebug } from './debug';

/** How each kind of explosion looks: core and spark colours, smoke, debris, ring, extras. */
interface BlastLook { core: number[]; fire: number[]; ring: number; smoke?: number[]; debris?: number[]; sparkle?: boolean; mushroom?: boolean; flash?: number }
const SMOKE = [0x403a48, 0x5a5460, 0x2a2630];
const ROCKET: BlastLook = { core: [0xffffff, 0xfff0a0], fire: [0xffffff, 0xffd040, 0xff7020, 0xff4020], ring: 0xffd060, smoke: [0x5a5460, 0x6e6a74, 0x3a3640], debris: [0x8e96a6, 0x403a48, 0xff9020] };
const BLAST_LOOK: Record<string, BlastLook> = {
  bomb: { core: [0xffffff, 0xfff0a0], fire: [0xffffff, 0xffd040, 0xff7020], ring: 0xffd060, smoke: SMOKE, debris: [0x403a48, 0x6a5a48] },
  firework: { core: [0xffffff], fire: [0xff3a5a, 0xffd23f, 0x5ef0ff, 0xffffff, 0x8cff5a, 0xff7ad0], ring: 0xffd060, sparkle: true },
  missile: ROCKET, seeker: ROCKET, torpedo: ROCKET,
  bigrocket: { ...ROCKET, flash: 0.3 },
  tankshell: { core: [0xffffff, 0xfff0a0], fire: [0xffffff, 0xffd040, 0xff7020, 0xd84a20], ring: 0xffd060, smoke: [0x2a2630, 0x403a48, 0x5a5460], debris: [0x5a6a38, 0x403a48, 0x8e96a6, 0x6a5a48] },
  volley: { ...ROCKET, debris: undefined },
  atom: { core: [0xffffff, 0xeaffc0], fire: [0xffffff, 0xd8ff8a, 0x8cff5a, 0xffd040], ring: 0x8cff5a, smoke: [0x6a7a4a, 0x8a9a6a, 0x4a5a3a], mushroom: true, flash: 0.35 },
  plasma: { core: [0xffffff, 0xffd0f0], fire: [0xffffff, 0xff7ad0, 0xc07aff, 0x5ef0ff], ring: 0xff7ad0, flash: 0.1 },
  pumpkin: { core: [0xfff0a0], fire: [0xffd040, 0xff9020, 0xff7020], ring: 0xff9020, smoke: SMOKE, debris: [0xf08020, 0xc05a10, 0x3a8a2a, 0xfff0c0] },
  urn: { core: [0xfff0c0], fire: [0xffd040, 0xc8b090, 0xa89880], ring: 0xd8c8a8, smoke: [0xc8b090, 0xa89880, 0x8a7a68], debris: [0xa8683a, 0x7a4a2a, 0xf2be34] },
  fireball: { core: [0xffffff, 0xfff0a0], fire: [0xffd040, 0xff9020, 0xff5020, 0xffffff], ring: 0xff9020, smoke: [0x403a48, 0x5a5460] },
  ghostfire: { core: [0xffffff, 0xeaffc0], fire: [0x8cff5a, 0x2ad0a0, 0xd8ffe0, 0xffffff], ring: 0x8cff5a, sparkle: true },
  dragonshell: { core: [0xffffff, 0xfff0a0], fire: [0xffd23f, 0xff3a3a, 0xff9020, 0xffffff], ring: 0xff3a3a, smoke: [0x5a3a3a, 0x4a3a40], sparkle: true },
};

export const PLAYER_COLORS = ['#3ec1ff', '#ff5a6e'];
export const PLAYER_NAMES = ['P1', 'P2'];

/** Online play: which seat is this screen's player, and the other player's name (null: local play, P1/P2). */
let online: { me: 0 | 1; foe: string } | null = null;
export function setOnlineLabels(o: { me: 0 | 1; foe: string } | null) {
  online = o;
}
/** Label above a car. */
function markerText(p: number) {
  if (!online) return PLAYER_NAMES[p];
  return p === online.me ? 'ТИ' : online.foe.toUpperCase().slice(0, 10) || 'СУПЕРНИК';
}
const pointText = (p: number) => (!online ? `ОЧКО ${PLAYER_NAMES[p]}!` : p === online.me ? 'ТВОЄ ОЧКО!' : 'ОЧКО СУПЕРНИКА');
const winText = (p: number) => (!online ? `ПЕРЕМОГА ${PLAYER_NAMES[p]}!` : p === online.me ? 'ТИ ПЕРЕМІГ!' : 'СУПЕРНИК ПЕРЕМІГ');
const chargedText = (p: number) => (!online ? `здібність ${PLAYER_NAMES[p]} заряджена` : p === online.me ? 'твоя здібність заряджена' : 'здібність суперника заряджена');
/** Daytime arenas where a flock of birds crosses the sky now and then. */
const BIRD_THEMES = new Set(['meadow', 'sawmill', 'sky', 'beach', 'winter', 'desert', 'toys', 'chasm']);


const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Shots drawn rotated along their flight. */
const ALONG = new Set<string>(['laser', 'eyelaser', 'tentacle', 'zap', 'bullet', 'tracer', 'firework', 'missile', 'harpoon', 'cork', 'volley', 'bigrocket', 'popshell', 'tankshell', 'seeker', 'torpedo', 'railgun', 'hook', 'quill', 'bat', 'penguin', 'fist']);
/** A sagging rope (tow hook, tether). */
function fxRope(g: Graphics, x0: number, y0: number, x1: number, y1: number, color = 0x3a3028) {
  const n = 10;
  const sag = Math.max(0, 1.2 - Math.hypot(x1 - x0, y1 - y0) * 0.1);
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    pts.push(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag);
  }
  g.poly(pts, false).stroke({ color, width: color === 0x3a3028 ? 0.08 : 0.14 });
}
const shadeHex = (c: number, f: number) => (Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f);
const DUST: Record<string, number> = { meadow: 0xb08a5a, foundry: 0x8a8a96, sawmill: 0xc49a64, sky: 0xb08a5a, ice: 0xe8f6ff, neon: 0x7a5aa8, desert: 0xf0cc80, moon: 0xb4b2c0 };
const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

export function altPalette(p: CarPalette): CarPalette {
  const sh = (c: string) => '#' + toHex(hueShift(hex(c), 150)).toString(16).padStart(6, '0');
  return { ...p, body: sh(p.body), accent: sh(p.accent) };
}

const texCache = new Map<string, Texture>();
function cached(key: string, make: () => Texture): Texture {
  let t = texCache.get(key);
  if (!t) {
    t = make();
    texCache.set(key, t);
  }
  return t;
}

export function carTexture(def: CarDef, alt = false): { tex: Texture; ox: number; oy: number } {
  const grid = generateCarGrid(def, CAR_PPM, true);
  const pal = alt ? altPalette(def.palette) : def.palette;
  const tex = cached(`car:${def.id}:${alt}`, () => gridTexture(grid, carPalette(pal)));
  return { tex, ox: grid.ox, oy: grid.oy };
}

/** Convex hull of points (monotone chain), counter-clockwise. */
function hullOf(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

class CarView {
  readonly root = new Container();
  readonly body = new Container();
  readonly wheels: Sprite[] = [];
  readonly head: Sprite;
  readonly torso: Sprite;
  readonly flame: Sprite;
  /** Flickering lightning and pulsing light beams (car-local, inside the body). */
  readonly fxGfx = new Graphics();
  /** Colours of the car's effects: [base, light] per fx. */
  readonly fxCol: [number, number][];
  readonly marker: Sprite;
  /** The bodywork sprite (afterimages copy it). */
  readonly sprite: Sprite;
  /** Running gear drawn live: a track belt round the wheels (world space) or a hover cushion (car-local). */
  readonly gear = new Graphics();
  /** Belt colours: outline, rubber, rubber light, inner. */
  private readonly beltCol: [number, number, number, number] = [0x14121c, 0x3a3844, 0x5a5866, 0x16141c];
  /** The loaded round (a rocket on its rail): hidden while the shot recharges. */
  readonly ammo: Sprite | null = null;
  readonly flail: Sprite | null = null;
  readonly chain = new Graphics();
  /** Moving pieces, then their wheels (same order as Car.links / Car.linkWheels). */
  readonly links: Container[] = [];
  /** Limbs that swing as the car rolls, with their pivot and swing. */
  private readonly gaits: { sp: Sprite; g: Gait }[] = [];
  /** Frame-by-frame poses (a gallop): only the current one shows. */
  private readonly poses: { sp: Sprite; n: number; i: number }[] = [];
  /** A light cycle's wall of light: where its foot has been (world), newest last. */
  private readonly trail: { x: number; y: number; ux: number; uy: number; t: number }[] = [];
  readonly ribbon = new Graphics();
  private ribbonCol: [number, number] = [0x5ef0ff, 0xe8ffff];

  constructor(readonly car: Car, alt: boolean) {
    const def = car.def;
    const pal = alt ? altPalette(def.palette) : def.palette;
    const { tex, ox, oy } = carTexture(def, alt);
    const s = new Sprite(tex);
    s.anchor.set(ox / tex.width, oy / tex.height);
    s.scale.set(1 / CAR_PPM);
    this.sprite = s;

    const dpal = driverPalette(PLAYER_COLORS[car.player]);
    const hg = generateHeadGrid(def.head.r);
    this.head = new Sprite(cached(`head:${def.head.r}:${car.player}`, () => gridTexture(hg, dpal)));
    this.head.anchor.set(0.5);
    this.head.scale.set(1 / CAR_PPM);
    this.head.position.set(def.head.x, def.head.y);
    // The driver's small body: behind the bodywork in a seat, over the bike when astride one.
    const tg = generateRiderGrid(def);
    this.torso = new Sprite(cached(`rider:${def.id}:${car.player}`, () => gridTexture(tg, riderPalette(PLAYER_COLORS[car.player]))));
    this.torso.anchor.set(tg.ox / tg.w, tg.oy / tg.h);
    this.torso.scale.set(1 / CAR_PPM);
    this.torso.visible = true;
    const riderFront = !!def.rider?.front;

    this.flame = new Sprite(whiteTexture());
    this.flame.anchor.set(1, 0.5);
    this.flame.tint = 0xffa030;
    this.flame.visible = false;

    if (def.drive === 'hover') this.body.addChild(this.gear);
    const gaitOf = (polys: CarPoly[], key: string, into: Container, under: Container) => {
      for (const gp of generateGaitGrids(def, polys)) {
        const sp = new Sprite(cached(`gait:${key}:${gp.key}:${alt}`, () => gridTexture(gp.grid, carPalette(pal))));
        sp.anchor.set((gp.grid.ox + gp.gait.at[0] * CAR_PPM) / gp.grid.w, (gp.grid.oy + gp.gait.at[1] * CAR_PPM) / gp.grid.h);
        sp.scale.set(1 / CAR_PPM);
        sp.position.set(gp.gait.at[0], gp.gait.at[1]);
        into.addChildAt(sp, Math.max(0, into.getChildIndex(under)));
        this.gaits.push({ sp, g: gp.gait });
      }
      for (const pg of generatePoseGrids(def, polys)) {
        const sp = new Sprite(cached(`pose:${key}:${pg.n}:${pg.i}:${alt}`, () => gridTexture(pg.grid, carPalette(pal))));
        sp.anchor.set(pg.grid.ox / pg.grid.w, pg.grid.oy / pg.grid.h);
        sp.scale.set(1 / CAR_PPM);
        sp.visible = pg.i === 0;
        into.addChildAt(sp, Math.max(0, into.getChildIndex(under)));
        this.poses.push({ sp, n: pg.n, i: pg.i });
      }
    };
    // the seat back and the far side of a cockpit go behind the driver
    const bg = generateBackGrid(def);
    const back: Sprite[] = [];
    if (bg) {
      const bs = new Sprite(cached(`back:${def.id}:${alt}`, () => gridTexture(bg, carPalette(pal))));
      bs.anchor.set(bg.ox / bg.w, bg.oy / bg.h);
      bs.scale.set(1 / CAR_PPM);
      back.push(bs);
    }
    this.body.addChild(this.flame, ...back, ...(riderFront ? [] : [this.torso]), s, ...(riderFront ? [this.torso] : []));
    // swinging limbs go in just under the body sprite (they hang off it, behind its outline)
    gaitOf(def.body, def.id, this.body, s);
    const ag = generateAmmoGrid(def);
    if (ag) {
      this.ammo = new Sprite(cached(`ammo:${def.id}:${alt}`, () => gridTexture(ag, carPalette(pal))));
      this.ammo.anchor.set(ag.ox / ag.w, ag.oy / ag.h);
      this.ammo.scale.set(1 / CAR_PPM);
      this.body.addChild(this.ammo);
    }
    this.body.addChild(this.head, this.fxGfx);
    const cpal = carPalette(pal);
    this.fxCol = (def.fx ?? []).map((e) => { const m = e.mat ?? FX_MAT[e.kind]; return [toHex(cpal[tone(m, 2)]!), toHex(cpal[tone(m, 4)]!)]; });
    this.body.scale.x = car.facing;

    for (const wd of def.wheels) {
      const wg = generateWheelGrid(wd);
      const ws = new Sprite(cached(`wheel:${def.id}:${wd.r}:${wd.rim}:${alt}`, () => gridTexture(wg, wheelPalette(pal))));
      ws.anchor.set(0.5);
      ws.scale.set(1 / CAR_PPM);
      ws.visible = !wd.hidden;
      this.wheels.push(ws);
    }
    this.marker = new Sprite(pixelText(markerText(car.player), { size: 8, color: PLAYER_COLORS[car.player] }));
    this.marker.anchor.set(0.5, 1);
    this.marker.scale.set(1 / ART_PPM);
    const behind: Container[] = [], front: Container[] = [];
    (def.links ?? []).forEach((ld, i) => {
      const lg = generateLinkGrid(def, i, CAR_PPM, true);
      const ls = new Sprite(cached(`link:${def.id}:${i}:${alt}`, () => gridTexture(lg, carPalette(pal))));
      ls.anchor.set(lg.ox / lg.w, lg.oy / lg.h);
      ls.scale.set(1 / CAR_PPM);
      const box = new Container();
      box.addChild(ls);
      gaitOf(ld.polys, `${def.id}:${i}`, box, ls);
      box.scale.x = car.facing;
      if (def.headOn === i) { box.addChildAt(this.torso, 0); box.addChild(this.head); }
      this.links.push(box);
      (ld.behind ? behind : front).push(box);
    });
    for (const lw of car.linkWheels) {
      const wg = generateWheelGrid(lw.def);
      const ws = new Sprite(cached(`wheel:${def.id}:${lw.def.r}:${lw.def.rim}:${alt}`, () => gridTexture(wg, wheelPalette(pal))));
      ws.anchor.set(0.5);
      ws.scale.set(1 / CAR_PPM);
      ws.visible = !lw.def.hidden;
      this.links.push(ws);
      front.push(ws);
    }
    if (def.belt) {
      const cp = carPalette(pal), m = def.belt.mat;
      this.beltCol = [0x14121c, toHex(cp[tone(m, 1)]!), toHex(cp[tone(m, 3)]!), 0x16141c];
    }
    if (def.ribbon) {
      const cp = carPalette(pal);
      this.ribbonCol = [toHex(cp[tone(def.ribbon.mat, 2)]!), toHex(cp[tone(def.ribbon.mat, 4)]!)];
      this.root.addChild(this.ribbon);
    }
    this.root.addChild(this.chain, ...behind, this.body, ...(def.belt ? [this.gear] : []), ...this.wheels, ...front, this.marker);
    if (def.flail) {
      const fl = def.flail;
      this.flail = new Sprite(cached(`flail:${fl.look}:${fl.r}`, () => gridTexture(flailGrid(fl.look, fl.r, CAR_PPM), DECOR_PAL)));
      this.flail.anchor.set(0.5);
      this.flail.scale.set(1 / CAR_PPM);
      this.root.addChild(this.flail);
    }
  }

  // ---- online correction smoothing --------------------------------------------------------
  // After a wrong guess the shown game jumps to the right state. Instead of showing the jump, the
  // difference (where each body was drawn minus where it is now, at the same tick) is kept as an
  // offset that fades out over ~0.1 s. Drawing only: the simulation is untouched.
  /** Per body (chassis, wheels, then links and link wheels): x, y, angle. */
  private snap: number[] = [];
  private snapOk = false;
  private off: number[] = [];
  private offOn = false;

  /** All the car's bodies in drawing order (body, wheels, links, link wheels). */
  private bodyAt(i: number) {
    const c = this.car, nb = c.bodies.length, nl = c.links.length;
    return i < nb ? c.bodies[i] : i < nb + nl ? c.links[i - nb] : c.linkWheels[i - nb - nl]?.body;
  }
  private get bodyCount() {
    const c = this.car;
    return c.bodies.length + c.links.length + c.linkWheels.length;
  }

  /** Before a correction: where the bodies are now (the guess). */
  correctionBefore() {
    const n = this.bodyCount;
    this.snap.length = n * 3;
    for (let i = 0; i < n; i++) {
      const b = this.bodyAt(i)!, p = b.getPosition();
      this.snap[i * 3] = p.x;
      this.snap[i * 3 + 1] = p.y;
      this.snap[i * 3 + 2] = b.getAngle();
    }
    this.snapOk = n > 0;
  }

  /** After it: the difference becomes an offset that fades out. A big jump (a teleport, a portal) is shown as it is. */
  correctionAfter() {
    if (!this.snapOk) return;
    this.snapOk = false;
    const n = this.bodyCount;
    if (this.snap.length !== n * 3) return;
    if (this.off.length !== n * 3) this.off = new Array(n * 3).fill(0);
    const d: number[] = [];
    for (let i = 0; i < n; i++) {
      const b = this.bodyAt(i)!, p = b.getPosition();
      const dx = this.snap[i * 3] - p.x + this.off[i * 3], dy = this.snap[i * 3 + 1] - p.y + this.off[i * 3 + 1];
      if (dx * dx + dy * dy > CORRECTION_MAX * CORRECTION_MAX) {
        this.off.fill(0);
        this.offOn = false;
        return;
      }
      d.push(dx, dy, wrapAngle(this.snap[i * 3 + 2] - b.getAngle() + this.off[i * 3 + 2]));
    }
    for (let i = 0; i < d.length; i++) this.off[i] = d[i];
    this.offOn = true;
  }

  /** Let the offset fade (per rendered frame). */
  private fadeCorrection(dt: number) {
    if (!this.offOn) return;
    const k = Math.exp(-dt / CORRECTION_TAU);
    let left = 0;
    for (let i = 0; i < this.off.length; i++) {
      this.off[i] *= k;
      left = Math.max(left, Math.abs(this.off[i]));
    }
    if (left < 1e-3) {
      this.off.fill(0);
      this.offOn = false;
    }
  }

  sync(alpha: number, time: number, dt = 0) {
    const c = this.car;
    const bodies = c.bodies;
    this.fadeCorrection(dt);
    const off = this.offOn && this.off.length === this.bodyCount * 3 ? this.off : null;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const p = c.prev[i] ?? { x: b.getPosition().x, y: b.getPosition().y, a: b.getAngle() };
      const cur = b.getPosition();
      let x = lerp(p.x, cur.x, alpha), y = lerp(p.y, cur.y, alpha), a = lerpAngle(p.a, b.getAngle(), alpha);
      if (off) {
        x += off[i * 3];
        y += off[i * 3 + 1];
        a += off[i * 3 + 2];
      }
      const target = i === 0 ? this.body : this.wheels[i - 1];
      target.position.set(x, y);
      target.rotation = a;
    }
    if (this.links.length) {
      const nl = c.links.length, n = nl + c.linkWheels.length, nb = bodies.length;
      for (let i = 0; i < n; i++) {
        const b = i < nl ? c.links[i] : c.linkWheels[i - nl].body, cur = b.getPosition();
        const p = c.prevExtra[i] ?? { x: cur.x, y: cur.y, a: b.getAngle() };
        const j = (nb + i) * 3;
        this.links[i].position.set(lerp(p.x, cur.x, alpha) + (off ? off[j] : 0), lerp(p.y, cur.y, alpha) + (off ? off[j + 1] : 0));
        this.links[i].rotation = lerpAngle(p.a, b.getAngle(), alpha) + (off ? off[j + 2] : 0);
      }
    }
    if (this.flail && c.flail) {
      const fp = c.flail.getPosition();
      this.flail.position.set(fp.x, fp.y);
      this.flail.rotation = c.flail.getAngle();
      const fl = c.def.flail!;
      const a = (fl.on !== undefined ? c.links[fl.on] : c.chassis).getWorldPoint(new Vec2(fl.at[0] * c.facing, fl.at[1]));
      const ch = this.chain.clear();
      const n = Math.max(3, Math.round(Vec2.distance(a, fp) / 0.22));
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        ch.rect(a.x + (fp.x - a.x) * k - 0.06, a.y + (fp.y - a.y) * k - 0.06, 0.12, 0.12).fill({ color: i % 2 ? 0x5a5e6c : 0x9aa0ae });
      }
    }
    if (this.ammo) this.ammo.visible = c.abilityCd <= 0;
    if (this.poses.length) {
      const w0 = c.wheels[0], travel = w0 ? w0.getAngle() * c.def.wheels[0].r * c.facing : 0;
      const cyc = travel / (c.def.stride ?? 1.2);
      for (const p of this.poses) p.sp.visible = (((Math.floor(cyc * p.n) % p.n) + p.n) % p.n) === p.i;
    }
    if (c.def.ribbon) this.drawRibbon(time);
    if (this.gaits.length) {
      // legs step with the distance rolled: still when the car stands, quicker the faster it goes
      const w0 = c.wheels[0], travel = w0 ? w0.getAngle() * c.def.wheels[0].r * c.facing : 0;
      const cyc = travel / (c.def.stride ?? 1.2);
      for (const { sp, g } of this.gaits) sp.rotation = g.spin ? travel / g.spin : ((g.amp * Math.PI) / 180) * Math.sin(2 * Math.PI * (cyc + (g.phase ?? 0)));
    }
    // Ghost mode flickers, invisibility nearly hides; frozen / zapped cars get a tint.
    this.root.alpha = c.invisT > 0 ? (c.invisT < 0.4 ? 0.5 : 0.06 + 0.04 * Math.sin(time * 9)) : c.phaseT > 0 ? 0.35 + 0.15 * Math.sin(time * 30) : 1;
    const tint = c.stunT > 0 ? (c.stunLook === 'zap' ? (Math.sin(time * 40) > 0 ? 0xfff6a0 : 0xffffff) : c.stunLook === 'web' ? 0xdadada : 0xa8e4ff)
      : c.stasisT > 0 ? 0x90c8ff
      : c.heavyT > 0 || c.shellT > 0 ? 0x9a9aa8
      : c.reflectT > 0 ? (Math.sin(time * 16) > 0 ? 0xd8f4ff : 0xffffff)
      : c.slowT > 0 ? 0x8a7aa0
      : c.confuseT > 0 ? (Math.sin(time * 10) > 0 ? 0xe0b0ff : 0xffffff)
      : c.bounceT > 0 ? (Math.sin(time * 12) > 0 ? 0xa8ffa0 : 0xe0ffd8)
      : c.lowGravT > 0 ? 0xdce4ff
      : c.slideT > 0 ? 0xd8f4ff
      : 0xffffff;
    this.body.tint = tint;
    const puff = c.puffT > 0 ? 1 + 0.25 * Math.sin(Math.min(1, (0.9 - c.puffT) / 0.25) * Math.PI * 0.5) : 1;
    // rubber body: it wobbles like jelly while it bounces
    const jig = c.bounceT > 0 ? 0.07 * Math.sin(time * 22) : 0;
    // heavy: the bodywork settles a little, as if pressed into its springs
    const sq = c.heavyT > 0 ? 0.035 : 0;
    this.body.scale.set(c.facing * puff * (1 + jig + sq), puff * (1 - jig - sq));
    const alive = c.alive;
    this.head.visible = alive;
    this.torso.visible = alive;
    this.marker.visible = alive && c.invisT <= 0;
    this.marker.position.set(this.body.x, this.body.y - 2.1 + Math.sin(time * 4) * 0.08);
    const def = c.def;
    if (c.boosting) {
      const b = def.body.find((p) => p.mat === 'rocket');
      const minX = b ? Math.min(...b.pts.map((q) => q[0])) : -1.5;
      const midY = b ? b.pts.reduce((s, q) => s + q[1], 0) / b.pts.length : 0;
      this.flame.visible = true;
      this.flame.position.set(minX, midY);
      this.flame.width = 0.5 + Math.random() * 0.5;
      this.flame.height = 0.22 + Math.random() * 0.08;
      this.flame.tint = Math.random() > 0.5 ? 0xffd040 : 0xff7020;
    } else this.flame.visible = false;
    this.drawFx(time);
    this.drawGear(time);
  }

  /**
   * A light cycle's wall of light: the foot of the ribbon is traced behind the bike as it goes and
   * drawn as a glowing band up the car's own "up" at each point, its bright top edge fading out.
   */
  private drawRibbon(time: number) {
    const rb = this.car.def.ribbon!, c = this.car, g = this.ribbon.clear();
    const a = this.body.rotation, fc = c.facing;
    const ux = Math.sin(a), uy = -Math.cos(a);
    const x = this.body.x + Math.cos(a) * rb.at[0] * fc - Math.sin(a) * rb.at[1], y = this.body.y + Math.sin(a) * rb.at[0] * fc + Math.cos(a) * rb.at[1];
    const tr = this.trail, last = tr[tr.length - 1];
    if (c.alive && c.invisT <= 0 && (!last || Math.hypot(x - last.x, y - last.y) > 0.08)) {
      // a big jump (a respawn, a portal) starts a new wall instead of drawing one across the arena
      if (last && Math.hypot(x - last.x, y - last.y) > 3) tr.length = 0;
      tr.push({ x, y, ux, uy, t: time });
    }
    while (tr.length && time - tr[0].t > rb.life) tr.shift();
    if (tr.length < 2) return;
    const [col, hi] = this.ribbonCol;
    for (let i = 1; i < tr.length; i++) {
      const p = tr[i - 1], q = tr[i];
      const k = 1 - (time - q.t) / rb.life;
      if (k <= 0) continue;
      const pts = [p.x, p.y, q.x, q.y, q.x + q.ux * rb.h, q.y + q.uy * rb.h, p.x + p.ux * rb.h, p.y + p.uy * rb.h];
      g.poly(pts).fill({ color: col, alpha: 0.45 * k });
      g.moveTo(p.x + p.ux * rb.h, p.y + p.uy * rb.h).lineTo(q.x + q.ux * rb.h, q.y + q.uy * rb.h).stroke({ width: 0.07, color: hi, alpha: k });
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.04, color: hi, alpha: 0.7 * k });
    }
  }

  /**
   * The track belt hugs the road wheels where the suspension has them, its lugs running round as
   * the wheels turn; a hover car's air cushion glows and breathes under the hull.
   */
  private drawGear(time: number) {
    const def = this.car.def;
    if (def.belt) {
      const g = this.gear.clear();
      if (!this.car.alive && this.root.alpha === 0) return;
      const id = def.belt.idlers;
      // car-local → world, following the hull
      const bx = this.body.x, by = this.body.y, ca = Math.cos(this.body.rotation), sa = Math.sin(this.body.rotation), fc = this.car.facing;
      const W = (x: number, y: number): [number, number] => [bx + ca * x * fc - sa * y, by + sa * x * fc + ca * y];
      const ws = id
        ? [id.x0, id.x1].map((x) => { const [wx, wy] = W(x, id.y); return { x: wx, y: wy, r: id.r - def.belt!.grow }; })
        : def.wheels.map((w, i) => ({ x: this.wheels[i].x, y: this.wheels[i].y, r: w.r }));
      const ring = (d: number) => hullOf(ws.flatMap((w) => Array.from({ length: 18 }, (_, k) => [w.x + Math.cos((k / 18) * Math.PI * 2) * (w.r + d), w.y + Math.sin((k / 18) * Math.PI * 2) * (w.r + d)] as [number, number])));
      const gw = def.belt.grow;
      const [ol, base, light, inner] = this.beltCol;
      g.poly(ring(gw + 0.055).flat()).fill({ color: ol });
      g.poly(ring(gw).flat()).fill({ color: base });
      g.poly(ring(Math.max(0.01, gw - 0.08)).flat()).fill({ color: inner });
      // the lugs run round the belt with the wheels
      const outer = ring(gw), w0 = this.car.wheels[0];
      const travel = w0 ? w0.getAngle() * def.wheels[0].r * this.car.facing : 0;
      // bogie wheels turning inside the belt (its own idlers, or road wheels the skin hides)
      const bogies: [number, number, number][] = id
        ? Array.from({ length: id.bogies }, (_, k) => [...W(id.x0 + ((id.x1 - id.x0) * k) / Math.max(1, id.bogies - 1), id.y), Math.max(0.08, id.r - gw - 0.1)] as [number, number, number])
        : def.wheels.flatMap((w, i) => (w.hidden ? [[this.wheels[i].x, this.wheels[i].y, Math.max(0.08, w.r * 0.72)] as [number, number, number]] : []));
      {
        for (const [cx, cy, br] of bogies) {
          const spin = travel / br;
          g.circle(cx, cy, br).fill({ color: 0x6e7280 }).stroke({ width: 0.04, color: ol });
          for (const a of [spin, spin + Math.PI / 2]) g.moveTo(cx - Math.cos(a) * br * 0.8, cy - Math.sin(a) * br * 0.8).lineTo(cx + Math.cos(a) * br * 0.8, cy + Math.sin(a) * br * 0.8).stroke({ width: 0.05, color: 0x4a4e5a });
          g.circle(cx, cy, br * 0.35).fill({ color: 0xc4ccd8 });
        }
      }
      const step = 0.24;
      let acc = ((travel % step) + step) % step;
      for (let i = 0; i < outer.length; i++) {
        const [ax, ay] = outer[i], [bx, by] = outer[(i + 1) % outer.length];
        const l = Math.hypot(bx - ax, by - ay);
        while (acc < l) {
          const t = acc / l, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
          g.rect(x - 0.045, y - 0.045, 0.09, 0.09).fill({ color: light });
          acc += step;
        }
        acc -= l;
      }
    } else if (def.drive === 'hover') {
      const g = this.gear.clear();
      if (!this.car.alive) return;
      const ws = def.wheels;
      const x0 = Math.min(...ws.map((w) => w.x)), x1 = Math.max(...ws.map((w) => w.x));
      const y = Math.max(...ws.map((w) => w.y + w.r)) - 0.08;
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      const cx = (x0 + x1) / 2, rx = (x1 - x0) / 2 + 0.35;
      g.ellipse(cx, y, rx, 0.16 + 0.04 * pulse).fill({ color: 0x7ae8ff, alpha: 0.18 + 0.12 * pulse });
      g.ellipse(cx, y - 0.04, rx * 0.7, 0.07).fill({ color: 0xe8ffff, alpha: 0.35 + 0.2 * pulse });
    }
  }

  /** Lightning re-forks a few times a second and blinks; beams breathe. Hidden while the car is invisible. */
  private drawFx(time: number) {
    const fx = this.car.def.fx;
    if (!fx) return;
    const g = this.fxGfx.clear();
    if (!this.car.alive || this.car.invisT > 0) return;
    fx.forEach((e, i) => {
      const [col, hi] = this.fxCol[i], s = e.size ?? 0.2;
      const to = e.to ?? [e.at[0] + fxDir(e)[0], e.at[1] + fxDir(e)[1]];
      if (e.kind === 'bolt') {
        const tick = Math.floor(time * 9 + i * 3.7);
        if (Math.sin(tick * 2.17) < -0.35) return;
        const pts = boltPts(e.at, to, 5, s * 0.8, tick);
        g.moveTo(pts[0][0], pts[0][1]);
        for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
        g.stroke({ width: s * 0.45, color: col, alpha: 0.9 });
        g.moveTo(pts[0][0], pts[0][1]);
        for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
        g.stroke({ width: s * 0.18, color: 0xffffff, alpha: 1 });
      } else if (e.kind === 'beam') {
        const dx = to[0] - e.at[0], dy = to[1] - e.at[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        const w0 = s * 0.4, w1 = s * (1.5 + 0.15 * Math.sin(time * 5));
        g.poly([e.at[0] + nx * w0, e.at[1] + ny * w0, to[0] + nx * w1, to[1] + ny * w1, to[0] - nx * w1, to[1] - ny * w1, e.at[0] - nx * w0, e.at[1] - ny * w0])
          .fill({ color: col, alpha: 0.28 + 0.12 * Math.sin(time * 7) });
        g.circle(to[0], to[1], w1 * 0.6).fill({ color: hi, alpha: 0.18 });
      }
    });
  }
}

/** Correction smoothing: the offset fades with this time constant (s); jumps longer than this (m) are shown as they are. */
const CORRECTION_TAU = 0.05;
/** How long a phrase over a car stays up (s). */
const LABEL_DUR = 1.5;
/** How long a melee swing is drawn (s). */
const SWIPE_DUR = 0.22;
/** Font size the action button's emoji is drawn at (then scaled to the button). */
const ACTION_ICON_PX = 64;
/** Colour of each lunge: the jolt of a sting, a horn toss, a flip, a rubber bump, a bite, a rocket fist. */
const STRIKE_COL: Record<string, number> = { sting: 0xfff060, gore: 0xff9a40, flip: 0x8cff5a, bump: 0xff7ad0, bite: 0xff4a4a, fist: 0xffffff };
const CORRECTION_MAX = 2.5;
const wrapAngle = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

export class GameView {
  /** Fade out the jumps online corrections make (?nosmooth turns it off, to compare). */
  smoothCorrections = true;
  readonly bgLayer = new Container();
  readonly world = new Container();
  readonly hud = new Container();
  readonly touchLayer = new Graphics();
  readonly touchLabels = new Container();
  readonly particles = new Particles();
  private mapLayer = new Container();
  private dynLayer = new Container();
  /** Cargo still in a bed sits behind the car bodies, so bed walls and closed bodies hide it. */
  private stowLayer = new Container();
  /** Loose items (spilled cargo, drops) sit in front of the cars. */
  private itemLayer = new Container();
  private carLayer = new Container();
  private fxLayer = new Container();
  private flash = new Graphics();
  private ringGfx = new Graphics();
  private rings: { x: number; y: number; t: number; r?: number; color?: number }[] = [];
  private bolts: { x: number; y: number; t: number }[] = [];
  /** What an action just did ("заморожує", "телепорт уперед"), at the top of the screen on its player's side. */
  private labels: { player: number; sprite: Sprite; t: number }[] = [];
  private labelLayer = new Container();
  /** Motion smears of melee blows (claw, boot, tail): a short crescent where the blow lands, in front or behind. */
  private swipes: { player: number; side: 1 | -1; t: number; up: boolean }[] = [];
  /** A quick tilt of the bodywork (the boot rears its toe for a kick). */
  private tilts: { player: number; t: number }[] = [];
  /** Fading copies of a car: left behind by a teleport, trailing a lunge. */
  private ghosts: { sp: Sprite; t: number; dur: number; a0: number }[] = [];
  private ghostTick = [0, 0];
  /** Emoji on the touch action button, per icon. */
  private actionIcons = new Map<string, Text>();
  private beamSprites: Sprite[] = [];
  private fxGfx = new Graphics();
  private shotSprites = new Map<number, Sprite>();
  private carViews: CarView[] = [];
  private ragdollSprites: { head: Sprite; torso: Sprite }[] = [];
  private platforms: Sprite[] = [];
  private saws: Sprite[] = [];
  private ballSprites = new Map<object, Sprite>();
  private ghostSprites = new Map<number, Sprite>();
  private wallSprites: Container[] = [];
  private blocks = new Map<object, Sprite>();
  private itemSprites = new Map<number, Sprite>();
  private riseLiquid: LiquidView | null = null;
  private liquids: LiquidView[] = [];
  private bgSprites: { sprite: TilingSprite; factor: number; bottom: number; h: number; fill: Graphics; hang?: boolean }[] = [];
  private sky: Sprite | null = null;
  private clouds: TilingSprite | null = null;
  private ambience = new Ambience(this.particles, ART_PPM);
  private bgLife: BgLife | null = null;
  private cam: Cam = { x: 0, y: 0, zoom: 30 };
  private game: Game | null = null;
  private currentMap: MapDef | null = null;
  private trauma = 0;
  private flashA = 0;
  private time = 0;
  private hudScore: Sprite[] = [];
  private hudTimer = new Sprite();
  private hudCenter = new Sprite();
  private hudSub = new Sprite();
  private centerT = 0;
  private lastTimerText = '';
  private scoreKey = '';
  private snapCam = true;
  showTouch = false;
  /** Online: the seat this device plays (its touch buttons belong to that car, not to player 1's). */
  localSlot = 0;
  debug = false;
  private debugGfx = new Graphics();

  constructor(readonly app: Application, readonly input: InputManager) {
    this.world.addChild(this.mapLayer, this.dynLayer, this.stowLayer, this.carLayer, this.itemLayer, this.particles.container, this.ringGfx, this.fxGfx, this.fxLayer, this.debugGfx);
    app.stage.addChild(this.bgLayer, this.world, this.flash, this.hud, this.touchLayer, this.touchLabels);
    for (let i = 0; i < 3; i++) {
      const s = new Sprite();
      s.anchor.set(0.5, 0);
      this.hudScore.push(s);
      this.hud.addChild(s);
    }
    this.hudTimer.anchor.set(0.5, 0);
    this.hudCenter.anchor.set(0.5);
    this.hudSub.anchor.set(0.5);
    this.hud.addChild(this.labelLayer, this.hudTimer, this.hudCenter, this.hudSub);
  }

  get pixelScale(): number {
    return Math.max(2, Math.round(this.app.screen.height / 160));
  }

  attach(game: Game) {
    this.game = game;
    game.on((e) => this.onEvent(e));
    this.buildRound();
  }

  private onEvent(e: GameEvent) {
    const g = this.game!;
    switch (e.type) {
      case 'roundStart':
        this.buildRound();
        this.setCenter(`РАУНД ${e.round}`, 1.2, randomPlayers(g.cfg).some(Boolean) ? `${g.cars[0].def.name}  vs  ${g.cars[1].def.name}` : e.map.name);
        break;
      case 'countdown':
        this.setCenter(String(e.n), 0.9);
        break;
      case 'go':
        this.setCenter('ВПЕРЕД!', 0.7);
        break;
      case 'impact': {
        const n = Math.min(24, Math.round(e.strength * 3));
        if (e.carCar) {
          this.particles.burst(e.x, e.y, n, { speed: 6 + e.strength, colors: [0xfff3a0, 0xffc040, 0xffffff], life: 0.35, size: 0.1, g: 20, drag: 2 });
          this.trauma = Math.min(1, this.trauma + Math.min(0.35, e.strength * 0.05));
        } else {
          // landing: dust puffs to both sides
          const dust = DUST[g.map.theme] ?? 0xc8b8a0;
          for (const dir of [-1, 1]) this.particles.burst(e.x, e.y, Math.ceil(n / 2), { speed: 2 + e.strength * 0.5, colors: [dust, shadeHex(dust, 0.85)], life: 0.6, size: 0.3, g: -1, drag: 3, dir: dir < 0 ? Math.PI + 0.25 : -0.25, spread: 0.6 });
          this.trauma = Math.min(1, this.trauma + Math.min(0.15, e.strength * 0.015));
        }
        break;
      }
      case 'death': {
        const col = toHex(hex(PLAYER_COLORS[e.player]));
        this.particles.burst(e.x, e.y, 46, { speed: 12, colors: [0xffffff, 0xfff080, 0xff9a30, 0xff4a20, col], life: 0.9, size: 0.22, g: 6, drag: 2.5 });
        this.particles.burst(e.x, e.y, 22, { speed: 4, colors: [0x403a48, 0x5a5464, 0x2a2630], life: 1.6, size: 0.45, g: -2, drag: 1.5 });
        this.trauma = 1;
        this.flashA = 0.55;
        this.rings.push({ x: e.x, y: e.y, t: 0 });
        break;
      }
      case 'portal': {
        const cols = [0xc07aff, 0xff7ad0, 0xffffff];
        this.particles.burst(e.from.x, e.from.y, 20, { speed: 5, colors: cols, life: 0.45, size: 0.16, g: 0, drag: 3 });
        this.particles.burst(e.x, e.y, 24, { speed: 6, colors: cols, life: 0.5, size: 0.18, g: 0, drag: 3 });
        this.rings.push({ x: e.x, y: e.y, t: 0, r: 2, color: 0xff7ad0 });
        break;
      }
      case 'goal':
        this.setCenter('ГОЛ!', 1.4, chargedText(1 - e.side), PLAYER_COLORS[1 - e.side]);
        this.particles.burst(e.x, e.y - 1, 50, { speed: 9, colors: [0xff3a5a, 0xffd23f, 0x5ef0ff, 0xffffff, 0x8cff5a], life: 0.9, size: 0.16, g: 8, drag: 1 });
        break;
      case 'bolt':
        this.bolts.push({ x: e.x, y: e.y, t: 0 });
        this.flashA = Math.max(this.flashA, 0.35);
        this.trauma = Math.min(1, this.trauma + 0.3);
        break;
      case 'pad':
        this.particles.burst(e.x, e.y - 0.3, 18, { speed: 7, colors: [0xffe040, 0xffffff], life: 0.4, size: 0.12, dir: -Math.PI / 2, spread: 1.2, g: 10 });
        break;
      case 'suddenDeath':
        if (e.late) this.setCenter(e.kind === 'flood' ? 'ВОДА!' : 'ЛАВА!', 1.6, `час вийшов — ${e.kind === 'flood' ? 'вода' : 'лава'} піднімається`);
        else this.setCenter('РАПТОВА СМЕРТЬ', 2.2, SUDDEN_INFO[e.kind].sub);
        break;
      case 'ability': {
        const col = toHex(hex(PLAYER_COLORS[e.player]));
        const car = g.cars[e.player];
        const ab = e.ab ?? car.ability;
        if (ab) {
          const hint = abilityHint(ab);
          this.showLabel(e.player, e.surprise ? `сюрприз: ${hint}` : hint, PLAYER_COLORS[e.player]);
        }
        if (e.kind === 'punch' || e.kind === 'tailwhip') this.swipes.push({ player: e.player, side: e.kind === 'tailwhip' ? -1 : 1, t: 0, up: false });
        else if (e.kind === 'kick') {
          this.swipes.push({ player: e.player, side: 1, t: 0, up: true });
          this.tilts.push({ player: e.player, t: 0 });
          // turf kicked up off the toe
          const f = car.forward(), dir = Math.sign(f.x) || car.facing;
          this.particles.burst(e.x + dir * 1.6, e.y + 0.5, 10, { speed: 5, colors: [0x5ac83a, 0x3a8a2a, DUST[g.map.theme] ?? 0xc8b8a0], life: 0.45, size: 0.12, dir: Math.atan2(-1, dir * 0.6), spread: 0.7, g: 14 });
        } else if (e.kind === 'scoop') {
          // clods of earth thrown up off the bucket and back over the roof
          const dir = Math.sign(car.forward().x) || car.facing;
          const dust = DUST[g.map.theme] ?? 0xc8b8a0;
          for (let i = 0; i < 8; i++) this.particles.spawn(e.x + dir * (1.8 + Math.random() * 0.6), e.y - 0.4, { vx: -dir * (3 + Math.random() * 3), vy: -7 - Math.random() * 2.5, g: 14, life: 0.8, size: 0.12 + Math.random() * 0.08, color: i % 2 ? dust : shadeHex(dust, 0.7), spin: 4 });
        }
        if (e.from) {
          // where it was, a copy of the car fades out, and a few sparks drift from there to where it is
          const cols = e.kind === 'recall' ? [0x5ef0ff, 0xffffff] : e.kind === 'shadowstep' ? [0x7a3ae0, 0x2a1840] : [0xc07aff, 0xffffff];
          this.ghost(e.player, cols[0], 0.55, 0.6);
          if (e.kind === 'swap') this.ghost(1 - e.player, cols[0], 0.55, 0.6);
          const dx = e.x - e.from.x, dy = e.y - e.from.y;
          for (let i = 1; i < 8; i++) {
            const k = i / 8;
            this.particles.spawn(e.from.x + dx * k + (Math.random() - 0.5) * 0.4, e.from.y + dy * k - 0.3 + (Math.random() - 0.5) * 0.4, { vx: dx * 0.3, vy: dy * 0.3, life: 0.25 + k * 0.25, size: 0.1, color: cols[i % 2], drag: 3 });
          }
        }
        if (e.kind === 'jump' || e.kind === 'stomp' || e.kind === 'ollie' || e.kind === 'backflip' || e.kind === 'moonjump' || e.kind === 'bounce' || e.kind === 'rear' || e.kind === 'pounce' || e.kind === 'hydraulics') this.particles.burst(e.x, e.y + 0.6, 16, { speed: 5, colors: [0xffffff, col], life: 0.4, size: 0.14, dir: Math.PI / 2, spread: 1.6, g: 4 });
        else if (e.kind === 'nitro' || e.kind === 'dash' || e.kind === 'drs' || e.kind === 'slide' || e.kind === 'frenzy' || e.kind === 'sting' || e.kind === 'gore' || e.kind === 'flip' || e.kind === 'bump' || e.kind === 'bite') {
          const f = car.forward();
          this.particles.burst(e.x - f.x * 1.6, e.y - f.y * 1.6, 22, { speed: 7, colors: [0xffd040, 0xff7020, 0xffffff], life: 0.35, size: 0.16, dir: Math.atan2(-f.y, -f.x), spread: 0.7, g: 0 });
        } else if (e.kind === 'shield') this.rings.push({ x: e.x, y: e.y - 0.6, t: 0, r: 1.6, color: 0x7fe0ff });
        else if (e.kind === 'phase') this.particles.burst(e.x, e.y - 0.3, 24, { speed: 3, colors: [0xffffff, 0xc8d8ff, 0x8090c0], life: 0.6, size: 0.2, g: -2, drag: 2 });
        else if (e.kind === 'blink') {
          const cols = [0xc07aff, 0x5ef0ff, 0xffffff];
          if (e.from) {
            this.particles.burst(e.from.x, e.from.y, 26, { speed: 5, colors: cols, life: 0.5, size: 0.18, g: 0, drag: 3 });
            this.rings.push({ x: e.from.x, y: e.from.y, t: 0, r: 1.8, color: 0xc07aff });
          }
          this.particles.burst(e.x, e.y, 26, { speed: 6, colors: cols, life: 0.5, size: 0.18, g: 0, drag: 3 });
          this.rings.push({ x: e.x, y: e.y, t: 0, r: 2.2, color: 0x5ef0ff });
        } else if (e.kind === 'swap' || e.kind === 'recall') {
          const cols = e.kind === 'swap' ? [0xc07aff, 0xffffff] : [0x5ef0ff, 0xffffff, 0x8090ff];
          if (e.from) this.particles.burst(e.from.x, e.from.y, 22, { speed: 4, colors: cols, life: 0.5, size: 0.16, g: 0, drag: 3 });
          this.particles.burst(e.x, e.y, 22, { speed: 5, colors: cols, life: 0.5, size: 0.16, g: 0, drag: 3 });
          this.rings.push({ x: e.x, y: e.y, t: 0, r: 2, color: cols[0] });
        } else if (e.kind === 'invis') this.particles.burst(e.x, e.y - 0.3, 26, { speed: 3, colors: [0xffffff, 0xc0e8ff], life: 0.5, size: 0.18, g: -1, drag: 2 });
        else if (e.kind === 'reflect' || e.kind === 'stasis') this.rings.push({ x: e.x, y: e.y - 0.3, t: 0, r: e.kind === 'stasis' ? 6 : 2, color: e.kind === 'stasis' ? 0x5ab0ff : 0xd8f4ff });
        else if (e.kind === 'beam') {
          this.particles.burst(e.x, e.y + 2, 30, { speed: 3, colors: [0x8cff5a, 0x5ef0ff, 0xffffff], life: 0.7, size: 0.16, dir: Math.PI / 2, spread: 0.5, g: -3 });
          this.rings.push({ x: e.x, y: e.y + 1.5, t: 0, r: 3.6, color: 0x8cff5a });
        } else if (e.kind === 'howl') this.particles.burst(e.x, e.y - 1, 20, { speed: 6, colors: [0xc07aff, 0xffffff], life: 0.5, size: 0.14, g: 0, drag: 2 });
        else if (e.kind === 'heavy' || e.kind === 'shell') this.particles.burst(e.x, e.y + 0.6, 18, { speed: 4, colors: [0xa8a8b8, 0xffffff], life: 0.4, size: 0.18, dir: Math.PI / 2, spread: 2.4, g: 6 });
        else if (e.kind === 'charge') this.particles.burst(e.x - car.forward().x * 1.2, e.y + 0.6, 20, { speed: 4, colors: [0xd8c8a8, 0xa89880, 0xffffff], life: 0.5, size: 0.2, dir: Math.atan2(-0.3, -car.forward().x), spread: 1.2, g: 3 });
        else if (e.kind === 'shadowstep') {
          const cols = [0x2a1840, 0x7a3ae0, 0x0a0812];
          if (e.from) this.particles.burst(e.from.x, e.from.y, 26, { speed: 3, colors: cols, life: 0.6, size: 0.22, g: -1, drag: 2 });
          this.particles.burst(e.x, e.y, 26, { speed: 4, colors: cols, life: 0.5, size: 0.2, g: 0, drag: 3 });
        } else if (e.kind === 'flashbang') this.flashA = Math.max(this.flashA, 0.3);
        else if (e.kind === 'icewall') this.particles.burst(e.x + car.forward().x * 2.5, e.y, 20, { speed: 4, colors: [0xbfefff, 0xffffff], life: 0.5, size: 0.14, g: 2 });
        else if (e.kind === 'dump' || e.kind === 'drop') this.particles.burst(e.x, e.y + 0.3, 10, { speed: 3, colors: [0xd8c8a8, 0xffffff], life: 0.4, size: 0.16, g: 4 });
        else if (e.kind === 'fly' || e.kind === 'glide') this.particles.burst(e.x, e.y + 0.4, 20, { speed: 4, colors: [0xffffff, 0xc8f0ff], life: 0.6, size: 0.18, dir: Math.PI / 2, spread: 2, g: -1 });
        else if (e.kind === 'shoot') {
          const f = car.forward();
          // heavy guns kick out a big muzzle blast
          const heavy = car.def.ability?.projectile === 'tankshell' || car.def.ability?.projectile === 'bigrocket' ? 2.2 : 1;
          this.particles.burst(e.x + f.x * 1.8, e.y + f.y * 1.8 - 0.3, Math.round(10 * heavy), { speed: 4 * heavy, colors: [0xffffff, 0xd0d0d8, 0xfff0a0, ...(heavy > 1 ? [0xff9020] : [])], life: 0.35 * Math.sqrt(heavy), size: 0.2 * Math.sqrt(heavy), dir: Math.atan2(f.y, f.x), spread: 0.9, g: -1 });
          this.trauma = Math.min(1, this.trauma + 0.08 * heavy * heavy);
        }
        break;
      }
      case 'blast': {
        this.ambience.blast(e.x, e.y, e.r, e.power ?? 1);
        if (e.kind === 'punch') {
          this.particles.burst(e.x, e.y, 22, { speed: 8.5, colors: [0xffffff, 0xfff3a0], life: 0.3, size: 0.18, g: 0, drag: 3 });
          this.rings.push({ x: e.x, y: e.y, t: 0, r: e.r, color: 0xffffff });
          this.trauma = Math.min(1, this.trauma + 0.25);
          break;
        }
        if (e.kind === 'roar' || e.kind === 'zap') {
          const col = e.kind === 'zap' ? 0xfff060 : 0xffffff;
          this.rings.push({ x: e.x, y: e.y, t: 0, r: e.r * 0.6, color: col });
          this.rings.push({ x: e.x, y: e.y, t: -0.12, r: e.r, color: col });
          if (e.kind === 'zap') this.particles.burst(e.x, e.y, 30, { speed: e.r * 2, colors: [0xfff060, 0xffffff, 0x5ef0ff], life: 0.3, size: 0.12, g: 0, drag: 3 });
          this.trauma = Math.min(1, this.trauma + 0.2);
          break;
        }
        if (e.kind === 'slam') {
          this.particles.burst(e.x, e.y, 34, { speed: e.r * 2.2, colors: [0xd8c8a8, 0xa89880, 0xffffff], life: 0.55, size: 0.2, g: 8, drag: 2 });
          this.rings.push({ x: e.x, y: e.y, t: 0, r: e.r, color: 0xffffff });
          this.trauma = Math.min(1, this.trauma + 0.45);
          break;
        }
        this.explosionFx(e.x, e.y, e.r, e.power ?? 1, e.kind === 'firework', e.proj);
        break;
      }
      case 'effect': {
        const cols: Record<string, number[]> = {
          freeze: [0xbfefff, 0xffffff, 0x5ad0f0], stun: [0xfff060, 0xffffff], lift: [0x8fe8ff, 0xffffff], pull: [0xc8a060, 0xffffff], push: [0x5ab0ff, 0xffffff], web: [0xffffff, 0xd0d0d8],
          confuse: [0xc07aff, 0xffffff], stasis: [0x5ab0ff, 0xa8d8ff], slow: [0x241830, 0x6a4a8a], flat: [0x303038, 0xd0d0d8], spring: [0xffd23f, 0xff3a5a, 0xffffff],
          burn: [0xffd040, 0xff5020], tether: [0xc8a060, 0x9aa0ae], slip: [0xc89060, 0xffffff], medkit: [0xff4040, 0xffffff], reflect: [0xd8f4ff, 0xffffff], reload: [0xfff0a0, 0xffffff],
        };
        this.particles.burst(e.x, e.y, 18, { speed: 5, colors: cols[e.effect], life: 0.4, size: 0.14, g: e.effect === 'push' ? 6 : 0, drag: 2 });
        break;
      }
      case 'shieldBlock':
        this.rings.push({ x: e.x, y: e.y, t: 0, r: 1.2, color: 0x7fe0ff });
        this.particles.burst(e.x, e.y, 16, { speed: 6, colors: [0x7fe0ff, 0xffffff], life: 0.35, size: 0.12, g: 0 });
        break;
      case 'shotHit':
        this.particles.burst(e.x, e.y, 18, { speed: 6.5, colors: e.proj === 'laser' ? [0x5ef0ff, 0xffffff] : e.proj === 'eyelaser' ? [0xff3a3a, 0xffffff] : e.proj === 'star' ? [0xfff060, 0xffffff] : [0xffffff, 0xd0d8e8, 0xfff0a0], life: 0.35, size: 0.16, g: 6 });
        this.rings.push({ x: e.x, y: e.y, t: 0, r: 0.9, color: 0xffffff });
        this.trauma = Math.min(1, this.trauma + 0.08);
        break;
      case 'roundEnd': {
        const r = e.result;
        if (r === 'draw') this.setCenter('НІЧИЯ', 2.4);
        else this.setCenter(pointText(r), 2.4, `${g.match.scores[0]} : ${g.match.scores[1]}`, PLAYER_COLORS[r]);
        break;
      }
      case 'matchEnd':
        this.setCenter(winText(e.winner), 999, `${g.match.scores[0]} : ${g.match.scores[1]}`, PLAYER_COLORS[e.winner]);
        break;
    }
  }

  /**
   * An explosion sized by its radius and strength and coloured by what blew up: a fiery core,
   * sparks, rising smoke and debris, and for the biggest ones a second ring and a screen flash.
   */
  private explosionFx(x: number, y: number, r: number, power: number, firework: boolean, proj?: ProjectileKind) {
    const look = BLAST_LOOK[proj ?? ''] ?? (firework ? BLAST_LOOK.firework : BLAST_LOOK.bomb);
    const size = Math.max(0.5, Math.min(3.2, (r / 3) * Math.sqrt(power / 0.8)));
    const P = this.particles;
    const rnd = (a: number) => (Math.random() - 0.5) * a;
    // the flash at the heart of it
    P.burst(x, y, Math.round(6 + 6 * size), { speed: r * 0.8, colors: look.core, life: 0.25 + 0.07 * size, size: 0.6 * size, g: 0, drag: 5 });
    // a fireball that swells out of it and burns down
    if (!look.sparkle) for (let i = 0; i < Math.round(6 + 5 * size); i++) {
      const a = Math.random() * Math.PI * 2, sp = r * (0.4 + Math.random() * 0.9);
      P.spawn(x + rnd(r * 0.3), y + rnd(r * 0.3), { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - r * 0.3, life: 0.35 + 0.1 * size + Math.random() * 0.2, size: 0.25 * r * (0.7 + Math.random() * 0.6), grow: 1.4, g: -2, drag: 4, alpha: 0.9, color: look.fire[1 + (i % (look.fire.length - 1))], shrink: false });
    }
    // sparks / flames thrown out
    P.burst(x, y, Math.round(34 * size), { speed: r * 2.6, colors: look.fire, life: 0.5 * (0.8 + 0.3 * size), size: 0.3 * Math.sqrt(size), g: look.sparkle ? 3 : 4, drag: look.sparkle ? 2.5 : 2 });
    if (look.sparkle) for (let i = 0; i < Math.round(20 * size); i++) {
      const a = Math.random() * Math.PI * 2, sp = r * (0.9 + Math.random() * 1.4);
      P.spawn(x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 + Math.random() * 0.7, size: 0.13, color: look.fire[i % look.fire.length], g: 5, drag: 2.2 });
    }
    // smoke that swells and rises
    if (look.smoke) for (let i = 0; i < Math.round(10 * size); i++) {
      P.spawn(x + rnd(r * 0.6), y + rnd(r * 0.35), { vx: rnd(r * 1.1), vy: -1 - Math.random() * 1.8 * size, life: 0.9 + 0.55 * size + Math.random() * 0.5, size: 0.2 + 0.2 * size, grow: 3.2, g: -0.8, drag: 1.6, alpha: 0.6, color: look.smoke[i % look.smoke.length], shrink: false });
    }
    // a mushroom cloud: a column, then a cap spreading on top
    if (look.mushroom) for (let i = 0; i < Math.round(10 * size); i++) {
      const cap = i % 2 === 0;
      P.spawn(x + rnd(cap ? 0.8 : 0.4), y - (cap ? r * 0.3 : 0), { vx: cap ? rnd(r * 1.6) : rnd(0.6), vy: cap ? -r * 1.3 : -r * (0.4 + Math.random() * 0.8), life: 1.3 + Math.random() * 0.5, size: 0.28 * size, grow: 2.4, g: 0, drag: 1.8, alpha: 0.65, color: look.smoke![i % look.smoke!.length], shrink: false });
    }
    // chunks that fall back down
    if (look.debris) for (let i = 0; i < Math.round(11 * size); i++) {
      const a = -Math.PI / 2 + rnd(Math.PI * 1.4), sp = r * (1.4 + Math.random() * 1.8);
      P.spawn(x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9 + Math.random() * 0.6, size: 0.12 + 0.1 * Math.random() * size, color: look.debris[i % look.debris.length], g: 16, drag: 0.6, spin: rnd(16), shrink: false });
    }
    this.rings.push({ x, y, t: 0, r: r * 1.1, color: look.ring });
    if (size > 0.9) this.rings.push({ x, y, t: -0.1, r: r * 1.4, color: look.ring });
    if (size > 2) this.rings.push({ x, y, t: -0.2, r: r * 1.75, color: 0xffffff });
    this.trauma = Math.min(1, this.trauma + (firework ? 0.15 + 0.1 * size : 0.2 + 0.28 * size));
    if (look.flash || size > 1.2) this.flashA = Math.max(this.flashA, Math.min(0.45, (look.flash ?? 0) + 0.15 * (size - 1)));
  }

  /** Closing walls, ghosts, bomb warnings, blizzard snow. */
  private renderSudden(simDt: number) {
    const g = this.game!;
    const a = g.arena;
    const b = g.map.bounds;
    this.fxGfx.clear();
    // walls
    if (a.walls.length && !this.wallSprites.length) {
      const hgt = (b.y1 - b.y0) + 24;
      for (let i = 0; i < a.walls.length; i++) {
        const c = new Container();
        const plate = new TilingSprite({ texture: cached('wall', () => gridTexture(wallGrid(), PROP_PAL)), width: 2.4 * ART_PPM, height: hgt * ART_PPM });
        plate.scale.set(1 / ART_PPM);
        plate.position.set(-1.2, -hgt / 2);
        const strip = new TilingSprite({ texture: cached('hazardStrip', () => gridTexture(hazardStripGrid(), PROP_PAL)), width: 6, height: hgt * ART_PPM });
        strip.scale.set(1 / ART_PPM);
        // inner edge faces the arena center
        strip.position.set(i === 0 ? 1.2 - 6 / ART_PPM : -1.2, -hgt / 2);
        c.addChild(plate, strip);
        this.fxLayer.addChild(c);
        this.wallSprites.push(c);
      }
    }
    a.walls.forEach((w, i) => {
      const p = w.getPosition();
      this.wallSprites[i]?.position.set(p.x, p.y);
      if (w.getLinearVelocity().x !== 0 && Math.random() < 0.3) this.particles.spawn(p.x + (i === 0 ? 1.2 : -1.2), p.y + (Math.random() - 0.5) * 12, { vx: (i === 0 ? 1 : -1) * 2, life: 0.3, size: 0.12, color: 0xffd040 });
    });
    // ghosts
    const live = new Set<number>();
    for (const gh of a.ghosts) {
      live.add(gh.id);
      let sp = this.ghostSprites.get(gh.id);
      if (!sp) {
        const grid = decorGrid('ghost');
        sp = new Sprite(cached('decor:ghost', () => gridTexture(grid, DECOR_PAL)));
        sp.anchor.set(0.5);
        sp.scale.set((gh.vx < 0 ? -1.3 : 1.3) / ART_PPM, 1.3 / ART_PPM);
        sp.alpha = 0.85;
        this.dynLayer.addChild(sp);
        this.ghostSprites.set(gh.id, sp);
      }
      const p = gh.body.getPosition();
      sp.position.set(p.x, p.y);
      if (Math.random() < 0.25) this.particles.spawn(p.x - Math.sign(gh.vx) * 0.6, p.y + 0.4, { life: 0.4, size: 0.14, color: 0xd8e4ff });
    }
    for (const [id, sp] of this.ghostSprites) if (!live.has(id)) {
      sp.destroy();
      this.ghostSprites.delete(id);
    }
    // bomb warnings: blinking target + the bomb itself
    const fx = this.fxGfx;
    for (const bm of a.bombs) {
      const blink = Math.sin(this.time * (10 + (1.25 - bm.t) * 20)) > 0;
      fx.circle(bm.x, bm.y, 3.8 * (0.5 + bm.t * 0.4)).stroke({ color: 0xff3a3a, width: 0.12, alpha: blink ? 0.9 : 0.35 });
      fx.circle(bm.x, bm.y - 0.35, 0.38).fill({ color: 0x1e1c24 });
      fx.rect(bm.x - 0.05, bm.y - 0.95, 0.1, 0.25).fill({ color: blink ? 0xffd040 : 0xff7020 });
    }
    // blizzard snow, low-gravity sparkles
    if (a.sudden === 'blizzard') {
      for (let i = 0; i < 4; i++) this.particles.spawn(b.x0 + Math.random() * (b.x1 - b.x0), b.y0 + Math.random() * 4, { vx: a.wind * 0.9, vy: 4 + Math.random() * 2, life: 3, size: 0.1 + Math.random() * 0.08, color: 0xffffff, shrink: false });
    } else if (a.sudden === 'lowgrav' && Math.random() < 0.4) {
      this.particles.spawn(b.x0 + Math.random() * (b.x1 - b.x0), b.y1 - Math.random() * (b.y1 - b.y0), { vy: -0.8, life: 1.6, size: 0.1, color: 0xc8a8ff });
    }
    void simDt;
  }

  /** Projectiles, shields, flight sparkles and the ability charge bar over each car. */
  private renderAbilities(alpha: number, simDt: number) {
    const g = this.game!;
    const live = new Set<number>();
    for (const sh of g.shots) {
      live.add(sh.id);
      let sp = this.shotSprites.get(sh.id);
      if (!sp) {
        const pr = PROJECTILES[sh.proj];
        // drawn on the cars' pixel grid, so shots match the bodywork they fly from
        const grid = shotGrid(sh.proj, pr.r, CAR_PPM);
        sp = new Sprite(cached(`shot:${sh.proj}`, () => gridTexture(grid, DECOR_PAL)));
        // the big rocket's hit circle is its nose: the rest of it trails behind
        sp.anchor.set(sh.proj === 'bigrocket' ? 1 - pr.r / BIGROCKET_LEN : 0.5, 0.5);
        sp.scale.set(1 / CAR_PPM);
        this.dynLayer.addChild(sp);
        this.shotSprites.set(sh.id, sp);
      }
      const p = sh.body.getPosition(), v = sh.body.getLinearVelocity();
      sp.position.set(p.x, p.y);
      const along = ALONG.has(sh.proj);
      sp.rotation = along ? Math.atan2(v.y, v.x) : sh.body.getAngle();
      if (sh.proj === 'fire') {
        const age = (g.time - sh.born) / PROJECTILES.fire.life;
        sp.scale.set((0.8 + age * 0.9) / ART_PPM);
        sp.alpha = 1 - age * 0.6;
      }
      if ((sh.proj === 'seeker' || sh.proj === 'volley' || sh.proj === 'torpedo') && Math.random() < 0.7) this.particles.spawn(p.x, p.y, { vx: -v.x * 0.1, vy: -v.y * 0.1, life: 0.35, size: 0.14, color: Math.random() > 0.5 ? 0xd0d0d8 : 0xff8020 });
      if ((sh.proj === 'plasma' || sh.proj === 'atom') && Math.random() < 0.6) this.particles.spawn(p.x, p.y, { life: 0.3, size: 0.16, color: sh.proj === 'atom' ? 0x8cff5a : 0xff7ad0 });
      if (sh.proj === 'railgun' && Math.random() < 0.9) this.particles.spawn(p.x, p.y, { life: 0.25, size: 0.1, color: 0xc07aff });
      if (sh.proj === 'ink' && Math.random() < 0.5) this.particles.spawn(p.x, p.y, { vy: 1, life: 0.4, size: 0.14, color: 0x1a1022 });
      if (sh.proj === 'hook' || sh.proj === 'tentacle') {
        const o = g.cars[sh.owner].position;
        fxRope(this.fxGfx, o.x, o.y - 0.3, p.x, p.y, sh.proj === 'tentacle' ? 0x7a3ae0 : 0x3a3028);
      }
      if ((sh.proj === 'fireball' || sh.proj === 'ghostfire') && Math.random() < 0.8) this.particles.spawn(p.x, p.y, { vx: -v.x * 0.08, vy: -v.y * 0.08 - 0.5, life: 0.35, size: 0.18, color: sh.proj === 'ghostfire' ? (Math.random() > 0.5 ? 0x8cff5a : 0x2ad0a0) : Math.random() > 0.5 ? 0xffd040 : 0xff5020 });
      if (sh.proj === 'star' && Math.random() < 0.5) this.particles.spawn(p.x, p.y, { life: 0.2, size: 0.08, color: 0xfff060 });
      if (sh.proj === 'bigrocket') for (let k = 0, vl = Math.max(1e-3, Math.hypot(v.x, v.y)), tx = p.x - (v.x / vl) * BIGROCKET_LEN, ty = p.y - (v.y / vl) * BIGROCKET_LEN; k < 3; k++) this.particles.spawn(tx, ty, { vx: -v.x * 0.15 + (Math.random() - 0.5), vy: -v.y * 0.15 + (Math.random() - 0.5), life: 0.6, size: 0.3, color: Math.random() > 0.4 ? 0xd8d8e0 : 0xff9020 });
      if (sh.proj === 'tankshell' && Math.random() < 0.8) this.particles.spawn(p.x, p.y, { vx: -v.x * 0.05, vy: -v.y * 0.05, life: 0.3, size: 0.14, grow: 1.5, alpha: 0.6, color: 0xb0b0b8, shrink: false });
      if (sh.proj === 'missile' && Math.random() < 0.8) this.particles.spawn(p.x, p.y, { vx: -v.x * 0.1, vy: -v.y * 0.1, life: 0.4, size: 0.16, color: Math.random() > 0.5 ? 0xd0d0d8 : 0xff8020 });
      if (sh.proj === 'fire' && Math.random() < 0.5) this.particles.spawn(p.x, p.y, { vy: -1.5, life: 0.25, size: 0.14, color: Math.random() > 0.5 ? 0xffd040 : 0xff5020 });
      if (sh.proj === 'firework' && Math.random() < 0.8) this.particles.spawn(p.x, p.y, { vx: -v.x * 0.1, vy: -v.y * 0.1, life: 0.3, size: 0.12, color: Math.random() > 0.5 ? 0xffd040 : 0xff5020 });
      if ((sh.proj === 'laser' || sh.proj === 'zap') && Math.random() < 0.5) this.particles.spawn(p.x, p.y, { life: 0.15, size: 0.1, color: sh.proj === 'zap' ? 0xfff060 : 0x5ef0ff });
    }
    for (const [id, sp] of this.shotSprites) if (!live.has(id)) {
      sp.destroy();
      this.shotSprites.delete(id);
    }
    const liveItems = new Set<number>();
    for (const it of g.items) {
      liveItems.add(it.id);
      let sp = this.itemSprites.get(it.id);
      if (!sp) {
        const info = ITEMS[it.kind];
        sp = new Sprite(cached(`item:${it.kind}`, () => gridTexture(itemGrid(it.kind, info.w, info.h, ART_PPM), DECOR_PAL)));
        sp.anchor.set(0.5);
        sp.scale.set(1 / ART_PPM);
        this.itemLayer.addChild(sp);
        this.itemSprites.set(it.id, sp);
      }
      const layer = it.stowed ? this.stowLayer : this.itemLayer;
      if (sp.parent !== layer) layer.addChild(sp);
      const p = it.body.getPosition();
      sp.position.set(p.x, p.y);
      sp.rotation = it.body.getAngle();
      if (it.fuse !== undefined) {
        sp.tint = Math.sin(this.time * (8 + (1.5 - it.fuse) * 14)) > 0 ? 0xffffff : 0xff8060;
        if (Math.random() < 0.5) this.particles.spawn(p.x, p.y - 0.3, { vy: -1, life: 0.2, size: 0.08, color: 0xffd040 });
      }
      if (it.kind === 'mine') sp.tint = Math.sin(this.time * 6) > 0.6 ? 0xff8080 : 0xffffff;
      if (it.kind === 'flame') {
        sp.scale.set(1 / ART_PPM, (0.8 + 0.4 * Math.random()) / ART_PPM);
        if (Math.random() < 0.3) this.particles.spawn(p.x, p.y - 0.1, { vy: -2, life: 0.3, size: 0.1, color: Math.random() > 0.5 ? 0xffd040 : 0xff5020 });
      }
      if (it.kind === 'concrete') sp.tint = it.body.getType() === 'static' ? 0xb8b8c0 : 0xffffff;
    }
    for (const [id, sp] of this.itemSprites) if (!liveItems.has(id)) {
      sp.destroy();
      this.itemSprites.delete(id);
    }
    const fx = this.fxGfx; // cleared in renderSudden, which runs first
    for (const c of g.cars) {
      if (!c.alive) continue;
      const hp = c.headWorld();
      if (c.shieldT > 0) {
        const a = 0.35 + 0.25 * Math.sin(this.time * 18);
        fx.circle(hp.x, hp.y, c.def.head.r + 0.35).fill({ color: 0x7fe0ff, alpha: a * 0.5 }).stroke({ color: 0xc8f4ff, width: 0.08, alpha: a + 0.3 });
      }
      this.statusFx(fx, c);
      if (c.flyT > 0 && Math.random() < 0.6) {
        const p = c.position;
        this.particles.spawn(p.x + (Math.random() - 0.5) * 2, p.y + 0.8, { vy: 2, life: 0.4, size: 0.12, color: 0xffffff });
      }
      if (c.stunT > 0 && Math.random() < 0.5) {
        const p = c.position;
        const col = c.stunLook === 'zap' ? 0xfff060 : c.stunLook === 'web' ? 0xffffff : 0xbfefff;
        this.particles.spawn(p.x + (Math.random() - 0.5) * 2.4, p.y + (Math.random() - 0.5) * 1.2, { life: 0.25, size: 0.1, color: col });
      }
      if (c.liftT > 0) {
        const p = c.position;
        fx.circle(p.x, p.y - 0.3, 2.1).fill({ color: 0x8fe8ff, alpha: 0.18 }).stroke({ color: 0xd8f8ff, width: 0.08, alpha: 0.6 });
      }
      if (c.reflectT > 0) {
        const p = c.position;
        const a = 0.4 + 0.3 * Math.sin(this.time * 20);
        fx.poly([p.x, p.y - 2.2, p.x + 2.2, p.y - 0.3, p.x, p.y + 1.6, p.x - 2.2, p.y - 0.3]).stroke({ color: 0xd8f4ff, width: 0.08, alpha: a });
      }
      if (c.stasisT > 0) {
        const p = c.position;
        fx.rect(p.x - 2, p.y - 1.8, 4, 3).fill({ color: 0x5ab0ff, alpha: 0.18 }).stroke({ color: 0xa8d8ff, width: 0.08, alpha: 0.7 });
      }
      if (c.confuseT > 0 && Math.random() < 0.3) {
        this.particles.spawn(hp.x + (Math.random() - 0.5) * 0.8, hp.y - 0.5, { vy: -1, life: 0.4, size: 0.12, color: 0xc07aff });
      }
      if (c.slowT > 0 && Math.random() < 0.3) {
        const p = c.position;
        this.particles.spawn(p.x + (Math.random() - 0.5) * 2, p.y + 0.3, { vy: 2, life: 0.4, size: 0.12, color: 0x241830 });
      }
      if (c.glideT > 0 && Math.random() < 0.4) {
        const p = c.position;
        this.particles.spawn(p.x + (Math.random() - 0.5) * 2.4, p.y - 0.2, { vx: -c.chassis.getLinearVelocity().x * 0.2, life: 0.35, size: 0.1, color: 0xffffff });
      }
      if (c.turboT > 0 && Math.random() < 0.6) {
        const p = c.position;
        const f = c.forward();
        this.particles.spawn(p.x - f.x * 1.8, p.y - f.y * 1.8, { vx: -f.x * 4, life: 0.25, size: 0.12, color: 0x9ae8ff });
      }
      if (c.strikeT > 0 && Math.random() < 0.7) {
        const p = c.position;
        const f = c.forward();
        this.particles.spawn(p.x + f.x * 1.6, p.y + f.y * 1.6 - 0.2, { life: 0.15, size: 0.14, color: STRIKE_COL[c.strikeFx ?? ''] ?? 0xffffff });
      }
      if (c.slamming) {
        const p = c.position;
        this.particles.spawn(p.x + (Math.random() - 0.5), p.y - 0.5, { vy: -4, life: 0.25, size: 0.2, color: 0xfff0c0 });
      }
      // charge bar under the P1/P2 marker
      const view = this.carViews[c.player];
      if (!view || !(c.hasAction || c.def.boost)) continue;
      const mx = view.marker.x, my = view.marker.y + 0.18;
      const col = toHex(hex(PLAYER_COLORS[c.player]));
      let by = my;
      if (c.hasAction) {
        const k = c.abilityCharge;
        fx.rect(mx - 0.6, my, 1.2, 0.16).fill({ color: 0x0c0914, alpha: 0.7 });
        fx.rect(mx - 0.56, my + 0.04, 1.12 * k, 0.08).fill({ color: k >= 1 ? (Math.sin(this.time * 8) > 0 ? 0xffffff : col) : col, alpha: k >= 1 ? 1 : 0.6 });
        by = my + 0.16;
      }
      // the booster's fuel in orange (under the action's bar, if the car has one)
      if (c.def.boost) {
        fx.rect(mx - 0.6, by, 1.2, 0.1).fill({ color: 0x0c0914, alpha: 0.7 });
        fx.rect(mx - 0.56, by + 0.02, 1.12 * c.boostCharge, 0.06).fill({ color: 0xff9a30, alpha: 0.9 });
      }
    }
    for (const t of g.tethers) {
      const a = g.cars[t.a].position, b = g.cars[t.b].position;
      fxRope(fx, a.x, a.y - 0.3, b.x, b.y - 0.3);
    }
    this.renderSwipes(fx, simDt);
    for (const st of g.strikes) {
      const a = 0.3 + 0.4 * Math.abs(Math.sin(this.time * 14));
      fx.circle(st.x, st.y + 0.6, 1.8).stroke({ color: 0xfff060, width: 0.1, alpha: a });
      fx.ellipse(st.x, st.y - 7, 2.2, 0.8).fill({ color: 0x40384a, alpha: 0.8 });
    }
    this.bolts = this.bolts.filter((b) => (b.t += simDt) < 0.25);
    for (const b of this.bolts) {
      let x = b.x, y = b.y - 9;
      const pts = [x, y];
      while (y < b.y) {
        y += 0.9;
        x = b.x + (Math.random() - 0.5) * 0.9;
        pts.push(x, Math.min(y, b.y));
      }
      fx.poly(pts, false).stroke({ color: 0xfff6a0, width: 0.16, alpha: 1 - b.t * 4 });
    }
    // Tractor beams flicker with the arena's on/off cycle.
    for (const s of this.beamSprites) s.alpha = g.arena.beamOn ? 0.75 + 0.25 * Math.sin(this.time * 12) : 0.12;
    this.renderFields(fx);
    void alpha;
  }

  /** Energy fields and pendulum chains (drawn every frame, they animate). */
  private renderFields(fx: Graphics) {
    const g = this.game!;
    const t = this.time;
    for (const f of g.arena.fields) {
      const d = f.def;
      if (d.kind === 'lift') {
        const a = f.on ? 1 : 0.25;
        fx.rect(d.x, d.y, d.w, d.h).fill({ color: 0x7ae8ff, alpha: 0.16 * a });
        for (let i = 0; i < 6; i++) {
          const k = ((t * 0.6 + i / 6) % 1);
          const y = d.y + d.h - k * d.h;
          fx.rect(d.x + 0.1, y, d.w - 0.2, 0.08).fill({ color: 0xc8f8ff, alpha: 0.5 * a * (1 - k) });
        }
        fx.rect(d.x - 0.05, d.y, 0.08, d.h).fill({ color: 0xa8f0ff, alpha: 0.35 * a });
        fx.rect(d.x + d.w - 0.03, d.y, 0.08, d.h).fill({ color: 0xa8f0ff, alpha: 0.35 * a });
        fx.roundRect(d.x - 0.3, d.y + d.h - 0.18, d.w + 0.6, 0.3, 0.1).fill({ color: 0x4a5a72 }).stroke({ color: 0x141820, width: 0.06 });
        fx.rect(d.x - 0.1, d.y + d.h - 0.1, d.w + 0.2, 0.08).fill({ color: 0x7ae8ff, alpha: 0.6 + 0.4 * Math.sin(t * 6) });
      } else if (d.kind === 'bounce') {
        fx.rect(d.x, d.y, d.w, d.h).fill({ color: 0x5aff7a, alpha: 0.22 + 0.06 * Math.sin(t * 5) });
        const vertical = d.h > d.w;
        const n = Math.ceil((vertical ? d.h : d.w) / 0.5);
        for (let i = 0; i < n; i++) {
          const k = (i / n + t * 0.4) % 1;
          if (vertical) fx.rect(d.x, d.y + k * d.h, d.w, 0.06).fill({ color: 0xc8ffc8, alpha: 0.5 });
          else fx.rect(d.x + k * d.w, d.y, 0.06, d.h).fill({ color: 0xc8ffc8, alpha: 0.5 });
        }
        fx.rect(d.x, d.y, d.w, d.h).stroke({ color: 0x9aff9a, width: 0.06, alpha: 0.9 });
      } else {
        const vertical = d.h > d.w;
        const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
        if (f.on) {
          const flick = 0.75 + 0.25 * Math.sin(t * 40);
          if (vertical) {
            fx.rect(cx - 0.22, d.y, 0.44, d.h).fill({ color: 0xff3a3a, alpha: 0.18 * flick });
            fx.rect(cx - 0.09, d.y, 0.18, d.h).fill({ color: 0xff5a4a, alpha: 0.85 * flick });
            fx.rect(cx - 0.03, d.y, 0.06, d.h).fill({ color: 0xffe8e0, alpha: flick });
          } else {
            fx.rect(d.x, cy - 0.22, d.w, 0.44).fill({ color: 0xff3a3a, alpha: 0.18 * flick });
            fx.rect(d.x, cy - 0.09, d.w, 0.18).fill({ color: 0xff5a4a, alpha: 0.85 * flick });
            fx.rect(d.x, cy - 0.03, d.w, 0.06).fill({ color: 0xffe8e0, alpha: flick });
          }
        } else {
          // warning: the beam is about to switch on
          const c = d.cycle;
          const left = c ? c[0] + c[1] - ((g.arena.time + (d.phase ?? 0)) % (c[0] + c[1])) : 9;
          const blink = left < 0.8 && Math.sin(t * 30) > 0;
          if (vertical) fx.rect(cx - 0.02, d.y, 0.04, d.h).fill({ color: 0xff5a4a, alpha: blink ? 0.6 : 0.15 });
          else fx.rect(d.x, cy - 0.02, d.w, 0.04).fill({ color: 0xff5a4a, alpha: blink ? 0.6 : 0.15 });
        }
        // emitters at both ends
        const em = (x: number, y: number) => fx.roundRect(x - 0.22, y - 0.22, 0.44, 0.44, 0.08).fill({ color: 0x5a6478 }).stroke({ color: 0x141820, width: 0.06 });
        if (vertical) { em(cx, d.y); em(cx, d.y + d.h); } else { em(d.x, cy); em(d.x + d.w, cy); }
        const lamp = (x: number, y: number) => fx.circle(x, y, 0.09).fill({ color: f.on ? 0xff3a3a : 0x5a1a1a });
        if (vertical) { lamp(cx, d.y); lamp(cx, d.y + d.h); } else { lamp(d.x, cy); lamp(d.x + d.w, cy); }
      }
    }
    for (const s of g.arena.saws) {
      if (!s.def.swing) continue;
      const p = s.body.getPosition();
      const n = Math.max(2, Math.round(Math.hypot(p.x - s.def.x, p.y - s.def.y) / 0.25));
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        fx.circle(s.def.x + (p.x - s.def.x) * k, s.def.y + (p.y - s.def.y) * k, 0.07).fill({ color: i % 2 ? 0x8a92a0 : 0xb8c0cc }).stroke({ color: 0x1a1c24, width: 0.03 });
      }
      fx.circle(s.def.x, s.def.y, 0.2).fill({ color: 0x6a7280 }).stroke({ color: 0x14161c, width: 0.06 });
      fx.circle(s.def.x, s.def.y, 0.07).fill({ color: 0x2a2c34 });
    }
  }

  private setCenter(text: string, dur: number, sub = '', color = '#ffffff') {
    this.centerT = dur;
    this.hudCenter.texture = pixelText(text, { size: 12, color });
    this.hudSub.texture = sub ? pixelText(sub, { size: 8, color: '#ffffff' }) : Texture.EMPTY;
    this.hudCenter.visible = true;
    this.hudSub.visible = !!sub;
  }

  /** Rebuild the sprites tied to the game's objects (online rollback replaced them). */
  /** Online rollback corrected a wrong guess (Lockstep.onCorrection): fade the jump out. */
  correction(phase: 'before' | 'after') {
    if (!this.smoothCorrections) return;
    for (const cv of this.carViews) {
      if (phase === 'before') cv.correctionBefore();
      else cv.correctionAfter();
    }
  }

  rebuild() {
    if (this.game) this.buildRound();
  }

  private buildRound() {
    const g = this.game!;
    for (const l of this.labels) l.sprite.destroy();
    this.labels = [];
    this.swipes = [];
    this.tilts = [];
    for (const gh of this.ghosts) gh.sp.destroy();
    this.ghosts = [];
    if (this.currentMap !== g.map) this.buildMap(g.map);
    // dynamic props tied to this round's physics bodies
    this.dynLayer.removeChildren();
    this.platforms = g.arena.platforms.map((p) => {
      const s = new Sprite(cached(`plate:${p.def.w}x${p.def.h}`, () => gridTexture(plateGrid(p.def.w, p.def.h), PROP_PAL)));
      s.anchor.set(0.5);
      s.scale.set(1 / ART_PPM);
      this.dynLayer.addChild(s);
      return s;
    });
    this.saws = g.arena.saws.map((sw) => {
      const s = new Sprite(cached(`saw:${sw.def.r}`, () => gridTexture(sawGrid(sw.def.r), PROP_PAL)));
      s.anchor.set(0.5);
      s.scale.set(1 / ART_PPM);
      this.dynLayer.addChild(s);
      return s;
    });
    this.ballSprites.clear();
    this.ghostSprites.clear();
    this.wallSprites = [];
    this.blocks.clear();
    for (const sp of this.itemSprites.values()) sp.destroy();
    this.itemSprites.clear();
    // Sudden-death lava belongs to the previous round: remove its sprites too.
    for (const c of this.fxLayer.removeChildren()) c.destroy();
    this.riseLiquid = null;
    this.carLayer.removeChildren();
    const sameCar = g.cars[0].def.id === g.cars[1].def.id;
    this.carViews = g.cars.map((c) => new CarView(c, sameCar && c.player === 1));
    for (const cv of this.carViews) this.carLayer.addChild(cv.root);
    this.ragdollSprites = [];
    this.particles.clear();
    this.snapCam = true;
  }

  private buildMap(map: MapDef) {
    this.currentMap = map;
    this.mapLayer.removeChildren();
    const art = generateTerrain(map);
    const terrain = new Sprite(cached(`terrain:${map.id}`, () => gridTexture(art.grid, art.palette)));
    terrain.position.set(art.x0, art.y0);
    terrain.scale.set(1 / art.ppm);
    if (art.back) {
      const back = new Sprite(cached(`terrainBack:${map.id}`, () => gridTexture(art.back!, art.palette)));
      back.position.set(art.x0, art.y0);
      back.scale.set(1 / art.ppm);
      this.mapLayer.addChild(back);
    }
    this.ambience.reset(map.theme);
    for (const l of art.lights) {
      const halo = new Sprite(cached(`halo:${l.r}`, () => gridTexture(haloGrid(l.r), [null, [255, 255, 255]])));
      halo.anchor.set(0.5);
      halo.tint = l.color;
      halo.scale.set(1 / ART_PPM);
      halo.position.set(l.x, l.y);
      this.mapLayer.addChild(halo);
      this.ambience.addLight(halo, l.mode);
    }

    // lava pools and decorative water
    this.liquids = [];
    const liqTex = (key: string, make: () => { w: number; h: number; rgba: Uint8ClampedArray }) => cached(key, () => { const t = make(); return rgbaTexture(t.w, t.h, t.rgba); });
    for (const [kind, list] of [['lava', map.lava ?? []], ['water', map.water ?? []]] as const) {
      for (const l of list) {
        const lv = new LiquidView(kind, l.w, l.h, liqTex, whiteTexture());
        lv.place(l.x, l.y);
        this.liquids.push(lv);
        this.mapLayer.addChild(lv.root);
      }
    }
    // Background props: planted behind the terrain edge (or in front when asked).
    const front: Sprite[] = [];
    this.beamSprites = [];
    for (const d of placedDecor(map)) {
      if (isPropDecor(d.kind)) continue; // pushable props are drawn as items
      const grid = decorGrid(d.kind, d.seed);
      const s = new Sprite(cached(`decor:${d.kind}:${d.seed}`, () => gridTexture(grid, DECOR_PAL)));
      s.anchor.set(grid.ox / grid.w, grid.oy / grid.h);
      const k = (d.s ?? 1) / ART_PPM;
      s.scale.set(d.flip ? -k : k, k);
      s.position.set(d.x, d.y + 2 / ART_PPM);
      // lights get a soft pixel halo behind them
      const glow = Ambience.glowOf(d.kind);
      let halo: Sprite | undefined;
      if (glow) {
        halo = new Sprite(cached(`halo:${glow.r}`, () => gridTexture(haloGrid(glow.r), [null, [255, 255, 255]])));
        halo.anchor.set(0.5);
        halo.tint = glow.color;
        halo.alpha = 0.28;
        halo.scale.set(k);
        halo.position.set(d.x, d.y - glow.y * k);
        if (d.front) front.push(halo);
        else this.mapLayer.addChild(halo);
      }
      const frames = d.kind === 'ufo' ? [0, 1, 2, 3].map((f) => cached(`decor:ufo:${f}`, () => gridTexture(decorGrid('ufo', f), DECOR_PAL))) : undefined;
      this.ambience.add(s, d.kind, d.x, d.y, grid.w, grid.h, d.s ?? 1, halo, frames);
      if (d.kind === 'beam') this.beamSprites.push(s);
      if (d.front) front.push(s);
      else this.mapLayer.addChild(s);
    }
    this.mapLayer.addChild(terrain);
    for (const s of front) this.mapLayer.addChild(s);
    for (const pad of map.pads ?? []) {
      const s = new Sprite(cached(`pad:${pad.w}`, () => gridTexture(padGrid(pad.w), PROP_PAL)));
      s.anchor.set(0.5, 4 / s.texture.height);
      s.scale.set(1 / ART_PPM);
      s.position.set(pad.x, pad.y);
      s.rotation = pad.angle ?? 0;
      this.mapLayer.addChild(s);
    }
    for (const sp of map.spikes ?? []) {
      const s = new Sprite(cached(`spikes:${sp.w}`, () => gridTexture(spikesGrid(sp.w), PROP_PAL)));
      s.anchor.set(0, 1);
      s.scale.set(1 / ART_PPM);
      s.position.set(sp.x, sp.y);
      this.mapLayer.addChild(s);
    }

    // Parallax background
    this.bgLayer.removeChildren();
    this.bgSprites = [];
    const theme = THEMES[map.theme];
    const sky = generateSky(theme, false);
    this.sky = new Sprite(cached(`sky:${map.theme}`, () => rgbaTexture(sky.w, sky.h, sky.rgba)));
    this.bgLayer.addChild(this.sky);
    if (theme.stars) {
      this.ambience.addStars(whiteTexture(), 26);
      this.bgLayer.addChild(this.ambience.stars);
    }
    this.bgLife ??= new BgLife(whiteTexture(), cached('halo:bg', () => gridTexture(haloGrid(8), [null, [255, 255, 255]])));
    this.bgLife.reset(BIRD_THEMES.has(map.theme));
    this.clouds = null;
    if (theme.clouds) {
      const cl = generateClouds(theme);
      this.clouds = new TilingSprite({ texture: cached(`clouds:${map.theme}`, () => rgbaTexture(cl.w, cl.h, cl.rgba)), width: 100, height: 100 });
      this.bgLayer.addChild(this.clouds);
    }
    this.bgLayer.addChild(this.bgLife.birds);
    theme.layers.forEach((spec, i) => {
      const layer = generateLayer(spec, theme);
      const tex = cached(`bg:${map.theme}:${i}`, () => rgbaTexture(layer.w, layer.h, layer.rgba));
      const ts = new TilingSprite({ texture: tex, width: 100, height: layer.h });
      const fill = new Graphics();
      fill.rect(0, 0, 1, 1).fill(toHex(layer.fill));
      this.bgLayer.addChild(fill, ts, this.bgLife!.add(ts, layer.w, layer.emitters));
      this.bgSprites.push({ sprite: ts, factor: layer.factor, bottom: layer.bottom, h: layer.h, fill, hang: spec.hang });
    });
  }

  private computeTargetCam(): Cam {
    const g = this.game!;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x: number, y: number, r: number) => {
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r);
    };
    for (const c of g.cars) {
      const p = c.chassis.getPosition();
      if (p.y < g.map.killY) add(p.x, p.y, 2.2);
    }
    for (const r of g.ragdolls) {
      const p = r.head.getPosition();
      if (p.y < g.map.bounds.y1 && p.y > g.map.bounds.y0) add(p.x, p.y, 1);
    }
    if (!isFinite(x0)) {
      const b = g.map.bounds;
      x0 = b.x0; x1 = b.x1; y0 = b.y0; y1 = b.y1;
    }
    const W = this.app.screen.width, H = this.app.screen.height;
    const b = g.map.bounds;
    const maxZoom = H / 8.5;
    const minZoom = Math.max(W / (b.x1 - b.x0), H / (b.y1 - b.y0)) * 0.98;
    // Keep the action above the touch buttons on phones.
    const bottomPad = this.showTouch ? H * 0.16 : 0;
    const cam = fitCamera({ x0, y0, x1, y1 }, W, H - bottomPad, b, { margin: 3.2, minZoom: Math.min(minZoom, maxZoom), maxZoom, topPad: 2 });
    cam.y += bottomPad / 2 / cam.zoom;
    return cam;
  }

  render(realDt: number) {
    const g = this.game;
    if (!g) return;
    this.time += realDt;
    const simDt = realDt * g.stepper.timeScale;
    const alpha = g.stepper.alpha;
    const W = this.app.screen.width, H = this.app.screen.height;

    // camera
    const target = this.computeTargetCam();
    if (this.snapCam) {
      this.cam = target;
      this.snapCam = false;
    } else this.cam = lerpCam(this.cam, target, 1 - Math.exp(-realDt * 3.2));
    this.trauma = Math.max(0, this.trauma - realDt * 1.6);
    const sh = this.trauma * this.trauma;
    const shx = (Math.sin(this.time * 61) + Math.sin(this.time * 37)) * 0.5 * sh * 14;
    const shy = (Math.sin(this.time * 53 + 1) + Math.sin(this.time * 29)) * 0.5 * sh * 14;
    const z = this.cam.zoom;
    this.world.scale.set(z);
    this.world.position.set(W / 2 - this.cam.x * z + shx, H / 2 - this.cam.y * z + shy);
    this.world.rotation = 0;

    // background
    const ps = this.pixelScale;
    if (this.sky) {
      this.sky.width = W;
      this.sky.height = H;
    }
    if (this.clouds) {
      // clouds drift slowly and sit a touch behind the farthest hills in parallax
      this.clouds.width = W;
      this.clouds.height = H;
      this.clouds.tileScale.set(W / 320, H / 180);
      this.clouds.tilePosition.x = -((this.time * 3 + this.cam.x * 0.4) % 320);
    }
    {
      const z2 = this.cam.zoom;
      const view = { x0: this.cam.x - W / 2 / z2, x1: this.cam.x + W / 2 / z2, y0: this.cam.y - H / 2 / z2, y1: this.cam.y + H / 2 / z2 };
      const cars = g.cars.map((c) => {
        const p = c.chassis.getPosition(), v = c.chassis.getLinearVelocity();
        return { x: p.x, y: p.y, vx: v.x, vy: v.y };
      });
      this.ambience.update(realDt, this.time, cars, view, { w: W, h: H, ps });
    }
    const b = g.map.bounds;
    const cy = (b.y0 + b.y1) / 2;
    for (const l of this.bgSprites) {
      const s = l.sprite;
      s.tileScale.set(ps);
      s.width = W;
      s.height = l.h * ps;
      const yOff = -(this.cam.y - cy) * z * l.factor * 0.6;
      s.y = Math.round(H * l.bottom - l.h * ps + yOff);
      s.tilePosition.x = Math.round(-(this.cam.x * z * l.factor) - shx * l.factor);
      if (l.hang) {
        l.fill.position.set(0, 0);
        l.fill.scale.set(W, Math.max(0, s.y + 1));
      } else {
        l.fill.position.set(0, s.y + s.height - 1);
        l.fill.scale.set(W, Math.max(0, H - s.y - s.height + 2));
      }
    }

    this.bgLife?.update(this.time, ps, W, H);

    // cars
    for (const cv of this.carViews) cv.sync(alpha, this.time, realDt);
    // dust & boost particles
    for (const c of g.cars) this.carFx(c, simDt);

    // ragdolls
    while (this.ragdollSprites.length < g.ragdolls.length) {
      const r = g.ragdolls[this.ragdollSprites.length];
      const cv = this.carViews[r.player];
      const head = new Sprite(cv.head.texture);
      head.anchor.set(0.5);
      head.scale.set(r.facing / ART_PPM, 1 / ART_PPM);
      const torso = new Sprite(cv.torso.texture);
      torso.anchor.set(0.5);
      torso.scale.set(r.facing / ART_PPM, 1 / ART_PPM);
      this.carLayer.addChild(torso, head);
      this.ragdollSprites.push({ head, torso });
    }
    g.ragdolls.forEach((r, i) => {
      const sp = this.ragdollSprites[i];
      const bs = [r.head, r.torso];
      [sp.head, sp.torso].forEach((s, k) => {
        const p = r.prev[k], cur = bs[k].getPosition();
        s.position.set(lerp(p.x, cur.x, alpha), lerp(p.y, cur.y, alpha));
        s.rotation = lerpAngle(p.a, bs[k].getAngle(), alpha);
      });
    });

    // dynamic props
    g.arena.platforms.forEach((p, i) => {
      const pos = p.body.getPosition();
      this.platforms[i].position.set(pos.x, pos.y);
    });
    g.arena.saws.forEach((sw, i) => {
      const pos = sw.body.getPosition();
      this.saws[i].position.set(pos.x, pos.y);
      this.saws[i].rotation = sw.body.getAngle();
    });
    const liveBalls = new Set<object>();
    for (const bl of g.arena.balls) {
      liveBalls.add(bl.body);
      let sp = this.ballSprites.get(bl.body);
      if (!sp) {
        const grid = bl.look === 'snow' ? shotGrid('snowball', bl.r, ART_PPM) : ballGrid(bl.r, ART_PPM);
        sp = new Sprite(cached(`ball:${bl.look}:${bl.r.toFixed(2)}`, () => gridTexture(grid, DECOR_PAL)));
        sp.anchor.set(0.5);
        sp.scale.set(1 / ART_PPM);
        this.dynLayer.addChild(sp);
        this.ballSprites.set(bl.body, sp);
      }
      const pos = bl.body.getPosition();
      sp.position.set(pos.x, pos.y);
      sp.rotation = bl.body.getAngle();
    }
    for (const [k, sp] of this.ballSprites) if (!liveBalls.has(k)) {
      sp.destroy();
      this.ballSprites.delete(k);
    }
    this.renderSudden(simDt);
    const live = new Set<object>();
    for (const bl of g.arena.blocks) {
      live.add(bl.body);
      let s = this.blocks.get(bl.body);
      if (!s) {
        if (bl.style === 'toy') {
          const grid = decorGrid('block', bl.seed);
          s = new Sprite(cached(`decor:block:${bl.seed % 9}`, () => gridTexture(decorGrid('block', bl.seed % 9), DECOR_PAL)));
          s.anchor.set(0.5);
          s.scale.set(bl.size / (grid.w - 2));
        } else {
          const style = bl.style === 'meteor' ? 'stone' : bl.style;
          s = new Sprite(cached(`crate:${bl.size}:${style}`, () => gridTexture(crateGrid(bl.size, ART_PPM, style), PROP_PAL)));
          s.anchor.set(0.5);
          s.scale.set(1 / ART_PPM);
        }
        this.dynLayer.addChild(s);
        this.blocks.set(bl.body, s);
      }
      const p = bl.body.getPosition();
      s.position.set(p.x, p.y);
      s.rotation = bl.body.getAngle();
      if (bl.style === 'meteor' && bl.body.getLinearVelocity().length() > 5) {
        for (let i = 0; i < 2; i++) this.particles.spawn(p.x + (Math.random() - 0.5) * bl.size, p.y - bl.size * 0.4, { vy: -2, life: 0.35, size: 0.2, color: Math.random() > 0.4 ? 0xff7020 : 0xffd040 });
      }
    }
    for (const [k, s] of this.blocks) if (!live.has(k)) {
      s.destroy();
      this.blocks.delete(k);
    }
    for (const lv of this.liquids) lv.update(simDt, this.time, this.particles);
    if (g.arena.riseBody) {
      if (!this.riseLiquid) {
        const liqTex = (key: string, make: () => { w: number; h: number; rgba: Uint8ClampedArray }) => cached(key, () => { const t = make(); return rgbaTexture(t.w, t.h, t.rgba); });
        this.riseLiquid = new LiquidView(g.arena.riseKind === 'flood' ? 'water' : 'lava', b.x1 - b.x0 + 40, 60, liqTex, whiteTexture());
        this.fxLayer.addChild(this.riseLiquid.root);
      }
      this.riseLiquid.place(b.x0 - 20, g.arena.riseY);
      this.riseLiquid.update(simDt, this.time, this.particles);
    }

    this.renderAbilities(alpha, simDt);
    this.particles.update(simDt);
    this.ringGfx.clear();
    for (const r of this.rings) {
      r.t += simDt;
      const k = r.t / 0.45;
      if (k >= 0 && k < 1) this.ringGfx.circle(r.x, r.y, 0.5 + k * ((r.r ?? 5) - 0.5)).stroke({ color: r.color ?? 0xfff6c0, width: 0.35 * (1 - k), alpha: 1 - k });
    }
    this.rings = this.rings.filter((r) => r.t < 0.45);
    if (this.debug) drawPhysicsDebug(this.debugGfx, g.world);
    else this.debugGfx.clear();

    // flash
    this.flashA = Math.max(0, this.flashA - realDt * 2.2);
    this.flash.clear();
    if (this.flashA > 0) this.flash.rect(0, 0, W, H).fill({ color: 0xffffff, alpha: this.flashA });

    this.renderHud(realDt);
    this.renderLabels(realDt);
    this.renderTouch();
  }

  private carFx(c: Car, dt: number) {
    if (dt <= 0) return;
    for (let i = 0; i < c.wheels.length; i++) {
      const w = c.wheels[i];
      const r = c.def.wheels[i].r;
      const slip = Math.abs(w.getAngularVelocity() * r - w.getLinearVelocity().x);
      let touching = false;
      for (let ce = w.getContactList(); ce; ce = ce.next!) if (ce.contact.isTouching()) { touching = true; break; }
      if (touching && slip > 3 && Math.random() < 0.5) {
        const p = w.getPosition();
        const back = -Math.sign(w.getAngularVelocity());
        const dust = DUST[this.game!.map.theme] ?? 0xc8b8a0;
        this.particles.spawn(p.x + back * r * 0.6, p.y + r * 0.8, { vx: back * (2 + Math.random() * 3), vy: -1.5 - Math.random() * 2, g: 6, drag: 2, life: 0.5, size: 0.16, color: dust, spin: 3 });
      }
    }
    if (c.alive && c.input !== 0 && Math.random() < 0.18) {
      const p = c.chassis.getWorldPoint({ x: -1.45 * c.facing, y: 0.1 });
      this.particles.spawn(p.x, p.y, { vx: -c.facing * 1.5, vy: -0.8, life: 0.7, size: 0.22, color: 0x9a96a4, drag: 1.5, g: -2 });
    }
    if (c.alive && c.def.fx && c.invisT <= 0) this.emitFx(c, dt);
    if (c.alive && (c.def.drive === 'runners' || c.def.drive === 'hover')) this.emitDrive(c, dt);
    if (c.boosting && Math.random() < 0.8) {
      const fwd = c.chassis.getWorldVector({ x: c.facing, y: 0 });
      const p = c.chassis.getWorldPoint({ x: -1.6 * c.facing, y: 0 });
      this.particles.spawn(p.x, p.y, { vx: -fwd.x * 8, vy: -fwd.y * 8 + (Math.random() - 0.5) * 2, life: 0.35, size: 0.2, color: Math.random() > 0.5 ? 0xffc040 : 0xff6020, drag: 3 });
    }
  }

  /** Runners throw up a spray of snow when they slide fast; a hover cushion blows dust off the ground under it. */
  private emitDrive(c: Car, dt: number) {
    const v = c.chassis.getLinearVelocity(), sp = Math.hypot(v.x, v.y);
    const hover = c.def.drive === 'hover';
    for (let i = 0; i < c.wheels.length; i++) {
      const w = c.wheels[i];
      let touching = false;
      for (let ce = w.getContactList(); ce; ce = ce.next!) if (ce.contact.isTouching()) { touching = true; break; }
      if (!touching) continue;
      const rate = hover ? 10 : Math.max(0, sp - 3) * 2.2;
      if (Math.random() > rate * dt) continue;
      const p = w.getPosition(), r = c.def.wheels[i].r;
      const back = hover ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(v.x || 1);
      const col = hover ? (DUST[this.game!.map.theme] ?? 0xc8b8a0) : Math.random() < 0.6 ? 0xffffff : 0xd8ecff;
      this.particles.spawn(p.x + back * r * 0.5, p.y + r * 0.85, {
        vx: back * (hover ? 2.5 + Math.random() * 2 : 1 + Math.random() * 2) + v.x * 0.2, vy: -(hover ? 0.3 : 1.2) - Math.random() * 1.2,
        g: hover ? 0 : 5, drag: 2.5, life: hover ? 0.45 : 0.55, size: hover ? 0.18 : 0.13, color: col, grow: hover ? 1.2 : 0, alpha: hover ? 0.6 : 1,
      });
    }
  }

  /** Particles of a car's animated effects: smoke and steam swell and rise, wisps stream back, trails hang in the air. */
  private emitFx(c: Car, dt: number) {
    const cv = this.carViews[c.player];
    c.def.fx!.forEach((e, i) => {
      if (e.kind === 'bolt' || e.kind === 'beam') return;
      const P = FX_PARAMS[e.kind];
      const rate = (e.rate ?? 1) * P.rate;
      if (Math.random() > rate * dt) return;
      const s = e.size ?? 0.2;
      const [ux, uy] = fxDir(e);
      let lx = e.at[0], ly = e.at[1];
      if (e.kind === 'rain' && e.to) { const k = Math.random(); lx += (e.to[0] - lx) * k; ly += (e.to[1] - ly) * k; }
      const p = c.chassis.getWorldPoint(new Vec2(lx * c.facing, ly));
      const d = c.chassis.getWorldVector(new Vec2(ux * c.facing, uy));
      const v = c.chassis.getLinearVelocity();
      const sp = P.speed * (0.7 + Math.random() * 0.6), j = (Math.random() - 0.5) * P.jitter;
      const [col, hi] = cv?.fxCol[i] ?? [0xffffff, 0xffffff];
      this.particles.spawn(p.x + (Math.random() - 0.5) * s * 0.4, p.y + (Math.random() - 0.5) * s * 0.4, {
        vx: d.x * sp - d.y * j + v.x * P.carry, vy: d.y * sp + d.x * j + v.y * P.carry,
        life: P.life * (0.8 + Math.random() * 0.4), size: s * P.size, color: Math.random() < 0.5 ? col : hi,
        g: P.g, drag: P.drag, grow: P.grow, shrink: P.grow === 0, spin: P.spin * (Math.random() - 0.5), alpha: P.alpha,
      });
    });
  }

  private renderHud(dt: number) {
    const g = this.game!;
    const W = this.app.screen.width, H = this.app.screen.height;
    const ps = this.pixelScale;
    const key = `${g.match.scores[0]}:${g.match.scores[1]}`;
    if (key !== this.scoreKey) {
      this.scoreKey = key;
      this.hudScore[0].texture = pixelText(String(g.match.scores[0]), { size: 12, color: PLAYER_COLORS[0] });
      this.hudScore[1].texture = pixelText(':', { size: 12 });
      this.hudScore[2].texture = pixelText(String(g.match.scores[1]), { size: 12, color: PLAYER_COLORS[1] });
    }
    const top = Math.round(4 * ps * 0.5);
    this.hudScore.forEach((s, i) => {
      s.scale.set(ps);
      s.position.set(Math.round(W / 2 + (i - 1) * 16 * ps), top);
    });
    let tt: string;
    if (g.suddenDeath) tt = g.arena.sudden ? SUDDEN_INFO[g.arena.riseBody ? g.arena.riseKind : g.arena.sudden].name.toUpperCase() + '!' : 'РАПТОВА СМЕРТЬ';
    else {
      const t = Math.ceil(g.timeLeft);
      tt = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    }
    tt += `   до ${g.cfg.target}`;
    if (tt !== this.lastTimerText) {
      this.lastTimerText = tt;
      this.hudTimer.texture = pixelText(tt, { size: 9, color: g.suddenDeath ? '#ff8040' : '#ffffff' });
    }
    this.hudTimer.scale.set(Math.max(1, ps - 1));
    this.hudTimer.alpha = 0.9;
    this.hudTimer.position.set(Math.round(W / 2), top + 15 * ps);

    if (this.centerT > 0) {
      this.centerT -= dt;
      this.hudCenter.scale.set(ps * 1.5);
      this.hudCenter.position.set(Math.round(W / 2), Math.round(H * 0.38));
      this.hudSub.scale.set(ps);
      this.hudSub.position.set(Math.round(W / 2), Math.round(H * 0.38 + 16 * ps));
      if (this.centerT <= 0) {
        this.hudCenter.visible = false;
        this.hudSub.visible = false;
      }
    }
  }

  private actionIcon(icon: string): Text {
    let t = this.actionIcons.get(icon);
    if (!t) {
      t = new Text({ text: icon, style: { fontSize: ACTION_ICON_PX, fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif', fill: 0xffffff } });
      t.anchor.set(0.5);
      this.actionIcons.set(icon, t);
    }
    return t;
  }

  /** The phrase for a player's action: at the top of the screen on that player's side, one at a time. */
  private showLabel(player: number, text: string, color: string) {
    for (const l of this.labels) if (l.player === player) l.sprite.destroy();
    this.labels = this.labels.filter((l) => l.player !== player);
    const sp = new Sprite(pixelText(text, { size: 8, color }));
    sp.anchor.set(player === 0 ? 0 : 1, 0);
    this.labelLayer.addChild(sp);
    this.labels.push({ player, sprite: sp, t: 0 });
  }

  private renderLabels(dt: number) {
    const ps = this.pixelScale;
    const W = this.app.screen.width;
    const sc = Math.max(1, ps - 1);
    this.labels = this.labels.filter((l) => {
      l.t += dt;
      if (!this.game || l.t >= LABEL_DUR) {
        l.sprite.destroy();
        return false;
      }
      l.sprite.scale.set(sc);
      // clear of the pause button on the left; the score sits in the middle
      l.sprite.position.set(l.player === 0 ? 56 : W - 10, Math.round(2 * ps + 4));
      l.sprite.alpha = Math.min(1, l.t / 0.1, (LABEL_DUR - l.t) / 0.35);
      return true;
    });
  }

  /** A copy of the car's bodywork where it stands now, tinted, that fades out. */
  private ghost(player: number, tint: number, alpha: number, dur: number) {
    const cv = this.carViews[player];
    if (!cv) return;
    const sp = new Sprite(cv.sprite.texture);
    sp.anchor.copyFrom(cv.sprite.anchor);
    sp.position.copyFrom(cv.body.position);
    sp.rotation = cv.body.rotation;
    sp.scale.set(cv.body.scale.x / CAR_PPM, cv.body.scale.y / CAR_PPM);
    sp.tint = tint;
    sp.alpha = alpha;
    this.carLayer.addChildAt(sp, 0);
    this.ghosts.push({ sp, t: 0, dur, a0: alpha });
  }

  /** Looks that last as long as an action does, where the car alone would not show it. */
  private statusFx(fx: Graphics, c: Car) {
    const p = c.position;
    const t = this.time;
    if (c.nitroT > 0) {
      // a jet of fire out of the back while the burst lasts
      const f = c.forward();
      for (let i = 0; i < 3; i++) this.particles.spawn(p.x - f.x * 1.7, p.y - f.y * 1.7, { vx: -f.x * (9 + Math.random() * 4), vy: -f.y * 9 + (Math.random() - 0.5) * 2, life: 0.3, size: 0.26, color: i ? 0xff7020 : 0xffe060, drag: 3 });
    }
    if (c.slideT > 0 && Math.random() < 0.8) {
      // frictionless: icy sparkle streaks off the bottom
      const v = c.chassis.getLinearVelocity();
      this.particles.spawn(p.x + (Math.random() - 0.5) * 2, p.y + 0.6, { vx: -v.x * 0.3, vy: -0.5, life: 0.4, size: 0.12, color: Math.random() < 0.5 ? 0xffffff : 0x9ae8ff, drag: 2 });
    }
    if (c.lowGravT > 0 && Math.random() < 0.35) {
      // low gravity: motes drift up slowly round the car
      this.particles.spawn(p.x + (Math.random() - 0.5) * 3, p.y + 0.5, { vy: -0.8, life: 1, size: 0.1, color: Math.random() < 0.5 ? 0xffffff : 0xdce4ff, g: -0.5 });
    }
    if (c.bounceT > 0 && Math.random() < 0.15) {
      this.particles.spawn(p.x + (Math.random() - 0.5) * 2.4, p.y + (Math.random() - 0.5) * 1.2, { life: 0.35, size: 0.14, color: 0x8cff5a });
    }
    if (c.heavyT > 0) {
      // weight: a dark shadow pressed under it, grit squeezed out from under the wheels
      fx.ellipse(p.x, p.y + 0.85, 1.9, 0.22).fill({ color: 0x14101e, alpha: 0.3 });
      if (!c.inAir && Math.random() < 0.3) {
        const dust = DUST[this.game!.map.theme] ?? 0xc8b8a0;
        const w = c.wheels[Math.floor(Math.random() * c.wheels.length)];
        if (w) {
          const q = w.getPosition(), sx = Math.random() < 0.5 ? -1 : 1;
          this.particles.spawn(q.x + sx * 0.3, q.y + 0.35, { vx: sx * (1 + Math.random() * 1.5), vy: -1 - Math.random(), g: 10, life: 0.35, size: 0.09, color: Math.random() < 0.5 ? dust : shadeHex(dust, 0.7) });
        }
      }
    }
    if (c.shellT > 0) {
      // the shell: a dome over the car
      const pts: number[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI + (i / 16) * Math.PI;
        pts.push(p.x + Math.cos(a) * 2, p.y + 0.6 + Math.sin(a) * 2.1);
      }
      fx.poly(pts).fill({ color: 0x6a8a3a, alpha: 0.22 }).stroke({ color: 0xc8e090, width: 0.1, alpha: 0.7 });
    }
    if (c.liftT > 0) {
      // the saucer's tractor beam: a cone of light from it down onto the car it lifts
      const ufo = this.game!.cars[1 - c.player];
      if (ufo?.alive && ufo.ability?.kind === 'beam') {
        const u = ufo.position;
        if (Math.hypot(u.x - p.x, u.y - p.y) < 12) {
          const a = 0.18 + 0.08 * Math.sin(t * 14);
          fx.poly([u.x - 0.4, u.y, u.x + 0.4, u.y, p.x + 1.8, p.y + 0.8, p.x - 1.8, p.y + 0.8]).fill({ color: 0x8cff5a, alpha: a });
        }
      }
    }
    if (c.strikeT > 0 && c.strikeFx) {
      // the lunge: tinted afterimages trail the car; a sting crackles at the nose
      const col = STRIKE_COL[c.strikeFx] ?? 0xffffff;
      if ((this.ghostTick[c.player] -= 1 / 60) <= 0) {
        this.ghostTick[c.player] = 0.05;
        this.ghost(c.player, col, 0.35, 0.2);
      }
      if (c.strikeFx === 'sting' && Math.random() < 0.6) {
        const f = c.forward(), dir = Math.sign(f.x) || c.facing;
        const at: [number, number] = [p.x + dir * 1.7, p.y - 0.1];
        const to: [number, number] = [at[0] + dir * (0.5 + Math.random() * 0.4), at[1] + (Math.random() - 0.5) * 0.8];
        const pts = boltPts(at, to, 4, 0.18, Math.floor(t * 30));
        fx.moveTo(pts[0][0], pts[0][1]);
        for (const q of pts.slice(1)) fx.lineTo(q[0], q[1]);
        fx.stroke({ width: 0.07, color: 0xfff060, alpha: 0.9 });
      }
    }
  }

  /** Melee smears, body tilts and fading afterimages. */
  private renderSwipes(fx: Graphics, dt: number) {
    const g = this.game!;
    this.swipes = this.swipes.filter((s) => (s.t += dt) < SWIPE_DUR);
    for (const s of this.swipes) {
      const c = g.cars[s.player];
      if (!c?.alive) continue;
      const k = s.t / SWIPE_DUR;
      const dir = (Math.sign(c.forward().x) || c.facing) * s.side;
      const p = c.position;
      const cx = p.x + dir * 1.2, cy = p.y - 0.2;
      // a thin crescent that sweeps through the blow and thins out
      const [a0, a1] = s.up ? [0.6, -1.2] : [-0.8, 0.6];
      const head = a0 + (a1 - a0) * Math.min(1, k * 2.2), tail = a0 + (a1 - a0) * Math.max(0, k * 2.2 - 0.9);
      const r = 1.1, w = 0.22 * (1 - k);
      const pts: number[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = tail + ((head - tail) * i) / 8;
        pts.push(cx + dir * Math.cos(a) * (r + w), cy + Math.sin(a) * (r + w));
      }
      for (let i = 8; i >= 0; i--) {
        const a = tail + ((head - tail) * i) / 8;
        pts.push(cx + dir * Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      fx.poly(pts).fill({ color: 0xffffff, alpha: 0.75 * (1 - k) });
    }
    this.tilts = this.tilts.filter((tl) => (tl.t += dt) < 0.28);
    for (const tl of this.tilts) {
      const cv = this.carViews[tl.player], c = g.cars[tl.player];
      if (cv && c) cv.body.rotation -= c.facing * 0.22 * Math.sin((tl.t / 0.28) * Math.PI);
    }
    this.ghosts = this.ghosts.filter((gh) => {
      gh.t += dt;
      if (gh.t >= gh.dur) {
        gh.sp.destroy();
        return false;
      }
      gh.sp.alpha = gh.a0 * (1 - gh.t / gh.dur);
      return true;
    });
  }

  private renderTouch() {
    const t = this.touchLayer;
    t.clear();
    this.touchLabels.removeChildren();
    if (!this.showTouch) return;
    for (const z of this.input.zones) {
      // One device, one car: the solo layout's buttons drive this device's seat.
      const seat = this.input.solo ? this.localSlot : z.player;
      if (z.btn === 'action' && this.game && !this.game.cars[seat]?.hasAction) continue;
      const pressed = this.input.touch[z.player][z.btn];
      const col = toHex(hex(PLAYER_COLORS[seat]));
      const pad = 6;
      t.roundRect(z.x + pad, z.y + pad, z.w - pad * 2, z.h - pad * 2, 14).fill({ color: pressed ? col : 0x000000, alpha: pressed ? 0.4 : 0.1 });
      t.roundRect(z.x + pad, z.y + pad, z.w - pad * 2, z.h - pad * 2, 14).stroke({ color: col, alpha: 0.55, width: 3 });
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
      const s = Math.min(z.w, z.h) * 0.2;
      if (z.btn === 'action') {
        const car = this.game?.cars[seat];
        const k = car ? car.abilityCharge : 1;
        const inner = z.h - pad * 2 - 6;
        t.roundRect(z.x + pad + 3, z.y + pad + 3 + inner * (1 - k), z.w - pad * 2 - 6, inner * k, 10).fill({ color: col, alpha: k >= 1 ? 0.45 : 0.18 });
        // the action's own icon: what it does, not a generic star
        const icon = this.actionIcon(car?.ability ? abilityIcon(car.ability) : '★');
        icon.position.set(cx, cy);
        icon.scale.set((s * 2.1) / ACTION_ICON_PX);
        icon.alpha = pressed || k >= 1 ? 1 : 0.45;
        this.touchLabels.addChild(icon);
        continue;
      }
      const d = z.btn === 'left' ? -1 : 1;
      t.poly([cx + d * s, cy, cx - d * s * 0.7, cy - s, cx - d * s * 0.7, cy + s]).fill({ color: 0xffffff, alpha: pressed ? 0.95 : 0.6 });
    }
  }
}

