import type { Square } from 'chess.js';
import type { EnvironmentTile } from '../types/game';

/**
 * Future Environmental Mechanics Architecture.
 * Kept strictly separated from the chess.js rules engine so standard chess
 * piece movement rules are never altered.
 *
 * Currently inactive (returns unmodified state) for traditional checkmate puzzles.
 */
export interface EnvironmentRuntimeState {
  tiles: EnvironmentTile[];
  gatesUnlocked: boolean;
  collectedTreasures: Square[];
}

export function createEnvironmentState(tiles: EnvironmentTile[]): EnvironmentRuntimeState {
  return {
    tiles: tiles.map((t) => ({ ...t })),
    gatesUnlocked: false,
    collectedTreasures: [],
  };
}

export function getEnvironmentTileAt(
  state: EnvironmentRuntimeState,
  square: Square
): EnvironmentTile | undefined {
  return state.tiles.find((tile) => tile.square === square);
}
