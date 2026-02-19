/**
 * All simulation systems. Each is a pure function that mutates the GameState.
 * Systems run in a fixed order each tick.
 */

import { GameState, Entity, GameCommand } from './types';
import { rebuildPassability } from './mapgen';
import { spawnUnit, spawnBuilding, recalcPower, isLowPower } from './world';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS, ENEMY_UNIT_DEFS } from '../data/units';
import { UPGRADE_DEFS } from '../data/upgrades';
import { generateWaves } from '../data/waves';
import { TERRAIN_BUILDABLE, TerrainType } from '../data/terrain';
import { findPath } from '../util/pathfinding';
import { SeededRNG } from '../util/rng';
import { toFP, fpDistSq, fpToTile } from '../util/fixedpoint';

const ALL_UNIT_DEFS = { ...UNIT_DEFS, ...ENEMY_UNIT_DEFS };

// ─── Elevation Helpers ──────────────────────────────────────────────────────

/** Get the elevation at an entity's current tile position */
function getEntityElevation(state: GameState, e: Entity): number {
  if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined) {
    return state.elevation[e.tileY * state.mapWidth + e.tileX] || 0;
  }
  const tx = fpToTile(e.pos.x);
  const ty = fpToTile(e.pos.y);
  if (tx >= 0 && ty >= 0 && tx < state.mapWidth && ty < state.mapHeight) {
    return state.elevation[ty * state.mapWidth + tx] || 0;
  }
  return 0;
}

// ─── Command Processing ─────────────────────────────────────────────────────

export function processCommands(state: GameState): void {
  for (const cmd of state.commands) {
    switch (cmd.type) {
      case 'move':
        handleMoveCommand(state, cmd);
        break;
      case 'attack':
        handleAttackCommand(state, cmd);
        break;
      case 'harvest':
        handleHarvestCommand(state, cmd);
        break;
      case 'build':
        handleBuildCommand(state, cmd);
        break;
      case 'train':
        handleTrainCommand(state, cmd);
        break;
      case 'stop':
        handleStopCommand(state, cmd);
        break;
      case 'upgrade':
        handleUpgradeCommand(state, cmd);
        break;
    }
  }
  state.commands = [];
}

function handleMoveCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.entityIds || !cmd.targetPos) return;
  for (const eid of cmd.entityIds) {
    const e = state.entities.get(eid);
    if (!e || e.type !== 'unit' || e.team !== 'player') continue;
    const tx = fpToTile(e.pos.x);
    const ty = fpToTile(e.pos.y);
    const result = findPath(tx, ty, cmd.targetPos.x, cmd.targetPos.y,
      state.mapWidth, state.mapHeight, state.passable);
    e.path = result.path;
    e.pathIndex = 0;
    e.targetId = undefined;
    e.harvestTarget = null;
    e.returning = false;
    e.state = 'moving';
  }
}

function handleAttackCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.entityIds || cmd.targetId === undefined) return;
  for (const eid of cmd.entityIds) {
    const e = state.entities.get(eid);
    if (!e || e.type !== 'unit' || e.team !== 'player') continue;
    if (!e.attackDamage) continue;
    e.targetId = cmd.targetId;
    e.harvestTarget = null;
    e.returning = false;
    e.state = 'attacking';
  }
}

function handleHarvestCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.entityIds || !cmd.targetPos) return;
  for (const eid of cmd.entityIds) {
    const e = state.entities.get(eid);
    if (!e || e.type !== 'unit' || !e.isWorker || e.team !== 'player') continue;
    e.harvestTarget = { x: cmd.targetPos.x, y: cmd.targetPos.y };
    e.returning = false;
    e.targetId = undefined;
    e.state = 'harvesting';
    // Path to harvest target
    const tx = fpToTile(e.pos.x);
    const ty = fpToTile(e.pos.y);
    const result = findPath(tx, ty, cmd.targetPos.x, cmd.targetPos.y,
      state.mapWidth, state.mapHeight, state.passable);
    e.path = result.path;
    e.pathIndex = 0;
  }
}

function handleBuildCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.entityIds || !cmd.targetPos || !cmd.buildingDefId) return;
  const def = BUILDING_DEFS[cmd.buildingDefId];
  if (!def) return;

  // Check cost
  if (state.resources.ore < def.cost.ore) return;

  // Check placement validity
  if (!canPlaceBuilding(state, cmd.buildingDefId, cmd.targetPos.x, cmd.targetPos.y)) return;

  // Deduct cost
  state.resources.ore -= def.cost.ore;

  // Place building (constructing)
  const building = spawnBuilding(state, cmd.buildingDefId, cmd.targetPos.x, cmd.targetPos.y, 'player', true);
  rebuildPassability(state);
  recalcPower(state);

  // Send first worker to construct
  const workerId = cmd.entityIds[0];
  const worker = state.entities.get(workerId);
  if (worker && worker.isWorker) {
    worker.targetId = building.id;
    worker.harvestTarget = null;
    worker.returning = false;
    worker.state = 'building';
    const tx = fpToTile(worker.pos.x);
    const ty = fpToTile(worker.pos.y);
    // Path to adjacent tile of building
    const adjX = cmd.targetPos.x;
    const adjY = cmd.targetPos.y + def.height; // go to bottom edge
    const result = findPath(tx, ty, adjX, adjY,
      state.mapWidth, state.mapHeight, state.passable);
    worker.path = result.path;
    worker.pathIndex = 0;
  }
}

function handleTrainCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.entityIds || !cmd.unitDefId) return;
  const building = state.entities.get(cmd.entityIds[0]);
  if (!building || building.type !== 'building' || building.team !== 'player') return;
  if (!building.canTrain?.includes(cmd.unitDefId)) return;
  if (building.isConstructing) return;

  const unitDef = ALL_UNIT_DEFS[cmd.unitDefId];
  if (!unitDef) return;
  if (state.resources.ore < unitDef.cost.ore) return;
  if ((building.trainingQueue?.length || 0) >= 5) return; // queue limit

  state.resources.ore -= unitDef.cost.ore;
  building.trainingQueue = building.trainingQueue || [];
  building.trainingQueue.push({
    defId: cmd.unitDefId,
    progress: 0,
    total: unitDef.buildTime,
  });
}

function handleStopCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.entityIds) return;
  for (const eid of cmd.entityIds) {
    const e = state.entities.get(eid);
    if (!e) continue;
    e.path = undefined;
    e.targetId = undefined;
    e.harvestTarget = null;
    e.returning = false;
    e.state = 'idle';
  }
}

function handleUpgradeCommand(state: GameState, cmd: GameCommand): void {
  if (!cmd.upgradeId) return;
  if (state.upgrades.researched.has(cmd.upgradeId)) return;
  if (state.upgrades.inProgress) return;
  const def = UPGRADE_DEFS[cmd.upgradeId];
  if (!def) return;
  if (state.resources.ore < def.cost.ore) return;

  state.resources.ore -= def.cost.ore;
  state.upgrades.inProgress = { id: cmd.upgradeId, progress: 0, total: def.researchTime };
}

export function canPlaceBuilding(state: GameState, defId: string, tx: number, ty: number): boolean {
  const def = BUILDING_DEFS[defId];
  if (!def) return false;
  const { mapWidth, mapHeight, terrain, passable, elevation } = state;

  // Get elevation of the first tile — all footprint tiles must match
  const baseElev = elevation[ty * mapWidth + tx] || 0;
  // Buildings can only be placed on elevation 0 (valley) or 1 (plains)
  if (baseElev > 1) return false;

  for (let dy = 0; dy < def.height; dy++) {
    for (let dx = 0; dx < def.width; dx++) {
      const x = tx + dx;
      const y = ty + dy;
      if (x < 0 || y < 0 || x >= mapWidth || y >= mapHeight) return false;
      if (!TERRAIN_BUILDABLE[terrain[y * mapWidth + x] as TerrainType]) return false;
      // All tiles in footprint must be the same elevation
      if ((elevation[y * mapWidth + x] || 0) !== baseElev) return false;
      // Check no existing building occupies this tile
      if (!passable[y * mapWidth + x]) {
        return false;
      }
    }
  }
  return true;
}

// ─── Movement System ─────────────────────────────────────────────────────────

export function movementSystem(state: GameState): void {
  for (const e of state.entities.values()) {
    if (e.type !== 'unit' || !e.speed) continue;
    if (!e.path || e.pathIndex === undefined || e.pathIndex >= e.path.length) {
      if (e.state === 'moving') e.state = 'idle';
      continue;
    }

    const target = e.path[e.pathIndex];
    const targetFPX = toFP(target.x + 0.5);
    const targetFPY = toFP(target.y + 0.5);

    const dx = targetFPX - e.pos.x;
    const dy = targetFPY - e.pos.y;
    const distSq = dx * dx + dy * dy;
    const speed = e.speed;
    const speedSq = speed * speed;

    if (distSq <= speedSq) {
      e.pos.x = targetFPX;
      e.pos.y = targetFPY;
      e.pathIndex++;
      if (e.pathIndex >= e.path.length) {
        e.path = undefined;
        if (e.state === 'moving') e.state = 'idle';
      }
    } else {
      const dist = Math.round(Math.sqrt(distSq));
      if (dist > 0) {
        e.pos.x += Math.round((dx * speed) / dist);
        e.pos.y += Math.round((dy * speed) / dist);
      }
    }
  }
}

// ─── Harvesting System ───────────────────────────────────────────────────────

export function harvestSystem(state: GameState): void {
  for (const e of state.entities.values()) {
    if (e.type !== 'unit' || !e.isWorker || e.team !== 'player') continue;

    // Worker returning resources to depot
    if (e.returning) {
      const depot = findNearestDepot(state, e);
      if (!depot) continue;

      // Check if adjacent to depot
      const depotDist = fpDistSq(e.pos.x, e.pos.y, depot.pos.x, depot.pos.y);
      const adjacentDist = toFP(2.5);
      if (depotDist <= adjacentDist * adjacentDist) {
        // Deposit resources
        state.resources.ore += e.harvestCarrying || 0;
        e.harvestCarrying = 0;
        e.returning = false;
        // Go back to harvest if we have a target
        if (e.harvestTarget) {
          e.state = 'harvesting';
          const tx = fpToTile(e.pos.x);
          const ty = fpToTile(e.pos.y);
          const result = findPath(tx, ty, e.harvestTarget.x, e.harvestTarget.y,
            state.mapWidth, state.mapHeight, state.passable);
          e.path = result.path;
          e.pathIndex = 0;
        } else {
          e.state = 'idle';
        }
      } else if (!e.path || e.path.length === 0 || (e.pathIndex !== undefined && e.pathIndex >= (e.path?.length || 0))) {
        // Path to depot
        const tx = fpToTile(e.pos.x);
        const ty = fpToTile(e.pos.y);
        // Find adjacent passable tile near depot
        const depotTX = depot.tileX !== undefined ? depot.tileX + Math.floor((depot.footprint?.w || 1) / 2) : fpToTile(depot.pos.x);
        const depotTY = depot.tileY !== undefined ? depot.tileY + (depot.footprint?.h || 1) : fpToTile(depot.pos.y);
        const result = findPath(tx, ty, depotTX, depotTY,
          state.mapWidth, state.mapHeight, state.passable);
        e.path = result.path;
        e.pathIndex = 0;
        e.state = 'returning';
      }
      continue;
    }

    // Worker harvesting
    if (e.state === 'harvesting' && e.harvestTarget) {
      const htx = e.harvestTarget.x;
      const hty = e.harvestTarget.y;
      const etx = fpToTile(e.pos.x);
      const ety = fpToTile(e.pos.y);
      const dx = Math.abs(etx - htx);
      const dy = Math.abs(ety - hty);

      // Adjacent to ore field
      if (dx <= 1 && dy <= 1) {
        e.path = undefined;
        e.harvestCooldownTimer = (e.harvestCooldownTimer || 0) + 1;
        if ((e.harvestCooldownTimer || 0) >= (e.harvestCooldown || 20)) {
          e.harvestCooldownTimer = 0;
          // Find ore node
          const node = state.oreNodes.find(n =>
            Math.abs(n.tileX - htx) <= 1 && Math.abs(n.tileY - hty) <= 1 && n.remaining > 0
          );
          if (node) {
            const amount = Math.min(5, node.remaining, (e.harvestCapacity || 20) - (e.harvestCarrying || 0));
            node.remaining -= amount;
            e.harvestCarrying = (e.harvestCarrying || 0) + amount;
            if ((e.harvestCarrying || 0) >= (e.harvestCapacity || 20) || node.remaining <= 0) {
              e.returning = true;
              e.state = 'returning';
            }
          } else {
            // Ore depleted
            e.harvestTarget = null;
            e.state = 'idle';
          }
        }
      }
    }
  }
}

function findNearestDepot(state: GameState, unit: Entity): Entity | undefined {
  let nearest: Entity | undefined;
  let nearestDist = Infinity;
  for (const e of state.entities.values()) {
    if (e.type !== 'building' || e.team !== 'player' || !e.isDepot || e.isConstructing) continue;
    const d = fpDistSq(unit.pos.x, unit.pos.y, e.pos.x, e.pos.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
  }
  return nearest;
}

// ─── Construction System ─────────────────────────────────────────────────────

export function constructionSystem(state: GameState): void {
  // Workers constructing buildings
  for (const e of state.entities.values()) {
    if (e.type !== 'unit' || !e.isWorker || e.state !== 'building' || !e.targetId) continue;

    const target = state.entities.get(e.targetId);
    if (!target || target.type !== 'building' || !target.isConstructing) {
      e.state = 'idle';
      e.targetId = undefined;
      continue;
    }

    // Check proximity
    const dist = fpDistSq(e.pos.x, e.pos.y, target.pos.x, target.pos.y);
    const buildRange = toFP(2.5);
    if (dist <= buildRange * buildRange) {
      e.path = undefined;
      target.constructionProgress = (target.constructionProgress || 0) + 1;
      // Scale HP with construction
      const ratio = (target.constructionProgress || 0) / (target.constructionTotal || 1);
      target.hp = Math.max(1, Math.round(target.maxHp * ratio));

      if ((target.constructionProgress || 0) >= (target.constructionTotal || 1)) {
        target.isConstructing = false;
        target.hp = target.maxHp;
        target.state = 'idle';
        e.state = 'idle';
        e.targetId = undefined;
        recalcPower(state);
      }
    }
  }

  // Auto-complete construction for buildings with no workers (slow self-build)
  for (const e of state.entities.values()) {
    if (e.type !== 'building' || !e.isConstructing) continue;
    // Check if any worker is targeting this building
    let hasWorker = false;
    for (const w of state.entities.values()) {
      if (w.type === 'unit' && w.isWorker && w.targetId === e.id && w.state === 'building') {
        hasWorker = true;
        break;
      }
    }
    if (!hasWorker) {
      // Slow self-construction (1/3 speed)
      if (state.tick % 3 === 0) {
        e.constructionProgress = (e.constructionProgress || 0) + 1;
        const ratio = (e.constructionProgress || 0) / (e.constructionTotal || 1);
        e.hp = Math.max(1, Math.round(e.maxHp * ratio));
        if ((e.constructionProgress || 0) >= (e.constructionTotal || 1)) {
          e.isConstructing = false;
          e.hp = e.maxHp;
          e.state = 'idle';
          recalcPower(state);
        }
      }
    }
  }
}

// ─── Training System ─────────────────────────────────────────────────────────

export function trainingSystem(state: GameState): void {
  const lowPower = isLowPower(state);

  for (const e of state.entities.values()) {
    if (e.type !== 'building' || !e.trainingQueue || e.trainingQueue.length === 0) continue;
    if (e.isConstructing) continue;

    const item = e.trainingQueue[0];
    const progressInc = lowPower ? 1 : 2; // slow if low power
    item.progress += progressInc;

    if (item.progress >= item.total) {
      // Spawn unit near building
      const tx = (e.tileX || 0) + Math.floor((e.footprint?.w || 1) / 2);
      const ty = (e.tileY || 0) + (e.footprint?.h || 1);
      // Find nearby passable tile
      const spawnTile = findNearbyPassable(state, tx, ty);
      if (spawnTile) {
        spawnUnit(state, item.defId, spawnTile.x, spawnTile.y, 'player');
      }
      e.trainingQueue.shift();
    }
  }
}

function findNearbyPassable(state: GameState, tx: number, ty: number): { x: number; y: number } | null {
  const { mapWidth, mapHeight, passable } = state;
  // Spiral outward search
  for (let r = 0; r < 5; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx >= 0 && ny >= 0 && nx < mapWidth && ny < mapHeight && passable[ny * mapWidth + nx]) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return null;
}

// ─── Combat System ───────────────────────────────────────────────────────────

export function combatSystem(state: GameState): void {
  const lowPower = isLowPower(state);
  const entitiesToRemove: number[] = [];

  for (const e of state.entities.values()) {
    // Skip non-combatants
    if (!e.attackDamage || e.attackDamage <= 0) continue;
    if (e.isConstructing) continue;

    // Turret auto-targeting
    if (e.type === 'building' && e.isTurret) {
      const cooldownMult = lowPower ? 2 : 1; // slower when low power
      e.attackCooldownTimer = (e.attackCooldownTimer || 0) + 1;

      // Find target if none
      if (!e.turretTarget || !state.entities.has(e.turretTarget)) {
        e.turretTarget = findNearestEnemy(state, e)?.id;
      }
      // Verify target in range (with elevation bonus)
      const target = e.turretTarget ? state.entities.get(e.turretTarget) : undefined;
      if (target) {
        const dist = fpDistSq(e.pos.x, e.pos.y, target.pos.x, target.pos.y);
        let range = e.attackRange || 0;
        // High ground range bonus: +1 tile range
        const tElev = getEntityElevation(state, e);
        const tTargetElev = getEntityElevation(state, target);
        if (tElev >= tTargetElev + 1) {
          range += toFP(1);
        }
        if (dist > range * range) {
          e.turretTarget = findNearestEnemy(state, e)?.id;
        }
      }
      // Fire
      const effectiveCooldown = (e.attackCooldown || 15) * cooldownMult;
      if ((e.attackCooldownTimer || 0) >= effectiveCooldown && e.turretTarget) {
        const tgt = state.entities.get(e.turretTarget);
        if (tgt) {
          // Elevation combat modifiers
          const attackerElev = getEntityElevation(state, e);
          const targetElev = getEntityElevation(state, tgt);
          let damage = e.attackDamage;

          if (attackerElev >= targetElev + 1) {
            // High ground bonus: +15% damage
            damage = Math.round(damage * 1.15);
          } else if (attackerElev < targetElev) {
            // Low ground penalty: 10% miss chance
            const rng = new SeededRNG(state.rngState);
            if (rng.next() < 0.10) {
              // Miss!
              state.rngState = rng.getState();
              e.attackCooldownTimer = 0;
              continue;
            }
            state.rngState = rng.getState();
          }

          tgt.hp -= damage;
          e.attackCooldownTimer = 0;
          if (tgt.hp <= 0) {
            entitiesToRemove.push(tgt.id);
            e.turretTarget = undefined;
          }
        }
      }
      continue;
    }

    // Unit combat
    if (e.type === 'unit') {
      e.attackCooldownTimer = (e.attackCooldownTimer || 0) + 1;

      // Auto-acquire target if in attacking state or idle and enemy nearby
      if (e.state === 'attacking' && e.targetId) {
        const target = state.entities.get(e.targetId);
        if (!target || target.hp <= 0) {
          e.targetId = undefined;
          e.state = 'idle';
          continue;
        }
        const dist = fpDistSq(e.pos.x, e.pos.y, target.pos.x, target.pos.y);
        let range = e.attackRange || 0;
        // Elevation range bonus
        const aElev = getEntityElevation(state, e);
        const tElev2 = getEntityElevation(state, target);
        if (aElev >= tElev2 + 1) {
          range += toFP(1); // +1 tile range from high ground
        }
        if (dist <= range * range) {
          // In range — fire
          e.path = undefined;
          if ((e.attackCooldownTimer || 0) >= (e.attackCooldown || 20)) {
            let damage = e.attackDamage;
            // Elevation damage modifiers
            if (aElev >= tElev2 + 1) {
              // High ground: +15% damage
              damage = Math.round(damage * 1.15);
            } else if (aElev < tElev2) {
              // Low ground: 10% miss chance
              const rng = new SeededRNG(state.rngState);
              if (rng.next() < 0.10) {
                state.rngState = rng.getState();
                e.attackCooldownTimer = 0;
                continue;
              }
              state.rngState = rng.getState();
            }
            target.hp -= damage;
            e.attackCooldownTimer = 0;
            if (target.hp <= 0) {
              entitiesToRemove.push(target.id);
              e.targetId = undefined;
              e.state = 'idle';
            }
          }
        } else {
          // Move toward target
          if (!e.path || e.path.length === 0 || (e.pathIndex !== undefined && e.pathIndex >= (e.path?.length || 0))) {
            const tx = fpToTile(e.pos.x);
            const ty = fpToTile(e.pos.y);
            const ttx = fpToTile(target.pos.x);
            const tty = fpToTile(target.pos.y);
            const result = findPath(tx, ty, ttx, tty, state.mapWidth, state.mapHeight, state.passable);
            e.path = result.path;
            e.pathIndex = 0;
          }
        }
      } else if (e.state === 'idle' || e.state === 'moving') {
        // Auto-aggro for enemy units
        if (e.team === 'enemy' && !e.targetId) {
          const nearby = findNearestPlayerEntity(state, e);
          if (nearby) {
            e.targetId = nearby.id;
            e.state = 'attacking';
          }
        }
        // Player units auto-aggro nearby enemies
        if (e.team === 'player' && e.state === 'idle' && e.attackDamage && e.attackDamage > 0) {
          const nearby = findNearestEnemy(state, e);
          if (nearby) {
            const dist = fpDistSq(e.pos.x, e.pos.y, nearby.pos.x, nearby.pos.y);
            const sightRangeFP = toFP(e.sightRange);
            if (dist <= sightRangeFP * sightRangeFP) {
              e.targetId = nearby.id;
              e.state = 'attacking';
            }
          }
        }
      }
    }
  }

  // Remove dead entities
  for (const id of entitiesToRemove) {
    const e = state.entities.get(id);
    if (e) {
      state.entities.delete(id);
      if (e.type === 'building') {
        rebuildPassability(state);
        recalcPower(state);
      }
    }
  }
}

function findNearestEnemy(state: GameState, entity: Entity): Entity | undefined {
  let nearest: Entity | undefined;
  let nearestDist = Infinity;
  let baseRange = entity.attackRange || toFP(entity.sightRange);
  // High ground extends detection/attack range by +1 tile
  const entityElev = getEntityElevation(state, entity);

  for (const e of state.entities.values()) {
    if (e.team === entity.team) continue;
    if (e.hp <= 0) continue;
    let range = baseRange;
    const targetElev = getEntityElevation(state, e);
    if (entityElev >= targetElev + 1) {
      range += toFP(1);
    }
    const rangeSq = range * range;
    const d = fpDistSq(entity.pos.x, entity.pos.y, e.pos.x, e.pos.y);
    if (d < nearestDist && d <= rangeSq) {
      nearestDist = d;
      nearest = e;
    }
  }
  return nearest;
}

function findNearestPlayerEntity(state: GameState, enemy: Entity): Entity | undefined {
  let nearest: Entity | undefined;
  let nearestDist = Infinity;

  for (const e of state.entities.values()) {
    if (e.team !== 'player') continue;
    if (e.hp <= 0) continue;
    const d = fpDistSq(enemy.pos.x, enemy.pos.y, e.pos.x, e.pos.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
  }
  return nearest;
}

// ─── Enemy AI / Wave System ──────────────────────────────────────────────────

const waveConfigs = generateWaves(10);

export function waveSystem(state: GameState): void {
  const ws = state.waveState;
  if (!ws.wavesRemaining) {
    // Check if all enemy units are dead
    let enemyCount = 0;
    for (const e of state.entities.values()) {
      if (e.team === 'enemy') enemyCount++;
    }
    if (enemyCount === 0 && ws.currentWave >= ws.totalWaves) {
      ws.allWavesDefeated = true;
    }
    return;
  }

  if (state.tick >= ws.nextWaveTick) {
    const config = waveConfigs[ws.currentWave];
    if (!config) {
      ws.wavesRemaining = false;
      return;
    }

    const rng = new SeededRNG(state.rngState);

    // Spawn from map edges
    for (const group of config.units) {
      for (let i = 0; i < group.count; i++) {
        const edge = rng.nextInt(0, 3); // 0=top, 1=right, 2=bottom (but avoid player side), 3=left
        let sx: number, sy: number;
        switch (edge) {
          case 0: sx = rng.nextInt(2, state.mapWidth - 3); sy = 1; break;
          case 1: sx = state.mapWidth - 2; sy = rng.nextInt(2, state.mapHeight - 3); break;
          case 2: sx = rng.nextInt(2, state.mapWidth - 3); sy = 1; break; // top only (avoid bottom where player is)
          case 3: sx = 1; sy = rng.nextInt(2, state.mapHeight - 3); break;
          default: sx = 1; sy = 1;
        }
        // Find passable tile near spawn
        const tile = findNearbyPassableForSpawn(state, sx, sy);
        if (tile) {
          const enemy = spawnUnit(state, group.defId, tile.x, tile.y, 'enemy');
          enemy.state = 'idle'; // combat system will auto-aggro
        }
      }
    }

    state.rngState = rng.getState();
    ws.currentWave++;
    if (ws.currentWave >= ws.totalWaves) {
      ws.wavesRemaining = false;
    } else {
      ws.nextWaveTick = waveConfigs[ws.currentWave]?.spawnTick || state.tick + 900;
    }
  }
}

function findNearbyPassableForSpawn(state: GameState, tx: number, ty: number): { x: number; y: number } | null {
  const { mapWidth, mapHeight, passable } = state;
  for (let r = 0; r < 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx >= 0 && ny >= 0 && nx < mapWidth && ny < mapHeight && passable[ny * mapWidth + nx]) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return null;
}

// ─── Fog of War System ───────────────────────────────────────────────────────

export function fogSystem(state: GameState): void {
  const { mapWidth, mapHeight, fog } = state;

  // Downgrade visible to explored
  for (let i = 0; i < mapWidth * mapHeight; i++) {
    if (fog[i] === 2) fog[i] = 1;
  }

  // Update visibility from player entities
  for (const e of state.entities.values()) {
    if (e.team !== 'player') continue;
    const cx = fpToTile(e.pos.x);
    const cy = fpToTile(e.pos.y);
    const r = e.sightRange;
    const rSq = r * r;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx >= 0 && ty >= 0 && tx < mapWidth && ty < mapHeight) {
          fog[ty * mapWidth + tx] = 2;
        }
      }
    }
  }
}

// ─── Upgrade System ──────────────────────────────────────────────────────────

export function upgradeSystem(state: GameState): void {
  if (!state.upgrades.inProgress) return;
  state.upgrades.inProgress.progress++;
  if (state.upgrades.inProgress.progress >= state.upgrades.inProgress.total) {
    state.upgrades.researched.add(state.upgrades.inProgress.id);
    state.upgrades.inProgress = null;
  }
}

// ─── Win/Lose Check ──────────────────────────────────────────────────────────

export function winLoseSystem(state: GameState): void {
  if (state.gameOver) return;

  // Lose: HQ destroyed
  let hqAlive = false;
  for (const e of state.entities.values()) {
    if (e.team === 'player' && e.isHQ) {
      hqAlive = true;
      break;
    }
  }
  if (!hqAlive) {
    state.gameOver = true;
    state.gameWon = false;
    return;
  }

  // Win: all waves defeated and no enemies left
  if (state.waveState.allWavesDefeated) {
    state.gameOver = true;
    state.gameWon = true;
  }
}

// ─── Enemy AI Movement ───────────────────────────────────────────────────────

export function enemyAISystem(state: GameState): void {
  // Recompute paths every 40 ticks for enemies without a path
  if (state.tick % 40 !== 0) return;

  for (const e of state.entities.values()) {
    if (e.team !== 'enemy' || e.type !== 'unit') continue;
    if (e.state === 'attacking' && e.targetId) {
      const target = state.entities.get(e.targetId);
      if (target) {
        const dist = fpDistSq(e.pos.x, e.pos.y, target.pos.x, target.pos.y);
        const range = e.attackRange || 0;
        if (dist > range * range) {
          const tx = fpToTile(e.pos.x);
          const ty = fpToTile(e.pos.y);
          const ttx = fpToTile(target.pos.x);
          const tty = fpToTile(target.pos.y);
          const result = findPath(tx, ty, ttx, tty, state.mapWidth, state.mapHeight, state.passable);
          e.path = result.path;
          e.pathIndex = 0;
        }
      }
    }
  }
}
