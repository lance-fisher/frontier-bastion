import { TerrainType, TERRAIN_PASSABLE } from '../data/terrain';
import { OreNode, GameState } from './types';
import { SeededRNG } from '../util/rng';

const DEFAULT_MAP_W = 64;
const DEFAULT_MAP_H = 64;

/**
 * Generate a simple tile map with terrain and ore fields.
 * Player HQ area is near center-bottom; ore fields scattered around.
 */
export function generateMap(seed: number, width = DEFAULT_MAP_W, height = DEFAULT_MAP_H): {
  terrain: number[];
  oreNodes: OreNode[];
  playerStart: { x: number; y: number };
} {
  const rng = new SeededRNG(seed);
  const terrain = new Array(width * height).fill(TerrainType.Grass);

  // Scatter some dirt patches
  for (let i = 0; i < 40; i++) {
    const cx = rng.nextInt(2, width - 3);
    const cy = rng.nextInt(2, height - 3);
    const r = rng.nextInt(2, 5);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            terrain[ty * width + tx] = TerrainType.Dirt;
          }
        }
      }
    }
  }

  // Some rock formations
  for (let i = 0; i < 15; i++) {
    const cx = rng.nextInt(3, width - 4);
    const cy = rng.nextInt(3, height - 4);
    const r = rng.nextInt(1, 3);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            terrain[ty * width + tx] = TerrainType.Rock;
          }
        }
      }
    }
  }

  // Small water patches
  for (let i = 0; i < 6; i++) {
    const cx = rng.nextInt(5, width - 6);
    const cy = rng.nextInt(5, height - 6);
    const r = rng.nextInt(2, 4);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            terrain[ty * width + tx] = TerrainType.Water;
          }
        }
      }
    }
  }

  // Player start area: clear a region near center-bottom
  const playerStart = { x: Math.floor(width / 2), y: Math.floor(height * 0.7) };
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const tx = playerStart.x + dx;
      const ty = playerStart.y + dy;
      if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
        terrain[ty * width + tx] = TerrainType.Grass;
      }
    }
  }

  // Ore fields - scattered, some near player, some far
  const oreNodes: OreNode[] = [];
  const orePositions = [
    // Near player
    { x: playerStart.x - 8, y: playerStart.y - 2 },
    { x: playerStart.x + 8, y: playerStart.y - 2 },
    { x: playerStart.x, y: playerStart.y - 10 },
    // Medium distance
    { x: playerStart.x - 15, y: playerStart.y - 8 },
    { x: playerStart.x + 15, y: playerStart.y - 8 },
    // Far
    { x: Math.floor(width * 0.2), y: Math.floor(height * 0.2) },
    { x: Math.floor(width * 0.8), y: Math.floor(height * 0.2) },
    { x: Math.floor(width * 0.5), y: Math.floor(height * 0.15) },
  ];

  for (const op of orePositions) {
    const cx = Math.max(2, Math.min(width - 3, op.x));
    const cy = Math.max(2, Math.min(height - 3, op.y));
    // Mark a 3x3 ore patch
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
          terrain[ty * width + tx] = TerrainType.OreField;
        }
      }
    }
    oreNodes.push({
      tileX: cx,
      tileY: cy,
      remaining: 2000 + rng.nextInt(0, 1000),
      maxAmount: 3000,
    });
  }

  return { terrain, oreNodes, playerStart };
}

/** Build the passability grid from terrain + buildings */
export function rebuildPassability(state: GameState): void {
  const { mapWidth, mapHeight, terrain, passable } = state;
  for (let i = 0; i < mapWidth * mapHeight; i++) {
    passable[i] = TERRAIN_PASSABLE[terrain[i] as TerrainType] ? 1 : 0;
  }
  // Block tiles occupied by buildings
  for (const ent of state.entities.values()) {
    if (ent.type === 'building' && ent.tileX !== undefined && ent.tileY !== undefined && ent.footprint) {
      for (let dy = 0; dy < ent.footprint.h; dy++) {
        for (let dx = 0; dx < ent.footprint.w; dx++) {
          const idx = (ent.tileY + dy) * mapWidth + (ent.tileX + dx);
          passable[idx] = 0;
        }
      }
    }
  }
}
