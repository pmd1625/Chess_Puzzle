import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Clock,
  Crown,
  Flame,
  Map as MapIcon,
  Moon,
  Pause,
  RotateCcw,
  Settings,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Swords,
  Undo2,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  executeChessMove,
  findKingSquare,
  getLegalMovesForSquare,
  getPositionStatus,
} from '../engine/chessEngine';
import { selectOpponentMove } from '../engine/opponentAI';
import { evaluateBlackTurnForcedMate } from '../engine/puzzleVerifier';
import { calculateBossStars } from '../storage/saveSystem';
import type {
  BossBattleDefinition,
  BossPuzzle,
  MoveRecord,
  PlayerSettings,
  TurnSnapshot,
} from '../types/game';
import { ChessBoard } from './ChessBoard';
import { FrostAtmosphere } from './FrostAtmosphere';

type BossPhase =
  | 'playing'
  | 'ai_thinking'
  | 'wrong_resetting'
  | 'puzzle_cleared'
  | 'final_finishing'
  | 'victory'
  | 'defeat';

interface BossBattleScreenProps {
  boss: BossBattleDefinition;
  settings: PlayerSettings;
  nextStageLabel?: string;
  onAdvanceToNextStage?: () => void;
  onBossVictory: (starsEarned: number, timeRemainingSec: number) => void;
  onExitToWorldMap: () => void;
  onOpenSettings: () => void;
}

const SHATTER_SHARDS = [
  { tx: '-54px', ty: '-48px', color: 'bg-emerald-400', size: 'w-2.5 h-2.5' },
  { tx: '48px', ty: '-52px', color: 'bg-amber-300', size: 'w-2 h-2' },
  { tx: '-64px', ty: '14px', color: 'bg-amber-400', size: 'w-2 h-2' },
  { tx: '62px', ty: '18px', color: 'bg-emerald-300', size: 'w-2.5 h-2.5' },
  { tx: '-36px', ty: '52px', color: 'bg-emerald-400', size: 'w-2 h-2' },
  { tx: '40px', ty: '50px', color: 'bg-amber-300', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '-66px', color: 'bg-amber-200', size: 'w-3 h-3' },
  { tx: '-22px', ty: '-58px', color: 'bg-emerald-200', size: 'w-1.5 h-1.5' },
  { tx: '26px', ty: '60px', color: 'bg-emerald-300', size: 'w-1.5 h-1.5' },
  { tx: '-56px', ty: '-14px', color: 'bg-amber-300', size: 'w-2 h-2' },
  { tx: '58px', ty: '-16px', color: 'bg-emerald-400', size: 'w-2 h-2' },
  { tx: '0px', ty: '64px', color: 'bg-amber-400', size: 'w-2 h-2' },
];

const FROST_SHARDS = [
  { tx: '-58px', ty: '-52px', color: 'bg-cyan-300', size: 'w-3 h-3' },
  { tx: '52px', ty: '-56px', color: 'bg-sky-200', size: 'w-2.5 h-2.5' },
  { tx: '-68px', ty: '12px', color: 'bg-white', size: 'w-2.5 h-2.5' },
  { tx: '66px', ty: '16px', color: 'bg-cyan-400', size: 'w-3 h-3' },
  { tx: '-40px', ty: '58px', color: 'bg-sky-300', size: 'w-2.5 h-2.5' },
  { tx: '44px', ty: '54px', color: 'bg-white', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '-72px', color: 'bg-cyan-200', size: 'w-3.5 h-3.5' },
  { tx: '-24px', ty: '-62px', color: 'bg-sky-400', size: 'w-2 h-2' },
  { tx: '28px', ty: '64px', color: 'bg-cyan-300', size: 'w-2 h-2' },
  { tx: '-60px', ty: '-18px', color: 'bg-sky-200', size: 'w-2.5 h-2.5' },
  { tx: '62px', ty: '-18px', color: 'bg-cyan-300', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '68px', color: 'bg-sky-300', size: 'w-2.5 h-2.5' },
];

const SAND_SHARDS = [
  { tx: '-56px', ty: '-50px', color: 'bg-amber-300', size: 'w-3 h-3' },
  { tx: '50px', ty: '-54px', color: 'bg-teal-300', size: 'w-2.5 h-2.5' },
  { tx: '-66px', ty: '14px', color: 'bg-yellow-200', size: 'w-2.5 h-2.5' },
  { tx: '64px', ty: '18px', color: 'bg-amber-400', size: 'w-3 h-3' },
  { tx: '-38px', ty: '54px', color: 'bg-teal-400', size: 'w-2.5 h-2.5' },
  { tx: '42px', ty: '52px', color: 'bg-amber-200', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '-70px', color: 'bg-amber-300', size: 'w-3.5 h-3.5' },
  { tx: '-24px', ty: '-60px', color: 'bg-teal-200', size: 'w-2 h-2' },
  { tx: '28px', ty: '62px', color: 'bg-amber-400', size: 'w-2 h-2' },
  { tx: '-58px', ty: '-16px', color: 'bg-amber-200', size: 'w-2.5 h-2.5' },
  { tx: '60px', ty: '-18px', color: 'bg-teal-300', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '66px', color: 'bg-amber-300', size: 'w-2.5 h-2.5' },
];

const OBSIDIAN_SHARDS = [
  { tx: '-58px', ty: '-52px', color: 'bg-purple-400', size: 'w-3 h-3' },
  { tx: '52px', ty: '-56px', color: 'bg-fuchsia-300', size: 'w-2.5 h-2.5' },
  { tx: '-68px', ty: '12px', color: 'bg-rose-400', size: 'w-2.5 h-2.5' },
  { tx: '66px', ty: '16px', color: 'bg-violet-300', size: 'w-3 h-3' },
  { tx: '-40px', ty: '58px', color: 'bg-purple-300', size: 'w-2.5 h-2.5' },
  { tx: '44px', ty: '54px', color: 'bg-fuchsia-400', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '-72px', color: 'bg-violet-200', size: 'w-3.5 h-3.5' },
  { tx: '-24px', ty: '-62px', color: 'bg-purple-500', size: 'w-2 h-2' },
  { tx: '28px', ty: '64px', color: 'bg-rose-300', size: 'w-2 h-2' },
  { tx: '-60px', ty: '-18px', color: 'bg-violet-300', size: 'w-2.5 h-2.5' },
  { tx: '62px', ty: '-18px', color: 'bg-purple-400', size: 'w-2.5 h-2.5' },
  { tx: '0px', ty: '68px', color: 'bg-fuchsia-300', size: 'w-2.5 h-2.5' },
];

export const BossBattleScreen: React.FC<BossBattleScreenProps> = ({
  boss,
  settings,
  nextStageLabel,
  onAdvanceToNextStage,
  onBossVictory,
  onExitToWorldMap,
  onOpenSettings,
}) => {
  const theme = boss.visualTheme ?? 'forest';
  const isFrost = theme === 'frost';
  const isFrozenCastleBoss = isFrost && boss.worldId === 'frozen-castle';
  const isSand = theme === 'sand';
  const isObsidian = theme === 'obsidian';
  const totalPuzzles = boss.puzzles.length;
  const initialTimeMs = boss.totalTimeSeconds * 1000;
  const targetTotalSteps = useMemo(
    () => boss.puzzles.reduce((sum, p) => sum + p.expectedSteps, 0),
    [boss.puzzles]
  );

  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const [fen, setFen] = useState(boss.puzzles[0].initialFen);
  const [puzzleWhiteMovesUsed, setPuzzleWhiteMovesUsed] = useState(0);
  const [completedSteps, setCompletedSteps] = useState(0);
  const [wrongMovesCount, setWrongMovesCount] = useState(0);
  const [bossHp, setBossHp] = useState(totalPuzzles);
  const [remainingMs, setRemainingMs] = useState(initialTimeMs);
  const [phase, setPhase] = useState<BossPhase>('playing');
  const [isPaused, setIsPaused] = useState(false);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [wrongSquare, setWrongSquare] = useState<Square | null>(null);
  const [moveHistory, setMoveHistory] = useState<MoveRecord[]>([]);
  const [turnSnapshots, setTurnSnapshots] = useState<TurnSnapshot[]>([]);

  const [penaltyBadgeKey, setPenaltyBadgeKey] = useState(0);
  const [showPenaltyBadge, setShowPenaltyBadge] = useState(false);
  const [bossHitEffect, setBossHitEffect] = useState<'none' | 'hit' | 'shatter'>('none');
  const [beamKey, setBeamKey] = useState(0);
  const [showBeam, setShowBeam] = useState<'none' | 'normal' | 'critical'>('none');
  const [screenShakeKey, setScreenShakeKey] = useState(0);
  const [bossPortraitFailed, setBossPortraitFailed] = useState(false);
  const [earnedStars, setEarnedStars] = useState(0);
  const [finalTimeRemainingSec, setFinalTimeRemainingSec] = useState(0);
  const [defeatReasonText, setDefeatReasonText] = useState(
    'Time expired before defeating the Boss.'
  );

  // Authoritative refs for single-source clock & timeout management
  const remainingMsRef = useRef(initialTimeMs);
  const lastTickRef = useRef<number | null>(null);
  const isTimerFrozenRef = useRef(false);
  const attemptLockedRef = useRef(false);
  const aiTimeoutRef = useRef<number | null>(null);
  const flowTimeoutsRef = useRef<number[]>([]);

  const currentPuzzle = boss.puzzles[puzzleIndex] ?? boss.puzzles[0];
  const totalSteps = completedSteps + moveHistory.length;

  const clearAiTimeout = useCallback(() => {
    if (aiTimeoutRef.current !== null) {
      window.clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }
  }, []);

  const clearAllTimeouts = useCallback(() => {
    clearAiTimeout();
    for (const id of flowTimeoutsRef.current) {
      window.clearTimeout(id);
    }
    flowTimeoutsRef.current = [];
  }, [clearAiTimeout]);

  const scheduleFlowTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      flowTimeoutsRef.current = flowTimeoutsRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    flowTimeoutsRef.current.push(id);
  }, []);

  const triggerTimeoutDefeat = useCallback(
    (reason = 'The 90-second battle timer reached 0:00.') => {
      clearAllTimeouts();
      isTimerFrozenRef.current = true;
      attemptLockedRef.current = true;
      remainingMsRef.current = 0;
      setRemainingMs(0);
      setDefeatReasonText(reason);
      setPhase('defeat');
      soundEngine.playDefeat();
    },
    [clearAllTimeouts]
  );

  /**
   * Initializes a single puzzle board (used on battle start, puzzle advance,
   * wrong-move retry, and single-puzzle Restart). Never touches the 90s timer
   * or previous puzzles' progress.
   */
  const initPuzzleBoard = useCallback(
    (puzzle: BossPuzzle) => {
      clearAiTimeout();
      attemptLockedRef.current = false;
      setFen(puzzle.initialFen);
      setPuzzleWhiteMovesUsed(0);
      setSelectedSquare(null);
      setLegalMoves([]);
      setLastMove(null);
      setWrongSquare(null);
      setMoveHistory([]);
      setTurnSnapshots([]);

      const chess = new Chess(puzzle.initialFen);
      const blackStarts = puzzle.firstMover === 'b' || chess.turn() === 'b';

      if (blackStarts) {
        setPhase('ai_thinking');
        const openingDelay = settings.animationsEnabled ? 300 : 100;

        aiTimeoutRef.current = window.setTimeout(() => {
          aiTimeoutRef.current = null;
          if (isTimerFrozenRef.current || remainingMsRef.current <= 0) return;

          const legalMoves = chess.moves({ verbose: true });
          const targetMove =
            (puzzle.openingBlackMoveSan
              ? legalMoves.find((m) => m.san === puzzle.openingBlackMoveSan)
              : undefined) ??
            selectOpponentMove(puzzle.initialFen, 'hard') ??
            legalMoves[0];

          if (!targetMove) {
            setPhase('playing');
            return;
          }

          const openingResult = executeChessMove(
            puzzle.initialFen,
            targetMove.from,
            targetMove.to,
            targetMove.promotion
          );

          if (!openingResult.valid || !openingResult.move) {
            setPhase('playing');
            return;
          }

          const openingRecord: MoveRecord = {
            ply: 1,
            color: 'b',
            san: openingResult.move.san,
            from: openingResult.move.from,
            to: openingResult.move.to,
            piece: openingResult.move.piece,
            captured: openingResult.move.captured,
            promotion: openingResult.move.promotion,
          };

          setFen(openingResult.fen);
          setLastMove({ from: openingResult.move.from, to: openingResult.move.to });
          setMoveHistory([openingRecord]);
          setTurnSnapshots([]);

          if (openingResult.move.captured) {
            soundEngine.playCapture();
          } else {
            soundEngine.playMove();
          }
          if (openingResult.isCheck) {
            soundEngine.playCheck();
          }

          setPhase('playing');
        }, openingDelay);
      } else {
        setPhase('playing');
      }
    },
    [clearAiTimeout, settings.animationsEnabled]
  );

  const resetFullBossBattle = useCallback(() => {
    clearAllTimeouts();
    remainingMsRef.current = initialTimeMs;
    lastTickRef.current = performance.now();
    isTimerFrozenRef.current = false;
    attemptLockedRef.current = false;

    setPuzzleIndex(0);
    setCompletedSteps(0);
    setWrongMovesCount(0);
    setBossHp(boss.puzzles.length);
    setRemainingMs(initialTimeMs);
    setIsPaused(false);
    setShowPenaltyBadge(false);
    setBossHitEffect('none');
    setShowBeam('none');
    setEarnedStars(0);
    setFinalTimeRemainingSec(0);
    initPuzzleBoard(boss.puzzles[0]);
  }, [boss.puzzles, clearAllTimeouts, initPuzzleBoard, initialTimeMs]);

  useEffect(() => {
    resetFullBossBattle();
    return () => clearAllTimeouts();
  }, [boss.id, resetFullBossBattle, clearAllTimeouts]);

  /**
   * Single unified 90s countdown clock:
   * - Continues running during Undo, Restart current puzzle, Wrong Move reset, and Puzzle 1–4 transitions
   * - Pauses ONLY while Pause modal is open
   * - Stops immediately on Puzzle 5 checkmate or Defeat
   */
  useEffect(() => {
    const shouldTick =
      !isPaused &&
      !isTimerFrozenRef.current &&
      phase !== 'final_finishing' &&
      phase !== 'victory' &&
      phase !== 'defeat';

    if (!shouldTick) {
      lastTickRef.current = null;
      return;
    }

    lastTickRef.current = performance.now();
    const intervalId = window.setInterval(() => {
      if (isTimerFrozenRef.current) return;
      const now = performance.now();
      const prev = lastTickRef.current ?? now;
      lastTickRef.current = now;
      const delta = Math.max(0, now - prev);
      const nextRemaining = Math.max(0, remainingMsRef.current - delta);
      remainingMsRef.current = nextRemaining;
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0) {
        triggerTimeoutDefeat('The 90-second battle timer reached 0:00.');
      }
    }, 100);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isPaused, phase, triggerTimeoutDefeat]);

  const positionStatus = useMemo(() => getPositionStatus(fen), [fen]);
  const checkedKingSquare = useMemo(
    () => (positionStatus.isCheck ? findKingSquare(fen, positionStatus.turn) : null),
    [fen, positionStatus.isCheck, positionStatus.turn]
  );

  const handleSelectSquare = (square: Square) => {
    if (phase !== 'playing' || isPaused || attemptLockedRef.current) return;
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

  const handleWrongMove = useCallback(
    (badSquare: Square) => {
      if (attemptLockedRef.current || isTimerFrozenRef.current) return;
      attemptLockedRef.current = true;
      clearAiTimeout();

      soundEngine.playWrongMove();
      setWrongMovesCount((c) => c + 1);
      setWrongSquare(badSquare);
      setShowPenaltyBadge(true);
      setPenaltyBadgeKey((k) => k + 1);
      setPhase('wrong_resetting');

      const penaltyMs = boss.wrongMovePenaltySeconds * 1000;
      const nextRemaining = Math.max(0, remainingMsRef.current - penaltyMs);
      remainingMsRef.current = nextRemaining;
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0) {
        scheduleFlowTimeout(() => {
          triggerTimeoutDefeat('Wrong move penalty (-10s) depleted your remaining battle time.');
        }, 420);
        return;
      }

      scheduleFlowTimeout(() => {
        setShowPenaltyBadge(false);
      }, 1350);

      // After ~0.8s, restore ONLY the current puzzle's starting board; timer keeps running
      scheduleFlowTimeout(() => {
        if (isTimerFrozenRef.current || remainingMsRef.current <= 0) return;
        initPuzzleBoard(currentPuzzle);
      }, 800);
    },
    [
      boss.wrongMovePenaltySeconds,
      clearAiTimeout,
      currentPuzzle,
      initPuzzleBoard,
      scheduleFlowTimeout,
      triggerTimeoutDefeat,
    ]
  );

  const handlePuzzleCheckmate = useCallback(
    (puzzleStepsCompleted: number, wrongCountSnapshot: number) => {
      attemptLockedRef.current = true;
      clearAiTimeout();
      const isFinalPuzzle = puzzleIndex >= totalPuzzles - 1;

      if (isFinalPuzzle) {
        // Immediately stop timer before the 2.4s finishing animation
        isTimerFrozenRef.current = true;
        const frozenSec = Math.max(1, Math.ceil(remainingMsRef.current / 1000));
        setFinalTimeRemainingSec(frozenSec);

        const stars = calculateBossStars(frozenSec, wrongCountSnapshot);
        setEarnedStars(stars);

        soundEngine.playBossDefeat();
        setPhase('final_finishing');
        setBossHp(0);
        setShowBeam('critical');
        setBeamKey((k) => k + 1);
        setBossHitEffect('shatter');
        setScreenShakeKey((k) => k + 1);

        onBossVictory(stars, frozenSec);

        scheduleFlowTimeout(() => {
          setShowBeam('none');
          setPhase('victory');
        }, 2400);
      } else {
        soundEngine.playCheckmate();
        soundEngine.playBossHit();

        setPhase('puzzle_cleared');
        setBossHp((hp) => Math.max(0, hp - 1));
        setShowBeam('normal');
        setBeamKey((k) => k + 1);
        setBossHitEffect('hit');
        setScreenShakeKey((k) => k + 1);

        const nextIdx = puzzleIndex + 1;
        const nextPuzzle = boss.puzzles[nextIdx];

        scheduleFlowTimeout(() => {
          setBossHitEffect('none');
          setShowBeam('none');
        }, 720);

        scheduleFlowTimeout(() => {
          if (isTimerFrozenRef.current || remainingMsRef.current <= 0) return;
          setCompletedSteps((c) => c + puzzleStepsCompleted);
          setPuzzleIndex(nextIdx);
          initPuzzleBoard(nextPuzzle);
        }, 1050);
      }
    },
    [
      boss.puzzles,
      clearAiTimeout,
      initPuzzleBoard,
      onBossVictory,
      puzzleIndex,
      scheduleFlowTimeout,
      totalPuzzles,
    ]
  );

  const handleExecutePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (phase !== 'playing' || isPaused || attemptLockedRef.current) return;
    if (positionStatus.turn !== 'w') return;

    // Snapshot before White's move so Undo cleanly reverts both White + Black moves
    const snapshotBeforeTurn: TurnSnapshot = {
      fen,
      playerMovesUsed: puzzleWhiteMovesUsed,
      lastMove,
      moveHistory,
    };

    const playerResult = executeChessMove(fen, from, to, promotion);
    // Illegal chess moves do NOT trigger the -10s penalty
    if (!playerResult.valid || !playerResult.move) return;

    const newWhiteMovesUsed = puzzleWhiteMovesUsed + 1;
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
    setFen(playerResult.fen);
    setPuzzleWhiteMovesUsed(newWhiteMovesUsed);
    setLastMove({ from: playerResult.move.from, to: playerResult.move.to });
    setMoveHistory(nextHistory);
    setTurnSnapshots((prev) => [...prev, snapshotBeforeTurn]);

    if (playerResult.move.captured) {
      soundEngine.playCapture();
    } else {
      soundEngine.playMove();
    }

    // 1. Check immediate real Checkmate
    if (playerResult.isCheckmate) {
      handlePuzzleCheckmate(nextHistory.length, wrongMovesCount);
      return;
    }

    // 2. Check Draw / Stalemate or White move budget exhausted without mate -> Wrong Move (-10s)
    const remainingWhiteMoves = currentPuzzle.maxWhiteMoves - newWhiteMovesUsed;
    if (playerResult.isStalemate || playerResult.isDraw || remainingWhiteMoves <= 0) {
      handleWrongMove(playerResult.move.to);
      return;
    }

    // 3. Verify forced checkmate still exists against ALL legal Black defenses
    const evaluation = evaluateBlackTurnForcedMate(playerResult.fen, remainingWhiteMoves);
    if (!evaluation.forcesMate) {
      handleWrongMove(playerResult.move.to);
      return;
    }

    if (playerResult.isCheck) {
      soundEngine.playCheck();
    }

    // 4. Trigger Opponent AI legal defensive response (+1 step)
    setPhase('ai_thinking');
    const aiDelay = settings.animationsEnabled ? 340 : 110;
    const whiteMoveDestSquare = playerResult.move.to;

    aiTimeoutRef.current = window.setTimeout(() => {
      aiTimeoutRef.current = null;
      if (isTimerFrozenRef.current || attemptLockedRef.current) return;

      const chosenAiMove =
        evaluation.bestDefensiveMove ?? selectOpponentMove(playerResult.fen, 'hard');
      if (!chosenAiMove) {
        handleWrongMove(whiteMoveDestSquare);
        return;
      }

      const aiResult = executeChessMove(
        playerResult.fen,
        chosenAiMove.from,
        chosenAiMove.to,
        chosenAiMove.promotion
      );

      if (!aiResult.valid || !aiResult.move) {
        setPhase('playing');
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

      if (aiResult.isCheckmate || aiResult.isStalemate || aiResult.isDraw) {
        handleWrongMove(aiResult.move.to);
        return;
      }

      if (aiResult.isCheck) {
        soundEngine.playCheck();
      }

      setPhase('playing');
    }, aiDelay);
  };

  /**
   * Undo reverses both White's move and Black's reply in the current puzzle.
   * Never refunds elapsed battle time.
   */
  const handleUndo = () => {
    if (
      isPaused ||
      attemptLockedRef.current ||
      turnSnapshots.length === 0 ||
      (phase !== 'playing' && phase !== 'ai_thinking')
    ) {
      return;
    }
    clearAiTimeout();
    soundEngine.playClick();

    const prev = turnSnapshots[turnSnapshots.length - 1];
    setTurnSnapshots((list) => list.slice(0, -1));
    setFen(prev.fen);
    setPuzzleWhiteMovesUsed(prev.playerMovesUsed);
    setLastMove(prev.lastMove);
    setMoveHistory(prev.moveHistory);
    setSelectedSquare(null);
    setLegalMoves([]);
    setWrongSquare(null);
    setPhase('playing');
  };

  /**
   * Restart resets ONLY the current puzzle back to its starting FEN,
   * never resetting the 90s countdown timer or cleared puzzles.
   */
  const handleRestartCurrentPuzzle = () => {
    if (
      attemptLockedRef.current ||
      phase === 'wrong_resetting' ||
      phase === 'puzzle_cleared' ||
      phase === 'final_finishing' ||
      phase === 'victory' ||
      phase === 'defeat'
    ) {
      return;
    }
    soundEngine.playClick();
    setIsPaused(false);
    initPuzzleBoard(currentPuzzle);
  };

  const canUndo =
    !isPaused &&
    turnSnapshots.length > 0 &&
    (phase === 'playing' || phase === 'ai_thinking') &&
    !attemptLockedRef.current;

  const canRestartPuzzle =
    !attemptLockedRef.current &&
    (phase === 'playing' || phase === 'ai_thinking');

  const formattedTime = formatCountdown(remainingMs);
  const isTimeUrgent = remainingMs <= 20_000 && phase !== 'victory' && phase !== 'final_finishing';
  const boardHighlight =
    phase === 'final_finishing'
      ? 'critical'
      : phase === 'puzzle_cleared'
      ? 'success'
      : 'none';

  return (
    <div
      key={screenShakeKey > 0 ? `arena-shake-${screenShakeKey}` : 'arena-steady'}
      className={`relative min-h-[100dvh] w-full overflow-x-hidden text-slate-100 flex flex-col ${
        isFrost
          ? 'bg-gradient-to-b from-[#0b1f33] via-[#071422] to-[#040a12]'
          : isSand
          ? 'bg-gradient-to-b from-[#2b1c0c] via-[#1a1007] to-[#0c0703]'
          : isObsidian
          ? 'bg-gradient-to-b from-[#1a102b] via-[#10091c] to-[#06030b]'
          : 'bg-gradient-to-b from-[#0e221a] via-[#08130f] to-[#050b09]'
      } ${screenShakeKey > 0 ? 'animate-boss-shake' : ''}`}
    >
      {isFrozenCastleBoss && (
        <FrostAtmosphere variant="boss" animationsEnabled={settings.animationsEnabled} />
      )}
      {/* Top Boss Battle Bar: Pause, Boss HP (5 segments), Unified 90s Timer */}
      <header
        className={`sticky top-0 z-30 pt-safe px-safe backdrop-blur-md border-b ${
          isFrost
            ? 'bg-[#071320]/94 border-sky-800/45'
            : isSand
            ? 'bg-[#1a1007]/94 border-amber-700/45'
            : isObsidian
            ? 'bg-[#0f081a]/94 border-purple-700/45'
            : 'bg-[#08130f]/94 border-emerald-800/45'
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setIsPaused(true);
            }}
            disabled={phase === 'final_finishing' || phase === 'victory' || phase === 'defeat'}
            aria-label="Pause Boss Battle"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border active:scale-[0.97] disabled:opacity-50 transition shrink-0 ${
              isFrost
                ? 'border-sky-700/50 bg-[#10263a] text-sky-100 hover:bg-[#173652]'
                : isSand
                ? 'border-amber-700/50 bg-[#2b1b0c] text-amber-100 hover:bg-[#3a2510]'
                : isObsidian
                ? 'border-purple-700/50 bg-[#1d1130] text-purple-100 hover:bg-[#291844]'
                : 'border-emerald-700/45 bg-[#12261e] text-emerald-100 hover:bg-[#193329]'
            }`}
          >
            <Pause className="w-4 h-4" />
          </button>

          {/* Boss Portrait & 5-Segment HP Bar */}
          <div
            className={`relative flex-1 min-w-0 flex items-center gap-2.5 sm:gap-3 border rounded-2xl px-2.5 sm:px-3.5 py-1.5 ${
              isFrost
                ? 'bg-[#0c2135]/90 border-sky-600/40'
                : isSand
                ? 'bg-[#26180a]/90 border-amber-600/40'
                : isObsidian
                ? 'bg-[#190f29]/90 border-purple-600/40'
                : 'bg-[#0f221a]/90 border-emerald-700/40'
            }`}
          >
            <div className="relative w-10 h-10 sm:w-11 sm:h-11 shrink-0">
              <div
                className={`relative w-full h-full rounded-xl overflow-hidden border ${
                  isFrost
                    ? 'bg-[#071422]'
                    : isSand
                    ? 'bg-[#1a1007]'
                    : isObsidian
                    ? 'bg-[#0f081a]'
                    : 'bg-[#08130f]'
                } ${
                  bossHitEffect === 'shatter'
                    ? isFrost
                      ? 'border-cyan-200 shadow-[0_0_28px_rgba(56,189,248,0.95)] animate-boss-ice-vanish'
                      : isSand
                      ? 'border-amber-200 shadow-[0_0_28px_rgba(245,158,11,0.95)] animate-boss-sand-vanish'
                      : isObsidian
                      ? 'border-purple-200 shadow-[0_0_28px_rgba(168,85,247,0.95)] animate-boss-obsidian-vanish'
                      : 'border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.9)] animate-boss-vanish'
                    : bossHitEffect === 'hit'
                    ? isFrost
                      ? 'border-cyan-300 shadow-[0_0_20px_rgba(56,189,248,0.85)] animate-boss-ice-recoil'
                      : isSand
                      ? 'border-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.85)] animate-boss-sand-recoil'
                      : isObsidian
                      ? 'border-purple-300 shadow-[0_0_20px_rgba(168,85,247,0.85)] animate-boss-obsidian-recoil'
                      : 'border-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.8)] animate-boss-recoil'
                    : isFrost
                    ? 'border-sky-300/60 shadow-[0_0_12px_rgba(56,189,248,0.22)]'
                    : isSand
                    ? 'border-amber-300/60 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                    : isObsidian
                    ? 'border-purple-300/60 shadow-[0_0_12px_rgba(168,85,247,0.25)]'
                    : 'border-amber-400/50'
                }`}
              >
                {boss.bossPortraitUrl && !bossPortraitFailed ? (
                  <img
                    src={boss.bossPortraitUrl}
                    alt={boss.bossName}
                    referrerPolicy="no-referrer"
                    onError={() => setBossPortraitFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className={`w-full h-full flex items-center justify-center ${
                      isFrost
                        ? 'text-sky-300'
                        : isSand
                        ? 'text-amber-300'
                        : isObsidian
                        ? 'text-purple-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {isFrost ? (
                      <Snowflake className="w-5 h-5" />
                    ) : isSand ? (
                      <Sun className="w-5 h-5" />
                    ) : isObsidian ? (
                      <Moon className="w-5 h-5" />
                    ) : (
                      <Crown className="w-5 h-5" />
                    )}
                  </div>
                )}

                {isFrost && (bossHitEffect === 'hit' || bossHitEffect === 'shatter') && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-xl border-2 border-cyan-200/90 bg-[linear-gradient(135deg,rgba(224,242,254,0.42)_0%,transparent_42%,rgba(56,189,248,0.38)_50%,transparent_58%,rgba(186,230,253,0.42)_100%)] animate-frost-crack"
                  />
                )}
              </div>

              {/* Boss Shatter Energy Particles on Puzzle 5 Final Strike */}
              {bossHitEffect === 'shatter' && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
                  {(isFrost || isSand || isObsidian) && (
                    <span
                      aria-hidden="true"
                      className={`absolute w-12 h-12 rounded-full border-2 animate-boss-ice-ring ${
                        isFrost
                          ? 'border-cyan-200 shadow-[0_0_18px_rgba(125,211,252,0.9)]'
                          : isSand
                          ? 'border-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.9)]'
                          : 'border-purple-200 shadow-[0_0_18px_rgba(192,132,252,0.9)]'
                      }`}
                    />
                  )}
                  {(isFrost
                    ? FROST_SHARDS
                    : isSand
                    ? SAND_SHARDS
                    : isObsidian
                    ? OBSIDIAN_SHARDS
                    : SHATTER_SHARDS
                  ).map((shard, idx) => (
                    <span
                      key={idx}
                      aria-hidden="true"
                      style={
                        {
                          '--tx': shard.tx,
                          '--ty': shard.ty,
                        } as React.CSSProperties
                      }
                      className={`absolute ${
                        isFrost || isSand || isObsidian
                          ? 'rounded-[2px] animate-boss-ice-shard'
                          : 'rounded-full animate-boss-shard'
                      } ${shard.size} ${shard.color} shadow-[0_0_10px_currentColor]`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-display text-xs sm:text-sm font-bold truncate ${
                    isFrost
                      ? 'text-sky-100'
                      : isSand
                      ? 'text-amber-100'
                      : isObsidian
                      ? 'text-purple-100'
                      : 'text-amber-100'
                  }`}
                >
                  {boss.bossName}
                </span>
                <span
                  className={`font-mono-nums text-[10px] sm:text-xs font-bold shrink-0 ${
                    isFrost
                      ? 'text-cyan-300'
                      : isSand
                      ? 'text-teal-300'
                      : isObsidian
                      ? 'text-violet-300'
                      : 'text-emerald-300'
                  }`}
                >
                  HP {bossHp}/{totalPuzzles}
                </span>
              </div>

              {/* 5-Segment Boss HP Bar */}
              <div
                className="mt-1 grid grid-cols-5 gap-1"
                role="progressbar"
                aria-valuenow={bossHp}
                aria-valuemin={0}
                aria-valuemax={totalPuzzles}
                aria-label="Boss Health"
              >
                {Array.from({ length: totalPuzzles }, (_, idx) => {
                  const active = idx < bossHp;
                  return (
                    <span
                      key={idx}
                      className={`h-2 sm:h-2.5 rounded-sm transition-all duration-300 ${
                        active
                          ? isFrost
                            ? 'bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-300 shadow-[0_0_10px_rgba(56,189,248,0.55)]'
                            : isSand
                            ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-teal-300 shadow-[0_0_10px_rgba(245,158,11,0.55)]'
                            : isObsidian
                            ? 'bg-gradient-to-r from-purple-400 via-fuchsia-400 to-rose-300 shadow-[0_0_10px_rgba(168,85,247,0.55)]'
                            : 'bg-gradient-to-r from-emerald-400 to-amber-300 shadow-[0_0_8px_rgba(16,185,129,0.45)]'
                          : isFrost
                          ? 'bg-[#071320] border border-sky-900/60 opacity-50'
                          : isSand
                          ? 'bg-[#1a1007] border border-amber-900/60 opacity-50'
                          : isObsidian
                          ? 'bg-[#0f081a] border border-purple-900/60 opacity-50'
                          : 'bg-[#08130f] border border-emerald-900/60 opacity-50'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Unified 90s Timer */}
          <div className="relative shrink-0">
            <div
              className={`rounded-xl border px-2.5 sm:px-3.5 py-1.5 text-center transition-colors ${
                phase === 'final_finishing' || phase === 'victory'
                  ? isFrost
                    ? 'border-cyan-300/75 bg-sky-500/20'
                    : isObsidian
                    ? 'border-purple-300/75 bg-purple-500/20'
                    : 'border-amber-400/70 bg-amber-500/20'
                  : isTimeUrgent
                  ? 'border-rose-400/80 bg-rose-950/70'
                  : isFrost
                  ? 'border-sky-700/50 bg-[#10263a]'
                  : isSand
                  ? 'border-amber-700/50 bg-[#2b1b0c]'
                  : isObsidian
                  ? 'border-purple-700/50 bg-[#1d1130]'
                  : 'border-emerald-700/50 bg-[#12261e]'
              }`}
            >
              <div
                className={`flex items-center justify-center gap-1 text-[9px] sm:text-[10px] leading-none ${
                  isFrost
                    ? 'text-sky-200/85'
                    : isSand
                    ? 'text-amber-200/85'
                    : isObsidian
                    ? 'text-purple-200/85'
                    : 'text-emerald-200/80'
                }`}
              >
                <Clock
                  className={`w-3 h-3 ${
                    isFrost
                      ? 'text-cyan-300'
                      : isObsidian
                      ? 'text-purple-300'
                      : 'text-amber-300'
                  }`}
                />
                <span>TIME</span>
              </div>
              <div
                className={`font-mono-nums text-sm sm:text-base font-extrabold leading-tight mt-0.5 ${
                  isTimeUrgent
                    ? 'text-rose-200'
                    : isFrost
                    ? 'text-cyan-200'
                    : isObsidian
                    ? 'text-purple-200'
                    : 'text-amber-300'
                }`}
              >
                {formattedTime}
              </div>
            </div>

            {showPenaltyBadge && (
              <div
                key={penaltyBadgeKey}
                className="pointer-events-none absolute -bottom-6 right-0 z-40 rounded-md border border-rose-400/70 bg-rose-950/95 px-2 py-0.5 font-mono-nums text-[11px] font-bold text-rose-200 shadow-lg whitespace-nowrap"
              >
                -10s
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Playable Boss Arena */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 px-safe py-2.5 sm:py-5 grid grid-cols-1 landscape:grid-cols-12 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-7 items-start">
        {/* Left/Center: Chessboard & Live Boss Status */}
        <div className="relative landscape:col-span-7 lg:col-span-7 flex flex-col items-center gap-2 sm:gap-2.5">
          {/* Puzzle Stage Progress & Step Counter */}
          <div className="w-full max-w-[min(94vw,calc(100dvh-235px),460px)] landscape:max-w-[min(52vw,calc(100dvh-115px),460px)] lg:max-w-[min(54vw,calc(100dvh-155px),520px)] flex items-center justify-between gap-2 px-1 text-xs sm:text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono-nums text-[11px] sm:text-xs font-bold shrink-0 ${
                  isFrost
                    ? 'border-cyan-300/45 bg-sky-500/15 text-cyan-200'
                    : isObsidian
                    ? 'border-purple-300/45 bg-purple-500/15 text-purple-200'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                }`}
              >
                Puzzle {puzzleIndex + 1}/{totalPuzzles}
              </span>
              <span
                className={`truncate font-semibold ${
                  isFrost
                    ? 'text-sky-50'
                    : isSand
                    ? 'text-amber-50'
                    : isObsidian
                    ? 'text-purple-50'
                    : 'text-emerald-50'
                }`}
              >
                {currentPuzzle.objectiveLabel}
              </span>
              {positionStatus.isCheck && !positionStatus.isCheckmate && (
                <span className="inline-flex items-center gap-1 font-bold text-rose-300 shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Check
                </span>
              )}
            </div>

            <div
              className={`flex items-center gap-2 text-[11px] sm:text-xs font-mono-nums shrink-0 ${
                isFrost
                  ? 'text-sky-200/85'
                  : isSand
                  ? 'text-amber-200/85'
                  : isObsidian
                  ? 'text-purple-200/85'
                  : 'text-emerald-200/85'
              }`}
            >
              <span>
                Steps: {totalSteps}/{targetTotalSteps}
              </span>
            </div>
          </div>

          {/* Board Wrapper with Non-blocking FX Layer */}
          <div className="relative w-full">
            <ChessBoard
              fen={fen}
              playerTurn={positionStatus.turn === 'w' && phase === 'playing'}
              disabled={phase !== 'playing' || isPaused}
              showCoordinates={settings.showCoordinates}
              animationsEnabled={settings.animationsEnabled}
              selectedSquare={selectedSquare}
              legalMoves={legalMoves}
              lastMove={lastMove}
              hintMove={null}
              checkedKingSquare={checkedKingSquare}
              isCheckmate={positionStatus.isCheckmate}
              wrongSquare={wrongSquare}
              boardHighlight={boardHighlight}
              boardTheme={theme === 'forest' ? 'default' : theme}
              onSelectSquare={handleSelectSquare}
              onExecuteMove={handleExecutePlayerMove}
            />

            {/* Energy Beam Projectile Toward Boss Portrait */}
            {showBeam !== 'none' && (
              <div
                key={beamKey}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 flex justify-center z-30"
              >
                <div
                  className={`rounded-full animate-boss-beam ${
                    showBeam === 'critical'
                      ? isFrost
                        ? 'w-5 h-44 bg-gradient-to-t from-sky-500 via-cyan-200 to-white shadow-[0_0_32px_rgba(56,189,248,0.95)]'
                        : isSand
                        ? 'w-5 h-44 bg-gradient-to-t from-amber-500 via-yellow-200 to-teal-100 shadow-[0_0_32px_rgba(245,158,11,0.95)]'
                        : isObsidian
                        ? 'w-5 h-44 bg-gradient-to-t from-purple-600 via-fuchsia-300 to-white shadow-[0_0_32px_rgba(168,85,247,0.95)]'
                        : 'w-5 h-44 bg-gradient-to-t from-emerald-400 via-amber-300 to-white shadow-[0_0_28px_rgba(251,191,36,0.95)]'
                      : isFrost
                      ? 'w-3 h-36 bg-gradient-to-t from-sky-500 via-cyan-300 to-white shadow-[0_0_20px_rgba(56,189,248,0.9)]'
                      : isSand
                      ? 'w-3 h-36 bg-gradient-to-t from-amber-500 via-yellow-300 to-teal-200 shadow-[0_0_20px_rgba(245,158,11,0.9)]'
                      : isObsidian
                      ? 'w-3 h-36 bg-gradient-to-t from-purple-500 via-fuchsia-300 to-white shadow-[0_0_20px_rgba(168,85,247,0.9)]'
                      : 'w-3 h-36 bg-gradient-to-t from-emerald-500 via-emerald-300 to-amber-200 shadow-[0_0_18px_rgba(16,185,129,0.85)]'
                  }`}
                />
              </div>
            )}

            {/* Non-blocking Status Banners (placed at top edge, pointer-events-none) */}
            {phase === 'wrong_resetting' && (
              <div className="pointer-events-none absolute inset-x-3 top-2.5 z-30 flex justify-center">
                <div className="rounded-xl border border-rose-400/80 bg-[#2a0e13]/95 px-4 py-2 shadow-2xl text-center backdrop-blur-sm">
                  <div className="flex items-center justify-center gap-1.5 font-display text-xs sm:text-sm font-extrabold tracking-wider text-rose-200">
                    <ShieldAlert className="w-4 h-4 text-rose-300" />
                    <span>WRONG MOVE</span>
                  </div>
                  <div className="font-mono-nums text-[11px] font-bold text-rose-300 mt-0.5">
                    -10s · RESETTING PUZZLE
                  </div>
                </div>
              </div>
            )}

            {phase === 'puzzle_cleared' && (
              <div className="pointer-events-none absolute inset-x-3 top-2.5 z-30 flex justify-center">
                <div
                  className={`rounded-xl border px-4 py-2 shadow-2xl text-center backdrop-blur-sm ${
                    isFrost
                      ? 'border-cyan-300/85 bg-[#0a2338]/95'
                      : isSand
                      ? 'border-amber-300/85 bg-[#2a1b0a]/95'
                      : isObsidian
                      ? 'border-purple-300/85 bg-[#1b0e2e]/95'
                      : 'border-emerald-400/80 bg-[#0d2a1f]/95'
                  }`}
                >
                  <div
                    className={`flex items-center justify-center gap-1.5 font-display text-xs sm:text-sm font-extrabold tracking-wider ${
                      isFrost
                        ? 'text-cyan-200'
                        : isSand
                        ? 'text-amber-200'
                        : isObsidian
                        ? 'text-purple-200'
                        : 'text-emerald-200'
                    }`}
                  >
                    {isFrost ? (
                      <Snowflake className="w-4 h-4 text-sky-200" />
                    ) : isSand ? (
                      <Sun className="w-4 h-4 text-amber-300" />
                    ) : isObsidian ? (
                      <Moon className="w-4 h-4 text-purple-300" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-amber-300" />
                    )}
                    <span>
                      {isFrost
                        ? 'FROST GUARD BROKEN'
                        : isSand
                        ? 'OBELISK SEAL BROKEN'
                        : isObsidian
                        ? 'SHADOW SEAL BROKEN'
                        : 'PUZZLE COMPLETED'}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-0.5 ${
                      isFrost
                        ? 'text-sky-200'
                        : isSand
                        ? 'text-teal-200'
                        : isObsidian
                        ? 'text-violet-200'
                        : 'text-amber-200'
                    }`}
                  >
                    {isFrost
                      ? `Ice Shatter Strike! Advancing to Puzzle ${puzzleIndex + 2}...`
                      : isSand
                      ? `Sunfire Strike! Advancing to Puzzle ${puzzleIndex + 2}...`
                      : isObsidian
                      ? `Eclipse Strike! Advancing to Puzzle ${puzzleIndex + 2}...`
                      : `Boss Strike! Advancing to Puzzle ${puzzleIndex + 2}...`}
                  </div>
                </div>
              </div>
            )}

            {phase === 'final_finishing' && (
              <div className="pointer-events-none absolute inset-x-3 top-2.5 z-30 flex justify-center">
                <div
                  className={`rounded-xl border px-5 py-2.5 text-center backdrop-blur-sm ${
                    isFrost
                      ? 'border-cyan-200 bg-[#0b2740]/95 shadow-[0_0_34px_rgba(56,189,248,0.55)]'
                      : isSand
                      ? 'border-amber-200 bg-[#301f09]/95 shadow-[0_0_34px_rgba(245,158,11,0.55)]'
                      : isObsidian
                      ? 'border-purple-200 bg-[#1f0f36]/95 shadow-[0_0_34px_rgba(168,85,247,0.6)]'
                      : 'border-amber-300 bg-[#1e2c14]/95 shadow-[0_0_30px_rgba(251,191,36,0.45)]'
                  }`}
                >
                  <div
                    className={`flex items-center justify-center gap-1.5 font-display text-sm sm:text-base font-extrabold tracking-wider ${
                      isFrost
                        ? 'text-cyan-100'
                        : isObsidian
                        ? 'text-purple-100'
                        : 'text-amber-200'
                    }`}
                  >
                    {isFrost ? (
                      <Snowflake className="w-4 h-4 text-cyan-300" />
                    ) : isSand ? (
                      <Sun className="w-4 h-4 text-amber-300" />
                    ) : isObsidian ? (
                      <Crown className="w-4 h-4 text-purple-300" />
                    ) : (
                      <Flame className="w-4 h-4 text-amber-300" />
                    )}
                    <span>FINAL CHECKMATE</span>
                  </div>
                  <div
                    className={`text-[11px] font-semibold mt-0.5 ${
                      isFrost
                        ? 'text-sky-200'
                        : isSand
                        ? 'text-teal-200'
                        : isObsidian
                        ? 'text-violet-200'
                        : 'text-emerald-200'
                    }`}
                  >
                    {boss.id === 'boss-ice-queen'
                      ? 'Ice Queen Crown Shattered!'
                      : boss.id === 'boss-aurora-empress'
                      ? 'Empress Borealis Vanquished · Frozen Castle Conquered!'
                      : isFrost
                      ? `${boss.bossName} Shattered!`
                      : isSand
                      ? 'Sand King Obelisk Shattered!'
                      : isObsidian
                      ? 'Shadow Sovereign Vanquished · Green Kingdom Liberated!'
                      : `${boss.bossName} Shattered!`}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Portrait Controls: Undo & Restart Puzzle (Hint intentionally disabled) */}
          <div className="w-full max-w-[min(94vw,calc(100dvh-235px),460px)] landscape:hidden lg:hidden grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className={`min-h-[48px] rounded-xl border px-3 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrost
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : isSand
                  ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                  : isObsidian
                  ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <Undo2
                className={`w-4 h-4 shrink-0 ${
                  isFrost
                    ? 'text-cyan-300'
                    : isSand
                    ? 'text-amber-300'
                    : isObsidian
                    ? 'text-purple-300'
                    : 'text-emerald-300'
                }`}
              />
              <span>Undo Turn</span>
            </button>

            <button
              type="button"
              onClick={handleRestartCurrentPuzzle}
              disabled={!canRestartPuzzle}
              className={`min-h-[48px] rounded-xl border px-3 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrost
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : isSand
                  ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                  : isObsidian
                  ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <RotateCcw
                className={`w-4 h-4 shrink-0 ${
                  isFrost
                    ? 'text-cyan-300'
                    : isSand
                    ? 'text-amber-300'
                    : isObsidian
                    ? 'text-purple-300'
                    : 'text-emerald-300'
                }`}
              />
              <span>Restart Puzzle</span>
            </button>
          </div>
        </div>

        {/* Right Tactical Boss Panel (Desktop / Landscape + Below Fold Portrait) */}
        <aside className="landscape:col-span-5 lg:col-span-5 space-y-3 sm:space-y-4 pb-safe pb-6 lg:pb-0">
          {/* Landscape & Desktop Action Controls (Undo & Restart Puzzle — Hint disabled) */}
          <div className="hidden landscape:grid lg:grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className={`min-h-[48px] rounded-xl border px-3 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrost
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : isSand
                  ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                  : isObsidian
                  ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <Undo2
                className={`w-4 h-4 shrink-0 ${
                  isFrost
                    ? 'text-cyan-300'
                    : isSand
                    ? 'text-amber-300'
                    : isObsidian
                    ? 'text-purple-300'
                    : 'text-emerald-300'
                }`}
              />
              <span>Undo Turn</span>
            </button>

            <button
              type="button"
              onClick={handleRestartCurrentPuzzle}
              disabled={!canRestartPuzzle}
              className={`min-h-[48px] rounded-xl border px-3 font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-45 transition flex items-center justify-center gap-1.5 ${
                isFrost
                  ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                  : isSand
                  ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                  : isObsidian
                  ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                  : 'border-emerald-600/40 bg-[#152d24] text-emerald-100 hover:bg-[#1b3a2e]'
              }`}
            >
              <RotateCcw
                className={`w-4 h-4 shrink-0 ${
                  isFrost
                    ? 'text-cyan-300'
                    : isSand
                    ? 'text-amber-300'
                    : isObsidian
                    ? 'text-purple-300'
                    : 'text-emerald-300'
                }`}
              />
              <span>Restart Puzzle</span>
            </button>
          </div>

          {/* Boss Encounter Card */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
              isFrost
                ? 'border-sky-800/50 bg-[#0d2033]'
                : isSand
                ? 'border-amber-800/50 bg-[#24170a]'
                : isObsidian
                ? 'border-purple-800/50 bg-[#180f28]'
                : 'border-emerald-800/45 bg-[#10221b]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  isFrost
                    ? 'text-cyan-300'
                    : isObsidian
                    ? 'text-purple-300'
                    : 'text-amber-300'
                }`}
              >
                {isFrost ? (
                  <Snowflake className="w-4 h-4" />
                ) : isSand ? (
                  <Sun className="w-4 h-4" />
                ) : isObsidian ? (
                  <Moon className="w-4 h-4" />
                ) : (
                  <Swords className="w-4 h-4" />
                )}
                <span>
                  {boss.frostAccent === 'sentinel'
                    ? 'Ice Bridge Gate · 5 Puzzles'
                    : boss.frostAccent === 'archmage'
                    ? 'Crystal Spire · 5 Puzzles'
                    : boss.frostAccent === 'valkyrie'
                    ? 'Glacial Battlements · 5 Puzzles'
                    : boss.frostAccent === 'empress'
                    ? 'Throne of Borealis · 5 Puzzles'
                    : isFrost
                    ? 'Frozen Castle · 5 Puzzles'
                    : isSand
                    ? 'Golden Obelisk · 5 Puzzles'
                    : isObsidian
                    ? 'Final Trial · 5 Puzzles'
                    : 'Boss Gauntlet · 5 Puzzles'}
                </span>
              </div>
              <span
                className={`text-xs font-medium ${
                  isFrost
                    ? 'text-sky-300'
                    : isSand
                    ? 'text-teal-300'
                    : isObsidian
                    ? 'text-violet-300'
                    : 'text-emerald-300'
                }`}
              >
                {currentPuzzle.difficultyLabel}
              </span>
            </div>

            <div>
              <h1
                className={`font-display text-lg sm:text-xl font-bold ${
                  isFrost
                    ? 'text-sky-100'
                    : isObsidian
                    ? 'text-purple-100'
                    : 'text-amber-100'
                }`}
              >
                {currentPuzzle.order}. {currentPuzzle.title}
              </h1>
              <p
                className={`text-xs sm:text-sm mt-1.5 leading-relaxed ${
                  isFrost
                    ? 'text-sky-100/80'
                    : isSand
                    ? 'text-amber-100/80'
                    : isObsidian
                    ? 'text-purple-100/80'
                    : 'text-emerald-100/80'
                }`}
              >
                {currentPuzzle.description}
              </p>
            </div>

            {/* 5-Puzzle Trail Indicators */}
            <div
              className={`pt-2 border-t grid grid-cols-5 gap-1.5 ${
                isFrost
                  ? 'border-sky-800/45'
                  : isSand
                  ? 'border-amber-800/45'
                  : isObsidian
                  ? 'border-purple-800/45'
                  : 'border-emerald-800/40'
              }`}
            >
              {boss.puzzles.map((p, idx) => {
                const cleared =
                  idx < puzzleIndex || phase === 'victory' || phase === 'final_finishing';
                const current = idx === puzzleIndex && !cleared;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border px-2 py-1.5 text-center ${
                      cleared
                        ? isFrost
                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                          : isSand
                          ? 'border-teal-400/50 bg-teal-500/15 text-teal-200'
                          : isObsidian
                          ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
                          : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : current
                        ? isFrost
                          ? 'border-sky-300 bg-sky-400/20 text-sky-100'
                          : isObsidian
                          ? 'border-purple-300 bg-purple-500/20 text-purple-100'
                          : 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : isFrost
                        ? 'border-sky-900/50 bg-[#081523] text-sky-200/45'
                        : isSand
                        ? 'border-amber-900/50 bg-[#1a1007] text-amber-200/45'
                        : isObsidian
                        ? 'border-purple-900/50 bg-[#10081c] text-purple-200/45'
                        : 'border-emerald-900/50 bg-[#0b1813] text-emerald-200/45'
                    }`}
                  >
                    <div className="font-mono-nums text-xs font-bold">#{p.order}</div>
                    <div className="text-[10px] truncate">{p.expectedSteps} steps</div>
                  </div>
                );
              })}
            </div>

            <div
              className={`pt-2 border-t grid grid-cols-3 gap-2 text-xs ${
                isFrost
                  ? 'border-sky-800/45'
                  : isSand
                  ? 'border-amber-800/45'
                  : isObsidian
                  ? 'border-purple-800/45'
                  : 'border-emerald-800/40'
              }`}
            >
              <div>
                <div
                  className={
                    isFrost
                      ? 'text-sky-200/65'
                      : isSand
                      ? 'text-amber-200/65'
                      : isObsidian
                      ? 'text-purple-200/65'
                      : 'text-emerald-200/65'
                  }
                >
                  White Moves
                </div>
                <div className="font-mono-nums font-bold text-white mt-0.5">
                  {puzzleWhiteMovesUsed}/{currentPuzzle.maxWhiteMoves}
                </div>
              </div>
              <div>
                <div
                  className={
                    isFrost
                      ? 'text-sky-200/65'
                      : isSand
                      ? 'text-amber-200/65'
                      : isObsidian
                      ? 'text-purple-200/65'
                      : 'text-emerald-200/65'
                  }
                >
                  Total Steps
                </div>
                <div
                  className={`font-mono-nums font-bold mt-0.5 ${
                    isFrost
                      ? 'text-cyan-200'
                      : isObsidian
                      ? 'text-purple-200'
                      : 'text-amber-200'
                  }`}
                >
                  {totalSteps} / {targetTotalSteps}
                </div>
              </div>
              <div>
                <div
                  className={
                    isFrost
                      ? 'text-sky-200/65'
                      : isSand
                      ? 'text-amber-200/65'
                      : isObsidian
                      ? 'text-purple-200/65'
                      : 'text-emerald-200/65'
                  }
                >
                  Penalties
                </div>
                <div className="font-mono-nums font-bold text-rose-300 mt-0.5">
                  {wrongMovesCount} (-{wrongMovesCount * boss.wrongMovePenaltySeconds}s)
                </div>
              </div>
            </div>
          </div>

          {/* Rules Reminder & Move Log */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
              isFrost
                ? 'border-sky-800/50 bg-[#0d2033]'
                : isSand
                ? 'border-amber-800/50 bg-[#24170a]'
                : isObsidian
                ? 'border-purple-800/50 bg-[#180f28]'
                : 'border-emerald-800/45 bg-[#10221b]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                className={`font-display text-sm sm:text-base font-bold ${
                  isFrost
                    ? 'text-sky-100'
                    : isObsidian
                    ? 'text-purple-100'
                    : 'text-amber-100'
                }`}
              >
                Battle Rules
              </h2>
              <span className="text-[11px] text-rose-300 font-semibold">
                Wrong Move: -{boss.wrongMovePenaltySeconds}s
              </span>
            </div>
            <p
              className={`text-xs leading-relaxed ${
                isFrost
                  ? 'text-sky-100/75'
                  : isSand
                  ? 'text-amber-100/75'
                  : isObsidian
                  ? 'text-purple-100/75'
                  : 'text-emerald-100/75'
              }`}
            >
              Clear all 5 puzzles in {boss.totalTimeSeconds}s. Every White and Black move counts as 1 step. Hints are disabled; Undo and Restart keep the timer running.
            </p>

            {moveHistory.length > 0 && (
              <div
                className={`pt-2 border-t ${
                  isFrost
                    ? 'border-sky-800/45'
                    : isSand
                    ? 'border-amber-800/45'
                    : isObsidian
                    ? 'border-purple-800/45'
                    : 'border-emerald-800/40'
                }`}
              >
                <div
                  className={`flex items-center justify-between text-[11px] mb-1.5 ${
                    isFrost
                      ? 'text-sky-200/65'
                      : isSand
                      ? 'text-amber-200/65'
                      : isObsidian
                      ? 'text-purple-200/65'
                      : 'text-emerald-200/65'
                  }`}
                >
                  <span>Current Puzzle Steps</span>
                  <span className="font-mono-nums">{moveHistory.length} steps</span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {moveHistory.map((m, idx) => (
                    <span
                      key={`${m.ply}-${idx}`}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono-nums border ${
                        m.color === 'w'
                          ? isFrost
                            ? 'border-cyan-400/35 bg-sky-500/15 text-sky-100'
                            : isObsidian
                            ? 'border-purple-400/35 bg-purple-500/15 text-purple-100'
                            : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                          : isFrost
                          ? 'border-sky-800/50 bg-[#081523] text-sky-200/80'
                          : isSand
                          ? 'border-amber-800/50 bg-[#1a1007] text-amber-200/80'
                          : isObsidian
                          ? 'border-purple-800/50 bg-[#10081c] text-purple-200/80'
                          : 'border-emerald-700/40 bg-[#0b1813] text-emerald-200/80'
                      }`}
                    >
                      {m.color === 'w' ? 'W' : 'B'}: {m.san}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* BOSS DEFEATED VICTORY MODAL */}
      {phase === 'victory' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 pt-safe pb-safe px-safe"
          role="dialog"
          aria-modal="true"
          aria-labelledby="boss-victory-title"
        >
          <div
            className={`w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border p-5 sm:p-6 shadow-2xl text-center ${
              isFrost
                ? 'border-cyan-300/60 bg-gradient-to-b from-[#12304a] to-[#081624]'
                : isSand
                ? 'border-amber-300/60 bg-gradient-to-b from-[#3b250e] to-[#1a1006]'
                : isObsidian
                ? 'border-purple-300/60 bg-gradient-to-b from-[#291645] to-[#10081c]'
                : 'border-amber-400/55 bg-gradient-to-b from-[#173628] to-[#0c1b15]'
            }`}
          >
            <div
              className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center mb-3 ${
                isFrost
                  ? 'bg-sky-400/20 border-cyan-300/55 text-cyan-200 shadow-[0_0_26px_rgba(56,189,248,0.35)]'
                  : isSand
                  ? 'bg-amber-400/20 border-amber-300/55 text-amber-200 shadow-[0_0_26px_rgba(245,158,11,0.35)]'
                  : isObsidian
                  ? 'bg-purple-400/20 border-purple-300/55 text-purple-200 shadow-[0_0_26px_rgba(168,85,247,0.4)]'
                  : 'bg-amber-400/20 border-amber-400/50 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.3)]'
              }`}
            >
              {isFrost ? (
                <Snowflake className="w-7 h-7" />
              ) : isSand ? (
                <Sun className="w-7 h-7" />
              ) : (
                <Crown className="w-7 h-7" />
              )}
            </div>

            <div
              className={`text-xs font-semibold tracking-wider uppercase ${
                isFrost
                  ? 'text-cyan-300'
                  : isSand
                  ? 'text-teal-300'
                  : isObsidian
                  ? 'text-purple-300'
                  : 'text-emerald-300'
              }`}
            >
              {boss.bossName} Vanquished
            </div>
            <h2
              id="boss-victory-title"
              className={`font-display text-3xl font-extrabold mt-1 ${
                isFrost
                  ? 'text-sky-100'
                  : isObsidian
                  ? 'text-purple-100'
                  : 'text-amber-100'
              }`}
            >
              {boss.completesWorld && isFrost
                ? 'CITADEL CONQUERED!'
                : boss.id === 'boss-ice-queen'
                ? 'CROWN SHATTERED!'
                : isFrost
                ? 'FROST SEAL SHATTERED!'
                : isSand
                ? 'OBELISK SHATTERED!'
                : isObsidian
                ? 'KINGDOM CONQUERED!'
                : 'BOSS DEFEATED!'}
            </h2>

            <div
              className="mt-4 flex items-center justify-center gap-3"
              aria-label={`Earned ${earnedStars} stars`}
            >
              {[1, 2, 3].map((starIndex) => (
                <Star
                  key={starIndex}
                  className={`w-9 h-9 transition-transform ${
                    starIndex <= earnedStars
                      ? 'fill-amber-400 text-amber-400 scale-110'
                      : isFrost
                      ? 'text-sky-900'
                      : isSand
                      ? 'text-amber-950'
                      : isObsidian
                      ? 'text-purple-950'
                      : 'text-emerald-800'
                  }`}
                />
              ))}
            </div>

            <div
              className={`mt-4 rounded-xl border p-3 grid grid-cols-3 gap-2 text-xs ${
                isFrost
                  ? 'border-sky-800/55 bg-[#081523]'
                  : isSand
                  ? 'border-amber-800/55 bg-[#1b1006]'
                  : isObsidian
                  ? 'border-purple-800/55 bg-[#10081c]'
                  : 'border-emerald-800/50 bg-[#0b1913]'
              }`}
            >
              <div>
                <div
                  className={
                    isFrost
                      ? 'text-sky-200/70'
                      : isSand
                      ? 'text-amber-200/70'
                      : isObsidian
                      ? 'text-purple-200/70'
                      : 'text-emerald-200/70'
                  }
                >
                  Time Left
                </div>
                <div
                  className={`font-mono-nums text-sm font-bold mt-0.5 ${
                    isFrost
                      ? 'text-cyan-300'
                      : isObsidian
                      ? 'text-purple-300'
                      : 'text-amber-300'
                  }`}
                >
                  {formatSecondsWhole(finalTimeRemainingSec)}
                </div>
              </div>
              <div>
                <div
                  className={
                    isFrost
                      ? 'text-sky-200/70'
                      : isSand
                      ? 'text-amber-200/70'
                      : isObsidian
                      ? 'text-purple-200/70'
                      : 'text-emerald-200/70'
                  }
                >
                  Total Steps
                </div>
                <div className="font-mono-nums text-sm font-bold text-white mt-0.5">
                  {totalSteps}
                </div>
              </div>
              <div>
                <div
                  className={
                    isFrost
                      ? 'text-sky-200/70'
                      : isSand
                      ? 'text-amber-200/70'
                      : isObsidian
                      ? 'text-purple-200/70'
                      : 'text-emerald-200/70'
                  }
                >
                  Penalties
                </div>
                <div
                  className={`font-mono-nums text-sm font-bold mt-0.5 ${
                    isFrost
                      ? 'text-sky-300'
                      : isSand
                      ? 'text-teal-300'
                      : isObsidian
                      ? 'text-violet-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {wrongMovesCount}
                </div>
              </div>
            </div>

            {/* Unlocked Boss Rewards */}
            <div className="mt-4 space-y-2 text-left">
              <div
                className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                  isFrost
                    ? 'border-cyan-300/35 bg-[#0e263b]'
                    : isSand
                    ? 'border-amber-300/35 bg-[#291a0a]'
                    : isObsidian
                    ? 'border-purple-300/35 bg-[#1b0e30]'
                    : 'border-amber-400/35 bg-[#122a20]'
                }`}
              >
                <Award
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    isFrost
                      ? 'text-cyan-300'
                      : isObsidian
                      ? 'text-purple-300'
                      : 'text-amber-300'
                  }`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-[11px] font-semibold uppercase ${
                      isFrost
                        ? 'text-cyan-300'
                        : isObsidian
                        ? 'text-purple-300'
                        : 'text-amber-300'
                    }`}
                  >
                    Boss Badge Unlocked
                  </div>
                  <div className="text-sm font-bold text-white">{boss.badgeReward.name}</div>
                  <div
                    className={`text-[11px] ${
                      isFrost
                        ? 'text-sky-100/75'
                        : isSand
                        ? 'text-amber-100/75'
                        : isObsidian
                        ? 'text-purple-100/75'
                        : 'text-emerald-100/75'
                    }`}
                  >
                    {boss.badgeReward.description}
                  </div>
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                  isFrost
                    ? 'border-sky-400/35 bg-[#0e263b]'
                    : isSand
                    ? 'border-teal-400/35 bg-[#291a0a]'
                    : isObsidian
                    ? 'border-violet-400/35 bg-[#1b0e30]'
                    : 'border-emerald-500/35 bg-[#122a20]'
                }`}
              >
                <Sparkles
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    isFrost
                      ? 'text-sky-300'
                      : isSand
                      ? 'text-teal-300'
                      : isObsidian
                      ? 'text-violet-300'
                      : 'text-emerald-300'
                  }`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-[11px] font-semibold uppercase ${
                      isFrost
                        ? 'text-sky-300'
                        : isSand
                        ? 'text-teal-300'
                        : isObsidian
                        ? 'text-violet-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    World Relic & Progression
                  </div>
                  <div className="text-sm font-bold text-white">{boss.cosmeticReward.name}</div>
                  <div
                    className={`text-[11px] ${
                      isFrost
                        ? 'text-sky-100/75'
                        : isSand
                        ? 'text-amber-100/75'
                        : isObsidian
                        ? 'text-purple-100/75'
                        : 'text-emerald-100/75'
                    }`}
                  >
                    {boss.nextAreaLabel}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              {onAdvanceToNextStage && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onAdvanceToNextStage();
                  }}
                  className={`w-full min-h-[50px] rounded-xl font-display font-bold text-sm tracking-wide transition flex items-center justify-center gap-2 ${
                    isFrost
                      ? 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                      : isObsidian
                      ? 'bg-purple-300 text-slate-950 hover:bg-purple-200'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  <span>{nextStageLabel ?? 'Next Stage'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    resetFullBossBattle();
                  }}
                  className={`min-h-[48px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                    isFrost
                      ? 'border-sky-500/45 bg-[#12314a] text-sky-100 hover:bg-[#194060]'
                      : isSand
                      ? 'border-amber-500/45 bg-[#33200d] text-amber-100 hover:bg-[#442b12]'
                      : isObsidian
                      ? 'border-purple-500/45 bg-[#23133d] text-purple-100 hover:bg-[#311c54]'
                      : 'border-emerald-600/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Rematch</span>
                </button>
                <button
                  type="button"
                  onClick={onExitToWorldMap}
                  className={
                    onAdvanceToNextStage
                      ? `min-h-[48px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                          isFrost
                            ? 'border-sky-500/45 bg-[#12314a] text-sky-100 hover:bg-[#194060]'
                            : isSand
                            ? 'border-amber-500/45 bg-[#33200d] text-amber-100 hover:bg-[#442b12]'
                            : isObsidian
                            ? 'border-purple-500/45 bg-[#23133d] text-purple-100 hover:bg-[#311c54]'
                            : 'border-emerald-600/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                        }`
                      : `min-h-[48px] rounded-xl font-display font-bold text-sm transition flex items-center justify-center gap-1.5 ${
                          isFrost
                            ? 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                            : isObsidian
                            ? 'bg-purple-300 text-slate-950 hover:bg-purple-200'
                            : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        }`
                  }
                >
                  <MapIcon className="w-4 h-4" />
                  <span>World Map</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOSS BATTLE FAILED MODAL */}
      {phase === 'defeat' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 pt-safe pb-safe px-safe"
          role="dialog"
          aria-modal="true"
          aria-labelledby="boss-defeat-title"
        >
          <div className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-rose-500/50 bg-gradient-to-b from-[#2b1418] to-[#140c0e] p-5 sm:p-6 shadow-2xl text-center">
            <div className="w-13 h-13 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/45 flex items-center justify-center text-rose-300 mb-3">
              <Clock className="w-6 h-6" />
            </div>
            <h2
              id="boss-defeat-title"
              className="font-display text-2xl font-bold text-rose-100"
            >
              BOSS BATTLE FAILED
            </h2>
            <p className="mt-2 text-sm text-rose-100/85 leading-relaxed">{defeatReasonText}</p>
            <p className="mt-2 text-xs text-rose-200/75 font-mono-nums">
              Cleared {puzzleIndex} / {totalPuzzles} puzzles · Steps: {totalSteps}
            </p>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  resetFullBossBattle();
                }}
                className="w-full min-h-[50px] rounded-xl bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide hover:bg-amber-300 transition flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Boss Battle</span>
              </button>
              <button
                type="button"
                onClick={onExitToWorldMap}
                className="w-full min-h-[46px] rounded-xl border border-rose-400/35 bg-rose-950/40 text-sm font-semibold text-rose-100 hover:bg-rose-900/50 transition flex items-center justify-center gap-1.5"
              >
                <MapIcon className="w-4 h-4" />
                <span>World Map</span>
              </button>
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
          aria-labelledby="boss-pause-title"
        >
          <div
            className={`w-full max-w-xs max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border p-5 sm:p-6 shadow-2xl text-center ${
              isFrost
                ? 'border-sky-600/45 bg-[#0c2135]'
                : isSand
                ? 'border-amber-600/45 bg-[#24170a]'
                : isObsidian
                ? 'border-purple-600/45 bg-[#180f28]'
                : 'border-emerald-700/45 bg-[#10221b]'
            }`}
          >
            <h2
              id="boss-pause-title"
              className={`font-display text-2xl font-bold ${
                isFrost
                  ? 'text-sky-100'
                  : isObsidian
                  ? 'text-purple-100'
                  : 'text-amber-100'
              }`}
            >
              Paused
            </h2>
            <p
              className={`text-xs mt-1 ${
                isFrost
                  ? 'text-sky-200/75'
                  : isSand
                  ? 'text-amber-200/75'
                  : isObsidian
                  ? 'text-purple-200/75'
                  : 'text-emerald-200/75'
              }`}
            >
              {boss.bossName} · Puzzle {puzzleIndex + 1}/{totalPuzzles}
            </p>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className={`w-full min-h-[48px] rounded-xl font-display font-bold text-sm tracking-wide transition ${
                  isFrost
                    ? 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                    : isObsidian
                    ? 'bg-purple-300 text-slate-950 hover:bg-purple-200'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                Resume Battle
              </button>
              <button
                type="button"
                onClick={handleRestartCurrentPuzzle}
                disabled={!canRestartPuzzle}
                className={`w-full min-h-[46px] rounded-xl border text-sm font-semibold disabled:opacity-45 transition flex items-center justify-center gap-2 ${
                  isFrost
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : isSand
                    ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                    : isObsidian
                    ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                    : 'border-emerald-700/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Current Puzzle</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  resetFullBossBattle();
                }}
                className={`w-full min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-2 ${
                  isFrost
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : isSand
                    ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                    : isObsidian
                    ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                    : 'border-emerald-700/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                }`}
              >
                <Swords className="w-4 h-4" />
                <span>Restart Full Boss (90s)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  onOpenSettings();
                }}
                className={`w-full min-h-[46px] rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-2 ${
                  isFrost
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : isSand
                    ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                    : isObsidian
                    ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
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
                  isFrost
                    ? 'border-sky-600/45 bg-[#112a40] text-sky-100 hover:bg-[#173854]'
                    : isSand
                    ? 'border-amber-600/45 bg-[#2e1e0d] text-amber-100 hover:bg-[#3d2812]'
                    : isObsidian
                    ? 'border-purple-600/45 bg-[#1f1233] text-purple-100 hover:bg-[#2b1a47]'
                    : 'border-emerald-700/45 bg-[#152d24] text-emerald-100 hover:bg-[#1c3b2f]'
                }`}
              >
                <MapIcon className="w-4 h-4" />
                <span>Retreat to Map</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatSecondsWhole(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}
