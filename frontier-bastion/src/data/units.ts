export interface UnitDef {
  id: string;
  displayName: string;
  hp: number;
  speed: number;          // tiles per second (sim converts to FP per tick)
  sightRange: number;     // in tiles
  buildTime: number;      // ticks to train
  cost: { ore: number };
  isWorker: boolean;
  canAttack: boolean;
  attackDamage: number;
  attackRange: number;    // tiles
  attackCooldown: number; // ticks between shots
  harvestCapacity: number;
  harvestRate: number;    // ticks per harvest action
  size: number;           // visual radius in tiles (for rendering)
}

// ─── Player Units ───────────────────────────────────────────────────────────

export const UNIT_DEFS: Record<string, UnitDef> = {
  worker: {
    id: 'worker',
    displayName: 'Peasant',
    hp: 50,
    speed: 2.5,
    sightRange: 6,
    buildTime: 60,
    cost: { ore: 50 },
    isWorker: true,
    canAttack: false,
    attackDamage: 0,
    attackRange: 0,
    attackCooldown: 0,
    harvestCapacity: 20,
    harvestRate: 20,
    size: 0.3,
  },
  footman: {
    id: 'footman',
    displayName: 'Footman',
    hp: 100,
    speed: 2.8,
    sightRange: 7,
    buildTime: 80,
    cost: { ore: 100 },
    isWorker: false,
    canAttack: true,
    attackDamage: 14,
    attackRange: 1.5,
    attackCooldown: 20,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.35,
  },
  archer: {
    id: 'archer',
    displayName: 'Archer',
    hp: 60,
    speed: 3.0,
    sightRange: 9,
    buildTime: 70,
    cost: { ore: 120 },
    isWorker: false,
    canAttack: true,
    attackDamage: 10,
    attackRange: 6,
    attackCooldown: 25,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.3,
  },
  knight: {
    id: 'knight',
    displayName: 'Knight',
    hp: 150,
    speed: 4.0,
    sightRange: 7,
    buildTime: 100,
    cost: { ore: 200 },
    isWorker: false,
    canAttack: true,
    attackDamage: 20,
    attackRange: 1.5,
    attackCooldown: 22,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.4,
  },
  catapult: {
    id: 'catapult',
    displayName: 'Catapult',
    hp: 80,
    speed: 1.5,
    sightRange: 10,
    buildTime: 120,
    cost: { ore: 300 },
    isWorker: false,
    canAttack: true,
    attackDamage: 40,
    attackRange: 10,
    attackCooldown: 60,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.45,
  },
};

// ─── Enemy Units ────────────────────────────────────────────────────────────

export const ENEMY_UNIT_DEFS: Record<string, UnitDef> = {
  raider: {
    id: 'raider',
    displayName: 'Raider',
    hp: 70,
    speed: 3.5,
    sightRange: 7,
    buildTime: 0,
    cost: { ore: 0 },
    isWorker: false,
    canAttack: true,
    attackDamage: 10,
    attackRange: 1.5,
    attackCooldown: 18,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.3,
  },
  heavy: {
    id: 'heavy',
    displayName: 'Man-at-Arms',
    hp: 160,
    speed: 2.0,
    sightRange: 6,
    buildTime: 0,
    cost: { ore: 0 },
    isWorker: false,
    canAttack: true,
    attackDamage: 22,
    attackRange: 1.5,
    attackCooldown: 28,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.4,
  },
  enemyArcher: {
    id: 'enemyArcher',
    displayName: 'Hostile Bowman',
    hp: 50,
    speed: 2.8,
    sightRange: 8,
    buildTime: 0,
    cost: { ore: 0 },
    isWorker: false,
    canAttack: true,
    attackDamage: 8,
    attackRange: 6,
    attackCooldown: 25,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.3,
  },
};
