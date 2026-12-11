import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Flag,
  Lock,
  Navigation,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { getSurvivalStageById, SURVIVAL_STAGES } from '../data/survivalCampaign';
import {
  PLAYER_FACTION_THEME,
  resolveOutpostDisplayTheme,
} from '../data/survivalFactions';
import {
  closeOutpostShopPermanently,
  computeFogVisibility,
  coordToKey,
  createSurvivalStateFromTemplate,
  evaluateAutoMoveStepThreat,
  executeAlliedMove,
  executeEnemyCombatTurn,
  getLegalSurvivalMoves,
  getOutpostAt,
  isAlliedKingInCheck,
  openOutpostShop,
  planSurvivalAutoMove,
  purchaseFromOutpostShop,
  sameCoord,
  SURVIVAL_DISENGAGE_ROUNDS_REQUIRED,
  SURVIVAL_MAX_ESCORTS,
  SURVIVAL_PIECE_NAMES,
  SURVIVAL_UNIT_PRICES,
} from '../engine/survivalEngine';
import {
  completeSurvivalStageAndAdvance,
  restartCurrentSurvivalStage,
  saveActiveSurvivalProgress,
  survivalSaveRepository,
  updateInitialArmySetup,
} from '../storage/survivalSaveSystem';
import type {
  SurvivalCoord,
  SurvivalGameState,
  SurvivalOutpost,
  SurvivalPieceType,
  SurvivalSaveData,
  SurvivalUnit,
} from '../types/survival';
import { ChessPieceSvg } from './ChessPieceSvg';
import {
  SURVIVAL_WARROOM_BACKDROP,
  SurvivalBattlefieldPiece,
  SurvivalUnitPortraitSvg,
} from './SurvivalArt';
import { SurvivalBattlefieldCanvas } from './SurvivalBattlefieldCanvas';
import { SurvivalMinimap } from './SurvivalMinimap';

interface ChessSurvivalScreenProps {
  saveData: SurvivalSaveData;
  onUpdateSaveData: (next: SurvivalSaveData) => void;
  onBackToMenu: () => void;
}

const RECRUITABLE_TYPES: Array<Exclude<SurvivalPieceType, 'k'>> = ['p', 'n', 'b', 'r', 'q'];
const BASE_TILE_PX = 46;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.65;
const DRAG_THRESHOLD_PX = 6;
const HOLD_TO_DRAG_MS = 135;

function computeTileSize(scale: number): number {
  return Math.max(24, Math.round(BASE_TILE_PX * scale));
}

const PIECE_TACTICAL_ROLE: Record<Exclude<SurvivalPieceType, 'k'>, string> = {
  p: 'Bộ binh tuyến đầu',
  n: 'Kỵ binh vượt sông',
  b: 'Tầm xa đường chéo',
  r: 'Công thành trực diện',
  q: 'Chủ lực cơ động',
};

interface ActiveDragState {
  unit: SurvivalUnit;
  visualX: number;
  visualY: number;
  targetCoord: SurvivalCoord | null;
  isTargetValid: boolean;
  isCaptureTarget: boolean;
  isOriginSquare: boolean;
}

interface SnapBackState {
  unitId: string;
  dx: number;
  dy: number;
}

interface AutoMoveContext {
  unitId: string;
  destination: SurvivalCoord;
  route: SurvivalCoord[];
  status: 'preview' | 'running' | 'paused_threat';
  threatMessage: string | null;
}

type GestureContext =
  | { mode: 'idle' }
  | {
      mode: 'pending_piece';
      pointerId: number;
      pointerType: string;
      unit: SurvivalUnit;
      startX: number;
      startY: number;
      movedDist: number;
      holdTimerId: number | null;
    }
  | {
      mode: 'dragging_piece';
      pointerId: number;
      pointerType: string;
      unit: SurvivalUnit;
      originRectCenterX: number;
      originRectCenterY: number;
    }
  | {
      mode: 'pending_pan' | 'panning';
      pointerId: number;
      startX: number;
      startY: number;
      scrollLeft: number;
      scrollTop: number;
      movedDist: number;
      downCoord: SurvivalCoord | null;
    }
  | {
      mode: 'pinch';
      startDist: number;
      startZoom: number;
      startMidX: number;
      startMidY: number;
      startScrollLeft: number;
      startScrollTop: number;
    };

function clampZoom(val: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(val * 100) / 100));
}

export const ChessSurvivalScreen: React.FC<ChessSurvivalScreenProps> = ({
  saveData,
  onUpdateSaveData,
  onBackToMenu,
}) => {
  const [gameState, setGameState] = useState<SurvivalGameState | null>(
    () => saveData.activeStageState
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 0.88 : 0.96
  );
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [confirmCampaignResetOpen, setConfirmCampaignResetOpen] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);

  // Army Builder interaction state
  const [replacingUnitId, setReplacingUnitId] = useState<string | null>(null);
  const [selectedFormationUnitId, setSelectedFormationUnitId] = useState<string | null>(null);
  const [justRecruitedUnitId, setJustRecruitedUnitId] = useState<string | null>(null);

  // Battlefield visual feedback & info drawers
  const [inspectedOutpostId, setInspectedOutpostId] = useState<string | null>(null);
  const [combatIntelOpen, setCombatIntelOpen] = useState(false);
  const [lastMovedUnitId, setLastMovedUnitId] = useState<string | null>(null);
  const [hitFlashKey, setHitFlashKey] = useState<string | null>(null);
  const [capturedOutpostBurstId, setCapturedOutpostBurstId] = useState<string | null>(null);
  const [goldFloat, setGoldFloat] = useState<{ key: number; amount: number } | null>(null);

  // Drag-and-drop & snap-back visual state
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [snapBack, setSnapBack] = useState<SnapBackState | null>(null);

  // Free March Auto Move state & safety refs
  const [autoMoveState, setAutoMoveState] = useState<AutoMoveContext | null>(null);
  const [autoMoveNotice, setAutoMoveNotice] = useState<string | null>(null);

  const prevGoldRef = useRef<number | null>(null);
  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const boardGridRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<GestureContext>({ mode: 'idle' });
  const zoomScaleRef = useRef<number>(zoomScale);
  const pendingZoomScrollRef = useRef<{ left: number; top: number } | null>(null);
  const gameStateRef = useRef<SurvivalGameState | null>(gameState);
  const autoMoveStateRef = useRef<AutoMoveContext | null>(autoMoveState);
  const autoMoveTokenRef = useRef<number>(0);
  const autoMoveTimerRef = useRef<number | null>(null);

  gameStateRef.current = gameState;
  autoMoveStateRef.current = autoMoveState;
  zoomScaleRef.current = zoomScale;
  const baseTileSize = computeTileSize(zoomScale);
  const prevTileSizeRef = useRef<number>(baseTileSize);
  const tileSizeChangedThisRender = prevTileSizeRef.current !== baseTileSize;
  useLayoutEffect(() => {
    prevTileSizeRef.current = baseTileSize;
  }, [baseTileSize]);

  const currentTemplate = useMemo(
    () => getSurvivalStageById(saveData.stageStartSnapshot.stageId) ?? SURVIVAL_STAGES[0],
    [saveData.stageStartSnapshot.stageId]
  );

  // Player freely drafts, removes, and replaces units before completing Stage 1
  const canDraftCustomArmy =
    saveData.stageStartSnapshot.stageId === 1 &&
    saveData.completedStageIds.length === 0 &&
    !saveData.activeStageState;

  const escortsInSnapshot = useMemo(
    () => saveData.stageStartSnapshot.alliedRoster.filter((r) => r.type !== 'k'),
    [saveData.stageStartSnapshot.alliedRoster]
  );

  const [formationAssignments, setFormationAssignments] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    escortsInSnapshot.forEach((esc, idx) => {
      map[esc.id] = idx;
    });
    return map;
  });

  // Preserve existing slot assignments when individual escorts are added or removed
  useEffect(() => {
    setFormationAssignments((prev) => {
      const next: Record<string, number> = {};
      const usedSlots = new Set<number>();

      for (const esc of escortsInSnapshot) {
        const prevSlot = prev[esc.id];
        if (
          prevSlot !== undefined &&
          prevSlot >= 0 &&
          prevSlot < currentTemplate.deploymentSlots.length &&
          !usedSlots.has(prevSlot)
        ) {
          next[esc.id] = prevSlot;
          usedSlots.add(prevSlot);
        }
      }

      for (const esc of escortsInSnapshot) {
        if (next[esc.id] === undefined) {
          let openSlot = 0;
          while (usedSlots.has(openSlot) && openSlot < currentTemplate.deploymentSlots.length) {
            openSlot++;
          }
          next[esc.id] = openSlot;
          usedSlots.add(openSlot);
        }
      }

      return next;
    });
    setSelectedFormationUnitId(null);
  }, [escortsInSnapshot, currentTemplate.deploymentSlots.length]);

  useEffect(() => {
    if (!justRecruitedUnitId) return;
    const t = window.setTimeout(() => setJustRecruitedUnitId(null), 300);
    return () => window.clearTimeout(t);
  }, [justRecruitedUnitId]);

  useEffect(() => {
    if (!snapBack) return;
    const t = window.setTimeout(() => setSnapBack(null), 220);
    return () => window.clearTimeout(t);
  }, [snapBack]);

  // Track gold increases during battle to float "+Xg" near the treasury indicator
  useEffect(() => {
    if (!gameState) {
      prevGoldRef.current = null;
      return;
    }
    if (prevGoldRef.current !== null && gameState.gold > prevGoldRef.current) {
      const delta = gameState.gold - prevGoldRef.current;
      setGoldFloat({ key: Date.now(), amount: delta });
      const t = window.setTimeout(() => setGoldFloat(null), 1150);
      prevGoldRef.current = gameState.gold;
      return () => window.clearTimeout(t);
    }
    prevGoldRef.current = gameState.gold;
  }, [gameState?.gold, gameState]);

  useEffect(() => {
    if (!lastMovedUnitId && !hitFlashKey && !capturedOutpostBurstId) return;
    const t = window.setTimeout(() => {
      setLastMovedUnitId(null);
      setHitFlashKey(null);
      setCapturedOutpostBurstId(null);
    }, 600);
    return () => window.clearTimeout(t);
  }, [lastMovedUnitId, hitFlashKey, capturedOutpostBurstId]);

  // Apply anchored scroll synchronously right when zoomScale changes
  useLayoutEffect(() => {
    const pending = pendingZoomScrollRef.current;
    const el = mapScrollRef.current;
    if (pending && el) {
      el.scrollLeft = Math.max(0, pending.left);
      el.scrollTop = Math.max(0, pending.top);
      pendingZoomScrollRef.current = null;
    }
  }, [zoomScale]);

  const applyZoomAnchored = useCallback(
    (targetScale: number, viewportOffsetX?: number, viewportOffsetY?: number) => {
      const el = mapScrollRef.current;
      const oldScale = zoomScaleRef.current;
      const nextScale = clampZoom(targetScale);
      if (Math.abs(nextScale - oldScale) < 0.005) return;

      if (el) {
        const vpX = viewportOffsetX ?? el.clientWidth / 2;
        const vpY = viewportOffsetY ?? el.clientHeight / 2;
        const ratio = nextScale / oldScale;
        pendingZoomScrollRef.current = {
          left: (el.scrollLeft + vpX) * ratio - vpX,
          top: (el.scrollTop + vpY) * ratio - vpY,
        };
      }
      setZoomScale(nextScale);
    },
    []
  );

  const centerCameraOnCoord = useCallback(
    (coord: SurvivalCoord, smooth = true) => {
      const el = mapScrollRef.current;
      if (!el) return;
      const tile = computeTileSize(zoomScaleRef.current);
      const offsetLeft = boardGridRef.current?.offsetLeft ?? 0;
      const offsetTop = boardGridRef.current?.offsetTop ?? 0;
      const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const targetX = Math.min(maxLeft, Math.max(0, offsetLeft + (coord.c + 0.5) * tile - el.clientWidth / 2));
      const targetY = Math.min(maxTop, Math.max(0, offsetTop + (coord.r + 0.5) * tile - el.clientHeight / 2));
      el.scrollTo({
        left: targetX,
        top: targetY,
        behavior: smooth ? 'smooth' : 'auto',
      });
    },
    []
  );

  // Frame camera naturally around Allied King + frontier ahead when entering battlefield
  useEffect(() => {
    if (!gameState) return;
    const king = gameState.units.find((u) => u.faction === 'ally' && u.type === 'k');
    if (king) {
      const focusCoord: SurvivalCoord = {
        r: Math.max(0, king.coord.r - 3),
        c: king.coord.c,
      };
      const rafId = window.requestAnimationFrame(() => {
        centerCameraOnCoord(focusCoord, false);
      });
      const t = window.setTimeout(() => centerCameraOnCoord(focusCoord, false), 60);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(t);
      };
    }
  }, [gameState?.stageId, centerCameraOnCoord]);

  // Sync active battle state cleanly to parent saveData + localStorage
  useEffect(() => {
    if (!gameState) return;
    if (saveData.activeStageState === gameState) return;
    const next = saveActiveSurvivalProgress(saveData, gameState);
    onUpdateSaveData(next);
  }, [gameState, saveData, onUpdateSaveData]);

  const followCameraIfNeeded = useCallback((coord: SurvivalCoord) => {
    const el = mapScrollRef.current;
    if (!el) return;
    const tile = computeTileSize(zoomScaleRef.current);
    const offsetLeft = boardGridRef.current?.offsetLeft ?? 0;
    const offsetTop = boardGridRef.current?.offsetTop ?? 0;
    const unitPxX = offsetLeft + (coord.c + 0.5) * tile;
    const unitPxY = offsetTop + (coord.r + 0.5) * tile;
    const marginX = Math.min(115, el.clientWidth * 0.25);
    const marginY = Math.min(115, el.clientHeight * 0.25);

    const outOfView =
      unitPxX < el.scrollLeft + marginX ||
      unitPxX > el.scrollLeft + el.clientWidth - marginX ||
      unitPxY < el.scrollTop + marginY ||
      unitPxY > el.scrollTop + el.clientHeight - marginY;

    if (outOfView) {
      centerCameraOnCoord(coord, true);
    }
  }, [centerCameraOnCoord]);

  const cancelAutoMove = useCallback((notice?: string) => {
    autoMoveTokenRef.current += 1;
    if (autoMoveTimerRef.current !== null) {
      window.clearTimeout(autoMoveTimerRef.current);
      autoMoveTimerRef.current = null;
    }
    setAutoMoveState(null);
    if (notice !== undefined) {
      setAutoMoveNotice(notice);
    }
  }, []);

  // Auto-clear transient Auto Move notices after 4 seconds
  useEffect(() => {
    if (!autoMoveNotice) return;
    const t = window.setTimeout(() => setAutoMoveNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [autoMoveNotice]);

  // Close Combat Intel drawer & strictly disable Auto Move outside Free March
  useEffect(() => {
    if (gameState?.phase !== 'combat') {
      setCombatIntelOpen(false);
    }
    if (!gameState || gameState.phase !== 'free_march') {
      cancelAutoMove();
    }
  }, [gameState?.phase, gameState, cancelAutoMove]);

  // Clean up hold timers/drag if game enters enemy turn or exits battlefield
  const clearActiveGesture = useCallback(() => {
    const g = gestureRef.current;
    if (g.mode === 'pending_piece' && g.holdTimerId !== null) {
      window.clearTimeout(g.holdTimerId);
    }
    gestureRef.current = { mode: 'idle' };
    activePointersRef.current.clear();
    setDragState(null);
  }, []);

  useEffect(() => {
    if (!gameState || (gameState.phase === 'combat' && gameState.combat?.turn !== 'ally')) {
      clearActiveGesture();
    }
  }, [gameState?.phase, gameState?.combat?.turn, clearActiveGesture]);

  useEffect(() => {
    return () => {
      if (gestureRef.current.mode === 'pending_piece' && gestureRef.current.holdTimerId !== null) {
        window.clearTimeout(gestureRef.current.holdTimerId);
      }
      if (autoMoveTimerRef.current !== null) {
        window.clearTimeout(autoMoveTimerRef.current);
      }
    };
  }, []);

  // Free March Auto Move step-by-step runner
  useEffect(() => {
    if (!gameState || gameState.phase !== 'free_march') return;
    if (!autoMoveState || autoMoveState.status !== 'running') return;
    if (autoMoveState.route.length === 0) {
      cancelAutoMove();
      return;
    }

    const token = autoMoveTokenRef.current;
    const movingUnit = gameState.units.find(
      (u) => u.id === autoMoveState.unitId && u.faction === 'ally'
    );
    if (!movingUnit) {
      cancelAutoMove();
      return;
    }

    const stepDelay = movingUnit.type === 'n' ? 195 : 150;

    autoMoveTimerRef.current = window.setTimeout(() => {
      autoMoveTimerRef.current = null;
      if (token !== autoMoveTokenRef.current) return;

      const curState = gameStateRef.current;
      const curAuto = autoMoveStateRef.current;
      if (
        !curState ||
        curState.phase !== 'free_march' ||
        !curAuto ||
        curAuto.status !== 'running' ||
        curAuto.route.length === 0
      ) {
        return;
      }

      const nextCoord = curAuto.route[0];
      const remainingRoute = curAuto.route.slice(1);
      const mover = curState.units.find(
        (u) => u.id === curAuto.unitId && u.faction === 'ally'
      );

      if (!mover) {
        cancelAutoMove();
        return;
      }

      const curExploredSet = new Set(curState.exploredKeys);
      if (!curExploredSet.has(coordToKey(nextCoord))) {
        soundEngine.playMergeInvalid();
        cancelAutoMove(
          `Ô (${nextCoord.r},${nextCoord.c}) chưa được khám phá! Hãy tự điều khiển quân để mở sương mù trước.`
        );
        return;
      }

      const legal = getLegalSurvivalMoves(curState, mover);
      if (!legal.some((m) => sameCoord(m, nextCoord))) {
        soundEngine.playMergeInvalid();
        cancelAutoMove(
          `Đường đi bị gián đoạn tại (${nextCoord.r},${nextCoord.c}). Quân đã dừng an toàn.`
        );
        return;
      }

      const prevCapturedIds = new Set(
        curState.outposts.filter((o) => o.captured).map((o) => o.id)
      );
      const res = executeAlliedMove(curState, mover.id, nextCoord);
      if (!res.moved) {
        cancelAutoMove('Không thể tiếp tục bước đi kế tiếp. Quân đã dừng tại ô hiện tại.');
        return;
      }

      const newlyCaptured = res.state.outposts.find(
        (o) => o.captured && !prevCapturedIds.has(o.id)
      );
      setLastMovedUnitId(mover.id);
      if (res.capturedUnit) {
        setHitFlashKey(coordToKey(nextCoord));
      }
      if (newlyCaptured) {
        setCapturedOutpostBurstId(newlyCaptured.id);
        soundEngine.playSurvivalCaptureOutpost();
      } else if (res.state.phase === 'combat') {
        soundEngine.playSurvivalCombatStart();
      } else if (res.capturedUnit) {
        soundEngine.playCapture();
      } else {
        soundEngine.playSurvivalMarch();
      }

      if (res.state.phase === 'stage_victory' || res.state.phase === 'campaign_complete') {
        soundEngine.playVictory();
      }

      setGameState(res.state);
      followCameraIfNeeded(nextCoord);

      // If combat or stage end triggered -> permanently stop Auto Move
      if (res.state.phase !== 'free_march') {
        autoMoveTokenRef.current += 1;
        setAutoMoveState(null);
        setSelectedUnitId(null);
        if (res.state.phase === 'combat') {
          setAutoMoveNotice('Giao tranh nổ ra! Tự động hành quân đã tắt.');
        }
        return;
      }

      // Reached final destination cleanly
      if (remainingRoute.length === 0) {
        autoMoveTokenRef.current += 1;
        setAutoMoveState(null);
        setSelectedUnitId(mover.id);
        setAutoMoveNotice(
          `${SURVIVAL_PIECE_NAMES[mover.type]} đã đến đích (${nextCoord.r},${nextCoord.c}).`
        );
        return;
      }

      // Check for newly spotted enemies, blocked paths, or outpost borders
      const threat = evaluateAutoMoveStepThreat(
        curState,
        res.state,
        mover.id,
        remainingRoute
      );
      if (threat) {
        soundEngine.playCheck();
        autoMoveTokenRef.current += 1;
        setAutoMoveState({
          ...curAuto,
          route: remainingRoute,
          status: 'paused_threat',
          threatMessage: threat.message,
        });
        return;
      }

      setAutoMoveState({
        ...curAuto,
        route: remainingRoute,
        status: 'running',
        threatMessage: null,
      });
    }, stepDelay);

    return () => {
      if (autoMoveTimerRef.current !== null) {
        window.clearTimeout(autoMoveTimerRef.current);
        autoMoveTimerRef.current = null;
      }
    };
  }, [gameState, autoMoveState, cancelAutoMove, followCameraIfNeeded]);

  // Automatic Enemy Combat turn step with slight tactical cadence
  useEffect(() => {
    if (!gameState || gameState.phase !== 'combat' || gameState.combat?.turn !== 'enemy') {
      return;
    }

    const timer = window.setTimeout(() => {
      const prevPhase = gameState.phase;
      const res = executeEnemyCombatTurn(gameState);
      if (res.capturedAlly) {
        soundEngine.playCapture();
        setHitFlashKey(coordToKey(res.capturedAlly.coord));
      } else {
        soundEngine.playSurvivalMarch();
      }
      if (res.state.phase === 'stage_defeat') {
        soundEngine.playDefeat();
      } else if (prevPhase === 'combat' && res.state.phase === 'free_march') {
        setAutoMoveNotice('Giao tranh kết thúc – Trở lại Hành Quân Tự Do (Địch đã rút lui).');
      }
      setGameState(res.state);
      setSelectedUnitId(null);
    }, 320);

    return () => window.clearTimeout(timer);
  }, [gameState]);

  // Visibility & Fog computation
  const fogData = useMemo(() => {
    if (!gameState) {
      return {
        visibleSet: new Set<string>(),
        exploredKeys: [] as string[],
        concealedEnemyIds: new Set<string>(),
      };
    }
    return computeFogVisibility(gameState);
  }, [gameState]);

  const exploredSet = useMemo(() => {
    if (!gameState) return new Set<string>();
    return new Set<string>(gameState.exploredKeys);
  }, [gameState]);

  const activeFocusUnit = useMemo(() => {
    if (!gameState) return null;
    if (dragState) {
      return gameState.units.find((u) => u.id === dragState.unit.id) ?? dragState.unit;
    }
    return gameState.units.find((u) => u.id === selectedUnitId && u.faction === 'ally') ?? null;
  }, [gameState, dragState, selectedUnitId]);

  const legalMovesForActive = useMemo(() => {
    if (!gameState || !activeFocusUnit) return [];
    if (gameState.phase === 'combat' && gameState.combat?.turn !== 'ally') return [];
    return getLegalSurvivalMoves(gameState, activeFocusUnit);
  }, [gameState, activeFocusUnit]);

  const legalMoveKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const m of legalMovesForActive) {
      set.add(coordToKey(m));
    }
    return set;
  }, [legalMovesForActive]);

  const visibleUnitsOnBoard = useMemo(() => {
    if (!gameState) return [];
    return gameState.units.filter((unit) => {
      if (unit.faction === 'ally') return true;
      const key = coordToKey(unit.coord);
      return fogData.visibleSet.has(key) && !fogData.concealedEnemyIds.has(unit.id);
    });
  }, [gameState, fogData]);

  const outpostLookup = useMemo(() => {
    const map = new Map<string, SurvivalOutpost>();
    if (!gameState) return map;
    for (const op of gameState.outposts) {
      for (const tile of op.territoryTiles) {
        map.set(coordToKey(tile), op);
      }
    }
    return map;
  }, [gameState]);

  const commandZoneLookup = useMemo(() => {
    const map = new Map<string, SurvivalOutpost>();
    if (!gameState) return map;
    for (const op of gameState.outposts) {
      if (op.captured) continue;
      for (const tile of op.commandAreaTiles) {
        map.set(coordToKey(tile), op);
      }
    }
    return map;
  }, [gameState]);

  const unitLookup = useMemo(() => {
    const map = new Map<string, SurvivalUnit>();
    if (!gameState) return map;
    for (const u of gameState.units) {
      map.set(coordToKey(u.coord), u);
    }
    return map;
  }, [gameState]);

  const allyKing = useMemo(
    () => gameState?.units.find((u) => u.faction === 'ally' && u.type === 'k') ?? null,
    [gameState]
  );

  const allyKingInCheck = useMemo(() => {
    if (!gameState || gameState.phase === 'stage_victory' || gameState.phase === 'stage_defeat' || gameState.phase === 'campaign_complete') {
      return false;
    }
    return isAlliedKingInCheck(gameState);
  }, [gameState]);

  const activeSiegeOutpost = useMemo(() => {
    if (!gameState) return null;
    if (gameState.combat?.outpostId) {
      const combatOp = gameState.outposts.find((op) => op.id === gameState.combat!.outpostId);
      if (combatOp && !combatOp.captured) return combatOp;
    }
    for (const u of gameState.units) {
      if (u.faction !== 'ally') continue;
      const op = getOutpostAt(gameState.outposts, u.coord);
      if (op && !op.captured) return op;
    }
    return null;
  }, [gameState]);

  const readyShopOutpost = useMemo(() => {
    if (!gameState || !allyKing) return null;
    const opAtKing = getOutpostAt(gameState.outposts, allyKing.coord);
    if (opAtKing && opAtKing.captured && opAtKing.shopStatus === 'ready') {
      return opAtKing;
    }
    return null;
  }, [gameState, allyKing]);

  const openShopOutpost = useMemo(() => {
    if (!gameState) return null;
    return gameState.outposts.find((op) => op.shopStatus === 'open') ?? null;
  }, [gameState]);

  const inspectedOutpost = useMemo(() => {
    if (!gameState || !inspectedOutpostId) return null;
    return gameState.outposts.find((op) => op.id === inspectedOutpostId) ?? null;
  }, [gameState, inspectedOutpostId]);

  const allyUnits = useMemo(
    () => (gameState ? gameState.units.filter((u) => u.faction === 'ally') : []),
    [gameState]
  );

  const escortCount = useMemo(
    () => allyUnits.filter((u) => u.type !== 'k').length,
    [allyUnits]
  );

  const isPlayerTurnActive = Boolean(
    gameState &&
      gameState.phase !== 'stage_victory' &&
      gameState.phase !== 'stage_defeat' &&
      gameState.phase !== 'campaign_complete' &&
      (gameState.phase !== 'combat' || gameState.combat?.turn === 'ally')
  );

  // =========================================================================
  // PRE-CAMPAIGN PLAYER ARMY BUILDER ACTIONS (Buy / Remove / Replace)
  // =========================================================================
  const handleRecruitStartingUnit = (pieceType: Exclude<SurvivalPieceType, 'k'>) => {
    if (!canDraftCustomArmy) return;
    const price = SURVIVAL_UNIT_PRICES[pieceType];
    if (escortsInSnapshot.length >= SURVIVAL_MAX_ESCORTS) {
      soundEngine.playMergeInvalid();
      return;
    }
    if (saveData.stageStartSnapshot.gold < price) {
      soundEngine.playMergeInvalid();
      return;
    }

    soundEngine.playSurvivalRecruit();
    const newId = `ally-${pieceType}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const newUnit = {
      id: newId,
      type: pieceType as SurvivalPieceType,
    };

    const nextSave = updateInitialArmySetup(
      saveData,
      {
        ...saveData.stageStartSnapshot,
        gold: saveData.stageStartSnapshot.gold - price,
        alliedRoster: [...saveData.stageStartSnapshot.alliedRoster, newUnit],
      },
      false
    );
    setJustRecruitedUnitId(newId);
    onUpdateSaveData(nextSave);
  };

  const handleRemoveStartingUnit = (unitId: string) => {
    if (!canDraftCustomArmy) return;
    const target = escortsInSnapshot.find((u) => u.id === unitId);
    if (!target || target.type === 'k') return;

    soundEngine.playClick();
    const refund = SURVIVAL_UNIT_PRICES[target.type as Exclude<SurvivalPieceType, 'k'>] ?? 0;
    const nextRoster = saveData.stageStartSnapshot.alliedRoster.filter((u) => u.id !== unitId);

    const nextSave = updateInitialArmySetup(
      saveData,
      {
        ...saveData.stageStartSnapshot,
        gold: saveData.stageStartSnapshot.gold + refund,
        alliedRoster: nextRoster,
      },
      false
    );
    if (replacingUnitId === unitId) setReplacingUnitId(null);
    onUpdateSaveData(nextSave);
  };

  const handleReplaceStartingUnit = (
    unitId: string,
    newType: Exclude<SurvivalPieceType, 'k'>
  ) => {
    if (!canDraftCustomArmy) return;
    const target = escortsInSnapshot.find((u) => u.id === unitId);
    if (!target || target.type === 'k') return;

    const oldPrice = SURVIVAL_UNIT_PRICES[target.type as Exclude<SurvivalPieceType, 'k'>] ?? 0;
    const newPrice = SURVIVAL_UNIT_PRICES[newType];
    const availableWithRefund = saveData.stageStartSnapshot.gold + oldPrice;
    if (availableWithRefund < newPrice) {
      soundEngine.playMergeInvalid();
      return;
    }

    soundEngine.playSurvivalRecruit();
    const nextRoster = saveData.stageStartSnapshot.alliedRoster.map((u) =>
      u.id === unitId ? { ...u, type: newType as SurvivalPieceType } : u
    );
    const nextSave = updateInitialArmySetup(
      saveData,
      {
        ...saveData.stageStartSnapshot,
        gold: availableWithRefund - newPrice,
        alliedRoster: nextRoster,
      },
      false
    );
    setJustRecruitedUnitId(unitId);
    setReplacingUnitId(null);
    onUpdateSaveData(nextSave);
  };

  const handleLaunchStage = () => {
    if (saveData.completedStageIds.includes(currentTemplate.id) && saveData.campaignCompleted) {
      return;
    }
    soundEngine.playClick();
    const customDeployment = escortsInSnapshot.map((esc, idx) => {
      const slotIdx = formationAssignments[esc.id] ?? idx;
      return {
        id: esc.id,
        type: esc.type,
        coord:
          currentTemplate.deploymentSlots[slotIdx] ??
          currentTemplate.deploymentSlots[idx % currentTemplate.deploymentSlots.length],
      };
    });
    const freshState = createSurvivalStateFromTemplate(
      currentTemplate,
      saveData.stageStartSnapshot,
      customDeployment
    );
    const updatedSave = saveActiveSurvivalProgress(saveData, freshState);
    onUpdateSaveData(updatedSave);
    cancelAutoMove();
    setGameState(freshState);
    setSelectedUnitId(null);
    setInspectedOutpostId(null);
    setCombatIntelOpen(false);
    clearActiveGesture();
  };

  const handleRestartStage = () => {
    soundEngine.playClick();
    cancelAutoMove();
    const resetSave = restartCurrentSurvivalStage(saveData);
    onUpdateSaveData(resetSave);
    setGameState(null);
    setSelectedUnitId(null);
    setInspectedOutpostId(null);
    setCombatIntelOpen(false);
    clearActiveGesture();
    setConfirmRestartOpen(false);
  };

  const handleCompleteStageAndReturnToHub = () => {
    if (!gameState) return;
    soundEngine.playVictory();
    cancelAutoMove();
    const nextSave = completeSurvivalStageAndAdvance(saveData, gameState);
    onUpdateSaveData(nextSave);
    setGameState(null);
    setSelectedUnitId(null);
    setInspectedOutpostId(null);
    setCombatIntelOpen(false);
    clearActiveGesture();
  };

  const handleResetWholeCampaign = () => {
    soundEngine.playClick();
    cancelAutoMove();
    const fresh = survivalSaveRepository.reset();
    onUpdateSaveData(fresh);
    setGameState(null);
    setSelectedUnitId(null);
    setReplacingUnitId(null);
    setInspectedOutpostId(null);
    setCombatIntelOpen(false);
    clearActiveGesture();
    setConfirmCampaignResetOpen(false);
  };

  // =========================================================================
  // BATTLEFIELD MOVE EXECUTION & TAP FALLBACK
  // =========================================================================
  const commitSurvivalMove = useCallback(
    (moverId: string, dest: SurvivalCoord): boolean => {
      if (!gameState || !isPlayerTurnActive) return false;
      cancelAutoMove();
      const prevPhase = gameState.phase;
      const prevCapturedIds = new Set(
        gameState.outposts.filter((o) => o.captured).map((o) => o.id)
      );

      const res = executeAlliedMove(gameState, moverId, dest);
      if (!res.moved) return false;

      const newlyCaptured = res.state.outposts.find(
        (o) => o.captured && !prevCapturedIds.has(o.id)
      );
      setLastMovedUnitId(moverId);
      if (res.capturedUnit) {
        setHitFlashKey(coordToKey(dest));
      }
      if (newlyCaptured) {
        setCapturedOutpostBurstId(newlyCaptured.id);
        soundEngine.playSurvivalCaptureOutpost();
      } else if (res.state.phase === 'combat' && prevPhase === 'free_march') {
        soundEngine.playSurvivalCombatStart();
      } else if (res.capturedUnit) {
        soundEngine.playCapture();
      } else {
        soundEngine.playSurvivalMarch();
      }

      if (res.state.phase === 'stage_victory' || res.state.phase === 'campaign_complete') {
        soundEngine.playVictory();
      } else if (prevPhase === 'combat' && res.state.phase === 'free_march' && !res.capturedUnit) {
        setAutoMoveNotice('Giao tranh kết thúc – Trở lại Hành Quân Tự Do (Địch đã rút lui).');
      }

      setGameState(res.state);
      setSelectedUnitId(null);
      return true;
    },
    [gameState, isPlayerTurnActive, cancelAutoMove]
  );

  // Tap-to-select, tap-to-move fallback, and Free March Auto Move route planning
  const handleTileTapFallback = useCallback(
    (coord: SurvivalCoord) => {
      if (!gameState || !isPlayerTurnActive) return;

      const key = coordToKey(coord);
      const clickedAlly = gameState.units.find(
        (u) => u.faction === 'ally' && sameCoord(u.coord, coord)
      );

      // While actively marching automatically: tapping moving unit stops it; tapping another ally switches
      if (gameState.phase === 'free_march' && autoMoveState?.status === 'running') {
        if (clickedAlly) {
          if (clickedAlly.id === autoMoveState.unitId) {
            soundEngine.playClick();
            cancelAutoMove('Đã dừng tự động di chuyển tại vị trí hiện tại.');
            setSelectedUnitId(clickedAlly.id);
          } else {
            soundEngine.playSelect();
            cancelAutoMove();
            setSelectedUnitId(clickedAlly.id);
          }
        }
        return;
      }

      if (clickedAlly) {
        if (autoMoveState) {
          cancelAutoMove();
        }
        soundEngine.playSelect();
        setSelectedUnitId((prev) => (prev === clickedAlly.id ? null : clickedAlly.id));
        return;
      }

      const selected = gameState.units.find(
        (u) => u.id === selectedUnitId && u.faction === 'ally'
      );

      if (selected) {
        const legalForSel = getLegalSurvivalMoves(gameState, selected);
        if (legalForSel.some((m) => sameCoord(m, coord))) {
          commitSurvivalMove(selected.id, coord);
          return;
        }

        // In Free March ONLY: tapping any distant destination plots an Auto Move route inside explored territory
        if (gameState.phase === 'free_march') {
          const plan = planSurvivalAutoMove(gameState, selected.id, coord);
          if (!plan.path || plan.path.length === 0) {
            soundEngine.playMergeInvalid();
            setAutoMoveState(null);
            setAutoMoveNotice(
              plan.message ??
                `${SURVIVAL_PIECE_NAMES[selected.type]} không thể tìm thấy đường đi hợp lệ tới (${coord.r},${coord.c}).`
            );
            return;
          }

          soundEngine.playSelect();
          setAutoMoveNotice(null);
          setAutoMoveState({
            unitId: selected.id,
            destination: coord,
            route: plan.path,
            status: 'preview',
            threatMessage: null,
          });
          return;
        }
      }

      if (selected && !legalMoveKeySet.has(key)) {
        setSelectedUnitId(null);
      }
    },
    [
      gameState,
      isPlayerTurnActive,
      selectedUnitId,
      autoMoveState,
      cancelAutoMove,
      commitSurvivalMove,
      legalMoveKeySet,
    ]
  );

  // =========================================================================
  // UNIFIED TOUCH & POINTER GESTURE CONTROLLER (Drag Piece | Pan | Pinch)
  // =========================================================================
  const getTileFromClientPoint = useCallback(
    (clientX: number, clientY: number): SurvivalCoord | null => {
      if (!gameState || !boardGridRef.current) return null;
      const rect = boardGridRef.current.getBoundingClientRect();
      const c = Math.floor((clientX - rect.left) / baseTileSize);
      const r = Math.floor((clientY - rect.top) / baseTileSize);
      if (r < 0 || r >= gameState.height || c < 0 || c >= gameState.width) {
        return null;
      }
      return { r, c };
    },
    [gameState, baseTileSize]
  );

  const getOriginScreenCenter = useCallback(
    (coord: SurvivalCoord): { x: number; y: number } | null => {
      if (!boardGridRef.current) return null;
      const rect = boardGridRef.current.getBoundingClientRect();
      return {
        x: rect.left + (coord.c + 0.5) * baseTileSize,
        y: rect.top + (coord.r + 0.5) * baseTileSize,
      };
    },
    [baseTileSize]
  );

  const buildDragSnapshot = useCallback(
    (
      unit: SurvivalUnit,
      clientX: number,
      clientY: number,
      pointerType: string
    ): ActiveDragState => {
      const liftY = pointerType === 'touch' ? 18 : 0;
      const visualX = clientX;
      const visualY = clientY - liftY;
      const targetCoord = getTileFromClientPoint(visualX, visualY);
      const isOriginSquare = Boolean(targetCoord && sameCoord(targetCoord, unit.coord));

      let isTargetValid = false;
      let isCaptureTarget = false;
      if (gameState && targetCoord && !isOriginSquare) {
        const legal = getLegalSurvivalMoves(gameState, unit);
        isTargetValid = legal.some((m) => sameCoord(m, targetCoord));
        if (isTargetValid) {
          const occupant = unitLookup.get(coordToKey(targetCoord));
          isCaptureTarget = Boolean(occupant && occupant.faction === 'enemy');
        }
      }

      return {
        unit,
        visualX,
        visualY,
        targetCoord,
        isTargetValid,
        isCaptureTarget,
        isOriginSquare,
      };
    },
    [gameState, getTileFromClientPoint, unitLookup]
  );

  const triggerSnapBack = useCallback(
    (unit: SurvivalUnit, visualX: number, visualY: number) => {
      const originCenter = getOriginScreenCenter(unit.coord);
      if (originCenter) {
        setSnapBack({
          unitId: unit.id,
          dx: visualX - originCenter.x,
          dy: visualY - originCenter.y,
        });
      }
      setDragState(null);
    },
    [getOriginScreenCenter]
  );

  const promotePendingToDrag = useCallback(
    (pointerId: number, pointerType: string, unit: SurvivalUnit, clientX: number, clientY: number) => {
      cancelAutoMove();
      const originCenter = getOriginScreenCenter(unit.coord);
      gestureRef.current = {
        mode: 'dragging_piece',
        pointerId,
        pointerType,
        unit,
        originRectCenterX: originCenter?.x ?? clientX,
        originRectCenterY: originCenter?.y ?? clientY,
      };
      soundEngine.playSelect();
      setSelectedUnitId(unit.id);
      setDragState(buildDragSnapshot(unit, clientX, clientY, pointerType));
    },
    [buildDragSnapshot, getOriginScreenCenter, cancelAutoMove]
  );

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gameState) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const scrollEl = mapScrollRef.current;
    if (!scrollEl) return;

    try {
      scrollEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch Pinch-to-Zoom takes immediate priority; safely cancel any drag or pan
    if (activePointersRef.current.size === 2) {
      const prevG = gestureRef.current;
      if (prevG.mode === 'pending_piece' && prevG.holdTimerId !== null) {
        window.clearTimeout(prevG.holdTimerId);
      } else if (prevG.mode === 'dragging_piece' && dragState) {
        triggerSnapBack(prevG.unit, dragState.visualX, dragState.visualY);
      } else {
        setDragState(null);
      }

      const pts = Array.from(activePointersRef.current.values());
      const rect = scrollEl.getBoundingClientRect();
      const startDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const startMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const startMidY = (pts[0].y + pts[1].y) / 2 - rect.top;

      gestureRef.current = {
        mode: 'pinch',
        startDist,
        startZoom: zoomScaleRef.current,
        startMidX,
        startMidY,
        startScrollLeft: scrollEl.scrollLeft,
        startScrollTop: scrollEl.scrollTop,
      };
      return;
    }

    if (activePointersRef.current.size > 2) return;

    const downCoord = getTileFromClientPoint(e.clientX, e.clientY);
    const hitUnit = downCoord ? unitLookup.get(coordToKey(downCoord)) : undefined;

    if (hitUnit && hitUnit.faction === 'ally' && isPlayerTurnActive) {
      const pid = e.pointerId;
      const pType = e.pointerType;
      const downX = e.clientX;
      const downY = e.clientY;

      const holdTimerId = window.setTimeout(() => {
        const cur = gestureRef.current;
        if (cur.mode === 'pending_piece' && cur.pointerId === pid) {
          const latestPt = activePointersRef.current.get(pid) ?? { x: downX, y: downY };
          promotePendingToDrag(pid, pType, cur.unit, latestPt.x, latestPt.y);
        }
      }, HOLD_TO_DRAG_MS);

      gestureRef.current = {
        mode: 'pending_piece',
        pointerId: pid,
        pointerType: pType,
        unit: hitUnit,
        startX: downX,
        startY: downY,
        movedDist: 0,
        holdTimerId,
      };
      return;
    }

    // Empty / terrain / enemy / fog tile -> camera pan candidate
    gestureRef.current = {
      mode: 'pending_pan',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: scrollEl.scrollLeft,
      scrollTop: scrollEl.scrollTop,
      movedDist: 0,
      downCoord,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gameState) return;
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const scrollEl = mapScrollRef.current;
    const g = gestureRef.current;

    if (g.mode === 'pinch') {
      if (!scrollEl || activePointersRef.current.size < 2) return;
      const pts = Array.from(activePointersRef.current.values());
      const rect = scrollEl.getBoundingClientRect();
      const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const curMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const curMidY = (pts[0].y + pts[1].y) / 2 - rect.top;

      const nextScale = clampZoom(g.startZoom * (curDist / g.startDist));
      const ratio = nextScale / g.startZoom;

      pendingZoomScrollRef.current = {
        left: (g.startScrollLeft + g.startMidX) * ratio - curMidX,
        top: (g.startScrollTop + g.startMidY) * ratio - curMidY,
      };
      setZoomScale(nextScale);
      return;
    }

    if (g.mode === 'pending_piece' && g.pointerId === e.pointerId) {
      const dist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
      g.movedDist = Math.max(g.movedDist, dist);
      if (dist >= DRAG_THRESHOLD_PX) {
        if (g.holdTimerId !== null) window.clearTimeout(g.holdTimerId);
        promotePendingToDrag(g.pointerId, g.pointerType, g.unit, e.clientX, e.clientY);
      }
      return;
    }

    if (g.mode === 'dragging_piece' && g.pointerId === e.pointerId) {
      // Map panning is strictly disabled while actively dragging a chess piece
      setDragState(buildDragSnapshot(g.unit, e.clientX, e.clientY, g.pointerType));
      return;
    }

    if ((g.mode === 'pending_pan' || g.mode === 'panning') && g.pointerId === e.pointerId) {
      if (!scrollEl) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      const dist = Math.hypot(dx, dy);
      g.movedDist = Math.max(g.movedDist, dist);

      if (g.mode === 'pending_pan' && dist >= DRAG_THRESHOLD_PX) {
        g.mode = 'panning';
      }

      if (g.mode === 'panning') {
        scrollEl.scrollLeft = g.scrollLeft - dx;
        scrollEl.scrollTop = g.scrollTop - dy;
      }
    }
  };

  const handleViewportPointerEnd = (
    e: React.PointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const scrollEl = mapScrollRef.current;
    if (scrollEl) {
      try {
        if (scrollEl.hasPointerCapture(e.pointerId)) {
          scrollEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
    }

    activePointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;

    if (g.mode === 'pinch') {
      if (activePointersRef.current.size === 0) {
        gestureRef.current = { mode: 'idle' };
      }
      return;
    }

    if (g.mode === 'pending_piece' && g.pointerId === e.pointerId) {
      if (g.holdTimerId !== null) window.clearTimeout(g.holdTimerId);
      const wasTap = !cancelled && g.movedDist < DRAG_THRESHOLD_PX;
      const unitCoord = g.unit.coord;
      gestureRef.current = { mode: 'idle' };
      setDragState(null);
      if (wasTap) {
        handleTileTapFallback(unitCoord);
      }
      return;
    }

    if (g.mode === 'dragging_piece' && g.pointerId === e.pointerId) {
      const snapshot = buildDragSnapshot(g.unit, e.clientX, e.clientY, g.pointerType);
      gestureRef.current = { mode: 'idle' };

      if (!cancelled && snapshot.targetCoord && snapshot.isTargetValid) {
        setDragState(null);
        commitSurvivalMove(g.unit.id, snapshot.targetCoord);
      } else {
        if (!cancelled && !snapshot.isOriginSquare) {
          soundEngine.playMergeInvalid();
        }
        triggerSnapBack(g.unit, snapshot.visualX, snapshot.visualY);
      }
      return;
    }

    if ((g.mode === 'pending_pan' || g.mode === 'panning') && g.pointerId === e.pointerId) {
      const wasCleanTap = !cancelled && g.mode === 'pending_pan' && g.movedDist < DRAG_THRESHOLD_PX;
      const tapCoord = g.downCoord;
      gestureRef.current = { mode: 'idle' };
      if (wasCleanTap && tapCoord) {
        handleTileTapFallback(tapCoord);
      }
    }
  };

  // =========================================================================
  // SHOP & FORMATION HELPERS
  // =========================================================================
  const handleOpenShop = () => {
    if (!gameState || !readyShopOutpost) return;
    soundEngine.playClick();
    cancelAutoMove();
    setShopError(null);
    setGameState(openOutpostShop(gameState, readyShopOutpost.id));
  };

  const handleCloseShop = () => {
    if (!gameState || !openShopOutpost) return;
    soundEngine.playClick();
    setShopError(null);
    setGameState(closeOutpostShopPermanently(gameState, openShopOutpost.id));
  };

  const handlePurchaseUnit = (pieceType: Exclude<SurvivalPieceType, 'k'>) => {
    if (!gameState || !openShopOutpost) return;
    const res = purchaseFromOutpostShop(gameState, openShopOutpost.id, pieceType);
    if (!res.purchased) {
      soundEngine.playMergeInvalid();
      setShopError(res.error ?? 'Không thể tuyển quân.');
      return;
    }
    soundEngine.playSurvivalRecruit();
    setShopError(null);
    setGameState(res.state);
  };

  const handleFormationSlotTap = (slotIdx: number) => {
    if (!selectedFormationUnitId) {
      const occupantId = Object.entries(formationAssignments).find(
        ([, idx]) => idx === slotIdx
      )?.[0];
      if (occupantId) {
        soundEngine.playSelect();
        setSelectedFormationUnitId(occupantId);
      }
      return;
    }

    const otherId = Object.entries(formationAssignments).find(
      ([id, idx]) => idx === slotIdx && id !== selectedFormationUnitId
    )?.[0];

    const currentSlotOfSelected = formationAssignments[selectedFormationUnitId];
    soundEngine.playSurvivalMarch();
    setFormationAssignments((prev) => {
      const next = { ...prev, [selectedFormationUnitId]: slotIdx };
      if (otherId && currentSlotOfSelected !== undefined) {
        next[otherId] = currentSlotOfSelected;
      }
      return next;
    });
    setSelectedFormationUnitId(null);
  };

  // =========================================================================
  // VIEW 1: DARK FANTASY WARROOM — CAMPAIGN & PLAYER ARMY FORGE
  // =========================================================================
  if (!gameState) {
    const allStagesCleared = saveData.campaignCompleted;
    const remainingCapacity = Math.max(0, SURVIVAL_MAX_ESCORTS - escortsInSnapshot.length);

    return (
      <div className="relative h-[100dvh] w-full overflow-y-auto overflow-x-hidden survival-swipe-y overscroll-contain bg-[#0b0d10] text-[#ede7da] flex flex-col">
        {/* Atmospheric Warroom Artwork Backdrop */}
        <div className="fixed inset-0 z-0 pointer-events-none">
          {!backdropFailed ? (
            <img
              src={SURVIVAL_WARROOM_BACKDROP}
              alt="Phòng chỉ huy chiến dịch trung cổ Chess Survival"
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onError={() => setBackdropFailed(true)}
              className="w-full h-full object-cover object-center opacity-40"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#14181f] via-[#0d1015] to-[#08090c]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b0d10]/85 via-[#0b0d10]/78 to-[#080a0d]/96" />
        </div>

        {/* Engraved Top Expedition Header */}
        <header className="relative z-10 sticky top-0 pt-safe px-safe px-4 sm:px-6 py-3 border-b border-[#8c6b32]/40 bg-[#0d1014]/92 backdrop-blur-md">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onBackToMenu();
                }}
                className="min-h-[44px] min-w-[44px] rounded-lg border border-[#8c6b32]/50 bg-[#151920] hover:border-[#c9a24d] hover:bg-[#1c212b] flex items-center justify-center text-[#e2c074] transition active:scale-95 shrink-0"
                aria-label="Về Menu chính"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c9a24d]">
                  Chiến Dịch Viễn Chinh Chiến Thuật
                </p>
                <h1 className="font-display text-lg sm:text-2xl font-extrabold tracking-wide text-[#f5efe0] truncate">
                  CHESS SURVIVAL
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="min-h-[44px] rounded-lg border border-[#8c6b32]/55 bg-[#14181f] px-3 py-1.5 flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#e2c074] shrink-0" />
                <span className="font-mono-nums text-sm font-bold text-[#f2d68a] whitespace-nowrap">
                  {saveData.stageStartSnapshot.gold} Vàng
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setIsGuideOpen(true);
                }}
                className="min-h-[44px] min-w-[44px] px-3 rounded-lg border border-[#2c3442] bg-[#151920] hover:border-[#8c6b32] text-[#ddd5c5] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition shrink-0"
              >
                <BookOpen className="w-4 h-4 text-[#c9a24d]" />
                <span className="hidden sm:inline whitespace-nowrap">Cẩm Nang</span>
              </button>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 pb-10 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: 5 Campaign Regions */}
          <section className="lg:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#272d38] pb-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#f0e7d5] flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#c9a24d]" />
                Hành Trình 5 Vùng Đất
              </h2>
              <span className="text-xs font-mono-nums text-[#c9a24d]">
                {saveData.completedStageIds.length} / {SURVIVAL_STAGES.length} Đã giải phóng
              </span>
            </div>

            <div className="space-y-2.5">
              {SURVIVAL_STAGES.map((stage) => {
                const isCompleted = saveData.completedStageIds.includes(stage.id);
                const isCurrent =
                  !allStagesCleared && saveData.stageStartSnapshot.stageId === stage.id;

                return (
                  <div
                    key={stage.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isCurrent
                        ? 'border-[#c9a24d]/80 bg-[#171b22]/95 shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
                        : isCompleted
                        ? 'border-[#2e7d5b]/60 bg-[#111c17]/90'
                        : 'border-[#262c36] bg-[#12151a]/80 opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#c9a24d]">
                          Vùng {stage.id} · {stage.regionName} · {stage.width}×{stage.height}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#f7f2e7] mt-0.5">
                          {stage.title}
                        </h3>
                        <p className="text-xs text-[#b5b0a4] mt-1 leading-relaxed">
                          {stage.subtitle}
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5 text-xs font-semibold pt-0.5">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-[#63c295] whitespace-nowrap">
                            <Trophy className="w-3.5 h-3.5" />
                            Hoàn tất
                          </span>
                        ) : isCurrent ? (
                          <span className="inline-flex items-center gap-1 text-[#e2c074] whitespace-nowrap">
                            <Swords className="w-3.5 h-3.5" />
                            Mặt trận
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#7d8594] whitespace-nowrap">
                            <Lock className="w-3.5 h-3.5" />
                            Khóa
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Tactical Army Preparation Chamber */}
          <section className="lg:col-span-7 flex flex-col gap-4">
            <div className="rounded-xl border border-[#8c6b32]/50 bg-[#12151b]/95 p-4 sm:p-5 space-y-5 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
              {/* Army Header Summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272e3a] pb-3.5">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#f5efe0] flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#c9a24d]" />
                    {canDraftCustomArmy ? 'Doanh Trại Tuyển Binh' : 'Đội Hình Viễn Chinh'}
                  </h2>
                  <p className="text-xs text-[#b8b3a6] mt-0.5 font-mono-nums">
                    1 Vua (Bắt buộc) · {escortsInSnapshot.length}/{SURVIVAL_MAX_ESCORTS} Hộ tống · Còn trống{' '}
                    <span className="text-[#63c295] font-bold">{remainingCapacity}</span> ô
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#9b968a]">
                    Ngân quỹ chiến dịch
                  </p>
                  <p className="font-mono-nums text-base font-bold text-[#e2c074]">
                    {saveData.stageStartSnapshot.gold} Vàng
                  </p>
                </div>
              </div>

              {allStagesCleared ? (
                <div className="rounded-xl border border-[#2e7d5b]/70 bg-[#101c17] p-6 text-center space-y-3.5">
                  <div className="w-16 h-16 mx-auto">
                    <SurvivalUnitPortraitSvg type="k" className="w-full h-full" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#f5efe0]">
                    Chiến Dịch Đã Toàn Thắng
                  </h3>
                  <p className="text-xs sm:text-sm text-[#c2ccc6] max-w-md mx-auto leading-relaxed">
                    Bạn đã công phá Thành Trì Vua Đen và giải phóng trọn vẹn 5 vùng đất của CHESS SURVIVAL.
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmCampaignResetOpen(true)}
                    className="w-full min-h-[48px] rounded-lg bg-gradient-to-b from-[#d8b35e] to-[#a98133] hover:brightness-110 text-[#120e07] font-display font-extrabold text-sm tracking-wide transition active:scale-[0.99]"
                  >
                    Khởi Tạo Chiến Dịch Mới
                  </button>
                </div>
              ) : (
                <>
                  {/* Central Mandatory Sovereign King Showcase */}
                  <div className="rounded-xl border border-[#c9a24d]/55 bg-gradient-to-r from-[#1a1813] via-[#151820] to-[#131a18] p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <SurvivalUnitPortraitSvg type="k" className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#e2c074]">
                          Chỉ Huy Tối Cao · Bắt Buộc
                        </p>
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#f7f2e7] truncate">
                          Vua Đồng Minh
                        </h3>
                        <p className="text-xs text-[#aba69a] font-mono-nums mt-0.5">
                          Vị trí xuất quân ({currentTemplate.allyKingStart.r},{currentTemplate.allyKingStart.c}) · Không thể tuyển thêm
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-nums text-xs font-bold text-[#63c295]">0 Vàng</p>
                      <p className="text-[11px] text-[#9b968a]">Không tốn slot</p>
                    </div>
                  </div>

                  {/* 5 Distinctive Recruitment Cards (Only before Stage 1 starts; never auto-filled!) */}
                  {canDraftCustomArmy && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#e2c074]">
                          Tuyển Quân Tự Do (Tối đa 8 hộ tống)
                        </span>
                        <span className="text-[11px] text-[#9b968a]">
                          Không giới hạn số lượng mỗi loại
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {RECRUITABLE_TYPES.map((pieceType) => {
                          const price = SURVIVAL_UNIT_PRICES[pieceType];
                          const canAfford = saveData.stageStartSnapshot.gold >= price;
                          const hasCapacity = escortsInSnapshot.length < SURVIVAL_MAX_ESCORTS;
                          const disabled = !canAfford || !hasCapacity;

                          return (
                            <button
                              key={pieceType}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleRecruitStartingUnit(pieceType)}
                              className={`group min-h-[126px] rounded-xl border p-3 flex flex-col items-center text-center gap-1.5 transition ${
                                disabled
                                  ? 'border-[#252a34] bg-[#0e1116] opacity-45 cursor-not-allowed'
                                  : 'border-[#8c6b32]/65 bg-[#171b23] hover:border-[#e2c074] hover:bg-[#1d222c] active:scale-[0.97]'
                              }`}
                            >
                              <SurvivalUnitPortraitSvg
                                type={pieceType}
                                className="w-11 h-11 sm:w-12 sm:h-12 transition-transform group-hover:scale-105"
                              />
                              <div>
                                <p className="text-xs font-bold text-[#f5efe0]">
                                  {SURVIVAL_PIECE_NAMES[pieceType]}
                                </p>
                                <p className="text-[10px] text-[#9b968a] leading-tight mt-0.5">
                                  {PIECE_TACTICAL_ROLE[pieceType]}
                                </p>
                              </div>
                              <div className="w-full pt-1.5 mt-auto border-t border-[#262c37] flex items-center justify-between gap-1 text-[11px] font-bold">
                                <span className="font-mono-nums text-[#e2c074]">{price}g</span>
                                <span className="inline-flex items-center gap-0.5 text-[#63c295]">
                                  <Plus className="w-3.5 h-3.5" />
                                  Tuyển
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 8 Sculpted Dark-Stone Escort Sockets (4x2 Grid, never auto-filled) */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#d9d2c4]">
                        Đội Hình 8 Ô Hộ Tống ({escortsInSnapshot.length}/{SURVIVAL_MAX_ESCORTS})
                      </span>
                      <span className="text-[11px] text-[#9b968a]">
                        Chạm ô quân rồi chạm ô khác để đổi vị trí xuất quân
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {currentTemplate.deploymentSlots
                        .slice(0, SURVIVAL_MAX_ESCORTS)
                        .map((slot, slotIdx) => {
                          const occupant = escortsInSnapshot.find(
                            (e) => formationAssignments[e.id] === slotIdx
                          );
                          const isSelected = Boolean(
                            occupant && selectedFormationUnitId === occupant.id
                          );
                          const isReplacing = Boolean(occupant && replacingUnitId === occupant.id);
                          const unitPrice = occupant
                            ? SURVIVAL_UNIT_PRICES[
                                occupant.type as Exclude<SurvivalPieceType, 'k'>
                              ] ?? 0
                            : 0;

                          return (
                            <div
                              key={slotIdx}
                              className={`relative rounded-xl border p-2.5 min-h-[118px] flex flex-col justify-between transition ${
                                isSelected
                                  ? 'border-[#e2c074] bg-[#201c14] ring-1 ring-[#e2c074]/70'
                                  : occupant
                                  ? 'border-[#2e7d5b]/60 bg-[#131b1a]'
                                  : 'border-dashed border-[#2b323f] bg-[#0d1015]/85'
                              } ${
                                occupant && justRecruitedUnitId === occupant.id
                                  ? 'animate-survival-recruit'
                                  : ''
                              }`}
                            >
                              {occupant ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleFormationSlotTap(slotIdx)}
                                    className="w-full min-h-[44px] flex items-center gap-2 text-left"
                                  >
                                    <SurvivalUnitPortraitSvg
                                      type={occupant.type}
                                      className="w-9 h-9 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[#f5efe0] truncate">
                                        {SURVIVAL_PIECE_NAMES[occupant.type]}
                                      </p>
                                      <p className="text-[10px] text-[#9b968a] font-mono-nums">
                                        Ô {slotIdx + 1} · ({slot.r},{slot.c})
                                      </p>
                                    </div>
                                  </button>

                                  {canDraftCustomArmy && (
                                    <div className="pt-2 mt-2 border-t border-[#24312d] flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplacingUnitId((prev) =>
                                            prev === occupant.id ? null : occupant.id
                                          )
                                        }
                                        className={`min-h-[40px] flex-1 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                                          isReplacing
                                            ? 'border-[#e2c074] bg-[#2c2415] text-[#f2d68a]'
                                            : 'border-[#2f3846] bg-[#171c24] hover:border-[#8c6b32] text-[#d5cfc2]'
                                        }`}
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Đổi
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveStartingUnit(occupant.id)}
                                        className="min-h-[40px] px-2.5 rounded-md border border-[#9e2a2b]/65 bg-[#241214] hover:bg-[#33181a] text-[#e59898] text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition"
                                        title={`Hoàn trả +${unitPrice} Vàng`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        +{unitPrice}g
                                      </button>
                                    </div>
                                  )}

                                  {isReplacing && canDraftCustomArmy && (
                                    <div className="pt-2 mt-1.5 border-t border-[#2a313c] grid grid-cols-2 gap-1.5">
                                      {RECRUITABLE_TYPES.filter((t) => t !== occupant.type).map(
                                        (newT) => {
                                          const newPrice = SURVIVAL_UNIT_PRICES[newT];
                                          const affordable =
                                            saveData.stageStartSnapshot.gold + unitPrice >=
                                            newPrice;
                                          return (
                                            <button
                                              key={newT}
                                              type="button"
                                              disabled={!affordable}
                                              onClick={() =>
                                                handleReplaceStartingUnit(occupant.id, newT)
                                              }
                                              className={`min-h-[36px] px-1.5 rounded border text-[10px] font-bold transition truncate ${
                                                affordable
                                                  ? 'border-[#8c6b32] bg-[#1e1a12] hover:border-[#e2c074] text-[#f2d68a]'
                                                  : 'border-[#232830] bg-[#101318] text-[#5e6673] cursor-not-allowed'
                                              }`}
                                            >
                                              {SURVIVAL_PIECE_NAMES[newT]} {newPrice}g
                                            </button>
                                          );
                                        }
                                      )}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleFormationSlotTap(slotIdx)}
                                  className="w-full h-full min-h-[92px] flex flex-col items-center justify-center text-center gap-1 text-[#68707e] hover:text-[#c9a24d] transition"
                                >
                                  <span className="w-7 h-7 rounded-lg border border-[#272e3a] bg-[#13171e] flex items-center justify-center text-[11px] font-mono-nums font-bold">
                                    {slotIdx + 1}
                                  </span>
                                  <span className="text-[11px] font-medium">Ô trống</span>
                                  <span className="text-[10px] font-mono-nums opacity-75">
                                    ({slot.r},{slot.c})
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                    </div>

                    {canDraftCustomArmy && escortsInSnapshot.length === 0 && (
                      <p className="text-xs text-[#d6b365]">
                        Đội hình hiện chưa có quân hộ tống nào. Hãy tự tuyển quân từ bảng trên hoặc xuất quân chỉ với Vua.
                      </p>
                    )}
                  </div>

                  {/* Primary Expedition Launch / Resume Action */}
                  {saveData.activeStageState ? (
                    <div className="space-y-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setGameState(saveData.activeStageState);
                        }}
                        className="w-full min-h-[52px] rounded-xl bg-gradient-to-b from-[#39956d] to-[#236549] border border-[#5cc496]/50 hover:brightness-110 text-[#f5fbf7] font-display font-extrabold text-base tracking-wide shadow-[0_12px_28px_rgba(46,125,91,0.3)] active:scale-[0.99] transition flex items-center justify-center gap-2"
                      >
                        <Swords className="w-5 h-5" />
                        TIẾP TỤC TRẬN ĐANG ĐÁNH
                      </button>
                      <button
                        type="button"
                        onClick={handleLaunchStage}
                        className="w-full min-h-[46px] rounded-xl border border-[#8c6b32]/65 bg-[#191c24] hover:border-[#e2c074] text-[#e2c074] font-bold text-xs sm:text-sm transition"
                      >
                        Khởi Chạy Lại Vùng {currentTemplate.id} Từ Đầu Màn
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLaunchStage}
                      className="w-full min-h-[52px] rounded-xl bg-gradient-to-b from-[#dfc06c] via-[#c9a24d] to-[#9b762d] hover:brightness-105 text-[#140f06] font-display font-extrabold text-sm sm:text-base tracking-wide shadow-[0_12px_28px_rgba(201,162,77,0.28)] active:scale-[0.99] transition flex items-center justify-center gap-2"
                    >
                      <Swords className="w-5 h-5" />
                      {canDraftCustomArmy
                        ? `XÁC NHẬN ĐỘI HÌNH & XUẤT QUÂN (${escortsInSnapshot.length} Hộ Tống)`
                        : `XUẤT QUÂN · VÙNG ${currentTemplate.id}`}
                    </button>
                  )}
                </>
              )}

              {!allStagesCleared && (
                <button
                  type="button"
                  onClick={() => setConfirmCampaignResetOpen(true)}
                  className="w-full min-h-[44px] rounded-lg border border-[#272d38] bg-[#0f1217] hover:border-[#9e2a2b]/60 text-xs font-medium text-[#9f9a8e] hover:text-[#e59898] transition"
                >
                  Đặt lại toàn bộ chiến dịch & tuyển lại quân từ đầu
                </button>
              )}
            </div>
          </section>
        </main>

        {isGuideOpen && <SurvivalGuideModal onClose={() => setIsGuideOpen(false)} />}
        {confirmCampaignResetOpen && (
          <ConfirmModal
            title="Khởi tạo lại chiến dịch?"
            description="Toàn bộ tiến trình Vàng, đội hình và các vùng đã chinh phục trong CHESS SURVIVAL sẽ quay về Vùng 1 (150 Vàng để tự tuyển quân lại từ đầu). CHESS QUEST và CHESS MERGE vẫn giữ nguyên."
            confirmLabel="Đặt lại chiến dịch"
            onConfirm={handleResetWholeCampaign}
            onCancel={() => setConfirmCampaignResetOpen(false)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: LIVE 2.5D DARK FANTASY TACTICAL BATTLEFIELD
  // =========================================================================
  const capturedCount = gameState.outposts.filter((op) => op.captured).length;
  const totalOutposts = gameState.outposts.length;
  const isEnemyThinking = gameState.phase === 'combat' && gameState.combat?.turn === 'enemy';
  const zoomLabel = `${Math.round(zoomScale * 100)}%`;

  return (
    <div className="h-[100dvh] w-full bg-[#090b0e] text-[#ede7da] flex flex-col overflow-hidden select-none">
      {/* Compact Non-Obstructive Tactical Top HUD */}
      <header className="pt-safe px-safe px-2.5 sm:px-4 py-2 border-b border-[#8c6b32]/45 bg-[#101319]/95 backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              cancelAutoMove();
              clearActiveGesture();
              setGameState(null);
              setSelectedUnitId(null);
              setInspectedOutpostId(null);
              setCombatIntelOpen(false);
            }}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-[#8c6b32]/50 bg-[#171b22] hover:border-[#c9a24d] flex items-center justify-center text-[#e2c074] transition shrink-0"
            aria-label="Quay lại trại chiến dịch"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#f5efe0] truncate">
              <span className="text-[#c9a24d] font-mono-nums shrink-0">
                Vùng {gameState.stageId}
              </span>
              <span className="text-[#59606d]" aria-hidden="true">·</span>
              <span className="truncate">{gameState.title}</span>
              <span className="hidden md:inline text-[11px] font-mono-nums text-[#8e95a3]">
                ({gameState.width}×{gameState.height})
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] mt-0.5 truncate">
              {gameState.phase === 'free_march' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[#63c295] truncate">
                  <Compass className="w-3.5 h-3.5 shrink-0" />
                  Hành Quân Tự Do · Kéo quân để đi
                </span>
              ) : gameState.phase === 'combat' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setCombatIntelOpen((prev) => !prev);
                    setInspectedOutpostId(null);
                  }}
                  className="inline-flex items-center gap-1 font-bold text-[#e57373] hover:text-[#f5a3a3] truncate text-left"
                  title="Xem thông tin giao tranh"
                >
                  <Swords className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isEnemyThinking
                      ? 'Giao Tranh · Địch đang hành động'
                      : 'Giao Tranh · Lượt Bạn (Kéo quân bất kỳ)'}
                  </span>
                  <span className="font-mono-nums text-[#e2c074] ml-0.5 shrink-0">
                    · Vòng {(gameState.combat?.roundCount ?? 0) + 1}
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right HUD Readouts & Map Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="relative h-10 rounded-lg border border-[#8c6b32]/50 bg-[#161a21] px-2.5 flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-[#e2c074] shrink-0" />
            <span className="font-mono-nums text-xs sm:text-sm font-bold text-[#f2d68a]">
              {gameState.gold}g
            </span>
            {goldFloat && (
              <span
                key={goldFloat.key}
                className="absolute -bottom-5 right-1 font-mono-nums text-xs font-extrabold text-[#f7d87c] drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] pointer-events-none animate-survival-gold"
              >
                +{goldFloat.amount}g
              </span>
            )}
          </div>

          <div className="hidden sm:flex h-10 rounded-lg border border-[#2e7d5b]/50 bg-[#111c17] px-2.5 items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 text-[#63c295] shrink-0" />
            <span className="font-mono-nums text-xs font-bold text-[#b8e6cf]">
              {capturedCount}/{totalOutposts} Đồn
            </span>
          </div>

          <div className="hidden md:flex h-10 rounded-lg border border-[#2c3340] bg-[#151920] px-2.5 items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#c9a24d] shrink-0" />
            <span className="font-mono-nums text-xs font-bold text-[#e3ddd0]">
              1 Vua + {escortCount}/{SURVIVAL_MAX_ESCORTS}
            </span>
          </div>

          <button
            type="button"
            onClick={() => allyKing && centerCameraOnCoord(allyKing.coord)}
            className="min-h-[42px] min-w-[42px] rounded-lg border border-[#8c6b32]/45 bg-[#161a21] hover:border-[#c9a24d] flex items-center justify-center text-[#e2c074] transition"
            title="Đưa camera về Vua đồng minh"
          >
            <Crosshair className="w-4 h-4" />
          </button>

          {/* Zoom Controls (Also supports 2-finger pinch on touchscreens) */}
          <div className="hidden sm:flex items-center h-10 rounded-lg border border-[#2b323f] bg-[#151920] overflow-hidden">
            <button
              type="button"
              disabled={zoomScale <= MIN_ZOOM + 0.01}
              onClick={() => applyZoomAnchored(zoomScale - 0.2)}
              className="h-full w-10 flex items-center justify-center text-[#d8d1c3] hover:bg-[#1e242e] disabled:opacity-35"
              title="Thu nhỏ bản đồ"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-1.5 text-[11px] font-mono-nums font-bold text-[#e2c074] min-w-[42px] text-center">
              {zoomLabel}
            </span>
            <button
              type="button"
              disabled={zoomScale >= MAX_ZOOM - 0.01}
              onClick={() => applyZoomAnchored(zoomScale + 0.2)}
              className="h-full w-10 flex items-center justify-center text-[#d8d1c3] hover:bg-[#1e242e] disabled:opacity-35"
              title="Phóng to bản đồ"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setIsGuideOpen(true);
            }}
            className="min-h-[42px] min-w-[42px] rounded-lg border border-[#2b323f] bg-[#151920] hover:border-[#8c6b32] flex items-center justify-center text-[#d8d1c3] transition"
            title="Cẩm nang sinh tồn"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setConfirmRestartOpen(true)}
            className="min-h-[42px] min-w-[42px] rounded-lg border border-[#9e2a2b]/55 bg-[#211214] hover:bg-[#2f181a] flex items-center justify-center text-[#e59898] transition"
            title="Chơi lại màn hiện tại"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Concise Tactical Status: Check Warning / Disengagement / Outpost Assault Phase / Event / Shop */}
      {(allyKingInCheck ||
        (gameState.phase === 'combat' &&
          gameState.combat &&
          (gameState.combat.disengagementCountdownActive || gameState.combat.enemyRetreating)) ||
        activeSiegeOutpost ||
        gameState.lastEventMessage ||
        readyShopOutpost) && (
        <div className="px-3 py-1.5 bg-[#12161d] border-b border-[#272d38] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-10">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            {allyKingInCheck && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#e05252] bg-[#361214] px-2 py-0.5 text-[11px] font-extrabold text-[#ffd6d6] animate-pulse shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-[#ff7676]" />
                CHIẾU VUA! Bảo vệ Vua ngay
                {gameState.phase === 'combat' ? ` (${Math.max(1, 2 - gameState.kingCheckRounds)} vòng)` : ''}
              </span>
            )}

            {gameState.phase === 'combat' &&
              gameState.combat?.disengagementCountdownActive && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#c9a24d]/75 bg-[#231c10] px-2 py-0.5 text-[11px] font-bold text-[#f4da93] shrink-0">
                  <Compass className="w-3.5 h-3.5 text-[#e2c074]" />
                  Địch tách giao tranh · {gameState.combat.disengagementRounds}/
                  {SURVIVAL_DISENGAGE_ROUNDS_REQUIRED} vòng
                </span>
              )}

            {gameState.phase === 'combat' &&
              gameState.combat?.enemyRetreating &&
              !gameState.combat.disengagementCountdownActive && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#8c6b32]/55 bg-[#1b1712] px-2 py-0.5 text-[11px] font-semibold text-[#dfd0ab] shrink-0">
                  Địch đang lùi xa
                </span>
              )}

            {activeSiegeOutpost && !activeSiegeOutpost.captured && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold truncate ${
                  !activeSiegeOutpost.assaultActive
                    ? 'border-[#c9a24d]/70 bg-[#241d10] text-[#f3dc9a]'
                    : !activeSiegeOutpost.enemyKingDefeated
                    ? 'border-[#2e7d5b]/70 bg-[#10221a] text-[#9de3be]'
                    : 'border-[#63c295] bg-[#142d22] text-[#b8f2d5]'
                }`}
              >
                <Flag className="w-3 h-3 shrink-0" />
                {!activeSiegeOutpost.assaultActive
                  ? `Đưa Vua vào Khu Chỉ Huy ${activeSiegeOutpost.name} để bắt đầu tổng tấn công (chưa thể đánh lính đồn)`
                  : !activeSiegeOutpost.enemyKingDefeated
                  ? `Tổng công ${activeSiegeOutpost.name} đã bật · Hạ Vua địch rồi vào Điểm Chiếm Đóng`
                  : `Vua ${activeSiegeOutpost.name} đã hạ! Đưa Vua vào Điểm Chiếm Đóng`}
              </span>
            )}

            {gameState.lastEventMessage && (
              <p className="text-[#dcd4c3] truncate">{gameState.lastEventMessage}</p>
            )}
          </div>

          {readyShopOutpost && (
            <button
              type="button"
              onClick={handleOpenShop}
              className="shrink-0 min-h-[36px] px-3 rounded-lg bg-gradient-to-b from-[#dfc06c] to-[#a98133] hover:brightness-105 text-[#140f06] font-bold inline-flex items-center gap-1.5 shadow active:scale-95 transition whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Mở Trại Tuyển Quân (1 lần)
            </button>
          )}
        </div>
      )}

      {/* Main 2.5D Battlefield Viewport (touch-none ensures full drag/pan/pinch control!) */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={mapScrollRef}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={(e) => handleViewportPointerEnd(e, false)}
          onPointerCancel={(e) => handleViewportPointerEnd(e, true)}
          onContextMenu={(e) => e.preventDefault()}
          className="flex-1 overflow-auto relative bg-[#161a1e] touch-none overscroll-contain cursor-grab active:cursor-grabbing"
          style={{
            WebkitUserSelect: 'none',
            WebkitTouchCallout: 'none',
          }}
        >
          <div
            ref={boardGridRef}
            className="relative bg-[#181c20] overflow-hidden shrink-0 mx-auto select-none"
            style={{
              width: gameState.width * baseTileSize,
              height: gameState.height * baseTileSize,
            }}
          >
            {/* Layer 1: AoE-Inspired Continuous 2.5D Terrain + Organic 3-State Fog of War */}
            <SurvivalBattlefieldCanvas
              gameState={gameState}
              exploredSet={exploredSet}
              visibleSet={fogData.visibleSet}
              outpostLookup={outpostLookup}
              commandZoneLookup={commandZoneLookup}
              mapScrollRef={mapScrollRef}
              boardGridRef={boardGridRef}
              baseTileSize={baseTileSize}
              zoomScale={zoomScale}
            />

            {/* Layer 2: Localized Subtle Square Highlights (only while selecting/dragging/targeting) */}
            {activeFocusUnit && (
              <div
                aria-hidden="true"
                className="absolute pointer-events-none z-10 ring-1 ring-inset ring-[#f3dc9a]/85 bg-[#e2c074]/16"
                style={{
                  left: activeFocusUnit.coord.c * baseTileSize,
                  top: activeFocusUnit.coord.r * baseTileSize,
                  width: baseTileSize,
                  height: baseTileSize,
                }}
              />
            )}

            {allyKingInCheck && allyKing && (
              <div
                aria-hidden="true"
                className="absolute pointer-events-none z-10 flex items-center justify-center"
                style={{
                  left: allyKing.coord.c * baseTileSize,
                  top: allyKing.coord.r * baseTileSize,
                  width: baseTileSize,
                  height: baseTileSize,
                }}
              >
                <span className="w-[88%] h-[88%] rounded-full border-2 border-[#ff5252] bg-[#9e2a2b]/35 shadow-[0_0_14px_rgba(255,82,82,0.9)] animate-pulse" />
              </div>
            )}

            {legalMovesForActive.map((dest) => {
              const key = coordToKey(dest);
              const isExplored = exploredSet.has(key);
              const occupant = unitLookup.get(key);
              const isVisibleEnemy = Boolean(
                occupant &&
                  occupant.faction === 'enemy' &&
                  fogData.visibleSet.has(key) &&
                  !fogData.concealedEnemyIds.has(occupant.id)
              );

              return (
                <div
                  key={`legal-${key}`}
                  aria-hidden="true"
                  className={`absolute pointer-events-none flex items-center justify-center ${
                    isVisibleEnemy
                      ? 'z-20 border border-[#ff6b6b]/60 bg-[#bf3436]/22'
                      : 'z-15 border border-white/20 bg-white/[0.05]'
                  }`}
                  style={{
                    left: dest.c * baseTileSize,
                    top: dest.r * baseTileSize,
                    width: baseTileSize,
                    height: baseTileSize,
                  }}
                >
                  {isVisibleEnemy ? (
                    <span className="w-[90%] h-[90%] rounded-full border-[2.5px] border-[#ff5c5c] bg-[#b8282a]/18 shadow-[0_0_12px_rgba(255,92,92,0.9)] animate-pulse" />
                  ) : isExplored ? (
                    <span className="w-[32%] h-[32%] rotate-45 bg-[#f2d68a]/92 border-[1.5px] border-[#1f291e] shadow-[0_0_9px_rgba(242,214,138,0.9)]" />
                  ) : (
                    <span className="w-[28%] h-[28%] rotate-45 bg-[#e2c074]/85 border border-[#1d222c] shadow-[0_0_7px_rgba(201,162,77,0.75)]" />
                  )}
                </div>
              );
            })}

            {gameState.phase === 'free_march' &&
              autoMoveState &&
              autoMoveState.route.map((step, idx) => {
                const key = coordToKey(step);
                const isDest = sameCoord(step, autoMoveState.destination);
                const isPaused = autoMoveState.status === 'paused_threat';

                return (
                  <div
                    key={`auto-${idx}-${key}`}
                    aria-hidden="true"
                    className="absolute pointer-events-none z-15 flex items-center justify-center"
                    style={{
                      left: step.c * baseTileSize,
                      top: step.r * baseTileSize,
                      width: baseTileSize,
                      height: baseTileSize,
                    }}
                  >
                    {isDest ? (
                      <span
                        className={`w-[82%] h-[82%] rounded-full border-[2.5px] flex items-center justify-center animate-pulse ${
                          isPaused
                            ? 'border-[#e57373] bg-[#9e2a2b]/28 shadow-[0_0_12px_rgba(229,115,115,0.85)]'
                            : 'border-[#63c295] bg-[#2e7d5b]/28 shadow-[0_0_14px_rgba(99,194,149,0.95)]'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            isPaused ? 'bg-[#f2a3a3]' : 'bg-[#8be3b8]'
                          }`}
                        />
                      </span>
                    ) : (
                      <span
                        className={`w-[28%] h-[28%] rounded-full ${
                          isPaused
                            ? 'bg-[#e57373] border border-[#240a0a] shadow-[0_0_8px_rgba(229,115,115,0.85)]'
                            : 'bg-[#63c295] border border-[#0c2419] shadow-[0_0_9px_rgba(99,194,149,0.9)]'
                        }`}
                      />
                    )}
                  </div>
                );
              })}

            {/* Drag Hover Target Feedback */}
            {dragState && !dragState.isOriginSquare && dragState.targetCoord && (
              <div
                aria-hidden="true"
                className={`absolute z-20 pointer-events-none ${
                  dragState.isCaptureTarget
                    ? 'ring-2 ring-inset ring-[#ff6b6b] bg-[#9e2a2b]/42'
                    : dragState.isTargetValid
                    ? 'ring-2 ring-inset ring-[#63c295] bg-[#2e7d5b]/34'
                    : 'ring-2 ring-inset ring-[#d9534f]/85 bg-[#9e2a2b]/22'
                }`}
                style={{
                  left: dragState.targetCoord.c * baseTileSize,
                  top: dragState.targetCoord.r * baseTileSize,
                  width: baseTileSize,
                  height: baseTileSize,
                }}
              />
            )}

            {/* Combat Hit Flash & Outpost Capture Celebration Burst */}
            {hitFlashKey && (() => {
              const [hr, hc] = hitFlashKey.split(',').map(Number);
              if (Number.isNaN(hr) || Number.isNaN(hc)) return null;
              return (
                <div
                  aria-hidden="true"
                  className="absolute pointer-events-none z-25 flex items-center justify-center"
                  style={{
                    left: hc * baseTileSize,
                    top: hr * baseTileSize,
                    width: baseTileSize,
                    height: baseTileSize,
                  }}
                >
                  <span className="w-[82%] h-[82%] rounded-full border-2 border-[#f2d68a] bg-[#9e2a2b]/45 animate-survival-hit" />
                </div>
              );
            })()}

            {capturedOutpostBurstId && (() => {
              const burstOp = gameState.outposts.find((o) => o.id === capturedOutpostBurstId);
              if (!burstOp) return null;
              return (
                <div
                  aria-hidden="true"
                  className="absolute pointer-events-none z-25"
                  style={{
                    left: burstOp.centerCoord.c * baseTileSize,
                    top: burstOp.centerCoord.r * baseTileSize,
                    width: baseTileSize,
                    height: baseTileSize,
                  }}
                >
                  <span
                    className="absolute inset-0 rounded-full border-2 animate-survival-capture"
                    style={{ borderColor: PLAYER_FACTION_THEME.primary }}
                  />
                </div>
              );
            })()}

            {/* Layer 3: Larger 2.5D Chess Miniatures (only visible units, smoothly animated across tiles) */}
            {visibleUnitsOnBoard.map((unit) => {
              const isBeingDragged = Boolean(dragState && dragState.unit.id === unit.id);
              const isAutoMovingPiece = Boolean(
                gameState.phase === 'free_march' &&
                  autoMoveState?.status === 'running' &&
                  autoMoveState.unitId === unit.id
              );
              const isSelected = Boolean(
                !isBeingDragged && activeFocusUnit && activeFocusUnit.id === unit.id
              );
              const snapDx = snapBack && snapBack.unitId === unit.id ? snapBack.dx : null;
              const snapDy = snapBack && snapBack.unitId === unit.id ? snapBack.dy : null;
              const snapAnimProps =
                snapDx !== null && snapDy !== null
                  ? ({
                      '--snap-dx': `${snapDx}px`,
                      '--snap-dy': `${snapDy}px`,
                    } as React.CSSProperties)
                  : undefined;

              return (
                <div
                  key={unit.id}
                  style={{
                    left: unit.coord.c * baseTileSize,
                    top: unit.coord.r * baseTileSize,
                    width: baseTileSize,
                    height: baseTileSize,
                    ...snapAnimProps,
                  }}
                  className={`absolute pointer-events-none flex items-center justify-center ${
                    isSelected || isBeingDragged ? 'z-25' : 'z-15'
                  } ${
                    tileSizeChangedThisRender ? 'transition-none' : 'transition-[left,top] duration-200 ease-out'
                  } ${isBeingDragged ? 'opacity-25 scale-90' : ''} ${
                    snapAnimProps ? 'animate-survival-snap-back z-30' : ''
                  }`}
                >
                  {isAutoMovingPiece && (
                    <span className="absolute inset-[2px] rounded-full border-2 border-[#63c295] shadow-[0_0_12px_rgba(99,194,149,0.85)] animate-pulse pointer-events-none" />
                  )}
                  <SurvivalBattlefieldPiece
                    unit={unit}
                    outposts={gameState.outposts}
                    isSelected={isSelected}
                    justArrived={lastMovedUnitId === unit.id}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Interactive RTS Full-Map Minimap (camera navigation only, zero enemy radar) */}
        <SurvivalMinimap
          gameState={gameState}
          exploredSet={exploredSet}
          visibleSet={fogData.visibleSet}
          mapScrollRef={mapScrollRef}
          boardGridRef={boardGridRef}
          baseTileSize={baseTileSize}
          zoomScale={zoomScale}
        />

        {/* Floating Dragged Piece Following Finger / Cursor */}
        {dragState && (
          <div
            className="fixed z-50 pointer-events-none flex items-center justify-center"
            style={{
              left: dragState.visualX,
              top: dragState.visualY,
              width: Math.round(baseTileSize * 1.24),
              height: Math.round(baseTileSize * 1.24),
              transform: 'translate3d(-50%, -50%, 0)',
            }}
          >
            <span
              className={`absolute inset-0 rounded-full border-2 shadow-xl ${
                dragState.isCaptureTarget
                  ? 'border-[#ff6b6b] bg-[#9e2a2b]/25'
                  : dragState.isTargetValid
                  ? 'border-[#63c295] bg-[#2e7d5b]/25'
                  : dragState.isOriginSquare
                  ? 'border-[#e2c074]/80 bg-transparent'
                  : 'border-[#d9534f]/85 bg-[#9e2a2b]/20'
              }`}
            />
            <div className="w-full h-full flex items-center justify-center drop-shadow-[0_12px_18px_rgba(0,0,0,0.9)]">
              <SurvivalBattlefieldPiece
                unit={dragState.unit}
                outposts={gameState.outposts}
                isSelected={true}
                justArrived={false}
              />
            </div>
          </div>
        )}

        {/* Mobile Quick Zoom Pill Overlay (non-blocking top-right) */}
        <div className="sm:hidden absolute top-2 right-2 z-20 flex items-center rounded-lg border border-[#8c6b32]/50 bg-[#101319]/90 backdrop-blur-md overflow-hidden shadow-lg">
          <button
            type="button"
            disabled={zoomScale <= MIN_ZOOM + 0.01}
            onClick={() => applyZoomAnchored(zoomScale - 0.2)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#d8d1c3] disabled:opacity-35"
            aria-label="Thu nhỏ"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-[11px] font-mono-nums font-bold text-[#e2c074]">
            {zoomLabel}
          </span>
          <button
            type="button"
            disabled={zoomScale >= MAX_ZOOM - 0.01}
            onClick={() => applyZoomAnchored(zoomScale + 0.2)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#d8d1c3] disabled:opacity-35"
            aria-label="Phóng to"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Free March Auto Move HUD: Preview Confirm / Permanent Cancel Movement / Threat Alert / Notice */}
        {(autoMoveNotice || (gameState.phase === 'free_march' && autoMoveState)) && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-30 flex flex-col items-center gap-2">
            {autoMoveNotice && (!autoMoveState || gameState.phase !== 'free_march') && (
              <div className="pointer-events-auto max-w-md w-full sm:w-auto rounded-xl border border-[#8c6b32]/75 bg-[#12161d]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.85)] flex items-center justify-between gap-3 animate-survival-panel">
                <p className="text-xs font-medium text-[#ede7da]">{autoMoveNotice}</p>
                <button
                  type="button"
                  onClick={() => setAutoMoveNotice(null)}
                  className="min-h-[34px] min-w-[34px] rounded-lg border border-[#2c3340] bg-[#181d26] flex items-center justify-center text-[#c5bfb2] shrink-0"
                  aria-label="Đóng thông báo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {gameState.phase === 'free_march' && autoMoveState?.status === 'preview' && (
              <div className="pointer-events-auto w-full max-w-lg rounded-xl border border-[#2e7d5b]/75 bg-[#101614]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[0_18px_42px_rgba(0,0,0,0.88)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-survival-panel">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg border border-[#2e7d5b]/60 bg-[#14231c] flex items-center justify-center shrink-0 text-[#63c295]">
                    <Navigation className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#f5efe0] truncate">
                      Lộ trình hành quân:{' '}
                      <span className="text-[#63c295]">
                        {(() => {
                          const u = gameState.units.find((x) => x.id === autoMoveState.unitId);
                          return u ? SURVIVAL_PIECE_NAMES[u.type] : 'Quân đồng minh';
                        })()}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#b9d8c7] font-mono-nums">
                      Đích ({autoMoveState.destination.r},{autoMoveState.destination.c}) ·{' '}
                      {autoMoveState.route.length} bước
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      cancelAutoMove();
                    }}
                    className="min-h-[46px] px-3.5 rounded-lg border border-[#323a48] bg-[#191e27] hover:bg-[#232935] text-xs font-bold text-[#dcd6c8] transition"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setAutoMoveNotice(null);
                      setAutoMoveState((prev) =>
                        prev ? { ...prev, status: 'running', threatMessage: null } : null
                      );
                    }}
                    className="min-h-[46px] px-4 rounded-lg bg-gradient-to-b from-[#39956d] to-[#236549] border border-[#5cc496]/60 hover:brightness-110 text-xs font-extrabold text-[#f5fbf7] inline-flex items-center justify-center gap-1.5 shadow active:scale-95 transition whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    XÁC NHẬN ĐI
                  </button>
                </div>
              </div>
            )}

            {gameState.phase === 'free_march' && autoMoveState?.status === 'running' && (
              <div className="pointer-events-auto w-full max-w-lg rounded-xl border border-[#8c6b32]/85 bg-[#12161d]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[0_18px_46px_rgba(0,0,0,0.9)] flex items-center justify-between gap-3 animate-survival-panel">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#63c295] animate-ping shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#f5efe0] truncate">
                      {(() => {
                        const u = gameState.units.find((x) => x.id === autoMoveState.unitId);
                        return u ? `${SURVIVAL_PIECE_NAMES[u.type]} đang tự động di chuyển` : 'Đang tự động di chuyển';
                      })()}
                    </p>
                    <p className="text-[11px] text-[#e2c074] font-mono-nums">
                      Còn {autoMoveState.route.length} bước tới ({autoMoveState.destination.r},
                      {autoMoveState.destination.c})
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    cancelAutoMove('Đã hủy di chuyển. Quân đã dừng tại vị trí hiện tại.');
                  }}
                  className="shrink-0 min-h-[48px] px-4 rounded-xl bg-gradient-to-b from-[#b83738] to-[#872223] border border-[#f2d68a]/60 hover:brightness-110 text-white font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-[0_6px_18px_rgba(158,42,43,0.45)] active:scale-95 transition whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4" />
                  HỦY DI CHUYỂN
                </button>
              </div>
            )}

            {gameState.phase === 'free_march' && autoMoveState?.status === 'paused_threat' && (
              <div className="pointer-events-auto w-full max-w-lg rounded-xl border border-[#c45b5c] bg-[#1d1113]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[0_18px_46px_rgba(0,0,0,0.9)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-survival-panel">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-5 h-5 text-[#f2a3a3] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#ffd6d6]">Tự động hành quân tạm dừng</p>
                    <p className="text-[11px] text-[#e8c6c6] leading-snug">
                      {autoMoveState.threatMessage ??
                        'Phát hiện mối nguy phía trước. Hãy điều khiển thủ công hoặc hủy lộ trình.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    cancelAutoMove();
                  }}
                  className="shrink-0 min-h-[48px] px-4 rounded-xl bg-gradient-to-b from-[#b83738] to-[#872223] border border-[#f2d68a]/60 hover:brightness-110 text-white font-display font-extrabold text-xs inline-flex items-center justify-center gap-1.5 active:scale-95 transition whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4" />
                  HỦY DI CHUYỂN
                </button>
              </div>
            )}
          </div>
        )}

        {/* Non-Blocking Swipeable Combat Info Drawer */}
        {combatIntelOpen && gameState.phase === 'combat' && gameState.combat && (
          <div className="absolute bottom-2 left-2 right-2 sm:left-2 sm:right-auto sm:w-96 max-h-[44dvh] overflow-y-auto survival-swipe-y overscroll-contain z-30 rounded-xl border border-[#9e2a2b]/75 bg-[#151114]/95 backdrop-blur-md p-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.88)] animate-survival-panel">
            <div className="flex items-start justify-between gap-2 border-b border-[#382326] pb-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#e57373]">
                  Giao Tranh Chiến Thuật · Vòng {gameState.combat.roundCount + 1}
                </p>
                <h3 className="font-display text-sm font-bold text-[#f7f2e7] mt-0.5">
                  {gameState.combat.encounterTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCombatIntelOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-md border border-[#3a2a2d] bg-[#1e1518] flex items-center justify-center text-[#d8c7c7]"
                aria-label="Đóng thông tin giao tranh"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-2.5 space-y-2 text-xs">
              <p className="text-[#e6dfd1]">
                Trạng thái:{' '}
                <strong className={isEnemyThinking ? 'text-[#e57373]' : 'text-[#63c295]'}>
                  {isEnemyThinking
                    ? 'Địch đang thực hiện nước đi'
                    : 'Lượt của bạn — tự do kéo bất kỳ quân đồng minh nào'}
                </strong>
              </p>

              {gameState.combat.disengagementCountdownActive && (
                <p className="rounded-lg border border-[#c9a24d]/60 bg-[#231c10] px-2.5 py-1.5 text-[11px] font-semibold text-[#f4da93]">
                  Địch đang tách giao tranh (&ge; 8 ô, không uy hiếp):{' '}
                  <strong className="font-mono-nums">
                    {gameState.combat.disengagementRounds}/{SURVIVAL_DISENGAGE_ROUNDS_REQUIRED}
                  </strong>{' '}
                  vòng hoàn chỉnh (sẽ kết thúc giao tranh nếu giữ nguyên khoảng cách).
                </p>
              )}

              <div className="rounded-lg border border-[#2f2326] bg-[#0f0c0e] p-2.5 space-y-1">
                <p className="text-[11px] font-semibold text-[#e2c074]">
                  Địch tham chiến còn lại ({gameState.combat.enemyParticipantIds.length}):
                </p>
                <p className="text-[11px] text-[#d5c5c5]">
                  {gameState.units
                    .filter(
                      (u) =>
                        u.faction === 'enemy' &&
                        gameState.combat?.enemyParticipantIds.includes(u.id)
                    )
                    .map((u) => `${SURVIVAL_PIECE_NAMES[u.type]} (${u.coord.r},${u.coord.c})`)
                    .join(' · ') || 'Không còn địch'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Non-Blocking Swipeable Outpost Intel Drawer */}
        {inspectedOutpost && (
          <div
            className="absolute bottom-2 right-2 left-2 sm:left-auto sm:w-96 max-h-[45dvh] overflow-y-auto survival-swipe-y overscroll-contain z-30 rounded-xl border bg-[#12161d]/95 backdrop-blur-md p-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.85)] animate-survival-panel"
            style={{
              borderColor: inspectedOutpost.captured
                ? PLAYER_FACTION_THEME.primary
                : resolveOutpostDisplayTheme(inspectedOutpost).primary,
            }}
          >
            {(() => {
              const opTheme = resolveOutpostDisplayTheme(inspectedOutpost);
              const defenders = gameState.units.filter(
                (u) =>
                  u.faction === 'enemy' &&
                  (u.outpostId === inspectedOutpost.id ||
                    inspectedOutpost.territoryTiles.some((t) => sameCoord(t, u.coord)))
              );
              const enemyKingAlive = defenders.some((u) => u.type === 'k');
              const counts: Partial<Record<SurvivalPieceType, number>> = {};
              for (const d of defenders) {
                counts[d.type] = (counts[d.type] ?? 0) + 1;
              }

              return (
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2 border-b border-[#272e3a] pb-2">
                    <div className="min-w-0">
                      <p
                        className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5"
                        style={{ color: opTheme.light }}
                      >
                        <span
                          className="w-2 h-2 rounded-full inline-block shrink-0"
                          style={{ backgroundColor: opTheme.primary }}
                        />
                        {inspectedOutpost.captured
                          ? `${PLAYER_FACTION_THEME.label} · Đã Giải Phóng`
                          : `${opTheme.label} · Đang Chiếm Đóng`}
                      </p>
                      <h3 className="font-display text-sm font-bold text-[#f5efe0] truncate mt-0.5">
                        {inspectedOutpost.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedOutpostId(null)}
                      className="min-h-[38px] min-w-[38px] rounded-md border border-[#2c3340] bg-[#181d26] hover:border-[#8c6b32] flex items-center justify-center text-[#c5bfb2]"
                      aria-label="Đóng thông tin tiền đồn"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {!inspectedOutpost.captured && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[#c9a24d]">
                        Quân phòng thủ ({defenders.length} đơn vị):
                      </p>
                      <p className="text-[11px] text-[#ccc6b8]">
                        {defenders.length === 0
                          ? 'Không còn lính phòng thủ.'
                          : (Object.entries(counts) as Array<[SurvivalPieceType, number]>)
                              .map(([t, n]) => `${n} ${SURVIVAL_PIECE_NAMES[t]}`)
                              .join(' · ')}
                      </p>
                      <p
                        className={`text-[11px] font-semibold ${
                          enemyKingAlive ? 'text-[#e57373]' : 'text-[#63c295]'
                        }`}
                      >
                        {enemyKingAlive
                          ? 'Vua địch tại tiền đồn vẫn còn sống'
                          : 'Vua địch tại tiền đồn đã bị hạ gục'}
                      </p>
                    </div>
                  )}

                  <div className="rounded-lg border border-[#272e3a] bg-[#0e1116] p-2.5 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#9b968a]">
                      Trình tự công đồn
                    </p>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                          inspectedOutpost.assaultActive || inspectedOutpost.captured
                            ? 'border-[#4aa87c] bg-[#2e7d5b]/30 text-[#7ce0b2]'
                            : 'border-[#c9a24d]/70 text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                      <span
                        className={
                          inspectedOutpost.assaultActive || inspectedOutpost.captured
                            ? 'text-[#7ce0b2] line-through'
                            : 'text-[#f3dc9a]'
                        }
                      >
                        1. Đưa Vua vào Khu Chỉ Huy (vùng vàng trong đồn) để mở tổng công
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                          inspectedOutpost.enemyKingDefeated || inspectedOutpost.captured
                            ? 'border-[#4aa87c] bg-[#2e7d5b]/30 text-[#7ce0b2]'
                            : 'border-[#5a6373] text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                      <span
                        className={
                          inspectedOutpost.enemyKingDefeated || inspectedOutpost.captured
                            ? 'text-[#7ce0b2] line-through'
                            : 'text-[#e6dfd1]'
                        }
                      >
                        2. Hạ Vua địch của tiền đồn
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                          inspectedOutpost.captured
                            ? 'border-[#4aa87c] bg-[#2e7d5b]/30 text-[#7ce0b2]'
                            : 'border-[#5a6373] text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                      <span
                        className={
                          inspectedOutpost.captured ? 'text-[#7ce0b2] line-through' : 'text-[#e6dfd1]'
                        }
                      >
                        3. Đưa Vua đồng minh vào Điểm Chiếm Đóng ({inspectedOutpost.centerCoord.r},
                        {inspectedOutpost.centerCoord.c})
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#aba69a]">
                    Trại tuyển quân:{' '}
                    <span className="font-semibold text-[#e2c074]">
                      {inspectedOutpost.shopInventory.length === 0
                        ? 'Không có trại tuyển quân'
                        : inspectedOutpost.shopStatus === 'ready'
                        ? 'Sẵn sàng mở (1 lần khi Vua đứng trong đồn)'
                        : inspectedOutpost.shopStatus === 'open'
                        ? 'Đang mở'
                        : inspectedOutpost.shopStatus === 'closed'
                        ? 'Đã đóng vĩnh viễn'
                        : 'Mở khóa sau khi chiếm (chỉ mở 1 lần)'}
                    </span>
                  </p>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Bottom Swipeable Roster & Outpost Intel Strip */}
      <footer className="pb-safe px-safe px-3 py-2 border-t border-[#8c6b32]/40 bg-[#101319]/95 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 z-20">
        {/* ALL Living Allied Units — horizontal swipeable */}
        <div className="flex items-center gap-2 overflow-x-auto survival-swipe-x pb-0.5">
          {allyUnits.map((u) => {
            const isSel = selectedUnitId === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  centerCameraOnCoord(u.coord);
                  if (autoMoveState?.status === 'running') {
                    if (autoMoveState.unitId === u.id) {
                      soundEngine.playClick();
                      cancelAutoMove('Đã dừng tự động di chuyển tại vị trí hiện tại.');
                      setSelectedUnitId(u.id);
                      return;
                    }
                    cancelAutoMove();
                  } else if (autoMoveState && autoMoveState.unitId !== u.id) {
                    cancelAutoMove();
                  }
                  if (isPlayerTurnActive) {
                    soundEngine.playSelect();
                    setSelectedUnitId(u.id);
                  }
                }}
                className={`shrink-0 min-h-[44px] px-3 rounded-lg border flex items-center gap-1.5 transition ${
                  isSel
                    ? 'border-[#e2c074] bg-[#262015]'
                    : 'border-[#2c3442] bg-[#161a21] hover:border-[#8c6b32]'
                }`}
              >
                <div className="w-5 h-5">
                  <ChessPieceSvg type={u.type} color="w" />
                </div>
                <span className="text-xs font-semibold text-[#ede7da] whitespace-nowrap">
                  {u.type === 'k' ? 'Vua' : SURVIVAL_PIECE_NAMES[u.type]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Outpost Quick Jump & Intel Trigger — Coordinated with Faction Colors */}
        <div className="flex items-center gap-2 overflow-x-auto survival-swipe-x">
          {gameState.outposts.map((op) => {
            const isInspecting = inspectedOutpostId === op.id;
            const opTheme = resolveOutpostDisplayTheme(op);
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  centerCameraOnCoord(op.centerCoord);
                  setCombatIntelOpen(false);
                  setInspectedOutpostId((prev) => (prev === op.id ? null : op.id));
                }}
                style={{
                  borderColor: isInspecting
                    ? opTheme.light
                    : op.captured
                    ? PLAYER_FACTION_THEME.primary
                    : `${opTheme.primary}99`,
                  backgroundColor: isInspecting
                    ? '#231e15'
                    : op.captured
                    ? 'rgba(229, 190, 92, 0.14)'
                    : 'rgba(20, 23, 29, 0.92)',
                  color: op.captured ? '#fff7dc' : '#eae4d7',
                }}
                className="shrink-0 min-h-[42px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap hover:brightness-110"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border"
                  style={{
                    backgroundColor: op.captured ? PLAYER_FACTION_THEME.light : opTheme.primary,
                    borderColor: op.captured ? PLAYER_FACTION_THEME.primary : opTheme.light,
                  }}
                />
                <span>{op.name}</span>
              </button>
            );
          })}
        </div>
      </footer>

      {/* ===================================================================== */}
      {/* MODALS: Medieval Armory Shop, Guide, Confirm, Victory / Defeat        */}
      {/* ===================================================================== */}

      {openShopOutpost && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto survival-swipe-y overscroll-contain rounded-xl border border-[#8c6b32]/75 bg-[#12161d] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.9)] space-y-4 animate-survival-panel">
            <div className="flex items-start justify-between gap-3 border-b border-[#272e3a] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#63c295]">
                  Trại Quân Tiền Đồn Đã Giải Phóng
                </p>
                <h2 className="font-display text-xl font-bold text-[#f7f2e7] mt-0.5">
                  {openShopOutpost.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseShop}
                className="min-h-[44px] min-w-[44px] rounded-lg border border-[#2c3340] bg-[#181d26] hover:border-[#c9a24d] flex items-center justify-center text-[#c9c3b6]"
                aria-label="Đóng Trại Tuyển Quân"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#2b323f] bg-[#171b23] px-3 py-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#e2c074] inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4" />
                Vàng hiện có: <strong className="font-mono-nums">{gameState.gold}g</strong>
              </span>
              <span className="font-mono-nums text-[#8fd4b2]">
                Hộ tống: {escortCount}/{SURVIVAL_MAX_ESCORTS}
              </span>
            </div>

            <p className="text-xs text-[#d6b365] flex items-start gap-2 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-[#e2c074] shrink-0 mt-0.5" />
              <span>
                Trại chỉ mở <strong>1 lần duy nhất</strong> và sẽ đóng vĩnh viễn ngay khi bạn đóng cửa sổ này hoặc khi Vua đồng minh rời khỏi phạm vi tiền đồn.
              </span>
            </p>

            {shopError && (
              <p className="text-xs font-semibold text-[#f1a3a3] bg-[#2a1315] border border-[#9e2a2b] rounded-lg px-3 py-2">
                {shopError}
              </p>
            )}

            <div className="space-y-2.5">
              {openShopOutpost.shopInventory.map((item) => {
                const canAfford = gameState.gold >= item.price;
                const hasSlots = escortCount < SURVIVAL_MAX_ESCORTS;
                const disabled = item.stock <= 0 || !canAfford || !hasSlots;

                return (
                  <div
                    key={item.type}
                    className="rounded-xl border border-[#2b3440] bg-[#161b23] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SurvivalUnitPortraitSvg type={item.type} className="w-11 h-11 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#f5efe0] truncate">
                          {SURVIVAL_PIECE_NAMES[item.type]}
                        </p>
                        <p className="text-[11px] text-[#aba69a] font-mono-nums">
                          Còn lại: {item.stock} · Giá: {item.price} Vàng
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handlePurchaseUnit(item.type)}
                      className={`min-h-[44px] px-4 rounded-lg text-xs font-bold transition shrink-0 ${
                        disabled
                          ? 'bg-[#20252f] text-[#666e7d] cursor-not-allowed'
                          : 'bg-gradient-to-b from-[#dfc06c] to-[#a98133] hover:brightness-105 text-[#140f06] active:scale-95'
                      }`}
                    >
                      Tuyển ({item.price}g)
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleCloseShop}
              className="w-full min-h-[46px] rounded-lg border border-[#2e7d5b]/65 bg-[#12211a] hover:bg-[#172b22] text-sm font-bold text-[#b8e6cf] transition"
            >
              Đóng Trại Tuyển Quân
            </button>
          </div>
        </div>
      )}

      {(gameState.phase === 'stage_victory' || gameState.phase === 'campaign_complete') && (
        <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto survival-swipe-y overscroll-contain rounded-xl border border-[#c9a24d]/75 bg-gradient-to-b from-[#1a1813] to-[#0f1116] p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.92)] space-y-4 animate-survival-panel">
            <div className="w-16 h-16 rounded-xl bg-[#221d13] border border-[#c9a24d]/60 flex items-center justify-center mx-auto">
              {gameState.phase === 'campaign_complete' ? (
                <Crown className="w-9 h-9 text-[#e2c074]" />
              ) : (
                <Sparkles className="w-9 h-9 text-[#e2c074]" />
              )}
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#c9a24d]">
                {gameState.phase === 'campaign_complete'
                  ? 'Chinh Phục Toàn Chiến Dịch'
                  : `Giải Phóng Vùng ${gameState.stageId}`}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-[#f7f2e7] mt-1">
                {gameState.phase === 'campaign_complete'
                  ? 'CHIẾN THẮNG TỐI THƯỢNG'
                  : 'CHIẾN THẮNG MẶT TRẬN'}
              </h2>
              <p className="text-xs sm:text-sm text-[#ccc6b8] mt-2 leading-relaxed">
                {gameState.lastEventMessage}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-[#8c6b32]/45 bg-[#171510] p-2.5">
                <p className="text-[10px] text-[#c9a24d]">Vàng mang theo</p>
                <p className="font-mono-nums text-base font-bold text-[#f2d68a] mt-0.5">
                  {gameState.gold}g
                </p>
              </div>
              <div className="rounded-lg border border-[#2e7d5b]/50 bg-[#101a16] p-2.5">
                <p className="text-[10px] text-[#63c295]">Quân sống sót</p>
                <p className="font-mono-nums text-base font-bold text-[#b8e6cf] mt-0.5">
                  {allyUnits.length}
                </p>
              </div>
              <div className="rounded-lg border border-[#9e2a2b]/50 bg-[#1a1112] p-2.5">
                <p className="text-[10px] text-[#e57373]">Địch đã hạ</p>
                <p className="font-mono-nums text-base font-bold text-[#f1b6b6] mt-0.5">
                  {gameState.enemiesDefeated}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCompleteStageAndReturnToHub}
              className="w-full min-h-[48px] rounded-xl bg-gradient-to-b from-[#dfc06c] to-[#a98133] hover:brightness-105 text-[#140f06] font-display font-extrabold text-sm sm:text-base transition active:scale-[0.98]"
            >
              {gameState.phase === 'campaign_complete'
                ? 'Hoàn Tất Chiến Dịch'
                : 'Tiếp Tục Sang Vùng Tiếp Theo'}
            </button>
          </div>
        </div>
      )}

      {gameState.phase === 'stage_defeat' && (
        <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto survival-swipe-y overscroll-contain rounded-xl border border-[#9e2a2b]/80 bg-gradient-to-b from-[#201214] to-[#110b0c] p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.92)] space-y-4 animate-survival-panel">
            <div className="w-16 h-16 rounded-xl bg-[#2a1315] border border-[#c45b5c]/60 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-9 h-9 text-[#e57373]" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#e57373]">
                Vùng {gameState.stageId} · {gameState.regionName}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-[#f7f2e7] mt-1">
                MẶT TRẬN THẤT THỦ
              </h2>
              <p className="text-xs sm:text-sm text-[#e0c4c4] mt-2 leading-relaxed">
                {gameState.lastEventMessage ??
                  'Vua đồng minh đã ngã xuống. Đội hình được khôi phục về trạng thái đầu màn này.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleRestartStage}
              className="w-full min-h-[48px] rounded-xl bg-gradient-to-b from-[#b83738] to-[#872223] hover:brightness-110 text-white font-display font-bold text-sm sm:text-base transition active:scale-[0.98]"
            >
              Chơi Lại Màn Này (Khôi phục đầu màn)
            </button>
          </div>
        </div>
      )}

      {isGuideOpen && <SurvivalGuideModal onClose={() => setIsGuideOpen(false)} />}

      {confirmRestartOpen && (
        <ConfirmModal
          title="Chơi lại màn hiện tại?"
          description="Màn chơi sẽ trở về thời điểm bạn mới bước vào vùng này (giữ nguyên lượng Vàng và quân trước khi vào màn, không cày lại màn cũ)."
          confirmLabel="Chơi lại màn"
          onConfirm={handleRestartStage}
          onCancel={() => setConfirmRestartOpen(false)}
        />
      )}
    </div>
  );
};

const SurvivalGuideModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="w-full max-w-lg max-h-[86dvh] overflow-y-auto survival-swipe-y overscroll-contain rounded-xl border border-[#8c6b32]/70 bg-[#12161d] p-5 text-[#ede7da] shadow-2xl space-y-3.5 animate-survival-panel">
      <div className="flex items-center justify-between border-b border-[#272e3a] pb-2.5">
        <h2 className="font-display text-lg font-bold text-[#e2c074] flex items-center gap-2">
          <BookOpen className="w-5 h-5" />
          Cẩm Nang CHESS SURVIVAL
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] rounded-lg border border-[#2c3340] bg-[#181d26] flex items-center justify-center text-[#c9c3b6]"
          aria-label="Đóng cẩm nang"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2.5 text-xs sm:text-sm text-[#d4cec0] leading-relaxed">
        <p>
          <strong className="text-[#e2c074]">1. Tự Tuyển Đội Hình:</strong> Trước khi xuất quân, bạn tự
          chọn mua mọi quân hộ tống (tối đa <strong>8 quân</strong>, Vua miễn phí & không tốn slot) tùy theo
          số Vàng hiện có (Tốt 10g · Mã 25g · Tượng 25g · Xe 35g · Hậu 60g).
        </p>
        <p>
          <strong className="text-[#e2c074]">2. Kéo Thả & Tự Động Hành Quân (Hành Quân Tự Do):</strong> Chạm giữ và <strong>kéo thả trực tiếp quân cờ</strong> đến ô hợp lệ để đi thủ công; kéo vùng trống để di chuyển camera, chụm/mở hai ngón tay để thu phóng. Khi đang <strong>Hành Quân Tự Do</strong>, chạm chọn một quân rồi chạm ô đích ở xa để xem trước lộ trình, xác nhận đi tự động theo đúng luật cờ và có thể bấm <strong>HỦY DI CHUYỂN</strong> bất kỳ lúc nào (tính năng này tắt khi vào Giao Tranh).
          <br />• <strong>Tường & Núi:</strong> Chặn hoàn toàn đường đi và tầm tấn công.
          <br />• <strong>Sông:</strong> Chỉ <strong>Mã</strong> nhảy qua được; quân khác đi qua cầu đá.
          <br />• <strong>Bụi rậm:</strong> Che khuất địch và chặn tầm bắn xuyên qua của Xe, Tượng, Hậu.
        </p>
        <p>
          <strong className="text-[#e2c074]">3. Luật Quân Tốt Riêng:</strong> Tốt đi 1 ô ngang/dọc,
          ăn chéo 1 ô, <strong>không phong cấp</strong> và không quay lại ngay ô vừa đứng ở nước trước.
        </p>
        <p>
          <strong className="text-[#e2c074]">4. Điều Khiển Toàn Quân Khi Giao Tranh:</strong> Trong
          Giao Tranh, mỗi lượt bạn được tự do chọn <strong>BẤT KỲ quân đồng minh nào</strong> để đi 1 nước, sau
          đó địch đi 1 nước.
        </p>
        <p>
          <strong className="text-[#e2c074]">5. Công Đồn Theo Lệnh Vua & Chiếm Tiền Đồn:</strong> Quân hộ tống có thể tiến vào tiền đồn để <strong>trinh sát</strong>, nhưng chỉ được phép tấn công lính thủ đồn sau khi <strong>Vua đồng minh tiến vào Khu Chỉ Huy (vùng vàng)</strong> để phát động tổng công (địch sẽ đáp trả 1 nước ngay khi mở trận). Sau đó hạ Vua địch rồi đưa Vua đồng minh vào <strong>Điểm Chiếm Đóng</strong>. Nếu Vua đồng minh bị chiếu liên tục qua <strong>2 vòng đấu</strong> mà không thoát hiểm, màn chơi thất bại.
        </p>
        <p>
          <strong className="text-[#e2c074]">6. Bản Đồ Nhỏ, Sương Mù & Tách Giao Tranh:</strong> Chạm hoặc kéo trên <strong>Bản Đồ Nhỏ</strong> để di chuyển camera nhanh mà không chọn nhầm quân. <strong>Tự Động Hành Quân</strong> chỉ đi trong vùng đã khám phá; quân tầm xa chỉ tiến tối đa 1 ô vào sương mù mỗi lượt để mở tầm nhìn. Trong Giao Tranh, nếu mọi quân địch đều lùi xa &ge; 8 ô và không đe dọa trực tiếp qua <strong>2 vòng hoàn chỉnh</strong> (ngoài trường hợp thủ thành còn giữ tiền đồn), giao tranh sẽ tự động kết thúc và trở lại Hành Quân Tự Do.
        </p>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[46px] rounded-lg bg-gradient-to-b from-[#dfc06c] to-[#a98133] hover:brightness-105 text-[#140f06] font-bold text-sm transition"
      >
        Đã Hiểu
      </button>
    </div>
  </div>
);


const ConfirmModal: React.FC<{
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ title, description, confirmLabel, onConfirm, onCancel }) => (
  <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="w-full max-w-sm max-h-[85dvh] overflow-y-auto survival-swipe-y overscroll-contain rounded-xl border border-[#9e2a2b]/65 bg-[#151317] p-5 space-y-4 shadow-2xl animate-survival-panel">
      <h3 className="font-display text-lg font-bold text-[#f7f2e7]">{title}</h3>
      <p className="text-xs sm:text-sm text-[#ccc6b8] leading-relaxed">{description}</p>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] rounded-lg border border-[#2c3340] bg-[#1a1f28] hover:bg-[#232935] text-xs sm:text-sm font-semibold text-[#d9d3c7]"
        >
          Hủy
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="min-h-[46px] rounded-lg bg-gradient-to-b from-[#b83738] to-[#872223] hover:brightness-110 text-xs sm:text-sm font-bold text-white"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);
