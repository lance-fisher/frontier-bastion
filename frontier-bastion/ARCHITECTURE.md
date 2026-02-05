# Frontier Bastion — Architecture & Plan

## Game Loop and Fixed Timestep
- The simulation runs at a **fixed 20 ticks/second** (50ms per tick).
- Rendering runs at requestAnimationFrame speed (typically 60fps).
- An accumulator pattern decouples sim from render: leftover time is used
  for interpolation so movement looks smooth between ticks.
- Each tick increments a deterministic `tickNumber`. All sim logic uses
  tick count, never wall-clock time, preserving replay/save compatibility.

## Architecture: Lightweight ECS-inspired, not a full ECS
- **Entities** are plain objects with a numeric `id` and a bag of typed
  component data (position, health, selectable, harvester, combat, etc.).
- **Systems** are pure functions: `(world, tick) => void`. They iterate
  relevant entities each tick. Systems run in a fixed order.
- There is no archetype storage or bitset query engine — overkill for a
  prototype. A flat `Map<id, Entity>` with system-local filtered lists is
  sufficient and easy to debug.

## Separation: Sim / Render / UI
```
┌──────────────┐   tick()    ┌──────────────┐
│  GameSim     │ ──────────► │  World State  │
│ (systems)    │             │ (entities,    │
└──────────────┘             │  map, fog)    │
                             └──────┬───────┘
                  read-only         │
            ┌───────────────────────┤
            ▼                       ▼
   ┌──────────────┐       ┌──────────────┐
   │  Renderer    │       │  UI (DOM)    │
   │ (Canvas2D)   │       │  overlays    │
   └──────────────┘       └──────────────┘
```
- **GameSim** owns the authoritative world. It never touches the DOM or canvas.
- **Renderer** reads world state + camera and draws every animation frame.
- **UI layer** is plain DOM elements positioned via CSS. It reads world
  state and dispatches **commands** (move, build, train) into a command
  queue that the sim consumes next tick.
- This separation means the sim can be serialized to JSON for save/load,
  and replayed by feeding the same command sequence.

## Data-Driven Definitions
- Unit types, building types, upgrade definitions, and wave configs live
  in plain TypeScript data files (`src/data/*.ts`).
- Each definition is a readonly object: `{ id, displayName, cost, hp, ... }`.
- The sim references definitions by string id; rendering maps id → sprite.

## Pathfinding
- A* on the tile grid. Diagonal movement allowed (cost √2).
- Passability grid rebuilt when buildings/walls change (event-driven, not
  every tick). Stored as a flat `Uint8Array` for speed.
- Flow-field or hierarchical pathfinding are future optimizations.

## Determinism Strategy
- All sim math uses integer or fixed-precision arithmetic where it matters
  (positions stored as 1/100-tile fixed point internally).
- No `Math.random()` in sim; a seeded PRNG (simple xorshift) is used.
- No floating-point-dependent branching in sim code.
- See DESIGN_NOTES.md for details on what currently breaks determinism.

## Renderer
- **Canvas 2D** (not WebGL). Sufficient for 2D tile-based RTS at this
  scale, zero dependencies, easy placeholder art.
- PixiJS/Phaser rejected for now: they add bundle size and abstraction
  layers we don't need for placeholder shapes. Can migrate later.

## Tech Stack
- **TypeScript** with strict mode.
- **Vite** for dev server + HMR + production build.
- **Vitest** for unit tests (same config, fast).
- **No runtime dependencies** beyond the browser platform.
- UI: plain HTML/CSS overlays. No React/Vue — minimal surface area.
