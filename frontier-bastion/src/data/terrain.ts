export enum TerrainType {
  Grass = 0,
  Dirt = 1,
  Rock = 2,      // impassable (cliffs)
  Water = 3,     // impassable
  OreField = 4,  // resource node
}

/** Elevation levels: 0=valley, 1=plains (default), 2=hills, 3=cliffs */
export const MAX_ELEVATION = 3;

export const TERRAIN_PASSABLE: Record<TerrainType, boolean> = {
  [TerrainType.Grass]: true,
  [TerrainType.Dirt]: true,
  [TerrainType.Rock]: false,
  [TerrainType.Water]: false,
  [TerrainType.OreField]: true,
};

export const TERRAIN_BUILDABLE: Record<TerrainType, boolean> = {
  [TerrainType.Grass]: true,
  [TerrainType.Dirt]: true,
  [TerrainType.Rock]: false,
  [TerrainType.Water]: false,
  [TerrainType.OreField]: false,
};

// Medieval-themed terrain colors (base colors — renderer may shade by elevation)
export const TERRAIN_COLORS: Record<TerrainType, string> = {
  [TerrainType.Grass]: '#3a6b2c',
  [TerrainType.Dirt]: '#6b5b3a',
  [TerrainType.Rock]: '#555555',
  [TerrainType.Water]: '#1e3c72',
  [TerrainType.OreField]: '#8a6a1a',
};

// Lighter/darker variants per elevation level for visual depth
export const ELEVATION_SHADE: number[] = [
  -30,  // elevation 0 (valley) — darker
  0,    // elevation 1 (plains) — base
  20,   // elevation 2 (hills) — lighter
  40,   // elevation 3 (cliffs) — lightest
];
