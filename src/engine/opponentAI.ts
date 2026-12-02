import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { AIDifficulty } from '../types/game';

/**
 * Deterministic legal-move opponent AI powered by chess.js + alpha-beta minimax.
 * NOTE: This is a lightweight TypeScript search heuristic (not Stockfish).
 * Every move returned is strictly validated by chess.js and guaranteed legal.
 */

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Positional piece-square bonuses from White's perspective (flipped for Black)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

function getPstBonus(type: PieceSymbol, row: number, col: number, color: 'w' | 'b'): number {
  const idx = color === 'w' ? row * 8 + col : (7 - row) * 8 + col;
  switch (type) {
    case 'p':
      return PAWN_PST[idx];
    case 'n':
      return KNIGHT_PST[idx];
    case 'b':
      return BISHOP_PST[idx];
    case 'r':
      return ROOK_PST[idx];
    case 'q':
      return QUEEN_PST[idx];
    case 'k':
      return KING_PST[idx];
  }
}

/**
 * Evaluates the board from Black's perspective (positive = good for Black).
 */
export function evaluatePositionForBlack(chess: Chess): number {
  if (chess.isCheckmate()) {
    // Side to move is checkmated
    return chess.turn() === 'w' ? 100000 : -100000;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const val = PIECE_VALUES[piece.type] + getPstBonus(piece.type, r, c, piece.color);
      score += piece.color === 'b' ? val : -val;
    }
  }

  if (chess.isCheck()) {
    score += chess.turn() === 'w' ? 35 : -35;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const aCapture = a.captured ? PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece] : 0;
    const bCapture = b.captured ? PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece] : 0;
    const aPromo = a.promotion ? 800 : 0;
    const bPromo = b.promotion ? 800 : 0;
    const aCheck = a.san.includes('+') || a.san.includes('#') ? 250 : 0;
    const bCheck = b.san.includes('+') || b.san.includes('#') ? 250 : 0;
    return bCapture + bPromo + bCheck - (aCapture + aPromo + aCheck);
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingBlack: boolean,
  state: { nodes: number; maxNodes: number }
): number {
  state.nodes += 1;

  if (chess.isCheckmate()) {
    // Prefer faster checkmates for attacker, slower checkmates for defender
    const plyBonus = depth * 100;
    return chess.turn() === 'w' ? 100000 + plyBonus : -100000 - plyBonus;
  }

  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  if (depth <= 0 || state.nodes >= state.maxNodes) {
    return evaluatePositionForBlack(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizingBlack) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const evaluation = minimax(chess, depth - 1, alpha, beta, false, state);
      chess.undo();
      if (evaluation > maxEval) maxEval = evaluation;
      if (evaluation > alpha) alpha = evaluation;
      if (beta <= alpha || state.nodes >= state.maxNodes) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const evaluation = minimax(chess, depth - 1, alpha, beta, true, state);
      chess.undo();
      if (evaluation < minEval) minEval = evaluation;
      if (evaluation < beta) beta = evaluation;
      if (beta <= alpha || state.nodes >= state.maxNodes) break;
    }
    return minEval;
  }
}

export function selectOpponentMove(fen: string, difficulty: AIDifficulty = 'smart'): Move | null {
  const chess = new Chess(fen);
  if (chess.isGameOver()) return null;

  const legalMoves = orderMoves(chess.moves({ verbose: true }));
  if (legalMoves.length === 0) return null;

  if (difficulty === 'easy') {
    // Shallow 1-ply lookahead with controlled imperfection (never illegal)
    const scored = legalMoves.map((move) => {
      chess.move(move);
      const score = evaluatePositionForBlack(chess);
      chess.undo();
      return { move, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const poolSize = Math.min(3, scored.length);
    const pickIndex = Math.floor(Math.random() * poolSize);
    return scored[pickIndex].move;
  }

  const searchDepth = difficulty === 'hard' ? 2 : 1;
  const maxNodes = difficulty === 'hard' ? 2500 : 1200;
  const state = { nodes: 0, maxNodes };
  let bestMove = legalMoves[0];
  let bestScore = -Infinity;

  for (const move of legalMoves) {
    chess.move(move);
    const score = minimax(chess, searchDepth, -Infinity, Infinity, false, state);
    chess.undo();
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (state.nodes >= state.maxNodes) break;
  }

  return bestMove;
}
