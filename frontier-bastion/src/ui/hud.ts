/**
 * HUD: updates DOM elements based on game state.
 * Crown and Conquest medieval theming.
 */

import { GameState, Entity, GameCommand, TICKS_PER_SECOND } from '../sim/types';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS } from '../data/units';
import { UPGRADE_DEFS } from '../data/upgrades';
import { InputState } from './input';

export function updateHUD(
  state: GameState,
  inputState: InputState,
  pushCommand: (cmd: GameCommand) => void,
): void {
  // Resources
  const oreEl = document.getElementById('res-ore');
  const powerEl = document.getElementById('res-power');
  const powerMaxEl = document.getElementById('res-power-max');
  const tickEl = document.getElementById('res-tick');

  if (oreEl) oreEl.textContent = String(Math.floor(state.resources.ore));
  if (powerEl) powerEl.textContent = String(state.resources.powerConsumed);
  if (powerMaxEl) powerMaxEl.textContent = String(state.resources.powerGenerated);
  if (tickEl) tickEl.textContent = String(state.tick);

  // Power color
  if (powerEl && powerMaxEl) {
    const lowPower = state.resources.powerConsumed > state.resources.powerGenerated;
    const color = lowPower ? '#f44' : '#0af';
    powerEl.style.color = color;
  }

  // Wave info
  const waveEl = document.getElementById('wave-info');
  const timerEl = document.getElementById('timer-info');
  if (waveEl) {
    const ws = state.waveState;
    if (ws.wavesRemaining) {
      const ticksUntil = ws.nextWaveTick - state.tick;
      const secsUntil = Math.max(0, Math.ceil(ticksUntil / TICKS_PER_SECOND));
      waveEl.textContent = `Wave ${ws.currentWave + 1}/${ws.totalWaves} in ${secsUntil}s`;
    } else {
      let enemyCount = 0;
      for (const e of state.entities.values()) {
        if (e.team === 'enemy') enemyCount++;
      }
      waveEl.textContent = enemyCount > 0
        ? `Final assault! ${enemyCount} enemies remaining`
        : 'The realm is secured!';
    }
  }
  if (timerEl) {
    const secs = Math.floor(state.tick / TICKS_PER_SECOND);
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    timerEl.textContent = `${mins}:${s.toString().padStart(2, '0')}`;
  }

  // Selection info
  updateSelectionPanel(state, inputState, pushCommand);

  // Placement info
  const placementEl = document.getElementById('placement-info');
  if (placementEl) {
    if (inputState.placementMode) {
      const def = BUILDING_DEFS[inputState.placementMode];
      placementEl.style.display = 'block';
      placementEl.textContent = `Placing: ${def?.displayName || inputState.placementMode} (Click to place, Esc to cancel)`;
    } else {
      placementEl.style.display = 'none';
    }
  }

  // Upgrade panel
  updateUpgradePanel(state, pushCommand);

  // Game over
  updateGameOver(state);
}

function updateSelectionPanel(
  state: GameState,
  inputState: InputState,
  pushCommand: (cmd: GameCommand) => void,
): void {
  const infoEl = document.getElementById('selection-info');
  const actionEl = document.getElementById('action-panel');
  if (!infoEl || !actionEl) return;

  const selected: Entity[] = [];
  for (const e of state.entities.values()) {
    if (e.selected && e.team === 'player') selected.push(e);
  }

  if (selected.length === 0) {
    infoEl.innerHTML = '<span style="color:#888;">Select units or buildings</span>';
    actionEl.innerHTML = '';
    return;
  }

  // Info text
  if (selected.length === 1) {
    const e = selected[0];
    const def = BUILDING_DEFS[e.defId] || UNIT_DEFS[e.defId];
    const name = def?.displayName || e.defId;
    let info = `<strong>${name}</strong> HP: ${e.hp}/${e.maxHp}`;
    if (e.isConstructing) {
      info += ` | Building: ${Math.floor(((e.constructionProgress || 0) / (e.constructionTotal || 1)) * 100)}%`;
    }
    if (e.isWorker) {
      info += ` | Carrying: ${e.harvestCarrying || 0}/${e.harvestCapacity || 0}`;
      info += ` | State: ${e.state}`;
    }
    if (e.trainingQueue && e.trainingQueue.length > 0) {
      const item = e.trainingQueue[0];
      const pct = Math.floor((item.progress / item.total) * 100);
      info += ` | Training: ${item.defId} ${pct}% (${e.trainingQueue.length} in queue)`;
    }
    infoEl.innerHTML = info;
  } else {
    const units = selected.filter(e => e.type === 'unit').length;
    const buildings = selected.filter(e => e.type === 'building').length;
    infoEl.innerHTML = `Selected: ${units} units, ${buildings} buildings`;
  }

  // Action buttons
  let html = '';

  // Building buttons (when workers selected)
  const hasWorkers = selected.some(e => e.isWorker);
  if (hasWorkers) {
    const buildings: [string, string, string][] = [
      ['depot', 'Stockpile (D)', 'D'],
      ['powerplant', 'Windmill (P)', 'P'],
      ['barracks', 'Barracks (B)', 'B'],
      ['archeryRange', 'Archery (R)', 'R'],
      ['stable', 'Stable (E)', 'E'],
      ['turret', 'Tower (T)', 'T'],
      ['wall', 'Palisade (F)', 'F'],
      ['siegeWorkshop', 'Siege (G)', 'G'],
      ['blacksmith', 'Smith (K)', 'K'],
    ];
    for (const [defId, label] of buildings) {
      const def = BUILDING_DEFS[defId];
      const canAfford = state.resources.ore >= def.cost.ore;
      html += `<button class="action-btn ${canAfford ? '' : 'disabled'}" data-build="${defId}">
        ${label}<span class="hotkey">${def.cost.ore} ore</span>
      </button>`;
    }
  }

  // Training buttons for selected buildings
  if (selected.length === 1 && selected[0].type === 'building' && selected[0].canTrain) {
    for (const unitDefId of selected[0].canTrain) {
      const unitDef = UNIT_DEFS[unitDefId];
      if (unitDef) {
        const canAfford = state.resources.ore >= unitDef.cost.ore;
        html += `<button class="action-btn ${canAfford ? '' : 'disabled'}" data-train="${unitDefId}">
          Train ${unitDef.displayName} (Q)<span class="hotkey">${unitDef.cost.ore} ore</span>
        </button>`;
      }
    }
  }

  // Stop button
  html += `<button class="action-btn" data-action="stop">Stop (S)<span class="hotkey"></span></button>`;

  actionEl.innerHTML = html;

  // Bind action button events
  actionEl.querySelectorAll('[data-build]').forEach(btn => {
    btn.addEventListener('click', () => {
      const defId = (btn as HTMLElement).dataset.build!;
      inputState.placementMode = defId;
    });
  });

  actionEl.querySelectorAll('[data-train]').forEach(btn => {
    btn.addEventListener('click', () => {
      const defId = (btn as HTMLElement).dataset.train!;
      if (selected.length > 0) {
        pushCommand({
          type: 'train',
          entityIds: [selected[0].id],
          unitDefId: defId,
        });
      }
    });
  });

  actionEl.querySelectorAll('[data-action="stop"]').forEach(btn => {
    btn.addEventListener('click', () => {
      pushCommand({
        type: 'stop',
        entityIds: selected.map(e => e.id),
      });
    });
  });
}

function updateUpgradePanel(state: GameState, pushCommand: (cmd: GameCommand) => void): void {
  const panel = document.getElementById('upgrade-panel');
  const list = document.getElementById('upgrade-list');
  if (!panel || !list) return;

  // Show upgrade panel if Keep is selected
  const hqSelected = Array.from(state.entities.values()).some(e => e.selected && e.isHQ);
  panel.style.display = hqSelected ? 'block' : 'none';

  if (!hqSelected) return;

  let html = '';
  for (const [id, def] of Object.entries(UPGRADE_DEFS)) {
    const researched = state.upgrades.researched.has(id);
    const inProgress = state.upgrades.inProgress?.id === id;
    let status = '';
    let btnClass = 'upgrade-btn';

    if (researched) {
      status = 'Done';
      btnClass += ' researched';
    } else if (inProgress && state.upgrades.inProgress) {
      const pct = Math.floor((state.upgrades.inProgress.progress / state.upgrades.inProgress.total) * 100);
      status = `${pct}%`;
    } else {
      status = `${def.cost.ore} ore`;
    }

    html += `<div class="upgrade-item">
      <span>${def.displayName}: ${def.description}</span>
      <button class="${btnClass}" data-upgrade="${id}" ${researched || inProgress ? 'disabled' : ''}>
        ${researched ? 'Done' : inProgress ? status : `Research (${status})`}
      </button>
    </div>`;
  }
  list.innerHTML = html;

  list.querySelectorAll('[data-upgrade]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.upgrade!;
      pushCommand({ type: 'upgrade', upgradeId: id });
    });
  });
}

function updateGameOver(state: GameState): void {
  const overlay = document.getElementById('game-over-overlay');
  const text = document.getElementById('game-over-text');
  if (!overlay || !text) return;

  if (state.gameOver) {
    overlay.style.display = 'flex';
    text.textContent = state.gameWon ? 'VICTORY!' : 'THE REALM HAS FALLEN';
    text.style.color = state.gameWon ? '#4f4' : '#f44';
  } else {
    overlay.style.display = 'none';
  }
}
