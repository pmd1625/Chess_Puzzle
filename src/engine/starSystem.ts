export interface StarCalculationInput {
  isCheckmateVictory: boolean;
  movesUsed: number;
  optimalMoves: number;
  moveLimit: number;
  hintsUsed: number;
}

export function calculateEarnedStars(input: StarCalculationInput): number {
  if (!input.isCheckmateVictory) return 0;
  if (input.movesUsed > input.moveLimit) return 0;

  // Optimal move count with no hints earns 3 stars
  if (input.movesUsed <= input.optimalMoves && input.hintsUsed === 0) {
    return 3;
  }

  // Optimal move count with hints earns 2 stars
  if (input.movesUsed <= input.optimalMoves && input.hintsUsed > 0) {
    return 2;
  }

  // Alternative slower route within moveLimit earns 1 star
  return 1;
}
