import type { Move, PieceSymbol, Square } from 'chess.js';
import { motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getBoardMatrix, getLegalMovesForSquare, isPromotionMove } from '../engine/chessEngine';
import type { EnvironmentTile } from '../types/game';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessBoardProps {
  fen: string;
  playerTurn: boolean;
  disabled: boolean;
  showCoordinates: boolean;
  animationsEnabled: boolean;
  selectedSquare: Square | null;
  legalMoves: Move[];
  lastMove: { from: Square; to: Square } | null;
  hintMove: { from: Square; to: Square } | null;
  checkedKingSquare: Square | null;
  isCheckmate: boolean;
  environmentTiles?: EnvironmentTile[];
  wrongSquare?: Square | null;
  boardHighlight?: 'none' | 'success' | 'critical';
  boardTheme?: 'default' | 'frost' | 'sand' | 'obsidian';
  onSelectSquare: (square: Square) => void;
  onExecuteMove: (from: Square, to: Square, promotion?: PieceSymbol) => void;
}

interface DragSession {
  pointerId: number;
  originSquare: Square;
  piece: { type: PieceSymbol; color: 'w' | 'b' };
  startX: number;
  startY: number;
  active: boolean;
}

interface DragVisualState {
  originSquare: Square;
  piece: { type: PieceSymbol; color: 'w' | 'b' };
  x: number;
  y: number;
  squareSize: number;
  hoverSquare: Square | null;
  isTouch: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const DRAG_THRESHOLD_PX = 8;

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  playerTurn,
  disabled,
  showCoordinates,
  animationsEnabled,
  selectedSquare,
  legalMoves,
  lastMove,
  hintMove,
  checkedKingSquare,
  isCheckmate,
  environmentTiles = [],
  wrongSquare = null,
  boardHighlight = 'none',
  boardTheme = 'default',
  onSelectSquare,
  onExecuteMove,
}) => {
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [dragVisual, setDragVisual] = useState<DragVisualState | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

  const fenRef = useRef(fen);
  const playerTurnRef = useRef(playerTurn);
  const disabledRef = useRef(disabled);
  const selectedSquareRef = useRef(selectedSquare);
  const onSelectSquareRef = useRef(onSelectSquare);
  const onExecuteMoveRef = useRef(onExecuteMove);

  fenRef.current = fen;
  playerTurnRef.current = playerTurn;
  disabledRef.current = disabled;
  selectedSquareRef.current = selectedSquare;
  onSelectSquareRef.current = onSelectSquare;
  onExecuteMoveRef.current = onExecuteMove;

  const board = useMemo(() => getBoardMatrix(fen), [fen]);

  const legalMoveMap = useMemo(() => {
    const map = new Map<Square, Move>();
    for (const move of legalMoves) {
      map.set(move.to, move);
    }
    return map;
  }, [legalMoves]);

  const dragLegalMoveMap = useMemo(() => {
    if (!dragVisual) return null;
    const moves = getLegalMovesForSquare(fen, dragVisual.originSquare);
    const map = new Map<Square, Move>();
    for (const move of moves) {
      map.set(move.to, move);
    }
    return map;
  }, [dragVisual, fen]);

  const activeLegalMoveMap = dragLegalMoveMap ?? legalMoveMap;

  const getSquareFromClientPoint = useCallback((clientX: number, clientY: number): Square | null => {
    const grid = gridRef.current;
    if (!grid) return null;
    const rect = grid.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return `${FILES[col]}${RANKS[row]}` as Square;
  }, []);

  const cancelActiveDrag = useCallback(() => {
    cleanupListenersRef.current?.();
    cleanupListenersRef.current = null;
    dragSessionRef.current = null;
    setDragVisual(null);
  }, []);

  useEffect(() => {
    return () => {
      cleanupListenersRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (disabled || !playerTurn) {
      cancelActiveDrag();
    }
  }, [disabled, playerTurn, cancelActiveDrag]);

  const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabledRef.current || !playerTurnRef.current || pendingPromotion) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const originSquare = getSquareFromClientPoint(e.clientX, e.clientY);
    if (!originSquare) return;

    const rowIdx = RANKS.indexOf(originSquare[1]);
    const colIdx = FILES.indexOf(originSquare[0]);
    const cell = board[rowIdx]?.[colIdx];

    if (!cell?.piece || cell.piece.color !== 'w') {
      return;
    }

    cancelActiveDrag();

    const session: DragSession = {
      pointerId: e.pointerId,
      originSquare,
      piece: cell.piece,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };
    dragSessionRef.current = session;

    const handleWindowPointerMove = (ev: PointerEvent) => {
      const current = dragSessionRef.current;
      if (!current || ev.pointerId !== current.pointerId) return;

      const dx = ev.clientX - current.startX;
      const dy = ev.clientY - current.startY;

      if (!current.active) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        current.active = true;
        if (selectedSquareRef.current !== current.originSquare) {
          onSelectSquareRef.current(current.originSquare);
        }
      }

      if (ev.cancelable) {
        ev.preventDefault();
      }

      const grid = gridRef.current;
      if (!grid) return;
      const rect = grid.getBoundingClientRect();

      setDragVisual({
        originSquare: current.originSquare,
        piece: current.piece,
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
        squareSize: rect.width / 8,
        hoverSquare: getSquareFromClientPoint(ev.clientX, ev.clientY),
        isTouch: ev.pointerType === 'touch',
      });
    };

    const handleWindowPointerUp = (ev: PointerEvent) => {
      const current = dragSessionRef.current;
      if (!current || ev.pointerId !== current.pointerId) return;

      const wasActiveDrag = current.active;
      cancelActiveDrag();

      if (!wasActiveDrag) {
        return;
      }

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);

      if (disabledRef.current || !playerTurnRef.current) return;

      const dropSquare = getSquareFromClientPoint(ev.clientX, ev.clientY);
      if (!dropSquare || dropSquare === current.originSquare) return;

      const moves = getLegalMovesForSquare(fenRef.current, current.originSquare);
      const isLegal = moves.some((move) => move.to === dropSquare);
      if (!isLegal) return;

      if (isPromotionMove(fenRef.current, current.originSquare, dropSquare)) {
        setPendingPromotion({ from: current.originSquare, to: dropSquare });
        return;
      }

      onExecuteMoveRef.current(current.originSquare, dropSquare);
    };

    const handleWindowPointerCancel = (ev: PointerEvent) => {
      const current = dragSessionRef.current;
      if (!current || ev.pointerId !== current.pointerId) return;
      cancelActiveDrag();
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: false });
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);

    cleanupListenersRef.current = () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerCancel);
    };
  };

  const handleSquareClick = (square: Square, piece: { type: PieceSymbol; color: 'w' | 'b' } | null) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (disabled || !playerTurn) return;

    // If tapping a legal destination square for currently selected piece
    if (selectedSquare && legalMoveMap.has(square)) {
      if (isPromotionMove(fen, selectedSquare, square)) {
        setPendingPromotion({ from: selectedSquare, to: square });
        return;
      }
      onExecuteMove(selectedSquare, square);
      return;
    }

    // Otherwise select White piece (or deselect if tapping same square)
    if (piece && piece.color === 'w') {
      onSelectSquare(square);
      return;
    }

    // Tapping empty/enemy non-target clears selection
    if (selectedSquare) {
      onSelectSquare(selectedSquare);
    }
  };

  const handlePickPromotion = (pieceType: PieceSymbol) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    onExecuteMove(from, to, pieceType);
  };

  return (
    <div className="relative w-full max-w-[min(94vw,calc(100dvh-235px),460px)] landscape:max-w-[min(52vw,calc(100dvh-115px),460px)] lg:max-w-[min(54vw,calc(100dvh-155px),520px)] mx-auto select-none touch-manipulation">
      {/* 2.5D Board Frame */}
      <div
        className={`rounded-2xl sm:rounded-3xl p-2 sm:p-3.5 transition-shadow duration-300 border ${
          boardTheme === 'frost'
            ? 'bg-gradient-to-b from-[#1e3c56] via-[#132638] to-[#0a1520]'
            : boardTheme === 'sand'
            ? 'bg-gradient-to-b from-[#694922] via-[#452e14] to-[#261809]'
            : boardTheme === 'obsidian'
            ? 'bg-gradient-to-b from-[#2f2145] via-[#1d142c] to-[#0f0a17]'
            : 'bg-gradient-to-b from-[#45301f] via-[#2d1e12] to-[#1a1109]'
        } ${
          boardHighlight === 'critical'
            ? boardTheme === 'frost'
              ? 'border-cyan-300 shadow-[0_0_40px_rgba(56,189,248,0.65),0_20px_50px_rgba(0,0,0,0.65)]'
              : boardTheme === 'sand'
              ? 'border-amber-200 shadow-[0_0_40px_rgba(245,158,11,0.7),0_20px_50px_rgba(0,0,0,0.65)]'
              : boardTheme === 'obsidian'
              ? 'border-purple-300 shadow-[0_0_40px_rgba(168,85,247,0.7),0_20px_50px_rgba(0,0,0,0.65)]'
              : 'border-amber-300 shadow-[0_0_38px_rgba(251,191,36,0.55),0_20px_50px_rgba(0,0,0,0.65)]'
            : boardHighlight === 'success'
            ? boardTheme === 'frost'
              ? 'border-sky-300/85 shadow-[0_0_28px_rgba(56,189,248,0.5),0_20px_50px_rgba(0,0,0,0.65)]'
              : boardTheme === 'sand'
              ? 'border-teal-300/85 shadow-[0_0_28px_rgba(45,212,191,0.5),0_20px_50px_rgba(0,0,0,0.65)]'
              : boardTheme === 'obsidian'
              ? 'border-violet-300/85 shadow-[0_0_28px_rgba(167,139,250,0.5),0_20px_50px_rgba(0,0,0,0.65)]'
              : 'border-emerald-300/80 shadow-[0_0_28px_rgba(16,185,129,0.45),0_20px_50px_rgba(0,0,0,0.65)]'
            : boardTheme === 'frost'
            ? 'border-sky-300/30 shadow-[0_20px_50px_rgba(0,0,0,0.65)]'
            : boardTheme === 'sand'
            ? 'border-amber-300/35 shadow-[0_20px_50px_rgba(0,0,0,0.65)]'
            : boardTheme === 'obsidian'
            ? 'border-purple-400/35 shadow-[0_20px_50px_rgba(0,0,0,0.65)]'
            : 'border-amber-400/25 shadow-[0_20px_50px_rgba(0,0,0,0.65)]'
        }`}
      >
        <div
          className={`rounded-xl sm:rounded-2xl p-0.5 sm:p-1 shadow-inner border ${
            boardTheme === 'frost'
              ? 'bg-[#08121b] border-sky-300/20'
              : boardTheme === 'sand'
              ? 'bg-[#1b1207] border-amber-300/25'
              : boardTheme === 'obsidian'
              ? 'bg-[#0c0814] border-purple-300/25'
              : 'bg-[#120c07] border-amber-300/15'
          }`}
        >
          <div className="relative">
            <div
              ref={gridRef}
              onPointerDown={handleGridPointerDown}
              className={`grid grid-cols-8 aspect-square w-full overflow-hidden rounded-lg sm:rounded-xl ${
                dragVisual ? 'touch-none' : 'touch-manipulation'
              }`}
              role="grid"
              aria-label="8 by 8 Chessboard"
            >
              {board.map((row, rowIdx) =>
                row.map((cell, colIdx) => {
                  const isLight = (rowIdx + colIdx) % 2 === 0;
                  const isDragOrigin = dragVisual?.originSquare === cell.square;
                  const isSelected = selectedSquare === cell.square || isDragOrigin;
                  const legalTarget = activeLegalMoveMap.get(cell.square);
                  const isDragHover =
                    dragVisual !== null &&
                    dragVisual.hoverSquare === cell.square &&
                    cell.square !== dragVisual.originSquare;
                  const isLastMoveSquare =
                    lastMove?.from === cell.square || lastMove?.to === cell.square;
                  const isHintFrom = hintMove?.from === cell.square;
                  const isHintTo = hintMove?.to === cell.square;
                  const isCheckedKing = checkedKingSquare === cell.square;
                  const envTile = environmentTiles.find((t) => t.square === cell.square);
                  const isPlayableWhiteSquare =
                    playerTurn && !disabled && cell.piece?.color === 'w';

                  const baseBg =
                    boardTheme === 'frost'
                      ? isLight
                        ? 'bg-[#e6eff7]'
                        : 'bg-[#466785]'
                      : boardTheme === 'sand'
                      ? isLight
                        ? 'bg-[#efe0c4]'
                        : 'bg-[#966d3e]'
                      : boardTheme === 'obsidian'
                      ? isLight
                        ? 'bg-[#dcd5e8]'
                        : 'bg-[#554270]'
                      : isLight
                      ? 'bg-[#e8dcc4]'
                      : 'bg-[#4f7053]';

                  const pieceLabel = cell.piece
                    ? `${cell.piece.color === 'w' ? 'White' : 'Black'} ${pieceName(cell.piece.type)}`
                    : 'Empty';
                  const targetHint = legalTarget
                    ? legalTarget.captured
                      ? ', Legal capture'
                      : ', Legal move'
                    : '';

                  return (
                    <button
                      key={cell.square}
                      type="button"
                      onClick={() => handleSquareClick(cell.square, cell.piece)}
                      disabled={disabled}
                      aria-label={`${cell.square}, ${pieceLabel}${targetHint}`}
                      className={`relative aspect-square w-full h-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:z-20 active:brightness-105 ${
                        isPlayableWhiteSquare ? 'touch-none' : 'touch-manipulation'
                      } ${baseBg} ${
                        playerTurn && !disabled && (cell.piece?.color === 'w' || legalTarget)
                          ? 'cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      {/* Last move highlight */}
                      {isLastMoveSquare && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 bg-amber-300/25 pointer-events-none"
                        />
                      )}

                      {/* Selected piece highlight */}
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 bg-amber-400/45 ring-2 ring-inset ring-amber-200 pointer-events-none"
                        />
                      )}

                      {/* Drag hover target highlight */}
                      {isDragHover && (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-0 pointer-events-none z-10 ${
                            legalTarget
                              ? 'bg-amber-300/35 ring-2 ring-inset ring-amber-200'
                              : 'ring-2 ring-inset ring-white/25'
                          }`}
                        />
                      )}

                      {/* Hint glow */}
                      {(isHintFrom || isHintTo) && (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-0.5 rounded-md ring-2 pointer-events-none ${
                            isHintTo
                              ? 'ring-emerald-300 bg-emerald-400/30'
                              : 'ring-amber-300 bg-amber-400/25'
                          }`}
                        />
                      )}

                      {/* King in check / checkmate aura */}
                      {isCheckedKing && (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-0 pointer-events-none ${
                            isCheckmate
                              ? 'bg-rose-600/65 ring-2 ring-inset ring-rose-200'
                              : 'bg-rose-500/45 ring-2 ring-inset ring-rose-300'
                          }`}
                        />
                      )}

                      {/* Wrong move red flash */}
                      {wrongSquare === cell.square && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 z-20 bg-rose-600/70 ring-2 ring-inset ring-rose-200 animate-boss-wrong pointer-events-none"
                        />
                      )}

                      {/* Reserved future environmental tile marker */}
                      {envTile && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-300/80"
                        />
                      )}

                      {/* Rank coordinate (left column) */}
                      {showCoordinates && colIdx === 0 && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono-nums font-semibold leading-none pointer-events-none ${
                            boardTheme === 'frost'
                              ? isLight
                                ? 'text-[#35526d]'
                                : 'text-[#e6eff7]/85'
                              : boardTheme === 'sand'
                              ? isLight
                                ? 'text-[#735029]'
                                : 'text-[#efe0c4]/85'
                              : boardTheme === 'obsidian'
                              ? isLight
                                ? 'text-[#423259]'
                                : 'text-[#dcd5e8]/85'
                              : isLight
                              ? 'text-[#48664c]'
                              : 'text-[#e8dcc4]/85'
                          }`}
                        >
                          {RANKS[rowIdx]}
                        </span>
                      )}

                      {/* File coordinate (bottom row) */}
                      {showCoordinates && rowIdx === 7 && (
                        <span
                          aria-hidden="true"
                          className={`absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono-nums font-semibold leading-none pointer-events-none ${
                            boardTheme === 'frost'
                              ? isLight
                                ? 'text-[#35526d]'
                                : 'text-[#e6eff7]/85'
                              : boardTheme === 'sand'
                              ? isLight
                                ? 'text-[#735029]'
                                : 'text-[#efe0c4]/85'
                              : boardTheme === 'obsidian'
                              ? isLight
                                ? 'text-[#423259]'
                                : 'text-[#dcd5e8]/85'
                              : isLight
                              ? 'text-[#48664c]'
                              : 'text-[#e8dcc4]/85'
                          }`}
                        >
                          {FILES[colIdx]}
                        </span>
                      )}

                      {/* Piece */}
                      {cell.piece && (
                        <motion.div
                          key={`${cell.square}-${cell.piece.color}-${cell.piece.type}`}
                          initial={animationsEnabled ? { scale: 0.9, opacity: 0.78 } : false}
                          animate={{
                            scale: isDragOrigin ? 0.9 : isSelected ? 1.08 : 1,
                            opacity: isDragOrigin ? 0.25 : 1,
                          }}
                          transition={{ duration: animationsEnabled ? 0.14 : 0 }}
                          className="relative z-10 w-[85%] h-[85%] flex items-center justify-center pointer-events-none"
                        >
                          <ChessPieceSvg type={cell.piece.type} color={cell.piece.color} />
                        </motion.div>
                      )}

                      {/* Legal move dot */}
                      {legalTarget && !legalTarget.captured && (
                        <span
                          aria-hidden="true"
                          className="relative z-20 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#13291f]/45 ring-2 ring-white/55 pointer-events-none"
                        />
                      )}

                      {/* Legal capture ring */}
                      {legalTarget && legalTarget.captured && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-1 z-20 rounded-full border-[3px] border-amber-400/90 pointer-events-none"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Floating dragged piece overlay */}
            {dragVisual && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-30 flex items-center justify-center drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
                style={{
                  width: dragVisual.squareSize * 1.18,
                  height: dragVisual.squareSize * 1.18,
                  transform: `translate3d(${dragVisual.x}px, ${dragVisual.y}px, 0) translate(-50%, ${
                    dragVisual.isTouch ? '-65%' : '-50%'
                  })`,
                }}
              >
                <ChessPieceSvg type={dragVisual.piece.type} color={dragVisual.piece.color} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pawn Promotion Overlay */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose Pawn Promotion"
        >
          <div className="w-full max-w-xs rounded-2xl border border-amber-400/40 bg-[#10221b] p-4 shadow-2xl text-center">
            <h3 className="font-display text-base font-bold text-amber-100">Promote Pawn</h3>
            <p className="text-xs text-emerald-200/75 mt-1">Select the piece to summon</p>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => handlePickPromotion(promo)}
                  aria-label={`Promote to ${pieceName(promo)}`}
                  className="min-h-[58px] rounded-xl border border-emerald-700/50 bg-[#163026] p-2 hover:border-amber-400 hover:bg-[#1e4033] transition flex flex-col items-center justify-center gap-1"
                >
                  <div className="w-8 h-8">
                    <ChessPieceSvg type={promo} color="w" />
                  </div>
                  <span className="text-[10px] font-medium text-amber-100">{pieceName(promo)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full min-h-[44px] rounded-xl text-xs font-medium text-emerald-200/80 hover:text-white hover:bg-emerald-900/40 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

function pieceName(type: PieceSymbol): string {
  switch (type) {
    case 'k':
      return 'King';
    case 'q':
      return 'Queen';
    case 'r':
      return 'Rook';
    case 'b':
      return 'Bishop';
    case 'n':
      return 'Knight';
    case 'p':
      return 'Pawn';
  }
}
