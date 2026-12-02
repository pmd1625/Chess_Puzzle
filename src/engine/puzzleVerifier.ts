import { Chess, type Move, type Square } from 'chess.js';

export interface ForcedMateVerificationResult {
  validPosition: boolean;
  hasForcedMate: boolean;
  optimalMovesToMate: number | null;
  firstMove: Move | null;
  error?: string;
}

function positionCacheKey(chess: Chess, whiteMovesRemaining: number): string {
  const parts = chess.fen().split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}|${whiteMovesRemaining}`;
}

function findBlackKingCoords(chess: Chess): { r: number; c: number } | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === 'k' && piece.color === 'b') {
        return { r, c };
      }
    }
  }
  return null;
}

function squareAttackProximityScore(toSquare: Square, kingPos: { r: number; c: number } | null): number {
  if (!kingPos) return 0;
  const col = toSquare.charCodeAt(0) - 97;
  const row = 8 - Number(toSquare[1]);
  const dist = Math.max(Math.abs(row - kingPos.r), Math.abs(col - kingPos.c));
  return Math.max(0, 8 - dist * 2);
}

/**
 * Exhaustive forced-checkmate theorem prover for White within `maxWhiteMoves`.
 * Checks EVERY legal White move and EVERY legal Black defensive response.
 */
function canWhiteForceMate(
  chess: Chess,
  whiteMovesRemaining: number,
  memo: Map<string, { mates: boolean; movesNeeded: number; bestMoveSan?: string }>,
  stopOnFirstWin = false
): { mates: boolean; movesNeeded: number; bestMoveSan?: string } {
  if (chess.isCheckmate()) {
    // If it's Black's turn and checkmate, White just mated in 0 more moves!
    if (chess.turn() === 'b') {
      return { mates: true, movesNeeded: 0 };
    }
    return { mates: false, movesNeeded: Infinity };
  }

  if (chess.isDraw() || chess.isStalemate()) {
    return { mates: false, movesNeeded: Infinity };
  }

  if (whiteMovesRemaining <= 0 && chess.turn() === 'w') {
    return { mates: false, movesNeeded: Infinity };
  }

  const cacheKey = positionCacheKey(chess, whiteMovesRemaining);
  const cached = memo.get(cacheKey);
  if (cached) return cached;

  const legalMoves = chess.moves({ verbose: true });

  if (chess.turn() === 'w') {
    // Immediate mate-in-1 check via chess.js SAN '#' marker (avoids expensive move/undo at leaf depth)
    const mateInOne = legalMoves.find((m) => m.san.includes('#'));
    if (mateInOne) {
      const immediate = { mates: true, movesNeeded: 1, bestMoveSan: mateInOne.san };
      memo.set(cacheKey, immediate);
      return immediate;
    }

    if (whiteMovesRemaining <= 1) {
      const fail = { mates: false, movesNeeded: Infinity };
      memo.set(cacheKey, fail);
      return fail;
    }

    // Order checks, captures, and king-zone quiet moves first
    const blackKing = findBlackKingCoords(chess);
    legalMoves.sort((a, b) => {
      const aScore =
        (a.san.includes('+') ? 50 : 0) +
        (a.captured ? 15 : 0) +
        squareAttackProximityScore(a.to, blackKing);
      const bScore =
        (b.san.includes('+') ? 50 : 0) +
        (b.captured ? 15 : 0) +
        squareAttackProximityScore(b.to, blackKing);
      return bScore - aScore;
    });

    let bestResult: { mates: boolean; movesNeeded: number; bestMoveSan?: string } = {
      mates: false,
      movesNeeded: Infinity,
    };

    for (const move of legalMoves) {
      chess.move(move);
      const sub = canWhiteForceMate(chess, whiteMovesRemaining - 1, memo, stopOnFirstWin);
      chess.undo();

      if (sub.mates) {
        const totalNeeded = 1 + sub.movesNeeded;
        if (totalNeeded < bestResult.movesNeeded) {
          bestResult = { mates: true, movesNeeded: totalNeeded, bestMoveSan: move.san };
          if (stopOnFirstWin || totalNeeded <= 2) {
            break;
          }
        }
      }
    }

    memo.set(cacheKey, bestResult);
    return bestResult;
  } else {
    // Black's turn: White forces mate ONLY IF ALL legal Black responses still lead to mate
    if (legalMoves.length === 0) {
      return { mates: false, movesNeeded: Infinity };
    }

    // Order checks, captures, and king escapes first to refute wrong White moves immediately
    legalMoves.sort((a, b) => {
      const aScore =
        (a.san.includes('+') ? 100 : 0) +
        (a.captured ? 50 : 0) +
        (a.piece === 'k' ? 20 : 0);
      const bScore =
        (b.san.includes('+') ? 100 : 0) +
        (b.captured ? 50 : 0) +
        (b.piece === 'k' ? 20 : 0);
      return bScore - aScore;
    });

    let worstMovesNeeded = 0;
    for (const move of legalMoves) {
      chess.move(move);
      const sub = canWhiteForceMate(chess, whiteMovesRemaining, memo, stopOnFirstWin);
      chess.undo();

      if (!sub.mates) {
        const fail = { mates: false, movesNeeded: Infinity };
        memo.set(cacheKey, fail);
        return fail;
      }
      if (sub.movesNeeded > worstMovesNeeded) {
        worstMovesNeeded = sub.movesNeeded;
      }
    }

    const res = { mates: true, movesNeeded: worstMovesNeeded };
    memo.set(cacheKey, res);
    return res;
  }
}

export function verifyForcedMatePuzzle(fen: string, maxWhiteMoves: number): ForcedMateVerificationResult {
  try {
    const chess = new Chess(fen);
    if (chess.turn() !== 'w') {
      return {
        validPosition: false,
        hasForcedMate: false,
        optimalMovesToMate: null,
        firstMove: null,
        error: 'Puzzle FEN must have White to move.',
      };
    }

    if (chess.isGameOver()) {
      return {
        validPosition: false,
        hasForcedMate: false,
        optimalMovesToMate: null,
        firstMove: null,
        error: 'Initial puzzle position is already game over.',
      };
    }

    // Iterative deepening guarantees shortest mate distance and exits immediately on first winning move at depth d
    const memo = new Map<string, { mates: boolean; movesNeeded: number; bestMoveSan?: string }>();
    let result: { mates: boolean; movesNeeded: number; bestMoveSan?: string } = {
      mates: false,
      movesNeeded: Infinity,
    };
    for (let depth = 1; depth <= maxWhiteMoves; depth++) {
      const probe = canWhiteForceMate(chess, depth, memo, true);
      if (probe.mates && probe.bestMoveSan) {
        result = { mates: true, movesNeeded: depth, bestMoveSan: probe.bestMoveSan };
        break;
      }
    }

    if (!result.mates || !result.bestMoveSan) {
      return {
        validPosition: true,
        hasForcedMate: false,
        optimalMovesToMate: null,
        firstMove: null,
        error: `No forced checkmate found within ${maxWhiteMoves} moves against all legal Black defenses.`,
      };
    }

    const legalMoves = chess.moves({ verbose: true });
    const firstMove = legalMoves.find((m) => m.san === result.bestMoveSan) ?? null;

    return {
      validPosition: true,
      hasForcedMate: true,
      optimalMovesToMate: result.movesNeeded,
      firstMove,
    };
  } catch (err) {
    return {
      validPosition: false,
      hasForcedMate: false,
      optimalMovesToMate: null,
      firstMove: null,
      error: err instanceof Error ? err.message : 'Invalid FEN',
    };
  }
}

export function canStillMateInMoves(fen: string, remainingWhiteMoves: number): boolean {
  if (remainingWhiteMoves <= 0) return false;
  try {
    const chess = new Chess(fen);
    if (chess.turn() !== 'w' || chess.isGameOver()) return false;
    const memo = new Map<string, { mates: boolean; movesNeeded: number; bestMoveSan?: string }>();
    return canWhiteForceMate(chess, remainingWhiteMoves, memo, true).mates;
  } catch {
    return false;
  }
}

export function findHintMoveForWhite(
  fen: string,
  remainingWhiteMoves: number
): { from: Square; to: Square; san: string; isForcedMate: boolean } | null {
  try {
    const chess = new Chess(fen);
    if (chess.turn() !== 'w' || chess.isGameOver()) return null;

    const searchBudget = Math.max(1, Math.min(remainingWhiteMoves, 3));
    const memo = new Map<string, { mates: boolean; movesNeeded: number; bestMoveSan?: string }>();
    let mateResult: { mates: boolean; movesNeeded: number; bestMoveSan?: string } = {
      mates: false,
      movesNeeded: Infinity,
    };
    for (let depth = 1; depth <= searchBudget; depth++) {
      const probe = canWhiteForceMate(chess, depth, memo, true);
      if (probe.mates && probe.bestMoveSan) {
        mateResult = probe;
        break;
      }
    }

    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    if (mateResult.mates && mateResult.bestMoveSan) {
      const matched = legalMoves.find((m) => m.san === mateResult.bestMoveSan);
      if (matched) {
        return {
          from: matched.from,
          to: matched.to,
          san: matched.san,
          isForcedMate: true,
        };
      }
    }

    // Fallback: pick strongest legal checking/capturing move
    const fallback = [...legalMoves].sort((a, b) => {
      const aScore = (a.san.includes('#') ? 1000 : 0) + (a.san.includes('+') ? 100 : 0) + (a.captured ? 50 : 0);
      const bScore = (b.san.includes('#') ? 1000 : 0) + (b.san.includes('+') ? 100 : 0) + (b.captured ? 50 : 0);
      return bScore - aScore;
    })[0];

    return {
      from: fallback.from,
      to: fallback.to,
      san: fallback.san,
      isForcedMate: false,
    };
  } catch {
    return null;
  }
}

/**
 * Evaluates a position right after White's move (Black to move) to determine:
 * 1) Whether White still forces checkmate within `remainingWhiteMoves` against ALL legal Black replies.
 * 2) Which legal Black move forces the longest defense (if mate is forced) so Boss AI plays strong legal defenses.
 */
export function evaluateBlackTurnForcedMate(
  fenAfterWhiteMove: string,
  remainingWhiteMoves: number
): { forcesMate: boolean; bestDefensiveMove: Move | null } {
  try {
    const chess = new Chess(fenAfterWhiteMove);
    if (chess.isCheckmate()) {
      return { forcesMate: chess.turn() === 'b', bestDefensiveMove: null };
    }
    if (chess.turn() !== 'b' || chess.isDraw() || chess.isStalemate() || remainingWhiteMoves <= 0) {
      return { forcesMate: false, bestDefensiveMove: null };
    }

    const legalBlackMoves = chess.moves({ verbose: true });
    if (legalBlackMoves.length === 0) {
      return { forcesMate: false, bestDefensiveMove: null };
    }

    // Order checks, captures, and queen/rook moves first so non-forced replies exit immediately
    legalBlackMoves.sort((a, b) => {
      const aScore =
        (a.san.includes('+') ? 200 : 0) +
        (a.captured ? 100 : 0) +
        (a.piece === 'q' || a.piece === 'r' ? 30 : 0) +
        (a.piece === 'k' ? 15 : 0);
      const bScore =
        (b.san.includes('+') ? 200 : 0) +
        (b.captured ? 100 : 0) +
        (b.piece === 'q' || b.piece === 'r' ? 30 : 0) +
        (b.piece === 'k' ? 15 : 0);
      return bScore - aScore;
    });

    const memo = new Map<string, { mates: boolean; movesNeeded: number; bestMoveSan?: string }>();
    let hardestDefense: Move = legalBlackMoves[0];
    let maxMovesNeeded = -1;

    for (const move of legalBlackMoves) {
      chess.move(move);
      const sub = canWhiteForceMate(chess, remainingWhiteMoves, memo);
      chess.undo();

      if (!sub.mates) {
        return { forcesMate: false, bestDefensiveMove: move };
      }

      if (sub.movesNeeded > maxMovesNeeded) {
        maxMovesNeeded = sub.movesNeeded;
        hardestDefense = move;
      }
    }

    return { forcesMate: true, bestDefensiveMove: hardestDefense };
  } catch {
    return { forcesMate: false, bestDefensiveMove: null };
  }
}
