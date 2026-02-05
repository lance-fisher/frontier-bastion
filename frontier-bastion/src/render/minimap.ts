import { GameState } from '../sim/types';
import { Camera, TILE_SIZE } from './camera';
import { TerrainType, TERRAIN_COLORS } from '../data/terrain';
import { fpToTile } from '../util/fixedpoint';

const MINIMAP_SIZE = 176;

export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cam: Camera,
): void {
  const { mapWidth, mapHeight, terrain, fog } = state;
  const tileW = MINIMAP_SIZE / mapWidth;
  const tileH = MINIMAP_SIZE / mapHeight;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

  // Draw terrain
  for (let ty = 0; ty < mapHeight; ty++) {
    for (let tx = 0; tx < mapWidth; tx++) {
      const idx = ty * mapWidth + tx;
      const f = fog[idx];
      if (f === 0) continue; // shroud

      const t = terrain[idx] as TerrainType;
      ctx.fillStyle = TERRAIN_COLORS[t] || '#333';
      if (f === 1) ctx.globalAlpha = 0.5; // explored but not visible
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

    // Only show enemies in visible areas
    if (e.team === 'enemy' && fog[ty * mapWidth + tx] !== 2) continue;

    if (e.team === 'player') {
      ctx.fillStyle = e.type === 'building' ? '#0f0' : '#4f4';
    } else {
      ctx.fillStyle = '#f44';
    }

    const size = e.type === 'building' ? Math.max(tileW * (e.footprint?.w || 1), 2) : 2;
    ctx.fillRect(tx * tileW, ty * tileH, size, size);
  }

  // Draw camera viewport
  const vpX = (cam.x / (mapWidth * TILE_SIZE)) * MINIMAP_SIZE;
  const vpY = (cam.y / (mapHeight * TILE_SIZE)) * MINIMAP_SIZE;
  const vpW = ((cam.viewWidth / cam.zoom) / (mapWidth * TILE_SIZE)) * MINIMAP_SIZE;
  const vpH = ((cam.viewHeight / cam.zoom) / (mapHeight * TILE_SIZE)) * MINIMAP_SIZE;

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vpX, vpY, vpW, vpH);
}
