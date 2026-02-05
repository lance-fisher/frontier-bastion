# Design Notes — Frontier Bastion

## Architecture Decisions

### Sim / Render / UI Separation

The game is split into three layers with strict dependency rules:

```
sim/ ← pure logic, no DOM/canvas imports
render/ ← reads sim state, writes to canvas
ui/ ← reads sim state, writes to DOM, produces commands
```

**sim/** never imports from render/ or ui/. This makes the simulation:
- Testable in Node.js without browser APIs
- Serializable to JSON for save/load
- Replayable by feeding the same command sequence
- Ready for lockstep multiplayer (each client runs the same sim)

### Fixed Timestep

The simulation runs at exactly 20 ticks per second (50ms per tick).
Rendering runs at requestAnimationFrame rate (typically 60fps).

```
while (accumulator >= TICK_MS) {
  sim.tick();
  accumulator -= TICK_MS;
}
render(state);  // every frame
```

The accumulator pattern prevents simulation speed from depending on frame rate.
A `dt` cap of 200ms prevents spiral-of-death when the tab is backgrounded.

### Why Not a Full ECS?

A proper ECS (archetype storage, component bitsets, query engine) is overkill for
a prototype with <500 entities. Instead:

- Entities are plain objects with optional component fields
- Systems are functions that iterate `state.entities` and check for relevant fields
- This is ~5x less code than a real ECS and trivially debuggable with console.log

If entity counts grow past ~2000, we'd want to add indexed queries or migrate
to a proper ECS library.

### Why Canvas 2D Instead of WebGL?

- Zero dependencies, zero build configuration for the renderer
- Placeholder art is shapes and text — no benefit from GPU batching
- Performance is fine for a 64x64 map with <500 entities
- Migration to PixiJS/WebGL later requires only replacing `render/*.ts` files

## Determinism Strategy

### What We Do

1. **Seeded PRNG**: All simulation randomness uses `SeededRNG` (xorshift32), not `Math.random()`.
   The RNG state is saved and restored with game state.

2. **Fixed-point positions**: Entity positions are stored as integers at 1/100 tile resolution
   (`FP_SCALE = 100`). This avoids floating-point non-determinism across platforms.

3. **Fixed timestep**: The sim always advances by exactly one tick. No delta-time multiplication.

4. **Integer tile pathfinding**: A* operates on integer tile coordinates with fixed costs
   (cardinal=10, diagonal=14).

### What Currently Breaks Determinism

1. **`Math.sqrt` and `Math.round`**: Used in distance calculations and movement normalization.
   These *should* be deterministic per IEEE 754, but edge cases across browsers/platforms
   could theoretically differ. A truly deterministic sim would use integer-only sqrt approximations.

2. **`Map` iteration order**: We iterate `state.entities` (a `Map`) in insertion order.
   This is spec-guaranteed in JS but could produce different results if entity creation
   order diverges between clients. For multiplayer, entity IDs and insertion order must
   be synchronized.

3. **No command ordering guarantee**: In multiplayer, commands from different players
   arriving on the same tick would need a canonical sort order (e.g., by player ID then
   command type).

### Multiplayer Readiness Checklist

- [x] Fixed timestep
- [x] Seeded PRNG
- [x] Sim/render separation
- [x] Command queue pattern
- [x] Serializable state
- [ ] Replace Math.sqrt with integer approximation
- [ ] Canonical command ordering
- [ ] Network command buffer with tick synchronization
- [ ] Desync detection (hash game state periodically)

## Resource Economy Design

The economy is designed around **defensive pressure**:

- **Ore** is the universal currency. Scattered in patches of varying distance from HQ.
- **Power** is a throughput resource (generated vs. consumed). Running out doesn't stop
  you but degrades turret fire rate and production speed.
- Workers are fragile (50 HP) and must travel to ore fields and back, making them
  vulnerable. This creates the core tension: you need defenses to protect workers,
  and workers to fund defenses.
- Ore fields deplete, forcing expansion to riskier map areas.

## Wave System Design

Waves are pre-computed at game start using `generateWaves()`:

| Wave | Time    | Raiders | Heavies |
| ---- | ------- | ------- | ------- |
| 1    | 0:30    | 3       | 0       |
| 2    | 1:15    | 5       | 0       |
| 3    | 2:00    | 7       | 0       |
| 4    | 2:45    | 9       | 1       |
| 5    | 3:30    | 11      | 3       |
| 6    | 4:15    | 13      | 4       |
| 7    | 5:00    | 15      | 6       |
| 8    | 5:45    | 17      | 7       |
| 9    | 6:30    | 19      | 9       |
| 10   | 7:15    | 21      | 10      |

Enemies spawn from map edges (top, left, right) and auto-aggro toward the nearest
player entity. This creates pressure from multiple directions.

## Pathfinding Notes

Current implementation: A* with octile heuristic, O(n) open set scan.

Performance characteristics:
- 64x64 map = 4096 tiles, max search nodes default 2000
- Worst case ~1ms per pathfind on modern hardware
- Enemy paths recomputed every 40 ticks (2 seconds)
- Passability grid rebuilt only when buildings change (event-driven)

Known limitations:
- No path smoothing (units follow tile centers)
- No group movement or formation
- No flow field for large unit groups
- Units can block each other (no unit collision avoidance in pathfinding)

## Test Strategy

### What's Tested (src/test/)

| Test File           | Coverage Area                                    |
| ------------------- | ------------------------------------------------ |
| rng.test.ts         | PRNG determinism, range, state save/restore      |
| pathfinding.test.ts | A* correctness, obstacles, edge cases            |
| sim.test.ts         | World creation, power, building placement, ticks |
| saveload.test.ts    | Round-trip serialization, data integrity         |

### What Should Be Added Next

1. **Harvest cycle**: Spawn worker, set harvest target, run N ticks, verify ore increases
2. **Combat**: Spawn player/enemy units in range, verify damage and death
3. **Wave spawning**: Run to wave tick, verify enemies appear
4. **Win/lose**: Destroy HQ → game over; clear all waves → victory
5. **Upgrade effects**: Research upgrade, verify stat changes on new entities
6. **Integration**: Full game scenario from start to victory

### Testing Philosophy

- **Sim-only tests**: All tests run without a browser or canvas. The sim layer has zero
  DOM dependencies, making it fast and CI-friendly.
- **Deterministic tests**: Same seed → same results. No flaky tests from randomness.
- **No render tests**: Renderer correctness is verified visually. Automated screenshot
  testing could be added later with Playwright.
