import { describe, expect, it } from 'vitest';
import { FrameProfiler } from '../src/debug/perf';

/** A profiler on a fake clock. */
function setup() {
  let t = 1000;
  const p = new FrameProfiler(() => t);
  return { p, advance: (ms: number) => (t += ms) };
}

describe('frame profiler', () => {
  it('splits frames into sections and the rest', () => {
    const { p, advance } = setup();
    p.frame();
    for (let i = 0; i < 60; i++) {
      p.add('sim', 3);
      p.add('simView', 2);
      p.add('view', 4);
      p.add('draw', 1);
      advance(17);
      p.frame();
    }
    const s = p.latest!;
    expect(s.fps).toBe(59); // the 59th frame passes one second (17 ms each)
    expect(s.frame).toBe(17);
    expect(s.sim).toBe(3);
    expect(s.simView).toBe(2);
    expect(s.view).toBe(4);
    expect(s.draw).toBe(1);
    expect(s.gap).toBe(7);
    expect(s.workMax).toBe(10);
    const sum = p.summary();
    expect(sum.frames).toBe(60);
    expect(sum.avg.sim).toBe(3);
    expect(sum.avg.gap).toBe(7);
  });

  it('gives percentiles and a coarse histogram', () => {
    const { p, advance } = setup();
    p.frame();
    for (let i = 0; i < 100; i++) {
      advance(i < 90 ? 16 : i < 99 ? 40 : 120);
      p.frame();
    }
    expect(p.percentile(0.5)).toBe(17);
    expect(p.percentile(0.95)).toBe(41);
    expect(p.percentile(0.999)).toBe(121);
    // < 8, < 17, < 25, < 34, < 50, < 100, 100+
    expect(p.hist()).toEqual([0, 90, 0, 0, 9, 0, 1]);
  });

  it('leaves out pauses (hidden tab) and starts over on reset', () => {
    const { p, advance } = setup();
    p.frame();
    advance(16);
    p.frame();
    advance(5000);
    expect(p.frame()).toBe(0);
    advance(16);
    p.frame();
    const s = p.summary();
    expect(s.frames).toBe(2);
    expect(s.pausedSec).toBe(5);
    expect(s.p99).toBe(17);
    p.reset();
    expect(p.summary().frames).toBe(0);
    expect(p.samples).toEqual([]);
  });

  it('times work into a section', () => {
    const { p, advance } = setup();
    p.frame();
    expect(p.time('sim', () => (advance(6), 42))).toBe(42);
    advance(10);
    p.frame();
    expect(p.summary().avg.sim).toBe(6);
    expect(p.summary().avg.gap).toBe(10);
  });
});
