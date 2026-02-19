# Crown & Conquest — 2D RTS Game

Web-based C&C-inspired RTS. TypeScript + Vite + Canvas 2D. Zero runtime deps.

## Quick Ref
- **Game code**: `frontier-bastion/` subdirectory (nested — not the repo root)
- **Run**: `cd frontier-bastion && npm run dev`
- **Build**: `npm run build`
- **Test**: `npm run test`
- **iOS**: `npm run build:ios` (Capacitor)
- **Design doc**: `frontier-bastion/CROWN_AND_CONQUEST.md`
- **Progress**: `frontier-bastion/STOPPOINT.md` — 2.5D isometric ~90% complete

## Architecture
- ECS-ish pattern with fixed-point math (FP_SCALE=100)
- 20 TPS deterministic simulation loop (designed for future lockstep multiplayer)
- Isometric projection: tile W=64, H=32, elevation offset 16px per level
- Seeded RNG for determinism
- A* pathfinding, 10-wave survival mode
- Resource gathering, building construction, unit training
- Control groups, save/load, minimap

## Key Files
- `frontier-bastion/src/` — All game source code
- `frontier-bastion/ARCHITECTURE.md` — ECS design patterns
- `frontier-bastion/DESIGN_NOTES.md` — Technical decisions
- `frontier-bastion/vite.config.ts` — Vite config
- `frontier-bastion/capacitor.config.ts` — iOS Capacitor config

## Note
The outer repo root contains other directories (docs/, examples/, exo/) from the original exo repo. The actual game code lives in the `frontier-bastion/` subdirectory.
