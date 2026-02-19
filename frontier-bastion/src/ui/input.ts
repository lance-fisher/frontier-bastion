/**
 * Input handling: mouse, keyboard, touch, selection, commands.
 * Updated for isometric 2.5D coordinate system.
 * Supports both desktop (mouse/keyboard) and mobile (touch) input.
 */

import { GameState, Entity, GameCommand } from '../sim/types';
import { Camera, screenToTile, tileToScreen, clampCamera, centerCameraOn } from '../render/camera';
import { RenderState } from '../render/renderer';
import { canPlaceBuilding } from '../sim/systems';
import { TerrainType } from '../data/terrain';
import { fromFP, fpToTile } from '../util/fixedpoint';
const EDGE_SCROLL_MARGIN = 10;
const EDGE_SCROLL_SPEED = 12;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 2.5;

// Touch constants
const LONG_PRESS_MS = 500;
const TAP_MOVE_THRESHOLD = 10;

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
  // Touch state
  isTouchActive: boolean;
  touchCameraPanning: boolean;
  lastTouchX: number;
  lastTouchY: number;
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
    isTouchActive: false,
    touchCameraPanning: false,
    lastTouchX: 0,
    lastTouchY: 0,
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
    cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.zoom * zoomDelta));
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

// ─── Touch Input ──────────────────────────────────────────────────────────────

export function setupTouchHandlers(
  canvas: HTMLCanvasElement,
  inputState: InputState,
  cam: Camera,
  state: GameState,
  renderState: RenderState,
  pushCommand: (cmd: GameCommand) => void,
): void {
  let longPressTimer: ReturnType<typeof setTimeout> | null = null;
  let touchStartTime = 0;
  let initialPinchDist = 0;
  let initialPinchZoom = 1;
  let didTriggerLongPress = false;
  let tapStartX = 0;
  let tapStartY = 0;
  // Track whether the first touch hit a selectable entity (for pan vs select)
  let touchHitEntity = false;

  function clearLongPress(): void {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function getPinchDistance(t1: Touch, t2: Touch): number {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function hitTestEntity(screenX: number, screenY: number): boolean {
    const { tx, ty } = screenToTile(cam, screenX, screenY);
    for (const e of state.entities.values()) {
      if (e.team !== 'player') continue;
      if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
        if (tx >= e.tileX && tx < e.tileX + e.footprint.w &&
            ty >= e.tileY && ty < e.tileY + e.footprint.h) {
          return true;
        }
      } else {
        const etx = fpToTile(e.pos.x);
        const ety = fpToTile(e.pos.y);
        const d = (tx - etx) ** 2 + (ty - ety) ** 2;
        if (d <= 2) return true;
      }
    }
    return false;
  }

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    inputState.isTouchActive = true;
    const touches = e.touches;

    if (touches.length === 1) {
      const t = touches[0];
      tapStartX = t.clientX;
      tapStartY = t.clientY;
      touchStartTime = performance.now();
      didTriggerLongPress = false;

      // Check if tapping on a selectable entity
      touchHitEntity = hitTestEntity(t.clientX, t.clientY) || !!inputState.placementMode;

      if (touchHitEntity) {
        // Entity tap — start select/drag flow (like mousedown)
        inputState.mouseDown = true;
        inputState.dragStartX = t.clientX;
        inputState.dragStartY = t.clientY;
        inputState.isDragging = false;
        inputState.mouseX = t.clientX;
        inputState.mouseY = t.clientY;
      } else {
        // Empty ground tap — prepare for camera pan
        inputState.touchCameraPanning = false;
        inputState.lastTouchX = t.clientX;
        inputState.lastTouchY = t.clientY;
      }

      // Long press = right-click (for issuing move/attack commands)
      clearLongPress();
      longPressTimer = setTimeout(() => {
        didTriggerLongPress = true;
        handleRightClick(state, cam, t.clientX, t.clientY, pushCommand);
      }, LONG_PRESS_MS);
    }

    if (touches.length === 2) {
      // Two-finger: start pinch zoom or right-click gesture
      clearLongPress();
      inputState.mouseDown = false;
      inputState.isDragging = false;
      inputState.touchCameraPanning = false;
      renderState.selectionBox = null;
      initialPinchDist = getPinchDistance(touches[0], touches[1]);
      initialPinchZoom = cam.zoom;
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touches = e.touches;

    if (touches.length === 1) {
      const t = touches[0];
      const dx = t.clientX - tapStartX;
      const dy = t.clientY - tapStartY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > TAP_MOVE_THRESHOLD) {
        clearLongPress();
      }

      if (touchHitEntity) {
        // Entity drag — box select
        inputState.mouseX = t.clientX;
        inputState.mouseY = t.clientY;
        if (dist > TAP_MOVE_THRESHOLD) {
          inputState.isDragging = true;
          renderState.selectionBox = {
            x1: inputState.dragStartX,
            y1: inputState.dragStartY,
            x2: t.clientX,
            y2: t.clientY,
          };
        }
      } else if (dist > TAP_MOVE_THRESHOLD) {
        // Camera pan
        inputState.touchCameraPanning = true;
        const panDx = t.clientX - inputState.lastTouchX;
        const panDy = t.clientY - inputState.lastTouchY;
        cam.x -= panDx / cam.zoom;
        cam.y -= panDy / cam.zoom;
        clampCamera(cam, state.mapWidth, state.mapHeight);
        inputState.lastTouchX = t.clientX;
        inputState.lastTouchY = t.clientY;
      }

      // Update placement ghost on touch move
      if (inputState.placementMode) {
        const { tx, ty } = screenToTile(cam, t.clientX, t.clientY);
        const valid = canPlaceBuilding(state, inputState.placementMode, tx, ty);
        renderState.placementGhost = { defId: inputState.placementMode, tileX: tx, tileY: ty, valid };
      }
    }

    if (touches.length === 2) {
      // Pinch zoom
      const dist = getPinchDistance(touches[0], touches[1]);
      const scale = dist / initialPinchDist;
      cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, initialPinchZoom * scale));
      clampCamera(cam, state.mapWidth, state.mapHeight);
    }
  }, { passive: false });

  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    clearLongPress();
    const touches = e.touches;

    // All fingers released
    if (touches.length === 0) {
      const elapsed = performance.now() - touchStartTime;
      const changedTouch = e.changedTouches[0];

      if (!didTriggerLongPress && !inputState.touchCameraPanning) {
        if (touchHitEntity) {
          if (inputState.placementMode) {
            // Place building
            const { tx, ty } = screenToTile(cam, changedTouch.clientX, changedTouch.clientY);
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
            inputState.placementMode = null;
            renderState.placementGhost = null;
          } else if (inputState.isDragging) {
            // Box select
            boxSelect(state, cam, renderState, inputState);
          } else {
            // Tap select
            clickSelect(state, cam, changedTouch.clientX, changedTouch.clientY, false);
          }
        } else {
          // Tap on empty ground — if it was a quick tap with no pan, deselect
          const dx = changedTouch.clientX - tapStartX;
          const dy = changedTouch.clientY - tapStartY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= TAP_MOVE_THRESHOLD && elapsed < 300) {
            // Quick tap on empty ground with placement mode = place building
            if (inputState.placementMode) {
              const { tx, ty } = screenToTile(cam, changedTouch.clientX, changedTouch.clientY);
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
              inputState.placementMode = null;
              renderState.placementGhost = null;
            } else {
              deselectAll(state);
            }
          }
        }
      }

      // Two-finger tap (short duration) = right-click at midpoint
      if (e.changedTouches.length === 2 && elapsed < 400 && !inputState.touchCameraPanning) {
        const t0 = e.changedTouches[0];
        const t1 = e.changedTouches[1];
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        handleRightClick(state, cam, midX, midY, pushCommand);
      }

      // Reset
      inputState.mouseDown = false;
      inputState.isDragging = false;
      inputState.isTouchActive = false;
      inputState.touchCameraPanning = false;
      renderState.selectionBox = null;
      touchHitEntity = false;
    }
  }, { passive: false });

  canvas.addEventListener('touchcancel', (e) => {
    e.preventDefault();
    clearLongPress();
    inputState.mouseDown = false;
    inputState.isDragging = false;
    inputState.isTouchActive = false;
    inputState.touchCameraPanning = false;
    renderState.selectionBox = null;
  }, { passive: false });

  // Also handle minimap touch
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  if (minimapCanvas) {
    const handleMinimapTouch = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.touches[0] || e.changedTouches[0];
      const rect = minimapCanvas.getBoundingClientRect();
      const mx = t.clientX - rect.left;
      const my = t.clientY - rect.top;
      const tileX = Math.floor((mx / 176) * state.mapWidth);
      const tileY = Math.floor((my / 176) * state.mapHeight);
      centerCameraOn(cam, tileX, tileY);
      clampCamera(cam, state.mapWidth, state.mapHeight);
    };
    minimapCanvas.addEventListener('touchstart', handleMinimapTouch, { passive: false });
    minimapCanvas.addEventListener('touchmove', handleMinimapTouch, { passive: false });
  }
}

// ─── Mouse Input (Desktop) ────────────────────────────────────────────────────

/** Click select: find entity near the clicked tile position */
function clickSelect(state: GameState, cam: Camera, screenX: number, screenY: number, addToSelection: boolean): void {
  const { tx: clickTX, ty: clickTY } = screenToTile(cam, screenX, screenY);

  let closest: Entity | null = null;
  let closestDist = Infinity;

  for (const e of state.entities.values()) {
    if (e.team !== 'player') continue;

    if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
      // Check if click falls within building footprint
      if (clickTX >= e.tileX && clickTX < e.tileX + e.footprint.w &&
          clickTY >= e.tileY && clickTY < e.tileY + e.footprint.h) {
        closest = e;
        closestDist = 0;
      }
    } else {
      // Unit: check tile distance
      const etx = fpToTile(e.pos.x);
      const ety = fpToTile(e.pos.y);
      const d = (clickTX - etx) ** 2 + (clickTY - ety) ** 2;
      if (d <= 2 && d < closestDist) {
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

/** Box select: find entities whose screen positions fall within the selection rectangle */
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

  // Prefer units over buildings
  let foundUnits = false;
  for (const e of state.entities.values()) {
    if (e.team !== 'player' || e.type !== 'unit') continue;
    const etx = fromFP(e.pos.x);
    const ety = fromFP(e.pos.y);
    const tileX = fpToTile(e.pos.x);
    const tileY = fpToTile(e.pos.y);
    const elev = (tileX >= 0 && tileY >= 0 && tileX < state.mapWidth && tileY < state.mapHeight)
      ? state.elevation[tileY * state.mapWidth + tileX] : 1;
    const { sx, sy } = tileToScreen(cam, etx, ety, elev);
    if (sx >= x1 && sx <= x2 && sy >= y1 && sy <= y2) {
      e.selected = true;
      foundUnits = true;
    }
  }

  if (!foundUnits) {
    for (const e of state.entities.values()) {
      if (e.team !== 'player' || e.type !== 'building') continue;
      if (e.tileX === undefined || e.tileY === undefined || !e.footprint) continue;
      const elev = state.elevation[e.tileY * state.mapWidth + e.tileX];
      const { sx, sy } = tileToScreen(cam, e.tileX + e.footprint.w / 2, e.tileY + e.footprint.h / 2, elev);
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

  // Check if clicking on enemy entity (check nearby tiles)
  let clickedEnemy: Entity | null = null;
  for (const e of state.entities.values()) {
    if (e.team === 'player') continue;
    let etx: number, ety: number;
    if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined && e.footprint) {
      if (tx >= e.tileX && tx < e.tileX + e.footprint.w &&
          ty >= e.tileY && ty < e.tileY + e.footprint.h) {
        clickedEnemy = e;
        break;
      }
    } else {
      etx = fpToTile(e.pos.x);
      ety = fpToTile(e.pos.y);
      const d = (tx - etx) ** 2 + (ty - ety) ** 2;
      if (d <= 2) {
        clickedEnemy = e;
        break;
      }
    }
  }

  if (clickedEnemy) {
    pushCommand({
      type: 'attack',
      entityIds: selected.filter(e => e.type === 'unit' && e.attackDamage).map(e => e.id),
      targetId: clickedEnemy.id,
    });
    return;
  }

  // Check if clicking on ore field
  if (tx >= 0 && ty >= 0 && tx < state.mapWidth && ty < state.mapHeight) {
    const terrain = state.terrain[ty * state.mapWidth + tx];
    if (terrain === TerrainType.OreField) {
      const workers = selected.filter(e => e.isWorker);
      if (workers.length > 0) {
        pushCommand({
          type: 'harvest',
          entityIds: workers.map(e => e.id),
          targetPos: { x: tx, y: ty },
        });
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
      const selected = getSelectedEntities(state);
      inputState.controlGroups.set(group, selected.map(e => e.id));
      for (const ent of selected) {
        ent.controlGroup = group;
      }
    } else if (!inputState.placementMode) {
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
      'f': 'wall',        // F for fence/palisade
      'r': 'archeryRange',
      'e': 'stable',
      'g': 'siegeWorkshop',
      'k': 'blacksmith',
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
  // Skip edge scroll on touch devices (camera panning is handled by touch drag)
  if (inputState.isTouchActive) return;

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
