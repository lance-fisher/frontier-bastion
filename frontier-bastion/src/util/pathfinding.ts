/**
 * A* pathfinding on a tile grid.
 * Supports diagonal movement. Cost: cardinal=10, diagonal=14 (approx √2*10).
 */

interface PathNode {
  x: number;
  y: number;
  g: number;
  h: number;
  f: number;
  parent: PathNode | null;
}

const CARDINAL_COST = 10;
const DIAGONAL_COST = 14;

const DIRS = [
  { dx: 0, dy: -1, cost: CARDINAL_COST },
  { dx: 1, dy: 0, cost: CARDINAL_COST },
  { dx: 0, dy: 1, cost: CARDINAL_COST },
  { dx: -1, dy: 0, cost: CARDINAL_COST },
  { dx: 1, dy: -1, cost: DIAGONAL_COST },
  { dx: 1, dy: 1, cost: DIAGONAL_COST },
  { dx: -1, dy: 1, cost: DIAGONAL_COST },
  { dx: -1, dy: -1, cost: DIAGONAL_COST },
];

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  // Octile distance heuristic
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return CARDINAL_COST * (dx + dy) + (DIAGONAL_COST - 2 * CARDINAL_COST) * Math.min(dx, dy);
}

export interface PathResult {
  path: { x: number; y: number }[];
  found: boolean;
}

/**
 * Find path from (sx,sy) to (gx,gy) on the given passability grid.
 * passable is a flat Uint8Array where passable[y * width + x] > 0 means walkable.
 * Returns array of tile coords from start to goal (inclusive), or partial path if blocked.
 * maxSearchNodes limits computation for large maps.
 */
export function findPath(
  sx: number, sy: number,
  gx: number, gy: number,
  width: number, height: number,
  passable: Uint8Array,
  maxSearchNodes = 2000
): PathResult {
  if (sx === gx && sy === gy) return { path: [{ x: sx, y: sy }], found: true };
  if (gx < 0 || gy < 0 || gx >= width || gy >= height) return { path: [], found: false };
  if (!passable[gy * width + gx]) {
    // Goal blocked — find nearest passable tile to goal
    // Simple: just return empty. Caller can handle.
    return { path: [], found: false };
  }

  const openSet: PathNode[] = [];
  const closed = new Set<number>();
  const gScores = new Map<number, number>();

  const key = (x: number, y: number) => y * width + x;

  const startNode: PathNode = {
    x: sx, y: sy,
    g: 0, h: heuristic(sx, sy, gx, gy),
    f: heuristic(sx, sy, gx, gy),
    parent: null,
  };
  openSet.push(startNode);
  gScores.set(key(sx, sy), 0);

  let searched = 0;
  let bestNode = startNode; // Track closest node for partial path

  while (openSet.length > 0 && searched < maxSearchNodes) {
    searched++;

    // Find node with lowest f (simple linear scan; fine for our scale)
    let bestIdx = 0;
    for (let i = 1; i < openSet.length; i++) {
      if (openSet[i].f < openSet[bestIdx].f) bestIdx = i;
    }
    const current = openSet[bestIdx];
    openSet.splice(bestIdx, 1);

    if (current.x === gx && current.y === gy) {
      return { path: reconstructPath(current), found: true };
    }

    const ck = key(current.x, current.y);
    if (closed.has(ck)) continue;
    closed.add(ck);

    if (current.h < bestNode.h) bestNode = current;

    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (!passable[ny * width + nx]) continue;

      // For diagonal moves, ensure both adjacent cardinal tiles are passable
      if (dir.cost === DIAGONAL_COST) {
        if (!passable[current.y * width + nx] || !passable[ny * width + current.x]) continue;
      }

      const nk = key(nx, ny);
      if (closed.has(nk)) continue;

      const tentG = current.g + dir.cost;
      const prevG = gScores.get(nk);
      if (prevG !== undefined && tentG >= prevG) continue;

      gScores.set(nk, tentG);
      const h = heuristic(nx, ny, gx, gy);
      openSet.push({
        x: nx, y: ny,
        g: tentG, h, f: tentG + h,
        parent: current,
      });
    }
  }

  // Return partial path to closest explored node
  if (bestNode !== startNode) {
    return { path: reconstructPath(bestNode), found: false };
  }
  return { path: [], found: false };
}

function reconstructPath(node: PathNode): { x: number; y: number }[] {
  const path: { x: number; y: number }[] = [];
  let current: PathNode | null = node;
  while (current) {
    path.push({ x: current.x, y: current.y });
    current = current.parent;
  }
  path.reverse();
  return path;
}
