import { ArrowLeft, Award, Check, Compass, Crown, Lock, Moon, Play, Snowflake, Star, Sun, Swords } from 'lucide-react';
import React, { useState } from 'react';
import { getBossBattleById, getBossBattleForWorld } from '../data/bosses';
import { GREEN_KINGDOM_LEVELS } from '../data/levels';
import { WORLDS } from '../data/worlds';
import {
  areLevels6To10Completed,
  areLevels11To15Completed,
  areLevels16To20Completed,
  getTotalStars,
  hasCompletedGreenKingdom,
  hasDefeatedBoss1,
  hasDefeatedBoss2,
  hasDefeatedBoss3,
  hasDefeatedBoss4,
  isLevelUnlockedInSave,
} from '../storage/saveSystem';
import type { PuzzleLevel, SaveData, WorldDefinition, WorldId } from '../types/game';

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
  const totalStars = getTotalStars(saveData);

  const activeWorld = selectedWorldId
    ? WORLDS.find((w) => w.id === selectedWorldId) ?? null
    : null;

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#091511] text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 pt-safe px-safe bg-[#091511]/92 backdrop-blur-md border-b border-emerald-800/40">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (activeWorld ? onSelectWorld(null) : onBackToMenu())}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-emerald-700/45 bg-[#12261e] px-3 sm:px-3.5 text-xs sm:text-sm font-medium text-emerald-50 hover:bg-[#193329] active:scale-[0.98] transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>{activeWorld ? 'World Map' : 'Menu'}</span>
          </button>

          <h1 className="font-display text-sm sm:text-lg font-bold tracking-wide text-amber-100 truncate">
            {activeWorld ? activeWorld.name : 'World Map'}
          </h1>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-[#12261e] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold text-amber-300 font-mono-nums whitespace-nowrap shrink-0">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            <span>{totalStars}</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 px-safe py-5 sm:py-8 pb-safe pb-12">
        {!activeWorld ? (
          /* World Map Screen: Only the Five Kingdoms */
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
                const isUnlocked =
                  world.isImplemented &&
                  totalStars >= world.requiredStarsToUnlock &&
                  saveData.unlockedWorldIds.includes(world.id);

                const playableInWorld =
                  world.id === 'green-kingdom'
                    ? GREEN_KINGDOM_LEVELS.filter((l) => !l.isDevelopmentPlaceholder)
                    : [];
                const earnedStarsInWorld =
                  world.id === 'green-kingdom'
                    ? GREEN_KINGDOM_LEVELS.reduce(
                        (sum, lvl) => sum + (saveData.levelRecords[lvl.id]?.stars ?? 0),
                        0
                      )
                    : 0;
                const maxStarsInWorld = playableInWorld.length * 3;
                const completedInWorld =
                  world.id === 'green-kingdom'
                    ? playableInWorld.filter((l) => saveData.levelRecords[l.id]?.completed).length
                    : 0;

                const isWorldCompleted =
                  world.id === 'green-kingdom' && hasCompletedGreenKingdom(saveData);

                return (
                  <button
                    key={world.id}
                    type="button"
                    onClick={() => onSelectWorld(world.id)}
                    className={`group text-left rounded-2xl border overflow-hidden transition flex flex-col active:scale-[0.99] ${
                      isUnlocked
                        ? 'border-amber-400/50 bg-[#10241c] shadow-[0_12px_28px_rgba(0,0,0,0.45)] hover:border-amber-300'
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

                      <div className="absolute inset-0 bg-gradient-to-t from-[#0d1c16] via-black/20 to-transparent" />

                      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-wide text-amber-200 drop-shadow">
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
                        <p className="text-xs font-medium text-emerald-100/85">{world.subtitle}</p>
                        <p className="text-xs text-emerald-200/65">
                          Boss: <span className="text-amber-100 font-medium">{world.bossName}</span>
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-emerald-800/40 flex items-center justify-between text-xs font-medium">
                        {isUnlocked ? (
                          <>
                            <span className="text-emerald-300 font-mono-nums">
                              {completedInWorld}/{playableInWorld.length} Cleared · {earnedStarsInWorld}/
                              {maxStarsInWorld} Stars
                            </span>
                            <span className="text-amber-300 inline-flex items-center gap-1">
                              {isWorldCompleted ? (
                                <>
                                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                                  Completed
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 fill-amber-300" />
                                  Enter
                                </>
                              )}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-amber-200/80 font-mono-nums">
                              Requires {world.requiredStarsToUnlock} Stars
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

  const earnedInGreen =
    GREEN_KINGDOM_LEVELS.reduce(
      (sum, lvl) => sum + (saveData.levelRecords[lvl.id]?.stars ?? 0),
      0
    ) +
    (bossRecord?.bestStars ?? 0) +
    (boss2Record?.bestStars ?? 0) +
    (boss3Record?.bestStars ?? 0) +
    (boss4Record?.bestStars ?? 0);

  const visibleBossCount =
    (bossDef ? 1 : 0) +
    (boss2Def && boss2Available ? 1 : 0) +
    (boss3Def && boss3Available ? 1 : 0) +
    (boss4Def && boss4Available ? 1 : 0);
  const maxPlayableStars = playableLevels.length * 3 + visibleBossCount * 3;
  const completedCount =
    playableLevels.filter((l) => saveData.levelRecords[l.id]?.completed).length +
    (bossDefeated ? 1 : 0) +
    (boss2Available && boss2Defeated ? 1 : 0) +
    (boss3Available && boss3Defeated ? 1 : 0) +
    (boss4Available && boss4Defeated ? 1 : 0);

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
            className={`w-full h-full text-left rounded-2xl border p-3.5 sm:p-4 transition flex flex-col justify-between min-h-[126px] active:scale-[0.98] ${
              isCompleted
                ? 'border-emerald-500/45 bg-[#122920] hover:border-amber-400/60'
                : 'border-amber-400/60 bg-gradient-to-b from-[#173328] to-[#11241c] shadow-[0_8px_24px_rgba(245,158,11,0.12)] hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-nums text-xs font-bold text-amber-300">
                Stage {level.orderInWorld}
              </span>
              {isCompleted ? (
                <span className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                  <Check className="w-3.5 h-3.5" />
                </span>
              ) : (
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
                  <Play className="w-3 h-3 fill-amber-300" />
                </span>
              )}
            </div>

            <div className="my-2">
              <div className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                {level.name}
              </div>
              <div className="text-[11px] text-emerald-200/75 mt-1">
                {level.objectiveLabel}
              </div>
            </div>

            <div className="flex items-center gap-1 pt-1" aria-label={`${stars} of 3 stars earned`}>
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-4 h-4 ${
                    n <= stars
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-emerald-800'
                  }`}
                />
              ))}
            </div>
          </button>
        ) : (
          <div
            aria-label={`Stage ${level.orderInWorld}: ${level.name}, Locked`}
            className="w-full h-full rounded-2xl border border-emerald-900/40 bg-[#0d1a15]/80 p-3.5 sm:p-4 flex flex-col justify-between min-h-[126px] opacity-75"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-nums text-xs font-semibold text-emerald-200/50">
                Stage {level.orderInWorld}
              </span>
              <Lock className="w-3.5 h-3.5 text-emerald-200/45" />
            </div>

            <div className="my-2">
              <div className="font-display text-sm font-semibold text-emerald-100/70 leading-snug">
                {level.name}
              </div>
              <div className="text-[11px] text-emerald-200/50 mt-1">
                {level.objectiveLabel}
              </div>
            </div>

            <div className="text-[11px] text-emerald-200/45">
              {level.id >= 16 && !boss3Defeated
                ? 'Defeat Boss 3 to unlock'
                : level.id >= 11 && level.id <= 15 && !boss2Defeated
                ? 'Defeat Boss 2 to unlock'
                : level.id >= 6 && level.id <= 10 && !bossDefeated
                ? 'Defeat Boss 1 to unlock'
                : 'Complete previous stage'}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Green Kingdom Levels" className="space-y-6">
      {/* Realm Hero & Boss Card */}
      <div className="rounded-2xl border border-emerald-700/40 bg-[#10221b] overflow-hidden shadow-xl grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="relative lg:col-span-5 min-h-[160px] sm:min-h-[190px] bg-[#0a1410]">
          {world.bannerUrl && !failedImages['green-hero'] ? (
            <img
              src={world.bannerUrl}
              alt="Green Kingdom Forest Map"
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onError={() => onImageError('green-hero')}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-emerald-900 to-slate-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#10221b] via-transparent to-black/20 lg:bg-gradient-to-r lg:from-transparent lg:to-[#10221b]" />
        </div>

        <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col justify-center gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-300 font-medium">
              <Compass className="w-3.5 h-3.5" />
              <span>World 1</span>
              <span aria-hidden="true">·</span>
              <span>
                {completedCount}/{playableLevels.length + visibleBossCount} Cleared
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
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-100 mt-1.5">
              {world.name}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/80 mt-2 leading-relaxed">
              {world.description}
            </p>
          </div>
        </div>
      </div>

      {/* Adventure Trail: 1–5 -> Boss 1 -> 6–10 -> Boss 2 -> 11–15 -> Boss 3 -> 16–20 -> Boss 4 */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
          <h3 className="font-display text-lg font-bold text-amber-100">Quest Trail</h3>
          <span className="text-xs text-emerald-200/70">
            {kingdomCompleted
              ? 'Green Kingdom Completed · All 20 Stages & 4 Bosses Conquered'
              : boss4Available
              ? 'Shadow Sovereign Awakened · Defeat Boss 4 to complete Green Kingdom'
              : boss3Defeated
              ? 'Stages 16–20 Unsealed · Clear Stages 16–20 to face Boss 4'
              : boss3Available
              ? 'Sand King Awakened · Defeat Boss 3 to unlock Stage 16'
              : boss2Defeated
              ? 'Stages 11–15 Unsealed · Clear Stages 11–15 to face Boss 3'
              : boss2Available
              ? 'Ice Queen Awakened · Defeat Boss 2 to unlock Stage 11'
              : 'Stages 1–20 & 4 Bosses · Defeat each Boss to unseal the next chapter'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {stages1To5.map(renderLevelCard)}

          {/* Boss 1: Forest Guardian (unlocks Levels 6–10 upon defeat) */}
          {bossDef && (() => {
            const bossStars = bossRecord?.bestStars ?? 0;
            return (
              <div key="boss-1-node" className="relative">
                <button
                  type="button"
                  onClick={() => onStartBossBattle(world.id)}
                  className={`w-full h-full text-left rounded-2xl border p-3.5 sm:p-4 transition flex flex-col justify-between min-h-[126px] active:scale-[0.98] ${
                    bossDefeated
                      ? 'border-emerald-400/60 bg-gradient-to-b from-[#153528] to-[#0f221a] hover:border-amber-300'
                      : 'border-amber-400/75 bg-gradient-to-b from-[#2a2413] via-[#18291e] to-[#0f1f18] shadow-[0_8px_24px_rgba(245,158,11,0.18)] hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-nums text-xs font-bold text-amber-300">
                      Boss 1 · Special
                    </span>
                    {bossDefeated ? (
                      <span className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-emerald-300">
                        <Award className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-400/55 flex items-center justify-center text-amber-300">
                        <Swords className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="my-2">
                    <div className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                      {bossDef.bossName}
                    </div>
                    <div className="text-[11px] text-amber-200/85 mt-1">
                      5 Puzzles · 90s Gauntlet
                    </div>
                  </div>

                  <div className="flex items-center gap-1 pt-1" aria-label={`${bossStars} of 3 stars earned`}>
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= bossStars
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-emerald-800'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              </div>
            );
          })()}

          {stages6To10.map(renderLevelCard)}

          {/* Boss 2: Ice Queen (appears ONLY after completing Levels 6–10; victory unlocks Level 11) */}
          {boss2Available && boss2Def && (() => {
            const boss2Stars = boss2Record?.bestStars ?? 0;
            return (
              <div key="boss-2-node" className="relative">
                <button
                  type="button"
                  onClick={() => onStartBossBattle(world.id, boss2Def.id)}
                  className={`w-full h-full text-left rounded-2xl border p-3.5 sm:p-4 transition flex flex-col justify-between min-h-[126px] active:scale-[0.98] ${
                    boss2Defeated
                      ? 'border-sky-400/65 bg-gradient-to-b from-[#133147] to-[#0b1c2a] hover:border-cyan-200'
                      : 'border-cyan-300/80 bg-gradient-to-b from-[#163652] via-[#10263b] to-[#0a1624] shadow-[0_8px_26px_rgba(56,189,248,0.22)] hover:border-cyan-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-nums text-xs font-bold text-sky-300">
                      Boss 2 · Frost
                    </span>
                    {boss2Defeated ? (
                      <span className="w-6 h-6 rounded-full bg-sky-400/20 border border-sky-300/50 flex items-center justify-center text-sky-200">
                        <Award className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-cyan-400/20 border border-cyan-300/55 flex items-center justify-center text-cyan-200">
                        <Snowflake className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="my-2">
                    <div className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                      {boss2Def.bossName}
                    </div>
                    <div className="text-[11px] text-sky-200/85 mt-1">
                      5 Puzzles · 90s Gauntlet
                    </div>
                  </div>

                  <div className="flex items-center gap-1 pt-1" aria-label={`${boss2Stars} of 3 stars earned`}>
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= boss2Stars
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-sky-900'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              </div>
            );
          })()}

          {stages11To15.map(renderLevelCard)}

          {/* Boss 3: Sand King (appears ONLY after completing Levels 11–15; victory unlocks Level 16) */}
          {boss3Available && boss3Def && (() => {
            const boss3Stars = boss3Record?.bestStars ?? 0;
            return (
              <div key="boss-3-node" className="relative">
                <button
                  type="button"
                  onClick={() => onStartBossBattle(world.id, boss3Def.id)}
                  className={`w-full h-full text-left rounded-2xl border p-3.5 sm:p-4 transition flex flex-col justify-between min-h-[126px] active:scale-[0.98] ${
                    boss3Defeated
                      ? 'border-amber-400/65 bg-gradient-to-b from-[#3d280f] to-[#1e1307] hover:border-amber-200'
                      : 'border-amber-300/80 bg-gradient-to-b from-[#4a3011] via-[#311f0b] to-[#1a1005] shadow-[0_8px_26px_rgba(245,158,11,0.22)] hover:border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-nums text-xs font-bold text-amber-300">
                      Boss 3 · Sand
                    </span>
                    {boss3Defeated ? (
                      <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-amber-200">
                        <Award className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/55 flex items-center justify-center text-amber-200">
                        <Sun className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="my-2">
                    <div className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                      {boss3Def.bossName}
                    </div>
                    <div className="text-[11px] text-amber-200/85 mt-1">
                      5 Puzzles · 90s Gauntlet
                    </div>
                  </div>

                  <div className="flex items-center gap-1 pt-1" aria-label={`${boss3Stars} of 3 stars earned`}>
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= boss3Stars
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-amber-950'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              </div>
            );
          })()}

          {stages16To20.map(renderLevelCard)}

          {/* Boss 4: Shadow Sovereign (appears ONLY after completing Levels 16–20; victory completes Green Kingdom) */}
          {boss4Available && boss4Def && (() => {
            const boss4Stars = boss4Record?.bestStars ?? 0;
            return (
              <div key="boss-4-node" className="relative">
                <button
                  type="button"
                  onClick={() => onStartBossBattle(world.id, boss4Def.id)}
                  className={`w-full h-full text-left rounded-2xl border p-3.5 sm:p-4 transition flex flex-col justify-between min-h-[126px] active:scale-[0.98] ${
                    boss4Defeated
                      ? 'border-purple-400/65 bg-gradient-to-b from-[#2b1747] to-[#130a21] hover:border-purple-200'
                      : 'border-purple-300/80 bg-gradient-to-b from-[#351b59] via-[#22113a] to-[#11081e] shadow-[0_8px_26px_rgba(168,85,247,0.26)] hover:border-purple-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-nums text-xs font-bold text-purple-300">
                      Boss 4 · Final
                    </span>
                    {boss4Defeated ? (
                      <span className="w-6 h-6 rounded-full bg-purple-400/20 border border-purple-300/50 flex items-center justify-center text-purple-200">
                        <Award className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-purple-400/20 border border-purple-300/55 flex items-center justify-center text-purple-200">
                        <Moon className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="my-2">
                    <div className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                      {boss4Def.bossName}
                    </div>
                    <div className="text-[11px] text-purple-200/85 mt-1">
                      5 Puzzles · 90s Gauntlet
                    </div>
                  </div>

                  <div className="flex items-center gap-1 pt-1" aria-label={`${boss4Stars} of 3 stars earned`}>
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= boss4Stars
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-purple-950'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              </div>
            );
          })()}
        </div>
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
  return (
    <section className="rounded-2xl border border-emerald-800/40 bg-[#10221b] overflow-hidden shadow-xl grid grid-cols-1 lg:grid-cols-12 items-stretch">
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
        <div className="absolute inset-0 bg-gradient-to-t from-[#10221b] via-black/20 to-transparent" />
      </div>

      <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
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
              {gateUnsealed ? (
                <strong className="text-emerald-300">
                  Green Kingdom Conquered · Gate Unsealed (Realm pack coming in next update)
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
