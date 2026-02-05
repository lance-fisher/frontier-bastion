export enum TerrainType {
  Grass = 0,
  Dirt = 1,
  Rock = 2,      // impassable
  Water = 3,     // impassable
  OreField = 4,  // resource node
}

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

export const TERRAIN_COLORS: Record<TerrainType, string> = {
  [TerrainType.Grass]: '#3a5a2c',
  [TerrainType.Dirt]: '#6b5b3a',
  [TerrainType.Rock]: '#555555',
  [TerrainType.Water]: '#2244aa',
  [TerrainType.OreField]: '#8a6a1a',
};
