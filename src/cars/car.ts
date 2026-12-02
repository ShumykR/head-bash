import { World, Body, Polygon, Circle, WheelJoint, RopeJoint, RevoluteJoint, Vec2, Fixture } from 'planck';
import { CAT, MASK, STEP_DT, DEFAULT_GRAVITY } from '../physics/constants';

/** Tuning knobs shared by all cars. */
/** wheelieSlope: slope (rad) at which the wheelie assist has faded out completely. */
export const TUNE = { groundTilt: 1.6, maxSpin: 7.5, selfRight: 14, wheelieSlope: 0.4 };
/** Wall riding: grip force on a vertical wall (× weight), and the speed along the surface where it starts / is full. */
export const WALL_GRIP = { force: 1.0, from: 3, full: 7, /** share of the force that already works at a standstill (climbing out of a pit) */ low: 0.8 };
const SELF_RIGHT = TUNE.selfRight;
import type { FixtureTag } from '../physics/tags';
import type { AbilityDef, CarDef, Pt, WheelDef } from './types';
import { abilityOf, abilityCd } from '../game/abilities';

export interface BodyState { x: number; y: number; a: number }

const wrapAngle = (a: number) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};

/** Sway of sprung links (tails, ears, booms): natural frequency, Hz, and damping ratio. */
const LINK_HZ = 2.6;
const LINK_DAMPING = 0.22;
/** How hard a track belt evens out its road wheels' spin each step (0..1). */
const TRACK_COUPLING = 0.35;

/**
 * A spawned car: chassis + wheels joined by WheelJoints (spring suspension + motor).
 * Car-local geometry faces +x; `facing = -1` mirrors it.
 */
export class Car {
  readonly chassis: Body;
  readonly wheels: Body[] = [];
  readonly joints: WheelJoint[] = [];
  readonly drive: boolean[] = [];
  headFixture: Fixture | null = null;
  /** Body the head sensor sits on (the chassis, or a link the driver rides). */
  headBody!: Body;
  alive = true;
  /** -1, 0, +1 world direction requested this step. */
  input = 0;
  /** Hold the brakes (countdown). */
  locked = false;
  boostFuel: number;
  boosting = false;
  /** The booster is lit this step (double tap of the drive button held, or the bot's decision): it burns while it is (and there is fuel). */
  boostHeld = false;
  /** Seconds the car has been stuck upside down. */
  flipTimer = 0;
  private flipDir = 1;
  /** Number of wheels touching something this step. */
  wheelsOnGround = 0;
  /** Unit normal of the ground the wheels stand on (pointing away from it), if any. */
  groundNormal: Vec2 | null = null;
  chassisTouching = false;
  /** A hinged piece (neck, arm, trailer) is touching something. */
  linkTouching = false;
  /** Special action and its runtime state. */
  readonly ability: AbilityDef | null;
  /** Seconds until the ability is ready again. */
  abilityCd = 1.5;
  shieldT = 0;
  flyT = 0;
  nitroT = 0;
  /** Ghost mode: passes through the other car and shots. */
  phaseT = 0;
  /** Engine dead (frozen / zapped). */
  stunT = 0;
  stunLook: 'ice' | 'zap' | 'web' = 'ice';
  /** Floating in a bubble. */
  liftT = 0;
  /** Swinging weight on a chain, if the car has one. */
  readonly flail: Body | null = null;
  /** Moving pieces on hinges (see LinkDef), in def.links order. */
  readonly links: Body[] = [];
  readonly linkJoints: RevoluteJoint[] = [];
  /** Spring-damper constants of sprung links (stiffness, damping, torque cap), by link index. */
  private readonly linkSprings: ({ k: number; c: number; max: number } | undefined)[] = [];
  /** Trim links: they never collide (see LinkDef.trim). */
  private readonly trim = new Set<Body>();
  /** Wheels of the links (trailers): [body, link index, wheel def]. */
  readonly linkWheels: { body: Body; link: number; def: WheelDef; groundT?: number }[] = [];
  /** A moving piece pulls the car (a horse): the car's own wheels roll free. */
  readonly pulled: boolean;
  /** Previous-step transforms of links, then link wheels (render interpolation). */
  prevExtra: BodyState[] = [];
  /** Diving after a mid-air slam; the shockwave fires on landing. */
  slamming = false;
  /** Seconds before a stomp jump arms its landing shockwave. */
  stompDelay = 0;
  /** Strike window after a dash-type action: the first car hit gets `strikeFx`. */
  strikeT = 0;
  strikeFx: 'sting' | 'gore' | 'flip' | 'bump' | 'bite' | 'fist' | null = null;
  /** Rubber body (jelly). */
  bounceT = 0;
  /** Queued hops (hydraulics) / dashes (frenzy). */
  hops = 0;
  hopT = 0;
  hopKind: 'hydraulics' | 'frenzy' = 'hydraulics';
  /** Moon gravity, gliding. */
  lowGravT = 0;
  glideT = 0;
  /** DRS: more top speed and torque. */
  turboT = 0;
  /** Frictionless belly slide. */
  slideT = 0;
  /** Four times heavier chassis. */
  heavyT = 0;
  /** Hiding in the shell: no driving, heavy, can't lose the head. */
  shellT = 0;
  /** Shots bounce back. */
  reflectT = 0;
  /** Nearly invisible. */
  invisT = 0;
  /** Controls reversed (howl). */
  confuseT = 0;
  /** Frozen mid-air in a stasis field. */
  stasisT = 0;
  /** Engine strangled: ink / tar (speed multiplier while > 0). */
  slowT = 0;
  /** Flat tyres after a spike strip. */
  flatT = 0;
  /** Puffed up (blast fish), render scale. */
  puffT = 0;
  /** Medkit trait already used this round. */
  medkitUsed = false;
  /** Seconds to the next spilled item (spill trait). */
  spillT = 1.5;
  /** Seconds before a passive contact effect (quills / shock) can fire again. */
  touchCd = 0;
  /** Recent chassis positions for the time loop (one sample every 5 steps). */
  history: { x: number; y: number; a: number }[] = [];
  private histTick = 0;
  /** Previous-step transforms for render interpolation. */
  prev: BodyState[] = [];
  private readonly restAnchors: Vec2[] = [];

  constructor(
    readonly world: World,
    readonly def: CarDef,
    readonly player: number,
    x: number,
    y: number,
    readonly facing: 1 | -1,
  ) {
    const f = facing;
    const m = (p: Pt) => new Vec2(p[0] * f, p[1]);
    const group = -(player + 1);
    this.pulled = !!def.links?.some((l) => l.wheels?.some((w) => w.drive === true));
    this.chassis = world.createBody({ type: 'dynamic', position: new Vec2(x, y), angularDamping: 0.05 });
    const chassisTag: FixtureTag = { kind: 'car', player, part: 'chassis' };
    for (const p of def.body) {
      if (p.deco) continue;
      this.chassis.createFixture({
        shape: new Polygon(p.pts.map(m)),
        density: p.density ?? def.density,
        friction: p.friction ?? 0.5,
        restitution: def.restitution ?? 0.05,
        filterGroupIndex: group,
        filterCategoryBits: CAT.CAR,
        filterMaskBits: MASK.CAR,
        userData: chassisTag,
      });
    }
    if (def.com) {
      const md = { mass: 0, center: new Vec2(), I: 0 };
      this.chassis.getMassData(md);
      const ic = md.I - md.mass * md.center.lengthSquared();
      const center = new Vec2(md.center.x + def.com[0] * f, md.center.y + def.com[1]);
      this.chassis.setMassData({ mass: md.mass, center, I: ic + md.mass * center.lengthSquared() });
    }

    const wheelTag: FixtureTag = { kind: 'car', player, part: 'wheel' };
    for (const wd of def.wheels) {
      const wp = new Vec2(x + wd.x * f, y + wd.y);
      const wb = world.createBody({ type: 'dynamic', position: wp, angularDamping: 0.4 });
      wb.createFixture({
        shape: new Circle(wd.r),
        density: wd.density ?? 1.2,
        friction: this.tireGrip,
        restitution: 0.1,
        filterGroupIndex: group,
        filterCategoryBits: CAT.CAR,
        filterMaskBits: MASK.CAR,
        userData: wheelTag,
      });
      const j = world.createJoint(
        new WheelJoint(
          {
            enableMotor: true,
            maxMotorTorque: 0,
            motorSpeed: 0,
            frequencyHz: def.suspension.hz,
            dampingRatio: def.suspension.damping,
          },
          this.chassis,
          wb,
          wp,
          new Vec2(0, 1),
        ),
      )!;
      this.wheels.push(wb);
      this.joints.push(j);
      this.drive.push(wd.drive ?? true);
      this.restAnchors.push(new Vec2(wd.x * f, wd.y));
    }
    (def.links ?? []).forEach((ld, li) => {
      // The link's body shares the car's origin at rest, so its polygons are plain car-local coordinates.
      const lb = world.createBody({ type: 'dynamic', position: new Vec2(x, y), angularDamping: ld.spin ? 0 : 0.6 });
      for (const p of ld.polys) {
        if (p.deco) continue;
        lb.createFixture({
          shape: new Polygon(p.pts.map(m)),
          density: p.density ?? ld.density ?? 0.5,
          friction: p.friction ?? 0.4,
          restitution: 0.05,
          filterGroupIndex: group,
          filterCategoryBits: CAT.CAR,
          filterMaskBits: ld.trim ? 0 : MASK.CAR,
          userData: chassisTag,
        });
      }
      if (ld.trim) this.trim.add(lb);
      const parent = ld.to !== undefined ? this.links[ld.to] : this.chassis;
      const jd: Record<string, unknown> = {};
      if (ld.swing) {
        jd.enableLimit = true;
        jd.lowerAngle = f > 0 ? ld.swing[0] : -ld.swing[1];
        jd.upperAngle = f > 0 ? ld.swing[1] : -ld.swing[0];
      }
      if (ld.spin) {
        jd.enableMotor = true;
        jd.motorSpeed = ld.spin * f;
        jd.maxMotorTorque = 60;
      } else if (ld.spring && ld.hz === 0) {
        // a stiff servo holding the piece at rest: it only gives under a hard knock
        jd.enableMotor = true;
        jd.maxMotorTorque = ld.spring;
      }
      const j = world.createJoint(new RevoluteJoint(jd, parent, lb, new Vec2(x + ld.at[0] * f, y + ld.at[1])))!;
      if (ld.spring && !ld.spin && ld.hz !== 0) {
        // A real spring and damper round the hinge, tuned to the piece's own inertia about it:
        // it sways with every bump, start and stop, and settles in a couple of wobbles.
        const c = lb.getWorldCenter(), hinge = new Vec2(x + ld.at[0] * f, y + ld.at[1]);
        const m = lb.getMass(), lc = lb.getLocalCenter();
        const I = Math.max(1e-4, lb.getInertia() - m * Vec2.dot(lc, lc) + m * Vec2.distanceSquared(c, hinge));
        const w = 2 * Math.PI * (ld.hz ?? LINK_HZ);
        this.linkSprings[li] = { k: I * w * w, c: 2 * LINK_DAMPING * I * w, max: ld.spring };
      }
      this.links.push(lb);
      this.linkJoints.push(j);
      for (const wd of ld.wheels ?? []) {
        const wp = new Vec2(x + wd.x * f, y + wd.y);
        const wb = world.createBody({ type: 'dynamic', position: wp, angularDamping: 0.3 });
        wb.createFixture({
          shape: new Circle(wd.r),
          density: wd.density ?? 0.8,
          friction: this.tireGrip,
          restitution: 0.1,
          filterGroupIndex: group,
          filterCategoryBits: CAT.CAR,
          filterMaskBits: MASK.CAR,
          userData: wheelTag,
        });
        world.createJoint(new WheelJoint({ frequencyHz: def.suspension.hz, dampingRatio: def.suspension.damping }, lb, wb, wp, new Vec2(0, 1)));
        this.linkWheels.push({ body: wb, link: li, def: wd });
      }
    });
    if (def.flail) {
      const fl = def.flail;
      const anchor = new Vec2(x + fl.at[0] * f, y + fl.at[1]);
      const fb = world.createBody({ type: 'dynamic', position: new Vec2(anchor.x - 0.3 * f, anchor.y + fl.len * 0.9), angularDamping: 0.2, linearDamping: 0.05 });
      fb.createFixture({
        shape: new Circle(fl.r),
        density: 1.6,
        friction: 0.4,
        restitution: 0.2,
        filterGroupIndex: group,
        filterCategoryBits: CAT.CAR,
        filterMaskBits: MASK.CAR,
        userData: chassisTag,
      });
      world.createJoint(new RopeJoint({ bodyA: fl.on !== undefined ? this.links[fl.on] : this.chassis, bodyB: fb, maxLength: fl.len, localAnchorA: new Vec2(fl.at[0] * f, fl.at[1]), localAnchorB: new Vec2(0, 0) }));
      this.flail = fb;
    }
    // The driver's head: on the chassis, or on the link the driver rides.
    this.headBody = def.headOn !== undefined ? this.links[def.headOn] : this.chassis;
    this.headFixture = this.headBody.createFixture({
      shape: new Circle(new Vec2(def.head.x * f, def.head.y), def.head.r),
      density: 0,
      isSensor: true,
      filterGroupIndex: group,
      filterCategoryBits: CAT.HEAD,
      filterMaskBits: MASK.HEAD,
      userData: { kind: 'head', player } satisfies FixtureTag,
    });
    this.ability = abilityOf(def);
    this.applyGravity();
    this.boostFuel = def.boost?.fuel ?? 0;
    this.snapshot();
  }

  hasTrait(kind: NonNullable<CarDef['traits']>[number]['kind']): boolean {
    return !!this.def.traits?.some((t) => t.kind === kind);
  }

  /** Floats on water: a swimmer hull or the amphibian trait. */
  get canSwim(): boolean {
    return !!this.def.swims || this.hasTrait('swim');
  }

  /** Tyre friction including the grip trait. */
  get tireGrip(): number {
    return this.def.tireFriction * (this.hasTrait('grip') ? 1.8 : 1);
  }

  get bodies(): Body[] {
    return [this.chassis, ...this.wheels];
  }

  /** Every body including the chain weight (for moving the whole car). */
  get allBodies(): Body[] {
    const all = [...this.bodies, ...this.links, ...this.linkWheels.map((w) => w.body)];
    if (this.flail) all.push(this.flail);
    return all;
  }

  /** Gravity scale from flight / bubble / the car's own floatiness. */
  applyGravity() {
    const g = this.stasisT > 0 ? 0
      : this.liftT > 0 ? -0.18
      : this.flyT > 0 ? -0.06
      : this.glideT > 0 ? 0.22
      : this.lowGravT > 0 ? 0.3
      : this.heavyT > 0 || this.shellT > 0 ? Math.max(1.6, this.def.float ?? 1)
      : this.def.float ?? 1;
    for (const b of this.allBodies) b.setGravityScale(g);
  }

  get mass(): number {
    return [...this.bodies, ...this.links, ...this.linkWheels.map((w) => w.body)].reduce((s, b) => s + b.getMass(), 0);
  }

  get position() {
    return this.chassis.getWorldCenter();
  }

  get angle(): number {
    return wrapAngle(this.chassis.getAngle());
  }

  get upsideDown(): boolean {
    return Math.abs(this.angle) > Math.PI * 0.6;
  }

  get inAir(): boolean {
    return this.wheelsOnGround === 0 && !this.chassisTouching && !this.linkTouching;
  }

  /** Has a special action on the action button (the booster is not on it: it is a double tap of the drive button). */
  get hasAction(): boolean {
    return !!this.ability;
  }

  /** Booster fuel, 0 = empty, 1 = full (0 for cars without one). */
  get boostCharge(): number {
    const b = this.def.boost;
    return b ? this.boostFuel / b.fuel : 0;
  }

  /** 0 = just used, 1 = ready. */
  get abilityCharge(): number {
    if (!this.ability) return 0;
    return 1 - Math.max(0, this.abilityCd) / abilityCd(this.ability);
  }

  /** Add a velocity change to every body of the car. */
  kick(dx: number, dy: number) {
    for (const b of this.allBodies) {
      const v = b.getLinearVelocity();
      b.setLinearVelocity(new Vec2(v.x + dx, v.y + dy));
    }
  }

  /** Unit vector the car's nose points at (world). */
  forward(): Vec2 {
    return this.chassis.getWorldVector(new Vec2(this.facing, 0));
  }

  /** Ability timers; called once per step. */
  tickAbility(dt: number) {
    this.abilityCd = Math.max(0, this.abilityCd - dt);
    this.shieldT = Math.max(0, this.shieldT - dt);
    this.nitroT = Math.max(0, this.nitroT - dt);
    this.stunT = Math.max(0, this.stunT - dt);
    this.strikeT = Math.max(0, this.strikeT - dt);
    this.turboT = Math.max(0, this.turboT - dt);
    this.reflectT = Math.max(0, this.reflectT - dt);
    this.invisT = Math.max(0, this.invisT - dt);
    this.confuseT = Math.max(0, this.confuseT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.flatT = Math.max(0, this.flatT - dt);
    this.puffT = Math.max(0, this.puffT - dt);
    this.touchCd = Math.max(0, this.touchCd - dt);
    let regrav = false;
    const tick = (k: 'flyT' | 'liftT' | 'glideT' | 'lowGravT' | 'stasisT') => {
      if (this[k] > 0) {
        this[k] -= dt;
        if (this[k] <= 0) { this[k] = 0; regrav = true; }
      }
    };
    tick('flyT'); tick('liftT'); tick('glideT'); tick('lowGravT'); tick('stasisT');
    if (this.heavyT > 0) {
      this.heavyT -= dt;
      if (this.heavyT <= 0) { this.heavyT = 0; this.setHeavy(false); regrav = true; }
    }
    if (this.shellT > 0) {
      this.shellT -= dt;
      if (this.shellT <= 0) { this.shellT = 0; this.setHeavy(false); regrav = true; }
    }
    if (this.slideT > 0) {
      this.slideT -= dt;
      if (this.slideT <= 0) { this.slideT = 0; this.setTireFriction(this.tireGrip); }
    }
    if (this.bounceT > 0) {
      this.bounceT -= dt;
      if (this.bounceT <= 0) { this.bounceT = 0; this.setBounce(this.def.restitution ?? 0.05); }
    }
    if (regrav) this.applyGravity();
    if (++this.histTick % 5 === 0) {
      const p = this.chassis.getPosition();
      this.history.push({ x: p.x, y: p.y, a: this.chassis.getAngle() });
      if (this.history.length > 30) this.history.shift();
    }
  }

  /** Put the car back upright at (x, y), at rest (same layout as when it was built). */
  reset(x: number, y: number) {
    const f = this.facing;
    this.chassis.setTransform(new Vec2(x, y), 0);
    this.def.wheels.forEach((wd, i) => this.wheels[i].setTransform(new Vec2(x + wd.x * f, y + wd.y), 0));
    if (this.flail && this.def.flail) {
      const fl = this.def.flail;
      this.flail.setTransform(new Vec2(x + fl.at[0] * f - 0.3 * f, y + fl.at[1] + fl.len * 0.9), 0);
    }
    for (const lb of this.links) lb.setTransform(new Vec2(x, y), 0);
    for (const w of this.linkWheels) w.body.setTransform(new Vec2(x + w.def.x * f, y + w.def.y), 0);
    for (const b of this.allBodies) {
      b.setLinearVelocity(new Vec2(0, 0));
      b.setAngularVelocity(0);
    }
    this.flipTimer = 0;
    this.snapshot();
  }

  /** Make the chassis much heavier (or back to normal). */
  setHeavy(on: boolean) {
    for (let fx = this.chassis.getFixtureList(); fx; fx = fx.getNext()) {
      if (fx.isSensor()) continue;
      const base = (fx as unknown as { baseDensity?: number });
      if (base.baseDensity === undefined) base.baseDensity = fx.getDensity();
      fx.setDensity(on ? base.baseDensity * 4 : base.baseDensity);
    }
    this.chassis.resetMassData();
    if (this.def.com) {
      const f = this.facing;
      const md = { mass: 0, center: new Vec2(), I: 0 };
      this.chassis.getMassData(md);
      const ic = md.I - md.mass * md.center.lengthSquared();
      const center = new Vec2(md.center.x + this.def.com[0] * f, md.center.y + this.def.com[1]);
      this.chassis.setMassData({ mass: md.mass, center, I: ic + md.mass * center.lengthSquared() });
    }
  }

  setTireFriction(f: number) {
    for (const w of this.wheels) for (let fx = w.getFixtureList(); fx; fx = fx.getNext()) fx.setFriction(f);
    // Already-touching contacts keep their mixed friction until refreshed.
    for (const w of this.wheels) for (let ce = w.getContactList(); ce; ce = ce.next!) ce.contact.resetFriction();
  }

  setBounce(r: number) {
    for (const b of this.bodies) for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) if (!fx.isSensor()) fx.setRestitution(r);
    for (const b of this.bodies) for (let ce = b.getContactList(); ce; ce = ce.next!) ce.contact.resetRestitution();
  }

  /** Switch ghost mode collision filtering on/off. */
  setPhased(on: boolean) {
    const solid = on ? CAT.TERRAIN | CAT.PLATFORM | CAT.HAZARD : MASK.CAR;
    for (const b of this.allBodies) {
      if (this.trim.has(b)) continue;
      for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) {
        if (fx === this.headFixture) fx.setFilterData({ groupIndex: -(this.player + 1), categoryBits: CAT.HEAD, maskBits: on ? CAT.TERRAIN | CAT.PLATFORM | CAT.HAZARD : MASK.HEAD });
        else fx.setFilterData({ groupIndex: -(this.player + 1), categoryBits: CAT.CAR, maskBits: solid });
      }
    }
  }

  headWorld() {
    return this.headBody.getWorldPoint(new Vec2(this.def.head.x * this.facing, this.def.head.y));
  }

  /** Where each body is before the step (the renderer interpolates from it). Reuses its objects: runs every tick. */
  snapshot() {
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) keep(this.prev, i, bs[i]);
    this.prev.length = bs.length;
    if (this.links.length) {
      const nl = this.links.length;
      for (let i = 0; i < nl; i++) keep(this.prevExtra, i, this.links[i]);
      for (let i = 0; i < this.linkWheels.length; i++) keep(this.prevExtra, nl + i, this.linkWheels[i].body);
      this.prevExtra.length = nl + this.linkWheels.length;
    }
  }

  /** Remove the driver head sensor (driver ejected). */
  ejectHead() {
    if (this.headFixture) {
      this.headBody.destroyFixture(this.headFixture);
      this.headFixture = null;
    }
  }

  private scanContacts() {
    this.wheelsOnGround = 0;
    let nx = 0, ny = 0;
    for (const w of this.wheels) {
      for (let ce = w.getContactList(); ce; ce = ce.next!) {
        const c = ce.contact;
        if (c.isTouching() && !c.getFixtureA().isSensor() && !c.getFixtureB().isSensor()) {
          this.wheelsOnGround++;
          // The surface under the wheels (terrain and platforms only), pointing away from it.
          const mine = c.getFixtureA().getBody() === w;
          const other = mine ? c.getFixtureB().getBody() : c.getFixtureA().getBody();
          const of = mine ? c.getFixtureB() : c.getFixtureA();
          // (the loop-the-loop presses its riders on by itself)
          const wm = other.isDynamic() || !c.isEnabled() || (of.getUserData() as { kind?: string } | null)?.kind === 'loop' ? null : c.getWorldManifold(null);
          if (wm) { const k = mine ? -1 : 1; nx += wm.normal.x * k; ny += wm.normal.y * k; }
          break;
        }
      }
    }
    const nl = Math.hypot(nx, ny);
    this.groundNormal = nl > 1e-6 ? new Vec2(nx / nl, ny / nl) : null;
    const touching = (b: Body) => {
      for (let ce = b.getContactList(); ce; ce = ce.next!) {
        const c = ce.contact;
        if (c.isTouching() && !c.getFixtureA().isSensor() && !c.getFixtureB().isSensor()) return true;
      }
      return false;
    };
    this.chassisTouching = touching(this.chassis);
    this.linkTouching = this.links.some(touching);
  }

  /** Called every fixed step before world.step(). */
  preStep(dt = STEP_DT) {
    this.snapshot();
    this.scanContacts();
    const d = this.def;
    // Sprung links ease back to their rest pose.
    for (let i = 0; i < this.linkJoints.length; i++) {
      const ld = d.links![i];
      const j = this.linkJoints[i];
      if (ld.spring && !ld.spin && ld.hz === 0) j.setMotorSpeed(Math.max(-8, Math.min(8, -j.getJointAngle() * 10)));
      const sp = this.linkSprings[i];
      if (sp) {
        const lb = this.links[i], parent = j.getBodyA();
        // hold up the piece's own weight, so it rests where it was drawn and only sways with the motion
        const g = lb.getWorld().getGravity(), c = lb.getWorldCenter(), h = parent.getWorldPoint(j.getLocalAnchorA());
        let tg = lb.getMass() * ((c.x - h.x) * g.y - (c.y - h.y) * g.x);
        // a piece that carries the flail (a crane jib with its ball) holds that weight up too
        if (this.flail && d.flail?.on === i) {
          const a = lb.getWorldPoint(new Vec2(d.flail.at[0] * this.facing, d.flail.at[1]));
          tg += this.flail.getMass() * ((a.x - h.x) * g.y - (a.y - h.y) * g.x);
        }
        const t = Math.max(-sp.max, Math.min(sp.max, -tg - sp.k * j.getJointAngle() - sp.c * (lb.getAngularVelocity() - parent.getAngularVelocity())));
        lb.applyTorque(t, true);
        parent.applyTorque(-t, true);
      }
      // A light piece wedged between the car and the ground can be forced past its stops:
      // put it back at the stop, so at full swing it behaves like a rigid part of the car.
      if (ld.swing) {
        const lo = j.getLowerLimit(), hi = j.getUpperLimit(), a = j.getJointAngle();
        if (a < lo - 0.1 || a > hi + 0.1) {
          const parent = j.getBodyA(), lb = this.links[i];
          const ang = parent.getAngle() + Math.max(lo, Math.min(hi, a));
          const anchor = parent.getWorldPoint(j.getLocalAnchorA());
          const la = j.getLocalAnchorB(), c = Math.cos(ang), sn = Math.sin(ang);
          lb.setTransform(new Vec2(anchor.x - (c * la.x - sn * la.y), anchor.y - (sn * la.x + c * la.y)), ang);
          lb.setAngularVelocity(parent.getAngularVelocity());
          lb.setLinearVelocity(parent.getLinearVelocityFromWorldPoint(lb.getWorldCenter()));
        }
      }
    }
    const dir = this.alive && this.stunT <= 0 && this.shellT <= 0 && this.stasisT <= 0 ? this.input : 0;
    const spd = (this.turboT > 0 ? 1.5 : 1) * (this.slowT > 0 ? 0.4 : 1) * (this.flatT > 0 ? 0.55 : 1);
    const trq = (this.turboT > 0 ? 1.4 : 1) * (this.heavyT > 0 ? 2.6 : 1) * (this.slowT > 0 ? 0.6 : 1);
    if (this.stasisT > 0) {
      for (const b of this.allBodies) { b.setLinearVelocity(new Vec2(0, 0)); b.setAngularVelocity(b.getAngularVelocity() * 0.8); }
    }

    // A track belt ties its road wheels together: a wheel in the air turns with the ones on the ground.
    if (d.belt && this.wheels.length > 1) {
      let m = 0, n = 0;
      for (let i = 0; i < this.wheels.length; i++) { m += this.wheels[i].getAngularVelocity() * d.wheels[i].r; n++; }
      m /= n;
      for (let i = 0; i < this.wheels.length; i++) {
        const w = this.wheels[i], r = d.wheels[i].r;
        w.setAngularVelocity(w.getAngularVelocity() + (m / r - w.getAngularVelocity()) * TRACK_COUPLING);
      }
    }

    // Motor: drive wheels toward target angular speed; light rolling brake when idle.
    for (let i = 0; i < this.wheels.length; i++) {
      const j = this.joints[i];
      const r = d.wheels[i].r;
      if (dir !== 0 && this.drive[i]) {
        j.setMotorSpeed((dir * d.motor.speed * spd) / r);
        j.setMaxMotorTorque(d.motor.torque * trq);
      } else {
        j.setMotorSpeed(0);
        // a pulled car's own wheels roll free while the horse pulls; they only brake when idle
        j.setMaxMotorTorque(this.pulled && dir !== 0 ? 0 : d.motor.torque * (this.locked ? 1.5 : 0.12));
      }
    }
    // A pulling piece (a horse): while its hooves are on the ground, the engine's pull acts on the
    // piece itself, along the ground, fading out at top speed; the car follows on the shaft.
    for (const lw of this.linkWheels) {
      if (lw.def.drive !== true) continue;
      let grounded = false;
      for (let ce = lw.body.getContactList(); ce; ce = ce.next!) if (ce.contact.isTouching()) { grounded = true; break; }
      lw.groundT = grounded ? 0.1 : Math.max(0, (lw.groundT ?? 0) - dt);
      if (dir === 0 || lw.groundT <= 0) continue;
      const fwd = this.chassis.getWorldVector(new Vec2(this.facing, 0));
      const along = Vec2.dot(this.chassis.getLinearVelocity(), fwd) * dir * this.facing;
      const top = d.motor.speed * spd;
      const k = Math.max(0, Math.min(1, (top - along) / (top * 0.25)));
      const pull = (d.motor.torque * trq / lw.def.r) * k * dir * this.facing;
      const horse = this.links[lw.link];
      horse.applyForce(new Vec2(fwd.x * pull, fwd.y * pull), horse.getWorldCenter(), true);
    }

    const I = this.chassis.getInertia() + [...this.wheels, ...this.links].reduce((s, w) => s + w.getMass() * Vec2.distanceSquared(w.getWorldCenter(), this.chassis.getWorldCenter()), 0);
    const w = this.chassis.getAngularVelocity();
    const maxSpin = TUNE.maxSpin;
    // Air control: pressing toward a direction rotates the car the way the
    // motor's reaction torque would (forward = nose up / backflip).
    if (dir !== 0 && this.inAir) {
      const want = -dir; // right -> counter-clockwise (nose up for a right-facing car)
      if (Math.sign(w) !== Math.sign(want) || Math.abs(w) < maxSpin) {
        this.chassis.applyTorque(want * d.air * I, true);
      }
    } else if (dir !== 0 && this.wheelsOnGround > 0) {
      // Ground tilt: pressing a direction lifts that end (wheelie / stoppie).
      // Only with a wheel on the ground: a car caught by its body alone (a corner under a spoiler or a
      // bumper) would otherwise be held up by this torque and swing there like a pendulum.
      // A PD controller eases the car toward its wheelie angle instead of flipping it.
      // Measured from the surface the wheels are on, so a car climbing a wall isn't told to level out.
      const n = this.groundNormal;
      const lift = -dir * wrapAngle(this.angle - (n ? Math.atan2(n.x, -n.y) : 0)); // >0 when the pressed end is already up
      const liftRate = -dir * w;
      // On a slope the nose is not lifted: the front wheels must stay on the ground to pull (and the car must not tip back over the rear axle).
      const slope = n ? Math.abs(Math.atan2(n.x, -n.y)) : 0;
      const wheelie = (d.wheelie ?? 0.45) * Math.max(0, 1 - slope / TUNE.wheelieSlope);
      const want = 80 * (wheelie - lift) - 9 * liftRate;
      // Below the target it lifts; above it, a weaker assist pushes back down so
      // holding the throttle doesn't simply loop the car over.
      const mag = Math.min(Math.max(want, -d.air * TUNE.groundTilt * 0.6), d.air * TUNE.groundTilt);
      if (mag !== 0) this.chassis.applyTorque(-dir * mag * I, true);
    }

    // Wall riding: a car driven at speed is pressed onto steep ground, the steeper the harder,
    // so momentum carries it up a wall and along a ceiling. It lets go once the car slows down.
    if (dir !== 0 && this.groundNormal && this.alive) {
      const n = this.groundNormal;
      const steep = 1 + n.y; // 0 on the flat, 1 on a wall, 2 under a ceiling
      const v = this.chassis.getLinearVelocity();
      const along = Math.abs(v.x * -n.y + v.y * n.x);
      const gate = Math.max(WALL_GRIP.low, Math.min(1, (along - WALL_GRIP.from) / (WALL_GRIP.full - WALL_GRIP.from)));
      const f = this.mass * DEFAULT_GRAVITY * WALL_GRIP.force * Math.min(2, steep) * gate;
      if (steep > 0.08 && f > 0) this.chassis.applyForceToCenter(new Vec2(-n.x * f, -n.y * f), true);
    }

    // Self-righting: if stuck upside down / on the side, slowly roll back.
    const a = this.angle;
    const slow = this.chassis.getLinearVelocity().length() < 3;
    if (Math.abs(a) > 1.4 && (this.chassisTouching || this.wheelsOnGround < this.wheels.length) && slow) {
      if (this.flipTimer === 0) this.flipDir = -Math.sign(a) || 1;
      this.flipTimer += dt;
    } else if (Math.abs(a) < 0.9 || !slow) {
      this.flipTimer = Math.max(0, this.flipTimer - dt * 3);
    }
    if (this.flipTimer > 0.8 && this.alive) {
      const k = Math.min(1, (this.flipTimer - 0.8) / 0.5);
      // Still stuck after a while (e.g. propped on a wheel): push progressively harder.
      const extra = Math.min(2, Math.max(0, this.flipTimer - 1.6));
      if (Math.abs(w) < 3.5) this.chassis.applyTorque(this.flipDir * (SELF_RIGHT * k * I + extra * this.mass * DEFAULT_GRAVITY * 0.5), true);
      if (this.chassisTouching || this.linkTouching) this.chassis.applyForceToCenter(new Vec2(0, -this.mass * DEFAULT_GRAVITY * 0.75 * k), true);
    }

    // Rocket booster: burns while it is lit (double-tap-and-hold), refuels while it is not.
    this.boosting = this.nitroT > 0;
    if (d.boost) {
      const can = this.alive && !this.locked && this.stunT <= 0 && this.shellT <= 0 && this.stasisT <= 0;
      if (this.boostHeld && can && this.boostFuel > 0) {
        this.boosting = true;
        this.boostFuel = Math.max(0, this.boostFuel - dt);
        const fwd = this.chassis.getWorldVector(new Vec2(this.facing, 0));
        this.chassis.applyForceToCenter(fwd.mul(d.boost.accel * this.mass), true);
      } else if (!this.boostHeld) {
        this.boostFuel = Math.min(d.boost.fuel, this.boostFuel + dt * d.boost.regen);
      }
    }

    this.limitSuspension(dt);
  }

  /** Hard stops for suspension travel (Box2D wheel joints have no limits). */
  private limitSuspension(dt: number) {
    const travel = this.def.suspension.travel;
    const mc = this.chassis.getMass();
    for (let i = 0; i < this.wheels.length; i++) {
      const wb = this.wheels[i];
      const axis = this.chassis.getWorldVector(new Vec2(0, 1));
      const anchor = this.chassis.getWorldPoint(this.restAnchors[i]);
      const c = wb.getPosition();
      const t = Vec2.dot(Vec2.sub(c, anchor), axis);
      // lateral drift is handled by the joint; we only clamp along the axis
      const over = t > travel ? t - travel : t < -travel ? t + travel : 0;
      // Progressive bump stop: stiffen the spring as the wheel nears the end of travel.
      const j = this.joints[i];
      const near = Math.max(0, Math.abs(t) / travel - 0.7) / 0.3;
      j.setSpringFrequencyHz(this.def.suspension.hz * (1 + near * near * 1.2));
      j.setSpringDampingRatio(Math.min(1.2, this.def.suspension.damping + near * 0.6));
      if (!over) continue;
      const vw = wb.getLinearVelocity();
      const vc = this.chassis.getLinearVelocityFromWorldPoint(c);
      const rel = Vec2.dot(Vec2.sub(vw, vc), axis);
      const mw = wb.getMass();
      let dv = 0;
      if ((over > 0 && rel > 0) || (over < 0 && rel < 0)) dv = -rel;
      dv -= Math.max(-0.5, Math.min(0.5, (over * 0.1) / dt));
      // Effective mass of the chassis at the wheel point along the axis (includes rotation).
      const com = this.chassis.getWorldCenter();
      const rx = c.x - com.x, ry = c.y - com.y;
      const rn = rx * axis.y - ry * axis.x;
      const invC = 1 / mc + (rn * rn) / this.chassis.getInertia();
      // When bottoming out the wheel is usually pinned by the ground, so only the chassis moves.
      const invW = over < 0 ? 0 : 1 / mw;
      const imp = axis.clone().mul(dv / (invC + invW));
      if (invW) wb.applyLinearImpulse(imp, c, true);
      this.chassis.applyLinearImpulse(imp.clone().neg(), c, true);
    }
  }

  /** Speed in m/s. */
  get speed(): number {
    return this.chassis.getLinearVelocity().length();
  }

  /** Average driven-wheel angular speed normalized to the motor's top speed (0..1+). */
  get engineLoad(): number {
    let s = 0;
    for (let i = 0; i < this.wheels.length; i++) s += Math.abs(this.wheels[i].getAngularVelocity() * this.def.wheels[i].r);
    return s / this.wheels.length / this.def.motor.speed;
  }

  destroy() {
    for (const b of this.allBodies) this.world.destroyBody(b);
  }
}

/** Store a body's place in `into[i]`, reusing the object there. */
function keep(into: BodyState[], i: number, b: { getPosition(): { x: number; y: number }; getAngle(): number }) {
  const p = b.getPosition();
  const s = into[i];
  if (s) {
    s.x = p.x;
    s.y = p.y;
    s.a = b.getAngle();
  } else into[i] = { x: p.x, y: p.y, a: b.getAngle() };
}
