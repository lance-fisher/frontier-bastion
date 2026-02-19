# Crown and Conquest -- Systems Design Document

**Genre:** 2.5D Isometric Real-Time Strategy
**Theme:** Medieval Kingdoms
**Inspiration:** Command & Conquer: Generals pacing and balance
**Priority:** Gameplay clarity and balance > visual fidelity

---

## 1. 2.5D Visual Framework

### Camera
- **Projection:** Isometric (2:1 diamond tiles). Tile width = 64px, tile height = 32px.
- **Camera angle:** Fixed 30-degree top-down isometric. No rotation.
- **Zoom range:** 0.5x (strategic overview) to 2.0x (close inspection). Default 1.0x.
- **Scroll:** WASD/arrows, edge-pan, minimap click-to-jump.

### Terrain Elevation
- **Height levels:** 0 (valley), 1 (plains, default), 2 (hills), 3 (cliffs/impassable).
- **Visual offset:** Each height level shifts sprites up by 16px (half tile height).
- **Elevation transitions:** Ramps connect adjacent height differences of 1. Difference of 2+ = cliff (impassable without ramp).

### Elevation Combat Effects
- **High ground range bonus:** +1 range when attacking from elevation >= target + 1.
- **High ground damage bonus:** +15% damage when attacking downhill.
- **Low ground penalty:** -10% accuracy (miss chance) when attacking uphill.
- **Line of sight:** Elevation 2+ blocks LoS for units on elevation 0. Hills create natural choke points.

### Readability Rules
- Units always rendered ON TOP of terrain, never occluded by it.
- Health bars always visible for damaged units.
- Team colors on every unit and building (blue = player, red = enemy, yellow = neutral).
- Selection circles drawn at ground level, projected to isometric.
- Fog of war uses semi-transparent overlay, not full black (explored areas show terrain but not units).

---

## 2. Map Design Philosophy

### Map Size
- Standard: 80x80 tiles (up from 64x64, needed for faction bases + expansion room).
- Tiles store: terrain type, elevation, ore amount, building reference.

### Map Archetypes

#### Rush Map ("The Crossing")
- Flat terrain, short distance between starting positions.
- Single ore field between bases creates early conflict.
- Few chokepoints -- open ground favors aggression.
- Neutral watchtower at center provides vision advantage.

#### Turtle Map ("Iron Valley")
- Narrow passes between high-ground plateaus.
- Ore fields behind natural chokepoints.
- Elevation 2 ridges create defensive positions.
- Multiple ramp approaches force attacker to choose entry.

#### Expansion Map ("Three Crowns")
- Three resource-rich areas equidistant from bases.
- Each expansion has a neutral structure nearby.
- Long travel distances punish over-extension.
- Open center with neutral fortress creates late-game objective.

### Neutral Structures
- **Watchtower:** Capturable (send unit to claim). Provides permanent vision radius of 12 tiles. 200 HP.
- **Gold Mine:** Extra ore source. Must build depot nearby. Higher yield than standard ore (50% more).
- **Ruined Fortress:** Capturable. Provides garrisonable defense position (4 infantry slots, +2 range, +25% damage to garrisoned units). 800 HP.
- **Bridge:** Narrow terrain feature over water. Key chokepoint. Destructible (500 HP). Destroyed bridge blocks path until repaired.

---

## 3. Base Building Constraints

### Placement Rules
- Buildings can only be placed on elevation 0-1 (not on hills/cliffs).
- Buildings require flat ground (all tiles same elevation within footprint).
- **No walling off resources:** Ore fields have a 2-tile unbuildable radius.
- **Base sprawl limit:** Buildings must be placed within 15 tiles of a friendly structure (encourages expansion outposts rather than fortress creep).
- **Ramp protection:** Cannot build within 1 tile of a ramp.

### Resource Line Exposure
- Starting ore field is always 8-10 tiles from HQ -- harvesters are exposed.
- Expansion ore fields are farther (15+ tiles), requiring outpost defense.
- No "perfect wall" -- walls have 500 HP and can be destroyed. Minimum 2-tile gap between wall segments and map edge to prevent full seals.

### Building Categories
| Building | Size | HP | Cost | Power | Purpose |
|----------|------|-----|------|-------|---------|
| Keep (HQ) | 3x3 | 1200 | -- | +10 | Main building, trains peasants, researches |
| Ore Stockpile | 2x2 | 500 | 150 | 0 | Resource drop-off |
| Windmill | 2x2 | 400 | 200 | +15 | Power generation |
| Barracks | 3x2 | 700 | 300 | -3 | Trains infantry |
| Archery Range | 3x2 | 600 | 350 | -3 | Trains ranged units |
| Stable | 3x3 | 800 | 500 | -5 | Trains cavalry |
| Guard Tower | 1x1 | 350 | 250 | -2 | Defensive turret, range 7 |
| Palisade | 1x1 | 500 | 50 | 0 | Wall segment |
| Siege Workshop | 3x3 | 900 | 600 | -5 | Trains siege units |
| Blacksmith | 2x2 | 500 | 400 | -2 | Global upgrades |

---

## 4. Faction Balance Model

### Three Factions

#### The Iron Crown (Defensive / Infantry)
- **Strength:** Strong infantry, thick walls, powerful towers.
- **Weakness:** Slow units, expensive cavalry, weak siege.
- **Power curve:** Strong early defense, steady mid-game, needs allies or siege in late.
- **Unique mechanic:** Fortify -- infantry can entrench (immobile, +30% HP, +1 range). Takes 3 seconds to dig in/out.
- **Unique building:** Stone Wall (800 HP instead of 500).
- **Unique unit:** Shield Bearer -- slow melee with 150 HP, reduces damage to nearby allies by 15%.

#### The Wild Banner (Aggressive / Cavalry)
- **Strength:** Fast units, strong cavalry charges, raiding economy.
- **Weakness:** Fragile buildings, weak static defense, expensive late-game.
- **Power curve:** Dominant early rush, strong mid-game raids, falls off in prolonged games.
- **Unique mechanic:** Charge -- cavalry deal 2x damage on first attack after moving 5+ tiles.
- **Unique building:** War Camp (mobile barracks -- can be packed and relocated, 2x build speed, half HP).
- **Unique unit:** Raider -- fast mounted archer, bonus damage vs workers and buildings.

#### The Gilded Order (Economic / Siege)
- **Strength:** Superior economy, powerful siege weapons, strong late-game.
- **Weakness:** Weak early military, slow to mobilize, expensive units.
- **Power curve:** Vulnerable early, competitive mid-game, dominant late-game.
- **Unique mechanic:** Trade Routes -- ore stockpiles generate passive income (2 ore/10 sec each).
- **Unique building:** Marketplace (converts excess power to ore at 1:1 ratio per 5 sec).
- **Unique unit:** Trebuchet -- extreme range (12), massive building damage, very slow, minimum range 4.

### Balance Triangle
- Iron Crown beats Wild Banner (strong defense stops raids)
- Wild Banner beats Gilded Order (early aggression disrupts economy)
- Gilded Order beats Iron Crown (siege breaks walls, economy overwhelms)
- **But:** Each faction has tools to adapt. No matchup is unwinnable.

---

## 5. Combat Pacing

### Engagement Duration
- **Small skirmish (5v5):** 8-12 seconds.
- **Medium battle (15v15):** 15-25 seconds.
- **Large battle (30+):** 30-45 seconds.
- **Base assault:** 45-90 seconds (must break defenses first).

### Retreat Viability
- Units can disengage if faster than pursuers.
- Damaged units move at 80% speed (not 50% -- retreat must remain viable).
- No "sticky" melee -- units can always move away, but melee attackers get one free hit on fleeing targets.
- Rally point: select units and right-click friendly building to set retreat destination.

### Reinforcement Timing
- Infantry trains in 12-15 seconds. Cavalry in 20-25 seconds.
- Walk time from base to front: 15-30 seconds depending on map.
- Total reinforcement cycle: 30-50 seconds. This sets engagement rhythm.

### Defense vs Offense Balance
- **1 tower = 2 infantry** in a straight fight.
- **But:** 3 infantry can overwhelm 1 tower before it kills all of them.
- Walls add 3-5 seconds to breach time, buying defender time to respond.
- **Siege units break the equation:** 2 siege units destroy a tower in 8 seconds from outside tower range.
- **Design rule:** Defenses buy time, they don't win fights alone. A defended base should hold 30-60 seconds without reinforcement, not indefinitely.

### Attrition
- No unit healing in the field (must return to base or use faction ability).
- Buildings auto-repair at 1 HP/sec when not under attack (encourages follow-up assaults).
- Ore is finite per node but abundant enough for 15-20 minutes of gameplay per expansion.

---

## 6. Performance & Scalability

### Why 2.5D Isometric
- **Pre-rendered aesthetic:** Sprites are flat images. No 3D mesh overhead.
- **Canvas 2D is sufficient:** No WebGL required. Runs on any browser.
- **Tile-based culling:** Only render tiles within camera viewport (typically 20-30% of map).
- **Entity draw order:** Simple depth sort by Y-coordinate + elevation. No z-buffer needed.
- **Fog of war:** Single-pass overlay, not per-pixel shader.
- **Target:** 200+ entities at 60fps on mid-range hardware.

### Scalability Practices
- Pathfinding budget: max 5 path requests per tick (queue overflow defers to next tick).
- Combat checks: spatial grid for range queries, not O(n^2) distance checks.
- Minimap: render every 3rd frame, not every frame.
- HUD: DOM-based, updates only on state change, not per frame.
- Fog of war: recalculate only when entities move (dirty flag per tile region).

### Tuning Philosophy
- All unit stats in `data/units.ts`, building stats in `data/buildings.ts`.
- All timing values as named constants, never magic numbers.
- Wave/AI parameters in dedicated config files.
- Balance changes = data file edits, no code changes required.
- Playtest loop: change number, hot-reload (Vite HMR), test immediately.
