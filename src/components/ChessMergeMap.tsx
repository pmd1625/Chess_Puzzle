import {
  ArrowLeft,
  ChevronRight,
  Compass,
  Crown,
  Lock,
  Play,
  Sparkles,
  Star,
  Swords,
  Trophy,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getMergeBiomeById,
  MERGE_BIOMES,
  MERGE_LEVELS,
} from '../data/mergeLevels';
import {
  getMergeCompletedCount,
  getMergeTotalStars,
  isMergeLevelUnlocked,
} from '../storage/mergeSaveSystem';
import type { MergeBiomeId, MergeLevelDefinition, MergeSaveData } from '../types/merge';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessMergeMapProps {
  saveData: MergeSaveData;
  onSelectLevel: (level: MergeLevelDefinition) => void;
  onBackToMenu: () => void;
  onSwitchToQuest: () => void;
}

const ROW_HEIGHT = 104;
const BIOME_HEADER_HEIGHT = 128;
const MAP_TOP_PADDING = 36;
const MAP_BOTTOM_PADDING = 96;
const SVG_WIDTH = 400;

interface LevelNodePosition {
  level: MergeLevelDefinition;
  xPercent: number; // 18..82
  svgX: number;
  y: number;
}

export const ChessMergeMap: React.FC<ChessMergeMapProps> = ({
  saveData,
  onSelectLevel,
  onBackToMenu,
  onSwitchToQuest,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const currentNodeRef = useRef<HTMLButtonElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startY: number; scrollTop: number; moved: boolean }>({
    active: false,
    startY: 0,
    scrollTop: 0,
    moved: false,
  });

  const [selectedPreview, setSelectedPreview] = useState<MergeLevelDefinition | null>(null);
  const [activeBiomeId, setActiveBiomeId] = useState<MergeBiomeId>(() => {
    const targetId = saveData.highestUnlockedLevelId || 1;
    const lvl = MERGE_LEVELS.find((l) => l.id === targetId);
    return lvl?.biomeId ?? 'emerald-woods';
  });
  const [failedBanners, setFailedBanners] = useState<Record<string, boolean>>({});

  const totalStars = getMergeTotalStars(saveData);
  const completedCount = getMergeCompletedCount(saveData);
  const currentLevelId = Math.min(
    MERGE_LEVELS.length,
    Math.max(1, saveData.highestUnlockedLevelId || 1)
  );

  // Compute continuous winding Y coordinates top-to-bottom (Level 1 at top -> Level 80 descending, or bottom-to-top?
  // Let's render Level 1 -> Level 80 flowing smoothly downward with biome header banners before each 20-level zone,
  // and auto-scroll smoothly onto the current active level!
  const { nodePositions, biomeHeaders, totalMapHeight, roadSegments } = useMemo(() => {
    const positions: LevelNodePosition[] = [];
    const headers: { biome: (typeof MERGE_BIOMES)[number]; y: number }[] = [];

    let cursorY = MAP_TOP_PADDING;

    for (const biome of MERGE_BIOMES) {
      headers.push({ biome, y: cursorY });
      cursorY += BIOME_HEADER_HEIGHT;

      const levelsInBiome = MERGE_LEVELS.filter((l) => l.biomeId === biome.id);
      levelsInBiome.forEach((level, idxInBiome) => {
        // Smooth serpentine S-curve across 80% of canvas width
        const phase = (level.id - 1) * 0.62;
        const xPercent = 50 + Math.sin(phase) * 28;
        const svgX = (xPercent / 100) * SVG_WIDTH;
        const y = cursorY + idxInBiome * ROW_HEIGHT + ROW_HEIGHT / 2;
        positions.push({ level, xPercent, svgX, y });
      });

      cursorY += levelsInBiome.length * ROW_HEIGHT + 28;
    }

    // Build smooth cubic bezier SVG path segments per biome transition
    const segments: {
      biomeId: MergeBiomeId;
      d: string;
      color: string;
      glow: string;
    }[] = [];

    for (let i = 0; i < positions.length - 1; i++) {
      const a = positions[i];
      const b = positions[i + 1];
      const midY = (a.y + b.y) / 2;
      const d = `M ${a.svgX.toFixed(1)} ${a.y.toFixed(1)} C ${a.svgX.toFixed(1)} ${midY.toFixed(
        1
      )}, ${b.svgX.toFixed(1)} ${midY.toFixed(1)}, ${b.svgX.toFixed(1)} ${b.y.toFixed(1)}`;
      const biome = getMergeBiomeById(a.level.biomeId);
      segments.push({
        biomeId: a.level.biomeId,
        d,
        color: biome.roadColor,
        glow: biome.roadGlow,
      });
    }

    return {
      nodePositions: positions,
      biomeHeaders: headers,
      totalMapHeight: cursorY + MAP_BOTTOM_PADDING,
      roadSegments: segments,
    };
  }, []);

  // Auto-focus camera onto the current unlocked level when opening map
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (currentNodeRef.current) {
        currentNodeRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [currentLevelId]);

  // Track active biome based on scroll position
  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const centerY = el.scrollTop + el.clientHeight * 0.35;
    let current = MERGE_BIOMES[0].id;
    for (const h of biomeHeaders) {
      if (centerY >= h.y) {
        current = h.biome.id;
      }
    }
    setActiveBiomeId(current);
  };

  const jumpToBiome = (biomeId: MergeBiomeId) => {
    const header = biomeHeaders.find((h) => h.biome.id === biomeId);
    if (!header || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTo({
      top: Math.max(0, header.y - 16),
      behavior: 'smooth',
    });
  };

  const activeBiome = getMergeBiomeById(activeBiomeId);

  // Desktop mouse drag-to-scroll support alongside native touch scroll
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startY: e.clientY,
      scrollTop: el.scrollTop,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !scrollContainerRef.current) return;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dy) > 4) dragStateRef.current.moved = true;
    scrollContainerRef.current.scrollTop = dragStateRef.current.scrollTop - dy;
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const handleNodeTap = (level: MergeLevelDefinition) => {
    if (dragStateRef.current.moved) return;
    if (!isMergeLevelUnlocked(saveData, level.id)) return;
    setSelectedPreview(level);
  };

  return (
    <div
      className={`relative h-[100dvh] w-full overflow-hidden flex flex-col bg-gradient-to-b ${activeBiome.bgGradient} text-slate-100 transition-colors duration-500`}
    >
      {/* Top Sticky Adventure Header */}
      <header className="relative z-30 pt-safe px-safe bg-[#071411]/90 backdrop-blur-md border-b border-emerald-700/35 shrink-0">
        <div className="max-w-4xl mx-auto px-3 sm:px-5 h-14 sm:h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToMenu}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-[#10261e] px-3 text-xs sm:text-sm font-medium text-emerald-50 hover:bg-[#17362b] active:scale-[0.98] transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>Menu</span>
          </button>

          <div className="min-w-0 text-center">
            <h1 className="font-display text-sm sm:text-lg font-bold tracking-wide text-amber-100 truncate">
              CHESS MERGE
            </h1>
            <p className="text-[11px] text-emerald-200/80 truncate">{activeBiome.name}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToQuest}
              title="Chuyển sang Chess Quest"
              className="min-h-[44px] hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-[#12261e] px-3 text-xs font-semibold text-amber-200 hover:bg-[#1a352a] transition"
            >
              <Swords className="w-3.5 h-3.5 text-amber-300" />
              <span>Chess Quest</span>
            </button>

            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-[#10241c] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold text-amber-300 font-mono-nums">
              <span className="inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {totalStars}
              </span>
              <span className="text-emerald-500/50">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-100 text-xs">
                <Trophy className="w-3.5 h-3.5 text-emerald-400" />
                {completedCount}/{MERGE_LEVELS.length}
              </span>
            </div>
          </div>
        </div>

        {/* Biome Switcher Strip */}
        <div className="max-w-4xl mx-auto px-3 sm:px-5 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {MERGE_BIOMES.map((biome) => {
            const isCurrent = biome.id === activeBiomeId;
            return (
              <button
                key={biome.id}
                type="button"
                onClick={() => jumpToBiome(biome.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 border ${
                  isCurrent
                    ? 'border-amber-300/70 bg-amber-400/20 text-amber-100 shadow-sm'
                    : 'border-white/10 bg-black/25 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span>{biome.name}</span>
                <span className="text-[10px] opacity-75 font-mono-nums">
                  {biome.levelRange[0]}–{biome.levelRange[1]}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              currentNodeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            className="ml-auto min-h-[36px] px-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30 whitespace-nowrap flex items-center gap-1 shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-emerald-300" />
            <span>Màn {currentLevelId}</span>
          </button>
        </div>
      </header>

      {/* Continuous 2.5D Adventure Trail Canvas */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex-1 overflow-y-auto overflow-x-hidden cursor-grab active:cursor-grabbing select-none"
      >
        <div
          className="relative max-w-2xl mx-auto w-full"
          style={{ height: `${totalMapHeight}px` }}
        >
          {/* Ambient 2.5D Biome Atmospheric Side Columns & Backdrop Zones */}
          {biomeHeaders.map((header, idx) => {
            const nextY = biomeHeaders[idx + 1]?.y ?? totalMapHeight;
            const zoneHeight = nextY - header.y;
            const b = header.biome;
            const failed = failedBanners[b.id];

            return (
              <div
                key={`zone-${b.id}`}
                className="absolute inset-x-0 overflow-hidden pointer-events-none"
                style={{ top: `${header.y}px`, height: `${zoneHeight}px` }}
              >
                {!failed ? (
                  <img
                    src={b.bannerUrl}
                    alt={b.name}
                    referrerPolicy="no-referrer"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={() =>
                      setFailedBanners((prev) => ({ ...prev, [b.id]: true }))
                    }
                    className="w-full h-full object-cover opacity-20 scale-105"
                  />
                ) : (
                  <div className={`w-full h-full bg-gradient-to-b ${b.bgGradient} opacity-75`} />
                )}
                <div
                  className={`absolute inset-0 bg-gradient-to-b ${b.bgGradient} opacity-70`}
                />

                {/* Soft biome separator & 2.5D zone arch banner */}
                <div className="relative z-10 px-4 pt-5 flex justify-center">
                  <div
                    className={`w-full max-w-md rounded-2xl border ${b.cardBorderClass} bg-black/55 backdrop-blur-md px-4 py-3 shadow-[0_14px_30px_rgba(0,0,0,0.45)] flex items-center justify-between gap-3`}
                  >
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
                        Màn {b.levelRange[0]} – {b.levelRange[1]}
                      </p>
                      <h2 className="font-display text-lg font-bold text-white">
                        {b.name}
                      </h2>
                      <p className="text-xs text-slate-300/85">{b.subtitle}</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl border border-white/15 bg-white/5 p-1.5 shrink-0 flex items-center justify-center">
                      <ChessPieceSvg
                        type={
                          b.order === 1
                            ? 'p'
                            : b.order === 2
                            ? 'b'
                            : b.order === 3
                            ? 'r'
                            : 'k'
                        }
                        color="w"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Winding 2.5D Adventure Road SVG Layer */}
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${totalMapHeight}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            aria-hidden="true"
          >
            {/* Outer 3D stone/embankment shadow */}
            {roadSegments.map((seg, idx) => (
              <path
                key={`shadow-${idx}`}
                d={seg.d}
                fill="none"
                stroke="rgba(0,0,0,0.62)"
                strokeWidth="26"
                strokeLinecap="round"
                transform="translate(0, 5)"
              />
            ))}
            {/* Road base stone track */}
            {roadSegments.map((seg, idx) => (
              <path
                key={`track-${idx}`}
                d={seg.d}
                fill="none"
                stroke="#1e293b"
                strokeWidth="19"
                strokeLinecap="round"
              />
            ))}
            {/* Glowing biome path center */}
            {roadSegments.map((seg, idx) => (
              <path
                key={`core-${idx}`}
                d={seg.d}
                fill="none"
                stroke={seg.color}
                strokeOpacity="0.6"
                strokeWidth="7"
                strokeDasharray="10 10"
                strokeLinecap="round"
              />
            ))}
          </svg>

          {/* 2.5D Raised Circular Level Nodes */}
          <div className="relative z-20 w-full h-full">
            {nodePositions.map(({ level, xPercent, y }) => {
              const unlocked = isMergeLevelUnlocked(saveData, level.id);
              const record = saveData.levelRecords[level.id];
              const completed = Boolean(record?.completed);
              const stars = record?.stars ?? 0;
              const isCurrent = level.id === currentLevelId && unlocked;
              const isMilestone = level.id % 10 === 0;

              return (
                <div
                  key={level.id}
                  style={{
                    left: `${xPercent}%`,
                    top: `${y}px`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  {isCurrent && (
                    <div className="mb-1.5 px-2.5 py-0.5 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-extrabold tracking-wide shadow-lg whitespace-nowrap animate-bounce">
                      HIỆN TẠI
                    </div>
                  )}

                  <div className="relative flex items-center justify-center">
                    {isCurrent && (
                      <span
                        className="absolute -inset-2 rounded-full border-2 border-amber-300/80 animate-merge-node-pulse pointer-events-none"
                        aria-hidden="true"
                      />
                    )}

                    <button
                      ref={isCurrent ? currentNodeRef : undefined}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleNodeTap(level)}
                      aria-label={`Màn ${level.id}: ${level.name}`}
                      className={`relative flex flex-col items-center justify-center rounded-full border-2 font-display font-bold transition-transform active:scale-95 ${
                        isMilestone ? 'w-16 h-16 sm:w-[68px] sm:h-[68px]' : 'w-14 h-14 sm:w-16 sm:h-16'
                      } ${
                        isCurrent
                          ? 'border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 text-slate-950 shadow-[0_8px_0_#92400e,0_14px_26px_rgba(245,158,11,0.55)] hover:brightness-105'
                          : completed
                          ? 'border-emerald-200/80 bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 text-slate-950 shadow-[0_7px_0_#065f46,0_12px_20px_rgba(0,0,0,0.45)] hover:brightness-105'
                          : unlocked
                          ? 'border-cyan-200/75 bg-gradient-to-b from-sky-400 to-sky-600 text-slate-950 shadow-[0_7px_0_#075985,0_12px_20px_rgba(0,0,0,0.45)]'
                          : 'border-slate-600/70 bg-gradient-to-b from-slate-700 to-slate-900 text-slate-400 shadow-[0_6px_0_#0f172a,0_10px_18px_rgba(0,0,0,0.5)] cursor-not-allowed opacity-85'
                      }`}
                    >
                      {isMilestone && (
                        <Crown
                          className={`w-3.5 h-3.5 -mb-0.5 ${
                            unlocked ? 'text-slate-900/85' : 'text-slate-400/70'
                          }`}
                        />
                      )}
                      <span className="text-base sm:text-lg font-mono-nums leading-none">
                        {level.id}
                      </span>
                      {!unlocked && (
                        <Lock className="w-3 h-3 mt-0.5 text-slate-400/90" />
                      )}
                    </button>
                  </div>

                  {/* Star Track below completed nodes */}
                  {completed ? (
                    <div className="mt-2 flex items-center gap-0.5 rounded-lg bg-black/65 px-2 py-0.5 border border-white/10">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            s <= stars
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="mt-2 text-[11px] font-medium text-white/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] max-w-[120px] truncate text-center">
                      {level.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Level Preview Bottom Sheet / Modal */}
      {selectedPreview && (() => {
        const previewBiome = getMergeBiomeById(selectedPreview.biomeId);
        const record = saveData.levelRecords[selectedPreview.id];
        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 pt-safe pb-safe"
            role="dialog"
            aria-modal="true"
            aria-labelledby="merge-preview-title"
          >
            <div className="w-full max-w-md rounded-3xl border border-emerald-600/45 bg-[#0c1f18] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-amber-300">
                    {previewBiome.name} · Màn {selectedPreview.id}
                  </p>
                  <h2
                    id="merge-preview-title"
                    className="font-display text-xl font-bold text-white mt-0.5"
                  >
                    {selectedPreview.name}
                  </h2>
                </div>
                {record?.completed && (
                  <div className="flex items-center gap-0.5 rounded-xl bg-black/40 px-2.5 py-1.5 border border-amber-400/25">
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= record.stars
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs text-emerald-200/80">
                  <span>Nhiệm vụ màn chơi</span>
                  <span className="font-mono-nums font-semibold text-amber-200">
                    {selectedPreview.maxMoves} lượt đổi
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {selectedPreview.missions.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center gap-2.5 text-sm text-slate-100"
                    >
                      {m.pieceType ? (
                        <span className="w-6 h-6 rounded-lg bg-emerald-950/90 border border-emerald-700/50 p-0.5 shrink-0">
                          <ChessPieceSvg type={m.pieceType} color="w" />
                        </span>
                      ) : (
                        <span className="w-6 h-6 rounded-lg bg-amber-950/80 border border-amber-600/40 flex items-center justify-center shrink-0">
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        </span>
                      )}
                      <span>{m.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-slate-300/85 px-1">
                <span>
                  Mục tiêu sao:{' '}
                  <span className="font-mono-nums text-amber-200">
                    {selectedPreview.starThresholds[0]} / {selectedPreview.starThresholds[1]} /{' '}
                    {selectedPreview.starThresholds[2]}
                  </span>
                </span>
                {record?.bestScore ? (
                  <span className="font-mono-nums text-emerald-300">
                    Kỷ lục: {record.bestScore.toLocaleString('vi-VN')}
                  </span>
                ) : null}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedPreview(null)}
                  className="min-h-[48px] rounded-xl border border-slate-600/60 bg-slate-800/70 text-sm font-semibold text-slate-200 hover:bg-slate-700/80 transition"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedPreview;
                    setSelectedPreview(null);
                    onSelectLevel(target);
                  }}
                  className="min-h-[48px] rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-display text-sm font-bold shadow-lg hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-1.5"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Chơi Ngay</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
