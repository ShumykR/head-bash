import type { CarSpec, FrameId, FrameOpts } from '../factory';
import type { CarMat, CarPoly, CategoryId } from '../types';

export type Rest = Omit<CarSpec, 'id' | 'name' | 'cat' | 'blurb' | 'frame' | 'col'>;
export type Row = [id: string, name: string, blurb: string, frame: FrameId, col: [string, string, string?], rest?: Rest];

export const group = (cat: CategoryId, rows: Row[]): CarSpec[] =>
  rows.map(([id, name, blurb, frame, col, rest]) => ({ id, name, cat, blurb, frame, col, ...(rest ?? {}) }));

export const o = (x: FrameOpts) => x;

/** A rectangular collision box for `hull` (physics only; the skin draws the car). */
export const solid = (x0: number, y0: number, x1: number, y1: number, mat: CarMat = 'body'): CarPoly => ({
  pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], mat, deco: false,
});

/** A frame's collision polygon cut down to a rectangle (infinite sides are open), for `hull`: keeps the frame's own geometry where the skin draws it. */
export function clipRect(p: CarPoly, x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity): CarPoly {
  let pts = p.pts;
  // Sutherland–Hodgman against the four sides; the polygon is convex, so the result is too
  const sides: [(q: number[]) => number][] = [[(q) => q[0] - x0], [(q) => x1 - q[0]], [(q) => q[1] - y0], [(q) => y1 - q[1]]];
  for (const [d] of sides) {
    const out: typeof pts = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], da = d(a), db = d(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        out.push([+(a[0] + (b[0] - a[0]) * t).toFixed(3), +(a[1] + (b[1] - a[1]) * t).toFixed(3)]);
      }
    }
    pts = out;
    if (pts.length < 3) break;
  }
  return { ...p, pts };
}
