/**
 * Main entry point. Sets up the game loop, connects sim/render/input.
 */

import { GameState, GameCommand, TICK_MS } from './sim/types';
import { createWorld } from './sim/world';
import { tickSim } from './sim/gameSim';
import { rebuildPassability } from './sim/mapgen';
import { serializeState, deserializeState } from './sim/saveload';
import { Camera, createCamera, centerCameraOn, clampCamera } from './render/camera';
import { render, createRenderState, RenderState } from './render/renderer';
import { renderMinimap } from './render/minimap';
import { InputState, createInputState, setupInputHandlers, handleEdgeScroll } from './ui/input';
import { updateHUD } from './ui/hud';

// ─── Game Globals ────────────────────────────────────────────────────────────

let state: GameState;
let cam: Camera;
let renderState: RenderState;
let inputState: InputState;
let commandQueue: GameCommand[] = [];

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
const minimapCtx = minimapCanvas.getContext('2d')!;

function pushCommand(cmd: GameCommand): void {
  commandQueue.push(cmd);
}

// ─── Initialization ──────────────────────────────────────────────────────────

function init(): void {
  state = createWorld(42);
  renderState = createRenderState();
  inputState = createInputState();

  resizeCanvas();
  cam = createCamera(canvas.width, canvas.height);

  // Center camera on HQ
  for (const e of state.entities.values()) {
    if (e.isHQ && e.team === 'player' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
      centerCameraOn(cam, e.tileX + Math.floor(e.footprint.w / 2), e.tileY + Math.floor(e.footprint.h / 2));
      break;
    }
  }
  clampCamera(cam, state.mapWidth, state.mapHeight);

  setupInputHandlers(canvas, inputState, cam, state, renderState, pushCommand);
  setupSaveLoad();
  setupRestart();

  window.addEventListener('resize', () => {
    resizeCanvas();
    cam.viewWidth = canvas.width;
    cam.viewHeight = canvas.height;
  });

  // Start game loop
  requestAnimationFrame(gameLoop);
}

function resizeCanvas(): void {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

// ─── Game Loop (fixed timestep) ─────────────────────────────────────────────

let lastTime = 0;
let accumulator = 0;
let simTickCount = 0;

function gameLoop(timestamp: number): void {
  if (lastTime === 0) lastTime = timestamp;
  const dt = Math.min(timestamp - lastTime, 200); // cap to avoid spiral of death
  lastTime = timestamp;
  accumulator += dt;

  // Fixed-step simulation
  while (accumulator >= TICK_MS) {
    // Feed commands to sim
    state.commands = [...commandQueue];
    commandQueue = [];

    tickSim(state);
    simTickCount++;
    accumulator -= TICK_MS;
  }

  // Edge scroll (render-rate)
  handleEdgeScroll(cam, inputState, state.mapWidth, state.mapHeight);

  // Render
  render(ctx, state, cam, renderState);

  // Minimap (every 3 frames for perf)
  if (simTickCount % 3 === 0) {
    renderMinimap(minimapCtx, state, cam);
  }

  // HUD update (every 5 frames)
  if (simTickCount % 5 === 0) {
    updateHUD(state, inputState, pushCommand);
  }

  requestAnimationFrame(gameLoop);
}

// ─── Save / Load ─────────────────────────────────────────────────────────────

function setupSaveLoad(): void {
  const saveBtn = document.getElementById('btn-save');
  const loadBtn = document.getElementById('btn-load');

  saveBtn?.addEventListener('click', saveGame);
  loadBtn?.addEventListener('click', loadGame);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F5') {
      e.preventDefault();
      saveGame();
    }
    if (e.key === 'F9') {
      e.preventDefault();
      loadGame();
    }
  });
}

function saveGame(): void {
  const json = serializeState(state);
  localStorage.setItem('frontier-bastion-save', json);
  showNotification('Game saved!');
}

function loadGame(): void {
  const json = localStorage.getItem('frontier-bastion-save');
  if (!json) {
    showNotification('No save found');
    return;
  }
  const loaded = deserializeState(json);
  rebuildPassability(loaded);

  // Replace state reference. We need to update the input handler's reference.
  // Since we use closure over `state`, we copy properties.
  Object.assign(state, loaded);
  rebuildPassability(state);
  showNotification('Game loaded!');
}

function showNotification(msg: string): void {
  const el = document.getElementById('placement-info');
  if (el) {
    el.style.display = 'block';
    el.textContent = msg;
    setTimeout(() => { el.style.display = 'none'; }, 2000);
  }
}

// ─── Restart ─────────────────────────────────────────────────────────────────

function setupRestart(): void {
  const restartBtn = document.getElementById('btn-restart');
  restartBtn?.addEventListener('click', () => {
    const newState = createWorld(Date.now() % 100000);
    Object.assign(state, newState);
    rebuildPassability(state);
    // Reset camera
    for (const e of state.entities.values()) {
      if (e.isHQ && e.team === 'player' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
        centerCameraOn(cam, e.tileX + Math.floor(e.footprint.w / 2), e.tileY + Math.floor(e.footprint.h / 2));
        break;
      }
    }
    clampCamera(cam, state.mapWidth, state.mapHeight);
    const overlay = document.getElementById('game-over-overlay');
    if (overlay) overlay.style.display = 'none';
  });
}

// ─── Boot ────────────────────────────────────────────────────────────────────

init();
