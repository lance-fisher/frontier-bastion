/**
 * 2.5D Isometric camera system.
 * Uses diamond (staggered) isometric projection: tile width=64, height=32.
 * World coordinates remain in tile-space; the camera transforms to screen.
 */

export interface Camera {
  x: number; // world center X (in pixels, pre-projection)
  y: number; // world center Y
  zoom: number;
  viewWidth: number;
  viewHeight: number;
}

// Isometric tile dimensions at zoom 1
export const ISO_TILE_W = 64;
export const ISO_TILE_H = 32;
export const ELEVATION_OFFSET = 16; // pixels per elevation level

// Keep TILE_SIZE for sim-side compatibility (logical tile = 1 unit)
export const TILE_SIZE = 32;

export function createCamera(viewWidth: number, viewHeight: number): Camera {
  return { x: 0, y: 0, zoom: 1, viewWidth, viewHeight };
}

/**
 * Convert tile coordinates + elevation to screen pixel position.
 * Isometric diamond projection: screen_x = (tx - ty) * halfW, screen_y = (tx + ty) * halfH
 */
export function tileToScreen(
  cam: Camera, tx: number, ty: number, elevation = 0
): { sx: number; sy: number } {
  const halfW = ISO_TILE_W / 2;
  const halfH = ISO_TILE_H / 2;
  // World-space isometric position
  const wx = (tx - ty) * halfW;
  const wy = (tx + ty) * halfH - elevation * ELEVATION_OFFSET;
  // Apply camera offset and zoom
  return {
    sx: (wx - cam.x) * cam.zoom + cam.viewWidth / 2,
    sy: (wy - cam.y) * cam.zoom + cam.viewHeight / 2,
  };
}

/**
 * Convert screen pixel to tile coordinates (at elevation 0).
 * Inverse of the isometric projection.
 */
export function screenToTile(
  cam: Camera, screenX: number, screenY: number
): { tx: number; ty: number } {
  // Undo camera transform
  const wx = (screenX - cam.viewWidth / 2) / cam.zoom + cam.x;
  const wy = (screenY - cam.viewHeight / 2) / cam.zoom + cam.y;
  // Inverse isometric
  const halfW = ISO_TILE_W / 2;
  const halfH = ISO_TILE_H / 2;
  const tx = (wx / halfW + wy / halfH) / 2;
  const ty = (wy / halfH - wx / halfW) / 2;
  return { tx: Math.floor(tx), ty: Math.floor(ty) };
}

/**
 * Convert screen pixel to world coordinates (pre-projection pixel space).
 */
export function screenToWorld(
  cam: Camera, screenX: number, screenY: number
): { wx: number; wy: number } {
  return {
    wx: (screenX - cam.viewWidth / 2) / cam.zoom + cam.x,
    wy: (screenY - cam.viewHeight / 2) / cam.zoom + cam.y,
  };
}

/**
 * Convert world coordinates to screen pixel position.
 */
export function worldToScreen(
  cam: Camera, wx: number, wy: number
): { sx: number; sy: number } {
  return {
    sx: (wx - cam.x) * cam.zoom + cam.viewWidth / 2,
    sy: (wy - cam.y) * cam.zoom + cam.viewHeight / 2,
  };
}

export function clampCamera(cam: Camera, mapWidth: number, mapHeight: number): void {
  // In isometric space, the map extends differently
  const halfW = ISO_TILE_W / 2;
  const halfH = ISO_TILE_H / 2;
  const maxX = mapWidth * halfW;
  const maxY = (mapWidth + mapHeight) * halfH;
  const minX = -mapHeight * halfW;

  const viewW = cam.viewWidth / cam.zoom / 2;
  const viewH = cam.viewHeight / cam.zoom / 2;

  cam.x = Math.max(minX - viewW, Math.min(maxX + viewW, cam.x));
  cam.y = Math.max(-viewH, Math.min(maxY + viewH, cam.y));
}

export function centerCameraOn(cam: Camera, tileX: number, tileY: number): void {
  const halfW = ISO_TILE_W / 2;
  const halfH = ISO_TILE_H / 2;
  cam.x = (tileX - tileY) * halfW;
  cam.y = (tileX + tileY) * halfH;
}
