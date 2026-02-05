import { describe, it, expect } from 'vitest';
import { createWorld, spawnUnit, spawnBuilding, recalcPower, isLowPower } from '../sim/world';
import { tickSim } from '../sim/gameSim';
import { canPlaceBuilding } from '../sim/systems';
import { rebuildPassability } from '../sim/mapgen';
import { TerrainType } from '../data/terrain';
import { fpToTile } from '../util/fixedpoint';

describe('createWorld', () => {
  it('creates a world with correct dimensions', () => {
    const state = createWorld(42);
    expect(state.mapWidth).toBe(64);
    expect(state.mapHeight).toBe(64);
    expect(state.terrain.length).toBe(64 * 64);
  });

  it('starts with an HQ and 3 workers', () => {
    const state = createWorld(42);
    let hqCount = 0;
    let workerCount = 0;
    for (const e of state.entities.values()) {
      if (e.isHQ) hqCount++;
      if (e.isWorker) workerCount++;
    }
    expect(hqCount).toBe(1);
    expect(workerCount).toBe(3);
  });

  it('starts with ore and initial resources', () => {
    const state = createWorld(42);
    expect(state.resources.ore).toBe(300);
    expect(state.oreNodes.length).toBeGreaterThan(0);
    for (const node of state.oreNodes) {
      expect(node.remaining).toBeGreaterThan(0);
    }
  });

  it('produces deterministic maps for same seed', () => {
    const a = createWorld(42);
    const b = createWorld(42);
    expect(a.terrain).toEqual(b.terrain);
    expect(a.oreNodes.length).toBe(b.oreNodes.length);
  });
});

describe('Power system', () => {
  it('HQ generates base power', () => {
    const state = createWorld(42);
    recalcPower(state);
    expect(state.resources.powerGenerated).toBe(10); // HQ generates 10
    expect(state.resources.powerConsumed).toBe(0);
  });

  it('detects low power when consumed > generated', () => {
    const state = createWorld(42);
    state.resources.powerConsumed = 20;
    state.resources.powerGenerated = 10;
    expect(isLowPower(state)).toBe(true);
  });

  it('not low power when generated >= consumed', () => {
    const state = createWorld(42);
    state.resources.powerConsumed = 5;
    state.resources.powerGenerated = 10;
    expect(isLowPower(state)).toBe(false);
  });
});

describe('Building placement', () => {
  it('allows placement on grass', () => {
    const state = createWorld(42);
    // Find a 2x2 area of grass that is passable and buildable
    let gx = -1, gy = -1;
    for (let y = 10; y < 50; y++) {
      for (let x = 10; x < 50; x++) {
        let allGood = true;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const idx = (y + dy) * 64 + (x + dx);
            if (state.terrain[idx] !== TerrainType.Grass || !state.passable[idx]) {
              allGood = false;
            }
          }
        }
        if (allGood) {
          gx = x; gy = y;
          break;
        }
      }
      if (gx >= 0) break;
    }
    expect(gx).toBeGreaterThanOrEqual(0);
    expect(canPlaceBuilding(state, 'depot', gx, gy)).toBe(true);
  });

  it('rejects placement on rock', () => {
    const state = createWorld(42);
    // Find a rock tile
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (state.terrain[y * 64 + x] === TerrainType.Rock) {
          expect(canPlaceBuilding(state, 'wall', x, y)).toBe(false);
          return;
        }
      }
    }
  });

  it('rejects placement outside map bounds', () => {
    const state = createWorld(42);
    expect(canPlaceBuilding(state, 'depot', -1, 5)).toBe(false);
    expect(canPlaceBuilding(state, 'depot', 63, 63)).toBe(false); // 2x2 would go oob
  });
});

describe('Simulation tick', () => {
  it('increments tick count', () => {
    const state = createWorld(42);
    expect(state.tick).toBe(0);
    tickSim(state);
    expect(state.tick).toBe(1);
    tickSim(state);
    expect(state.tick).toBe(2);
  });

  it('does not tick when gameOver', () => {
    const state = createWorld(42);
    state.gameOver = true;
    tickSim(state);
    expect(state.tick).toBe(0);
  });

  it('fog of war updates around player entities', () => {
    const state = createWorld(42);
    tickSim(state);
    // At least some tiles should now be visible
    let visibleCount = 0;
    for (let i = 0; i < state.fog.length; i++) {
      if (state.fog[i] === 2) visibleCount++;
    }
    expect(visibleCount).toBeGreaterThan(0);
  });
});

describe('Resource economy', () => {
  it('move command sets unit path', () => {
    const state = createWorld(42);
    const worker = Array.from(state.entities.values()).find(e => e.isWorker)!;
    state.commands = [{
      type: 'move',
      entityIds: [worker.id],
      targetPos: { x: 30, y: 30 },
    }];
    tickSim(state);
    expect(worker.state === 'moving' || worker.path !== undefined).toBe(true);
  });
});
