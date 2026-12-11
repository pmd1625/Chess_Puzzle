import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpCircle,
  BookOpen,
  Check,
  Crosshair,
  Crown,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { getMergeBiomeById } from '../data/mergeLevels';
import {
  areAllMissionsCompleted,
  calculateMergeStars,
  createEmptyPieceCounter,
  createInitialMergeBoard,
  DEFAULT_MERGE_BOOSTERS,
  getMissionCurrentValue,
  isMissionCompleted,
  MERGE_BOARD_SIZE,
  MERGE_PIECE_NAMES,
  MERGE_PIECE_SCORES,
  MERGE_PIECE_TYPES,
  resolveFreeSwapBooster,
  resolvePawnPromotionBooster,
  resolveRemovePieceBooster,
  resolveSwap,
} from '../engine/chessMergeEngine';
import type { PlayerSettings } from '../types/game';
import type {
  MergeBoard,
  MergeBoosterCounts,
  MergeBoosterType,
  MergeCoord,
  MergeLevelDefinition,
  MergePieceType,
  MergeSkillEvent,
  MergeWave,
} from '../types/merge';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessMergeScreenProps {
  level: MergeLevelDefinition;
  settings: PlayerSettings;
  hasNextLevel: boolean;
  onUpdateSettings: (partial: Partial<PlayerSettings>) => void;
  onLevelComplete: (result: {
    levelId: number;
    won: boolean;
    score: number;
    stars: number;
    matchesTriggered: number;
    upgradesCreated: number;
    match5SkillsTriggered: number;
    collectedByType: Record<MergePieceType, number>;
  }) => void;
  onNextLevel: () => void;
  onExitToMap: () => void;
}

const PIECE_RING_STYLE: Record<MergePieceType, string> = {
  p: 'ring-slate-300/35 bg-slate-800/35',
  n: 'ring-emerald-400/50 bg-emerald-900/35',
  r: 'ring-sky-400/55 bg-sky-900/40',
  b: 'ring-violet-400/55 bg-violet-900/40',
  q: 'ring-amber-300/70 bg-amber-800/45',
  k: 'ring-rose-400/80 bg-rose-900/45',
};

const SKILL_LABEL: Record<Exclude<MergePieceType, 'p'>, string> = {
  n: 'Cú Nhảy Mã L-Strike!',
  r: 'Công Phá Chữ Thập Xe!',
  b: 'Tia Chéo Tượng Tối Thượng!',
  q: 'Bão Quét Toàn Phương Hậu!',
  k: 'Thánh Quang Xóa Sạch Bàn Cờ!',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export const ChessMergeScreen: React.FC<ChessMergeScreenProps> = ({
  level,
  settings,
  hasNextLevel,
  onUpdateSettings,
  onLevelComplete,
  onNextLevel,
  onExitToMap,
}) => {
  const biome = getMergeBiomeById(level.biomeId);

  const [board, setBoard] = useState<MergeBoard>(() => createInitialMergeBoard());
  const [movesLeft, setMovesLeft] = useState<number>(level.maxMoves);
  const [score, setScore] = useState<number>(0);
  const [collectedByType, setCollectedByType] = useState<Record<MergePieceType, number>>(
    () => createEmptyPieceCounter()
  );
  const [upgradesCreated, setUpgradesCreated] = useState<number>(0);
  const [match5SkillsTriggered, setMatch5SkillsTriggered] = useState<number>(0);
  const [matchesTriggered, setMatchesTriggered] = useState<number>(0);

  const [selectedCoord, setSelectedCoord] = useState<MergeCoord | null>(null);
  const [boosters, setBoosters] = useState<MergeBoosterCounts>(() => ({
    ...DEFAULT_MERGE_BOOSTERS,
  }));
  const [activeBooster, setActiveBooster] = useState<MergeBoosterType | null>(null);
  const [boosterRemovingKey, setBoosterRemovingKey] = useState<string | null>(null);
  const [boosterPromotedKey, setBoosterPromotedKey] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [invalidPair, setInvalidPair] = useState<[MergeCoord, MergeCoord] | null>(null);
  const [clearingSet, setClearingSet] = useState<Set<string>>(() => new Set());
  const [skillHighlightSet, setSkillHighlightSet] = useState<Set<string>>(() => new Set());
  const [forgedSet, setForgedSet] = useState<Set<string>>(() => new Set());
  const [dropOffsets, setDropOffsets] = useState<Record<string, number>>({});
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [shuffleNotice, setShuffleNotice] = useState<boolean>(false);
  const [dismissedTip, setDismissedTip] = useState<boolean>(false);

  const [modalState, setModalState] = useState<'none' | 'paused' | 'victory' | 'defeat' | 'guide'>(
    'none'
  );
  const [earnedStars, setEarnedStars] = useState<number>(0);

  const swipeStartRef = useRef<{ coord: MergeCoord; x: number; y: number } | null>(null);
  const sessionTokenRef = useRef<number>(1);
  const outcomeReportedRef = useRef<boolean>(false);

  const resetStage = () => {
    sessionTokenRef.current += 1;
    outcomeReportedRef.current = false;
    setBoard(createInitialMergeBoard());
    setMovesLeft(level.maxMoves);
    setScore(0);
    setCollectedByType(createEmptyPieceCounter());
    setUpgradesCreated(0);
    setMatch5SkillsTriggered(0);
    setMatchesTriggered(0);
    setSelectedCoord(null);
    setBoosters({ ...DEFAULT_MERGE_BOOSTERS });
    setActiveBooster(null);
    setBoosterRemovingKey(null);
    setBoosterPromotedKey(null);
    setIsAnimating(false);
    setInvalidPair(null);
    setClearingSet(new Set());
    setSkillHighlightSet(new Set());
    setForgedSet(new Set());
    setDropOffsets({});
    setBannerText(null);
    setShuffleNotice(false);
    setDismissedTip(false);
    setModalState('none');
    setEarnedStars(0);
  };

  useEffect(() => {
    resetStage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  const progressSnapshot = {
    score,
    collectedByType,
    upgradesCreated,
    match5SkillsTriggered,
  };

  const starPercent = Math.min(
    100,
    Math.round((score / Math.max(1, level.starThresholds[2])) * 100)
  );

  const coordKey = (r: number, c: number) => `${r},${c}`;

  const showTemporaryBanner = (text: string, token: number, durationMs = 1500) => {
    setBannerText(text);
    window.setTimeout(() => {
      if (sessionTokenRef.current === token) {
        setBannerText((curr) => (curr === text ? null : curr));
      }
    }, durationMs);
  };

  const playCascadeWavesAndFinalize = async (params: {
    token: number;
    waves: MergeWave[];
    didAutoShuffle: boolean;
    shuffledBoard: MergeBoard | null;
    startScore: number;
    startCollected: Record<MergePieceType, number>;
    startUpgrades: number;
    startMatch5: number;
    startMatches: number;
    nextMovesLeft: number;
    keepBannerIfNoWaves?: boolean;
  }) => {
    const {
      token,
      waves,
      didAutoShuffle,
      shuffledBoard,
      startScore,
      startCollected,
      startUpgrades,
      startMatch5,
      startMatches,
      nextMovesLeft,
      keepBannerIfNoWaves = false,
    } = params;

    let runningScore = startScore;
    const runningCollected = { ...startCollected };
    let runningUpgrades = startUpgrades;
    let runningMatch5 = startMatch5;
    let runningMatches = startMatches;

    for (const wave of waves) {
      if (sessionTokenRef.current !== token) return;

      const clearSet = new Set(wave.clearedCoords.map((pt) => coordKey(pt.r, pt.c)));
      const skillCells = new Set<string>();
      wave.skills.forEach((sk: MergeSkillEvent) => {
        sk.affectedCells.forEach((pt) => skillCells.add(coordKey(pt.r, pt.c)));
      });

      setClearingSet(clearSet);
      setSkillHighlightSet(skillCells);

      if (wave.skills.length > 0) {
        soundEngine.playMergeSkill();
        setBannerText(SKILL_LABEL[wave.skills[0].type]);
      } else if (wave.spawns.length > 0) {
        soundEngine.playMergeUpgrade();
        const spawnedName = MERGE_PIECE_NAMES[wave.spawns[0].type];
        setBannerText(
          wave.spawns[0].reason === 'pawn5'
            ? `5 Tốt → Triệu hồi ${spawnedName}!`
            : `Nâng cấp → ${spawnedName}!`
        );
      } else {
        soundEngine.playMergeMatch(wave.waveIndex);
        setBannerText(
          wave.waveIndex > 0
            ? `Combo x${wave.waveIndex + 1} · +${wave.waveScore}`
            : `+${wave.waveScore}`
        );
      }

      runningScore += wave.waveScore;
      for (const t of MERGE_PIECE_TYPES) {
        runningCollected[t] += wave.clearedByType[t];
      }
      runningUpgrades += wave.spawns.length;
      runningMatch5 += wave.skills.length;
      runningMatches += wave.matches.length;

      setScore(runningScore);
      setCollectedByType({ ...runningCollected });
      setUpgradesCreated(runningUpgrades);
      setMatch5SkillsTriggered(runningMatch5);
      setMatchesTriggered(runningMatches);

      if (settings.animationsEnabled) {
        await sleep(wave.skills.length > 0 ? 270 : 190);
        if (sessionTokenRef.current !== token) return;
      }

      setClearingSet(new Set());
      setSkillHighlightSet(new Set());
      if (wave.spawns.length > 0) {
        setBoard(wave.boardAfterClear);
        setForgedSet(new Set(wave.spawns.map((s) => coordKey(s.coord.r, s.coord.c))));
        if (settings.animationsEnabled) {
          await sleep(170);
          if (sessionTokenRef.current !== token) return;
        }
        setForgedSet(new Set());
      }

      const drops: Record<string, number> = {};
      for (const dt of wave.dropTracks) {
        drops[dt.id] = Math.max(1, dt.toR - dt.fromR);
      }
      setDropOffsets(drops);
      setBoard(wave.boardAfterGravity);

      if (settings.animationsEnabled) {
        await sleep(200);
        if (sessionTokenRef.current !== token) return;
      }
      setDropOffsets({});
    }

    if (waves.length > 0 || !keepBannerIfNoWaves) {
      setBannerText(null);
    }

    if (didAutoShuffle && shuffledBoard) {
      soundEngine.playAutoShuffle();
      setShuffleNotice(true);
      setBoard(shuffledBoard);
      window.setTimeout(() => {
        if (sessionTokenRef.current === token) {
          setShuffleNotice(false);
        }
      }, 2200);
    }

    setIsAnimating(false);

    const finalSnapshot = {
      score: runningScore,
      collectedByType: runningCollected,
      upgradesCreated: runningUpgrades,
      match5SkillsTriggered: runningMatch5,
    };

    const won = areAllMissionsCompleted(level.missions, finalSnapshot);
    if (won && !outcomeReportedRef.current) {
      outcomeReportedRef.current = true;
      const stars = calculateMergeStars(runningScore, level.starThresholds, true);
      setEarnedStars(stars);
      soundEngine.playVictory();
      setModalState('victory');
      onLevelComplete({
        levelId: level.id,
        won: true,
        score: runningScore,
        stars,
        matchesTriggered: runningMatches,
        upgradesCreated: runningUpgrades,
        match5SkillsTriggered: runningMatch5,
        collectedByType: runningCollected,
      });
      return;
    }

    if (nextMovesLeft <= 0 && !outcomeReportedRef.current) {
      outcomeReportedRef.current = true;
      soundEngine.playDefeat();
      setModalState('defeat');
      onLevelComplete({
        levelId: level.id,
        won: false,
        score: runningScore,
        stars: 0,
        matchesTriggered: runningMatches,
        upgradesCreated: runningUpgrades,
        match5SkillsTriggered: runningMatch5,
        collectedByType: runningCollected,
      });
    }
  };

  const executeSwap = async (from: MergeCoord, to: MergeCoord) => {
    if (isAnimating || modalState !== 'none' || movesLeft <= 0) return;

    const currentToken = sessionTokenRef.current;
    setSelectedCoord(null);

    const resolution = resolveSwap(board, from, to);

    if (!resolution.valid) {
      soundEngine.playMergeInvalid();
      setInvalidPair([from, to]);
      await sleep(settings.animationsEnabled ? 280 : 60);
      if (sessionTokenRef.current !== currentToken) return;
      setInvalidPair(null);
      return;
    }

    soundEngine.playMergeSwap();
    setIsAnimating(true);

    const swappedBoard = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
    const a = swappedBoard[from.r][from.c];
    const b = swappedBoard[to.r][to.c];
    swappedBoard[from.r][from.c] = b;
    swappedBoard[to.r][to.c] = a;
    setBoard(swappedBoard);

    const nextMovesLeft = Math.max(0, movesLeft - 1);
    setMovesLeft(nextMovesLeft);

    if (settings.animationsEnabled) {
      await sleep(110);
      if (sessionTokenRef.current !== currentToken) return;
    }

    await playCascadeWavesAndFinalize({
      token: currentToken,
      waves: resolution.waves,
      didAutoShuffle: resolution.didAutoShuffle,
      shuffledBoard: resolution.shuffledBoard,
      startScore: score,
      startCollected: collectedByType,
      startUpgrades: upgradesCreated,
      startMatch5: match5SkillsTriggered,
      startMatches: matchesTriggered,
      nextMovesLeft,
    });
  };

  const executeRemovePieceBooster = async (target: MergeCoord) => {
    if (isAnimating || modalState !== 'none' || boosters.remove <= 0) return;
    const currentToken = sessionTokenRef.current;
    const resolution = resolveRemovePieceBooster(board, target);

    if (!resolution.valid || !resolution.removedType) {
      soundEngine.playMergeInvalid();
      setInvalidPair([target, target]);
      showTemporaryBanner('Ô không hợp lệ — chưa tiêu hao vật phẩm!', currentToken, 1300);
      await sleep(settings.animationsEnabled ? 260 : 60);
      if (sessionTokenRef.current !== currentToken) return;
      setInvalidPair(null);
      return;
    }

    setActiveBooster(null);
    setSelectedCoord(null);
    setBoosters((prev) => ({ ...prev, remove: Math.max(0, prev.remove - 1) }));
    setIsAnimating(true);
    soundEngine.playBoosterRemove();

    const targetKey = coordKey(target.r, target.c);
    setBoosterRemovingKey(targetKey);
    setBannerText(
      `Thủ tiêu ${MERGE_PIECE_NAMES[resolution.removedType]} · +${resolution.initialScoreGained}`
    );

    const nextScore = score + resolution.initialScoreGained;
    const nextCollected = {
      ...collectedByType,
      [resolution.removedType]: collectedByType[resolution.removedType] + 1,
    };
    setScore(nextScore);
    setCollectedByType(nextCollected);

    if (settings.animationsEnabled) {
      await sleep(240);
      if (sessionTokenRef.current !== currentToken) return;
    }
    setBoosterRemovingKey(null);

    const drops: Record<string, number> = {};
    for (const dt of resolution.initialDropTracks) {
      drops[dt.id] = Math.max(1, dt.toR - dt.fromR);
    }
    setDropOffsets(drops);
    setBoard(resolution.initialBoardAfterGravity);

    if (settings.animationsEnabled) {
      await sleep(210);
      if (sessionTokenRef.current !== currentToken) return;
    }
    setDropOffsets({});

    await playCascadeWavesAndFinalize({
      token: currentToken,
      waves: resolution.waves,
      didAutoShuffle: resolution.didAutoShuffle,
      shuffledBoard: resolution.shuffledBoard,
      startScore: nextScore,
      startCollected: nextCollected,
      startUpgrades: upgradesCreated,
      startMatch5: match5SkillsTriggered,
      startMatches: matchesTriggered,
      nextMovesLeft: movesLeft,
    });
  };

  const executePawnPromotionBooster = async (target: MergeCoord) => {
    if (isAnimating || modalState !== 'none' || boosters.promote <= 0) return;
    const currentToken = sessionTokenRef.current;
    const resolution = resolvePawnPromotionBooster(board, target);

    if (!resolution.valid || !resolution.promotedTo) {
      soundEngine.playMergeInvalid();
      setInvalidPair([target, target]);
      showTemporaryBanner('Chỉ chọn được quân Tốt để thăng cấp!', currentToken, 1400);
      await sleep(settings.animationsEnabled ? 260 : 60);
      if (sessionTokenRef.current !== currentToken) return;
      setInvalidPair(null);
      return;
    }

    setActiveBooster(null);
    setSelectedCoord(null);
    setBoosters((prev) => ({ ...prev, promote: Math.max(0, prev.promote - 1) }));
    setIsAnimating(true);
    soundEngine.playBoosterPromote();

    const targetKey = coordKey(target.r, target.c);
    setBoard(resolution.boardAfterPromote);
    setBoosterPromotedKey(targetKey);
    const label = `Thăng cấp Tốt → ${MERGE_PIECE_NAMES[resolution.promotedTo]}!`;
    setBannerText(label);

    if (settings.animationsEnabled) {
      await sleep(320);
      if (sessionTokenRef.current !== currentToken) return;
    }
    setBoosterPromotedKey(null);

    await playCascadeWavesAndFinalize({
      token: currentToken,
      waves: resolution.waves,
      didAutoShuffle: resolution.didAutoShuffle,
      shuffledBoard: resolution.shuffledBoard,
      startScore: score,
      startCollected: collectedByType,
      startUpgrades: upgradesCreated,
      startMatch5: match5SkillsTriggered,
      startMatches: matchesTriggered,
      nextMovesLeft: movesLeft,
    });
  };

  const executeFreeSwapBooster = async (from: MergeCoord, to: MergeCoord) => {
    if (isAnimating || modalState !== 'none' || boosters['free-swap'] <= 0) return;
    const currentToken = sessionTokenRef.current;
    const resolution = resolveFreeSwapBooster(board, from, to);

    if (!resolution.valid) {
      soundEngine.playMergeInvalid();
      setSelectedCoord(null);
      setInvalidPair([from, to]);
      showTemporaryBanner('Hãy chọn 2 quân khác loại để đổi chỗ!', currentToken, 1400);
      await sleep(settings.animationsEnabled ? 260 : 60);
      if (sessionTokenRef.current !== currentToken) return;
      setInvalidPair(null);
      return;
    }

    setActiveBooster(null);
    setSelectedCoord(null);
    setBoosters((prev) => ({
      ...prev,
      'free-swap': Math.max(0, prev['free-swap'] - 1),
    }));
    setIsAnimating(true);
    soundEngine.playBoosterFreeSwap();

    const swappedBoard = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
    const a = swappedBoard[from.r][from.c];
    const b = swappedBoard[to.r][to.c];
    swappedBoard[from.r][from.c] = b;
    swappedBoard[to.r][to.c] = a;
    setBoard(swappedBoard);

    if (resolution.waves.length === 0) {
      setBannerText('Đã di chuyển tự do!');
    }

    if (settings.animationsEnabled) {
      await sleep(160);
      if (sessionTokenRef.current !== currentToken) return;
    }

    await playCascadeWavesAndFinalize({
      token: currentToken,
      waves: resolution.waves,
      didAutoShuffle: resolution.didAutoShuffle,
      shuffledBoard: resolution.shuffledBoard,
      startScore: score,
      startCollected: collectedByType,
      startUpgrades: upgradesCreated,
      startMatch5: match5SkillsTriggered,
      startMatches: matchesTriggered,
      nextMovesLeft: movesLeft,
    });
  };

  const handleToggleBooster = (booster: MergeBoosterType) => {
    if (isAnimating || modalState !== 'none') return;
    if (boosters[booster] <= 0) {
      soundEngine.playMergeInvalid();
      return;
    }
    soundEngine.playSelect();
    setSelectedCoord(null);
    setActiveBooster((curr) => (curr === booster ? null : booster));
  };

  const handleTilePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    r: number,
    c: number
  ) => {
    if (isAnimating || modalState !== 'none' || activeBooster !== null) return;
    swipeStartRef.current = {
      coord: { r, c },
      x: e.clientX,
      y: e.clientY,
    };
  };

  const handleTilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!swipeStartRef.current || isAnimating || modalState !== 'none' || activeBooster !== null) {
      return;
    }
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    const threshold = 20;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    const { r, c } = swipeStartRef.current.coord;
    swipeStartRef.current = null;

    let nr = r;
    let nc = c;
    if (Math.abs(dx) > Math.abs(dy)) {
      nc += dx > 0 ? 1 : -1;
    } else {
      nr += dy > 0 ? 1 : -1;
    }
    if (nr >= 0 && nr < MERGE_BOARD_SIZE && nc >= 0 && nc < MERGE_BOARD_SIZE) {
      void executeSwap({ r, c }, { r: nr, c: nc });
    }
  };

  const handleTileClick = (r: number, c: number) => {
    if (isAnimating || modalState !== 'none') return;
    swipeStartRef.current = null;

    if (activeBooster === 'remove') {
      void executeRemovePieceBooster({ r, c });
      return;
    }

    if (activeBooster === 'promote') {
      void executePawnPromotionBooster({ r, c });
      return;
    }

    if (activeBooster === 'free-swap') {
      if (!selectedCoord) {
        soundEngine.playSelect();
        setSelectedCoord({ r, c });
        return;
      }
      if (selectedCoord.r === r && selectedCoord.c === c) {
        setSelectedCoord(null);
        return;
      }
      void executeFreeSwapBooster(selectedCoord, { r, c });
      return;
    }

    if (!selectedCoord) {
      soundEngine.playSelect();
      setSelectedCoord({ r, c });
      return;
    }

    if (selectedCoord.r === r && selectedCoord.c === c) {
      setSelectedCoord(null);
      return;
    }

    const dr = Math.abs(selectedCoord.r - r);
    const dc = Math.abs(selectedCoord.c - c);
    if ((dr === 1 && dc === 0) || (dr === 0 && dc === 1)) {
      void executeSwap(selectedCoord, { r, c });
    } else {
      soundEngine.playSelect();
      setSelectedCoord({ r, c });
    }
  };

  const isInvalidCell = (r: number, c: number) =>
    invalidPair !== null &&
    ((invalidPair[0].r === r && invalidPair[0].c === c) ||
      (invalidPair[1].r === r && invalidPair[1].c === c));

  return (
    <div
      className={`min-h-[100dvh] w-full flex flex-col bg-gradient-to-b ${biome.bgGradient} text-slate-100 select-none overflow-x-hidden`}
    >
      {/* Top HUD Bar */}
      <header className="pt-safe px-safe bg-black/40 backdrop-blur-md border-b border-white/10 shrink-0">
        <div className="max-w-3xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalState('paused')}
              aria-label="Tạm dừng"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center transition"
            >
              <Pause className="w-4 h-4 text-amber-200" />
            </button>

            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-300/90 truncate">
                {biome.name} · Màn {level.id}
              </p>
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {level.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalState('guide')}
              aria-label="Quy tắc ghép quân"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center transition"
            >
              <BookOpen className="w-4 h-4 text-emerald-300" />
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              aria-label={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center transition"
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-amber-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Play Workspace */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-5 px-safe py-3 sm:py-5 pb-safe flex flex-col items-center gap-3">
        {/* Moves, Score & Missions Panel */}
        <section className="w-full max-w-[460px] rounded-2xl border border-white/12 bg-black/45 backdrop-blur-md p-3 sm:p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            {/* Moves Counter */}
            <div
              className={`rounded-xl border px-3 py-1.5 text-center min-w-[84px] ${
                movesLeft <= 5
                  ? 'border-rose-400/60 bg-rose-950/60 text-rose-100'
                  : 'border-amber-400/35 bg-amber-950/35 text-amber-100'
              }`}
            >
              <div className="text-[10px] uppercase tracking-wider opacity-75">Lượt còn</div>
              <div className="text-xl font-bold font-mono-nums leading-tight">{movesLeft}</div>
            </div>

            {/* Score & Star Meter */}
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="text-slate-300 font-medium">Điểm số</span>
                <span className="font-mono-nums font-bold text-amber-300 text-sm sm:text-base">
                  {score.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-slate-800/90 overflow-hidden border border-white/10">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-amber-200 transition-all duration-300"
                  style={{ width: `${starPercent}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono-nums text-slate-300/80">
                {level.starThresholds.map((threshold, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-0.5 ${
                      score >= threshold ? 'text-amber-300 font-bold' : ''
                    }`}
                  >
                    <Star
                      className={`w-2.5 h-2.5 ${
                        score >= threshold ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                      }`}
                    />
                    {threshold.toLocaleString('vi-VN')}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Mission Checklist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-white/10">
            {level.missions.map((mission) => {
              const current = getMissionCurrentValue(mission, progressSnapshot);
              const done = isMissionCompleted(mission, progressSnapshot);
              const cappedCurrent = Math.min(current, mission.target);

              return (
                <div
                  key={mission.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                    done
                      ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-100'
                      : 'border-white/10 bg-white/5 text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {mission.pieceType ? (
                      <span className="w-5 h-5 shrink-0">
                        <ChessPieceSvg type={mission.pieceType} color="w" />
                      </span>
                    ) : mission.type === 'match5' ? (
                      <Zap className="w-4 h-4 text-cyan-300 shrink-0" />
                    ) : mission.type === 'upgrade' ? (
                      <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    )}
                    <span className="truncate font-medium">{mission.label}</span>
                  </div>

                  <span className="font-mono-nums font-bold shrink-0 inline-flex items-center gap-1">
                    {done ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <span>
                        {cappedCurrent}/{mission.target}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Short Contextual Tutorial Tip on Early Levels */}
        {level.tutorialTip && !dismissedTip && (
          <div className="w-full max-w-[460px] rounded-xl border border-amber-400/35 bg-amber-950/45 px-3 py-2 flex items-start justify-between gap-2 text-xs text-amber-100">
            <p className="leading-relaxed">{level.tutorialTip}</p>
            <button
              type="button"
              onClick={() => setDismissedTip(true)}
              aria-label="Ẩn hướng dẫn"
              className="p-1 text-amber-200/75 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Booster Instruction Strip */}
        {activeBooster && (
          <div
            className={`w-full max-w-[460px] rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs font-medium ${
              activeBooster === 'remove'
                ? 'border-rose-400/55 bg-rose-950/60 text-rose-100'
                : activeBooster === 'promote'
                ? 'border-amber-400/55 bg-amber-950/60 text-amber-100'
                : 'border-cyan-400/55 bg-cyan-950/60 text-cyan-100'
            }`}
          >
            <span className="truncate">
              {activeBooster === 'remove'
                ? 'Thủ tiêu quân: Chọn 1 quân bất kỳ để xóa ngay (không tốn lượt)'
                : activeBooster === 'promote'
                ? 'Thăng cấp Tốt: Chọn 1 quân Tốt để biến thành Mã/Xe/Tượng/Hậu'
                : selectedCoord
                ? 'Đổi tự do: Chọn quân thứ hai bất kỳ trên bàn cờ để đổi chỗ'
                : 'Đổi tự do: Chọn quân thứ nhất bất kỳ trên bàn cờ'}
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveBooster(null);
                setSelectedCoord(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-xs font-semibold hover:bg-black/60 shrink-0"
            >
              Hủy
            </button>
          </div>
        )}

        {/* 8x8 Interactive Board */}
        <section className="relative w-full max-w-[min(94vw,448px)] aspect-square">
          <div
            className="w-full h-full rounded-2xl border-2 border-amber-300/35 bg-[#0a1713]/90 p-1.5 shadow-[0_18px_45px_rgba(0,0,0,0.65)] grid grid-cols-8 grid-rows-8 gap-0.5 touch-none"
            role="grid"
            aria-label="Bàn cờ Chess Merge 8x8"
          >
            {board.map((row, r) =>
              row.map((cell, c) => {
                const key = coordKey(r, c);
                const isDark = (r + c) % 2 === 1;
                const isSelected = selectedCoord?.r === r && selectedCoord?.c === c;
                const isClearing = clearingSet.has(key);
                const isSkillHit = skillHighlightSet.has(key);
                const isForged = forgedSet.has(key);
                const isBoosterRemoving = boosterRemovingKey === key;
                const isBoosterPromoted = boosterPromotedKey === key;
                const invalid = isInvalidCell(r, c);
                const dropRows = cell ? dropOffsets[cell.id] ?? 0 : 0;

                const isValidPromoteTarget =
                  activeBooster === 'promote' && cell?.type === 'p';
                const isDimmedPromote =
                  activeBooster === 'promote' && cell?.type !== 'p';
                const selectedType =
                  selectedCoord ? board[selectedCoord.r][selectedCoord.c]?.type : null;
                const isDimmedSameTypeFreeSwap =
                  activeBooster === 'free-swap' &&
                  selectedCoord !== null &&
                  !isSelected &&
                  selectedType !== null &&
                  cell?.type === selectedType;

                return (
                  <button
                    key={key}
                    type="button"
                    onPointerDown={(e) => handleTilePointerDown(e, r, c)}
                    onPointerMove={handleTilePointerMove}
                    onClick={() => handleTileClick(r, c)}
                    aria-label={
                      cell ? `Ô ${r + 1}-${c + 1}: ${MERGE_PIECE_NAMES[cell.type]}` : `Ô ${r + 1}-${c + 1}`
                    }
                    className={`relative rounded-lg flex items-center justify-center p-1 transition-all focus:outline-none ${
                      isDark ? 'bg-[#19332a]/90' : 'bg-[#284f41]/85'
                    } ${
                      isSelected
                        ? activeBooster === 'free-swap'
                          ? 'ring-2 ring-cyan-300 bg-cyan-500/30 shadow-[inset_0_0_12px_rgba(34,211,238,0.5)]'
                          : 'ring-2 ring-amber-300 bg-amber-500/25 shadow-[inset_0_0_12px_rgba(251,191,36,0.45)]'
                        : isValidPromoteTarget
                        ? 'ring-2 ring-amber-300/85 bg-amber-500/20 hover:brightness-110'
                        : activeBooster === 'remove'
                        ? 'hover:ring-2 hover:ring-rose-400/80 hover:bg-rose-500/20'
                        : 'hover:brightness-110'
                    } ${isSkillHit ? 'ring-2 ring-cyan-300/90 bg-cyan-400/25' : ''} ${
                      isBoosterPromoted ? 'ring-2 ring-amber-200 bg-amber-400/30' : ''
                    } ${invalid ? 'animate-merge-shake ring-2 ring-rose-400 bg-rose-500/25' : ''}`}
                  >
                    {isSkillHit && (
                      <span
                        className="absolute inset-0 rounded-lg bg-gradient-to-br from-cyan-300/50 to-amber-300/35 animate-merge-skill pointer-events-none"
                        aria-hidden="true"
                      />
                    )}

                    {isBoosterPromoted && (
                      <span
                        className="absolute inset-0 rounded-lg bg-gradient-to-t from-amber-400/45 via-yellow-200/35 to-transparent animate-merge-skill pointer-events-none"
                        aria-hidden="true"
                      />
                    )}

                    {cell && (
                      <div
                        key={cell.id}
                        style={
                          dropRows > 0
                            ? ({ '--drop-rows': dropRows } as React.CSSProperties)
                            : undefined
                        }
                        className={`w-full h-full rounded-md ring-1 flex items-center justify-center p-0.5 transition-opacity ${
                          PIECE_RING_STYLE[cell.type]
                        } ${isClearing ? 'animate-merge-pop' : ''} ${
                          isBoosterRemoving ? 'animate-merge-booster-remove' : ''
                        } ${isBoosterPromoted ? 'animate-merge-booster-promote ring-2 ring-amber-200' : ''} ${
                          isForged ? 'animate-merge-forge ring-2 ring-amber-300' : ''
                        } ${dropRows > 0 ? 'animate-merge-drop' : ''} ${
                          isDimmedPromote || isDimmedSameTypeFreeSwap ? 'opacity-45' : ''
                        }`}
                      >
                        <ChessPieceSvg type={cell.type} color="w" />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Floating Wave / Combo / Skill Toast (non-blocking) */}
          {bannerText && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-xl border border-amber-300/60 bg-black/80 px-3.5 py-1.5 text-xs sm:text-sm font-display font-bold text-amber-200 shadow-lg whitespace-nowrap">
              {bannerText}
            </div>
          )}

          {shuffleNotice && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 rounded-xl border border-cyan-300/60 bg-slate-950/90 px-3.5 py-1.5 text-xs font-semibold text-cyan-200 shadow-lg whitespace-nowrap">
              Hết nước đi · Tự động xáo trộn bàn cờ!
            </div>
          )}
        </section>

        {/* Booster Toolbar (3 Tactical Items) */}
        <section
          aria-label="Vật phẩm hỗ trợ"
          className="w-full max-w-[460px] grid grid-cols-3 gap-2"
        >
          <button
            type="button"
            disabled={boosters.remove <= 0 || isAnimating}
            onClick={() => handleToggleBooster('remove')}
            className={`relative min-h-[54px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.98] ${
              activeBooster === 'remove'
                ? 'border-rose-300 bg-rose-600/35 text-white shadow-[0_0_18px_rgba(244,63,94,0.4)]'
                : boosters.remove > 0
                ? 'border-rose-400/35 bg-[#1b1218]/85 text-rose-100 hover:border-rose-300/70'
                : 'border-white/10 bg-black/35 text-slate-500 opacity-55 cursor-not-allowed'
            }`}
          >
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/55 border border-white/15 text-[10px] font-mono-nums font-bold leading-none">
              ×{boosters.remove}
            </span>
            <Crosshair className="w-4 h-4 text-rose-300" />
            <span className="text-[11px] font-bold leading-tight">Thủ Tiêu</span>
          </button>

          <button
            type="button"
            disabled={boosters.promote <= 0 || isAnimating}
            onClick={() => handleToggleBooster('promote')}
            className={`relative min-h-[54px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.98] ${
              activeBooster === 'promote'
                ? 'border-amber-300 bg-amber-500/30 text-white shadow-[0_0_18px_rgba(251,191,36,0.4)]'
                : boosters.promote > 0
                ? 'border-amber-400/35 bg-[#1e1a0e]/85 text-amber-100 hover:border-amber-300/70'
                : 'border-white/10 bg-black/35 text-slate-500 opacity-55 cursor-not-allowed'
            }`}
          >
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/55 border border-white/15 text-[10px] font-mono-nums font-bold leading-none">
              ×{boosters.promote}
            </span>
            <ArrowUpCircle className="w-4 h-4 text-amber-300" />
            <span className="text-[11px] font-bold leading-tight">Thăng Cấp</span>
          </button>

          <button
            type="button"
            disabled={boosters['free-swap'] <= 0 || isAnimating}
            onClick={() => handleToggleBooster('free-swap')}
            className={`relative min-h-[54px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.98] ${
              activeBooster === 'free-swap'
                ? 'border-cyan-300 bg-cyan-500/30 text-white shadow-[0_0_18px_rgba(34,211,238,0.4)]'
                : boosters['free-swap'] > 0
                ? 'border-cyan-400/35 bg-[#0e1f29]/85 text-cyan-100 hover:border-cyan-300/70'
                : 'border-white/10 bg-black/35 text-slate-500 opacity-55 cursor-not-allowed'
            }`}
          >
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/55 border border-white/15 text-[10px] font-mono-nums font-bold leading-none">
              ×{boosters['free-swap']}
            </span>
            <ArrowLeftRight className="w-4 h-4 text-cyan-300" />
            <span className="text-[11px] font-bold leading-tight">Đổi Tự Do</span>
          </button>
        </section>

        {/* Bottom Quick Piece Legend */}
        <footer className="w-full max-w-[460px] flex items-center justify-between gap-1 rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[10px] sm:text-[11px] text-slate-200/85">
          {(
            [
              ['p', 10],
              ['n', 20],
              ['r', 30],
              ['b', 40],
              ['q', 50],
              ['k', 100],
            ] as [MergePieceType, number][]
          ).map(([type, pts]) => (
            <div key={type} className="flex items-center gap-1">
              <span className="w-4 h-4 shrink-0">
                <ChessPieceSvg type={type} color="w" />
              </span>
              <span className="font-mono-nums">{pts}</span>
            </div>
          ))}
        </footer>
      </main>

      {/* Pause Modal */}
      {modalState === 'paused' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-emerald-700/50 bg-[#0d211a] p-5 shadow-2xl space-y-3">
            <h2 className="font-display text-xl font-bold text-amber-100 text-center">
              Tạm Dừng
            </h2>
            <p className="text-xs text-slate-300 text-center">
              Màn {level.id} · {level.name}
            </p>
            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={() => setModalState('none')}
                className="w-full min-h-[48px] rounded-xl bg-amber-400 text-slate-950 font-display font-bold flex items-center justify-center gap-2 hover:bg-amber-300 transition"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>Tiếp Tục</span>
              </button>
              <button
                type="button"
                onClick={resetStage}
                className="w-full min-h-[48px] rounded-xl border border-emerald-600/50 bg-[#143026] text-emerald-50 font-semibold flex items-center justify-center gap-2 hover:bg-[#1a3e31] transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Chơi Lại</span>
              </button>
              <button
                type="button"
                onClick={() => setModalState('guide')}
                className="w-full min-h-[48px] rounded-xl border border-white/15 bg-white/5 text-slate-100 font-semibold flex items-center justify-center gap-2 hover:bg-white/10 transition"
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
                <span>Quy Tắc Ghép Quân</span>
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="w-full min-h-[48px] rounded-xl border border-rose-500/35 bg-rose-950/35 text-rose-100 font-semibold flex items-center justify-center gap-2 hover:bg-rose-900/45 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Về Bản Đồ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules / Upgrade Reference Modal */}
      {modalState === 'guide' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl border border-emerald-600/45 bg-[#0d2019] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-amber-100">
                Quy Tắc CHESS MERGE
              </h2>
              <button
                type="button"
                onClick={() => setModalState('none')}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200 leading-relaxed">
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="font-semibold text-amber-300 mb-1">Ghép 3 (Hàng ngang / Dọc)</p>
                <p>Xóa 3 quân giống nhau và cộng điểm theo loại quân.</p>
              </div>
              <div className="rounded-xl border border-amber-400/25 bg-black/30 p-3">
                <p className="font-semibold text-amber-300 mb-1">Ghép 4 · Chuỗi Nâng Cấp</p>
                <ul className="space-y-0.5 font-medium">
                  <li>• 4 Tốt → 1 Hậu</li>
                  <li>• 4 Mã → 1 Xe</li>
                  <li>• 4 Xe → 1 Tượng</li>
                  <li>• 4 Tượng → 1 Hậu</li>
                  <li>• 4 Hậu → 1 Vua</li>
                </ul>
              </div>
              <div className="rounded-xl border border-cyan-400/30 bg-black/30 p-3">
                <p className="font-semibold text-cyan-300 mb-1">Ghép 5 · Kỹ Năng Đặc Biệt</p>
                <ul className="space-y-0.5">
                  <li>• 5 Tốt: Cộng 50 điểm & tạo 1 Vua (không quét).</li>
                  <li>• 5 Mã: Quét 8 ô hình chữ L quanh tâm.</li>
                  <li>• 5 Xe: Quét toàn bộ hàng ngang & cột dọc.</li>
                  <li>• 5 Tượng: Quét 4 đường chéo qua tâm.</li>
                  <li>• 5 Hậu: Kết hợp kỹ năng Xe + Tượng.</li>
                  <li>• 5 Vua: Quét sạch toàn bộ 64 ô bàn cờ!</li>
                </ul>
              </div>
              <div className="rounded-xl border border-emerald-400/30 bg-black/30 p-3">
                <p className="font-semibold text-emerald-300 mb-1">3 Vật Phẩm Hỗ Trợ (Không tốn lượt)</p>
                <ul className="space-y-0.5">
                  <li>• Thủ tiêu quân: Xóa 1 quân bất kỳ, quân trên rơi xuống & kích hoạt Combo.</li>
                  <li>• Thăng cấp Tốt: Biến 1 Tốt ngẫu nhiên thành Mã, Xe, Tượng hoặc Hậu (không ra Vua).</li>
                  <li>• Đổi tự do: Đổi chỗ 2 quân khác loại bất kỳ không cần nằm cạnh nhau.</li>
                </ul>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModalState('none')}
              className="w-full min-h-[46px] rounded-xl bg-amber-400 text-slate-950 font-bold text-sm hover:bg-amber-300 transition"
            >
              Đã Hiểu
            </button>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {modalState === 'victory' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/50 bg-[#0d211a] p-6 shadow-2xl text-center space-y-4">
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-9 h-9 ${
                    s <= earnedStars
                      ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.65)]'
                      : 'text-slate-700'
                  }`}
                />
              ))}
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Hoàn Thành Màn {level.id}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-amber-100 mt-1">
                Chiến Thắng!
              </h2>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-300">Điểm đạt được</span>
                <span className="font-mono-nums font-bold text-amber-300">
                  {score.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-300">Lượt còn lại</span>
                <span className="font-mono-nums font-semibold text-emerald-300">{movesLeft}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              {hasNextLevel && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-display font-bold shadow-lg hover:brightness-105 transition"
                >
                  Màn Tiếp Theo
                </button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={resetStage}
                  className="min-h-[46px] rounded-xl border border-emerald-600/50 bg-[#143026] text-emerald-50 font-semibold text-sm hover:bg-[#1a3e31] transition"
                >
                  Chơi Lại
                </button>
                <button
                  type="button"
                  onClick={onExitToMap}
                  className="min-h-[46px] rounded-xl border border-white/15 bg-white/5 text-slate-100 font-semibold text-sm hover:bg-white/10 transition"
                >
                  Bản Đồ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Defeat Modal */}
      {modalState === 'defeat' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-rose-500/45 bg-[#1b1216] p-6 shadow-2xl text-center space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                Hết 25 Lượt Đổi
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white mt-1">
                Chưa Đạt Nhiệm Vụ
              </h2>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 space-y-1.5 text-left text-xs">
              {level.missions.map((m) => {
                const cur = Math.min(m.target, getMissionCurrentValue(m, progressSnapshot));
                const ok = cur >= m.target;
                return (
                  <div key={m.id} className="flex items-center justify-between gap-2">
                    <span className={ok ? 'text-emerald-300' : 'text-slate-200'}>{m.label}</span>
                    <span className="font-mono-nums font-bold text-amber-200">
                      {cur}/{m.target}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetStage}
                className="min-h-[48px] rounded-xl bg-amber-400 text-slate-950 font-display font-bold text-sm hover:bg-amber-300 transition"
              >
                Thử Lại
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="min-h-[48px] rounded-xl border border-white/15 bg-white/5 text-slate-100 font-semibold text-sm hover:bg-white/10 transition"
              >
                Bản Đồ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
