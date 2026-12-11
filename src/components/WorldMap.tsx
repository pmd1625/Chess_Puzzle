import { ArrowLeft, Award, Check, Compass, Crown, Lock, Moon, Play, Shield, Snowflake, Sparkles, Star, Sun, Swords } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getBossBattleById, getBossBattleForWorld, getBossBattlesForWorld } from '../data/bosses';
import { FROZEN_CASTLE_LEVELS, GREEN_KINGDOM_LEVELS, getLevelsForWorld } from '../data/levels';
import { WORLDS } from '../data/worlds';
import {
  areLevels6To10Completed,
  areLevels11To15Completed,
  areLevels16To20Completed,
  areLevels21To25Completed,
  areLevels26To30Completed,
  areLevels31To35Completed,
  areLevels36To40Completed,
  getTotalStars,
  hasCompletedFrozenCastle,
  hasCompletedGreenKingdom,
  hasDefeatedAuroraEmpress,
  hasDefeatedBlizzardValkyrie,
  hasDefeatedBoss1,
  hasDefeatedBoss2,
  hasDefeatedBoss3,
  hasDefeatedBoss4,
  hasDefeatedCrystalArchmage,
  hasDefeatedFrostSentinel,
  isLevelUnlockedInSave,
} from '../storage/saveSystem';
import type { BossBattleDefinition, PuzzleLevel, SaveData, WorldDefinition, WorldId } from '../types/game';
import { FrostAtmosphere } from './FrostAtmosphere';

interface WorldMapProps {
  saveData: SaveData;
  selectedWorldId: WorldId | null;
  onSelectWorld: (worldId: WorldId | null) => void;
  onBackToMenu: () => void;
  onSelectLevel: (level: PuzzleLevel) => void;
  onStartBossBattle: (worldId: WorldId, bossId?: string) => void;
}

export const WorldMap: React.FC<WorldMapProps> = ({
  saveData,
  selectedWorldId,
  onSelectWorld,
  onBackToMenu,
  onSelectLevel,
  onStartBossBattle,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    lastY: number;
    lastTime: number;
    scrollTop: number;
    velocityY: number;
    moved: boolean;
    suppressNextClick: boolean;
  }>({
    active: false,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    scrollTop: 0,
    velocityY: 0,
    moved: false,
    suppressNextClick: false,
  });
  const momentumRafRef = useRef<number | null>(null);

  const totalStars = getTotalStars(saveData);

  const activeWorld = selectedWorldId
    ? WORLDS.find((w) => w.id === selectedWorldId) ?? null
    : null;

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const isFrozenCastleActive = activeWorld?.id === 'frozen-castle';

  const stopMomentum = () => {
    if (momentumRafRef.current !== null) {
      window.cancelAnimationFrame(momentumRafRef.current);
      momentumRafRef.current = null;
    }
  };

  useEffect(() => {
    stopMomentum();
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    return () => stopMomentum();
  }, [selectedWorldId]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (e.button !== 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    stopMomentum();
    const now = performance.now();
    dragStateRef.current = {
      active: true,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      scrollTop: el.scrollTop,
      velocityY: 0,
      moved: false,
      suppressNextClick: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const el = scrollContainerRef.current;
    if (!state.active || !el) return;

    const totalDy = e.clientY - state.startY;
    if (Math.abs(totalDy) > 6) {
      state.moved = true;
      state.suppressNextClick = true;
    }

    if (state.moved) {
      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      const stepDy = e.clientY - state.lastY;
      // Instant velocity in px/ms
      state.velocityY = stepDy / dt;
      state.lastY = e.clientY;
      state.lastTime = now;
      el.scrollTop = state.scrollTop - totalDy;
    }
  };

  const handlePointerEnd = () => {
    const state = dragStateRef.current;
    if (!state.active) return;
    state.active = false;

    const el = scrollContainerRef.current;
    if (state.moved && el && Math.abs(state.velocityY) > 0.08) {
      let velocityPxPerFrame = state.velocityY * 16;
      const step = () => {
        if (!scrollContainerRef.current) return;
        scrollContainerRef.current.scrollTop -= velocityPxPerFrame;
        velocityPxPerFrame *= 0.92;
        if (Math.abs(velocityPxPerFrame) >= 0.4) {
          momentumRafRef.current = window.requestAnimationFrame(step);
        } else {
          momentumRafRef.current = null;
        }
      };
      momentumRafRef.current = window.requestAnimationFrame(step);
    }

    if (state.suppressNextClick) {
      window.setTimeout(() => {
        dragStateRef.current.suppressNextClick = false;
      }, 60);
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.suppressNextClick) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.suppressNextClick = false;
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onClickCapture={handleClickCapture}
      className={`relative h-[100dvh] w-full overflow-y-auto overflow-x-hidden chess-quest-swipe-scroll overscroll-y-contain cursor-grab active:cursor-grabbing select-none text-slate-100 flex flex-col ${
        isFrozenCastleActive
          ? 'bg-gradient-to-b from-[#071829] via-[#05101c] to-[#030811]'
          : 'bg-[#091511]'
      }`}
    >
      {isFrozenCastleActive && (
        <FrostAtmosphere variant="map" animationsEnabled={saveData.settings.animationsEnabled} />
      )}

      {/* Top Navigation Bar */}
      <header
        className={`sticky top-0 z-30 pt-safe px-safe backdrop-blur-md border-b ${
          isFrozenCastleActive
            ? 'bg-[#061320]/90 border-sky-700/45'
            : 'bg-[#091511]/92 border-emerald-800/40'
        }`}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (activeWorld ? onSelectWorld(null) : onBackToMenu())}
            className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3 sm:px-3.5 text-xs sm:text-sm font-medium active:scale-[0.98] transition whitespace-nowrap shrink-0 ${
              isFrozenCastleActive
                ? 'border-sky-600/45 bg-[#0d2438] text-sky-50 hover:bg-[#13324d]'
                : 'border-emerald-700/45 bg-[#12261e] text-emerald-50 hover:bg-[#193329]'
            }`}
          >
            <ArrowLeft className={`w-4 h-4 ${isFrozenCastleActive ? 'text-cyan-300' : 'text-amber-300'}`} />
            <span>{activeWorld ? 'World Map' : 'Menu'}</span>
          </button>

          <h1
            className={`font-display text-sm sm:text-lg font-bold tracking-wide truncate ${
              isFrozenCastleActive ? 'text-sky-100' : 'text-amber-100'
            }`}
          >
            {activeWorld ? activeWorld.name : 'World Map'}
          </h1>

          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold text-amber-300 font-mono-nums whitespace-nowrap shrink-0 ${
              isFrozenCastleActive
                ? 'border-cyan-400/35 bg-[#0d2438]'
                : 'border-amber-400/25 bg-[#12261e]'
            }`}
          >
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            <span>{totalStars}</span>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 px-safe py-5 sm:py-8 pb-safe pb-12">
        {!activeWorld ? (
          /* World Map Screen: Five Kingdoms */
          <section aria-label="Kingdom Realms" className="space-y-4 sm:space-y-6">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
                Choose a Kingdom
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100/75 mt-1">
                Select an unlocked realm to view its stages and tactical challenges.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {WORLDS.map((world) => {
                const isFrozenWorld = world.id === 'frozen-castle';
                const isUnlocked =
                  world.isImplemented &&
                  totalStars >= world.requiredStarsToUnlock &&
                  saveData.unlockedWorldIds.includes(world.id);

                const playableInWorld = world.isImplemented
                  ? getLevelsForWorld(world.id).filter((l) => !l.isDevelopmentPlaceholder)
                  : [];
                const worldBosses = world.isImplemented ? getBossBattlesForWorld(world.id) : [];
                const earnedStarsInWorld = world.isImplemented
                  ? playableInWorld.reduce(
                      (sum, lvl) => sum + (saveData.levelRecords[lvl.id]?.stars ?? 0),
                      0
                    ) +
                    worldBosses.reduce(
                      (sum, b) => sum + (saveData.bossRecords?.[b.id]?.bestStars ?? 0),
                      0
                    )
                  : 0;
                const maxStarsInWorld = playableInWorld.length * 3 + worldBosses.length * 3;
                const completedInWorld = world.isImplemented
                  ? playableInWorld.filter((l) => saveData.levelRecords[l.id]?.completed).length
                  : 0;

                const isWorldCompleted =
                  (world.id === 'green-kingdom' && hasCompletedGreenKingdom(saveData)) ||
                  (world.id === 'frozen-castle' && hasCompletedFrozenCastle(saveData));

                return (
                  <button
                    key={world.id}
                    type="button"
                    onClick={() => onSelectWorld(world.id)}
                    className={`group text-left rounded-2xl border overflow-hidden transition flex flex-col active:scale-[0.99] ${
                      isUnlocked
                        ? isFrozenWorld
                          ? 'border-cyan-400/55 bg-[#0b2033] shadow-[0_12px_28px_rgba(6,182,212,0.18)] hover:border-cyan-300'
                          : 'border-amber-400/50 bg-[#10241c] shadow-[0_12px_28px_rgba(0,0,0,0.45)] hover:border-amber-300'
                        : 'border-emerald-800/40 bg-[#0d1c16] hover:border-emerald-600/60'
                    }`}
                  >
                    <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-[#0a1410]">
                      {world.bannerUrl && !failedImages[world.id] ? (
                        <img
                          src={world.bannerUrl}
                          alt={world.name}
                          referrerPolicy="no-referrer"
                          loading={world.order <= 2 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={() => markImageFailed(world.id)}
                          className={`w-full h-full object-cover transition duration-300 ${
                            isUnlocked
                              ? 'group-hover:scale-105'
                              : 'grayscale-[60%] brightness-75 opacity-75'
                          }`}
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-amber-900/40 via-slate-900 to-emerald-950 flex items-center justify-center">
                          <Crown className="w-12 h-12 text-amber-400/70" />
                        </div>
                      )}

                      <div
                        className={`absolute inset-0 bg-gradient-to-t ${
                          isFrozenWorld && isUnlocked ? 'from-[#0b2033]' : 'from-[#0d1c16]'
                        } via-black/20 to-transparent`}
                      />

                      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold tracking-wide drop-shadow ${
                            isFrozenWorld ? 'text-cyan-200' : 'text-amber-200'
                          }`}
                        >
                          World {world.order} · Levels {world.levelRange[0]}–{world.levelRange[1]}
                          {isWorldCompleted ? ' · Completed' : ''}
                        </span>
                        {!isUnlocked && (
                          <span className="w-7 h-7 rounded-lg bg-black/55 border border-emerald-700/40 flex items-center justify-center text-amber-200">
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>

                      <div className="absolute bottom-2.5 left-3 right-3">
                        <h3 className="font-display text-lg sm:text-xl font-bold text-white drop-shadow">
                          {world.name}
                        </h3>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <p
                          className={`text-xs font-medium ${
                            isFrozenWorld && isUnlocked ? 'text-sky-100/85' : 'text-emerald-100/85'
                          }`}
                        >
                          {world.subtitle}
                        </p>
                        <p
                          className={`text-xs ${
                            isFrozenWorld && isUnlocked ? 'text-sky-200/65' : 'text-emerald-200/65'
                          }`}
                        >
                          Boss:{' '}
                          <span className={isFrozenWorld ? 'text-cyan-100 font-medium' : 'text-amber-100 font-medium'}>
                            {world.bossName}
                          </span>
                        </p>
                      </div>

                      <div
                        className={`pt-2.5 border-t flex items-center justify-between text-xs font-medium ${
                          isFrozenWorld && isUnlocked ? 'border-sky-800/50' : 'border-emerald-800/40'
                        }`}
                      >
                        {isUnlocked ? (
                          <>
                            <span
                              className={`font-mono-nums ${
                                isFrozenWorld ? 'text-cyan-300' : 'text-emerald-300'
                              }`}
                            >
                              {completedInWorld}/{playableInWorld.length} Cleared · {earnedStarsInWorld}/
                              {maxStarsInWorld} Stars
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 ${
                                isFrozenWorld ? 'text-cyan-200' : 'text-amber-300'
                              }`}
                            >
                              {isWorldCompleted ? (
                                <>
                                  <Crown
                                    className={`w-3.5 h-3.5 ${
                                      isFrozenWorld ? 'text-cyan-300' : 'text-amber-300'
                                    }`}
                                  />
                                  Completed
                                </>
                              ) : (
                                <>
                                  <Play
                                    className={`w-3.5 h-3.5 ${
                                      isFrozenWorld
                                        ? 'fill-cyan-300 text-cyan-300'
                                        : 'fill-amber-300'
                                    }`}
                                  />
                                  Enter
                                </>
                              )}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-amber-200/80 font-mono-nums">
                              {isFrozenWorld
                                ? 'Defeat Boss 4 (Green Kingdom)'
                                : `Requires ${world.requiredStarsToUnlock} Stars`}
                            </span>
                            <span className="text-emerald-200/60">Preview</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : activeWorld.id === 'green-kingdom' ? (
          /* Selected Kingdom Screen: Stages inside Green Kingdom */
          <GreenKingdomView
            world={activeWorld}
            saveData={saveData}
            failedImages={failedImages}
            onImageError={markImageFailed}
            onSelectLevel={onSelectLevel}
            onStartBossBattle={onStartBossBattle}
          />
        ) : activeWorld.id === 'frozen-castle' ? (
          /* Selected Kingdom Screen: World 2 Fantasy 2.5D Frozen Castle (full map + locked stages until Boss 4 defeated) */
          <FrozenCastleView
            world={activeWorld}
            saveData={saveData}
            isWorldUnlocked={
              saveData.unlockedWorldIds.includes('frozen-castle') &&
              hasCompletedGreenKingdom(saveData)
            }
            failedImages={failedImages}
            onImageError={markImageFailed}
            onSelectLevel={onSelectLevel}
            onStartBossBattle={onStartBossBattle}
            onGoToGreenKingdom={() => onSelectWorld('green-kingdom')}
          />
        ) : (
          /* Selected Locked Kingdom Preview */
          <LockedWorldPreview
            world={activeWorld}
            totalStars={totalStars}
            gateUnsealed={saveData.unlockedWorldIds.includes(activeWorld.id)}
            failedImages={failedImages}
            onImageError={markImageFailed}
            onReturnToWorldMap={() => onSelectWorld(null)}
          />
        )}
      </main>
    </div>
  );
};

interface GreenKingdomViewProps {
  world: WorldDefinition;
  saveData: SaveData;
  failedImages: Record<string, boolean>;
  onImageError: (key: string) => void;
  onSelectLevel: (level: PuzzleLevel) => void;
  onStartBossBattle: (worldId: WorldId, bossId?: string) => void;
}

const GreenKingdomView: React.FC<GreenKingdomViewProps> = ({
  world,
  saveData,
  failedImages,
  onImageError,
  onSelectLevel,
  onStartBossBattle,
}) => {
  const playableLevels = GREEN_KINGDOM_LEVELS.filter((l) => !l.isDevelopmentPlaceholder);
  const bossDef = getBossBattleForWorld(world.id);
  const bossRecord = bossDef ? saveData.bossRecords?.[bossDef.id] : undefined;
  const bossDefeated = hasDefeatedBoss1(saveData);

  const boss2Def = getBossBattleById('boss-ice-queen');
  const boss2Record = boss2Def ? saveData.bossRecords?.[boss2Def.id] : undefined;
  const boss2Defeated = hasDefeatedBoss2(saveData);
  const boss2Available = bossDefeated && areLevels6To10Completed(saveData);

  const boss3Def = getBossBattleById('boss-sand-king');
  const boss3Record = boss3Def ? saveData.bossRecords?.[boss3Def.id] : undefined;
  const boss3Defeated = hasDefeatedBoss3(saveData);
  const boss3Available = boss2Defeated && areLevels11To15Completed(saveData);

  const boss4Def = getBossBattleById('boss-shadow-sovereign');
  const boss4Record = boss4Def ? saveData.bossRecords?.[boss4Def.id] : undefined;
  const boss4Defeated = hasDefeatedBoss4(saveData);
  const boss4Available = boss3Defeated && areLevels16To20Completed(saveData);

  const kingdomCompleted = hasCompletedGreenKingdom(saveData);

  const stages1To5 = GREEN_KINGDOM_LEVELS.filter((l) => l.id >= 1 && l.id <= 5);
  const stages6To10 = GREEN_KINGDOM_LEVELS.filter((l) => l.id >= 6 && l.id <= 10);
  const stages11To15 = GREEN_KINGDOM_LEVELS.filter((l) => l.id >= 11 && l.id <= 15);
  const stages16To20 = GREEN_KINGDOM_LEVELS.filter((l) => l.id >= 16 && l.id <= 20);

  const allWorldBosses = [bossDef, boss2Def, boss3Def, boss4Def].filter(
    (b): b is BossBattleDefinition => Boolean(b)
  );

  const earnedInGreen =
    GREEN_KINGDOM_LEVELS.reduce(
      (sum, lvl) => sum + (saveData.levelRecords[lvl.id]?.stars ?? 0),
      0
    ) +
    (bossRecord?.bestStars ?? 0) +
    (boss2Record?.bestStars ?? 0) +
    (boss3Record?.bestStars ?? 0) +
    (boss4Record?.bestStars ?? 0);

  const maxPlayableStars = playableLevels.length * 3 + allWorldBosses.length * 3;
  const completedCount =
    playableLevels.filter((l) => saveData.levelRecords[l.id]?.completed).length +
    (bossDefeated ? 1 : 0) +
    (boss2Defeated ? 1 : 0) +
    (boss3Defeated ? 1 : 0) +
    (boss4Defeated ? 1 : 0);

  const chapters: Array<{
    zoneOrder: number;
    title: string;
    trailLabel: string;
    levels: PuzzleLevel[];
    boss: BossBattleDefinition | undefined;
    bossIndex: number;
    bossTheme: 'forest' | 'frost' | 'sand' | 'obsidian';
    bossAvailable: boolean;
    bossDefeated: boolean;
    bossStars: number;
    chapterUnlocked: boolean;
    unlockNote: string;
  }> = [
    {
      zoneOrder: 1,
      title: 'Emerald Gatehouse',
      trailLabel: 'Woodland Approach → Forest Guardian',
      levels: stages1To5,
      boss: bossDef,
      bossIndex: 1,
      bossTheme: 'forest',
      bossAvailable: true,
      bossDefeated: bossDefeated,
      bossStars: bossRecord?.bestStars ?? 0,
      chapterUnlocked: true,
      unlockNote: 'Defeat Forest Guardian to unseal Levels 6–10',
    },
    {
      zoneOrder: 2,
      title: 'Frostveil Glade',
      trailLabel: 'Mossy Crossing → Ice Queen',
      levels: stages6To10,
      boss: boss2Def,
      bossIndex: 2,
      bossTheme: 'frost',
      bossAvailable: boss2Available,
      bossDefeated: boss2Defeated,
      bossStars: boss2Record?.bestStars ?? 0,
      chapterUnlocked: bossDefeated,
      unlockNote: bossDefeated
        ? 'Clear Levels 6–10 to awaken Ice Queen'
        : 'Defeat Boss 1 (Forest Guardian) to unseal',
    },
    {
      zoneOrder: 3,
      title: 'Sunlit Ruin Path',
      trailLabel: 'Golden Clearing → Sand King',
      levels: stages11To15,
      boss: boss3Def,
      bossIndex: 3,
      bossTheme: 'sand',
      bossAvailable: boss3Available,
      bossDefeated: boss3Defeated,
      bossStars: boss3Record?.bestStars ?? 0,
      chapterUnlocked: boss2Defeated,
      unlockNote: boss2Defeated
        ? 'Clear Levels 11–15 to awaken Sand King'
        : 'Defeat Boss 2 (Ice Queen) to unseal',
    },
    {
      zoneOrder: 4,
      title: 'Twilight Citadel',
      trailLabel: 'Ancient Keep → Shadow Sovereign',
      levels: stages16To20,
      boss: boss4Def,
      bossIndex: 4,
      bossTheme: 'obsidian',
      bossAvailable: boss4Available,
      bossDefeated: boss4Defeated,
      bossStars: boss4Record?.bestStars ?? 0,
      chapterUnlocked: boss3Defeated,
      unlockNote: boss3Defeated
        ? 'Clear Levels 16–20 to face Shadow Sovereign'
        : 'Defeat Boss 3 (Sand King) to unseal',
    },
  ];

  const renderLevelCard = (level: PuzzleLevel) => {
    const record = saveData.levelRecords[level.id];
    const isPlaceholder = Boolean(level.isDevelopmentPlaceholder);
    const isUnlocked = !isPlaceholder && isLevelUnlockedInSave(saveData, level.id);
    const isCompleted = Boolean(record?.completed);
    const stars = record?.stars ?? 0;

    return (
      <div key={level.id} className="relative">
        {isUnlocked ? (
          <button
            type="button"
            onClick={() => onSelectLevel(level)}
            className={`group w-full h-full text-left rounded-2xl border border-b-4 p-3.5 sm:p-4 transition duration-200 flex flex-col justify-between min-h-[132px] active:translate-y-0.5 ${
              isCompleted
                ? 'border-emerald-500/50 border-b-[#081a13] bg-gradient-to-b from-[#153427] via-[#11281f] to-[#0b1b14] hover:-translate-y-0.5 hover:border-amber-400/70 shadow-[0_10px_22px_rgba(6,78,59,0.35)]'
                : 'border-amber-400/70 border-b-[#3b2908] bg-gradient-to-b from-[#1a3c2e] via-[#122a20] to-[#0c1c15] hover:-translate-y-0.5 hover:border-amber-300 shadow-[0_12px_26px_rgba(245,158,11,0.16)]'
            }`}
          >
            {/* Top emerald/gold rim glint */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-200/60 to-transparent"
            />

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-nums text-xs font-bold text-amber-300">
                Level {level.id}
              </span>
              {isCompleted ? (
                <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-emerald-300">
                  <Check className="w-3.5 h-3.5" />
                </span>
              ) : (
                <span className="w-6 h-6 rounded-lg bg-amber-400/20 border border-amber-400/55 flex items-center justify-center text-amber-300">
                  <Play className="w-3 h-3 fill-amber-300" />
                </span>
              )}
            </div>

            <div className="my-2">
              <div className="font-display text-sm sm:text-[15px] font-bold text-white leading-snug">
                {level.name}
              </div>
              <div className="text-[11px] text-emerald-200/80 mt-1">{level.objectiveLabel}</div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1" aria-label={`${stars} of 3 stars earned`}>
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      n <= stars ? 'fill-amber-400 text-amber-400' : 'text-emerald-900'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono-nums text-[10px] text-emerald-300/70">
                {level.orderInWorld}/20
              </span>
            </div>
          </button>
        ) : (
          <div
            aria-label={`Level ${level.id}: ${level.name}, Locked`}
            className="w-full h-full rounded-2xl border border-emerald-900/50 border-b-4 border-b-[#05100c] bg-[#0b1813]/85 p-3.5 sm:p-4 flex flex-col justify-between min-h-[132px] opacity-75"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-nums text-xs font-semibold text-emerald-300/50">
                Level {level.id}
              </span>
              <Lock className="w-3.5 h-3.5 text-emerald-300/45" />
            </div>

            <div className="my-2">
              <div className="font-display text-sm font-semibold text-emerald-100/70 leading-snug">
                {level.name}
              </div>
              <div className="text-[11px] text-emerald-200/50 mt-1">{level.objectiveLabel}</div>
            </div>

            <div className="text-[11px] text-emerald-300/55">
              {level.id >= 16 && !boss3Defeated
                ? 'Defeat Boss 3 to unlock'
                : level.id >= 11 && level.id <= 15 && !boss2Defeated
                ? 'Defeat Boss 2 to unlock'
                : level.id >= 6 && level.id <= 10 && !bossDefeated
                ? 'Defeat Boss 1 to unlock'
                : 'Clear previous stage'}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Green Kingdom Levels" className="space-y-6">
      {/* Realm Hero Card */}
      <div className="relative rounded-3xl border border-emerald-600/40 border-b-4 border-b-[#071811] bg-gradient-to-b from-[#122920] to-[#0b1a14] overflow-hidden shadow-xl grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="relative lg:col-span-6 min-h-[180px] sm:min-h-[220px] bg-[#0a1410]">
          {world.bannerUrl && !failedImages['green-hero'] ? (
            <img
              src={world.bannerUrl}
              alt="Green Kingdom Forest Map"
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onError={() => onImageError('green-hero')}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-emerald-900 to-slate-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b1a14] via-transparent to-black/20 lg:bg-gradient-to-r lg:from-transparent lg:to-[#10221b]" />
        </div>

        <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-center gap-3.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-300 font-medium">
            <Compass className="w-3.5 h-3.5" />
            <span>World 1 · Woodland Citadel</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              {completedCount}/{playableLevels.length + allWorldBosses.length} Cleared
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-mono-nums">
              {earnedInGreen}/{maxPlayableStars} Stars
            </span>
            {kingdomCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-200 font-semibold inline-flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  Kingdom Completed
                </span>
              </>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-100 drop-shadow">
            {world.name}
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
            {world.description}
          </p>

          <div className="pt-2 border-t border-emerald-800/50 text-xs text-emerald-200/85">
            {kingdomCompleted
              ? 'Green Kingdom Completed · All 20 Stages & 4 Bosses Conquered!'
              : boss4Available
              ? 'Shadow Sovereign awakened! Defeat Boss 4 to unlock Frozen Castle'
              : boss3Defeated
              ? 'Twilight Citadel Open · Clear Levels 16–20 to face Boss 4'
              : boss3Available
              ? 'Sand King awakened! Defeat Boss 3 to unseal Level 16'
              : boss2Defeated
              ? 'Sunlit Ruin Path Open · Clear Levels 11–15 to challenge Boss 3'
              : boss2Available
              ? 'Ice Queen awakened! Defeat Boss 2 to unseal Level 11'
              : bossDefeated
              ? 'Frostveil Glade Open · Clear Levels 6–10 to challenge Boss 2'
              : 'Clear Stages 1–5 and defeat Forest Guardian to unseal the next chapter'}
          </div>
        </div>
      </div>

      {/* 4 Tiered Green Kingdom Chapters (matching Frozen Castle layout) */}
      <div className="space-y-5">
        {chapters.map((chapter) => {
          const boss = chapter.boss;
          const portraitKey = `green-boss-${boss?.id ?? chapter.zoneOrder}`;
          const bossInteractive = chapter.bossAvailable || chapter.bossDefeated;

          const activeBossCardClass =
            chapter.bossTheme === 'frost'
              ? chapter.bossDefeated
                ? 'border-sky-400/65 border-b-[#08263b] bg-gradient-to-b from-[#133147] to-[#0b1c2a] hover:-translate-y-0.5 hover:border-cyan-200'
                : 'border-cyan-300/80 border-b-[#0a2f47] bg-gradient-to-b from-[#163652] via-[#10263b] to-[#0a1624] hover:-translate-y-0.5 shadow-[0_12px_28px_rgba(56,189,248,0.22)]'
              : chapter.bossTheme === 'sand'
              ? chapter.bossDefeated
                ? 'border-amber-400/65 border-b-[#2b1a06] bg-gradient-to-b from-[#3d280f] to-[#1e1307] hover:-translate-y-0.5 hover:border-amber-200'
                : 'border-amber-300/80 border-b-[#3b2207] bg-gradient-to-b from-[#4a3011] via-[#311f0b] to-[#1a1005] hover:-translate-y-0.5 shadow-[0_12px_28px_rgba(245,158,11,0.22)]'
              : chapter.bossTheme === 'obsidian'
              ? chapter.bossDefeated
                ? 'border-purple-400/65 border-b-[#190b2e] bg-gradient-to-b from-[#2b1747] to-[#130a21] hover:-translate-y-0.5 hover:border-purple-200'
                : 'border-purple-300/80 border-b-[#220d3d] bg-gradient-to-b from-[#351b59] via-[#22113a] to-[#11081e] hover:-translate-y-0.5 shadow-[0_12px_28px_rgba(168,85,247,0.26)]'
              : chapter.bossDefeated
              ? 'border-emerald-400/65 border-b-[#072419] bg-gradient-to-b from-[#153528] to-[#0f221a] hover:-translate-y-0.5 hover:border-amber-300'
              : 'border-amber-400/80 border-b-[#382707] bg-gradient-to-b from-[#2a2413] via-[#18291e] to-[#0f1f18] hover:-translate-y-0.5 shadow-[0_12px_28px_rgba(245,158,11,0.2)]';

          const bossLabelColor =
            chapter.bossTheme === 'frost'
              ? 'text-sky-300'
              : chapter.bossTheme === 'obsidian'
              ? 'text-purple-300'
              : 'text-amber-300';

          const bossSubColor =
            chapter.bossTheme === 'frost'
              ? 'text-sky-200/85'
              : chapter.bossTheme === 'obsidian'
              ? 'text-purple-200/85'
              : 'text-amber-200/85';

          const bossStarEmptyColor =
            chapter.bossTheme === 'frost'
              ? 'text-sky-900'
              : chapter.bossTheme === 'sand'
              ? 'text-amber-950'
              : chapter.bossTheme === 'obsidian'
              ? 'text-purple-950'
              : 'text-emerald-900';

          return (
            <div
              key={chapter.zoneOrder}
              className={`relative rounded-3xl border border-b-4 p-4 sm:p-5 transition ${
                chapter.chapterUnlocked
                  ? 'border-emerald-600/35 border-b-[#071a12] bg-gradient-to-b from-[#10251d]/95 via-[#0c1d16]/95 to-[#08130e]/95 shadow-[0_14px_34px_rgba(4,47,36,0.22)]'
                  : 'border-emerald-900/45 border-b-[#05100c] bg-[#091510]/85 opacity-85'
              }`}
            >
              {/* Chapter Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-emerald-800/45">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center font-mono-nums text-xs font-bold ${
                      chapter.chapterUnlocked
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                        : 'border-emerald-800/50 bg-[#0b1813] text-emerald-400/60'
                    }`}
                  >
                    {chapter.zoneOrder}
                  </span>
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                      {chapter.title}
                    </h3>
                    <p className="text-[11px] text-emerald-200/75">{chapter.trailLabel}</p>
                  </div>
                </div>

                <span className="text-[11px] font-medium text-emerald-200/75">
                  {chapter.bossDefeated ? 'Boss Vanquished' : chapter.unlockNote}
                </span>
              </div>

              {/* 5 Stage Pedestals + Boss Node */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5 items-stretch">
                {chapter.levels.map(renderLevelCard)}

                {boss && (
                  <div className="relative col-span-2 sm:col-span-1">
                    {bossInteractive ? (
                      <button
                        type="button"
                        onClick={() =>
                          chapter.bossIndex === 1
                            ? onStartBossBattle(world.id)
                            : onStartBossBattle(world.id, boss.id)
                        }
                        className={`group w-full h-full text-left rounded-2xl border border-b-4 p-3.5 transition duration-200 flex flex-col justify-between min-h-[132px] active:translate-y-0.5 ${activeBossCardClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-mono-nums text-[11px] font-bold ${bossLabelColor}`}>
                            Boss {chapter.bossIndex}
                          </span>
                          {chapter.bossDefeated ? (
                            <span
                              className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                                chapter.bossTheme === 'frost'
                                  ? 'bg-sky-400/20 border-sky-300/50 text-sky-200'
                                  : chapter.bossTheme === 'sand'
                                  ? 'bg-amber-400/20 border-amber-300/50 text-amber-200'
                                  : chapter.bossTheme === 'obsidian'
                                  ? 'bg-purple-400/20 border-purple-300/50 text-purple-200'
                                  : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                              }`}
                            >
                              <Award className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <span
                              className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                                chapter.bossTheme === 'frost'
                                  ? 'bg-cyan-400/20 border-cyan-300/55 text-cyan-200'
                                  : chapter.bossTheme === 'sand'
                                  ? 'bg-amber-400/20 border-amber-300/55 text-amber-200'
                                  : chapter.bossTheme === 'obsidian'
                                  ? 'bg-purple-400/20 border-purple-300/55 text-purple-200'
                                  : 'bg-amber-400/20 border-amber-400/55 text-amber-300'
                              }`}
                            >
                              {chapter.bossTheme === 'frost' ? (
                                <Snowflake className="w-3.5 h-3.5" />
                              ) : chapter.bossTheme === 'sand' ? (
                                <Sun className="w-3.5 h-3.5" />
                              ) : chapter.bossTheme === 'obsidian' ? (
                                <Moon className="w-3.5 h-3.5" />
                              ) : (
                                <Swords className="w-3.5 h-3.5" />
                              )}
                            </span>
                          )}
                        </div>

                        <div className="my-2 flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl overflow-hidden border border-white/20 bg-[#09130e] shrink-0">
                            {boss.bossPortraitUrl && !failedImages[portraitKey] ? (
                              <img
                                src={boss.bossPortraitUrl}
                                alt={boss.bossName}
                                referrerPolicy="no-referrer"
                                onError={() => onImageError(portraitKey)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className={`w-full h-full flex items-center justify-center ${bossLabelColor}`}>
                                <Swords className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-bold text-white leading-tight truncate">
                              {boss.bossName}
                            </div>
                            <div className={`text-[10px] mt-0.5 ${bossSubColor}`}>
                              5 Puzzles · 90s
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 pt-1"
                          aria-label={`${chapter.bossStars} of 3 stars earned`}
                        >
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              className={`w-4 h-4 ${
                                n <= chapter.bossStars
                                  ? 'fill-amber-400 text-amber-400'
                                  : bossStarEmptyColor
                              }`}
                            />
                          ))}
                        </div>
                      </button>
                    ) : (
                      <div
                        aria-label={`Boss ${chapter.bossIndex}: ${boss.bossName}, Sealed`}
                        className="w-full h-full rounded-2xl border border-emerald-900/55 border-b-4 border-b-[#05100c] bg-[#0a1611]/90 p-3.5 flex flex-col justify-between min-h-[132px] opacity-80"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-nums text-[11px] font-semibold text-emerald-300/55">
                            Boss {chapter.bossIndex}
                          </span>
                          <Lock className="w-3.5 h-3.5 text-emerald-300/45" />
                        </div>

                        <div className="my-2 flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl overflow-hidden border border-emerald-800/40 bg-[#07110d] shrink-0">
                            {boss.bossPortraitUrl && !failedImages[portraitKey] ? (
                              <img
                                src={boss.bossPortraitUrl}
                                alt={boss.bossName}
                                referrerPolicy="no-referrer"
                                onError={() => onImageError(portraitKey)}
                                className="w-full h-full object-cover grayscale opacity-55"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-emerald-400/50">
                                <Swords className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-semibold text-emerald-100/75 leading-tight truncate">
                              {boss.bossName}
                            </div>
                            <div className="text-[10px] text-emerald-300/55 mt-0.5">
                              {chapter.bossIndex === 4 ? 'Final Boss' : '90s Trial'}
                            </div>
                          </div>
                        </div>

                        <div className="text-[10px] text-amber-200/65 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {chapter.chapterUnlocked
                              ? `Clear Lv ${chapter.levels[0]?.id}–${chapter.levels[4]?.id}`
                              : `Beat Boss ${chapter.bossIndex - 1}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface FrozenCastleViewProps {
  world: WorldDefinition;
  saveData: SaveData;
  isWorldUnlocked: boolean;
  failedImages: Record<string, boolean>;
  onImageError: (key: string) => void;
  onSelectLevel: (level: PuzzleLevel) => void;
  onStartBossBattle: (worldId: WorldId, bossId?: string) => void;
  onGoToGreenKingdom: () => void;
}

const FrozenCastleView: React.FC<FrozenCastleViewProps> = ({
  world,
  saveData,
  isWorldUnlocked,
  failedImages,
  onImageError,
  onSelectLevel,
  onStartBossBattle,
  onGoToGreenKingdom,
}) => {
  const playableLevels = FROZEN_CASTLE_LEVELS.filter((l) => !l.isDevelopmentPlaceholder);

  const boss1Def = getBossBattleById('boss-frost-sentinel');
  const boss1Record = boss1Def ? saveData.bossRecords?.[boss1Def.id] : undefined;
  const boss1Defeated = isWorldUnlocked && hasDefeatedFrostSentinel(saveData);
  const boss1Available = isWorldUnlocked && areLevels21To25Completed(saveData);

  const boss2Def = getBossBattleById('boss-crystal-archmage');
  const boss2Record = boss2Def ? saveData.bossRecords?.[boss2Def.id] : undefined;
  const boss2Defeated = isWorldUnlocked && hasDefeatedCrystalArchmage(saveData);
  const boss2Available = isWorldUnlocked && boss1Defeated && areLevels26To30Completed(saveData);

  const boss3Def = getBossBattleById('boss-blizzard-valkyrie');
  const boss3Record = boss3Def ? saveData.bossRecords?.[boss3Def.id] : undefined;
  const boss3Defeated = isWorldUnlocked && hasDefeatedBlizzardValkyrie(saveData);
  const boss3Available = isWorldUnlocked && boss2Defeated && areLevels31To35Completed(saveData);

  const boss4Def = getBossBattleById('boss-aurora-empress');
  const boss4Record = boss4Def ? saveData.bossRecords?.[boss4Def.id] : undefined;
  const boss4Defeated = isWorldUnlocked && hasDefeatedAuroraEmpress(saveData);
  const boss4Available = isWorldUnlocked && boss3Defeated && areLevels36To40Completed(saveData);

  const kingdomCompleted = isWorldUnlocked && hasCompletedFrozenCastle(saveData);

  const stages21To25 = FROZEN_CASTLE_LEVELS.filter((l) => l.id >= 21 && l.id <= 25);
  const stages26To30 = FROZEN_CASTLE_LEVELS.filter((l) => l.id >= 26 && l.id <= 30);
  const stages31To35 = FROZEN_CASTLE_LEVELS.filter((l) => l.id >= 31 && l.id <= 35);
  const stages36To40 = FROZEN_CASTLE_LEVELS.filter((l) => l.id >= 36 && l.id <= 40);

  const allWorldBosses = [boss1Def, boss2Def, boss3Def, boss4Def].filter(
    (b): b is BossBattleDefinition => Boolean(b)
  );

  const earnedInFrost =
    FROZEN_CASTLE_LEVELS.reduce(
      (sum, lvl) => sum + (saveData.levelRecords[lvl.id]?.stars ?? 0),
      0
    ) +
    (boss1Record?.bestStars ?? 0) +
    (boss2Record?.bestStars ?? 0) +
    (boss3Record?.bestStars ?? 0) +
    (boss4Record?.bestStars ?? 0);

  const maxFrostStars = playableLevels.length * 3 + allWorldBosses.length * 3;
  const completedCount =
    playableLevels.filter((l) => saveData.levelRecords[l.id]?.completed).length +
    (boss1Defeated ? 1 : 0) +
    (boss2Defeated ? 1 : 0) +
    (boss3Defeated ? 1 : 0) +
    (boss4Defeated ? 1 : 0);

  const chapters: Array<{
    zoneOrder: number;
    title: string;
    bridgeLabel: string;
    levels: PuzzleLevel[];
    boss: BossBattleDefinition | undefined;
    bossIndex: number;
    bossAvailable: boolean;
    bossDefeated: boolean;
    bossStars: number;
    chapterUnlocked: boolean;
    unlockNote: string;
  }> = [
    {
      zoneOrder: 1,
      title: 'Ice Bridge Approach',
      bridgeLabel: 'Frozen Gatehouse → Sentinel Ice Bridge',
      levels: stages21To25,
      boss: boss1Def,
      bossIndex: 1,
      bossAvailable: boss1Available,
      bossDefeated: boss1Defeated,
      bossStars: boss1Record?.bestStars ?? 0,
      chapterUnlocked: isWorldUnlocked,
      unlockNote: isWorldUnlocked
        ? 'Clear Levels 21–25 to awaken Frost Sentinel'
        : 'Defeat Boss 4 (Green Kingdom) to unseal Level 21',
    },
    {
      zoneOrder: 2,
      title: 'Glacial Crystal Spires',
      bridgeLabel: 'Crystal Causeway → Archmage Spire',
      levels: stages26To30,
      boss: boss2Def,
      bossIndex: 2,
      bossAvailable: boss2Available,
      bossDefeated: boss2Defeated,
      bossStars: boss2Record?.bestStars ?? 0,
      chapterUnlocked: boss1Defeated,
      unlockNote: boss1Defeated
        ? 'Clear Levels 26–30 to awaken Crystal Archmage'
        : 'Defeat Boss 1 (Frost Sentinel) to cross bridge',
    },
    {
      zoneOrder: 3,
      title: 'Blizzard Watchtowers',
      bridgeLabel: 'Snowstorm Ramparts → Valkyrie Bastion',
      levels: stages31To35,
      boss: boss3Def,
      bossIndex: 3,
      bossAvailable: boss3Available,
      bossDefeated: boss3Defeated,
      bossStars: boss3Record?.bestStars ?? 0,
      chapterUnlocked: boss2Defeated,
      unlockNote: boss2Defeated
        ? 'Clear Levels 31–35 to awaken Blizzard Valkyrie'
        : 'Defeat Boss 2 (Crystal Archmage) to cross bridge',
    },
    {
      zoneOrder: 4,
      title: 'Aurora Crystal Throne',
      bridgeLabel: 'Prism Stairway → Throne of Borealis',
      levels: stages36To40,
      boss: boss4Def,
      bossIndex: 4,
      bossAvailable: boss4Available,
      bossDefeated: boss4Defeated,
      bossStars: boss4Record?.bestStars ?? 0,
      chapterUnlocked: boss3Defeated,
      unlockNote: boss3Defeated
        ? 'Clear Levels 36–40 to face Empress Borealis'
        : 'Defeat Boss 3 (Blizzard Valkyrie) to cross bridge',
    },
  ];

  const renderFrostStagePedestal = (level: PuzzleLevel) => {
    const record = saveData.levelRecords[level.id];
    const isUnlocked =
      isWorldUnlocked &&
      !level.isDevelopmentPlaceholder &&
      isLevelUnlockedInSave(saveData, level.id);
    const isCompleted = Boolean(record?.completed);
    const stars = record?.stars ?? 0;

    return (
      <div key={level.id} className="relative">
        {isUnlocked ? (
          <button
            type="button"
            onClick={() => onSelectLevel(level)}
            className={`group w-full h-full text-left rounded-2xl border border-b-4 p-3.5 sm:p-4 transition duration-200 flex flex-col justify-between min-h-[132px] active:translate-y-0.5 ${
              isCompleted
                ? 'border-sky-400/50 border-b-[#07263f] bg-gradient-to-b from-[#133452] via-[#0e2740] to-[#08192b] hover:-translate-y-0.5 hover:border-cyan-300 shadow-[0_10px_22px_rgba(8,47,73,0.45)]'
                : 'border-cyan-300/75 border-b-[#0c3957] bg-gradient-to-b from-[#1a476e] via-[#10304d] to-[#0a1d32] hover:-translate-y-0.5 hover:border-white/80 shadow-[0_12px_28px_rgba(56,189,248,0.22)]'
            }`}
          >
            {/* Top snow rim glint */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-sky-100/75 to-transparent"
            />

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-nums text-xs font-bold text-cyan-200">
                Level {level.id}
              </span>
              {isCompleted ? (
                <span className="w-6 h-6 rounded-lg bg-cyan-400/20 border border-cyan-300/45 flex items-center justify-center text-cyan-200">
                  <Check className="w-3.5 h-3.5" />
                </span>
              ) : (
                <span className="w-6 h-6 rounded-lg bg-sky-300/20 border border-cyan-300/60 flex items-center justify-center text-cyan-200">
                  <Play className="w-3 h-3 fill-cyan-200" />
                </span>
              )}
            </div>

            <div className="my-2">
              <div className="font-display text-sm sm:text-[15px] font-bold text-white leading-snug">
                {level.name}
              </div>
              <div className="text-[11px] text-sky-200/80 mt-1">{level.objectiveLabel}</div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1" aria-label={`${stars} of 3 stars earned`}>
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      n <= stars ? 'fill-amber-300 text-amber-300' : 'text-sky-900'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono-nums text-[10px] text-sky-300/70">
                {level.orderInWorld}/20
              </span>
            </div>
          </button>
        ) : (
          <div
            aria-label={`Level ${level.id}: ${level.name}, Locked`}
            className="w-full h-full rounded-2xl border border-sky-900/55 border-b-4 border-b-[#04111d] bg-[#081726]/85 p-3.5 sm:p-4 flex flex-col justify-between min-h-[132px] opacity-75"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-nums text-xs font-semibold text-sky-300/50">
                Level {level.id}
              </span>
              <Lock className="w-3.5 h-3.5 text-sky-300/45" />
            </div>

            <div className="my-2">
              <div className="font-display text-sm font-semibold text-sky-100/70 leading-snug">
                {level.name}
              </div>
              <div className="text-[11px] text-sky-200/50 mt-1">{level.objectiveLabel}</div>
            </div>

            <div className="text-[11px] text-sky-300/60">
              {!isWorldUnlocked
                ? level.id <= 25
                  ? 'Defeat Boss 4 (Green Kingdom)'
                  : level.id >= 36
                  ? 'Defeat Frost Boss 3'
                  : level.id >= 31
                  ? 'Defeat Frost Boss 2'
                  : 'Defeat Frost Boss 1'
                : level.id >= 36 && !boss3Defeated
                ? 'Defeat Boss 3 to unlock'
                : level.id >= 31 && level.id <= 35 && !boss2Defeated
                ? 'Defeat Boss 2 to unlock'
                : level.id >= 26 && level.id <= 30 && !boss1Defeated
                ? 'Defeat Boss 1 to unlock'
                : 'Clear previous stage'}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Frozen Castle Fantasy 2.5D Map" className="space-y-6">
      {/* 2.5D Crystal Citadel Hero Banner */}
      <div className="relative rounded-3xl border border-cyan-400/40 border-b-4 border-b-[#072238] bg-gradient-to-b from-[#0f2942] to-[#081726] overflow-hidden shadow-[0_18px_45px_rgba(6,182,212,0.16)] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="relative lg:col-span-6 min-h-[180px] sm:min-h-[220px] bg-[#06121f]">
          {world.bannerUrl && !failedImages['frost-hero'] ? (
            <img
              src={world.bannerUrl}
              alt="Frozen Castle 2.5D Citadel Vista"
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onError={() => onImageError('frost-hero')}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-sky-900 via-cyan-950 to-slate-950 flex items-center justify-center">
              <Snowflake className="w-14 h-14 text-cyan-300/60" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#081726] via-transparent to-sky-950/20 lg:bg-gradient-to-r lg:from-transparent lg:to-[#0d243b]" />
        </div>

        <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-center gap-3.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300 font-medium">
            <Snowflake className="w-3.5 h-3.5" />
            <span>World 2 · Fantasy 2.5D Citadel</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              {completedCount}/{playableLevels.length + allWorldBosses.length} Cleared
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-mono-nums">
              {earnedInFrost}/{maxFrostStars} Stars
            </span>
            {kingdomCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-100 font-semibold inline-flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-cyan-300" />
                  Citadel Conquered
                </span>
              </>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow">
            {world.name}
          </h2>
          <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed">{world.description}</p>

          <div className="pt-2 border-t border-sky-800/50 text-xs text-cyan-200/85">
            {!isWorldUnlocked
              ? 'Sealed Gate · Defeat Boss 4 (Shadow Sovereign) in Green Kingdom to unlock Level 21'
              : kingdomCompleted
              ? 'All 20 Glacial Stages & 4 Frost Guardians Conquered!'
              : boss4Available
              ? 'Empress Borealis awaits at the Aurora Crystal Throne!'
              : boss3Defeated
              ? 'Aurora Throne Path Open · Clear Levels 36–40 to face Empress Borealis'
              : boss3Available
              ? 'Blizzard Valkyrie awakened! Defeat Boss 3 to unseal Level 36'
              : boss2Defeated
              ? 'Blizzard Bastion Open · Clear Levels 31–35 to challenge Boss 3'
              : boss2Available
              ? 'Crystal Archmage awakened! Defeat Boss 2 to unseal Level 31'
              : boss1Defeated
              ? 'Glacial Spires Open · Clear Levels 26–30 to challenge Boss 2'
              : boss1Available
              ? 'Frost Sentinel awaits on the Ice Bridge! Defeat Boss 1 to unseal Level 26'
              : 'Clear Levels 21–25 to awaken Frost Sentinel on the Ice Bridge'}
          </div>
        </div>
      </div>

      {!isWorldUnlocked && (
        <div className="rounded-2xl border border-cyan-400/40 bg-[#0b2338]/95 p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-cyan-400/15 border border-cyan-300/40 flex items-center justify-center text-cyan-200 shrink-0">
              <Lock className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white">
                Frozen Castle Gate Sealed (Levels 21–40 Preview)
              </div>
              <p className="text-xs text-sky-200/80 mt-0.5">
                Defeat Boss 4 (Shadow Sovereign) in Green Kingdom to unlock Level 21 and begin World 2.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToGreenKingdom}
            className="min-h-[44px] rounded-xl bg-amber-400 px-4 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-300 transition shrink-0"
          >
            Go to Green Kingdom
          </button>
        </div>
      )}

      {/* 4 Tiered Fantasy 2.5D Ice Citadel Chapters */}
      <div className="space-y-5">
        {chapters.map((chapter) => {
          const boss = chapter.boss;
          const isFinalBoss = boss?.id === 'boss-aurora-empress';
          const portraitKey = `frost-boss-${boss?.id ?? chapter.zoneOrder}`;

          return (
            <div
              key={chapter.zoneOrder}
              className={`relative rounded-3xl border border-b-4 p-4 sm:p-5 transition ${
                chapter.chapterUnlocked
                  ? 'border-sky-500/35 border-b-[#071f33] bg-gradient-to-b from-[#0d243b]/90 via-[#091a2c]/95 to-[#06121f]/95 shadow-[0_14px_34px_rgba(3,105,161,0.16)]'
                  : 'border-sky-900/45 border-b-[#040f1a] bg-[#071522]/80 opacity-85'
              }`}
            >
              {/* Chapter 2.5D Spire Header & Glowing Ice Bridge Connector */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-sky-800/45">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center font-mono-nums text-xs font-bold ${
                      chapter.chapterUnlocked
                        ? 'border-cyan-300/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-sky-800/50 bg-[#081726] text-sky-400/60'
                    }`}
                  >
                    {chapter.zoneOrder}
                  </span>
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                      {chapter.title}
                    </h3>
                    <p className="text-[11px] text-cyan-200/75">{chapter.bridgeLabel}</p>
                  </div>
                </div>

                <span className="text-[11px] font-medium text-sky-200/75">
                  {chapter.bossDefeated ? 'Boss Vanquished' : chapter.unlockNote}
                </span>
              </div>

              {/* 5 Stage Pedestals + Ice Bridge -> Boss Crystal Tower */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5 items-stretch">
                {chapter.levels.map(renderFrostStagePedestal)}

                {/* Boss Citadel Tower Node */}
                {boss && (
                  <div className="relative col-span-2 sm:col-span-1">
                    {chapter.bossAvailable || chapter.bossDefeated ? (
                      <button
                        type="button"
                        onClick={() => onStartBossBattle(world.id, boss.id)}
                        className={`group w-full h-full text-left rounded-2xl border border-b-4 p-3.5 transition duration-200 flex flex-col justify-between min-h-[132px] active:translate-y-0.5 ${
                          chapter.bossDefeated
                            ? 'border-cyan-300/65 border-b-[#083049] bg-gradient-to-b from-[#143d5e] to-[#091c2e] hover:-translate-y-0.5 hover:border-white'
                            : isFinalBoss
                            ? 'border-teal-200/85 border-b-[#0b3e4f] bg-gradient-to-b from-[#174d6e] via-[#0f2f4a] to-[#08192b] hover:-translate-y-0.5 shadow-[0_12px_30px_rgba(34,211,238,0.28)]'
                            : 'border-cyan-300/80 border-b-[#0b3450] bg-gradient-to-b from-[#154266] via-[#0d2a42] to-[#08192b] hover:-translate-y-0.5 shadow-[0_12px_28px_rgba(56,189,248,0.24)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-nums text-[11px] font-bold text-cyan-200">
                            Frost Boss {chapter.bossIndex}
                          </span>
                          {chapter.bossDefeated ? (
                            <span className="w-6 h-6 rounded-lg bg-cyan-400/20 border border-cyan-300/50 flex items-center justify-center text-cyan-200">
                              <Award className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <span className="w-6 h-6 rounded-lg bg-sky-300/20 border border-cyan-300/60 flex items-center justify-center text-cyan-200">
                              {isFinalBoss ? (
                                <Crown className="w-3.5 h-3.5" />
                              ) : (
                                <Shield className="w-3.5 h-3.5" />
                              )}
                            </span>
                          )}
                        </div>

                        <div className="my-2 flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl overflow-hidden border border-cyan-300/50 bg-[#061320] shrink-0">
                            {boss.bossPortraitUrl && !failedImages[portraitKey] ? (
                              <img
                                src={boss.bossPortraitUrl}
                                alt={boss.bossName}
                                referrerPolicy="no-referrer"
                                onError={() => onImageError(portraitKey)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-cyan-300">
                                <Snowflake className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-bold text-white leading-tight truncate">
                              {boss.bossName}
                            </div>
                            <div className="text-[10px] text-cyan-200/80 mt-0.5">
                              5 Puzzles · 90s
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 pt-1"
                          aria-label={`${chapter.bossStars} of 3 stars earned`}
                        >
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              className={`w-4 h-4 ${
                                n <= chapter.bossStars
                                  ? 'fill-amber-300 text-amber-300'
                                  : 'text-sky-900'
                              }`}
                            />
                          ))}
                        </div>
                      </button>
                    ) : (
                      <div
                        aria-label={`Frost Boss ${chapter.bossIndex}: ${boss.bossName}, Sealed`}
                        className="w-full h-full rounded-2xl border border-sky-800/55 border-b-4 border-b-[#04111d] bg-[#071625]/90 p-3.5 flex flex-col justify-between min-h-[132px] opacity-80"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-nums text-[11px] font-semibold text-sky-300/55">
                            Frost Boss {chapter.bossIndex}
                          </span>
                          <Lock className="w-3.5 h-3.5 text-sky-300/45" />
                        </div>

                        <div className="my-2 flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl overflow-hidden border border-sky-700/40 bg-[#05101b] shrink-0">
                            {boss.bossPortraitUrl && !failedImages[portraitKey] ? (
                              <img
                                src={boss.bossPortraitUrl}
                                alt={boss.bossName}
                                referrerPolicy="no-referrer"
                                onError={() => onImageError(portraitKey)}
                                className="w-full h-full object-cover grayscale opacity-55"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-sky-400/50">
                                <Snowflake className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-semibold text-sky-100/75 leading-tight truncate">
                              {boss.bossName}
                            </div>
                            <div className="text-[10px] text-sky-300/55 mt-0.5">
                              {isFinalBoss ? 'Final Boss' : '90s Trial'}
                            </div>
                          </div>
                        </div>

                        <div className="text-[10px] text-cyan-200/60 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {!isWorldUnlocked
                              ? chapter.bossIndex === 1
                                ? 'Unlock World 2 first'
                                : `Beat Frost Boss ${chapter.bossIndex - 1}`
                              : chapter.chapterUnlocked
                              ? `Clear Lv ${chapter.levels[0]?.id}–${chapter.levels[4]?.id}`
                              : `Beat Frost Boss ${chapter.bossIndex - 1}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface LockedWorldPreviewProps {
  world: WorldDefinition;
  totalStars: number;
  gateUnsealed: boolean;
  failedImages: Record<string, boolean>;
  onImageError: (key: string) => void;
  onReturnToWorldMap: () => void;
}

const LockedWorldPreview: React.FC<LockedWorldPreviewProps> = ({
  world,
  totalStars,
  gateUnsealed,
  failedImages,
  onImageError,
  onReturnToWorldMap,
}) => {
  const isFrozenPreview = world.id === 'frozen-castle';

  return (
    <section
      className={`rounded-2xl border overflow-hidden shadow-xl grid grid-cols-1 lg:grid-cols-12 items-stretch ${
        isFrozenPreview
          ? 'border-sky-700/45 bg-[#0a1d2e]'
          : 'border-emerald-800/40 bg-[#10221b]'
      }`}
    >
      <div className="relative lg:col-span-6 min-h-[210px] bg-[#0a1410]">
        {world.bannerUrl && !failedImages[`locked-${world.id}`] ? (
          <img
            src={world.bannerUrl}
            alt={world.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={() => onImageError(`locked-${world.id}`)}
            className="w-full h-full object-cover opacity-80 lg:h-full"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-amber-900/40 via-slate-900 to-emerald-950 flex items-center justify-center">
            <Crown className="w-16 h-16 text-amber-400/70" />
          </div>
        )}
        <div
          className={`absolute inset-0 bg-gradient-to-t ${
            isFrozenPreview ? 'from-[#0a1d2e]' : 'from-[#10221b]'
          } via-black/20 to-transparent`}
        />
      </div>

      <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div>
          <div
            className={`flex items-center gap-2 text-xs font-medium ${
              isFrozenPreview ? 'text-cyan-300' : 'text-amber-300'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>World {world.order}</span>
            <span aria-hidden="true">·</span>
            <span>Levels {world.levelRange[0]}–{world.levelRange[1]}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-100 mt-1.5">
            {world.name}
          </h2>
          <p className="text-sm text-emerald-100/80 mt-2 leading-relaxed">{world.description}</p>

          <div className="mt-4 pt-4 border-t border-emerald-800/40 space-y-1.5 text-xs text-emerald-200/80">
            <div>
              Realm Boss: <strong className="text-white">{world.bossName}</strong> ({world.bossTitle})
            </div>
            <div>
              Unlock Status:{' '}
              {isFrozenPreview ? (
                <strong className="text-cyan-300">
                  Defeat Boss 4 (Shadow Sovereign) in Green Kingdom to unlock Frozen Castle
                </strong>
              ) : gateUnsealed ? (
                <strong className="text-emerald-300">
                  Realm Gate Unsealed (Chapter pack coming in a future update)
                </strong>
              ) : (
                <strong className="text-amber-300 font-mono-nums">
                  {totalStars} / {world.requiredStarsToUnlock} Stars
                </strong>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onReturnToWorldMap}
          className="min-h-[46px] self-start rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 transition"
        >
          Back to World Map
        </button>
      </div>
    </section>
  );
};
