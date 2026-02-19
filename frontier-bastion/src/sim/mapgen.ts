import { TerrainType, TERRAIN_PASSABLE, MAX_ELEVATION } from '../data/terrain';
import { OreNode, GameState } from './types';
import { SeededRNG } from '../util/rng';

const DEFAULT_MAP_W = 80;
const DEFAULT_MAP_H = 80;

/**
 * Generate an 80x80 tile map with terrain, elevation, and ore fields.
 * Player Keep area near center-bottom; ore fields scattered; elevation creates
 * natural hill/valley terrain for tactical gameplay.
 */
export function generateMap(seed: number, width = DEFAULT_MAP_W, height = DEFAULT_MAP_H): {
  terrain: number[];
  elevation: Uint8Array;
  oreNodes: OreNode[];
  playerStart: { x: number; y: number };
} {
  const rng = new SeededRNG(seed);
  const terrain = new Array(width * height).fill(TerrainType.Grass);
  const elevation = new Uint8Array(width * height);

  // ─── Base elevation: mostly plains (1) ───────────────────────────
  elevation.fill(1);

  // ─── Hills (elevation 2) — scattered elevated plateaus ──────────
  for (let i = 0; i < 12; i++) {
    const cx = rng.nextInt(6, width - 7);
    const cy = rng.nextInt(6, height - 7);
    const rx = rng.nextInt(3, 7);
    const ry = rng.nextInt(3, 7);
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const distSq = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (distSq <= 1.0) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            elevation[ty * width + tx] = 2;
          }
        }
      }
    }
  }

  // ─── Cliffs (elevation 3) — small impassable peaks ──────────────
  for (let i = 0; i < 5; i++) {
    const cx = rng.nextInt(8, width - 9);
    const cy = rng.nextInt(8, height - 9);
    const r = rng.nextInt(1, 3);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            elevation[ty * width + tx] = 3;
            terrain[ty * width + tx] = TerrainType.Rock;
          }
        }
      }
    }
  }

  // ─── Valleys (elevation 0) — lowland areas ──────────────────────
  for (let i = 0; i < 6; i++) {
    const cx = rng.nextInt(5, width - 6);
    const cy = rng.nextInt(5, height - 6);
    const r = rng.nextInt(3, 6);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            elevation[ty * width + tx] = 0;
          }
        }
      }
    }
  }

  // ─── Dirt patches ───────────────────────────────────────────────
  for (let i = 0; i < 50; i++) {
    const cx = rng.nextInt(2, width - 3);
    const cy = rng.nextInt(2, height - 3);
    const r = rng.nextInt(2, 5);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            if (elevation[ty * width + tx] < 3) {
              terrain[ty * width + tx] = TerrainType.Dirt;
            }
          }
        }
      }
    }
  }

  // ─── Rock formations (non-cliff) ───────────────────────────────
  for (let i = 0; i < 10; i++) {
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

  // ─── Water ──────────────────────────────────────────────────────
  for (let i = 0; i < 6; i++) {
    const cx = rng.nextInt(6, width - 7);
    const cy = rng.nextInt(6, height - 7);
    const r = rng.nextInt(2, 5);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
            terrain[ty * width + tx] = TerrainType.Water;
            elevation[ty * width + tx] = 0;
          }
        }
      }
    }
  }

  // ─── Player start: clear flat region near center-bottom ─────────
  const playerStart = { x: Math.floor(width / 2), y: Math.floor(height * 0.7) };
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const tx = playerStart.x + dx;
      const ty = playerStart.y + dy;
      if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
        terrain[ty * width + tx] = TerrainType.Grass;
        elevation[ty * width + tx] = 1; // flat plains for building
      }
    }
  }

  // ─── Ore fields ─────────────────────────────────────────────────
  const oreNodes: OreNode[] = [];
  const orePositions = [
    // Near player (8-10 tiles — harvesters exposed)
    { x: playerStart.x - 9, y: playerStart.y - 2 },
    { x: playerStart.x + 9, y: playerStart.y - 2 },
    { x: playerStart.x, y: playerStart.y - 10 },
    // Medium distance (expansion)
    { x: playerStart.x - 18, y: playerStart.y - 10 },
    { x: playerStart.x + 18, y: playerStart.y - 10 },
    // Far fields
    { x: Math.floor(width * 0.15), y: Math.floor(height * 0.2) },
    { x: Math.floor(width * 0.85), y: Math.floor(height * 0.2) },
    { x: Math.floor(width * 0.5), y: Math.floor(height * 0.12) },
    // Additional fields for larger map
    { x: Math.floor(width * 0.25), y: Math.floor(height * 0.5) },
    { x: Math.floor(width * 0.75), y: Math.floor(height * 0.5) },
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
          elevation[ty * width + tx] = 1; // ore on flat ground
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

  return { terrain, elevation, oreNodes, playerStart };
}

/** Build the passability grid from terrain + buildings + elevation */
export function rebuildPassability(state: GameState): void {
  const { mapWidth, mapHeight, terrain, elevation, passable } = state;
  for (let i = 0; i < mapWidth * mapHeight; i++) {
    // Impassable if terrain blocks OR elevation is cliff (3)
    passable[i] = (TERRAIN_PASSABLE[terrain[i] as TerrainType] && elevation[i] < MAX_ELEVATION) ? 1 : 0;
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
