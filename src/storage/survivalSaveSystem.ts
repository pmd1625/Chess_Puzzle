import { createInitialSurvivalSnapshot, SURVIVAL_STAGES } from '../data/survivalCampaign';
import type {
  SurvivalGameState,
  SurvivalPieceType,
  SurvivalSaveData,
  SurvivalStageSnapshot,
} from '../types/survival';

const STORAGE_KEY = 'chess_survival_save_v2';
const CURRENT_VERSION = 2;

export function createDefaultSurvivalSaveData(): SurvivalSaveData {
  return {
    version: CURRENT_VERSION,
    unlockedStageId: 1,
    completedStageIds: [],
    campaignCompleted: false,
    armyConfigured: false,
    stageStartSnapshot: createInitialSurvivalSnapshot(),
    activeStageState: null,
  };
}

function sanitizeSaveData(raw: unknown): SurvivalSaveData {
  const base = createDefaultSurvivalSaveData();
  if (!raw || typeof raw !== 'object') return base;
  const parsed = raw as Partial<SurvivalSaveData>;

  const rawActive = parsed.activeStageState ?? null;
  const normalizedActive = rawActive
    ? {
        ...rawActive,
        units: Array.isArray(rawActive.units)
          ? rawActive.units.map((u) => ({
              ...u,
              patrolAnchor:
                u.patrolAnchor ?? (u.faction === 'enemy' && !u.outpostId ? { ...u.coord } : undefined),
            }))
          : [],
        combat: rawActive.combat
          ? {
              ...rawActive.combat,
              disengagementRounds:
                typeof rawActive.combat.disengagementRounds === 'number'
                  ? rawActive.combat.disengagementRounds
                  : 0,
              disengagementCountdownActive: Boolean(rawActive.combat.disengagementCountdownActive),
              allyActedInCurrentDisengageRound: Boolean(
                rawActive.combat.allyActedInCurrentDisengageRound
              ),
              enemyActedInCurrentDisengageRound: Boolean(
                rawActive.combat.enemyActedInCurrentDisengageRound
              ),
              enemyRetreating: Boolean(rawActive.combat.enemyRetreating),
            }
          : null,
        outposts: Array.isArray(rawActive.outposts)
          ? rawActive.outposts.map((op) => ({
              ...op,
              commandAreaTiles: Array.isArray(op.commandAreaTiles) ? op.commandAreaTiles : [],
              assaultActive:
                typeof op.assaultActive === 'boolean' ? op.assaultActive : Boolean(op.captured),
            }))
          : [],
      }
    : null;

  return {
    version: CURRENT_VERSION,
    unlockedStageId:
      typeof parsed.unlockedStageId === 'number' && parsed.unlockedStageId >= 1
        ? Math.min(parsed.unlockedStageId, SURVIVAL_STAGES.length)
        : base.unlockedStageId,
    completedStageIds: Array.isArray(parsed.completedStageIds)
      ? parsed.completedStageIds.filter((id): id is number => typeof id === 'number')
      : [],
    campaignCompleted: Boolean(parsed.campaignCompleted),
    armyConfigured: Boolean(parsed.armyConfigured),
    stageStartSnapshot:
      parsed.stageStartSnapshot &&
      typeof parsed.stageStartSnapshot.gold === 'number' &&
      Array.isArray(parsed.stageStartSnapshot.alliedRoster)
        ? parsed.stageStartSnapshot
        : base.stageStartSnapshot,
    activeStageState: normalizedActive,
  };
}

export const survivalSaveRepository = {
  load(): SurvivalSaveData {
    if (typeof window === 'undefined') return createDefaultSurvivalSaveData();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createDefaultSurvivalSaveData();
        this.save(fresh);
        return fresh;
      }
      const clean = sanitizeSaveData(JSON.parse(raw));
      this.save(clean);
      return clean;
    } catch {
      const fresh = createDefaultSurvivalSaveData();
      this.save(fresh);
      return fresh;
    }
  },

  save(data: SurvivalSaveData): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota issues
    }
  },

  reset(): SurvivalSaveData {
    const fresh = createDefaultSurvivalSaveData();
    this.save(fresh);
    return fresh;
  },
};

export function updateInitialArmySetup(
  saveData: SurvivalSaveData,
  snapshot: SurvivalStageSnapshot,
  armyConfigured: boolean
): SurvivalSaveData {
  const next: SurvivalSaveData = {
    ...saveData,
    armyConfigured,
    stageStartSnapshot: snapshot,
  };
  survivalSaveRepository.save(next);
  return next;
}

export function saveActiveSurvivalProgress(
  saveData: SurvivalSaveData,
  activeState: SurvivalGameState | null
): SurvivalSaveData {
  const next: SurvivalSaveData = {
    ...saveData,
    armyConfigured: true,
    activeStageState: activeState,
  };
  survivalSaveRepository.save(next);
  return next;
}

/**
 * Restarts ONLY the current large stage using the saved snapshot at the start
 * of that stage (preserving gold/roster entering the stage and keeping earlier
 * completed stages intact; prevents gold farming).
 */
export function restartCurrentSurvivalStage(saveData: SurvivalSaveData): SurvivalSaveData {
  const next: SurvivalSaveData = {
    ...saveData,
    activeStageState: null,
  };
  survivalSaveRepository.save(next);
  return next;
}

/**
 * Advances to the next campaign stage with exact surviving gold and surviving allied units.
 * Completed stages remain non-replayable to prevent repeated Gold farming.
 */
export function completeSurvivalStageAndAdvance(
  saveData: SurvivalSaveData,
  finishedState: SurvivalGameState
): SurvivalSaveData {
  const completedSet = new Set(saveData.completedStageIds);
  completedSet.add(finishedState.stageId);

  const survivingRoster: Array<{ id: string; type: SurvivalPieceType }> = finishedState.units
    .filter((u) => u.faction === 'ally')
    .map((u) => ({ id: u.id, type: u.type }));

  const hasNextStage = finishedState.stageId < SURVIVAL_STAGES.length;
  const nextStageId = hasNextStage ? finishedState.stageId + 1 : finishedState.stageId;

  const next: SurvivalSaveData = {
    ...saveData,
    unlockedStageId: Math.max(saveData.unlockedStageId, nextStageId),
    completedStageIds: Array.from(completedSet),
    campaignCompleted: saveData.campaignCompleted || finishedState.isFinalStage,
    armyConfigured: true,
    stageStartSnapshot: {
      stageId: nextStageId,
      gold: finishedState.gold,
      alliedRoster: survivingRoster,
    },
    activeStageState: null,
  };

  survivalSaveRepository.save(next);
  return next;
}
