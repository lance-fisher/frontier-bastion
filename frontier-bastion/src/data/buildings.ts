export interface BuildingDef {
  id: string;
  displayName: string;
  hp: number;
  width: number;         // footprint in tiles
  height: number;
  cost: { ore: number };
  buildTime: number;     // ticks to construct
  powerGenerated: number;
  powerConsumed: number;
  sightRange: number;
  // Turret properties
  isTurret: boolean;
  turretDamage: number;
  turretRange: number;   // tiles
  turretCooldown: number;// ticks
  // Production
  canTrain: string[];    // unit def ids this building can produce
  // Special flags
  isHQ: boolean;
  isDepot: boolean;      // workers return resources here
  isWall: boolean;
  blocksShots: boolean;
}

export const BUILDING_DEFS: Record<string, BuildingDef> = {
  hq: {
    id: 'hq',
    displayName: 'Command Center',
    hp: 1000,
    width: 3, height: 3,
    cost: { ore: 0 },
    buildTime: 0,
    powerGenerated: 10,
    powerConsumed: 0,
    sightRange: 10,
    isTurret: false, turretDamage: 0, turretRange: 0, turretCooldown: 0,
    canTrain: ['worker'],
    isHQ: true,
    isDepot: true,
    isWall: false,
    blocksShots: false,
  },
  depot: {
    id: 'depot',
    displayName: 'Ore Depot',
    hp: 500,
    width: 2, height: 2,
    cost: { ore: 150 },
    buildTime: 120,
    powerGenerated: 0,
    powerConsumed: 2,
    sightRange: 5,
    isTurret: false, turretDamage: 0, turretRange: 0, turretCooldown: 0,
    canTrain: [],
    isHQ: false,
    isDepot: true,
    isWall: false,
    blocksShots: false,
  },
  powerplant: {
    id: 'powerplant',
    displayName: 'Power Plant',
    hp: 400,
    width: 2, height: 2,
    cost: { ore: 200 },
    buildTime: 100,
    powerGenerated: 15,
    powerConsumed: 0,
    sightRange: 4,
    isTurret: false, turretDamage: 0, turretRange: 0, turretCooldown: 0,
    canTrain: [],
    isHQ: false,
    isDepot: false,
    isWall: false,
    blocksShots: false,
  },
  barracks: {
    id: 'barracks',
    displayName: 'Barracks',
    hp: 600,
    width: 3, height: 2,
    cost: { ore: 300 },
    buildTime: 140,
    powerGenerated: 0,
    powerConsumed: 5,
    sightRange: 5,
    isTurret: false, turretDamage: 0, turretRange: 0, turretCooldown: 0,
    canTrain: ['trooper'],
    isHQ: false,
    isDepot: false,
    isWall: false,
    blocksShots: false,
  },
  turret: {
    id: 'turret',
    displayName: 'Guard Turret',
    hp: 300,
    width: 1, height: 1,
    cost: { ore: 150 },
    buildTime: 80,
    powerGenerated: 0,
    powerConsumed: 3,
    sightRange: 8,
    isTurret: true,
    turretDamage: 15,
    turretRange: 7,
    turretCooldown: 15,
    canTrain: [],
    isHQ: false,
    isDepot: false,
    isWall: false,
    blocksShots: false,
  },
  wall: {
    id: 'wall',
    displayName: 'Wall',
    hp: 500,
    width: 1, height: 1,
    cost: { ore: 25 },
    buildTime: 20,
    powerGenerated: 0,
    powerConsumed: 0,
    sightRange: 2,
    isTurret: false, turretDamage: 0, turretRange: 0, turretCooldown: 0,
    canTrain: [],
    isHQ: false,
    isDepot: false,
    isWall: true,
    blocksShots: true,
  },
};
