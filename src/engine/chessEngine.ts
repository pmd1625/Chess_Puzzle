import { Chess, type Color, type Move, type PieceSymbol, type Square, validateFen } from 'chess.js';

export interface BoardCell {
  square: Square;
  piece: {
    type: PieceSymbol;
    color: Color;
  } | null;
}

export interface ExecutedMoveResult {
  valid: boolean;
  move?: Move;
  fen: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isInsufficientMaterial: boolean;
  isThreefoldRepetition: boolean;
  isDraw: boolean;
  turn: Color;
}

export function isValidFenString(fen: string): { ok: boolean; error?: string } {
  const result = validateFen(fen);
  return { ok: result.ok, error: result.error };
}

export function createChessInstance(fen?: string): Chess {
  return fen ? new Chess(fen) : new Chess();
}

export function getBoardMatrix(fen: string): BoardCell[][] {
  const chess = new Chess(fen);
  const raw = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  return raw.map((row, rowIndex) =>
    row.map((cell, colIndex) => {
      const rank = 8 - rowIndex;
      const square = `${files[colIndex]}${rank}` as Square;
      return {
        square,
        piece: cell ? { type: cell.type, color: cell.color } : null,
      };
    })
  );
}

export function getLegalMovesForSquare(fen: string, square: Square): Move[] {
  const chess = new Chess(fen);
  return chess.moves({ square, verbose: true });
}

export function getAllLegalMoves(fen: string): Move[] {
  const chess = new Chess(fen);
  return chess.moves({ verbose: true });
}

export function isPromotionMove(fen: string, from: Square, to: Square): boolean {
  const moves = getLegalMovesForSquare(fen, from);
  return moves.some((m) => m.to === to && Boolean(m.promotion));
}

export function executeChessMove(
  fen: string,
  from: Square,
  to: Square,
  promotion?: PieceSymbol
): ExecutedMoveResult {
  const chess = new Chess(fen);

  // Never allow capturing either King (chess.js enforces this, double-guarded here)
  const targetPiece = chess.get(to);
  if (targetPiece && targetPiece.type === 'k') {
    return buildInvalidResult(fen, chess.turn());
  }

  try {
    const move = chess.move({ from, to, promotion });
    if (!move) {
      return buildInvalidResult(fen, chess.turn());
    }

    return {
      valid: true,
      move,
      fen: chess.fen(),
      isCheck: chess.isCheck(),
      isCheckmate: chess.isCheckmate(),
      isStalemate: chess.isStalemate(),
      isInsufficientMaterial: chess.isInsufficientMaterial(),
      isThreefoldRepetition: chess.isThreefoldRepetition(),
      isDraw: chess.isDraw(),
      turn: chess.turn(),
    };
  } catch {
    return buildInvalidResult(fen, chess.turn());
  }
}

export function getPositionStatus(fen: string) {
  const chess = new Chess(fen);
  return {
    turn: chess.turn(),
    isCheck: chess.isCheck(),
    isCheckmate: chess.isCheckmate(),
    isStalemate: chess.isStalemate(),
    isInsufficientMaterial: chess.isInsufficientMaterial(),
    isThreefoldRepetition: chess.isThreefoldRepetition(),
    isDraw: chess.isDraw(),
    isGameOver: chess.isGameOver(),
  };
}

export function findKingSquare(fen: string, color: Color): Square | null {
  const chess = new Chess(fen);
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === 'k' && piece.color === color) {
        return piece.square;
      }
    }
  }
  return null;
}

function buildInvalidResult(fen: string, turn: Color): ExecutedMoveResult {
  return {
    valid: false,
    fen,
    isCheck: false,
    isCheckmate: false,
    isStalemate: false,
    isInsufficientMaterial: false,
    isThreefoldRepetition: false,
    isDraw: false,
    turn,
  };
}
