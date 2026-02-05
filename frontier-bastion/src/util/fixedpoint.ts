/**
 * Fixed-point helpers. Positions stored as integers (1/100 tile units).
 * This avoids floating-point non-determinism in the sim layer.
 */
export const FP_SCALE = 100;

export function toFP(val: number): number {
  return Math.round(val * FP_SCALE);
}

export function fromFP(val: number): number {
  return val / FP_SCALE;
}

export function fpDist(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  // Integer sqrt approximation — good enough for distance comparisons
  return Math.round(Math.sqrt(dx * dx + dy * dy));
}

export function fpDistSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Tile coordinate from fixed-point position */
export function fpToTile(fp: number): number {
  return Math.floor(fp / FP_SCALE);
}
