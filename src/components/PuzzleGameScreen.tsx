import type { Move, PieceSymbol, Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowRight,
  Crown,
  Flag,
  Lightbulb,
  Map as MapIcon,
  Pause,
  RotateCcw,
  Settings,
  Snowflake,
  Star,
  Undo2,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { getNextPlayableLevelId } from '../data/levels';
import {
  executeChessMove,
  findKingSquare,
  getLegalMovesForSquare,
  getPositionStatus,
  isPromotionMove,
} from '../engine/chessEngine';
import { selectOpponentMove } from '../engine/opponentAI';
import {
  canStillMateInMoves,
  evaluateBlackTurnForcedMate,
  findHintMoveForWhite,
} from '../engine/puzzleVerifier';
import { calculateEarnedStars } from '../engine/starSystem';
import type {
  DefeatReason,
  GameOutcomeStatus,
  MoveRecord,
  PlayerSettings,
  PuzzleLevel,
  TurnSnapshot,
} from '../types/game';
import { ChessBoard } from './ChessBoard';
import { FrostAtmosphere } from './FrostAtmosphere';

interface PuzzleGameScreenProps {
  level: PuzzleLevel;
  settings: PlayerSettings;
  canAdvanceToNextLevel?: boolean;
  nextBossLabel?: string;
  onAdvanceToNextBoss?: () => void;
  onLevelVictory: (levelId: number, stars: number, movesUsed: number) => void;
  onSelectNextLevel: (nextLevelId: number) => void;
  onExitToWorldMap: () => void;
  onOpenSettings: () => void;
}

export const PuzzleGameScreen: React.FC<PuzzleGameScreenProps> = ({
  level,
  settings,
  canAdvanceToNextLevel = true,
  nextBossLabel,
  onAdvanceToNextBoss,
  onLevelVictory,
  onSelectNextLevel,
  onExitToWorldMap,
  onOpenSettings,
}) => {
  const [fen, setFen] = useState(level.initialFen);
  const [playerMovesUsed, setPlayerMovesUsed] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintHighlight, setHintHighlight] = useState<{
    from: Square;
    to: Square;
    text: string;
  } | null>(null);
  const [moveHistory, setMoveHistory] = useState<MoveRecord[]>([]);
  const [turnSnapshots, setTurnSnapshots] = useState<TurnSnapshot[]>([]);
  const [status, setStatus] = useState<GameOutcomeStatus>('playing');
  const [defeatReason, setDefeatReason] = useState<DefeatReason | null>(null);
  const [earnedStars, setEarnedStars] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const aiTimerRef = useRef<number | null>(null);

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  // Reset full board state whenever level changes
  const resetLevel = useCallback(() => {
    clearAiTimer();
    setFen(level.initialFen);
    setPlayerMovesUsed(0);
    setHintsUsed(0);
    setSelectedSquare(null);
    setLegalMoves([]);
    setLastMove(null);
    setHintHighlight(null);
    setMoveHistory([]);
    setTurnSnapshots([]);
    setStatus('playing');
    setDefeatReason(null);
    setEarnedStars(0);
    setIsPaused(false);
  }, [clearAiTimer, level.initialFen]);

  useEffect(() => {
    resetLevel();
    return () => clearAiTimer();
  }, [level.id, resetLevel, clearAiTimer]);

  const positionStatus = getPositionStatus(fen);
  const remainingMoves = Math.max(0, level.moveLimit - playerMovesUsed);
  const checkedKingSquare = positionStatus.isCheck
    ? findKingSquare(fen, positionStatus.turn)
    : null;

  const triggerDefeat = useCallback((reason: DefeatReason) => {
    setStatus('defeat');
    setDefeatReason(reason);
    soundEngine.playDefeat();
  }, []);

  const handleSelectSquare = (square: Square) => {
    if (status !== 'playing' || isPaused) return;
    if (positionStatus.turn !== 'w') return;

    if (selectedSquare === square) {
      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    const moves = getLegalMovesForSquare(fen, square);
    if (moves.length > 0 && moves[0].color === 'w') {
      soundEngine.playSelect();
      setSelectedSquare(square);
      setLegalMoves(moves);
    } else {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  };

  const handleExecutePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (status !== 'playing' || isPaused) return;
    if (positionStatus.turn !== 'w') return;

    // Save snapshot BEFORE White's move so Undo cleanly restores both turns
    const snapshotBeforeTurn: TurnSnapshot = {
      fen,
      playerMovesUsed,
      lastMove,
      moveHistory,
    };

    const playerResult = executeChessMove(fen, from, to, promotion);
    if (!playerResult.valid || !playerResult.move) return;

    const newMovesUsed = playerMovesUsed + 1;
    const playerRecord: MoveRecord = {
      ply: moveHistory.length + 1,
      color: 'w',
      san: playerResult.move.san,
      from: playerResult.move.from,
      to: playerResult.move.to,
      piece: playerResult.move.piece,
      captured: playerResult.move.captured,
      promotion: playerResult.move.promotion,
    };
    const nextHistory = [...moveHistory, playerRecord];

    setSelectedSquare(null);
    setLegalMoves([]);
    setHintHighlight(null);
    setFen(playerResult.fen);
    setPlayerMovesUsed(newMovesUsed);
    setLastMove({ from: playerResult.move.from, to: playerResult.move.to });
    setMoveHistory(nextHistory);
    setTurnSnapshots((prev) => [...prev, snapshotBeforeTurn]);

    if (playerResult.move.captured) {
      soundEngine.playCapture();
    } else {
      soundEngine.playMove();
    }

    // 1. Check immediate Checkmate Victory
    if (playerResult.isCheckmate) {
      const stars = calculateEarnedStars({
        isCheckmateVictory: true,
        movesUsed: newMovesUsed,
        optimalMoves: level.optimalMoves,
        moveLimit: level.moveLimit,
        hintsUsed,
      });
      setEarnedStars(stars);
      setStatus('victory');
      soundEngine.playCheckmate();
      window.setTimeout(() => soundEngine.playVictory(), 280);
      onLevelVictory(level.id, stars, newMovesUsed);
      return;
    }

    // 2. Check Draw / Stalemate
    if (playerResult.isStalemate || playerResult.isDraw) {
      triggerDefeat(
        playerResult.isStalemate
          ? 'draw_stalemate'
          : playerResult.isInsufficientMaterial
          ? 'draw_insufficient'
          : playerResult.isThreefoldRepetition
          ? 'draw_repetition'
          : 'draw_fifty_move'
      );
      return;
    }

    // 3. Check Move Limit Exhausted (player used final move without checkmating)
    if (newMovesUsed >= level.moveLimit) {
      triggerDefeat('move_limit_exhausted');
      return;
    }

    if (playerResult.isCheck) {
      soundEngine.playCheck();
    }

    // 4. Trigger Opponent AI Turn (Black)
    setStatus('ai_thinking');
    const delayMs = settings.animationsEnabled ? 420 : 120;

    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;
      const aiMove = selectOpponentMove(playerResult.fen, settings.aiDifficulty);
      if (!aiMove) {
        triggerDefeat('draw_stalemate');
        return;
      }

      const aiResult = executeChessMove(
        playerResult.fen,
        aiMove.from,
        aiMove.to,
        aiMove.promotion
      );

      if (!aiResult.valid || !aiResult.move) {
        setStatus('playing');
        return;
      }

      const aiRecord: MoveRecord = {
        ply: nextHistory.length + 1,
        color: 'b',
        san: aiResult.move.san,
        from: aiResult.move.from,
        to: aiResult.move.to,
        piece: aiResult.move.piece,
        captured: aiResult.move.captured,
        promotion: aiResult.move.promotion,
      };

      setFen(aiResult.fen);
      setLastMove({ from: aiResult.move.from, to: aiResult.move.to });
      setMoveHistory([...nextHistory, aiRecord]);

      if (aiResult.move.captured) {
        soundEngine.playCapture();
      } else {
        soundEngine.playMove();
      }

      if (aiResult.isCheckmate) {
        triggerDefeat('player_checkmated');
        return;
      }

      if (aiResult.isStalemate || aiResult.isDraw) {
        triggerDefeat(
          aiResult.isStalemate
            ? 'draw_stalemate'
            : aiResult.isInsufficientMaterial
            ? 'draw_insufficient'
            : aiResult.isThreefoldRepetition
            ? 'draw_repetition'
            : 'draw_fifty_move'
        );
        return;
      }

      if (aiResult.isCheck) {
        soundEngine.playCheck();
      }

      // Check if forced mate is still mathematically reachable within remaining moves
      const movesLeftAfterAi = level.moveLimit - newMovesUsed;
      if (movesLeftAfterAi <= 2 && !canStillMateInMoves(aiResult.fen, movesLeftAfterAi)) {
        triggerDefeat('mate_unreachable');
        return;
      }

      setStatus('playing');
    }, delayMs);
  };

  const handleUndo = () => {
    if (turnSnapshots.length === 0 || isPaused) return;
    clearAiTimer();
    soundEngine.playClick();

    const prev = turnSnapshots[turnSnapshots.length - 1];
    setTurnSnapshots((list) => list.slice(0, -1));
    setFen(prev.fen);
    setPlayerMovesUsed(prev.playerMovesUsed);
    setLastMove(prev.lastMove);
    setMoveHistory(prev.moveHistory);
    setSelectedSquare(null);
    setLegalMoves([]);
    setHintHighlight(null);
    setDefeatReason(null);
    setStatus('playing');
  };

  const handleHint = () => {
    if (status !== 'playing' || positionStatus.turn !== 'w' || isPaused) return;
    soundEngine.playClick();

    // Fast path for Move 1: verify pre-verified recommended opening move quickly without stalling on Mate-in-4
    if (
      playerMovesUsed === 0 &&
      level.hint.recommendedFrom &&
      level.hint.recommendedTo
    ) {
      const openingPromotion = isPromotionMove(
        fen,
        level.hint.recommendedFrom,
        level.hint.recommendedTo
      )
        ? 'q'
        : undefined;
      const openingCheck = executeChessMove(
        fen,
        level.hint.recommendedFrom,
        level.hint.recommendedTo,
        openingPromotion
      );
      if (openingCheck.valid && openingCheck.move) {
        const matchesVerifiedOpening =
          level.verifiedSolutionSan.length > 0 &&
          openingCheck.move.san === level.verifiedSolutionSan[0];
        const stillForced =
          openingCheck.isCheckmate ||
          (remainingMoves >= 4 && matchesVerifiedOpening) ||
          (remainingMoves > 1 &&
            remainingMoves < 4 &&
            evaluateBlackTurnForcedMate(openingCheck.fen, remainingMoves - 1).forcesMate);
        if (stillForced) {
          setHintsUsed((h) => h + 1);
          setHintHighlight({
            from: openingCheck.move.from,
            to: openingCheck.move.to,
            text: level.hint.description,
          });
          return;
        }
      }
    }

    const computedHint = findHintMoveForWhite(fen, remainingMoves);
    if (computedHint) {
      setHintsUsed((h) => h + 1);
      setHintHighlight({
        from: computedHint.from,
        to: computedHint.to,
        text:
          playerMovesUsed === 0
            ? level.hint.description
            : `Recommended move: ${computedHint.san} (${computedHint.from} to ${computedHint.to}).`,
      });
    }
  };

  const handleRestart = () => {
    soundEngine.playClick();
    resetLevel();
  };

  const nextPlayableId = getNextPlayableLevelId(level.id);
  const isFrostWorld = level.worldId === 'frozen-castle';

  return (
    <div
      className={`relative min-h-[100dvh] w-full overflow-x-hidden text-slate-100 flex flex-col ${
        isFrostWorld
          ? 'bg-gradient-to-b from-[#0b1f33] via-[#071422] to-[#040a12]'
          : 'bg-gradient-to-b from-[#0d1f18] via-[#091510] to-[#070f0c]'
      }`}
    >
      {isFrostWorld && (
        <FrostAtmosphere variant="stage" animationsEnabled={settings.animationsEnabled} />
      )}

      {/* Compact Sticky Top HUD */}
      <header
        className={`sticky top-0 z-30 pt-safe px-safe backdrop-blur-md border-b ${
          isFrostWorld
            ? 'bg-[#071320]/92 border-sky-800/45'
            : 'bg-[#091511]/92 border-emerald-800/40'
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setIsPaused(true);
            }}
            aria-label="Pause Game"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border active:scale-[0.97] transition shrink-0 ${
              isFrostWorld
                ? 'border-sky-700/50 bg-[#10263a] text-sky-100 hover:bg-[#173652]'
                : 'border-emerald-700/45 bg-[#12261e] text-emerald-100 hover:bg-[#193329]'
            }`}
          >
            <Pause className="w-4 h-4" />
          </button>

          <div className="min-w-0 text-center flex-1">
            <div
              className={`text-[11px] sm:text-xs font-medium truncate ${
                isFrostWorld ? 'text-cyan-300' : 'text-amber-300'
              }`}
            >
              {isFrostWorld
                ? `Level ${level.id} · Stage ${level.orderInWorld}/20 · ${level.objectiveLabel}`
                : `Stage ${level.orderInWorld} · ${level.objectiveLabel}`}
            </div>
            <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
              {level.name}
            </h1>
          </div>

          <div
            className={`shrink-0 rounded-xl border px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-center ${
              remainingMoves <= 1 && status === 'playing'
                ? 'border-amber-400/70 bg-amber-500/20'
                : isFrostWorld
                ? 'border-sky-700/50 bg-[#10263a]'
                : 'border-emerald-700/45 bg-[#12261e]'
            }`}
          >
            <div
              className={`text-[9px] sm:text-[10px] leading-none ${
                isFrostWorld ? 'text-sky-200/80' : 'text-emerald-200/75'
              }`}
            >
              Moves Left
            </div>
            <div
              className={`font-mono-nums text-sm sm:text-base font-bold leading-tight mt-0.5 ${
                isFrostWorld ? 'text-cyan-200' : 'text-amber-300'
              }`}
            >
              {remainingMoves}
            </div>
          </div>
        </div>
      </header>

      {/* Main Playable Workspace */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 px-safe py-2.5 sm:py-5 grid grid-cols-1 landscape:grid-cols-12 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-7 items-start">
        {/* Left/Center: Chessboard & Turn Banner */}
        <div className="landscape:col-span-7 lg:col-span-7 flex flex-col items-center gap-2 sm:gap-3">
          {/* Turn & Check Status */}
          <div className="w-full max-w-[min(94vw,calc(100dvh-235px),460px)] landscape:max-w-[min(52vw,calc(100dvh-115px),460px)] lg:max-w-[min(54vw,calc(100dvh-155px),520px)] flex items-center justify-between gap-2 px-1 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-medium min-w-0">
              <span
                className={`w-3 h-3 rounded-full shrink-0 border ${
                  status === 'ai_thinking'
                    ? isFrostWorld
                      ? 'bg-slate-800 border-cyan-400'
                      : 'bg-slate-800 border-emerald-400'
                    : isFrostWorld
                    ? 'bg-sky-100 border-cyan-300'
                    : 'bg-amber-100 border-amber-400'
                }`}
              />
              <span className={`truncate ${isFrostWorld ? 'text-sky-50' : 'text-emerald-50'}`}>
                {status === 'ai_thinking'
                  ? 'Opponent Turn (Black)'
                  : status === 'victory'
                  ? 'Checkmate! Victory'
                  : status === 'defeat'
                  ? 'Puzzle Ended'
                  : 'Your Turn (White)'}
              </span>
              {positionStatus.isCheck && !positionStatus.isCheckmate && (
                <span className="inline-flex items-center gap-1 font-bold text-rose-300 shrink-0 ml-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Check!
                </span>
              )}
            </div>

            <span
              className={`text-[11px] sm:text-xs font-mono-nums shrink-0 ${
                isFrostWorld ? 'text-sky-200/80' : 'text-emerald-200/75'
              }`}
            >
              Used: {playerMovesUsed}/{level.moveLimit}
            </span>
          </div>

          <ChessBoard
            fen={fen}
            playerTurn={positionStatus.turn === 'w' && status === 'playing'}
            disabled={status !== 'playing' || isPaused}
            showCoordinates={settings.showCoordinates}
            animationsEnabled={settings.animationsEnabled}
            selectedSquare={selectedSquare}
            legalMoves={legalMoves}
            lastMove={lastMove}
            hintMove={hintHighlight ? { from: hintHighlight.from, to: hintHighlight.to } : null}
            checkedKingSquare={checkedKingSquare}
            isCheckmate={positionStatus.isCheckmate}
            environmentTiles={level.environmentTiles}
            boardTheme={isFrostWorld ? 'frost' : 'default'}
            onSelectSquare={handleSelectSquare}
            onExecuteMove={handleExecutePlayerMove}
          />

          {/* Hint Banner (when active) */}
          {hintHighlight && (
            <div
              className={`w-full max-w-[min(94vw,calc(100dvh-235px),460px)] landscape:max-w-[min(52vw,calc(100dvh-115px),460px)] lg:max-w-[min(54vw,calc(100dvh-155px),520px)] rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm flex items-start gap-2 ${
                isFrostWorld
                  ? 'border-cyan-300/45 bg-sky-500/15 text-sky-100'
                  : 'border-amber-400/45 bg-amber-500/15 text-amber-100'
              }`}
            >
              <Lightbulb
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isFrostWorld ? 'text-cyan-300' : 'text-amber-300'
                }`}
              />
              <div>
                <span
                  className={`font-semibold ${
                    isFrostWorld ? 'text-cyan-200' : 'text-amber-200'
                  }`}
                >
                  {level.hint.title}:{' '}
                </span>
                <span>{hintHighlight.text}</span>
              </div>
            </div>
          )}

          {/* Mobile Portrait Thumb-Zone Action Controls */}
          <div className="w-full max-w-[min(94vw,calc(100dvh-235px),460px)] landscape:hidden lg:hidden grid grid-cols-3 gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleHint}
              disabled={status !== 'playing'}
              className={`min-h-[48px] rounded-xl border px-2 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrostWorld
                  ? 'border-cyan-400/40 bg-[#10263a] text-cyan-200 hover:bg-[#163551]'
                  : 'border-amber-400/35 bg-[#152d24] text-amber-200 hover:bg-[#1b3a2e]'
              }`}
            >
              <Lightbulb
                className={`w-4 h-4 shrink-0 ${
                  isFrostWorld ? 'text-cyan-300' : 'text-amber-300'
                }`}
              />
              <span>Hint</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={turnSnapshots.length === 0}
              className={`min-h-[48px] rounded-xl border px-2 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrostWorld
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <Undo2
                className={`w-4 h-4 shrink-0 ${
                  isFrostWorld ? 'text-sky-300' : 'text-emerald-300'
                }`}
              />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className={`min-h-[48px] rounded-xl border px-2 font-semibold text-xs sm:text-sm active:scale-[0.98] transition flex items-center justify-center gap-1.5 ${
                isFrostWorld
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <RotateCcw
                className={`w-4 h-4 shrink-0 ${
                  isFrostWorld ? 'text-sky-300' : 'text-emerald-300'
                }`}
              />
              <span>Restart</span>
            </button>
          </div>
        </div>

        {/* Right Tactical Panel (Landscape / Desktop + Below Fold Portrait Info) */}
        <aside className="landscape:col-span-5 lg:col-span-5 space-y-3 sm:space-y-4 pb-safe pb-6 lg:pb-0">
          {/* Landscape & Desktop Action Controls */}
          <div className="hidden landscape:grid lg:grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleHint}
              disabled={status !== 'playing'}
              className={`min-h-[48px] rounded-xl border px-2 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrostWorld
                  ? 'border-cyan-400/40 bg-[#10263a] text-cyan-200 hover:bg-[#163551]'
                  : 'border-amber-400/35 bg-[#152d24] text-amber-200 hover:bg-[#1b3a2e]'
              }`}
            >
              <Lightbulb
                className={`w-4 h-4 shrink-0 ${
                  isFrostWorld ? 'text-cyan-300' : 'text-amber-300'
                }`}
              />
              <span>Hint</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={turnSnapshots.length === 0}
              className={`min-h-[48px] rounded-xl border px-2 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrostWorld
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <Undo2
                className={`w-4 h-4 shrink-0 ${
                  isFrostWorld ? 'text-sky-300' : 'text-emerald-300'
                }`}
              />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className={`min-h-[48px] rounded-xl border px-2 font-semibold text-xs sm:text-sm active:scale-[0.98] transition flex items-center justify-center gap-1.5 ${
                isFrostWorld
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <RotateCcw
                className={`w-4 h-4 shrink-0 ${
                  isFrostWorld ? 'text-sky-300' : 'text-emerald-300'
                }`}
              />
              <span>Restart</span>
            </button>
          </div>

          {/* Mission Card */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-2.5 ${
              isFrostWorld
                ? 'border-sky-800/50 bg-[#0d2033]/95'
                : 'border-emerald-800/45 bg-[#10221b]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                className={`font-display text-base sm:text-lg font-bold ${
                  isFrostWorld ? 'text-sky-100' : 'text-amber-100'
                }`}
              >
                Mission Brief
              </h2>
              <span
                className={`text-xs font-medium ${
                  isFrostWorld ? 'text-cyan-300' : 'text-emerald-300'
                }`}
              >
                {level.difficultyLabel}
              </span>
            </div>
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isFrostWorld ? 'text-sky-100/80' : 'text-emerald-100/80'
              }`}
            >
              {level.missionDescription}
            </p>
            <div
              className={`pt-2 border-t flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${
                isFrostWorld
                  ? 'border-sky-800/45 text-sky-200/80'
                  : 'border-emerald-800/40 text-emerald-200/75'
              }`}
            >
              <span>
                Objective: <strong className="text-white">{level.objectiveLabel}</strong>
              </span>
              <span>
                Hints Used:{' '}
                <strong
                  className={`font-mono-nums ${
                    isFrostWorld ? 'text-cyan-300' : 'text-amber-300'
                  }`}
                >
                  {hintsUsed}
                </strong>
              </span>
            </div>
          </div>

          {/* Move History */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 ${
              isFrostWorld
                ? 'border-sky-800/50 bg-[#0d2033]/95'
                : 'border-emerald-800/45 bg-[#10221b]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3
                className={`font-display text-base font-bold ${
                  isFrostWorld ? 'text-sky-100' : 'text-amber-100'
                }`}
              >
                Move Log
              </h3>
              <span
                className={`text-xs font-mono-nums ${
                  isFrostWorld ? 'text-sky-200/65' : 'text-emerald-200/65'
                }`}
              >
                {moveHistory.length} ply
              </span>
            </div>

            {moveHistory.length === 0 ? (
              <p
                className={`text-xs ${
                  isFrostWorld ? 'text-sky-200/70' : 'text-emerald-200/65'
                }`}
              >
                Tap or swipe a White piece to begin your tactical assault.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {Array.from({ length: Math.ceil(moveHistory.length / 2) }, (_, idx) => {
                  const whiteMove = moveHistory[idx * 2];
                  const blackMove = moveHistory[idx * 2 + 1];
                  return (
                    <div
                      key={idx}
                      className={`grid grid-cols-12 items-center text-xs font-mono-nums py-1 border-b last:border-0 ${
                        isFrostWorld ? 'border-sky-900/45' : 'border-emerald-900/40'
                      }`}
                    >
                      <span
                        className={`col-span-2 ${
                          isFrostWorld ? 'text-sky-300/65' : 'text-emerald-300/65'
                        }`}
                      >
                        {idx + 1}.
                      </span>
                      <span
                        className={`col-span-5 font-semibold ${
                          isFrostWorld ? 'text-sky-100' : 'text-amber-100'
                        }`}
                      >
                        {whiteMove?.san}
                      </span>
                      <span
                        className={`col-span-5 ${
                          isFrostWorld ? 'text-sky-200/80' : 'text-emerald-200/80'
                        }`}
                      >
                        {blackMove ? blackMove.san : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* VICTORY MODAL */}
      {status === 'victory' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 pt-safe pb-safe px-safe"
          role="dialog"
          aria-modal="true"
          aria-labelledby="victory-title"
        >
          <div
            className={`w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border p-5 sm:p-6 shadow-2xl text-center ${
              isFrostWorld
                ? 'border-cyan-300/55 bg-gradient-to-b from-[#12304a] to-[#081624]'
                : 'border-amber-400/50 bg-gradient-to-b from-[#163125] to-[#0e1e17]'
            }`}
          >
            <div
              className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center mb-3 ${
                isFrostWorld
                  ? 'bg-sky-400/20 border-cyan-300/45 text-cyan-200 shadow-[0_0_24px_rgba(56,189,248,0.28)]'
                  : 'bg-amber-400/20 border-amber-400/40 text-amber-300'
              }`}
            >
              {isFrostWorld ? <Snowflake className="w-7 h-7" /> : <Crown className="w-7 h-7" />}
            </div>

            <div
              className={`text-xs font-semibold tracking-wider uppercase ${
                isFrostWorld ? 'text-cyan-300' : 'text-emerald-300'
              }`}
            >
              {isFrostWorld
                ? `Level ${level.id} Complete`
                : `Stage ${level.orderInWorld} Complete`}
            </div>
            <h2
              id="victory-title"
              className={`font-display text-3xl font-extrabold mt-1 ${
                isFrostWorld ? 'text-sky-100' : 'text-amber-100'
              }`}
            >
              CHECKMATE!
            </h2>

            <div className="mt-5 flex items-center justify-center gap-3" aria-label={`Earned ${earnedStars} stars`}>
              {[1, 2, 3].map((starIndex) => (
                <Star
                  key={starIndex}
                  className={`w-9 h-9 transition-transform ${
                    starIndex <= earnedStars
                      ? 'fill-amber-400 text-amber-400 scale-110'
                      : isFrostWorld
                      ? 'text-sky-900'
                      : 'text-emerald-800'
                  }`}
                />
              ))}
            </div>

            <div
              className={`mt-5 rounded-xl border p-3.5 grid grid-cols-2 gap-3 text-xs ${
                isFrostWorld
                  ? 'border-sky-800/55 bg-[#081523]'
                  : 'border-emerald-800/50 bg-[#0c1a14]'
              }`}
            >
              <div>
                <div className={isFrostWorld ? 'text-sky-200/70' : 'text-emerald-200/70'}>
                  Moves Used
                </div>
                <div className="font-mono-nums text-base font-bold text-white mt-0.5">
                  {playerMovesUsed} / {level.moveLimit}
                </div>
              </div>
              <div>
                <div className={isFrostWorld ? 'text-sky-200/70' : 'text-emerald-200/70'}>
                  Hints Used
                </div>
                <div
                  className={`font-mono-nums text-base font-bold mt-0.5 ${
                    isFrostWorld ? 'text-cyan-300' : 'text-amber-300'
                  }`}
                >
                  {hintsUsed}
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {nextPlayableId !== null && canAdvanceToNextLevel ? (
                <button
                  type="button"
                  onClick={() => onSelectNextLevel(nextPlayableId)}
                  className={`w-full min-h-[50px] rounded-xl font-display font-bold text-sm tracking-wide transition flex items-center justify-center gap-2 ${
                    isFrostWorld
                      ? 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  <span>Next Level</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : onAdvanceToNextBoss ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onAdvanceToNextBoss();
                  }}
                  className={`w-full min-h-[50px] rounded-xl font-display font-bold text-sm tracking-wide transition flex items-center justify-center gap-2 ${
                    isFrostWorld
                      ? 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  <span>{nextBossLabel ?? 'Next Stage'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : null}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className={`min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                    isFrostWorld
                      ? 'border-sky-500/45 bg-[#12314a] text-sky-100 hover:bg-[#194060]'
                      : 'border-emerald-600/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={onExitToWorldMap}
                  className={`min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                    isFrostWorld
                      ? 'border-sky-500/45 bg-[#12314a] text-sky-100 hover:bg-[#194060]'
                      : 'border-emerald-600/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                  }`}
                >
                  <MapIcon className="w-4 h-4" />
                  <span>World Map</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DEFEAT MODAL */}
      {status === 'defeat' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 pt-safe pb-safe px-safe"
          role="dialog"
          aria-modal="true"
          aria-labelledby="defeat-title"
        >
          <div className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-rose-500/45 bg-gradient-to-b from-[#291418] to-[#140d0f] p-5 sm:p-6 shadow-2xl text-center">
            <div className="w-13 h-13 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 mb-3">
              <Flag className="w-6 h-6" />
            </div>
            <h2 id="defeat-title" className="font-display text-2xl font-bold text-rose-100">
              Puzzle Failed
            </h2>
            <p className="mt-2 text-sm text-rose-100/85 leading-relaxed">
              {describeDefeatReason(defeatReason)}
            </p>
            <p className="mt-2 text-xs text-rose-200/70 font-mono-nums">
              Moves used: {playerMovesUsed} / {level.moveLimit} · Remaining: {remainingMoves}
            </p>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={handleRestart}
                className="w-full min-h-[50px] rounded-xl bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide hover:bg-amber-300 transition flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Level</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={turnSnapshots.length === 0}
                  className="min-h-[46px] rounded-xl border border-rose-400/30 bg-rose-950/40 text-sm font-semibold text-rose-100 hover:bg-rose-900/50 disabled:opacity-45 transition flex items-center justify-center gap-1.5"
                >
                  <Undo2 className="w-4 h-4" />
                  <span>Undo Turn</span>
                </button>
                <button
                  type="button"
                  onClick={onExitToWorldMap}
                  className="min-h-[46px] rounded-xl border border-rose-400/30 bg-rose-950/40 text-sm font-semibold text-rose-100 hover:bg-rose-900/50 transition flex items-center justify-center gap-1.5"
                >
                  <MapIcon className="w-4 h-4" />
                  <span>World Map</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {isPaused && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 pt-safe pb-safe px-safe"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
        >
          <div
            className={`w-full max-w-xs max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border p-5 sm:p-6 shadow-2xl text-center ${
              isFrostWorld
                ? 'border-sky-600/45 bg-[#0c2135]'
                : 'border-emerald-700/45 bg-[#10221b]'
            }`}
          >
            <h2
              id="pause-title"
              className={`font-display text-2xl font-bold ${
                isFrostWorld ? 'text-sky-100' : 'text-amber-100'
              }`}
            >
              Paused
            </h2>
            <p
              className={`text-xs mt-1 ${
                isFrostWorld ? 'text-sky-200/75' : 'text-emerald-200/75'
              }`}
            >
              {isFrostWorld
                ? `Level ${level.id} · ${level.name}`
                : `Stage ${level.orderInWorld} · ${level.name}`}
            </p>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className={`w-full min-h-[48px] rounded-xl font-display font-bold text-sm tracking-wide transition ${
                  isFrostWorld
                    ? 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                Resume
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className={`w-full min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-2 ${
                  isFrostWorld
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : 'border-emerald-700/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  onOpenSettings();
                }}
                className={`w-full min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-2 ${
                  isFrostWorld
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : 'border-emerald-700/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onExitToWorldMap}
                className={`w-full min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-2 ${
                  isFrostWorld
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : 'border-emerald-700/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                }`}
              >
                <MapIcon className="w-4 h-4" />
                <span>Back to Map</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function describeDefeatReason(reason: DefeatReason | null): string {
  switch (reason) {
    case 'move_limit_exhausted':
      return 'Move limit exhausted without checkmating the Black King.';
    case 'player_checkmated':
      return 'Your White King was checkmated by the opponent.';
    case 'draw_stalemate':
      return 'The position ended in stalemate. A draw does not defeat the enemy King.';
    case 'draw_insufficient':
      return 'Insufficient material remains to deliver checkmate.';
    case 'draw_repetition':
      return 'Draw by threefold repetition.';
    case 'draw_fifty_move':
      return 'Draw by the fifty-move rule.';
    case 'mate_unreachable':
      return 'Forced checkmate is no longer reachable within the remaining moves.';
    default:
      return 'The puzzle objective was not completed.';
  }
}
