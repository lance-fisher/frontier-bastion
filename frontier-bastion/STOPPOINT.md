# Crown and Conquest — Stop Point

**Date**: 2026-02-05
**Status**: Core 2.5D isometric transformation complete, needs runtime testing

## What Was Done

Transformed "Frontier Bastion" (2D top-down sci-fi RTS) into "Crown and Conquest" (2.5D isometric medieval RTS). All source files have been rewritten or updated:

### Rendering Layer
- **camera.ts** — Isometric diamond projection (tile 64x32px), elevation offset (16px/level), tileToScreen/screenToTile transforms
- **renderer.ts** — Complete rewrite: diamond tile rendering, elevation shading, cliff face polygons, depth-sorted entity rendering (painter's algorithm), 3D isometric building boxes, unit type indicators, elevation-aware fog
- **minimap.ts** — Elevation-aware terrain coloring, isometric camera viewport

### Data Layer
- **terrain.ts** — MAX_ELEVATION=3, ELEVATION_SHADE array, medieval terrain colors
- **types.ts** — `elevation: Uint8Array` field in GameState
- **buildings.ts** — 10 medieval buildings (Keep, Stockpile, Windmill, Barracks, Archery Range, Stable, Siege Workshop, Blacksmith, Guard Tower, Palisade)
- **units.ts** — 5 player units (Peasant, Footman, Archer, Knight, Catapult), 3 enemy units (Raider, Man-at-Arms, Hostile Bowman)
- **upgrades.ts** — Long Bows, Iron Armor, Wheelbarrows
- **waves.ts** — Enemy archers from wave 5+

### Simulation Layer
- **mapgen.ts** — 80x80 maps with elevation generation (hills, cliffs, valleys, plains)
- **world.ts** — Elevation initialization, 80x80 map dimensions
- **systems.ts** — Elevation combat effects:
  - High ground: +1 range, +15% damage when attacker elev >= target + 1
  - Low ground: 10% miss chance when attacking uphill
  - Building placement restricted to elevation 0-1, uniform elevation across footprint
- **saveload.ts** — Elevation serialization/deserialization

### UI Layer
- **input.ts** — Isometric coordinate conversion for click/box select, new building hotkeys
- **hud.ts** — Medieval building labels, themed victory/defeat messages
- **index.html** — "Crown and Conquest" title, dark medieval styling, 5-column action grid

## Compilation Status
- `tsc --noEmit` passes with only unused-import warnings (pre-existing in test files and input.ts)
- No real type errors

## What Needs to Be Done Next

### Immediate (must do)
1. **Run `npm run dev`** and verify the game loads, renders, and is playable
2. **Fix any runtime errors** that surface (rendering glitches, NaN positions, click detection issues, etc.)

### Short-term
3. Fog of war elevation blocking (elev 2+ should block LoS for units on elev 0)
4. Movement speed penalty on hills (slight slowdown at elev 2)
5. Verify new building training works (archeryRange→archer, stable→knight, siegeWorkshop→catapult)
6. Pathfinding elevation cost (A* currently only checks passability, not elevation weight)

### From Design Doc (not yet implemented)
7. Faction system (Iron Crown / Wild Banner / Gilded Order) — different unit/building skins and bonuses
8. Animated sprites / sprite sheets
9. Sound effects and music
10. Multiplayer / replay system

## Key Technical Notes
- Fixed-point math: FP_SCALE=100, all positions are in FP, use fpToTile() to convert
- Isometric transform: screenX = (tileX - tileY) * 32, screenY = (tileX + tileY) * 16
- Elevation visual offset: subtract (elevation * 16 * zoom) from screen Y
- Deterministic sim: SeededRNG (xorshift32), 20 TPS fixed timestep
- Painter's algorithm for depth sorting: entities sorted by screen Y before drawing
