# Frontier Bastion

A web-based 2D top-down RTS game prototype inspired by classic Command & Conquer gameplay,
with an emphasis on **defensive base building** and **resource gathering**.

## Quick Start

```bash
cd frontier-bastion
npm install
npm run dev        # starts dev server at http://localhost:3000
```

Production build:

```bash
npm run build
npm run preview
```

Run tests:

```bash
npm test
```

## Controls

### Camera
| Action                | Control                            |
| --------------------- | ---------------------------------- |
| Pan                   | WASD / Arrow keys / mouse at edges |
| Zoom                  | Mouse wheel                        |
| Jump to location      | Click minimap (bottom-left)        |

### Selection
| Action                | Control                            |
| --------------------- | ---------------------------------- |
| Select unit/building  | Left-click                         |
| Box select            | Left-click drag                    |
| Add to selection      | Shift + click/drag                 |
| Control group assign  | Ctrl + 1-9                         |
| Control group recall  | 1-9                                |
| Select idle worker    | Period (`.`)                       |
| Deselect all          | Escape                             |

### Commands
| Action                | Control                            |
| --------------------- | ---------------------------------- |
| Move                  | Right-click ground                 |
| Attack                | Right-click enemy                  |
| Harvest               | Right-click ore field (workers)    |
| Stop                  | S                                  |

### Building (with workers selected)
| Building              | Hotkey                             |
| --------------------- | ---------------------------------- |
| Ore Depot             | D                                  |
| Power Plant           | P                                  |
| Barracks              | B                                  |
| Guard Turret          | T                                  |
| Wall                  | W                                  |
| Place building        | Left-click on valid tile           |
| Cancel placement      | Escape                             |
| Chain-place           | Hold Shift while placing           |

### Training
| Action                | Control                            |
| --------------------- | ---------------------------------- |
| Train unit            | Q (with production building selected) |

### Save / Load
| Action                | Control                            |
| --------------------- | ---------------------------------- |
| Save                  | F5 or Save button                  |
| Load                  | F9 or Load button                  |

## Gameplay Loop

1. **Start**: You begin with a Command Center (HQ), 3 Gatherer workers, and 300 ore.
2. **Gather resources**: Right-click workers on orange ore fields to begin harvesting. Workers
   automatically shuttle ore back to the nearest depot (HQ or Ore Depot).
3. **Build power**: Construct Power Plants to generate power. Buildings consume power.
   **Low power** reduces turret fire rate and unit production speed.
4. **Build defenses**: Place Walls to block enemy pathing and Guard Turrets to auto-engage
   enemies in range. Turrets require power.
5. **Train units**: Select your HQ to train workers (Q), or build a Barracks and select it
   to train Troopers (Q). Troopers auto-attack nearby enemies.
6. **Survive waves**: Enemy raiders spawn from map edges every ~45 seconds, growing stronger
   each wave. 10 waves total over ~7.5 minutes.
7. **Upgrade**: Select your HQ to access the Research panel (top-left). Research upgrades
   for turret range, trooper armor, or worker carrying capacity.
8. **Win**: Survive all 10 waves and eliminate all enemies.
9. **Lose**: If your HQ is destroyed, the game ends.

## Tech Stack

| Component        | Technology                                 |
| ---------------- | ------------------------------------------ |
| Language         | TypeScript (strict)                        |
| Build            | Vite 5                                     |
| Tests            | Vitest                                     |
| Rendering        | Canvas 2D (no framework)                   |
| UI               | Plain DOM overlays                         |
| Dependencies     | Zero runtime dependencies                  |

**Why no Phaser/PixiJS?** For a prototype with placeholder shapes, Canvas 2D keeps the
bundle at ~42KB (gzipped: ~13KB), avoids learning curve for framework internals, and
gives full control over the render loop. Migration to PixiJS for WebGL acceleration is
straightforward since rendering is already separated from simulation.

## Project Structure

```
frontier-bastion/
├── index.html              # Entry HTML with HUD layout
├── package.json
├── tsconfig.json
├── vite.config.ts
├── ARCHITECTURE.md         # Architecture & plan overview
├── DESIGN_NOTES.md         # Determinism, design decisions
├── README.md               # This file
└── src/
    ├── main.ts             # Game loop, init, save/load
    ├── data/               # Data-driven definitions
    │   ├── terrain.ts      # Terrain types, colors, passability
    │   ├── units.ts        # Unit definitions (player + enemy)
    │   ├── buildings.ts    # Building definitions
    │   ├── upgrades.ts     # Upgrade definitions
    │   └── waves.ts        # Wave configuration generator
    ├── sim/                # Simulation layer (no DOM/canvas access)
    │   ├── types.ts        # Core types: Entity, GameState, etc.
    │   ├── world.ts        # World creation, entity spawning
    │   ├── mapgen.ts       # Map generation, passability rebuild
    │   ├── gameSim.ts      # Tick orchestrator
    │   ├── systems.ts      # All simulation systems
    │   └── saveload.ts     # JSON serialization
    ├── render/             # Rendering layer (read-only state access)
    │   ├── camera.ts       # Camera, coordinate conversion
    │   ├── renderer.ts     # Main canvas renderer
    │   └── minimap.ts      # Minimap renderer
    ├── ui/                 # Input + HUD
    │   ├── input.ts        # Mouse/keyboard, selection, commands
    │   └── hud.ts          # DOM HUD updates
    ├── util/               # Shared utilities
    │   ├── rng.ts          # Seeded PRNG (xorshift32)
    │   ├── fixedpoint.ts   # Fixed-point math helpers
    │   └── pathfinding.ts  # A* on grid
    └── test/               # Unit tests
        ├── rng.test.ts
        ├── pathfinding.test.ts
        ├── sim.test.ts
        └── saveload.test.ts
```

## Future Extension Points

### Multiplayer
The sim/render split and fixed-timestep loop are designed for lockstep multiplayer:
- Replace the local command queue with a network command buffer
- Each player sends commands with a tick number; sim waits for all players
- Deterministic PRNG and fixed-point math reduce desync risk
- See DESIGN_NOTES.md for current determinism gaps

### Factions
- Add a `faction` field to entities and data definitions
- Create parallel unit/building definition sets per faction
- Swap sprite/color sets per faction in the renderer

### More Units & Buildings
- Add entries to `src/data/units.ts` and `src/data/buildings.ts`
- The ECS-like architecture means new unit behaviors are new systems or state flags
- Example: add a "tank" unit with area-of-effect damage, or a "repair drone" worker ability

### Better Pathfinding
- Current: plain A* on tile grid, O(n) open-set scan
- Next: binary heap open set, hierarchical pathfinding (HPA*), or flow fields for groups

### Better AI
- Current: enemies beeline toward nearest player entity
- Next: threat assessment, flanking, target prioritization, retreating

### Art & Audio
- Replace Canvas2D shapes with sprite sheets (renderer swap)
- Add sound effects for shots, construction, harvesting, wave alerts
- Tile set rendering with terrain transitions
