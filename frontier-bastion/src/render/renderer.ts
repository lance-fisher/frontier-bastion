/**
 * Isometric 2.5D renderer for Crown and Conquest.
 * Draws diamond tiles, elevation, entities, fog, selection, and effects.
 * Uses Canvas 2D. Read-only access to GameState.
 */

import { GameState, Entity } from '../sim/types';
import { Camera, tileToScreen, screenToTile, ISO_TILE_W, ISO_TILE_H, ELEVATION_OFFSET } from './camera';
import { TerrainType, TERRAIN_COLORS, ELEVATION_SHADE } from '../data/terrain';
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
  drawEntitiesSorted(ctx, state, cam);
  drawFog(ctx, state, cam);
  drawSelectionBox(ctx, renderState);
  drawPlacementGhost(ctx, state, renderState, cam);
  drawHealthBars(ctx, state, cam);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Adjust a hex color by a brightness delta (-255 to +255) */
function shadeColor(hex: string, delta: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + delta));
  const b = Math.max(0, Math.min(255, (num & 0xff) + delta));
  return `rgb(${r},${g},${b})`;
}

/** Draw a diamond (isometric tile) path at screen position */
function diamondPath(ctx: CanvasRenderingContext2D, sx: number, sy: number, zoom: number) {
  const hw = (ISO_TILE_W / 2) * zoom;
  const hh = (ISO_TILE_H / 2) * zoom;
  ctx.beginPath();
  ctx.moveTo(sx, sy - hh);      // top
  ctx.lineTo(sx + hw, sy);      // right
  ctx.lineTo(sx, sy + hh);      // bottom
  ctx.lineTo(sx - hw, sy);      // left
  ctx.closePath();
}

/** Get tile bounds visible on screen (rough, over-inclusive) */
function getVisibleTileRange(cam: Camera, mapWidth: number, mapHeight: number) {
  // Sample the 4 corners of the screen to find tile range
  const corners = [
    screenToTile(cam, 0, 0),
    screenToTile(cam, cam.viewWidth, 0),
    screenToTile(cam, 0, cam.viewHeight),
    screenToTile(cam, cam.viewWidth, cam.viewHeight),
  ];
  let minTX = mapWidth, maxTX = 0, minTY = mapHeight, maxTY = 0;
  for (const c of corners) {
    minTX = Math.min(minTX, c.tx);
    maxTX = Math.max(maxTX, c.tx);
    minTY = Math.min(minTY, c.ty);
    maxTY = Math.max(maxTY, c.ty);
  }
  // Add generous margin for elevation offsets and large buildings
  const margin = 6;
  return {
    startTX: Math.max(0, minTX - margin),
    endTX: Math.min(mapWidth, maxTX + margin + 1),
    startTY: Math.max(0, minTY - margin),
    endTY: Math.min(mapHeight, maxTY + margin + 1),
  };
}

// ─── Terrain ──────────────────────────────────────────────────────────────────

function drawTerrain(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  const { mapWidth, mapHeight, terrain, elevation } = state;
  const { startTX, endTX, startTY, endTY } = getVisibleTileRange(cam, mapWidth, mapHeight);

  for (let ty = startTY; ty < endTY; ty++) {
    for (let tx = startTX; tx < endTX; tx++) {
      const idx = ty * mapWidth + tx;
      const t = terrain[idx] as TerrainType;
      const elev = elevation[idx];

      const { sx, sy } = tileToScreen(cam, tx, ty, elev);
      const baseColor = TERRAIN_COLORS[t] || '#333';
      const shade = ELEVATION_SHADE[elev] || 0;

      ctx.fillStyle = shadeColor(baseColor, shade);
      diamondPath(ctx, sx, sy, cam.zoom);
      ctx.fill();

      // Subtle grid line
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 0.5;
      ctx.stroke();

      // Draw elevation cliff edges (darker border on high tiles)
      if (elev >= 2) {
        const sideH = ELEVATION_OFFSET * (elev - 1) * cam.zoom;
        if (sideH > 0) {
          const hw = (ISO_TILE_W / 2) * cam.zoom;
          const hh = (ISO_TILE_H / 2) * cam.zoom;
          // Draw a small "cliff face" below the diamond
          ctx.fillStyle = shadeColor(baseColor, shade - 40);
          ctx.beginPath();
          ctx.moveTo(sx, sy + hh);           // bottom of diamond
          ctx.lineTo(sx + hw, sy);           // right of diamond
          ctx.lineTo(sx + hw, sy + sideH);   // right side bottom
          ctx.lineTo(sx, sy + hh + sideH);   // bottom side
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }
}

// ─── Ore Nodes ────────────────────────────────────────────────────────────────

function drawOreNodes(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  for (const node of state.oreNodes) {
    if (node.remaining <= 0) continue;
    const elev = state.elevation[node.tileY * state.mapWidth + node.tileX];
    const { sx, sy } = tileToScreen(cam, node.tileX, node.tileY, elev);

    const ratio = node.remaining / node.maxAmount;
    const r = (ISO_TILE_H / 2) * cam.zoom * (0.3 + ratio * 0.4);

    // Ore glow
    ctx.fillStyle = `rgba(255, 170, 0, ${0.2 + ratio * 0.3})`;
    diamondPath(ctx, sx, sy, cam.zoom);
    ctx.fill();

    // Ore crystal icon
    ctx.fillStyle = '#fa0';
    ctx.beginPath();
    ctx.moveTo(sx, sy - r);
    ctx.lineTo(sx + r * 0.7, sy);
    ctx.lineTo(sx, sy + r);
    ctx.lineTo(sx - r * 0.7, sy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c80';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// ─── Entities (depth-sorted) ─────────────────────────────────────────────────

function drawEntitiesSorted(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  // Collect all entities with their screen Y for depth sorting
  const drawList: { entity: Entity; sy: number }[] = [];

  for (const e of state.entities.values()) {
    if (e.type === 'building') {
      if (!isBuildingVisible(state, e)) continue;
      const elev = e.tileX !== undefined && e.tileY !== undefined
        ? state.elevation[e.tileY! * state.mapWidth + e.tileX!] : 1;
      const { sy } = tileToScreen(cam, e.tileX || 0, e.tileY || 0, elev);
      drawList.push({ entity: e, sy });
    } else {
      const tx = fpToTile(e.pos.x);
      const ty = fpToTile(e.pos.y);
      if (e.team === 'enemy') {
        if (tx >= 0 && ty >= 0 && tx < state.mapWidth && ty < state.mapHeight) {
          if (state.fog[ty * state.mapWidth + tx] !== 2) continue;
        }
      }
      const elev = (tx >= 0 && ty >= 0 && tx < state.mapWidth && ty < state.mapHeight)
        ? state.elevation[ty * state.mapWidth + tx] : 1;
      const unitTX = fromFP(e.pos.x);
      const unitTY = fromFP(e.pos.y);
      const { sy } = tileToScreen(cam, unitTX, unitTY, elev);
      drawList.push({ entity: e, sy });
    }
  }

  // Sort by screen Y (painter's algorithm)
  drawList.sort((a, b) => a.sy - b.sy);

  for (const { entity: e } of drawList) {
    if (e.type === 'building') {
      drawBuilding(ctx, state, cam, e);
    } else {
      drawUnit(ctx, state, cam, e);
    }
  }
}

function drawBuilding(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera, e: Entity): void {
  if (e.tileX === undefined || e.tileY === undefined || !e.footprint) return;

  const elev = state.elevation[e.tileY * state.mapWidth + e.tileX];
  const { sx, sy } = tileToScreen(cam, e.tileX + e.footprint.w / 2, e.tileY + e.footprint.h / 2, elev);

  // Building dimensions in screen space
  const bw = e.footprint.w * (ISO_TILE_W / 2) * cam.zoom;
  const bh = e.footprint.h * (ISO_TILE_H / 2) * cam.zoom;
  const buildH = Math.max(bh, 20 * cam.zoom); // minimum visual height

  const color = getBuildingColor(e);

  if (e.isConstructing) {
    ctx.globalAlpha = 0.5 + 0.5 * ((e.constructionProgress || 0) / (e.constructionTotal || 1));
  }

  // Building body — simple isometric box shape
  // Front face
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx - bw * 0.5, sy);
  ctx.lineTo(sx, sy + bh * 0.5);
  ctx.lineTo(sx, sy + bh * 0.5 - buildH);
  ctx.lineTo(sx - bw * 0.5, sy - buildH);
  ctx.closePath();
  ctx.fill();

  // Side face (darker)
  ctx.fillStyle = shadeColor(color, -30);
  ctx.beginPath();
  ctx.moveTo(sx, sy + bh * 0.5);
  ctx.lineTo(sx + bw * 0.5, sy);
  ctx.lineTo(sx + bw * 0.5, sy - buildH);
  ctx.lineTo(sx, sy + bh * 0.5 - buildH);
  ctx.closePath();
  ctx.fill();

  // Roof (lighter)
  ctx.fillStyle = shadeColor(color, 20);
  ctx.beginPath();
  ctx.moveTo(sx, sy - buildH - bh * 0.3);
  ctx.lineTo(sx - bw * 0.5, sy - buildH);
  ctx.lineTo(sx, sy + bh * 0.5 - buildH);
  ctx.lineTo(sx + bw * 0.5, sy - buildH);
  ctx.closePath();
  ctx.fill();

  // Border
  ctx.strokeStyle = e.team === 'player' ? '#4a8' : '#a44';
  ctx.lineWidth = e.selected ? 3 : 1.5;
  ctx.strokeRect(sx - bw * 0.5, sy - buildH, bw, buildH + bh * 0.5);

  ctx.globalAlpha = 1;

  // Building label
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.max(9, 11 * cam.zoom)}px monospace`;
  ctx.textAlign = 'center';
  const label = getBuildingLabel(e.defId);
  ctx.fillText(label, sx, sy - buildH * 0.3);

  // Construction progress bar
  if (e.isConstructing && e.constructionTotal) {
    const barW = bw;
    const barH = 4 * cam.zoom;
    const barX = sx - bw * 0.5;
    const barY = sy + bh * 0.5 + 4;
    ctx.fillStyle = '#333';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#0af';
    ctx.fillRect(barX, barY, barW * ((e.constructionProgress || 0) / e.constructionTotal), barH);
  }

  // Turret range indicator when selected
  if (e.selected && e.isTurret && e.attackRange) {
    const rangePx = fromFP(e.attackRange) * (ISO_TILE_W / 2) * cam.zoom;
    ctx.strokeStyle = 'rgba(255, 100, 100, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(sx, sy - buildH * 0.5, rangePx, rangePx * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera, e: Entity): void {
  const unitTX = fromFP(e.pos.x);
  const unitTY = fromFP(e.pos.y);
  const tileX = fpToTile(e.pos.x);
  const tileY = fpToTile(e.pos.y);
  const elev = (tileX >= 0 && tileY >= 0 && tileX < state.mapWidth && tileY < state.mapHeight)
    ? state.elevation[tileY * state.mapWidth + tileX] : 1;

  const { sx, sy } = tileToScreen(cam, unitTX, unitTY, elev);
  const size = (e.isWorker ? 8 : 10) * cam.zoom;

  // Selection circle (isometric ellipse at ground level)
  if (e.selected) {
    ctx.strokeStyle = '#4f4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * cam.zoom, (size + 4) * cam.zoom, (size + 4) * cam.zoom * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Unit body
  if (e.isWorker) {
    // Peasant: small rectangle
    ctx.fillStyle = e.team === 'player' ? '#5a5' : '#a55';
    ctx.fillRect(sx - size / 2, sy - size, size, size);

    // Carry indicator
    if (e.harvestCarrying && e.harvestCarrying > 0) {
      ctx.fillStyle = '#fa0';
      const carrySize = size * 0.4;
      ctx.fillRect(sx - carrySize / 2, sy - size - carrySize - 2, carrySize, carrySize);
    }
  } else {
    // Combat unit: colored circle with shield/weapon indicator
    const unitColors: Record<string, string> = {
      footman: '#4466bb',
      archer: '#44aa66',
      knight: '#8844cc',
      catapult: '#886644',
      raider: '#cc4444',
      heavy: '#cc6622',
      enemyArcher: '#cc8844',
    };
    ctx.fillStyle = unitColors[e.defId] || (e.team === 'player' ? '#48f' : '#f44');
    ctx.beginPath();
    ctx.arc(sx, sy - size * 0.3, size / 2, 0, Math.PI * 2);
    ctx.fill();

    // Team border ring
    ctx.strokeStyle = e.team === 'player' ? '#6af' : '#f66';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Unit type indicator
    ctx.fillStyle = '#fff';
    ctx.font = `${Math.max(7, 9 * cam.zoom)}px monospace`;
    ctx.textAlign = 'center';
    const icons: Record<string, string> = {
      footman: 'F', archer: 'A', knight: 'K', catapult: 'C',
      raider: 'R', heavy: 'H', enemyArcher: 'B',
    };
    ctx.fillText(icons[e.defId] || '?', sx, sy - size * 0.1);
  }
}

// ─── Fog of War ───────────────────────────────────────────────────────────────

function drawFog(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  const { mapWidth, mapHeight, fog, elevation } = state;
  const { startTX, endTX, startTY, endTY } = getVisibleTileRange(cam, mapWidth, mapHeight);

  for (let ty = startTY; ty < endTY; ty++) {
    for (let tx = startTX; tx < endTX; tx++) {
      const idx = ty * mapWidth + tx;
      const f = fog[idx];
      if (f === 2) continue; // fully visible

      const elev = elevation[idx];
      const { sx, sy } = tileToScreen(cam, tx, ty, elev);

      ctx.fillStyle = f === 0 ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.45)';
      diamondPath(ctx, sx, sy, cam.zoom);
      ctx.fill();
    }
  }
}

// ─── Selection Box ────────────────────────────────────────────────────────────

function drawSelectionBox(
  ctx: CanvasRenderingContext2D,
  renderState: RenderState,
): void {
  const box = renderState.selectionBox;
  if (!box) return;

  const x = Math.min(box.x1, box.x2);
  const y = Math.min(box.y1, box.y2);
  const w = Math.abs(box.x2 - box.x1);
  const h = Math.abs(box.y2 - box.y1);

  ctx.strokeStyle = '#4f4';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = 'rgba(0, 255, 100, 0.1)';
  ctx.fillRect(x, y, w, h);
}

// ─── Placement Ghost ──────────────────────────────────────────────────────────

function drawPlacementGhost(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  renderState: RenderState,
  cam: Camera,
): void {
  const ghost = renderState.placementGhost;
  if (!ghost) return;

  const def = BUILDING_DEFS[ghost.defId];
  if (!def) return;

  // Draw each footprint tile as a diamond
  for (let dy = 0; dy < def.height; dy++) {
    for (let dx = 0; dx < def.width; dx++) {
      const gtx = ghost.tileX + dx;
      const gty = ghost.tileY + dy;
      const elev = (gtx >= 0 && gty >= 0 && gtx < state.mapWidth && gty < state.mapHeight)
        ? state.elevation[gty * state.mapWidth + gtx] : 1;
      const { sx, sy } = tileToScreen(cam, gtx, gty, elev);

      ctx.fillStyle = ghost.valid ? 'rgba(0, 255, 100, 0.3)' : 'rgba(255, 0, 0, 0.3)';
      diamondPath(ctx, sx, sy, cam.zoom);
      ctx.fill();

      ctx.strokeStyle = ghost.valid ? '#0f0' : '#f00';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Label
  const centerTX = ghost.tileX + def.width / 2;
  const centerTY = ghost.tileY + def.height / 2;
  const elev = (ghost.tileX >= 0 && ghost.tileY >= 0 && ghost.tileX < state.mapWidth && ghost.tileY < state.mapHeight)
    ? state.elevation[ghost.tileY * state.mapWidth + ghost.tileX] : 1;
  const { sx, sy } = tileToScreen(cam, centerTX, centerTY, elev);
  ctx.fillStyle = '#fff';
  ctx.font = `${12 * cam.zoom}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(def.displayName, sx, sy - 10 * cam.zoom);
}

// ─── Health Bars ──────────────────────────────────────────────────────────────

function drawHealthBars(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera): void {
  for (const e of state.entities.values()) {
    if (e.hp >= e.maxHp) continue;

    let sx: number, sy: number;
    if (e.type === 'building') {
      if (e.tileX === undefined || e.tileY === undefined || !e.footprint) continue;
      if (!isBuildingVisible(state, e)) continue;
      const elev = state.elevation[e.tileY * state.mapWidth + e.tileX];
      const ws = tileToScreen(cam, e.tileX + e.footprint.w / 2, e.tileY + e.footprint.h / 2, elev);
      sx = ws.sx;
      sy = ws.sy - 30 * cam.zoom;
    } else {
      const tx = fpToTile(e.pos.x);
      const ty = fpToTile(e.pos.y);
      if (e.team === 'enemy' && state.fog[ty * state.mapWidth + tx] !== 2) continue;
      const unitTX = fromFP(e.pos.x);
      const unitTY = fromFP(e.pos.y);
      const elev = (tx >= 0 && ty >= 0 && tx < state.mapWidth && ty < state.mapHeight)
        ? state.elevation[ty * state.mapWidth + tx] : 1;
      const ws = tileToScreen(cam, unitTX, unitTY, elev);
      sx = ws.sx;
      sy = ws.sy - 18 * cam.zoom;
    }

    const barW = 20 * cam.zoom;
    const barH = 3 * cam.zoom;
    const ratio = Math.max(0, e.hp / e.maxHp);

    ctx.fillStyle = '#300';
    ctx.fillRect(sx - barW / 2, sy, barW, barH);
    ctx.fillStyle = ratio > 0.5 ? '#0a0' : ratio > 0.25 ? '#aa0' : '#a00';
    ctx.fillRect(sx - barW / 2, sy, barW * ratio, barH);
  }
}

// ─── Utility ──────────────────────────────────────────────────────────────────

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
  if (e.isWall) return '#8b7355';
  if (e.isTurret) return e.team === 'player' ? '#5a6a4a' : '#6a4a4a';
  if (e.isHQ) return e.team === 'player' ? '#4a6a8a' : '#8a5a3a';
  if (e.isDepot) return '#6a6a3a';
  if (e.defId === 'powerplant') return '#5a5a3a';
  if (e.defId === 'barracks') return '#5a4a3a';
  if (e.defId === 'archeryRange') return '#3a5a3a';
  if (e.defId === 'stable') return '#5a3a2a';
  if (e.defId === 'siegeWorkshop') return '#4a4a4a';
  if (e.defId === 'blacksmith') return '#5a5a5a';
  return '#555';
}

function getBuildingLabel(defId: string): string {
  const labels: Record<string, string> = {
    hq: 'KEEP',
    depot: 'ORE',
    powerplant: 'MILL',
    barracks: 'BAR',
    archeryRange: 'ARC',
    stable: 'STB',
    siegeWorkshop: 'SIG',
    blacksmith: 'BLK',
    turret: 'TWR',
    wall: '',
  };
  return labels[defId] || defId.slice(0, 3).toUpperCase();
}
