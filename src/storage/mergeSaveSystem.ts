import { createEmptyMergeStats, MERGE_PIECE_TYPES } from '../engine/chessMergeEngine';
import { MERGE_LEVELS } from '../data/mergeLevels';
import type { MergeLevelRecord, MergePieceType, MergeSaveData } from '../types/merge';

const MERGE_STORAGE_KEY = 'chess_merge_save_v1';

export function createDefaultMergeSaveData(): MergeSaveData {
  return {
    version: 1,
    unlockedLevelIds: [1],
    highestUnlockedLevelId: 1,
    levelRecords: {},
    stats: createEmptyMergeStats(),
  };
}

class LocalMergeSaveRepository {
  load(): MergeSaveData {
    const fallback = createDefaultMergeSaveData();
    if (typeof window === 'undefined') return fallback;

    try {
      const raw = window.localStorage.getItem(MERGE_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<MergeSaveData>;

      const unlocked = Array.isArray(parsed.unlockedLevelIds) && parsed.unlockedLevelIds.length > 0
        ? Array.from(
            new Set([
              1,
              ...parsed.unlockedLevelIds.filter(
                (id) => Number.isInteger(id) && id >= 1 && id <= MERGE_LEVELS.length
              ),
            ])
          ).sort((a, b) => a - b)
        : [1];

      const highestUnlocked = Math.max(
        1,
        ...unlocked,
        typeof parsed.highestUnlockedLevelId === 'number' ? parsed.highestUnlockedLevelId : 1
      );

      const collected = { ...createEmptyMergeStats().collectedByType };
      if (parsed.stats?.collectedByType) {
        for (const t of MERGE_PIECE_TYPES) {
          collected[t] = Number(parsed.stats.collectedByType[t] ?? 0);
        }
      }

      return {
        version: 1,
        unlockedLevelIds: unlocked,
        highestUnlockedLevelId: Math.min(MERGE_LEVELS.length, highestUnlocked),
        levelRecords: parsed.levelRecords ?? {},
        stats: {
          totalScore: Number(parsed.stats?.totalScore ?? 0),
          totalMatches: Number(parsed.stats?.totalMatches ?? 0),
          totalUpgrades: Number(parsed.stats?.totalUpgrades ?? 0),
          totalMatch5Skills: Number(parsed.stats?.totalMatch5Skills ?? 0),
          collectedByType: collected,
        },
      };
    } catch {
      return fallback;
    }
  }

  save(data: MergeSaveData): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(MERGE_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  reset(): MergeSaveData {
    const fresh = createDefaultMergeSaveData();
    this.save(fresh);
    return fresh;
  }
}

export const mergeSaveRepository = new LocalMergeSaveRepository();

export function getMergeTotalStars(saveData: MergeSaveData): number {
  return Object.values(saveData.levelRecords).reduce(
    (sum, rec) => sum + (rec.stars || 0),
    0
  );
}

export function getMergeCompletedCount(saveData: MergeSaveData): number {
  return Object.values(saveData.levelRecords).filter((rec) => rec.completed).length;
}

export function isMergeLevelUnlocked(saveData: MergeSaveData, levelId: number): boolean {
  return saveData.unlockedLevelIds.includes(levelId);
}

export function recordMergeLevelResult(
  current: MergeSaveData,
  params: {
    levelId: number;
    won: boolean;
    score: number;
    stars: number;
    matchesTriggered: number;
    upgradesCreated: number;
    match5SkillsTriggered: number;
    collectedByType: Record<MergePieceType, number>;
  }
): MergeSaveData {
  const {
    levelId,
    won,
    score,
    stars,
    matchesTriggered,
    upgradesCreated,
    match5SkillsTriggered,
    collectedByType,
  } = params;

  const existing: MergeLevelRecord | undefined = current.levelRecords[levelId];
  const updatedRecords: Record<number, MergeLevelRecord> = {
    ...current.levelRecords,
  };

  if (won) {
    updatedRecords[levelId] = {
      levelId,
      completed: true,
      stars: Math.max(existing?.stars ?? 0, stars),
      bestScore: Math.max(existing?.bestScore ?? 0, score),
      lastPlayedAt: new Date().toISOString(),
    };
  } else if (existing) {
    updatedRecords[levelId] = {
      ...existing,
      bestScore: Math.max(existing.bestScore, score),
      lastPlayedAt: new Date().toISOString(),
    };
  }

  const unlockedSet = new Set(current.unlockedLevelIds);
  if (won && levelId < MERGE_LEVELS.length) {
    unlockedSet.add(levelId + 1);
  }
  const unlockedSorted = Array.from(unlockedSet).sort((a, b) => a - b);

  const nextCollected = { ...current.stats.collectedByType };
  for (const t of MERGE_PIECE_TYPES) {
    nextCollected[t] = (nextCollected[t] ?? 0) + (collectedByType[t] ?? 0);
  }

  const nextSave: MergeSaveData = {
    version: 1,
    unlockedLevelIds: unlockedSorted,
    highestUnlockedLevelId: Math.max(1, ...unlockedSorted),
    levelRecords: updatedRecords,
    stats: {
      totalScore: current.stats.totalScore + score,
      totalMatches: current.stats.totalMatches + matchesTriggered,
      totalUpgrades: current.stats.totalUpgrades + upgradesCreated,
      totalMatch5Skills: current.stats.totalMatch5Skills + match5SkillsTriggered,
      collectedByType: nextCollected,
    },
  };

  mergeSaveRepository.save(nextSave);
  return nextSave;
}
