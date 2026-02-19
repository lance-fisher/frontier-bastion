import { GameState, Entity, TICKS_PER_SECOND } from './types';
import { generateMap, rebuildPassability } from './mapgen';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS, ENEMY_UNIT_DEFS } from '../data/units';
import { SeededRNG } from '../util/rng';
import { toFP, FP_SCALE } from '../util/fixedpoint';

const ALL_UNIT_DEFS = { ...UNIT_DEFS, ...ENEMY_UNIT_DEFS };

export function createWorld(seed = 42): GameState {
  const mapData = generateMap(seed);
  const w = 80;
  const h = 80;
  const rng = new SeededRNG(seed);

  const state: GameState = {
    tick: 0,
    rngState: rng.getState(),
    mapWidth: w,
    mapHeight: h,
    terrain: mapData.terrain,
    elevation: mapData.elevation,
    passable: new Uint8Array(w * h),
    entities: new Map(),
    nextEntityId: 1,
    oreNodes: mapData.oreNodes,
    resources: { ore: 300, powerGenerated: 0, powerConsumed: 0 },
    upgrades: { researched: new Set(), inProgress: null },
    commands: [],
    fog: new Uint8Array(w * h),
    waveState: {
      currentWave: 0,
      totalWaves: 10,
      nextWaveTick: 600,
      wavesRemaining: true,
      allWavesDefeated: false,
    },
    gameOver: false,
    gameWon: false,
  };

  // Place Keep
  const hqX = mapData.playerStart.x - 1;
  const hqY = mapData.playerStart.y - 1;
  spawnBuilding(state, 'hq', hqX, hqY, 'player', false);

  // Spawn starting peasants
  for (let i = 0; i < 3; i++) {
    spawnUnit(state, 'worker', mapData.playerStart.x - 1 + i, mapData.playerStart.y + 3, 'player');
  }

  rebuildPassability(state);

  return state;
}

export function spawnUnit(
  state: GameState, defId: string, tileX: number, tileY: number, team: 'player' | 'enemy'
): Entity {
  const unitDef = ALL_UNIT_DEFS[defId];
  if (!unitDef) throw new Error(`Unknown unit def: ${defId}`);

  const id = state.nextEntityId++;
  const speedPerTick = Math.round((unitDef.speed / TICKS_PER_SECOND) * FP_SCALE);

  let hp = unitDef.hp;
  let harvestCapacity = unitDef.harvestCapacity;
  if (team === 'player') {
    if (state.upgrades.researched.has('unitHp') && !unitDef.isWorker) {
      hp += 30;
    }
    if (state.upgrades.researched.has('workerCapacity') && unitDef.isWorker) {
      harvestCapacity += 10;
    }
  }

  const entity: Entity = {
    id,
    type: 'unit',
    defId,
    team,
    pos: { x: toFP(tileX + 0.5), y: toFP(tileY + 0.5) },
    hp,
    maxHp: hp,
    sightRange: unitDef.sightRange,
    speed: speedPerTick,
    path: undefined,
    pathIndex: 0,
    targetId: undefined,
    attackCooldown: unitDef.attackCooldown,
    attackCooldownTimer: 0,
    attackDamage: unitDef.attackDamage,
    attackRange: unitDef.canAttack ? toFP(unitDef.attackRange) : 0,
    isWorker: unitDef.isWorker,
    harvestCapacity,
    harvestCarrying: 0,
    harvestTarget: null,
    harvestCooldown: unitDef.harvestRate,
    harvestCooldownTimer: 0,
    returning: false,
    selected: false,
    controlGroup: undefined,
    state: 'idle',
  };

  state.entities.set(id, entity);
  return entity;
}

export function spawnBuilding(
  state: GameState, defId: string, tileX: number, tileY: number,
  team: 'player' | 'enemy', constructing = true
): Entity {
  const def = BUILDING_DEFS[defId];
  if (!def) throw new Error(`Unknown building def: ${defId}`);

  const id = state.nextEntityId++;

  let sightRange = def.sightRange;
  let turretRange = def.turretRange;
  if (def.isTurret && state.upgrades.researched.has('turretRange')) {
    sightRange += 2;
    turretRange += 2;
  }

  const entity: Entity = {
    id,
    type: 'building',
    defId,
    team,
    pos: { x: toFP(tileX + def.width / 2), y: toFP(tileY + def.height / 2) },
    hp: constructing ? 1 : def.hp,
    maxHp: def.hp,
    sightRange,
    footprint: { w: def.width, h: def.height },
    tileX,
    tileY,
    isConstructing: constructing,
    constructionProgress: constructing ? 0 : def.buildTime,
    constructionTotal: def.buildTime,
    powerGenerated: def.powerGenerated,
    powerConsumed: def.powerConsumed,
    isTurret: def.isTurret,
    turretTarget: undefined,
    isHQ: def.isHQ,
    isDepot: def.isDepot,
    isWall: def.isWall,
    blocksShots: def.blocksShots,
    canTrain: [...def.canTrain],
    trainingQueue: [],
    selected: false,
    controlGroup: undefined,
    state: constructing ? 'constructing' : 'idle',
    // Store turret stats on entity for runtime use
    attackDamage: def.isTurret ? def.turretDamage : undefined,
    attackRange: def.isTurret ? toFP(turretRange) : undefined,
    attackCooldown: def.isTurret ? def.turretCooldown : undefined,
    attackCooldownTimer: 0,
  };

  state.entities.set(id, entity);
  return entity;
}

export function recalcPower(state: GameState): void {
  let gen = 0;
  let con = 0;
  for (const e of state.entities.values()) {
    if (e.team === 'player' && e.type === 'building' && !e.isConstructing) {
      gen += e.powerGenerated || 0;
      con += e.powerConsumed || 0;
    }
  }
  state.resources.powerGenerated = gen;
  state.resources.powerConsumed = con;
}

export function isLowPower(state: GameState): boolean {
  return state.resources.powerConsumed > state.resources.powerGenerated;
}
