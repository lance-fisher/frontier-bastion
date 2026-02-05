/**
 * Deterministic seeded PRNG (xorshift32).
 * Used by the simulation instead of Math.random().
 */
export class SeededRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed | 0 || 1;
  }

  /** Returns a value in [0, 1) */
  next(): number {
    let s = this.state;
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    this.state = s;
    return ((s >>> 0) % 1000000) / 1000000;
  }

  /** Returns integer in [min, max] inclusive */
  nextInt(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  getState(): number {
    return this.state;
  }

  setState(s: number): void {
    this.state = s;
  }
}
