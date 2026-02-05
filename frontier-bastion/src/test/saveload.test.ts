import { describe, it, expect } from 'vitest';
import { createWorld } from '../sim/world';
import { tickSim } from '../sim/gameSim';
import { serializeState, deserializeState } from '../sim/saveload';
import { rebuildPassability } from '../sim/mapgen';

describe('Save/Load', () => {
  it('round-trips game state correctly', () => {
    const state = createWorld(42);
    // Run a few ticks
    for (let i = 0; i < 10; i++) tickSim(state);

    const json = serializeState(state);
    const loaded = deserializeState(json);
    rebuildPassability(loaded);

    expect(loaded.tick).toBe(state.tick);
    expect(loaded.mapWidth).toBe(state.mapWidth);
    expect(loaded.resources.ore).toBe(state.resources.ore);
    expect(loaded.entities.size).toBe(state.entities.size);
    expect(loaded.oreNodes.length).toBe(state.oreNodes.length);
  });

  it('preserves entity data through serialization', () => {
    const state = createWorld(42);
    for (let i = 0; i < 5; i++) tickSim(state);

    const json = serializeState(state);
    const loaded = deserializeState(json);

    for (const [id, entity] of state.entities) {
      const loadedEntity = loaded.entities.get(id);
      expect(loadedEntity).toBeDefined();
      expect(loadedEntity!.defId).toBe(entity.defId);
      expect(loadedEntity!.hp).toBe(entity.hp);
      expect(loadedEntity!.pos.x).toBe(entity.pos.x);
      expect(loadedEntity!.pos.y).toBe(entity.pos.y);
    }
  });

  it('preserves upgrade state', () => {
    const state = createWorld(42);
    state.upgrades.researched.add('turretRange');
    state.upgrades.inProgress = { id: 'unitHp', progress: 50, total: 160 };

    const json = serializeState(state);
    const loaded = deserializeState(json);

    expect(loaded.upgrades.researched.has('turretRange')).toBe(true);
    expect(loaded.upgrades.inProgress?.id).toBe('unitHp');
    expect(loaded.upgrades.inProgress?.progress).toBe(50);
  });

  it('produces valid JSON', () => {
    const state = createWorld(42);
    const json = serializeState(state);
    expect(() => JSON.parse(json)).not.toThrow();
  });
});
