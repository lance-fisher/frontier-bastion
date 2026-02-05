/**
 * Main game renderer. Draws the map, entities, fog, selection, and effects.
 * Uses Canvas 2D. Read-only access to GameState.
 */

import { GameState, Entity } from '../sim/types';
import { Camera, TILE_SIZE, worldToScreen } from './camera';
import { TerrainType, TERRAIN_COLORS } from '../data/terrain';
import { BUILDING_DEFS } from '../data/buildings';
import { fromFP, fpToTile } from '../util/fixedpoint';

export interface RenderState {
  selectionBox: { x1: number; y1: number; x2: number; y2: number } | null;
  placementGhost: { defId: string; tileX: number; tileY: number; valid: boolean } | null;
  attackFlashes: { x: number; y: number; tick: number }[];
}

export function createRenderState(): RenderState {
  return { selectionBox: null, placementGhost: null, attackFlashes: [] };
}

export function render(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cam: Camera,
  renderState: RenderState,
): void {
  const { viewWidth, viewHeight } = cam;
  ctx.clearRect(0, 0, viewWidth, viewHeight);

  drawTerrain(ctx, state, cam);
  drawOreNodes(ctx, state, cam);
  drawBuildings(ctx, state, cam);
  drawUnits(ctx, state, cam);
  drawFog(ctx, state, cam);
  drawSelectionBox(ctx, renderState, cam);
  drawPlacementGhost(ctx, state, renderState, cam);
  drawHealthBars(ctx, state, cam);
}

function drawTerrain(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  const { mapWidth, mapHeight, terrain } = state;
  const startTX = Math.max(0, Math.floor(cam.x / TILE_SIZE));
  const startTY = Math.max(0, Math.floor(cam.y / TILE_SIZE));
  const endTX = Math.min(mapWidth, Math.ceil((cam.x + cam.viewWidth / cam.zoom) / TILE_SIZE) + 1);
  const endTY = Math.min(mapHeight, Math.ceil((cam.y + cam.viewHeight / cam.zoom) / TILE_SIZE) + 1);

  for (let ty = startTY; ty < endTY; ty++) {
    for (let tx = startTX; tx < endTX; tx++) {
      const t = terrain[ty * mapWidth + tx] as TerrainType;
      const { sx, sy } = worldToScreen(cam, tx * TILE_SIZE, ty * TILE_SIZE);
      const size = TILE_SIZE * cam.zoom;

      ctx.fillStyle = TERRAIN_COLORS[t] || '#333';
      ctx.fillRect(sx, sy, size + 1, size + 1); // +1 to avoid gaps

      // Grid lines (subtle)
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(sx, sy, size, size);
    }
  }
}

function drawOreNodes(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  for (const node of state.oreNodes) {
    if (node.remaining <= 0) continue;
    const { sx, sy } = worldToScreen(cam, node.tileX * TILE_SIZE, node.tileY * TILE_SIZE);
    const size = TILE_SIZE * cam.zoom;

    // Draw ore amount indicator
    const ratio = node.remaining / node.maxAmount;
    ctx.fillStyle = `rgba(255, 170, 0, ${0.3 + ratio * 0.5})`;
    ctx.fillRect(sx - size, sy - size, size * 3, size * 3);

    // Ore icon (diamond shape)
    const cx = sx + size * 0.5;
    const cy = sy + size * 0.5;
    const r = size * 0.3;
    ctx.fillStyle = '#fa0';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c80';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawBuildings(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  for (const e of state.entities.values()) {
    if (e.type !== 'building') continue;
    if (e.tileX === undefined || e.tileY === undefined || !e.footprint) continue;

    // Check fog - only draw if any tile is visible
    const visible = isBuildingVisible(state, e);
    if (!visible) continue;

    const { sx, sy } = worldToScreen(cam, e.tileX * TILE_SIZE, e.tileY * TILE_SIZE);
    const w = e.footprint.w * TILE_SIZE * cam.zoom;
    const h = e.footprint.h * TILE_SIZE * cam.zoom;

    // Building body
    const color = getBuildingColor(e);
    ctx.fillStyle = color;

    if (e.isConstructing) {
      ctx.globalAlpha = 0.5 + 0.5 * ((e.constructionProgress || 0) / (e.constructionTotal || 1));
    }

    ctx.fillRect(sx + 2, sy + 2, w - 4, h - 4);

    // Border
    ctx.strokeStyle = e.team === 'player' ? '#0f0' : '#f00';
    ctx.lineWidth = e.selected ? 3 : 1.5;
    ctx.strokeRect(sx + 2, sy + 2, w - 4, h - 4);

    ctx.globalAlpha = 1;

    // Building label
    ctx.fillStyle = '#fff';
    ctx.font = `${Math.max(9, 11 * cam.zoom)}px monospace`;
    ctx.textAlign = 'center';
    const label = getBuildingLabel(e.defId);
    ctx.fillText(label, sx + w / 2, sy + h / 2 + 4);

    // Construction progress bar
    if (e.isConstructing && e.constructionTotal) {
      const barW = w - 8;
      const barH = 4 * cam.zoom;
      const barX = sx + 4;
      const barY = sy + h - 8;
      ctx.fillStyle = '#333';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = '#0af';
      ctx.fillRect(barX, barY, barW * ((e.constructionProgress || 0) / e.constructionTotal), barH);
    }

    // Turret range indicator when selected
    if (e.selected && e.isTurret && e.attackRange) {
      const centerSX = sx + w / 2;
      const centerSY = sy + h / 2;
      const rangePx = fromFP(e.attackRange) * TILE_SIZE * cam.zoom;
      ctx.strokeStyle = 'rgba(255, 100, 100, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(centerSX, centerSY, rangePx, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function isBuildingVisible(state: GameState, e: Entity): boolean {
  if (!e.footprint || e.tileX === undefined || e.tileY === undefined) return true;
  for (let dy = 0; dy < e.footprint.h; dy++) {
    for (let dx = 0; dx < e.footprint.w; dx++) {
      const idx = (e.tileY + dy) * state.mapWidth + (e.tileX + dx);
      if (state.fog[idx] >= 1) return true;
    }
  }
  return false;
}

function getBuildingColor(e: Entity): string {
  if (e.isWall) return '#666';
  if (e.isTurret) return e.team === 'player' ? '#446' : '#644';
  if (e.isHQ) return e.team === 'player' ? '#357' : '#753';
  if (e.isDepot) return '#553';
  if (e.defId === 'powerplant') return '#335';
  if (e.defId === 'barracks') return '#453';
  return '#444';
}

function getBuildingLabel(defId: string): string {
  const labels: Record<string, string> = {
    hq: 'HQ',
    depot: 'DEP',
    powerplant: 'PWR',
    barracks: 'BAR',
    turret: 'TUR',
    wall: '',
  };
  return labels[defId] || defId.slice(0, 3).toUpperCase();
}

function drawUnits(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  for (const e of state.entities.values()) {
    if (e.type !== 'unit') continue;

    // Check fog
    const tx = fpToTile(e.pos.x);
    const ty = fpToTile(e.pos.y);
    if (e.team === 'enemy') {
      if (tx >= 0 && ty >= 0 && tx < state.mapWidth && ty < state.mapHeight) {
        if (state.fog[ty * state.mapWidth + tx] !== 2) continue; // only show in visible
      }
    }

    const wx = fromFP(e.pos.x) * TILE_SIZE;
    const wy = fromFP(e.pos.y) * TILE_SIZE;
    const { sx, sy } = worldToScreen(cam, wx, wy);
    const size = (e.isWorker ? 8 : 10) * cam.zoom;

    // Selection circle
    if (e.selected) {
      ctx.strokeStyle = '#0f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, size + 3 * cam.zoom, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Unit body
    if (e.isWorker) {
      // Worker: square
      ctx.fillStyle = e.team === 'player' ? '#4a4' : '#a44';
      ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
      // Carry indicator
      if (e.harvestCarrying && e.harvestCarrying > 0) {
        ctx.fillStyle = '#fa0';
        const carrySize = size * 0.4;
        ctx.fillRect(sx - carrySize / 2, sy - size / 2 - carrySize - 1, carrySize, carrySize);
      }
    } else {
      // Combat unit: circle
      ctx.fillStyle = e.team === 'player' ? '#48f' : '#f44';
      ctx.beginPath();
      ctx.arc(sx, sy, size / 2, 0, Math.PI * 2);
      ctx.fill();

      // Team border
      ctx.strokeStyle = e.team === 'player' ? '#6af' : '#f66';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawFog(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  const { mapWidth, mapHeight, fog } = state;
  const startTX = Math.max(0, Math.floor(cam.x / TILE_SIZE));
  const startTY = Math.max(0, Math.floor(cam.y / TILE_SIZE));
  const endTX = Math.min(mapWidth, Math.ceil((cam.x + cam.viewWidth / cam.zoom) / TILE_SIZE) + 1);
  const endTY = Math.min(mapHeight, Math.ceil((cam.y + cam.viewHeight / cam.zoom) / TILE_SIZE) + 1);

  for (let ty = startTY; ty < endTY; ty++) {
    for (let tx = startTX; tx < endTX; tx++) {
      const f = fog[ty * mapWidth + tx];
      if (f === 2) continue; // fully visible
      const { sx, sy } = worldToScreen(cam, tx * TILE_SIZE, ty * TILE_SIZE);
      const size = TILE_SIZE * cam.zoom;

      if (f === 0) {
        // Shroud (never explored)
        ctx.fillStyle = 'rgba(0,0,0,0.9)';
      } else {
        // Explored but not currently visible
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
      }
      ctx.fillRect(sx, sy, size + 1, size + 1);
    }
  }
}

function drawSelectionBox(
  ctx: CanvasRenderingContext2D,
  renderState: RenderState,
  _cam: Camera,
): void {
  const box = renderState.selectionBox;
  if (!box) return;

  const x = Math.min(box.x1, box.x2);
  const y = Math.min(box.y1, box.y2);
  const w = Math.abs(box.x2 - box.x1);
  const h = Math.abs(box.y2 - box.y1);

  ctx.strokeStyle = '#0f0';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = 'rgba(0, 255, 0, 0.1)';
  ctx.fillRect(x, y, w, h);
}

function drawPlacementGhost(
  ctx: CanvasRenderingContext2D,
  _state: GameState,
  renderState: RenderState,
  cam: Camera,
): void {
  const ghost = renderState.placementGhost;
  if (!ghost) return;

  const def = BUILDING_DEFS[ghost.defId];
  if (!def) return;

  const { sx, sy } = worldToScreen(cam, ghost.tileX * TILE_SIZE, ghost.tileY * TILE_SIZE);
  const w = def.width * TILE_SIZE * cam.zoom;
  const h = def.height * TILE_SIZE * cam.zoom;

  ctx.fillStyle = ghost.valid ? 'rgba(0, 255, 0, 0.3)' : 'rgba(255, 0, 0, 0.3)';
  ctx.fillRect(sx, sy, w, h);
  ctx.strokeStyle = ghost.valid ? '#0f0' : '#f00';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx, sy, w, h);

  // Label
  ctx.fillStyle = '#fff';
  ctx.font = `${12 * cam.zoom}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(def.displayName, sx + w / 2, sy + h / 2 + 4);
}

function drawHealthBars(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  for (const e of state.entities.values()) {
    if (e.hp >= e.maxHp) continue;

    let sx: number, sy: number;
    if (e.type === 'building') {
      if (e.tileX === undefined || e.tileY === undefined || !e.footprint) continue;
      if (!isBuildingVisible(state, e)) continue;
      const ws = worldToScreen(cam, e.tileX * TILE_SIZE, e.tileY * TILE_SIZE);
      sx = ws.sx;
      sy = ws.sy - 6;
    } else {
      const tx = fpToTile(e.pos.x);
      const ty = fpToTile(e.pos.y);
      if (e.team === 'enemy' && state.fog[ty * state.mapWidth + tx] !== 2) continue;
      const wx = fromFP(e.pos.x) * TILE_SIZE;
      const wy = fromFP(e.pos.y) * TILE_SIZE;
      const ws = worldToScreen(cam, wx, wy);
      sx = ws.sx - 10 * cam.zoom;
      sy = ws.sy - 14 * cam.zoom;
    }

    const barW = (e.type === 'building' && e.footprint ? e.footprint.w * TILE_SIZE : 20) * cam.zoom;
    const barH = 3 * cam.zoom;
    const ratio = Math.max(0, e.hp / e.maxHp);

    ctx.fillStyle = '#300';
    ctx.fillRect(sx, sy, barW, barH);
    ctx.fillStyle = ratio > 0.5 ? '#0a0' : ratio > 0.25 ? '#aa0' : '#a00';
    ctx.fillRect(sx, sy, barW * ratio, barH);
  }
}
