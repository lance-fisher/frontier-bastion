export interface Camera {
  x: number; // world position (top-left corner in pixels)
  y: number;
  zoom: number;
  viewWidth: number;
  viewHeight: number;
}

export const TILE_SIZE = 32; // base pixels per tile at zoom 1

export function createCamera(viewWidth: number, viewHeight: number): Camera {
  return { x: 0, y: 0, zoom: 1, viewWidth, viewHeight };
}

export function screenToWorld(cam: Camera, screenX: number, screenY: number): { wx: number; wy: number } {
  return {
    wx: cam.x + screenX / cam.zoom,
    wy: cam.y + screenY / cam.zoom,
  };
}

export function worldToScreen(cam: Camera, wx: number, wy: number): { sx: number; sy: number } {
  return {
    sx: (wx - cam.x) * cam.zoom,
    sy: (wy - cam.y) * cam.zoom,
  };
}

export function screenToTile(cam: Camera, screenX: number, screenY: number): { tx: number; ty: number } {
  const { wx, wy } = screenToWorld(cam, screenX, screenY);
  return {
    tx: Math.floor(wx / TILE_SIZE),
    ty: Math.floor(wy / TILE_SIZE),
  };
}

export function clampCamera(cam: Camera, mapWidth: number, mapHeight: number): void {
  const worldW = mapWidth * TILE_SIZE;
  const worldH = mapHeight * TILE_SIZE;
  const viewW = cam.viewWidth / cam.zoom;
  const viewH = cam.viewHeight / cam.zoom;

  cam.x = Math.max(0, Math.min(worldW - viewW, cam.x));
  cam.y = Math.max(0, Math.min(worldH - viewH, cam.y));
}

export function centerCameraOn(cam: Camera, tileX: number, tileY: number): void {
  cam.x = tileX * TILE_SIZE - (cam.viewWidth / cam.zoom) / 2;
  cam.y = tileY * TILE_SIZE - (cam.viewHeight / cam.zoom) / 2;
}
