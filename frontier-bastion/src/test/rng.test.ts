import { describe, it, expect } from 'vitest';
import { SeededRNG } from '../util/rng';

describe('SeededRNG', () => {
  it('produces deterministic output for the same seed', () => {
    const a = new SeededRNG(12345);
    const b = new SeededRNG(12345);
    for (let i = 0; i < 100; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('produces different output for different seeds', () => {
    const a = new SeededRNG(1);
    const b = new SeededRNG(2);
    // At least one of the first 10 values should differ
    let allSame = true;
    for (let i = 0; i < 10; i++) {
      if (a.next() !== b.next()) allSame = false;
    }
    expect(allSame).toBe(false);
  });

  it('next() returns values in [0, 1)', () => {
    const rng = new SeededRNG(42);
    for (let i = 0; i < 1000; i++) {
      const val = rng.next();
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it('nextInt returns values in [min, max]', () => {
    const rng = new SeededRNG(99);
    for (let i = 0; i < 200; i++) {
      const val = rng.nextInt(3, 7);
      expect(val).toBeGreaterThanOrEqual(3);
      expect(val).toBeLessThanOrEqual(7);
    }
  });

  it('state can be saved and restored', () => {
    const rng = new SeededRNG(42);
    for (let i = 0; i < 50; i++) rng.next();
    const savedState = rng.getState();
    const val1 = rng.next();

    rng.setState(savedState);
    const val2 = rng.next();
    expect(val1).toBe(val2);
  });
});
