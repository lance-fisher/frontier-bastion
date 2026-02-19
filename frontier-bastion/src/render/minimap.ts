import { GameState } from '../sim/types';
import { Camera, ISO_TILE_W, ISO_TILE_H } from './camera';
import { TerrainType, TERRAIN_COLORS, ELEVATION_SHADE } from '../data/terrain';
import { fpToTile } from '../util/fixedpoint';

const MINIMAP_SIZE = 176;

/** Shade a hex color by brightness delta */
function shadeColor(hex: string, delta: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + delta));
  const b = Math.max(0, Math.min(255, (num & 0xff) + delta));
  return `rgb(${r},${g},${b})`;
}

export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cam: Camera,
): void {
  const { mapWidth, mapHeight, terrain, elevation, fog } = state;
  const tileW = MINIMAP_SIZE / mapWidth;
  const tileH = MINIMAP_SIZE / mapHeight;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

  // Draw terrain (top-down on minimap — no isometric transform, just a quick overview)
  for (let ty = 0; ty < mapHeight; ty++) {
    for (let tx = 0; tx < mapWidth; tx++) {
      const idx = ty * mapWidth + tx;
      const f = fog[idx];
      if (f === 0) continue;

      const t = terrain[idx] as TerrainType;
      const elev = elevation[idx];
      const shade = ELEVATION_SHADE[elev] || 0;

      ctx.fillStyle = shadeColor(TERRAIN_COLORS[t] || '#333', shade);
      if (f === 1) ctx.globalAlpha = 0.5;
      ctx.fillRect(tx * tileW, ty * tileH, tileW + 0.5, tileH + 0.5);
      ctx.globalAlpha = 1;
    }
  }

  // Draw entities as dots
  for (const e of state.entities.values()) {
    let tx: number, ty: number;
    if (e.type === 'building' && e.tileX !== undefined && e.tileY !== undefined) {
      tx = e.tileX;
      ty = e.tileY;
    } else {
      tx = fpToTile(e.pos.x);
      ty = fpToTile(e.pos.y);
    }

    if (tx < 0 || ty < 0 || tx >= mapWidth || ty >= mapHeight) continue;

    // Only show enemies in visible areas
    if (e.team === 'enemy' && fog[ty * mapWidth + tx] !== 2) continue;

    if (e.team === 'player') {
      ctx.fillStyle = e.type === 'building' ? '#4af' : '#4f4';
    } else {
      ctx.fillStyle = '#f44';
    }

    const size = e.type === 'building' ? Math.max(tileW * (e.footprint?.w || 1), 2) : 2;
    ctx.fillRect(tx * tileW, ty * tileH, size, size);
  }

  // Draw camera viewport (approximate — in isometric the viewport is a diamond,
  // but for minimap clarity we draw it as a rect centered on the camera world position)
  const halfW = ISO_TILE_W / 2;
  const halfH = ISO_TILE_H / 2;

  // Convert camera isometric world coords back to approximate tile coords
  // Camera x,y are in pre-projection pixel space: wx = (tx - ty) * halfW, wy = (tx + ty) * halfH
  // Inverse: tx = (wx/halfW + wy/halfH) / 2, ty = (wy/halfH - wx/halfW) / 2
  const camTX = (cam.x / halfW + cam.y / halfH) / 2;
  const camTY = (cam.y / halfH - cam.x / halfW) / 2;

  const viewTilesW = (cam.viewWidth / cam.zoom) / halfW * 0.5;
  const viewTilesH = (cam.viewHeight / cam.zoom) / halfH * 0.5;

  const vpX = (camTX - viewTilesW / 2) * tileW;
  const vpY = (camTY - viewTilesH / 2) * tileH;
  const vpW = viewTilesW * tileW;
  const vpH = viewTilesH * tileH;

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vpX, vpY, vpW, vpH);
}
