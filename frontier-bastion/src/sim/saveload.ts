/**
 * Save/Load: serialize GameState to/from JSON.
 * Handles Map and Set conversion.
 */

import { GameState, Entity, OreNode, WaveState, PlayerResources } from './types';

interface SerializedState {
  tick: number;
  rngState: number;
  mapWidth: number;
  mapHeight: number;
  terrain: number[];
  entities: [number, Entity][];
  nextEntityId: number;
  oreNodes: OreNode[];
  resources: PlayerResources;
  upgrades: { researched: string[]; inProgress: { id: string; progress: number; total: number } | null };
  fog: number[];
  waveState: WaveState;
  gameOver: boolean;
  gameWon: boolean;
}

export function serializeState(state: GameState): string {
  const data: SerializedState = {
    tick: state.tick,
    rngState: state.rngState,
    mapWidth: state.mapWidth,
    mapHeight: state.mapHeight,
    terrain: state.terrain,
    entities: Array.from(state.entities.entries()),
    nextEntityId: state.nextEntityId,
    oreNodes: state.oreNodes,
    resources: state.resources,
    upgrades: {
      researched: Array.from(state.upgrades.researched),
      inProgress: state.upgrades.inProgress,
    },
    fog: Array.from(state.fog),
    waveState: state.waveState,
    gameOver: state.gameOver,
    gameWon: state.gameWon,
  };
  return JSON.stringify(data);
}

export function deserializeState(json: string): GameState {
  const data: SerializedState = JSON.parse(json);
  return {
    tick: data.tick,
    rngState: data.rngState,
    mapWidth: data.mapWidth,
    mapHeight: data.mapHeight,
    terrain: data.terrain,
    passable: new Uint8Array(data.mapWidth * data.mapHeight), // rebuilt
    entities: new Map(data.entities),
    nextEntityId: data.nextEntityId,
    oreNodes: data.oreNodes,
    resources: data.resources,
    upgrades: {
      researched: new Set(data.upgrades.researched),
      inProgress: data.upgrades.inProgress,
    },
    commands: [],
    fog: new Uint8Array(data.fog),
    waveState: data.waveState,
    gameOver: data.gameOver,
    gameWon: data.gameWon,
  };
}
