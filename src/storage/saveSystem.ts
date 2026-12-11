import type {
  BossBattleDefinition,
  BossRecord,
  LevelRecord,
  PlayerSettings,
  SaveData,
  WorldId,
} from '../types/game';

const STORAGE_KEY = 'chess_quest_save_v1';

export interface SaveRepository {
  load(): SaveData;
  save(data: SaveData): void;
  reset(): SaveData;
}

export function createDefaultSaveData(): SaveData {
  return {
    version: 1,
    profile: {
      name: 'Wandering Tactician',
      title: 'Squire of the Green Realm',
    },
    settings: {
      soundEnabled: true,
      animationsEnabled: true,
      showCoordinates: true,
      aiDifficulty: 'smart',
    },
    unlockedLevelIds: [1],
    unlockedWorldIds: ['green-kingdom'],
    levelRecords: {},
    bossRecords: {},
    unlockedBadges: [],
    unlockedCosmetics: [],
    conqueredWorldIds: [],
  };
}

class LocalSaveRepository implements SaveRepository {
  load(): SaveData {
    const fallback = createDefaultSaveData();
    if (typeof window === 'undefined') return fallback;

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;

      const bossRecords = parsed.bossRecords ?? {};
      const boss1Defeated = Boolean(bossRecords['boss-forest-guardian']?.defeated);
      const boss2Defeated = Boolean(bossRecords['boss-ice-queen']?.defeated);
      const boss3Defeated = Boolean(bossRecords['boss-sand-king']?.defeated);
      const boss4Defeated = Boolean(bossRecords['boss-shadow-sovereign']?.defeated);
      const frostBoss1Defeated = Boolean(bossRecords['boss-frost-sentinel']?.defeated);
      const frostBoss2Defeated = Boolean(bossRecords['boss-crystal-archmage']?.defeated);
      const frostBoss3Defeated = Boolean(bossRecords['boss-blizzard-valkyrie']?.defeated);
      const frostBoss4Defeated = Boolean(bossRecords['boss-aurora-empress']?.defeated);

      const rawUnlocked = Array.isArray(parsed.unlockedLevelIds) && parsed.unlockedLevelIds.length > 0
        ? parsed.unlockedLevelIds
        : fallback.unlockedLevelIds;
      const sanitizedUnlocked = Array.from(
        new Set([
          1,
          ...rawUnlocked.filter(
            (id) =>
              (boss1Defeated || id < 6 || id > 10) &&
              (boss2Defeated || id < 11 || id > 15) &&
              (boss3Defeated || id < 16 || id > 20) &&
              (boss4Defeated || id < 21 || id > 25) &&
              ((boss4Defeated && frostBoss1Defeated) || id < 26 || id > 30) &&
              ((boss4Defeated && frostBoss2Defeated) || id < 31 || id > 35) &&
              ((boss4Defeated && frostBoss3Defeated) || id < 36 || id > 40)
          ),
          ...(boss1Defeated ? [6] : []),
          ...(boss2Defeated ? [11] : []),
          ...(boss3Defeated ? [16] : []),
          ...(boss4Defeated ? [21] : []),
          ...(boss4Defeated && frostBoss1Defeated ? [26] : []),
          ...(boss4Defeated && frostBoss2Defeated ? [31] : []),
          ...(boss4Defeated && frostBoss3Defeated ? [36] : []),
        ])
      ).sort((a, b) => a - b);

      const rawConquered = Array.isArray(parsed.conqueredWorldIds) ? parsed.conqueredWorldIds : [];
      const sanitizedConquered = Array.from(
        new Set<WorldId>([
          ...rawConquered.filter(
            (w) =>
              (w !== 'green-kingdom' || boss4Defeated) &&
              (w !== 'frozen-castle' || frostBoss4Defeated)
          ),
          ...(boss4Defeated ? (['green-kingdom'] as WorldId[]) : []),
          ...(frostBoss4Defeated ? (['frozen-castle'] as WorldId[]) : []),
        ])
      );

      const rawUnlockedWorlds = Array.isArray(parsed.unlockedWorldIds) ? parsed.unlockedWorldIds : [];
      const sanitizedUnlockedWorlds = Array.from(
        new Set<WorldId>([
          'green-kingdom',
          ...rawUnlockedWorlds.filter(
            (w) =>
              (w !== 'frozen-castle' || boss4Defeated) &&
              (w !== 'lost-desert' || frostBoss4Defeated)
          ),
          ...(boss4Defeated ? (['frozen-castle'] as WorldId[]) : []),
          ...(frostBoss4Defeated ? (['lost-desert'] as WorldId[]) : []),
        ])
      );

      return {
        version: 1,
        profile: {
          name: parsed.profile?.name || fallback.profile.name,
          title: parsed.profile?.title || fallback.profile.title,
        },
        settings: {
          soundEnabled: parsed.settings?.soundEnabled ?? fallback.settings.soundEnabled,
          animationsEnabled: parsed.settings?.animationsEnabled ?? fallback.settings.animationsEnabled,
          showCoordinates: parsed.settings?.showCoordinates ?? fallback.settings.showCoordinates,
          aiDifficulty: parsed.settings?.aiDifficulty ?? fallback.settings.aiDifficulty,
        },
        unlockedLevelIds: sanitizedUnlocked,
        unlockedWorldIds: sanitizedUnlockedWorlds,
        levelRecords: parsed.levelRecords ?? {},
        bossRecords,
        unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
        unlockedCosmetics: Array.isArray(parsed.unlockedCosmetics) ? parsed.unlockedCosmetics : [],
        conqueredWorldIds: sanitizedConquered,
      };
    } catch {
      return fallback;
    }
  }

  save(data: SaveData): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  reset(): SaveData {
    const fresh = createDefaultSaveData();
    this.save(fresh);
    return fresh;
  }
}

export const saveRepository: SaveRepository = new LocalSaveRepository();

export function getTotalStars(saveData: SaveData): number {
  const levelStars = Object.values(saveData.levelRecords).reduce(
    (sum, rec) => sum + (rec.stars || 0),
    0
  );
  const bossStars = Object.values(saveData.bossRecords ?? {}).reduce(
    (sum, rec) => sum + (rec.bestStars || 0),
    0
  );
  return levelStars + bossStars;
}

export function getCompletedLevelCount(saveData: SaveData): number {
  return Object.values(saveData.levelRecords).filter((rec) => rec.completed).length;
}

export function getRankTitleForStars(totalStars: number): string {
  if (totalStars >= 110) return 'Sovereign of Eternal Frost';
  if (totalStars >= 80) return 'Aurora Grandmaster';
  if (totalStars >= 55) return 'Glacial Tactician';
  if (totalStars >= 15) return 'Champion of Green Kingdom';
  if (totalStars >= 9) return 'Forest Knight-Errant';
  if (totalStars >= 3) return 'Woodland Strategist';
  return 'Squire of the Green Realm';
}

export function calculateBossStars(timeRemainingSec: number, wrongMovesCount: number): number {
  if (timeRemainingSec >= 25 && wrongMovesCount <= 1) return 3;
  if (timeRemainingSec >= 10) return 2;
  return 1;
}

export function hasDefeatedBoss1(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-forest-guardian']?.defeated);
}

export function hasDefeatedBoss2(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-ice-queen']?.defeated);
}

export function hasDefeatedBoss3(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-sand-king']?.defeated);
}

export function hasDefeatedBoss4(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-shadow-sovereign']?.defeated);
}

export function hasCompletedGreenKingdom(saveData: SaveData): boolean {
  return hasDefeatedBoss4(saveData);
}

export function hasDefeatedFrostSentinel(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-frost-sentinel']?.defeated);
}

export function hasDefeatedCrystalArchmage(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-crystal-archmage']?.defeated);
}

export function hasDefeatedBlizzardValkyrie(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-blizzard-valkyrie']?.defeated);
}

export function hasDefeatedAuroraEmpress(saveData: SaveData): boolean {
  return Boolean(saveData.bossRecords?.['boss-aurora-empress']?.defeated);
}

export function hasCompletedFrozenCastle(saveData: SaveData): boolean {
  return hasDefeatedAuroraEmpress(saveData);
}

export function isLevelUnlockedInSave(saveData: SaveData, levelId: number): boolean {
  if (levelId >= 6 && levelId <= 10 && !hasDefeatedBoss1(saveData)) {
    return false;
  }
  if (levelId >= 11 && levelId <= 15 && !hasDefeatedBoss2(saveData)) {
    return false;
  }
  if (levelId >= 16 && levelId <= 20 && !hasDefeatedBoss3(saveData)) {
    return false;
  }
  if (levelId >= 21 && levelId <= 25 && !hasDefeatedBoss4(saveData)) {
    return false;
  }
  if (
    levelId >= 26 &&
    levelId <= 30 &&
    (!hasDefeatedBoss4(saveData) || !hasDefeatedFrostSentinel(saveData))
  ) {
    return false;
  }
  if (
    levelId >= 31 &&
    levelId <= 35 &&
    (!hasDefeatedBoss4(saveData) || !hasDefeatedCrystalArchmage(saveData))
  ) {
    return false;
  }
  if (
    levelId >= 36 &&
    levelId <= 40 &&
    (!hasDefeatedBoss4(saveData) || !hasDefeatedBlizzardValkyrie(saveData))
  ) {
    return false;
  }
  return saveData.unlockedLevelIds.includes(levelId);
}

export function areLevels6To10Completed(saveData: SaveData): boolean {
  return [6, 7, 8, 9, 10].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function areLevels11To15Completed(saveData: SaveData): boolean {
  return [11, 12, 13, 14, 15].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function areLevels16To20Completed(saveData: SaveData): boolean {
  return [16, 17, 18, 19, 20].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function areLevels21To25Completed(saveData: SaveData): boolean {
  return [21, 22, 23, 24, 25].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function areLevels26To30Completed(saveData: SaveData): boolean {
  return [26, 27, 28, 29, 30].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function areLevels31To35Completed(saveData: SaveData): boolean {
  return [31, 32, 33, 34, 35].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function areLevels36To40Completed(saveData: SaveData): boolean {
  return [36, 37, 38, 39, 40].every((id) => Boolean(saveData.levelRecords[id]?.completed));
}

export function recordLevelCompletion(
  current: SaveData,
  levelId: number,
  earnedStars: number,
  movesUsed: number,
  nextPlayableLevelId: number | null
): SaveData {
  const existing: LevelRecord | undefined = current.levelRecords[levelId];
  const bestStars = Math.max(existing?.stars ?? 0, earnedStars);
  const bestMovesUsed =
    existing?.bestMovesUsed !== null && existing?.bestMovesUsed !== undefined
      ? Math.min(existing.bestMovesUsed, movesUsed)
      : movesUsed;

  const updatedRecords: Record<number, LevelRecord> = {
    ...current.levelRecords,
    [levelId]: {
      levelId,
      completed: true,
      stars: bestStars,
      bestMovesUsed,
      lastPlayedAt: new Date().toISOString(),
    },
  };

  const boss1Defeated = hasDefeatedBoss1(current);
  const boss2Defeated = hasDefeatedBoss2(current);
  const boss3Defeated = hasDefeatedBoss3(current);
  const boss4Defeated = hasDefeatedBoss4(current);
  const frost1Defeated = hasDefeatedFrostSentinel(current);
  const frost2Defeated = hasDefeatedCrystalArchmage(current);
  const frost3Defeated = hasDefeatedBlizzardValkyrie(current);

  const unlockedSet = new Set(current.unlockedLevelIds);
  if (nextPlayableLevelId !== null) {
    const gatedBehindBoss1 = nextPlayableLevelId >= 6 && nextPlayableLevelId <= 10 && !boss1Defeated;
    const gatedBehindBoss2 = nextPlayableLevelId >= 11 && nextPlayableLevelId <= 15 && !boss2Defeated;
    const gatedBehindBoss3 = nextPlayableLevelId >= 16 && nextPlayableLevelId <= 20 && !boss3Defeated;
    const gatedBehindBoss4 = nextPlayableLevelId >= 21 && nextPlayableLevelId <= 25 && !boss4Defeated;
    const gatedBehindFrost1 =
      nextPlayableLevelId >= 26 && nextPlayableLevelId <= 30 && (!boss4Defeated || !frost1Defeated);
    const gatedBehindFrost2 =
      nextPlayableLevelId >= 31 && nextPlayableLevelId <= 35 && (!boss4Defeated || !frost2Defeated);
    const gatedBehindFrost3 =
      nextPlayableLevelId >= 36 && nextPlayableLevelId <= 40 && (!boss4Defeated || !frost3Defeated);

    if (
      !gatedBehindBoss1 &&
      !gatedBehindBoss2 &&
      !gatedBehindBoss3 &&
      !gatedBehindBoss4 &&
      !gatedBehindFrost1 &&
      !gatedBehindFrost2 &&
      !gatedBehindFrost3
    ) {
      unlockedSet.add(nextPlayableLevelId);
    }
  }

  const nextData: SaveData = {
    ...current,
    unlockedLevelIds: Array.from(unlockedSet).sort((a, b) => a - b),
    levelRecords: updatedRecords,
  };

  const totalStars = getTotalStars(nextData);
  nextData.profile = {
    ...nextData.profile,
    title: getRankTitleForStars(totalStars),
  };

  saveRepository.save(nextData);
  return nextData;
}

export function recordBossVictory(
  current: SaveData,
  boss: BossBattleDefinition,
  earnedStars: number,
  timeRemainingSec: number
): SaveData {
  const existing = current.bossRecords?.[boss.id];
  const bestStars = Math.max(existing?.bestStars ?? 0, earnedStars);
  const bestTimeRemainingSec =
    existing?.bestTimeRemainingSec !== null && existing?.bestTimeRemainingSec !== undefined
      ? Math.max(existing.bestTimeRemainingSec, timeRemainingSec)
      : timeRemainingSec;

  const updatedBossRecords: Record<string, BossRecord> = {
    ...(current.bossRecords ?? {}),
    [boss.id]: {
      bossId: boss.id,
      worldId: boss.worldId,
      defeated: true,
      bestStars,
      bestTimeRemainingSec,
      defeatedAt: new Date().toISOString(),
    },
  };

  const unlockedLevelSet = new Set(current.unlockedLevelIds);
  if (boss.id === 'boss-forest-guardian') {
    unlockedLevelSet.add(6);
  } else if (boss.id === 'boss-ice-queen') {
    unlockedLevelSet.add(11);
  } else if (boss.id === 'boss-sand-king') {
    unlockedLevelSet.add(16);
  } else if (boss.id === 'boss-shadow-sovereign') {
    unlockedLevelSet.add(21);
  } else if (boss.id === 'boss-frost-sentinel') {
    unlockedLevelSet.add(26);
  } else if (boss.id === 'boss-crystal-archmage') {
    unlockedLevelSet.add(31);
  } else if (boss.id === 'boss-blizzard-valkyrie') {
    unlockedLevelSet.add(36);
  }

  const badges = Array.from(
    new Set([...(current.unlockedBadges ?? []), boss.badgeReward.id])
  );
  const cosmetics = Array.from(
    new Set([...(current.unlockedCosmetics ?? []), boss.cosmeticReward.id])
  );
  const conqueredWorlds = Array.from(
    new Set<WorldId>([
      ...(current.conqueredWorldIds ?? []).filter(
        (w) =>
          (w !== 'green-kingdom' ||
            hasDefeatedBoss4(current) ||
            boss.id === 'boss-shadow-sovereign') &&
          (w !== 'frozen-castle' ||
            hasDefeatedAuroraEmpress(current) ||
            boss.id === 'boss-aurora-empress')
      ),
      ...(boss.completesWorld ? [boss.worldId] : []),
    ])
  );
  const unlockedWorlds = Array.from(
    new Set<WorldId>([
      ...current.unlockedWorldIds,
      ...(boss.completesWorld && boss.nextWorldId ? [boss.nextWorldId] : []),
    ])
  );

  const nextData: SaveData = {
    ...current,
    unlockedLevelIds: Array.from(unlockedLevelSet).sort((a, b) => a - b),
    unlockedWorldIds: unlockedWorlds,
    bossRecords: updatedBossRecords,
    unlockedBadges: badges,
    unlockedCosmetics: cosmetics,
    conqueredWorldIds: conqueredWorlds,
  };

  const totalStars = getTotalStars(nextData);
  nextData.profile = {
    ...nextData.profile,
    title: getRankTitleForStars(totalStars),
  };

  saveRepository.save(nextData);
  return nextData;
}

export function updatePlayerSettings(
  current: SaveData,
  partial: Partial<PlayerSettings>
): SaveData {
  const updated: SaveData = {
    ...current,
    settings: {
      ...current.settings,
      ...partial,
    },
  };
  saveRepository.save(updated);
  return updated;
}

export function updatePlayerName(current: SaveData, name: string): SaveData {
  const trimmed = name.trim().slice(0, 24) || 'Wandering Tactician';
  const updated: SaveData = {
    ...current,
    profile: {
      ...current.profile,
      name: trimmed,
    },
  };
  saveRepository.save(updated);
  return updated;
}
