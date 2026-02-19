/**
 * Core simulation types. All positions are in fixed-point (FP_SCALE = 100).
 */

export const TICKS_PER_SECOND = 20;
export const TICK_MS = 1000 / TICKS_PER_SECOND; // 50ms

export type Team = 'player' | 'enemy';

export interface Position {
  x: number; // fixed-point
  y: number; // fixed-point
}

export interface Entity {
  id: number;
  type: 'unit' | 'building';
  defId: string;
  team: Team;
  pos: Position;
  hp: number;
  maxHp: number;
  sightRange: number; // tiles

  // Unit-specific
  speed?: number;         // FP per tick
  path?: { x: number; y: number }[]; // tile coords
  pathIndex?: number;
  targetId?: number;      // entity to attack/follow
  attackCooldown?: number;
  attackCooldownTimer?: number;
  attackDamage?: number;
  attackRange?: number;   // FP distance
  isWorker?: boolean;
  harvestCapacity?: number;
  harvestCarrying?: number;
  harvestTarget?: { x: number; y: number } | null; // tile coord of ore field
  harvestCooldown?: number;
  harvestCooldownTimer?: number;
  returning?: boolean; // returning to depot

  // Building-specific
  footprint?: { w: number; h: number };
  tileX?: number;  // top-left tile
  tileY?: number;
  isConstructing?: boolean;
  constructionProgress?: number; // 0..buildTime
  constructionTotal?: number;
  powerGenerated?: number;
  powerConsumed?: number;
  isTurret?: boolean;
  turretTarget?: number;  // entity id
  isHQ?: boolean;
  isDepot?: boolean;
  isWall?: boolean;
  blocksShots?: boolean;
  canTrain?: string[];
  trainingQueue?: { defId: string; progress: number; total: number }[];

  // Selection
  selected?: boolean;
  controlGroup?: number; // 0-9

  // State
  state?: 'idle' | 'moving' | 'attacking' | 'harvesting' | 'returning' | 'constructing' | 'building';
}

export interface OreNode {
  tileX: number;
  tileY: number;
  remaining: number;
  maxAmount: number;
}

export interface GameCommand {
  type: 'move' | 'attack' | 'harvest' | 'build' | 'train' | 'stop' | 'upgrade';
  entityIds?: number[];
  targetPos?: { x: number; y: number }; // tile coords
  targetId?: number;
  buildingDefId?: string;
  unitDefId?: string;
  upgradeId?: string;
}

export interface PlayerResources {
  ore: number;
  powerGenerated: number;
  powerConsumed: number;
}

export interface UpgradeState {
  researched: Set<string>;
  inProgress: { id: string; progress: number; total: number } | null;
}

export interface WaveState {
  currentWave: number;
  totalWaves: number;
  nextWaveTick: number;
  wavesRemaining: boolean;
  allWavesDefeated: boolean;
}

export interface GameState {
  tick: number;
  rngState: number;
  mapWidth: number;
  mapHeight: number;
  terrain: number[];      // flat array [y * w + x] of TerrainType
  elevation: Uint8Array;  // elevation per tile: 0=valley, 1=plains, 2=hills, 3=cliffs
  passable: Uint8Array;   // dynamic passability (terrain + buildings + elevation)
  entities: Map<number, Entity>;
  nextEntityId: number;
  oreNodes: OreNode[];
  resources: PlayerResources;
  upgrades: UpgradeState;
  commands: GameCommand[];  // commands to process this tick
  fog: Uint8Array;         // 0=shroud, 1=explored, 2=visible
  waveState: WaveState;
  gameOver: boolean;
  gameWon: boolean;
}
