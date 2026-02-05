/**
 * Input handling: mouse, keyboard, selection, commands.
 */

import { GameState, Entity, GameCommand } from '../sim/types';
import { Camera, screenToWorld, screenToTile, TILE_SIZE, clampCamera, centerCameraOn } from '../render/camera';
import { RenderState } from '../render/renderer';
import { canPlaceBuilding } from '../sim/systems';
import { TerrainType } from '../data/terrain';
import { fromFP, fpToTile } from '../util/fixedpoint';

const EDGE_SCROLL_MARGIN = 10;
const EDGE_SCROLL_SPEED = 12;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 2.5;

export interface InputState {
  mouseX: number;
  mouseY: number;
  mouseDown: boolean;
  rightMouseDown: boolean;
  dragStartX: number;
  dragStartY: number;
  isDragging: boolean;
  keysDown: Set<string>;
  placementMode: string | null; // building def id or null
  controlGroups: Map<number, number[]>; // group -> entity ids
}

export function createInputState(): InputState {
  return {
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    rightMouseDown: false,
    dragStartX: 0,
    dragStartY: 0,
    isDragging: false,
    keysDown: new Set(),
    placementMode: null,
    controlGroups: new Map(),
  };
}

export function setupInputHandlers(
  canvas: HTMLCanvasElement,
  inputState: InputState,
  cam: Camera,
  state: GameState,
  renderState: RenderState,
  pushCommand: (cmd: GameCommand) => void,
): void {
  canvas.addEventListener('mousemove', (e) => {
    inputState.mouseX = e.clientX;
    inputState.mouseY = e.clientY;

    if (inputState.mouseDown && !inputState.placementMode) {
      const dx = Math.abs(e.clientX - inputState.dragStartX);
      const dy = Math.abs(e.clientY - inputState.dragStartY);
      if (dx > 4 || dy > 4) {
        inputState.isDragging = true;
        renderState.selectionBox = {
          x1: inputState.dragStartX,
          y1: inputState.dragStartY,
          x2: e.clientX,
          y2: e.clientY,
        };
      }
    }

    // Update placement ghost
    if (inputState.placementMode) {
      const { tx, ty } = screenToTile(cam, e.clientX, e.clientY);
      const valid = canPlaceBuilding(state, inputState.placementMode, tx, ty);
      renderState.placementGhost = { defId: inputState.placementMode, tileX: tx, tileY: ty, valid };
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      inputState.mouseDown = true;
      inputState.dragStartX = e.clientX;
      inputState.dragStartY = e.clientY;
      inputState.isDragging = false;
    } else if (e.button === 2) {
      inputState.rightMouseDown = true;
    }
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      if (inputState.placementMode) {
        // Place building
        const { tx, ty } = screenToTile(cam, e.clientX, e.clientY);
        const valid = canPlaceBuilding(state, inputState.placementMode, tx, ty);
        if (valid) {
          const selectedWorkers = getSelectedWorkers(state);
          if (selectedWorkers.length > 0) {
            pushCommand({
              type: 'build',
              entityIds: [selectedWorkers[0].id],
              targetPos: { x: tx, y: ty },
              buildingDefId: inputState.placementMode,
            });
          }
        }
        if (!inputState.keysDown.has('Shift')) {
          inputState.placementMode = null;
          renderState.placementGhost = null;
        }
      } else if (inputState.isDragging) {
        // Box select
        boxSelect(state, cam, renderState, inputState);
      } else {
        // Click select
        clickSelect(state, cam, e.clientX, e.clientY, inputState.keysDown.has('Shift'));
      }
      inputState.mouseDown = false;
      inputState.isDragging = false;
      renderState.selectionBox = null;
    }

    if (e.button === 2) {
      inputState.rightMouseDown = false;
      // Right-click: context command
      handleRightClick(state, cam, e.clientX, e.clientY, pushCommand);
    }
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? 0.9 : 1.1;
    const oldZoom = cam.zoom;
    cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.zoom * zoomDelta));

    // Zoom toward mouse position
    const { wx, wy } = screenToWorld({ ...cam, zoom: oldZoom }, e.clientX, e.clientY);
    cam.x = wx - e.clientX / cam.zoom;
    cam.y = wy - e.clientY / cam.zoom;
    clampCamera(cam, state.mapWidth, state.mapHeight);
  }, { passive: false });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Keyboard
  document.addEventListener('keydown', (e) => {
    inputState.keysDown.add(e.key);
    handleKeyDown(e, state, cam, inputState, renderState, pushCommand);
  });
  document.addEventListener('keyup', (e) => {
    inputState.keysDown.delete(e.key);
  });

  // Minimap click
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  if (minimapCanvas) {
    const handleMinimapClick = (e: MouseEvent) => {
      const rect = minimapCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const tileX = Math.floor((mx / 176) * state.mapWidth);
      const tileY = Math.floor((my / 176) * state.mapHeight);
      centerCameraOn(cam, tileX, tileY);
      clampCamera(cam, state.mapWidth, state.mapHeight);
    };
    minimapCanvas.addEventListener('mousedown', handleMinimapClick);
    minimapCanvas.addEventListener('mousemove', (e) => {
      if (e.buttons & 1) {
        const rect = minimapCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const tileX = Math.floor((mx / 176) * state.mapWidth);
        const tileY = Math.floor((my / 176) * state.mapHeight);
        centerCameraOn(cam, tileX, tileY);
        clampCamera(cam, state.mapWidth, state.mapHeight);
      }
    });
  }
}

function clickSelect(state: GameState, cam: Camera, sx: number, sy: number, addToSelection: boolean): void {
  const { wx, wy } = screenToWorld(cam, sx, sy);

  let closest: Entity | null = null;
  let closestDist = Infinity;

  for (const e of state.entities.values()) {
    if (e.team !== 'player') continue;
    let ex: number, ey: number;
    if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
      ex = (e.tileX + e.footprint.w / 2) * TILE_SIZE;
      ey = (e.tileY + e.footprint.h / 2) * TILE_SIZE;
      const hw = (e.footprint.w * TILE_SIZE) / 2;
      const hh = (e.footprint.h * TILE_SIZE) / 2;
      if (wx >= ex - hw && wx <= ex + hw && wy >= ey - hh && wy <= ey + hh) {
        closest = e;
        closestDist = 0;
      }
    } else {
      ex = fromFP(e.pos.x) * TILE_SIZE;
      ey = fromFP(e.pos.y) * TILE_SIZE;
      const d = (wx - ex) ** 2 + (wy - ey) ** 2;
      const hitR = TILE_SIZE * 0.6;
      if (d < hitR * hitR && d < closestDist) {
        closest = e;
        closestDist = d;
      }
    }
  }

  if (!addToSelection) {
    deselectAll(state);
  }

  if (closest) {
    closest.selected = true;
  }
}

function boxSelect(state: GameState, cam: Camera, renderState: RenderState, inputState: InputState): void {
  const box = renderState.selectionBox;
  if (!box) return;

  const x1 = Math.min(box.x1, box.x2);
  const y1 = Math.min(box.y1, box.y2);
  const x2 = Math.max(box.x1, box.x2);
  const y2 = Math.max(box.y1, box.y2);

  if (!inputState.keysDown.has('Shift')) {
    deselectAll(state);
  }

  // Prefer selecting units over buildings in box select
  let foundUnits = false;
  for (const e of state.entities.values()) {
    if (e.team !== 'player' || e.type !== 'unit') continue;
    const wx = fromFP(e.pos.x) * TILE_SIZE;
    const wy = fromFP(e.pos.y) * TILE_SIZE;
    const { sx, sy } = { sx: (wx - cam.x) * cam.zoom, sy: (wy - cam.y) * cam.zoom };
    if (sx >= x1 && sx <= x2 && sy >= y1 && sy <= y2) {
      e.selected = true;
      foundUnits = true;
    }
  }

  // If no units found, select buildings
  if (!foundUnits) {
    for (const e of state.entities.values()) {
      if (e.team !== 'player' || e.type !== 'building') continue;
      if (e.tileX === undefined || e.tileY === undefined || !e.footprint) continue;
      const wx = (e.tileX + e.footprint.w / 2) * TILE_SIZE;
      const wy = (e.tileY + e.footprint.h / 2) * TILE_SIZE;
      const { sx, sy } = { sx: (wx - cam.x) * cam.zoom, sy: (wy - cam.y) * cam.zoom };
      if (sx >= x1 && sx <= x2 && sy >= y1 && sy <= y2) {
        e.selected = true;
      }
    }
  }
}

function handleRightClick(
  state: GameState, cam: Camera, sx: number, sy: number,
  pushCommand: (cmd: GameCommand) => void,
): void {
  const selected = getSelectedEntities(state);
  if (selected.length === 0) return;

  const { tx, ty } = screenToTile(cam, sx, sy);
  const { wx, wy } = screenToWorld(cam, sx, sy);

  // Check if clicking on enemy entity
  let clickedEnemy: Entity | null = null;
  for (const e of state.entities.values()) {
    if (e.team === 'player') continue;
    let ex: number, ey: number;
    if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
      ex = (e.tileX + e.footprint.w / 2) * TILE_SIZE;
      ey = (e.tileY + e.footprint.h / 2) * TILE_SIZE;
    } else {
      ex = fromFP(e.pos.x) * TILE_SIZE;
      ey = fromFP(e.pos.y) * TILE_SIZE;
    }
    const d = (wx - ex) ** 2 + (wy - ey) ** 2;
    if (d < (TILE_SIZE * 0.8) ** 2) {
      clickedEnemy = e;
      break;
    }
  }

  if (clickedEnemy) {
    // Attack command
    pushCommand({
      type: 'attack',
      entityIds: selected.filter(e => e.type === 'unit' && e.attackDamage).map(e => e.id),
      targetId: clickedEnemy.id,
    });
    return;
  }

  // Check if clicking on ore field
  const terrain = state.terrain[ty * state.mapWidth + tx];
  if (terrain === TerrainType.OreField) {
    const workers = selected.filter(e => e.isWorker);
    if (workers.length > 0) {
      pushCommand({
        type: 'harvest',
        entityIds: workers.map(e => e.id),
        targetPos: { x: tx, y: ty },
      });
      // Also move non-workers
      const nonWorkers = selected.filter(e => e.type === 'unit' && !e.isWorker);
      if (nonWorkers.length > 0) {
        pushCommand({
          type: 'move',
          entityIds: nonWorkers.map(e => e.id),
          targetPos: { x: tx, y: ty },
        });
      }
      return;
    }
  }

  // Move command
  const units = selected.filter(e => e.type === 'unit');
  if (units.length > 0) {
    pushCommand({
      type: 'move',
      entityIds: units.map(e => e.id),
      targetPos: { x: tx, y: ty },
    });
  }
}

function handleKeyDown(
  e: KeyboardEvent,
  state: GameState,
  cam: Camera,
  inputState: InputState,
  renderState: RenderState,
  pushCommand: (cmd: GameCommand) => void,
): void {
  // Escape: cancel placement, deselect
  if (e.key === 'Escape') {
    if (inputState.placementMode) {
      inputState.placementMode = null;
      renderState.placementGhost = null;
    } else {
      deselectAll(state);
    }
    return;
  }

  // S: Stop
  if (e.key === 's' || e.key === 'S') {
    const selected = getSelectedEntities(state);
    if (selected.length > 0) {
      pushCommand({
        type: 'stop',
        entityIds: selected.map(e => e.id),
      });
    }
    return;
  }

  // Control groups: Ctrl+1-9 to set, 1-9 to recall
  if (e.key >= '1' && e.key <= '9') {
    const group = parseInt(e.key);
    if (e.ctrlKey) {
      e.preventDefault();
      // Set control group
      const selected = getSelectedEntities(state);
      inputState.controlGroups.set(group, selected.map(e => e.id));
      for (const ent of selected) {
        ent.controlGroup = group;
      }
    } else if (!inputState.placementMode) {
      // Recall control group
      const ids = inputState.controlGroups.get(group);
      if (ids && ids.length > 0) {
        deselectAll(state);
        for (const id of ids) {
          const ent = state.entities.get(id);
          if (ent) ent.selected = true;
        }
      }
    }
    return;
  }

  // Period: select idle workers
  if (e.key === '.') {
    deselectAll(state);
    for (const ent of state.entities.values()) {
      if (ent.team === 'player' && ent.isWorker && ent.state === 'idle') {
        ent.selected = true;
        // Center camera on first idle worker
        centerCameraOn(cam, fpToTile(ent.pos.x), fpToTile(ent.pos.y));
        clampCamera(cam, state.mapWidth, state.mapHeight);
        break;
      }
    }
    return;
  }

  // Building hotkeys (when workers selected)
  const workers = getSelectedWorkers(state);
  if (workers.length > 0) {
    const buildingKeys: Record<string, string> = {
      'b': 'barracks',
      'd': 'depot',
      'p': 'powerplant',
      't': 'turret',
      'w': 'wall',
    };
    const lower = e.key.toLowerCase();
    if (buildingKeys[lower]) {
      inputState.placementMode = buildingKeys[lower];
      return;
    }
  }

  // Training hotkeys (when production building selected)
  const selectedBuildings = getSelectedEntities(state).filter(e => e.type === 'building' && !e.isConstructing);
  if (selectedBuildings.length > 0) {
    const building = selectedBuildings[0];
    if (e.key.toLowerCase() === 'q' && building.canTrain && building.canTrain.length > 0) {
      pushCommand({
        type: 'train',
        entityIds: [building.id],
        unitDefId: building.canTrain[0],
      });
      return;
    }
  }
}

export function handleEdgeScroll(cam: Camera, inputState: InputState, mapWidth: number, mapHeight: number): void {
  const { mouseX, mouseY } = inputState;
  const vw = cam.viewWidth;
  const vh = cam.viewHeight;
  let dx = 0;
  let dy = 0;

  if (mouseX < EDGE_SCROLL_MARGIN) dx = -EDGE_SCROLL_SPEED;
  else if (mouseX > vw - EDGE_SCROLL_MARGIN) dx = EDGE_SCROLL_SPEED;
  if (mouseY < EDGE_SCROLL_MARGIN) dy = -EDGE_SCROLL_SPEED;
  else if (mouseY > vh - EDGE_SCROLL_MARGIN) dy = EDGE_SCROLL_SPEED;

  // WASD / Arrow keys
  if (inputState.keysDown.has('ArrowLeft') || inputState.keysDown.has('a')) dx -= EDGE_SCROLL_SPEED;
  if (inputState.keysDown.has('ArrowRight') || inputState.keysDown.has('d')) dx += EDGE_SCROLL_SPEED;
  if (inputState.keysDown.has('ArrowUp') || inputState.keysDown.has('w')) dy -= EDGE_SCROLL_SPEED;
  if (inputState.keysDown.has('ArrowDown') || inputState.keysDown.has('s')) dy += EDGE_SCROLL_SPEED;

  if (dx !== 0 || dy !== 0) {
    cam.x += dx / cam.zoom;
    cam.y += dy / cam.zoom;
    clampCamera(cam, mapWidth, mapHeight);
  }
}

function deselectAll(state: GameState): void {
  for (const e of state.entities.values()) {
    e.selected = false;
  }
}

function getSelectedEntities(state: GameState): Entity[] {
  const result: Entity[] = [];
  for (const e of state.entities.values()) {
    if (e.selected && e.team === 'player') result.push(e);
  }
  return result;
}

function getSelectedWorkers(state: GameState): Entity[] {
  return getSelectedEntities(state).filter(e => e.type === 'unit' && e.isWorker);
}
