import { tailgate } from '../art';
import { beacon, blob, bumper, checkers, circ, door, ell, fender, flameDecal, grille, headlight, ladder, lightbar, pane, path, plus, poly, rect, rr, seat, seg, spare, stack, starShape, stripe, taillight, tank, truss, shoulders } from '../draw';
import { dragsterBody, bike, boxy, carriage, fenders, formula, headrest, frontLamp, kart, monsterChassis, pickup, rearLamp, sedan, skirt, tracks, truckCab } from '../skins';
import type { CarPoly, Pt } from '../types';
import type { Frame, LinkSpec } from '../factory';
import { clipRect, group, o } from './util';

const hidden = (p: CarPoly): CarPoly => ({ ...p, hide: true });
/** Garbage truck: how far the open lid reaches forward from the back of the body, and the body's height. */
const LID = 0.85, BIN = 1.25;

/**
 * Semi-trailer behind a short tractor unit: its own body on a fifth-wheel hinge over the
 * tractor's rear axle, riding on a tandem axle of its own. It swings, jack-knifes and bucks.
 * `load` gets the trailer's bed: x0 (rear end), x1 (front end) and the deck height.
 */
function semi(f: Frame, load: (x0: number, x1: number, y: number) => { hit: CarPoly[]; art: CarPoly[] }): LinkSpec {
  const hx = f.wheels[0].x, y = f.deck.y;
  const x0 = hx - 3.35, x1 = hx + 0.5;
  const l = load(x0, x1, y);
  const wy = f.wheels[0].y + f.wheels[0].r - 0.5;
  return {
    at: [hx, y], swing: [-38, 38], density: 0.22,
    wheels: [{ x: x0 + 0.55, y: wy, r: 0.5, rim: f.wheels[0].rim, drive: false }, { x: x0 + 1.6, y: wy, r: 0.5, rim: f.wheels[0].rim, drive: false }],
    hit: [rect(x0, y, x1, y + 0.2), ...l.hit],
    art: [
      rr(x0, y - 0.02, x1, y + 0.22, 0.04, 'dark'),
      rect(x0 + 0.2, y + 0.2, x0 + 1.95, y + 0.34, 'dark'),
      ...l.art,
      taillight(x0, y + 0.1, 0.07), circ(hx, y + 0.02, 0.1, 'grey'),
    ],
  };
}

export const RETRO = group('retro', [
  ['monster-truck', 'Monster Truck', 'Позашляховик на колесах вище за людину. Стрибає через усе.', 'monster', ['#d83a2e', '#ffd23f'], {
    hideParts: true,
    skin: (f) => [
      ...monsterChassis(f),
      ...pickup({ ...f, nose: { ...f.nose, y0: -0.5, y1: 0.06 }, tail: { ...f.tail, y0: -0.5, y1: 0.06 }, roof: f.roof }),
      ...shoulders(f.head),
      ...flameDecal(f.nose.x - 0.25, -0.6, -0.22, 0.28),
      rr(-0.9, f.nose.y1 + 0.02, 0.9, f.nose.y1 + 0.16, 0.04, 'grey'),
      ...path([[f.nose.x - 0.05, -0.42], [f.nose.x + 0.22, -0.36], [f.nose.x + 0.24, 0.02], [f.nose.x, 0.08]], 0.13, 'chrome'), seg([f.nose.x, -0.16], [f.nose.x + 0.24, -0.16], 0.09, 'chrome'),
      ...stack(f.tail.x + 0.25, -0.48, 0.6, 0.11), ...stack(f.tail.x + 0.48, -0.48, 0.5, 0.11),
      rr(f.roof.x0, f.roof.y - 0.13, f.roof.x1, f.roof.y - 0.02, 0.04, 'black'), ...[0.15, 0.4, 0.65].map((x) => circ(f.roof.x0 + x, f.roof.y - 0.08, 0.05, 'light')),
    ],
  }],
  ['dragster', 'Dragster', 'Довгий болід для дрег-рейсингу. Тримай кнопку дії — вмикається ракета.', 'dragster', ['#ffcc1a', '#1a1a2e'], {
    parts: ['booster'], hideParts: true,
    skin: (f) => [
      seg([f.tail.x + 0.3, -0.15], [f.tail.x + 0.25, -0.75], 0.08, 'black'), seg([f.tail.x + 0.55, -0.15], [f.tail.x + 0.4, -0.75], 0.08, 'black'),
      rr(f.tail.x - 0.05, -0.92, f.tail.x + 0.65, -0.72, 0.04, 'accent'), ...checkers(f.tail.x + 0.0, -0.88, f.tail.x + 0.6, -0.76, 6),
      rr(f.tail.x - 0.35, -0.12, f.tail.x + 0.1, 0.12, 0.05, 'grey'), rr(f.tail.x - 0.45, -0.08, f.tail.x - 0.3, 0.08, 0.03, 'red'),
      ...dragsterBody(f),
      ...shoulders(f.head),
      ...seat(-0.95, -0.15, 0.45),
      rr(-0.55, -0.54, -0.1, -0.24, 0.05, 'chrome'), ...[0, 1, 2].map((i) => rect(-0.5 + i * 0.13, -0.7, -0.42 + i * 0.13, -0.54, 'chrome')),
      rr(f.tail.x - 0.2, -0.42, f.tail.x + 0.15, -0.16, 0.06, 'black'), rect(f.tail.x - 0.15, -0.32, f.tail.x + 0.1, -0.28, 'red', { flat: true }),
      circ(0.7, 0.06, 0.12, 'white'), rect(0.66, 0.0, 0.73, 0.12, 'black', { flat: true }),
    ],
  }],
  ['ambulance', 'Ambulance', 'Карета швидкої. Аптечка рятує голову водія від удару.', 'van', ['#f4f4f0', '#e83a3a'], {
    parts: ['siren'], hideParts: true,
    skin: (f) => [
      ...boxy(f, { win: 1, winX: [f.nose.x - 1.0, f.nose.x - 0.55], doors: [f.nose.x - 1.05], bumper: 'grey' }),
      ...checkers(f.tail.x + 0.02, -0.06, f.nose.x - 0.02, 0.14, 12, 2, 'yellow', 'red'),
      circ(-0.55, -0.48, 0.26, 'white'), plus(-0.55, -0.48, 0.38, 'red'),
      rect(f.tail.x + 0.5, -0.8, f.tail.x + 0.54, 0.14, 'grey', { flat: true }), rect(f.tail.x + 0.4, -0.4, f.tail.x + 0.48, -0.36, 'chrome', { flat: true }),
      ...lightbar(f.roof.x1 - 0.7, f.roof.x1 - 0.15, f.roof.y), ...beacon(f.tail.x + 0.25, f.roof.y, 'red', 0.16),
      rect(f.tail.x + 0.08, -0.75, f.tail.x + 0.14, 0.1, 'grey', { flat: true }),
      ...shoulders(f.head),
    ],
  }],
  ['go-kart', 'Go-Kart', 'Компактний гоночний карт: низький, легкий і верткий.', 'kart', ['#3ad15a', '#ffffff'], {
    o: o({ wheel: 0.88, len: 1.12 }),
    skin: (f) => [...kart(f), ...shoulders(f.head)],
  }],
  ['timber-lorry', 'Timber Lorry', 'Лісовоз із напівпричепом. Колоди лежать між стійками вільно й розлітаються, коли причіп мотляє.', 'truck', ['#3a7a3a', '#c8a060'], {
    o: o({ len: 0.55, wheels: 2 }), wheelie: 0.15,
    cargo: ['log', 4],
    cargoAt: (f) => [f.wheels[0].x - 3.2, f.wheels[0].x + 0.3, f.deck.y],
    skin: (f) => [...truckCab(f, { stack: true }), ...shoulders(f.head)],
    links: (f) => [semi(f, (x0, x1, y) => {
      const posts = [x0 + 0.02, x0 + 1.75, x1 - 0.2];
      return {
        hit: [rect(posts[0], y - 0.85, posts[0] + 0.1, y), rect(posts[2], y - 0.85, posts[2] + 0.1, y)],
        art: [
          rr(x0, y - 0.04, x1, y + 0.08, 0.03, 'brown'),
          ...posts.map((x) => [rr(x - 0.02, y - 0.9, x + 0.12, y, 0.03, 'black'), rect(x - 0.04, y - 0.92, x + 0.14, y - 0.86, 'yellow')]).flat(),
          ...[0.3, 1.2, 2.2].map((d) => seg([x0 + d, y - 0.75], [x0 + d + 0.08, y], 0.03, 'grey')),
          rect(x0 + 0.05, y + 0.2, x0 + 0.11, y + 0.5, 'black'),
        ],
      };
    })],
  }],
  ['garbage-truck', 'Garbage Truck', 'Сміттєвоз із закритим кузовом-баком і відкинутою кришкою ззаду: на ямах і під ударами мішки сміття вилітають крізь неї, а згодом бак знову повний.', 'truck', ['#3a8a5a', '#c0c8d0'], {
    // A tall closed refuse body, hollow inside: bags of trash ride in it out of sight and can
    // only fly out through the lid on the back of its roof, which stands open.
    cargo: ['trash', 7],
    cargoAt: (f) => [f.deck.x0 + 0.1, f.deck.x1 - 0.16, f.deck.y],
    cargoDepth: BIN,
    art: (f) => {
      const d = f.deck;
      return [
        hidden(rect(d.x0 - 0.02, d.y - BIN, d.x0 + 0.08, d.y, 'body', { deco: false })), // back wall
        hidden(rect(d.x1 - 0.14, d.y - BIN, d.x1 - 0.04, d.y, 'body', { deco: false })), // front wall
        hidden(rect(LID + d.x0, d.y - BIN - 0.07, d.x1 - 0.04, d.y - BIN + 0.03, 'body', { deco: false })), // roof ahead of the lid
      ];
    },
    skin: (f) => {
      const d = f.deck, hx = d.x0 + LID, top = d.y - BIN;
      return [
        ...truckCab(f),
        ...shoulders(f.head),
        // the body: closed side panel with ribs, a rounded back
        blob([[d.x0 - 0.3, d.y + 0.15], [d.x0 - 0.38, d.y - 0.8], [d.x0 - 0.16, top], [d.x1 + 0.02, top], [d.x1 + 0.02, d.y + 0.12]], 'accent', {}, 1),
        rr(d.x0 + 0.08, top + 0.14, d.x1 - 0.1, d.y - 0.06, 0.03, 'body'),
        ...[0.62, 1.22, 1.82].map((dx) => rect(d.x0 + dx, top + 0.14, d.x0 + dx + 0.07, d.y - 0.08, 'accent', { flat: true })),
        circ((d.x0 + d.x1) / 2 + 0.25, d.y - 0.6, 0.16, 'white'),
        ...[0, 1, 2].map((i) => poly([[(d.x0 + d.x1) / 2 + 0.25 + Math.cos(i * 2.1) * 0.12, d.y - 0.6 + Math.sin(i * 2.1) * 0.12], [(d.x0 + d.x1) / 2 + 0.25 + Math.cos(i * 2.1 + 0.9) * 0.12, d.y - 0.6 + Math.sin(i * 2.1 + 0.9) * 0.12], [(d.x0 + d.x1) / 2 + 0.25, d.y - 0.6]], 'green')),
        // hazard stripes on the back
        ...[0, 1, 2, 3].map((i) => poly([[d.x0 - 0.3, d.y - 0.55 + i * 0.16], [d.x0 + 0.02, d.y - 0.62 + i * 0.16], [d.x0 + 0.02, d.y - 0.55 + i * 0.16], [d.x0 - 0.3, d.y - 0.48 + i * 0.16]], 'yellow', { flat: true })),
        rect(d.x0 - 0.28, d.y - 0.12, d.x0 + 0.05, d.y + 0.08, 'black'),
        // the open hole in the roof and its lid swung up and back on a hinge
        rect(d.x0 - 0.12, top - 0.01, hx, top + 0.09, 'black', { flat: true }),
        // the lid: a thick plate swung up and back about its hinge, a pair of hazard stripes on it
        ...((): CarPoly[] => {
          const L = 0.9, t = 0.16, ux = -0.77, uy = -0.64, nx = 0.64, ny = -0.77;
          const at = (a: number, b: number): Pt => [hx + ux * a + nx * b, top + uy * a + ny * b];
          return [
            poly([at(0, 0), at(L, 0), at(L, t), at(0, t)], 'body'),
            poly([at(0.05, t * 0.65), at(L, t * 0.65), at(L, t), at(0.05, t)], 'accent', { flat: true }),
            ...[0.3, 0.6].map((k) => poly([at(L * k, 0), at(L * k + 0.08, 0), at(L * k + 0.14, t * 0.65), at(L * k + 0.06, t * 0.65)], 'yellow', { flat: true })),
          ];
        })(),
        circ(hx, top - 0.01, 0.06, 'dark'),
        rr(d.x0 + 0.1, d.y + 0.06, d.x1, d.y + 0.16, 0.03, 'dark'),
        ...beacon(f.roof.x0 + 0.35, f.roof.y, 'orange', 0.14),
      ];
    },
  }],
  ['minibus', 'Minibus', 'Пасажирський мікроавтобус на дев\'ять місць.', 'van', ['#f0c040', '#ffffff'], {
    o: o({ len: 1.4 }), axles: [0.8, 0.8],
    skin: (f) => [
      ...boxy(f, { win: 3, winX: [f.tail.x + 0.15, f.nose.x - 0.55], winY: [f.roof.y + 0.12, f.roof.y + 0.45] }),
      stripe(f.tail.x, f.nose.x, -0.12, 0.1, 'accent'), stripe(f.tail.x, f.nose.x, 0.0, 0.05, 'dark'),
      rect(-0.2, -0.32, 0.22, 0.2, 'body', { ring: true }), rect(0.1, -0.08, 0.18, -0.04, 'chrome', { flat: true }),
      ...path([[f.tail.x + 0.3, f.roof.y], [f.tail.x + 0.35, f.roof.y - 0.16], [f.nose.x - 0.85, f.roof.y - 0.16], [f.nose.x - 0.8, f.roof.y]], 0.06, 'chrome'),
      rr(f.tail.x + 0.5, f.roof.y - 0.34, f.tail.x + 1.1, f.roof.y - 0.16, 0.04, 'brown'), rr(f.tail.x + 1.15, f.roof.y - 0.3, f.tail.x + 1.5, f.roof.y - 0.16, 0.04, 'blue'),
      ...shoulders(f.head),
    ],
  }],
  ['tourist-bus', 'Tourist Bus', 'Двоповерховий туристичний автобус із вогняним декором. Голова водія — у люку на даху, малим авто до неї не дотягнутися.', 'bus', ['#e84040', '#fff0c0'], {
    o: o({ tall: 1.75 }), axles: [0.85, 0.85],
    // A closed double-decker on two small wheels (Drive Ahead's coach, stacked): five windows on
    // each deck, the door the second from the front on the lower one, a flame decal along the
    // bottom, and the roof hatch at the front the player looks out of.
    head: (f) => [f.nose.x - 0.55, f.roof.y - 0.02],
    skin: (f) => {
      const t = f.roof.y, hx = f.nose.x - 0.55;
      const x0 = f.tail.x + 0.18, x1 = f.nose.x - 0.12, cw = (x1 - x0) / 5;
      const up0 = t + 0.3, up1 = t + 0.7, mid = t + 0.82, lo0 = mid + 0.16, lo1 = -0.26;
      return [
        ...boxy(f, { top: t, slope: 0.2, slopeH: 0.3, screen: false, round: 0.14 }),
        // upper deck: five windows in a row, the front one a wide panorama pane
        ...[0, 1, 2, 3].map((i) => rr(x0 + i * cw + 0.05, up0, x0 + (i + 1) * cw - 0.05, up1, 0.05, 'glass', { keep: true })),
        rr(x0 + 4 * cw + 0.05, up0, x1 + 0.04, up1 + 0.04, 0.07, 'glass', { keep: true }),
        // the belt between the decks
        stripe(f.tail.x, f.nose.x, up1 + 0.04, mid - up1 - 0.04, 'accent'), stripe(f.tail.x, f.nose.x, mid - 0.03, 0.03, 'gold'),
        // lower deck: windows with the folding door the second from the front, down to the step
        ...[0, 1, 2, 4].map((i) => rr(x0 + i * cw + 0.05, lo0, x0 + (i + 1) * cw - 0.05, lo1, 0.05, 'glass', { keep: true })),
        rr(x0 + 3 * cw + 0.04, lo0 - 0.04, x0 + 4 * cw - 0.04, 0.24, 0.04, 'dark', { ring: true }),
        ...[0, 1].map((k) => rr(x0 + 3 * cw + 0.08 + k * (cw - 0.08) / 2, lo0, x0 + 3 * cw + (k + 1) * (cw - 0.08) / 2, 0.18, 0.03, 'glass', { keep: true })),
        rect(x0 + 3 * cw + cw / 2 - 0.01, lo0, x0 + 3 * cw + cw / 2 + 0.01, 0.22, 'dark', { flat: true }),
        // livery: a cream band under the windows, the flame decal licking back along the lower body
        stripe(f.tail.x, x0 + 3 * cw, -0.2, 0.07, 'accent'), stripe(x0 + 4 * cw, f.nose.x, -0.2, 0.07, 'accent'),
        ...flameDecal(f.tail.x + 0.2, x0 + 3 * cw - 0.15, 0.06, 0.15),
        stripe(f.tail.x, f.nose.x, t + 0.16, 0.05, 'accent'),
        // the roof: a luggage rail at the back and the open hatch round the player
        ...[0.25, 0.65, 1.05, 1.45].map((dx) => rect(f.tail.x + dx, t - 0.12, f.tail.x + dx + 0.04, t, 'chrome')),
        rr(f.tail.x + 0.2, t - 0.15, f.tail.x + 1.55, t - 0.09, 0.03, 'chrome'),
        rr(hx - 0.42, t - 0.07, hx + 0.38, t + 0.06, 0.04, 'black'), rr(hx - 0.46, t - 0.1, hx - 0.36, t + 0.06, 0.03, 'chrome'), rr(hx + 0.32, t - 0.1, hx + 0.42, t + 0.06, 0.03, 'chrome'),
        // destination board under the front windscreen and the lamps
        rr(f.nose.x - 0.34, mid - 0.02, f.nose.x - 0.02, mid + 0.12, 0.03, 'black'), rect(f.nose.x - 0.3, mid + 0.02, f.nose.x - 0.06, mid + 0.08, 'yellow', { flat: true }),
        ...frontLamp(f.nose.x - 0.02, 0.1, 0.09), rearLamp(f.tail.x + 0.02, 0.05, 0.09),
        ...shoulders(f.head),
      ];
    },
  }],
  ['off-road', 'Off-Road Vehicle', 'Цивільний джип з дугою безпеки і запаскою.', 'sedan', ['#4f8a3a', '#e8c860'], {
    o: o({ open: true, wheel: 1.2 }), parts: ['bigwheel'], hideParts: true,
    skin: (f) => [
      // jeep tub: flat hood, upright windscreen frame, slotted grille, flared arches
      rr(f.tail.x, -0.3, f.nose.x, skirt(f, f.nose.y1), 0.08, 'body'),
      ...fenders(f, 'body', 0.14),
      rect(f.tail.x + 0.05, -0.34, -0.25, -0.26, 'dark'),
      ...path([[0.3, -0.3], [0.42, -0.86]], 0.08, 'black'), poly([[0.36, -0.32], [0.62, -0.32], [0.5, -0.8], [0.44, -0.8]], 'glass'),
      rect(f.nose.x - 0.12, -0.26, f.nose.x + 0.02, 0.22, 'dark'), ...[0, 1, 2, 3].map((i) => rect(f.nose.x - 0.1, -0.22 + i * 0.11, f.nose.x, -0.17 + i * 0.11, 'black', { flat: true })),
      ...frontLamp(f.nose.x - 0.1, -0.2), rect(-0.4, -0.2, -0.1, 0.25, 'body', { ring: true }), rect(-0.2, -0.12, -0.12, -0.08, 'chrome', { flat: true }),
      bumper(f.nose.x - 0.2, f.nose.x + 0.15, 0.25, 0.14, 'black'),
      ...path([[-0.95, -0.28], [-0.8, -0.98], [0.05, -0.98], [0.32, -0.55]], 0.12, 'black'),
      ...[-0.6, -0.3].map((x) => [rr(x - 0.09, -1.16, x + 0.09, -1.0, 0.04, 'black'), circ(x, -1.08, 0.055, 'light')]).flat(),
      ...path([[f.nose.x - 0.55, -0.1], [f.nose.x - 0.5, -0.75], [f.nose.x - 0.38, -0.8]], 0.08, 'black'),
      rect(-0.6, -0.08, 0.2, 0.02, 'dark', { flat: true }), ...[-0.45, -0.15].map((x) => circ(x, 0.12, 0.03, 'dark')),
      ...spare(f.tail.x - 0.12, -0.3, 0.3),
      ...fenders(f, 'dark', 0.1),
      grille(f.nose.x - 0.08, -0.12, f.nose.x + 0.02, 0.18, 2)[0],
      rect(f.nose.x - 0.05, 0.0, f.nose.x + 0.2, 0.22, 'black'),
      ...shoulders(f.head),
    ],
  }],
  ['race-car-f1', 'Race Car F1', 'Болід Формули-1. DRS відкриває заднє крило для ривка.', 'formula', ['#e02020', '#ffffff'], {
    axles: [1.15, 0.88],
    skin: (f) => [...formula(f, { wing: 'black', num: true }), stripe(0.2, f.nose.x - 0.3, 0.0, 0.06, 'white'), ...shoulders(f.head)],
  }],
  ['banana-car', 'Banana Car', 'Машина-банан. Розкидає бананові шкірки, на яких суперники крутяться.', 'blob', ['#ffe23a', '#6a4a1a'], {
    o: o({ shape: 'flat', len: 1.25 }), noLights: true,
    // The frame's flat slab is straight; the banana's body is a crescent: lower on its tips, with its top
    // sagging by the wheels, so the slab is cut to the middle, the sides and the tips.
    hull: (f) => {
      const [slab] = f.polys.filter((p) => !p.deco);
      return [
        clipRect(slab, -0.45, -Infinity, 0.45),
        clipRect(slab, 0.45, -0.35, 1.15), clipRect(slab, -1.15, -0.35, -0.45),
        clipRect(slab, 1.15, -Infinity, Infinity, -0.22), clipRect(slab, -Infinity, -Infinity, -1.15, -0.22),
      ];
    },
    skin: (f) => [
      blob([[f.tail.x - 0.05, -0.35], [f.tail.x + 0.1, -0.15], [-0.6, 0.12], [0.4, 0.14], [f.nose.x - 0.2, -0.05], [f.nose.x + 0.05, -0.45], [f.nose.x + 0.15, -0.62], [f.nose.x - 0.05, -0.62], [f.nose.x - 0.4, -0.35], [0.4, -0.25], [-0.5, -0.28], [f.tail.x + 0.3, -0.45]], 'body', {}, 2),
      ...shoulders(f.head),
      rr(f.nose.x - 0.02, -0.74, f.nose.x + 0.2, -0.58, 0.04, 'accent'),
      rr(f.tail.x - 0.15, -0.5, f.tail.x + 0.05, -0.3, 0.04, 'accent'),
      ...path([[-0.9, -0.02], [-0.2, 0.06], [0.6, 0.02], [1.0, -0.15]], 0.06, 'yellow'),
      ...path([[-0.7, -0.22], [0.2, -0.16], [0.9, -0.3]], 0.05, 'brown'),
      rr(-0.15, 0.02, 0.35, 0.14, 0.04, 'brown'),
      ...[[-0.9, -0.2], [-0.2, -0.05], [0.5, -0.1]].map(([x, y]) => ell(x, y, 0.06, 0.04, 'brown')),
      rr(f.tail.x + 0.2, 0.14, f.nose.x - 0.25, 0.26, 0.04, 'dark'), bumper(f.nose.x - 0.4, f.nose.x - 0.1, 0.2, 0.1), bumper(f.tail.x + 0.05, f.tail.x + 0.35, 0.2, 0.1),
      circ(f.nose.x - 0.3, 0.08, 0.06, 'light'),
    ],
  }],
  ['antique-mobile', 'Antique Mobile', 'Безкінна карета 1905 року: латунь, спиці і ручне кермо.', 'carriage', ['#2a6a4a', '#c8a040'], {
    o: o({ tall: 0.8 }),
    skin: (f) => [
      ...carriage(f, { trim: 'gold' }),
      ...shoulders(f.head),
      rr(f.tail.x + 0.55, f.roof.y - 0.55, f.tail.x + 1.0, f.roof.y + 0.1, 0.12, 'black'),
      ...path([[0.55, f.roof.y + 0.2], [0.85, f.roof.y - 0.4]], 0.07, 'gold'), ell(0.9, f.roof.y - 0.42, 0.14, 0.05, 'black'),
      circ(f.nose.x - 0.3, -0.25, 0.13, 'gold'), circ(f.nose.x - 0.27, -0.25, 0.08, 'light'),
      ...fenders(f, 'black', 0.08),
      rr(f.nose.x - 0.4, 0.0, f.nose.x - 0.05, 0.1, 0.03, 'gold'),
      rr(f.tail.x + 0.3, 0.16, f.nose.x - 0.3, 0.24, 0.03, 'wood'),
      ...path([[f.nose.x - 0.5, -0.35], [f.nose.x - 0.4, -0.55], [f.nose.x - 0.15, -0.6]], 0.05, 'gold'), poly([[f.nose.x - 0.2, -0.68], [f.nose.x + 0.05, -0.74], [f.nose.x + 0.05, -0.5], [f.nose.x - 0.2, -0.54]], 'gold'),
      ...[0.2, 0.5].map((dx) => rect(f.tail.x + 0.55 + dx, f.roof.y + 0.15, f.tail.x + 0.6 + dx, 0.1, 'gold', { flat: true })),
    ],
  }],
  ['skid-steer', 'Skid-Steer Loader', 'Компактний навантажувач із ковшем: підчіплює суперника знизу.', 'box', ['#f0b020', '#2a2a2a'], {
    s: 0.8, arch: 'scoop', axles: [0.8, 0.8], o: o({ len: 0.72, tall: 1.1 }),
    // The engine hood behind the cab is lower than the frame's block, which rises to the cab's height all along.
    hull: (f) => {
      const [box, ...rest] = f.polys.filter((p) => !p.deco);
      return [clipRect(box, -Infinity, -0.76, -0.12), clipRect(box, -0.12), ...rest];
    },
    // As in Drive Ahead: a squat yellow loader, the driver in a caged cab in the middle, the engine
    // behind, and a small grey bucket down at the road on lift arms that run low along the side.
    skin: (f) => {
      const hx = f.head.x, top = f.roof.y, e = top + 0.32;
      return [
        // the engine housing behind the cab (lower than the cab), the low nose in front of it
        rr(f.tail.x - 0.05, e, hx - 0.4, 0.38, 0.1, 'body'),
        rr(hx - 0.45, -0.2, f.nose.x - 0.08, 0.38, 0.08, 'body'),
        rr(f.tail.x - 0.1, 0.05, f.tail.x + 0.15, 0.25, 0.04, 'black'),
        // the caged cab: roll-over frame round the driver, tinted side glass, a beacon on the roof
        rect(hx - 0.36, top + 0.04, hx + 0.3, -0.2, 'glass'),
        rr(hx - 0.44, top - 0.06, hx + 0.38, top + 0.06, 0.03, 'dark'),
        rect(hx - 0.44, top, hx - 0.34, 0.0, 'dark'), rect(hx + 0.28, top, hx + 0.36, -0.2, 'dark'),
        ...[-0.2, -0.05, 0.1].map((d) => rect(hx + d, top + 0.06, hx + d + 0.03, -0.2, 'dark', { flat: true })),
        circ(hx - 0.15, top - 0.12, 0.06, 'orange'),
        ...frontLamp(f.nose.x - 0.08, -0.08, 0.1),
        ...shoulders(f.head, { depth: 0.34 }),
      ];
    },
    // Lift arms pivot at the top of the rear towers, drop behind the cab and run low along the sill
    // to the bucket at the road: the bucket rides over bumps and flips up whatever it scoops.
    links: (f) => {
      const px = f.tail.x + 0.3, py = f.roof.y + 0.28, kx = f.head.x - 0.45, ky = -0.12, bx = f.nose.x + 0.02, by = -0.02;
      const bucket: Pt[] = [[bx + 0.02, by - 0.3], [bx + 0.2, by - 0.33], [bx + 0.66, by + 0.3], [bx + 0.06, by + 0.32]];
      return [{
        at: [px, py], swing: [-38, 6], spring: 35, density: 0.2,
        hit: [seg([px, py], [kx, ky], 0.14), seg([kx, ky], [bx, by], 0.14), poly(bucket)],
        art: [
          ...path([[px, py], [kx, ky], [bx, by]], 0.13, 'dark'),
          circ(px, py, 0.08, 'dark'), circ(bx, by, 0.07, 'dark'),
          poly(bucket, 'grey'), poly([[bx + 0.06, by + 0.24], [bx + 0.6, by + 0.24], [bx + 0.66, by + 0.3], [bx + 0.06, by + 0.32]], 'chrome'),
          poly([[bx + 0.02, by - 0.3], [bx + 0.2, by - 0.33], [bx + 0.24, by - 0.25], [bx + 0.06, by - 0.22]], 'dark'),
        ],
      }];
    },
  }],
  ['hippie-van', 'Hippie Van', 'Вінтажний мікроавтобус хіпі з квітами і знаком миру.', 'van', ['#f0e0b0', '#ff7aa0'], {
    parts: ['flag'], hideParts: true,
    skin: (f) => [
      ...boxy(f, { slope: 0.25, slopeH: 0.45, round: 0.22, win: 3, winX: [f.tail.x + 0.15, f.nose.x - 0.4], bumper: 'chrome' }),
      blob([[f.tail.x, -0.08], [f.nose.x, -0.08], [f.nose.x, 0.3], [f.tail.x, 0.3]], 'accent', {}, 1),
      poly([[f.nose.x - 0.02, -0.3], [f.nose.x - 0.7, -0.08], [f.nose.x - 0.02, -0.08]], 'accent'),
      circ(f.nose.x - 0.12, 0.05, 0.13, 'white'), circ(f.nose.x - 0.12, 0.05, 0.09, 'accent'), rect(f.nose.x - 0.135, -0.04, f.nose.x - 0.105, 0.14, 'white', { flat: true }),
      ...[[-1.0, -0.24, 'yellow'], [-0.45, -0.18, 'orange'], [0.15, -0.26, 'sky']].flatMap(([x, y, m]) => [starShape(x as number, y as number, 0.15, m as 'yellow'), circ(x as number, y as number, 0.05, 'white')]),
      ...[[-1.25, 0.12, 'pink'], [-0.7, 0.18, 'yellow'], [-0.1, 0.12, 'white']].flatMap(([x, y, m]) => [starShape(x as number, y as number, 0.12, m as 'pink'), circ(x as number, y as number, 0.04, 'orange')]),
      rr(f.tail.x + 0.25, f.roof.y - 0.1, f.nose.x - 0.6, f.roof.y, 0.04, 'brown'),
      rr(f.tail.x + 0.3, f.roof.y - 0.28, f.tail.x + 0.9, f.roof.y - 0.1, 0.05, 'orange'),
      ...shoulders(f.head),
    ],
  }],
  ['concrete-truck', 'Concrete Truck', 'Бетонозмішувач. Барабан крутиться, а бетон вилітає вперед брилами.', 'truck', ['#e0e0e0', '#ff8030'], {
    parts: ['drum'], hideParts: true,
    skin: (f) => {
      const d = f.deck;
      return [
        ...truckCab(f),
        ...shoulders(f.head),
        ...seg([d.x0 + 0.1, d.y - 0.15], [d.x0 - 0.35, d.y + 0.12], 0.1, 'grey') && [seg([d.x0 + 0.1, d.y - 0.15], [d.x0 - 0.35, d.y + 0.12], 0.1, 'grey')],
        blob([[d.x0 + 0.05, d.y - 0.2], [d.x0 + 0.22, d.y - 0.95], [d.x0 + 1.3, d.y - 1.42], [d.x1 - 0.12, d.y - 1.15], [d.x1 + 0.02, d.y - 0.55], [d.x1 - 0.3, d.y - 0.02], [d.x0 + 0.5, d.y]], 'accent', {}, 2),
        blob([[d.x0 + 0.05, d.y - 0.2], [d.x0 + 0.22, d.y - 0.95], [d.x0 + 0.5, d.y - 1.08], [d.x0 + 0.5, d.y - 0.1]], 'grey', {}, 1),
        ...[0.6, 1.2, 1.8].map((dx) => poly([[d.x0 + dx, d.y - 1.2], [d.x0 + dx + 0.22, d.y - 1.24], [d.x0 + dx + 0.5, d.y - 0.08], [d.x0 + dx + 0.28, d.y - 0.04]], 'body', { flat: true })),
        rect(d.x0 + 0.2, d.y - 0.1, d.x1, d.y + 0.02, 'dark'),
        poly([[d.x0 + 0.05, d.y - 0.6], [d.x0 + 0.25, d.y - 0.75], [d.x0 + 0.1, d.y - 0.35]], 'grey'),
        ...[d.x0 + 0.6, d.x1 - 0.35].map((x) => poly([[x - 0.12, d.y], [x + 0.12, d.y], [x + 0.05, d.y - 0.5], [x - 0.05, d.y - 0.5]], 'dark')),
        ...ladder([d.x1 - 0.1, d.y - 0.05], [d.x1 - 0.1, d.y - 1.0], 0.12, 'grey', 4),
        tank(d.x0 + 0.6, d.x1 - 0.5, d.y + 0.12, 0.08, 'blue'),
      ];
    },
  }],
  ['excavator', 'Excavator', 'Будівельний екскаватор. Б\'є ковшем об землю — хвиля відкидає суперника.', 'digger', ['#ffc020', '#2a2a2a'], {
    skin: (f) => [
      ...tracks(f),
      rr(f.tail.x + 0.05, -0.34, f.nose.x - 0.15, -0.06, 0.06, 'body'), stripe(f.tail.x + 0.1, f.nose.x - 0.2, -0.16, 0.05, 'black'),
      ...shoulders(f.head),
      rr(f.tail.x - 0.05, -0.75, -0.05, -0.28, 0.08, 'body'),
      rr(f.tail.x + 0.1, f.roof.y, -0.05, -0.3, 0.08, 'body'), rect(f.tail.x + 0.28, f.roof.y + 0.1, -0.15, -0.5, 'glass'),
      rr(f.tail.x - 0.12, -0.7, f.tail.x + 0.3, -0.32, 0.08, 'dark'),
      ...[0, 1, 2].map((i) => poly([[f.tail.x - 0.1, -0.5 + i * 0.12], [f.tail.x + 0.28, -0.62 + i * 0.12], [f.tail.x + 0.28, -0.56 + i * 0.12], [f.tail.x - 0.1, -0.44 + i * 0.12]], 'yellow', { flat: true })),
      rect(f.tail.x + 0.12, f.roof.y + 0.04, f.tail.x + 0.22, -0.3, 'dark'), rect(-0.2, f.roof.y + 0.04, -0.1, -0.3, 'dark'),
      stripe(f.tail.x + 0.3, -0.05, -0.36, 0.06, 'accent'),
      ...[f.tail.x + 0.4, -0.6, -0.2].map((x) => circ(x, -0.2, 0.03, 'grey')),
      ...beacon(f.tail.x + 0.5, f.roof.y, 'orange', 0.14),
      circ(0.05, -0.55, 0.16, 'dark'),
    ],
    // Boom and stick are two sprung arms: the bucket swings, digs into the ground and clubs whatever it reaches.
    links: (f) => {
      const n = f.nose.x;
      return [
        {
          at: [0.05, -0.55], swing: [-30, 22], spring: 70, density: 0.35,
          hit: [seg([0.05, -0.55], [0.9, -1.4], 0.2), seg([0.9, -1.4], [1.75, -1.25], 0.2)],
          art: [...path([[0.05, -0.55], [0.9, -1.4], [1.75, -1.25]], 0.2, 'body'), seg([0.3, -0.5], [0.95, -1.15], 0.07, 'chrome'), circ(0.9, -1.4, 0.09, 'dark')],
        },
        {
          to: 0, at: [1.75, -1.25], swing: [-55, 40], spring: 30, density: 0.4,
          hit: [seg([1.75, -1.25], [n + 0.85, -0.4], 0.18), poly([[n + 0.6, -0.55], [n + 1.0, -0.35], [n + 0.9, 0.02], [n + 0.55, 0.1], [n + 0.5, -0.1]])],
          art: [
            seg([1.75, -1.25], [n + 0.85, -0.4], 0.18, 'body'), circ(1.75, -1.25, 0.1, 'dark'),
            poly([[n + 0.6, -0.55], [n + 1.0, -0.35], [n + 0.9, 0.02], [n + 0.55, 0.1], [n + 0.5, -0.1]], 'dark'),
            ...[0, 1, 2].map((i) => poly([[n + 0.55 + i * 0.12, 0.08], [n + 0.63 + i * 0.12, 0.08], [n + 0.58 + i * 0.12, 0.2]], 'chrome')),
          ],
        },
      ];
    },
  }],
  ['antique-f1', 'Antique F1', 'Болід перших гран-прі: сигара на спицях і шкіряний шолом.', 'formula', ['#2a8a4a', '#e0d0a0'], {
    o: o({ wheel: 1.1, rim: 'spokes' }), accel: 1.15,
    // a headrest fairing behind the driver, period-correct and solid: the car rolls back off its roof over it
    art: (f) => [{ ...headrest(f), deco: false }],
    skin: (f) => [
      ell(0.0, 0.0, f.nose.x - 0.05, 0.3, 'body', {}, 28),
      ...[0, 1, 2, 3].map((i) => rect(-0.85 + i * 0.16, -0.14, -0.8 + i * 0.16, 0.08, 'dark', { flat: true })),
      stripe(-1.2, f.nose.x - 0.4, 0.14, 0.05, 'accent'),
      poly([[f.head.x + 0.3, -0.26], [f.head.x + 0.42, -0.26], [f.head.x + 0.36, -0.46], [f.head.x + 0.3, -0.46]], 'glass'),
      ell(f.nose.x - 0.3, 0.02, 0.28, 0.2, 'grey'), ...[0, 1, 2].map((i) => rect(f.nose.x - 0.25 + i * 0.07, -0.1, f.nose.x - 0.21 + i * 0.07, 0.14, 'black', { flat: true })),
      poly([[f.tail.x + 0.05, 0.02], [f.tail.x - 0.25, -0.05], [f.tail.x - 0.25, 0.1]], 'body'),
      rr(f.head.x - 0.35, -0.3, f.head.x + 0.3, -0.18, 0.05, 'brown'),
      circ(0.45, 0.04, 0.13, 'white'), rect(0.41, -0.03, 0.48, 0.11, 'black', { flat: true }),
      ...path([[0.0, 0.18], [-0.6, 0.24], [f.tail.x + 0.1, 0.18]], 0.07, 'chrome'),
      ...shoulders(f.head),
    ],
  }],
  ['wrecking-crane', 'Wrecking Ball Crane', 'Кран зі справжнім ядром на ланцюгу: воно розгойдується і трощить усе.', 'truck', ['#f0b020', '#2a2a2a'], {
    flail: { from: [2.8, -1.85], len: 0.95, r: 0.36, look: 'wrecking', on: 0 },
    wheelie: 0.45, air: 1.3,
    // Between the turret and the cab the chassis is only a low beam: the frame's bar, taller there, is cut to it.
    hull: (f) => {
      const [bar, ...rest] = f.polys.filter((p) => !p.deco);
      return [clipRect(bar, -Infinity, -Infinity, -0.9), clipRect(bar, -0.9, 0.05), ...rest];
    },
    // The jib is hinged at the turret and nods under the swinging ball.
    links: (f) => [{
      at: [f.deck.x0 + 0.45, f.deck.y - 0.3], swing: [-14, 14], spring: 260, density: 0.17,
      hit: [seg([f.deck.x0 + 0.45, f.deck.y - 0.3], [2.8, -1.85], 0.2)],
      art: [...truss([f.deck.x0 + 0.45, f.deck.y - 0.3], [2.8, -1.85], 0.2, 'body'), circ(2.8, -1.85, 0.08, 'dark')],
    }],
    skin: (f) => [
      ...truckCab(f),
      ...shoulders(f.head),
      ...[f.tail.x + 0.15, f.deck.x1 - 0.2].map((x) => [rect(x, f.deck.y, x + 0.08, f.nose.y1 + 0.22, 'dark'), rr(x - 0.1, f.nose.y1 + 0.18, x + 0.18, f.nose.y1 + 0.26, 0.02, 'black')]).flat(),
      rr(f.deck.x0, f.deck.y - 0.58, f.deck.x0 + 1.05, f.deck.y + 0.05, 0.05, 'body'), rect(f.deck.x0 + 0.55, f.deck.y - 0.5, f.deck.x0 + 0.92, f.deck.y - 0.18, 'glass'), rect(f.deck.x0 + 0.5, f.deck.y - 0.54, f.deck.x0 + 0.96, f.deck.y - 0.5, 'dark', { flat: true }),
      rr(f.deck.x0 - 0.12, f.deck.y - 0.4, f.deck.x0 + 0.32, f.deck.y, 0.04, 'grey'), ...[0, 1, 2].map((i) => poly([[f.deck.x0 - 0.1, f.deck.y - 0.2 + i * 0.1 - 0.1], [f.deck.x0 + 0.3, f.deck.y - 0.3 + i * 0.1 - 0.1], [f.deck.x0 + 0.3, f.deck.y - 0.25 + i * 0.1 - 0.1], [f.deck.x0 - 0.1, f.deck.y - 0.15 + i * 0.1 - 0.1]], 'yellow', { flat: true })),
      stripe(f.deck.x0, f.deck.x0 + 1.05, f.deck.y - 0.08, 0.05, 'accent'),
      circ(f.deck.x0 + 0.45, f.deck.y - 0.3, 0.12, 'dark'),
    ],
  }],
  ['hot-rod', 'Hot Rod', 'Тюнінговане американське купе з вогняним малюнком і закисом азоту.', 'sports', ['#1a1a1a', '#ff5a1a'], {
    axles: [1.25, 0.8],
    parts: ['exhaust'], hideParts: true,
    skin: (f) => [
      ...sedan(f, { roof: 'coupe', top: -0.6, rx0: -0.85, rx1: 0.05, bumper: 'chrome' }),
      ...shoulders(f.head),
      ...flameDecal(f.nose.x - 0.1, -0.5, 0.02, 0.26),
      rr(0.6, -0.42, 1.25, -0.12, 0.05, 'chrome'), rr(0.72, -0.64, 1.12, -0.42, 0.04, 'grey'), ...[0.76, 0.88, 1.0].map((x) => rect(x, -0.82, x + 0.09, -0.64, 'chrome')),
      poly([[0.82, -0.86], [1.08, -0.86], [1.16, -0.98], [0.78, -0.98]], 'black'),
      ...[0.65, 0.85, 1.05].map((x) => path([[x, -0.12], [x - 0.08, 0.06], [x - 0.4, 0.18]], 0.07, 'chrome')).flat(),
      ...path([[0.2, 0.2], [-0.6, 0.24], [-1.2, 0.22], [f.tail.x - 0.2, 0.18]], 0.1, 'chrome'),
    ],
  }],
  ['travel-trailer', 'Travel Trailer', 'Легковик із житловим причепом-кемпером на буксирі.', 'coupe', ['#4a8ad8', '#ffffff'], {
    o: o({ len: 0.9 }), accel: 1.2,
    skin: (f) => [...sedan(f, { roof: 'hatch' }), ...shoulders(f.head), circ(f.tail.x - 0.02, 0.16, 0.07, 'chrome')],
    // The camper rides on its own axle behind a ball hitch: it sways, jack-knifes and bucks over bumps.
    links: (f) => {
      const x = f.tail.x;
      return [{
        at: [x - 0.02, 0.16], swing: [-40, 40],
        wheels: [{ x: x - 0.95, y: 0.42, r: 0.3, rim: 'disc', drive: false }],
        hit: [rect(x - 1.55, f.tail.y0 - 0.5, x - 0.35, 0.22)], density: 0.45,
        art: [
          seg([x - 0.02, 0.16], [x - 0.4, 0.16], 0.06, 'dark'),
          blob([[x - 1.55, 0.24], [x - 1.6, f.tail.y0 - 0.2], [x - 1.35, f.tail.y0 - 0.55], [x - 0.6, f.tail.y0 - 0.56], [x - 0.33, f.tail.y0 - 0.25], [x - 0.33, 0.24]], 'white', {}, 2),
          blob([[x - 1.57, f.tail.y0 + 0.02], [x - 0.33, f.tail.y0 + 0.02], [x - 0.33, 0.24], [x - 1.55, 0.24]], 'accent', {}, 1),
          stripe(x - 1.58, x - 0.33, f.tail.y0 - 0.06, 0.05, 'body'),
          rr(x - 1.42, f.tail.y0 - 0.4, x - 1.05, f.tail.y0 - 0.14, 0.05, 'glass'), rect(x - 1.42, f.tail.y0 - 0.4, x - 1.05, f.tail.y0 - 0.32, 'red', { flat: true }),
          rect(x - 0.9, f.tail.y0 - 0.4, x - 0.6, 0.16, 'white', { ring: true }), rr(x - 0.84, f.tail.y0 - 0.32, x - 0.66, f.tail.y0 - 0.16, 0.04, 'glass'),
          rr(x - 1.1, f.tail.y0 - 0.66, x - 0.8, f.tail.y0 - 0.54, 0.03, 'grey'), rearLamp(x - 1.6, f.tail.y0 + 0.12, 0.1),
          fender(x - 0.95, 0.42, 0.3, 0.08, 'white'),
        ],
      }];
    },
  }],
  ['amphibian', 'Amphibian', 'Колісний всюдихід-амфібія з гвинтом на кормі.', 'boat', ['#4a7a3a', '#e0c060'], {
    o: o({ wheel: 1.4 }),
    skin: (f) => [
      blob([[f.tail.x, -0.48], [f.nose.x - 0.3, -0.52], [f.nose.x + 0.12, -0.32], [f.nose.x - 0.2, 0.16], [f.tail.x + 0.15, 0.16]], 'body', {}, 1),
      poly([[f.tail.x + 0.05, -0.08], [f.nose.x - 0.12, -0.08], [f.nose.x - 0.2, 0.16], [f.tail.x + 0.15, 0.16]], 'white', { flat: true }),
      ...[-0.6, 0.0, 0.6].map((x) => [circ(x, -0.26, 0.08, 'chrome'), circ(x, -0.26, 0.05, 'glass')]).flat(),
      ...[f.tail.x + 0.4, f.nose.x - 0.6].map((x) => ell(x, -0.04, 0.1, 0.14, 'orange')),
      rr(-0.25, -0.9, 0.75, -0.44, 0.06, 'accent'), pane(0.35, -0.85, 0.68, -0.5, 0.05), pane(-0.15, -0.85, 0.25, -0.5),
      stripe(f.tail.x, f.nose.x - 0.15, -0.3, 0.06, 'accent'),
      seg([f.tail.x + 0.05, -0.05], [f.tail.x - 0.25, 0.12], 0.06, 'chrome'),
      poly([[f.tail.x - 0.32, -0.08], [f.tail.x - 0.18, 0.12], [f.tail.x - 0.32, 0.32], [f.tail.x - 0.24, 0.12]], 'chrome'),
      headlight(f.nose.x - 0.25, -0.38, 0.08), ...[-1.2, -0.95].map((x) => circ(x, -0.22, 0.07, 'white')),
      ...shoulders(f.head),
    ],
  }],
  ['weevil', 'Weevil', 'Малолітражка-жучок: кругленька, як довгоносик.', 'coupe', ['#5ac0e0', '#ffffff'], {
    s: 0.8, o: o({ wheel: 0.9 }),
    skin: (f) => [
      blob([[f.tail.x + 0.05, 0.3], [f.tail.x - 0.05, 0.0], [f.tail.x + 0.4, -0.45], [-0.5, f.roof.y - 0.02], [0.3, f.roof.y - 0.02], [0.95, -0.2], [f.nose.x, 0.05], [f.nose.x - 0.05, 0.3]], 'body', {}, 2),
      ...shoulders(f.head),
      poly([[-0.6, -0.2], [-0.45, f.roof.y + 0.08], [-0.1, f.roof.y + 0.06], [-0.1, -0.2]], 'glass'),
      ...fenders(f, 'body', 0.12), ...door(-0.6, -0.16, 0.65, 0.2),
      { ...poly([[f.head.x - 0.4, -0.16], [f.head.x - 0.34, f.roof.y + 0.08], [0.32, f.roof.y + 0.08], [0.85, -0.16]]), cut: true },
      circ(f.nose.x - 0.2, -0.06, 0.14, 'chrome'), circ(f.nose.x - 0.2, -0.06, 0.1, 'light'), bumper(f.nose.x - 0.3, f.nose.x + 0.08, 0.27, 0.11), bumper(f.tail.x - 0.08, f.tail.x + 0.3, 0.27, 0.11),
      stripe(f.tail.x + 0.1, f.nose.x - 0.3, 0.06, 0.05, 'accent'), rearLamp(f.tail.x, -0.05, 0.12),
      ...path([[0.3, f.roof.y + 0.02], [0.6, f.roof.y - 0.3]], 0.05, 'black'), circ(0.62, f.roof.y - 0.33, 0.06, 'black'),
    ],
  }],
  ['bubble-car', 'Bubble Car', 'Мікромобіль-бульбашка: кабіна відкривається, як кришка.', 'blob', ['#e04a7a', '#ffffff'], {
    s: 0.85, parts: ['dome'], hideParts: true,
    skin: (f) => [
      ell(0.05, -0.3, 0.98, 0.72, 'body', {}, 28),
      ...shoulders(f.head),
      ...path(Array.from({ length: 13 }, (_, i): [number, number] => [-0.07 - Math.cos(i * Math.PI / 12) * 0.62, -0.8 - Math.sin(i * Math.PI / 12) * 0.66]), 0.06, 'white'),
      stripe(-0.9, 0.95, -0.05, 0.07, 'white'),
      circ(0.82, -0.25, 0.13, 'chrome'), circ(0.82, -0.25, 0.09, 'light'), rect(-0.2, -0.5, -0.12, 0.2, 'body', { ring: true }),
      ...[0, 1, 2].map((i) => rect(0.7, 0.0 + i * 0.07, 0.95, 0.03 + i * 0.07, 'chrome', { flat: true })),
      rr(-1.0, 0.16, 1.05, 0.34, 0.06, 'dark'), bumper(-1.05, 1.1, 0.28, 0.1), rearLamp(-0.95, -0.2, 0.12),
    ],
  }],
  ['landfill-truck', 'Landfill Truck', 'Кар\'єрний самоскид на трьох позашляхових колесах. Брили в кузові висипаються на ходу, а за командою — все одразу.', 'truck', ['#f0a020', '#3a3a3a'], {
    o: o({ wheel: 1.0, wheels: 3, len: 0.85, tall: 1.1 }), mass: 1.1, cargo: ['rock', 6],
    // The bay floor is raised, so the load heaps up over the low back of the rim (and still tips out).
    art: (f) => [hidden(tailgate(f.deck.x0, f.deck.y, 0.45, 'body')), hidden(rect(f.deck.x0 + 0.05, f.deck.y - 0.2, f.deck.x1 - 0.05, f.deck.y, 'dark'))],
    cargoAt: (f) => [f.deck.x0 + 0.1, f.deck.x0 + 1.0, f.deck.y - 0.2],
    // As in Drive Ahead: a deep, boxy holding bay with ribbed sides, the boulders showing over its rim,
    // a tall steel bulkhead between the bay and the cab, three rugged wheels.
    skin: (f) => {
      const d = f.deck, top = d.y - 0.3, front = d.y - 0.64;
      return [
        ...truckCab(f),
        // the bulkhead: a tall steel plate behind the cab, braced, with a ladder up its side
        rr(d.x1 - 0.02, f.roof.y - 0.12, d.x1 + 0.2, d.y + 0.12, 0.04, 'grey'),
        ...[0.25, 0.55].map((k) => rect(d.x1 - 0.02, f.roof.y + (d.y - f.roof.y) * k, d.x1 + 0.2, f.roof.y + (d.y - f.roof.y) * k + 0.05, 'dark', { flat: true })),
        ...ladder([d.x1 + 0.28, d.y + 0.1], [d.x1 + 0.28, f.roof.y + 0.05], 0.1, 'chrome', 4),
        // the bay: an open-topped box with a thick rim, vertical ribs and a hazard-striped tail
        // (its rim rises towards the cab, the rocks show over the low back end)
        poly([[d.x0 - 0.1, top], [d.x1, front], [d.x1, d.y + 0.14], [d.x0 - 0.06, d.y + 0.14], [d.x0 - 0.1, d.y + 0.05]], 'body'),
        poly([[d.x0 - 0.14, top - 0.06], [d.x1 + 0.02, front - 0.06], [d.x1 + 0.02, front + 0.05], [d.x0 - 0.14, top + 0.05]], 'dark'),
        ...Array.from({ length: 4 }, (_, i) => d.x0 + 0.25 + i * ((d.x1 - d.x0 - 0.45) / 3)).map((x) => {
          const y = top + ((front - top) * (x - d.x0)) / (d.x1 - d.x0);
          return rr(x - 0.05, y + 0.05, x + 0.05, d.y + 0.12, 0.02, 'dark', { flat: true });
        }),
        // the canopy over the cab, off the top of the bulkhead
        poly([[d.x1 - 0.05, f.roof.y - 0.2], [f.roof.x1 - 0.05, f.roof.y - 0.16], [f.roof.x1 - 0.05, f.roof.y - 0.08], [d.x1 - 0.05, f.roof.y - 0.1]], 'body'),
        stripe(d.x0 - 0.1, d.x1, d.y - 0.18, 0.06, 'dark'),
        ...[0, 1, 2].map((i) => poly([[d.x0 - 0.1, top + 0.15 + i * 0.13], [d.x0 + 0.06, top + 0.09 + i * 0.13], [d.x0 + 0.06, top + 0.15 + i * 0.13], [d.x0 - 0.1, top + 0.21 + i * 0.13]], 'yellow', { flat: true })),
        rr(d.x0 - 0.05, d.y + 0.12, d.x1, d.y + 0.24, 0.03, 'black'),
        ...fenders(f, 'dark', 0.12),
        ...shoulders(f.head),
      ];
    },
  }],
  ['limousine', 'Limousine', 'Подовжений лімузин: довгий, важкий, з тонованими вікнами.', 'sedan', ['#1a1a24', '#d0d0d8'], {
    o: o({ len: 1.35 }),
    skin: (f) => [
      ...sedan(f, { doors: 3, rx0: f.roof.x0 - 0.3, pin: 'chrome' }),
      ...shoulders(f.head),
      ...[0, 1, 2].map((i) => rect(f.roof.x0 - 0.1 + i * 0.5, f.roof.y + 0.04, f.roof.x0 - 0.04 + i * 0.5, f.nose.y0 - 0.04, 'chrome')),
      stripe(f.tail.x, f.nose.x - 0.05, 0.16, 0.04, 'chrome'),
      seg([f.nose.x - 0.4, f.nose.y0], [f.nose.x - 0.38, f.nose.y0 - 0.3], 0.04, 'chrome'), poly([[f.nose.x - 0.38, f.nose.y0 - 0.3], [f.nose.x - 0.14, f.nose.y0 - 0.25], [f.nose.x - 0.38, f.nose.y0 - 0.18]], 'red'),
      ...grille(f.nose.x - 0.08, -0.1, f.nose.x + 0.03, 0.14),
      circ(f.nose.x - 0.25, -0.22, 0.05, 'chrome'),
    ],
  }],
  ['american-car', 'American Car', 'Седан 70-х: хромовані бампери і хвостові плавники.', 'sedan', ['#4a6ad8', '#e0e0e0'], {
    axles: [0.8, 0.8],
    o: o({ len: 1.25 }),
    skin: (f) => [
      ...sedan(f, { fins: true, roof: 'sedan', bumper: null }),
      poly([[f.tail.x - 0.02, -0.14], [f.tail.x + 0.55, -0.16], [f.tail.x + 0.02, -0.36]], 'body'),
      bumper(f.nose.x - 0.25, f.nose.x + 0.1, 0.24, 0.14), bumper(f.tail.x - 0.1, f.tail.x + 0.25, 0.24, 0.14),
      stripe(f.tail.x, f.nose.x, 0.04, 0.05, 'chrome'), ...grille(f.nose.x - 0.06, -0.1, f.nose.x + 0.04, 0.14),
      taillight(f.tail.x - 0.02, -0.22, 0.07),
      poly([[f.roof.x0 + 0.02, f.roof.y], [f.roof.x1, f.roof.y], [f.roof.x1 + 0.05, f.roof.y + 0.07], [f.roof.x0 - 0.03, f.roof.y + 0.07]], 'white'),
      poly([[f.nose.x - 0.2, f.nose.y0 - 0.02], [f.nose.x - 0.12, f.nose.y0 - 0.14], [f.nose.x - 0.06, f.nose.y0 - 0.02]], 'chrome'),
      ell(f.wheels[0].x, f.wheels[0].y, f.wheels[0].r * 0.5, f.wheels[0].r * 0.5, 'white', { deco: true }),
      ...shoulders(f.head),
    ],
  }],
  ['steamroller', 'Steamroller', 'Паровий дорожній коток: розплющує все на шляху.', 'box', ['#e0b020', '#3a3a3a'], {
    // a stubby boiler behind the driver, much too short for the roller in front: on purpose
    s: 0.9, o: o({ len: 0.72 }), parts: ['roller', 'stack'], hideParts: true,
    // The frame's box stands as tall as the boiler all along; behind the boiler the skin is only a low platform.
    hull: (f) => {
      const [box, ...rest] = f.polys.filter((p) => !p.deco);
      return [clipRect(box, -Infinity, -0.4, -0.3), clipRect(box, -0.3), ...rest];
    },
    skin: (f) => [
      rr(f.tail.x, -0.4, f.nose.x - 0.1, 0.25, 0.08, 'body'),
      ...shoulders(f.head),
      tank(-0.3, f.nose.x - 0.05, -0.6, 0.28, 'black'), ...[0.2, 0.55].map((x) => rect(x, -0.88, x + 0.08, -0.32, 'gold', { flat: true })),
      ...[-0.15, 0.1, 0.35, 0.65].map((x) => circ(x, -0.42, 0.03, 'grey')),
      circ(f.tail.x + 0.3, -0.05, 0.22, 'dark'), circ(f.tail.x + 0.3, -0.05, 0.08, 'gold'), ...[0, 1, 2].map((i) => seg([f.tail.x + 0.3, -0.05], [f.tail.x + 0.3 + Math.cos(i * 2.1) * 0.2, -0.05 + Math.sin(i * 2.1) * 0.2], 0.04, 'gold')),
      stripe(f.tail.x, f.nose.x - 0.1, 0.1, 0.06, 'accent'),
      ...stack(f.nose.x - 0.35, -0.85, 0.7, 0.14, 'black'),
      rect(f.head.x - 0.45, f.roof.y - 0.1, f.head.x - 0.35, -0.4, 'dark'),
      rr(f.head.x - 0.7, f.roof.y - 0.26, f.roof.x1 + 0.3, f.roof.y - 0.04, 0.07, 'accent'), rect(f.head.x - 0.6, f.roof.y - 0.1, f.roof.x1 + 0.2, f.roof.y - 0.04, 'dark', { flat: true }),
      rect(f.nose.x - 0.2, -0.3, f.nose.x + 0.3, 0.0, 'dark'),
    ],
  }],
  ['pickup-truck', 'Pickup Truck', 'Бортовий пікап із ящиками в кузові — вони падають на кожній ямі.', 'pickup', ['#c83a3a', '#f0f0f0'], {
    cargo: ['crate', 2],
    art: (f) => [hidden(tailgate(f.deck.x0, f.deck.y, 0.26, 'body'))],
    skin: (f) => [
      ...path([[f.roof.x0 - 0.12, f.deck.y], [f.roof.x0 - 0.08, f.roof.y - 0.12], [f.roof.x1, f.roof.y - 0.12]], 0.08, 'black'),
      ...[0.2, 0.45].map((dx) => [rr(f.roof.x0 + dx - 0.08, f.roof.y - 0.28, f.roof.x0 + dx + 0.08, f.roof.y - 0.14, 0.03, 'black'), circ(f.roof.x0 + dx, f.roof.y - 0.21, 0.05, 'light')]).flat(),
      ...pickup(f), ...grille(f.nose.x - 0.06, -0.14, f.nose.x + 0.03, 0.14, 2),
      ...shoulders(f.head),
      ...f.wheels.map((w) => rect(w.x - w.r - 0.08, 0.2, w.x - w.r - 0.02, 0.55, 'black')),
    ],
  }],
  ['motocross-bike', 'Motocross Bike', 'Кросовий мотоцикл: високі крила, шипи на шинах і трамплінний стрибок.', 'bike', ['#ff7a1a', '#2a2a2a'], {
    o: o({ wheel: 1.1 }), arch: 'bouncy',
    skin: (f) => [...bike(f, { style: 'dirt' }), circ(0.15, -0.12, 0.12, 'white'), rect(0.12, -0.18, 0.18, -0.06, 'black', { flat: true })],
  }],
  ['car-carrier', 'Car Carrier', 'Тягач із двоярусним автовозом-напівпричепом. Машинки на верхньому ярусі стоять вільно й висипаються на ямах і під ударами.', 'truck', ['#3a5ab0', '#e0e0e0'], {
    o: o({ len: 0.55, wheels: 2 }), wheelie: 0.15,
    // The top deck is open: its toy cars are loose cargo, like the logs on the timber lorry.
    cargo: ['toycar', 3],
    cargoAt: (f) => [f.wheels[0].x - 3.25, f.wheels[0].x - 0.05, f.deck.y - 0.78],
    skin: (f) => [...truckCab(f), ...shoulders(f.head)],
    links: (f) => [semi(f, (x0, x1, y) => {
      const mini = (x: number, yy: number, m: 'red' | 'yellow' | 'green' | 'blue') => [
        blob([[x, yy], [x, yy - 0.2], [x + 0.25, yy - 0.22], [x + 0.4, yy - 0.38], [x + 0.7, yy - 0.38], [x + 0.85, yy - 0.2], [x + 1.0, yy - 0.18], [x + 1.0, yy]], m, {}, 1),
        poly([[x + 0.45, yy - 0.22], [x + 0.48, yy - 0.33], [x + 0.68, yy - 0.33], [x + 0.78, yy - 0.22]], 'glass'),
        circ(x + 0.22, yy, 0.1, 'rubber'), circ(x + 0.8, yy, 0.1, 'rubber'), circ(x + 0.22, yy, 0.04, 'chrome'), circ(x + 0.8, yy, 0.04, 'chrome'),
        rect(x + 0.93, yy - 0.16, x + 1.0, yy - 0.1, 'light'), stripe(x + 0.05, x + 0.95, yy - 0.1, 0.03, 'white'),
      ];
      return {
        // low stops at both ends of the top deck: the cars roll off over them on a bump
        hit: [rect(x0 + 0.05, y - 0.78, x1 - 0.45, y - 0.68), rect(x0 + 0.02, y - 0.9, x0 + 0.12, y), rect(x1 - 0.55, y - 0.9, x1 - 0.45, y)],
        art: [
          ...[x0 + 0.02, (x0 + x1) / 2 - 0.25, x1 - 0.55].map((x) => rect(x, y - 0.9, x + 0.09, y, 'chrome')),
          rect(x0, y - 0.8, x1 - 0.45, y - 0.7, 'chrome'),
          ...[x0 + 0.02, x1 - 0.55].map((x) => rect(x - 0.03, y - 0.94, x + 0.12, y - 0.88, 'yellow')),
          ...mini(x0 + 0.25, y - 0.1, 'red'), ...mini(x0 + 1.45, y - 0.1, 'yellow'), ...mini(x0 + 2.6, y - 0.1, 'blue'),
        ],
      };
    })],
  }],
  ['bumper-car', 'Bumper Car', 'Атракціонна машинка на штанзі. Гумовий бампер — і бамс!', 'kart', ['#ff3a5a', '#ffd23f'], {
    drive: 'wheels',
    // No visible wheels: it rolls on hidden casters under the rubber skirt.
    s: 0.85, arch: 'tiny', glide: 0.27, parts: ['antenna'], bounce: 0.4, noLights: true, hideParts: true,
    skin: (f) => [
      rr(f.tail.x - 0.14, -0.06, f.nose.x + 0.12, 0.27, 0.15, 'rubber'),
      rr(f.tail.x - 0.05, 0.02, f.nose.x + 0.03, 0.07, 0.02, 'grey', { flat: true }),
      blob([[f.tail.x + 0.02, -0.02], [f.tail.x - 0.02, -0.5], [f.tail.x + 0.22, -0.6], [-0.35, -0.36], [0.35, -0.3], [f.nose.x - 0.15, -0.4], [f.nose.x, -0.2], [f.nose.x - 0.05, -0.02]], 'body', {}, 2),
      poly([[f.tail.x + 0.02, -0.2], [f.nose.x - 0.02, -0.16], [f.nose.x - 0.02, -0.1], [f.tail.x + 0.02, -0.14]], 'accent', { flat: true }),
      circ(0.55, -0.14, 0.13, 'white'), starShape(0.55, -0.14, 0.1, 'gold'),
      ...path([[f.tail.x + 0.2, -0.45], [f.tail.x + 0.25, -1.45]], 0.07, 'chrome'), circ(f.tail.x + 0.25, -1.5, 0.08, 'yellow'),
      ...seat(-0.32, -0.22, 0.32, 'accent'),
      seg([0.45, -0.24], [0.3, -0.45], 0.05, 'black'), seg([0.2, -0.5], [0.4, -0.4], 0.06, 'black'),
      ...shoulders(f.head, { depth: 0.34 }),
    ],
  }],
  ['forklift-truck', 'Forklift Truck', 'Складський навантажувач: вила підхоплюють суперника.', 'box', ['#ffc020', '#2a2a2a'], {
    // short as the real thing: the seat sits right over the counterweight, no deck behind it
    o: o({ len: 0.7 }), axles: [0.75, 1.1],
    s: 0.85, arch: 'scoop',
    skin: (f) => [
      rr(f.tail.x, -0.35, f.nose.x - 0.1, 0.3, 0.08, 'body'),
      rr(f.tail.x - 0.12, -0.58, f.tail.x + 0.55, 0.18, 0.12, 'dark'), ...[0, 1, 2, 3].map((i) => poly([[f.tail.x - 0.1, -0.4 + i * 0.16], [f.tail.x + 0.53, -0.5 + i * 0.16], [f.tail.x + 0.53, -0.44 + i * 0.16], [f.tail.x - 0.1, -0.34 + i * 0.16]], 'yellow', { flat: true })),
      ...path([[f.tail.x + 0.4, -0.35], [f.tail.x + 0.45, f.roof.y - 0.6], [f.nose.x - 0.45, f.roof.y - 0.6], [f.nose.x - 0.2, -0.35]], 0.12, 'dark'),
      stripe(f.tail.x + 0.55, f.nose.x - 0.1, 0.06, 0.07, 'black'), ...frontLamp(f.nose.x - 0.1, -0.22),
      ...seat(f.head.x - 0.05, -0.35, 0.4),
      ...beacon(f.tail.x + 0.6, f.roof.y - 0.65, 'orange', 0.14),
      ...shoulders(f.head, { depth: 0.34 }),
    ],
    // Mast and forks tilt on a hinge at the axle: they slide under a rival and tip back with the load.
    links: (f) => [{
      at: [f.nose.x, f.nose.y1 - 0.1], swing: [-22, 9], spring: 45, density: 0.22,
      hit: [rect(f.nose.x - 0.05, f.nose.y0 - 1.0, f.nose.x + 0.12, f.nose.y1), rect(f.nose.x + 0.12, f.nose.y1 - 0.12, f.nose.x + 1.0, f.nose.y1 - 0.03)],
      art: [
        rect(f.nose.x - 0.05, f.nose.y0 - 1.0, f.nose.x + 0.12, f.nose.y1, 'dark'), rect(f.nose.x + 0.02, f.nose.y0 - 1.0, f.nose.x + 0.07, f.nose.y1, 'grey', { flat: true }),
        rect(f.nose.x + 0.12, f.nose.y1 - 0.12, f.nose.x + 1.0, f.nose.y1 - 0.03, 'chrome'),
      ],
    }],
  }],
  ['hog', 'Hog', 'Важкий круїзер-чопер: довга вилка, високий кермо, багато хрому.', 'bike', ['#b03a1a', '#c0c0c8'], {
    o: o({ len: 1.3 }), mass: 1.3,
    // The rider sits low and back, between the sissy bar and the tank, arms up on tall ape-hangers.
    head: (f) => [f.head.x - 0.07, f.head.y + 0.06 - 0.36],
    rider: (f) => ({ pose: 'ride', front: true, hand: [f.head.x + 0.42, f.head.y + 0.4], foot: [f.head.x + 0.1, 0.06] }),
    // Drawn by hand: a stretched chopper with a long raked fork, ape-hanger bars, V-twin and sissy bar.
    skin: (f) => {
      const rw = f.wheels[0], fw = f.wheels[1], hx = f.head.x + 0.07;
      const top: Pt = [fw.x - 0.75, -0.8], grip: Pt = [f.head.x + 0.42, f.head.y + 0.4];
      return [
        // sissy bar and the low seat with a padded back
        ...path([[hx - 0.35, -0.3], [hx - 0.5, -0.95], [hx - 0.38, -1.02]], 0.07, 'chrome'),
        rr(hx - 0.48, -0.62, hx - 0.3, -0.28, 0.06, 'brown'),
        // rigid frame tubes from the rear axle to the neck
        seg([rw.x, rw.y], [hx + 0.1, 0.22], 0.1, 'chrome'), seg([rw.x, rw.y], [hx - 0.25, -0.28], 0.09, 'chrome'),
        seg([hx + 0.1, 0.22], [top[0], top[1] + 0.1], 0.1, 'chrome'), seg([hx - 0.2, -0.3], top, 0.1, 'chrome'),
        // V-twin with finned cylinders
        rr(hx + 0.05, -0.02, hx + 0.7, 0.32, 0.07, 'grey'),
        poly([[hx + 0.12, 0.0], [hx + 0.02, -0.36], [hx + 0.24, -0.38], [hx + 0.34, 0.0]], 'chrome'),
        poly([[hx + 0.42, 0.0], [hx + 0.48, -0.38], [hx + 0.7, -0.36], [hx + 0.62, 0.0]], 'chrome'),
        ...[0, 1, 2].flatMap((i) => [rect(hx + 0.06, -0.3 + i * 0.1, hx + 0.28, -0.27 + i * 0.1, 'dark', { flat: true }), rect(hx + 0.47, -0.3 + i * 0.1, hx + 0.68, -0.27 + i * 0.1, 'dark', { flat: true })]),
        circ(hx + 0.38, 0.2, 0.1, 'chrome'),
        // twin drag pipes along the bottom
        ...path([[hx + 0.3, 0.25], [hx - 0.2, 0.33], [rw.x - 0.55, 0.22]], 0.09, 'chrome'),
        ...path([[hx + 0.55, 0.2], [hx - 0.1, 0.22], [rw.x - 0.5, 0.08]], 0.08, 'chrome'),
        // seat, teardrop tank with flames, bobbed rear fender
        rr(hx - 0.45, -0.32, hx + 0.1, -0.18, 0.06, 'brown'),
        blob([[hx + 0.05, -0.4], [hx + 0.25, -0.66], [top[0] - 0.05, -0.68], [top[0] + 0.05, -0.5], [hx + 0.6, -0.36]], 'body', {}, 1),
        ...flameDecal(hx + 0.2, top[0] - 0.1, -0.5, 0.1),
        fender(rw.x, rw.y, rw.r, 0.12, 'body'),
        // the long raked fork, chrome all the way down to the front hub, a small front fender
        seg([fw.x, fw.y], top, 0.11, 'chrome'), seg([fw.x + 0.08, fw.y], [top[0] + 0.08, top[1]], 0.06, 'grey'),
        ell(top[0] - 0.05, top[1] + 0.25, 0.09, 0.11, 'chrome'), ell(top[0] + 0.03, top[1] + 0.25, 0.035, 0.09, 'light'),
        // tall ape-hanger bars, swept back to the rider's gloves
        ...path([[top[0], top[1]], [top[0] - 0.08, top[1] - 0.3], [grip[0] + 0.1, grip[1] - 0.16], grip], 0.07, 'chrome'),
        seg([grip[0] + 0.08, grip[1] - 0.02], [grip[0] - 0.04, grip[1] + 0.02], 0.08, 'black'),
        rearLamp(rw.x - 0.36, -0.12, 0.1),
      ];
    },
  }],
  ['ice-cream-van', 'Ice Cream Van', 'Фургон морозива. Стріляє ріжками — суперник замерзає.', 'van', ['#ffb0d0', '#ffffff'], {
    parts: ['cone'], hideParts: true,
    skin: (f) => [
      ...boxy(f, { round: 0.18 }),
      ...shoulders(f.head),
      rr(-1.25, -0.68, 0.1, -0.22, 0.04, 'cream'), rect(-1.2, -0.62, 0.05, -0.28, 'dark', { flat: true }),
      ...[-1.15, -0.85, -0.55, -0.25].map((x, i) => poly([[x - 0.06, -0.72], [x + 0.06, -0.72], [x, -0.42]], i % 2 ? 'pink' : 'white')),
      rect(-1.3, -0.24, 0.15, -0.17, 'white'),
      ...[0, 1, 2, 3, 4, 5].map((i) => poly([[-1.32 + i * 0.25, -0.86], [-1.07 + i * 0.25, -0.86], [-1.1 + i * 0.25, -0.7], [-1.35 + i * 0.25, -0.7]], i % 2 ? 'white' : 'red')),
      stripe(f.tail.x, f.nose.x, 0.1, 0.08, 'accent'), ...[-1.3, -0.9, -0.5, -0.1, 0.3].map((x) => ell(x, 0.02, 0.18, 0.08, 'white')),
      poly([[f.roof.x0 + 0.02, f.roof.y - 0.85], [f.roof.x0 + 0.58, f.roof.y - 0.85], [f.roof.x0 + 0.3, f.roof.y + 0.02]], 'tan'), ...[0.3, 0.55].map((h) => seg([f.roof.x0 + 0.3 - h * 0.3, f.roof.y - h], [f.roof.x0 + 0.3 + h * 0.3, f.roof.y - h], 0.04, 'brown')),
      circ(f.roof.x0 + 0.3, f.roof.y - 1.05, 0.36, 'pink'), circ(f.roof.x0 + 0.3, f.roof.y - 1.45, 0.26, 'cream'), circ(f.roof.x0 + 0.34, f.roof.y - 1.74, 0.1, 'red'),
    ],
  }],
  ['motorbike', 'Motorbike', 'Класичний швидкісний мотоцикл.', 'bike', ['#2a6ae0', '#ffffff'], {
    speed: 1.15,
    skin: (f) => [...bike(f, { style: 'sport' })],
  }],
  ['fire-truck', 'Fire Truck', 'Пожежна машина з драбиною. Брандспойт збиває суперника струменем води.', 'truck', ['#e02a2a', '#f0f0f0'], {
    gun: (f) => ({ at: [[f.deck.x1 + 0.85, -0.86]], aim: 4 }),
    parts: ['siren'], hideParts: true,
    // The ladder is raised and sways on its turntable: it reaches well past the cab.
    links: (f) => {
      const a: [number, number] = [f.deck.x0 + 0.3, -0.75], b: [number, number] = [f.deck.x1 + 1.6, -1.95];
      return [{ at: a, swing: [-9, 12], spring: 90, density: 0.12, hit: [seg(a, b, 0.16)], art: [...ladder(a, b, 0.2, 'chrome'), circ(a[0], a[1], 0.14, 'dark')] }];
    },
    skin: (f) => {
      const d = f.deck;
      return [
        ...truckCab(f),
        ...shoulders(f.head),
        rr(d.x0, -0.65, d.x1 + 0.05, 0.25, 0.06, 'body'),
        ...[0.15, 0.95, 1.75].map((dx) => rect(d.x0 + dx, -0.55, d.x0 + dx + 0.65, -0.1, 'grey', { ring: true })),
        ...[0.15, 0.95, 1.75].flatMap((dx) => [0.2, 0.4].map((dy) => rect(d.x0 + dx + 0.05, -0.55 + dy, d.x0 + dx + 0.6, -0.53 + dy, 'chrome', { flat: true }))),
        stripe(f.tail.x, f.nose.x, 0.02, 0.08, 'white'),
        rect(d.x1 - 0.2, -0.88, d.x1 - 0.05, -0.65, 'dark'),
        ...lightbar(f.roof.x0 + 0.05, f.roof.x1 - 0.1, f.roof.y, 'red', 'red'),
        circ(-0.65, 0.05, 0.14, 'gold'), circ(-0.65, 0.05, 0.06, 'dark'),
        stripe(f.tail.x, f.nose.x, 0.14, 0.04, 'white'),
        rr(f.tail.x - 0.15, 0.12, f.tail.x + 0.2, 0.2, 0.03, 'chrome'), ...ladder([f.tail.x + 0.05, 0.12], [f.tail.x + 0.05, -0.6], 0.12, 'chrome', 4),
        circ(d.x1 - 0.5, -0.3, 0.18, 'red'), circ(d.x1 - 0.5, -0.3, 0.08, 'chrome'),
      ];
    },
  }],
  ['police-car', 'Police Car', 'Патрульний седан. Сирена відкидає суперника звуковою хвилею.', 'sedan', ['#1a2a5a', '#ffffff'], {
    parts: ['siren'], hideParts: true,
    skin: (f) => [
      ...sedan(f, { bumper: 'black' }),
      blob([[-1.0, -0.14], [0.85, -0.14], [0.85, 0.16], [-1.0, 0.16]], 'white', {}, 1),
      ...door(-1.0, -0.14, -0.08, 0.22, 'white'), ...door(-0.04, -0.14, 0.85, 0.22, 'white'),
      starShape(-0.5, 0.02, 0.13, 'gold'), stripe(-0.2, 0.85, 0.06, 0.06, 'blue'),
      ...lightbar(-0.65, 0.15, f.roof.y),
      ...path([[f.nose.x - 0.05, -0.05], [f.nose.x + 0.15, 0.0], [f.nose.x + 0.15, 0.3], [f.nose.x - 0.05, 0.34]], 0.08, 'black'), seg([f.nose.x + 0.05, 0.15], [f.nose.x + 0.15, 0.15], 0.06, 'black'),
      seg([f.tail.x + 0.3, -0.16], [f.tail.x + 0.2, -0.7], 0.03, 'black'),
      ...shoulders(f.head),
    ],
  }],
  ['cherry-picker', 'Cherry Picker', 'Автовишка з люлькою на стрілі.', 'truck', ['#f0f0f0', '#ff8a1a'], {
    // The driver works from the basket: the boom sways, and the head rides up there with it.
    headOn: 0, head: (f) => [f.deck.x0 + 0.52, f.deck.y - 1.95],
    links: (f) => {
      const d = f.deck;
      return [{
        at: [d.x0 + 0.38, d.y - 0.2], swing: [-28, 28], spring: 16, density: 0.3,
        hit: [seg([d.x0 + 0.35, d.y - 0.2], [d.x0 + 0.48, d.y - 1.45], 0.16), rect(d.x0 + 0.2, d.y - 1.62, d.x0 + 0.85, d.y - 1.38), rect(d.x0 + 0.2, d.y - 1.9, d.x0 + 0.27, d.y - 1.6), rect(d.x0 + 0.78, d.y - 1.9, d.x0 + 0.85, d.y - 1.6)],
        art: [
          ...path([[d.x0 + 0.35, d.y - 0.2], [d.x0 + 0.48, d.y - 1.45]], 0.16, 'accent'),
          rr(d.x0 + 0.2, d.y - 1.62, d.x0 + 0.85, d.y - 1.38, 0.04, 'accent'),
          ...[0.2, 0.79].map((dx) => rect(d.x0 + dx, d.y - 1.88, d.x0 + dx + 0.06, d.y - 1.6, 'chrome')),
          rect(d.x0 + 0.2, d.y - 1.92, d.x0 + 0.85, d.y - 1.85, 'chrome'),
        ],
      }];
    },
    skin: (f) => {
      const d = f.deck;
      return [
        ...truckCab(f),
        ...shoulders(f.head),
        stripe(f.tail.x, f.nose.x, 0.04, 0.08, 'accent'),
        rr(d.x0 + 0.05, d.y - 0.3, d.x0 + 0.7, d.y + 0.05, 0.04, 'grey'), ...[0, 1, 2].map((i) => poly([[d.x0 + 0.08 + i * 0.22, d.y + 0.02], [d.x0 + 0.2 + i * 0.22, d.y + 0.02], [d.x0 + 0.3 + i * 0.22, d.y - 0.28], [d.x0 + 0.18 + i * 0.22, d.y - 0.28]], 'yellow', { flat: true })),
        circ(d.x0 + 0.38, d.y - 0.2, 0.12, 'dark'),
        ...beacon(f.roof.x0 + 0.35, f.roof.y, 'orange', 0.14),
        ...[0.1, 1.4].map((dx) => rect(d.x0 + dx, d.y, d.x0 + dx + 0.08, 0.3, 'dark')),
      ];
    },
  }],
  ['golf-cart', 'Golf Cart', 'Електричний гольф-кар. Б\'є м\'ячиком для гольфу точно в шолом.', 'buggy', ['#f0f0f0', '#3ab04a'], {
    s: 0.85, o: o({ wheel: 0.82 }),
    skin: (f) => [
      blob([[f.tail.x, 0.3], [f.tail.x, -0.2], [-0.3, -0.18], [0.5, -0.16], [f.nose.x - 0.05, -0.08], [f.nose.x + 0.02, 0.3]], 'body', {}, 1),
      poly([[f.tail.x + 0.02, 0.04], [f.nose.x, 0.04], [f.nose.x, 0.12], [f.tail.x + 0.02, 0.12]], 'accent', { flat: true }),
      poly([[0.45, -0.16], [0.6, -0.16], [0.48, f.roof.y + 0.04], [0.4, f.roof.y + 0.04]], 'glass'), ...frontLamp(f.nose.x, -0.02, 0.1),
      ...seat(f.head.x + 0.05, -0.12, 0.42, 'accent'),
      seg([-0.85, -0.12], [-0.75, f.roof.y], 0.07, 'chrome'), seg([0.53, -0.1], [0.41, -0.36], 0.07, 'chrome'),
      rr(f.roof.x0 - 0.15, f.roof.y - 0.12, f.roof.x1 + 0.15, f.roof.y + 0.02, 0.05, 'accent'),
      rr(f.tail.x + 0.02, -0.72, f.tail.x + 0.32, -0.08, 0.06, 'black'),
      ...[0.06, 0.16, 0.24].map((dx, i) => seg([f.tail.x + dx + 0.04, -0.72], [f.tail.x + dx - 0.02 + i * 0.05, -1.05], 0.05, 'chrome')),
      ...fenders(f, 'body', 0.08), wheelPlate(f.nose.x - 0.25),
      ...shoulders(f.head, { depth: 0.34 }),
    ],
  }],
  ['baby-carriage', 'Baby Carriage', 'Дитячий візочок з каптуром і брязкальцем.', 'cart', ['#7ab0f0', '#ffffff'], {
    axles: [1.2, 0.85], wheelie: 0.6,
    noLights: true,
    skin: (f) => [
      blob([[f.tail.x + 0.05, f.deck.y], [f.nose.x - 0.05, f.deck.y], [f.nose.x - 0.15, 0.12], [f.tail.x + 0.15, 0.12]], 'body', {}, 2),
      blob([[f.tail.x - 0.05, f.deck.y + 0.05], [f.tail.x + 0.05, f.deck.y - 0.6], [f.tail.x + 0.55, f.deck.y - 0.85], [f.tail.x + 0.85, f.deck.y + 0.05]], 'accent', {}, 2),
      ...[0.25, 0.45, 0.65].map((dx) => seg([f.tail.x + 0.1, f.deck.y], [f.tail.x + dx, f.deck.y - 0.75 + dx * 0.4], 0.05, 'white')),
      stripe(f.tail.x + 0.1, f.nose.x - 0.1, f.deck.y + 0.12, 0.08, 'white'),
      ...path([[f.tail.x + 0.05, f.deck.y + 0.1], [f.tail.x - 0.45, f.deck.y - 0.5]], 0.06, 'chrome'), rr(f.tail.x - 0.6, f.deck.y - 0.56, f.tail.x - 0.35, f.deck.y - 0.44, 0.04, 'black'),
      seg([0.0, 0.12], [-0.3, 0.4], 0.05, 'chrome'), seg([0.0, 0.12], [0.3, 0.4], 0.05, 'chrome'),
      circ(0.25, f.deck.y + 0.3, 0.1, 'gold'), circ(0.25, f.deck.y + 0.3, 0.05, 'red'),
      ...Array.from({ length: 6 }, (_, i) => circ(f.tail.x + 0.2 + i * ((f.nose.x - f.tail.x - 0.4) / 5), f.deck.y + 0.02, 0.07, 'white')),
      ...[-0.3, 0.3].map((x) => path([[x * 0.4, 0.14], [x, 0.22], [x * 0.4, 0.32], [x, 0.4]], 0.04, 'chrome')).flat(),
      ...shoulders(f.head),
    ],
  }],
  ['tanker-truck', 'Tanker Truck', 'Тягач із цистерною-напівпричепом: вона мотляється ззаду й складається на поворотах.', 'truck', ['#e0e0e0', '#3a6ad8'], {
    o: o({ len: 0.55, wheels: 2 }), wheelie: 0.15,
    skin: (f) => [...truckCab(f, { mat: 'accent', stack: true }), ...shoulders(f.head)],
    links: (f) => [semi(f, (x0, x1, y) => ({
      hit: [rect(x0 + 0.05, y - 1.02, x1 - 0.1, y)],
      art: [
        tank(x0 - 0.02, x1 - 0.05, y - 0.52, 0.52, 'chrome'),
        stripe(x0 + 0.1, x1 - 0.15, y - 0.52, 0.12, 'accent'),
        ...[0.9, 1.9, 2.9].map((dx) => rect(x0 + dx, y - 1.02, x0 + dx + 0.07, y + 0.0, 'grey', { flat: true })),
        poly([[x0 + 1.9, y - 0.8], [x0 + 2.18, y - 0.52], [x0 + 1.9, y - 0.24], [x0 + 1.62, y - 0.52]], 'orange'), rect(x0 + 1.87, y - 0.64, x0 + 1.93, y - 0.44, 'black', { flat: true }),
        rr(x0 + 0.4, y - 1.12, x0 + 0.8, y - 1.0, 0.03, 'grey'), rr(x0 + 2.4, y - 1.12, x0 + 2.8, y - 1.0, 0.03, 'grey'),
        rect(x0 + 0.3, y - 1.1, x1 - 0.3, y - 1.06, 'grey'), ...ladder([x1 - 0.35, y], [x1 - 0.35, y - 1.0], 0.12, 'grey', 5),
        rect(x0 + 0.1, y - 0.36, x1 - 0.15, y - 0.32, 'dark', { flat: true }), rearLamp(x0 - 0.02, y + 0.06, 0.1),
      ],
    }))],
  }],
  ['roadster', 'Roadster', 'Відкритий дводверний спорткар зі стрічками на капоті.', 'coupe', ['#c02a2a', '#f0e0c0'], {
    o: o({ open: true, wheel: 0.85 }), speed: 1.1,
    skin: (f) => [
      ...sedan(f, { roof: 'open', top: -0.55, rx1: 0.3 }),
      ...shoulders(f.head),
      stripe(0.3, f.nose.x - 0.1, -0.12, 0.05, 'accent'), stripe(0.3, f.nose.x - 0.1, -0.03, 0.05, 'accent'),
      ...seat(f.head.x + 0.02, -0.16, 0.35, 'brown'),
      ell(f.tail.x + 0.4, -0.22, 0.2, 0.08, 'black'),
      ...spare(f.tail.x - 0.1, -0.2, 0.22),
      ...f.wheels.map((w) => ell(w.x, w.y, w.r * 0.48, w.r * 0.48, 'white')),
    ],
  }],
  ['rowboat', 'Rowboat', 'Дерев\'яний човен із веслами на колесах.', 'boat', ['#a06a3a', '#e0c080'], {
    s: 0.85, o: o({ mat: 'wood', wheel: 0.75 }), noLights: true,
    // the frame's seat block rises above the drawn thwart: cut to the drawn height
    hull: (f) => {
      const [hullPoly, seat] = f.polys.filter((p) => !p.deco);
      return [hullPoly, clipRect(seat, -Infinity, -0.52)];
    },
    skin: (f) => [
      blob([[f.tail.x - 0.05, -0.5], [f.nose.x + 0.1, -0.6], [f.nose.x - 0.2, -0.1], [f.nose.x - 0.6, 0.12], [f.tail.x + 0.3, 0.12]], 'wood', {}, 1),
      stripe(f.tail.x, f.nose.x - 0.1, -0.42, 0.08, 'accent'),
      ...[-0.25, -0.05].map((y) => stripe(f.tail.x + 0.15, f.nose.x - 0.4, y, 0.025, 'brown')),
      poly([[f.tail.x + 0.3, 0.02], [f.nose.x - 0.6, 0.02], [f.nose.x - 0.6, 0.12], [f.tail.x + 0.3, 0.12]], 'red', { flat: true }),
      rr(f.tail.x + 0.2, 0.12, f.nose.x - 0.5, 0.24, 0.04, 'dark'),
      ...path([[-0.7, -0.7], [0.3, 0.25]], 0.07, 'tan'), ell(0.35, 0.28, 0.18, 0.07, 'tan'),
      ...path([[-0.3, -0.7], [-1.3, 0.2]], 0.07, 'tan'), ell(-1.35, 0.24, 0.18, 0.07, 'tan'),
      ell(-1.05, -0.62, 0.16, 0.08, 'orange'),
      ...shoulders(f.head, { depth: 0.34 }),
    ],
  }],
  ['sports-car', 'Sports Car', 'Низький швидкісний спорткар з антикрилом.', 'sports', ['#ff2a2a', '#1a1a1a'], {
    parts: ['wing'], hideParts: true,
    skin: (f) => [
      ...sedan(f, { roof: 'coupe', top: -0.5, rx0: -0.7, rx1: 0.05, glass: 'dark', bumper: 'black' }),
      seg([f.tail.x + 0.25, -0.12], [f.tail.x + 0.2, -0.38], 0.07, 'black'), rr(f.tail.x - 0.1, -0.5, f.tail.x + 0.55, -0.36, 0.03, 'black'),
      poly([[f.nose.x - 0.2, 0.0], [f.tail.x + 0.2, -0.12], [f.tail.x + 0.2, 0.02], [f.nose.x - 0.2, 0.06]], 'accent', { flat: true }),
      rr(-0.55, 0.06, -0.05, 0.2, 0.04, 'black'), ...[0, 1, 2].map((i) => rect(-0.5 + i * 0.15, 0.09, -0.42 + i * 0.15, 0.17, 'dark', { flat: true })),
      circ(0.4, -0.05, 0.13, 'white'), rect(0.37, -0.13, 0.43, 0.03, 'black', { flat: true }),
      ...shoulders(f.head),
    ],
  }],
  ['superstar-dragster', 'Superstar Dragster', 'Зірковий дрегстер із ракетою й плавником.', 'dragster', ['#c02ae0', '#ffd23f'], {
    parts: ['booster', 'fin'], hideParts: true,
    skin: (f) => [
      poly([[f.tail.x + 0.4, -0.15], [f.tail.x - 0.1, -1.0], [f.tail.x + 0.35, -0.95], [f.tail.x + 1.0, -0.15]], 'accent'),
      rr(f.tail.x - 0.35, -0.12, f.tail.x + 0.1, 0.12, 0.05, 'grey'), rr(f.tail.x - 0.45, -0.08, f.tail.x - 0.3, 0.08, 0.03, 'red'),
      ...dragsterBody(f),
      ...shoulders(f.head),
      ...seat(-0.95, -0.15, 0.45, 'accent'),
      starShape(0.4, 0.02, 0.16), starShape(1.3, 0.08, 0.1), starShape(f.tail.x + 0.4, -0.6, 0.14, 'white'),
    ],
  }],
  ['toxic-truck', 'Toxic Waste Truck', 'Вантажівка з токсичними бочками. Скинута бочка вибухає від дотику.', 'truck', ['#3a3a3a', '#7aff3a'], {
    cargo: ['barrel', 3],
    art: (f) => [hidden(tailgate(f.deck.x0, f.deck.y, 0.35, 'accent'))],
    skin: (f) => [
      ...truckCab(f),
      rr(f.deck.x0, f.deck.y - 0.3, f.deck.x0 + 0.1, f.deck.y + 0.05, 0.02, 'accent'),
      rr(f.deck.x0, f.deck.y - 0.02, f.deck.x1, f.deck.y + 0.1, 0.03, 'accent'),
      ...[f.deck.x0 + 0.05, (f.deck.x0 + f.deck.x1) / 2, f.deck.x1 - 0.1].map((x) => rect(x, f.deck.y - 0.5, x + 0.06, f.deck.y, 'grey')), rect(f.deck.x0, f.deck.y - 0.52, f.deck.x1, f.deck.y - 0.47, 'grey'),
      ...[0, 1, 2, 3, 4, 5].map((i) => poly([[f.tail.x + 0.1 + i * 0.5, 0.3], [f.tail.x + 0.3 + i * 0.5, 0.3], [f.tail.x + 0.45 + i * 0.5, 0.1], [f.tail.x + 0.25 + i * 0.5, 0.1]], 'yellow', { flat: true })),
      circ(1.45, -0.2, 0.12, 'yellow'), ...[0, 1, 2].map((i) => poly([[1.45, -0.2], [1.45 + Math.cos(i * 2.1) * 0.11, -0.2 + Math.sin(i * 2.1) * 0.11], [1.45 + Math.cos(i * 2.1 + 0.8) * 0.11, -0.2 + Math.sin(i * 2.1 + 0.8) * 0.11]], 'black', { flat: true })),
      // toxic goo slopping over the bed, dripping down the side, a radiation sign on the door
      blob([[f.deck.x0 + 0.1, f.deck.y - 0.05], [f.deck.x0 + 0.5, f.deck.y - 0.18], [f.deck.x1 - 0.4, f.deck.y - 0.15], [f.deck.x1 - 0.05, f.deck.y - 0.05]], 'accent', {}, 1),
      ...[f.deck.x0 + 0.3, f.deck.x0 + 0.9, f.deck.x1 - 0.5].flatMap((x, i) => [...path([[x, f.deck.y + 0.08], [x + 0.02, f.deck.y + 0.25 + i * 0.06]], 0.07, 'accent'), circ(x + 0.02, f.deck.y + 0.28 + i * 0.06, 0.05, 'accent')]),
      ...[[f.deck.x0 + 0.6, f.deck.y - 0.35], [f.deck.x1 - 0.7, f.deck.y - 0.45]].map(([x, y]) => circ(x, y, 0.05, 'accent', { flat: true })),
      ...shoulders(f.head),
    ],
  }],
  ['helmet-car', 'Helmet Car', 'Машина-шолом: візор, гребінь і шолом, який береже голову.', 'blob', ['#ffd23f', '#e02a2a'], {
    o: o({ shape: 'egg' }), noLights: true,
    skin: (f) => [
      blob([[-0.75, 0.2], [-0.95, -0.35], [-0.6, -1.05], [0.0, -1.3], [0.6, -1.05], [0.95, -0.35], [0.75, 0.2]], 'body', {}, 2),
      blob([[0.1, -0.85], [0.9, -0.5], [0.95, -0.15], [0.2, -0.28]], 'glass', {}, 1),
      blob([[-0.15, -1.28], [0.05, -1.32], [0.05, 0.15], [-0.15, 0.15]], 'accent', {}, 1),
      stripe(-0.85, 0.85, -0.05, 0.1, 'accent'), circ(-0.5, -0.5, 0.1, 'white'),
      poly([[0.3, -0.75], [0.6, -0.62], [0.55, -0.56], [0.28, -0.68]], 'white', { flat: true }),
      ...[0, 1, 2].map((i) => rect(-0.7 + i * 0.12, -0.3, -0.64 + i * 0.12, -0.14, 'dark', { flat: true })),
      rr(-0.8, 0.12, 0.8, 0.28, 0.06, 'dark'), rr(0.55, -0.2, 0.92, 0.1, 0.06, 'accent'),
      ...shoulders(f.head),
    ],
  }],
  ['muscle-car', 'Muscle Car', 'Потужне купе з подвійними гоночними смугами.', 'coupe', ['#ff8a1a', '#1a1a1a'], {
    axles: [0.9, 0.78], o: o({ len: 1.15 }),
    parts: ['wing'], speed: 1.1, accel: 1.1, hideParts: true,
    skin: (f) => [
      ...sedan(f, { roof: 'coupe', bumper: 'chrome' }),
      ...shoulders(f.head),
      stripe(f.tail.x + 0.05, f.nose.x - 0.1, -0.1, 0.07, 'white'), stripe(f.tail.x + 0.05, f.nose.x - 0.05, 0.01, 0.07, 'white'),
      // the double racing stripes run over the roof too
      rect(f.roof.x0 + 0.25, f.roof.y - 0.01, f.roof.x0 + 0.33, f.roof.y + 0.06, 'white', { flat: true }), rect(f.roof.x0 + 0.38, f.roof.y - 0.01, f.roof.x0 + 0.46, f.roof.y + 0.06, 'white', { flat: true }),
      rr(0.5, -0.36, 1.05, -0.14, 0.05, 'black'), rect(0.55, -0.3, 1.0, -0.26, 'dark', { flat: true }),
      ...path([[-0.2, 0.26], [f.tail.x - 0.15, 0.24]], 0.09, 'chrome'),
      seg([f.tail.x + 0.2, -0.14], [f.tail.x + 0.15, -0.34], 0.06, 'black'), rr(f.tail.x - 0.05, -0.42, f.tail.x + 0.45, -0.32, 0.03, 'black'),
      ...grille(f.nose.x - 0.06, -0.1, f.nose.x + 0.03, 0.14, 2),
    ],
  }],
]);

function wheelPlate(x: number): CarPoly {
  return rr(x - 0.1, -0.1, x + 0.1, 0.0, 0.03, 'chrome');
}
