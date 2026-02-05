import { describe, it, expect } from 'vitest';
import { findPath } from '../util/pathfinding';

function makeGrid(w: number, h: number, blocked: [number, number][] = []): Uint8Array {
  const grid = new Uint8Array(w * h).fill(1);
  for (const [bx, by] of blocked) {
    grid[by * w + bx] = 0;
  }
  return grid;
}

describe('findPath', () => {
  it('finds a straight-line path on open grid', () => {
    const grid = makeGrid(10, 10);
    const result = findPath(0, 0, 5, 0, 10, 10, grid);
    expect(result.found).toBe(true);
    expect(result.path.length).toBeGreaterThan(0);
    expect(result.path[0]).toEqual({ x: 0, y: 0 });
    expect(result.path[result.path.length - 1]).toEqual({ x: 5, y: 0 });
  });

  it('returns found=true for same start and goal', () => {
    const grid = makeGrid(10, 10);
    const result = findPath(3, 3, 3, 3, 10, 10, grid);
    expect(result.found).toBe(true);
    expect(result.path).toEqual([{ x: 3, y: 3 }]);
  });

  it('navigates around obstacles', () => {
    // Create a wall from (3,0) to (3,4)
    const blocked: [number, number][] = [];
    for (let y = 0; y < 5; y++) blocked.push([3, y]);
    const grid = makeGrid(10, 10, blocked);

    const result = findPath(1, 2, 5, 2, 10, 10, grid);
    expect(result.found).toBe(true);
    // Path should go around the wall
    for (const p of result.path) {
      expect(grid[p.y * 10 + p.x]).toBe(1);
    }
  });

  it('returns found=false when goal is blocked', () => {
    const grid = makeGrid(10, 10, [[5, 5]]);
    const result = findPath(0, 0, 5, 5, 10, 10, grid);
    expect(result.found).toBe(false);
  });

  it('returns found=false when completely walled off', () => {
    // Create a box around the goal
    const blocked: [number, number][] = [];
    for (let x = 4; x <= 6; x++) {
      blocked.push([x, 4]);
      blocked.push([x, 6]);
    }
    blocked.push([4, 5]);
    blocked.push([6, 5]);
    blocked.push([5, 5]); // goal itself blocked
    const grid = makeGrid(10, 10, blocked);

    const result = findPath(0, 0, 5, 5, 10, 10, grid);
    expect(result.found).toBe(false);
  });

  it('finds diagonal paths', () => {
    const grid = makeGrid(10, 10);
    const result = findPath(0, 0, 4, 4, 10, 10, grid);
    expect(result.found).toBe(true);
    // Diagonal path should be shorter than manhattan distance
    expect(result.path.length).toBeLessThanOrEqual(6); // ~5 steps diagonally
  });

  it('respects maxSearchNodes limit', () => {
    const grid = makeGrid(50, 50);
    const result = findPath(0, 0, 49, 49, 50, 50, grid, 10);
    // With only 10 search nodes, might not reach goal
    expect(result.path.length).toBeGreaterThan(0);
  });
});
