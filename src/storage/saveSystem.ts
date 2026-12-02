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
              (boss3Defeated || id < 16)
          ),
          ...(boss1Defeated ? [6] : []),
          ...(boss2Defeated ? [11] : []),
          ...(boss3Defeated ? [16] : []),
        ])
      ).sort((a, b) => a - b);

      const rawConquered = Array.isArray(parsed.conqueredWorldIds) ? parsed.conqueredWorldIds : [];
      const sanitizedConquered = Array.from(
        new Set<WorldId>([
          ...rawConquered.filter((w) => w !== 'green-kingdom' || boss4Defeated),
          ...(boss4Defeated ? (['green-kingdom'] as WorldId[]) : []),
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
        unlockedWorldIds:
          Array.isArray(parsed.unlockedWorldIds) && parsed.unlockedWorldIds.length > 0
            ? Array.from(new Set<WorldId>(['green-kingdom', ...parsed.unlockedWorldIds]))
            : fallback.unlockedWorldIds,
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

export function isLevelUnlockedInSave(saveData: SaveData, levelId: number): boolean {
  if (levelId >= 6 && levelId <= 10 && !hasDefeatedBoss1(saveData)) {
    return false;
  }
  if (levelId >= 11 && levelId <= 15 && !hasDefeatedBoss2(saveData)) {
    return false;
  }
  if (levelId >= 16 && !hasDefeatedBoss3(saveData)) {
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
  const unlockedSet = new Set(current.unlockedLevelIds);
  if (nextPlayableLevelId !== null) {
    const gatedBehindBoss1 = nextPlayableLevelId >= 6 && nextPlayableLevelId <= 10 && !boss1Defeated;
    const gatedBehindBoss2 = nextPlayableLevelId >= 11 && nextPlayableLevelId <= 15 && !boss2Defeated;
    const gatedBehindBoss3 = nextPlayableLevelId >= 16 && !boss3Defeated;
    if (!gatedBehindBoss1 && !gatedBehindBoss2 && !gatedBehindBoss3) {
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
        (w) => w !== 'green-kingdom' || hasDefeatedBoss4(current) || Boolean(boss.completesWorld)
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
