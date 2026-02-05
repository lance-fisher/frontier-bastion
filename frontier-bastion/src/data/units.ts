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

export const UNIT_DEFS: Record<string, UnitDef> = {
  worker: {
    id: 'worker',
    displayName: 'Gatherer',
    hp: 50,
    speed: 2.5,
    sightRange: 6,
    buildTime: 60, // 3 seconds at 20 tps
    cost: { ore: 50 },
    isWorker: true,
    canAttack: false,
    attackDamage: 0,
    attackRange: 0,
    attackCooldown: 0,
    harvestCapacity: 20,
    harvestRate: 20, // 1 second per harvest tick
    size: 0.3,
  },
  trooper: {
    id: 'trooper',
    displayName: 'Trooper',
    hp: 80,
    speed: 3.0,
    sightRange: 7,
    buildTime: 80,
    cost: { ore: 100 },
    isWorker: false,
    canAttack: true,
    attackDamage: 12,
    attackRange: 5,
    attackCooldown: 20, // 1 second
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.35,
  },
};

// Enemy unit defs
export const ENEMY_UNIT_DEFS: Record<string, UnitDef> = {
  raider: {
    id: 'raider',
    displayName: 'Raider',
    hp: 60,
    speed: 3.5,
    sightRange: 7,
    buildTime: 0,
    cost: { ore: 0 },
    isWorker: false,
    canAttack: true,
    attackDamage: 10,
    attackRange: 4,
    attackCooldown: 20,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.3,
  },
  heavy: {
    id: 'heavy',
    displayName: 'Heavy',
    hp: 150,
    speed: 2.0,
    sightRange: 6,
    buildTime: 0,
    cost: { ore: 0 },
    isWorker: false,
    canAttack: true,
    attackDamage: 20,
    attackRange: 3,
    attackCooldown: 30,
    harvestCapacity: 0,
    harvestRate: 0,
    size: 0.4,
  },
};
