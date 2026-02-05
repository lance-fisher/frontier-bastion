/**
 * GameSim: orchestrates all simulation systems in a fixed order each tick.
 */

import { GameState } from './types';
import {
  processCommands,
  movementSystem,
  harvestSystem,
  constructionSystem,
  trainingSystem,
  combatSystem,
  waveSystem,
  fogSystem,
  upgradeSystem,
  winLoseSystem,
  enemyAISystem,
} from './systems';
import { recalcPower } from './world';

export function tickSim(state: GameState): void {
  if (state.gameOver) return;

  state.tick++;

  // 1. Process player commands
  processCommands(state);

  // 2. Movement
  movementSystem(state);

  // 3. Harvesting
  harvestSystem(state);

  // 4. Construction
  constructionSystem(state);

  // 5. Training
  trainingSystem(state);

  // 6. Enemy AI
  enemyAISystem(state);

  // 7. Combat (units + turrets)
  combatSystem(state);

  // 8. Wave spawner
  waveSystem(state);

  // 9. Fog of War
  fogSystem(state);

  // 10. Upgrades
  upgradeSystem(state);

  // 11. Power recalc
  recalcPower(state);

  // 12. Win/Lose check
  winLoseSystem(state);
}
