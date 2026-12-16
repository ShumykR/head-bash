import { describe, it, expect, beforeEach } from 'vitest';
import { carPoolOf, DEFAULTS, loadSettings, type Settings } from '../src/ui/settings';

const cars = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
const withSet = (carSet: Settings['carSet']): Settings => ({ ...DEFAULTS, carSet });

describe('random car sets', () => {
  it('an unset set means every car', () => {
    expect(carPoolOf(withSet([null, null]), 0, cars)).toEqual(cars);
  });
  it('a set limits the draw to its cars, per player', () => {
    const s = withSet([['b', 'c'], ['d', 'gone']]);
    expect(carPoolOf(s, 0, cars).map((c) => c.id)).toEqual(['b', 'c']);
    expect(carPoolOf(s, 1, cars).map((c) => c.id)).toEqual(['d']);
  });
  it('a set of cars that no longer exist falls back to every car', () => {
    expect(carPoolOf(withSet([['gone'], null]), 0, cars)).toEqual(cars);
  });
});

describe('older saved settings', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  });
  it('the one switch for both players becomes one per player', () => {
    localStorage.setItem('hba-settings-v1', JSON.stringify({ randomCars: false }));
    const s = loadSettings();
    expect(s.random).toEqual([false, false]);
    expect((s as any).randomCars).toBeUndefined();
  });
  it('new settings keep their own choice', () => {
    localStorage.setItem('hba-settings-v1', JSON.stringify({ random: [true, false], carSet: [['a'], null] }));
    const s = loadSettings();
    expect(s.random).toEqual([true, false]);
    expect(s.carSet).toEqual([['a'], null]);
  });
});
