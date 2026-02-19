/**
 * Main entry point. Sets up the game loop, connects sim/render/input.
 * Supports both web and iOS (Capacitor) targets.
 */

import { GameState, GameCommand, TICK_MS } from './sim/types';
import { createWorld } from './sim/world';
import { tickSim } from './sim/gameSim';
import { rebuildPassability } from './sim/mapgen';
import { serializeState, deserializeState } from './sim/saveload';
import { Camera, createCamera, centerCameraOn, clampCamera } from './render/camera';
import { render, createRenderState, RenderState } from './render/renderer';
import { renderMinimap } from './render/minimap';
import { InputState, createInputState, setupInputHandlers, setupTouchHandlers, handleEdgeScroll } from './ui/input';
import { updateHUD } from './ui/hud';
import { isTouchDevice, isCapacitor } from './util/platform';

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
  cam = createCamera(window.innerWidth, window.innerHeight);

  // Center camera on HQ
  for (const e of state.entities.values()) {
    if (e.isHQ && e.team === 'player' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
      centerCameraOn(cam, e.tileX + Math.floor(e.footprint.w / 2), e.tileY + Math.floor(e.footprint.h / 2));
      break;
    }
  }
  clampCamera(cam, state.mapWidth, state.mapHeight);

  setupInputHandlers(canvas, inputState, cam, state, renderState, pushCommand);
  if (isTouchDevice()) {
    setupTouchHandlers(canvas, inputState, cam, state, renderState, pushCommand);
  }
  setupSaveLoad();
  setupRestart();

  window.addEventListener('resize', () => {
    resizeCanvas();
    cam.viewWidth = window.innerWidth;
    cam.viewHeight = window.innerHeight;
  });

  // Start game loop
  requestAnimationFrame(gameLoop);
}

function resizeCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

// ─── Save / Load (supports both web localStorage and Capacitor Preferences) ─

const SAVE_KEY = 'frontier-bastion-save';

async function storageSave(key: string, value: string): Promise<void> {
  if (isCapacitor()) {
    const { Preferences } = await import('@capacitor/preferences');
    await Preferences.set({ key, value });
  } else {
    localStorage.setItem(key, value);
  }
}

async function storageLoad(key: string): Promise<string | null> {
  if (isCapacitor()) {
    const { Preferences } = await import('@capacitor/preferences');
    const { value } = await Preferences.get({ key });
    return value;
  } else {
    return localStorage.getItem(key);
  }
}

function setupSaveLoad(): void {
  const saveBtn = document.getElementById('btn-save');
  const loadBtn = document.getElementById('btn-load');

  saveBtn?.addEventListener('click', () => void saveGame());
  loadBtn?.addEventListener('click', () => void loadGame());

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F5') {
      e.preventDefault();
      void saveGame();
    }
    if (e.key === 'F9') {
      e.preventDefault();
      void loadGame();
    }
  });

  // Auto-save when app goes to background (iOS multitasking)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && !state.gameOver) {
      void saveGame(true);
    }
  });
}

async function saveGame(silent = false): Promise<void> {
  const json = serializeState(state);
  await storageSave(SAVE_KEY, json);
  if (!silent) showNotification('Game saved!');
}

async function loadGame(): Promise<void> {
  const json = await storageLoad(SAVE_KEY);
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
