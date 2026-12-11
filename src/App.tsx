import { useEffect, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { BossBattleScreen } from './components/BossBattleScreen';
import { ChessCollectionModal } from './components/ChessCollectionModal';
import { ChessMergeMap } from './components/ChessMergeMap';
import { ChessMergeScreen } from './components/ChessMergeScreen';
import { ChessSurvivalScreen } from './components/ChessSurvivalScreen';
import { MainMenu } from './components/MainMenu';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PuzzleGameScreen } from './components/PuzzleGameScreen';
import { SettingsModal } from './components/SettingsModal';
import { WorldMap } from './components/WorldMap';
import { getBossBattleById, getBossBattleForWorld } from './data/bosses';
import { getLevelById, getNextPlayableLevelId } from './data/levels';
import { getMergeLevelById } from './data/mergeLevels';
import {
  isMergeLevelUnlocked,
  mergeSaveRepository,
  recordMergeLevelResult,
} from './storage/mergeSaveSystem';
import {
  areLevels6To10Completed,
  areLevels11To15Completed,
  areLevels16To20Completed,
  areLevels21To25Completed,
  areLevels26To30Completed,
  areLevels31To35Completed,
  areLevels36To40Completed,
  hasDefeatedAuroraEmpress,
  hasDefeatedBlizzardValkyrie,
  hasDefeatedBoss1,
  hasDefeatedBoss2,
  hasDefeatedBoss3,
  hasDefeatedBoss4,
  hasDefeatedCrystalArchmage,
  hasDefeatedFrostSentinel,
  isLevelUnlockedInSave,
  recordBossVictory,
  recordLevelCompletion,
  saveRepository,
  updatePlayerName,
  updatePlayerSettings,
} from './storage/saveSystem';
import { survivalSaveRepository } from './storage/survivalSaveSystem';
import type {
  BossBattleDefinition,
  PlayerSettings,
  PuzzleLevel,
  SaveData,
  ScreenRoute,
  WorldId,
} from './types/game';
import type { MergeLevelDefinition, MergePieceType, MergeSaveData } from './types/merge';
import type { SurvivalSaveData } from './types/survival';

export default function App() {
  const [saveData, setSaveData] = useState<SaveData>(() => saveRepository.load());
  const [mergeSaveData, setMergeSaveData] = useState<MergeSaveData>(() =>
    mergeSaveRepository.load()
  );
  const [survivalSaveData, setSurvivalSaveData] = useState<SurvivalSaveData>(() =>
    survivalSaveRepository.load()
  );
  const [route, setRoute] = useState<ScreenRoute>('menu');
  const [selectedWorldId, setSelectedWorldId] = useState<WorldId | null>(null);
  const [activeLevel, setActiveLevel] = useState<PuzzleLevel | null>(null);
  const [activeMergeLevel, setActiveMergeLevel] = useState<MergeLevelDefinition | null>(null);
  const [activeBossBattle, setActiveBossBattle] = useState<BossBattleDefinition | null>(null);
  const [isCollectionOpen, setIsCollectionOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    soundEngine.setEnabled(saveData.settings.soundEnabled);
  }, [saveData.settings.soundEnabled]);

  const handleSelectLevel = (level: PuzzleLevel) => {
    if (level.isDevelopmentPlaceholder) return;
    if (!isLevelUnlockedInSave(saveData, level.id)) return;
    soundEngine.playClick();
    setActiveLevel(level);
    setRoute('puzzle');
  };

  const handleLevelVictory = (levelId: number, stars: number, movesUsed: number) => {
    const nextPlayableId = getNextPlayableLevelId(levelId);
    setSaveData((prev) =>
      recordLevelCompletion(prev, levelId, stars, movesUsed, nextPlayableId)
    );
  };

  const canAdvanceToLevelId = (levelId: number): boolean => {
    if (levelId >= 36) return hasDefeatedBoss4(saveData) && hasDefeatedBlizzardValkyrie(saveData);
    if (levelId >= 31) return hasDefeatedBoss4(saveData) && hasDefeatedCrystalArchmage(saveData);
    if (levelId >= 26) return hasDefeatedBoss4(saveData) && hasDefeatedFrostSentinel(saveData);
    if (levelId >= 21) return hasDefeatedBoss4(saveData);
    if (levelId >= 16) return hasDefeatedBoss3(saveData);
    if (levelId >= 11) return hasDefeatedBoss2(saveData);
    if (levelId >= 6) return hasDefeatedBoss1(saveData);
    return true;
  };

  const handleSelectNextLevel = (nextLevelId: number) => {
    const next = getLevelById(nextLevelId);
    const allowed =
      next &&
      !next.isDevelopmentPlaceholder &&
      canAdvanceToLevelId(next.id);
    if (allowed) {
      soundEngine.playClick();
      setActiveLevel(next);
      setRoute('puzzle');
    } else {
      setSelectedWorldId(next?.worldId ?? activeLevel?.worldId ?? 'green-kingdom');
      setRoute('world-map');
    }
  };

  const handleUpdateSettings = (partial: Partial<PlayerSettings>) => {
    setSaveData((prev) => updatePlayerSettings(prev, partial));
  };

  const handleUpdatePlayerName = (name: string) => {
    soundEngine.playClick();
    setSaveData((prev) => updatePlayerName(prev, name));
  };

  const handleStartBossBattle = (worldId: WorldId, bossId?: string) => {
    const boss = bossId ? getBossBattleById(bossId) : getBossBattleForWorld(worldId);
    if (!boss) return;
    soundEngine.playClick();
    setActiveBossBattle(boss);
    setRoute('boss-battle');
  };

  const handleBossVictory = (starsEarned: number, timeRemainingSec: number) => {
    if (!activeBossBattle) return;
    setSaveData((prev) =>
      recordBossVictory(prev, activeBossBattle, starsEarned, timeRemainingSec)
    );
  };

  const handleResetProgress = () => {
    soundEngine.playClick();
    const fresh = saveRepository.reset();
    setSaveData(fresh);
    setActiveLevel(null);
    setActiveBossBattle(null);
    setSelectedWorldId(null);
    setRoute('menu');
    setIsSettingsOpen(false);
  };

  const handleSelectMergeLevel = (level: MergeLevelDefinition) => {
    if (!isMergeLevelUnlocked(mergeSaveData, level.id)) return;
    soundEngine.playClick();
    setActiveMergeLevel(level);
    setRoute('merge-play');
  };

  const handleMergeLevelComplete = (result: {
    levelId: number;
    won: boolean;
    score: number;
    stars: number;
    matchesTriggered: number;
    upgradesCreated: number;
    match5SkillsTriggered: number;
    collectedByType: Record<MergePieceType, number>;
  }) => {
    setMergeSaveData((prev) => recordMergeLevelResult(prev, result));
  };

  const handleNextMergeLevel = () => {
    if (!activeMergeLevel) return;
    const next = getMergeLevelById(activeMergeLevel.id + 1);
    if (next) {
      soundEngine.playClick();
      setActiveMergeLevel(next);
      setRoute('merge-play');
    } else {
      setRoute('merge-map');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0b1612] text-[#f4efe4]">
      {route === 'menu' && (
        <MainMenu
          saveData={saveData}
          mergeSaveData={mergeSaveData}
          survivalSaveData={survivalSaveData}
          onPlay={() => {
            soundEngine.playClick();
            setSelectedWorldId(null);
            setRoute('world-map');
          }}
          onPlayMerge={() => {
            soundEngine.playClick();
            setRoute('merge-map');
          }}
          onPlaySurvival={() => {
            soundEngine.playClick();
            setRoute('survival');
          }}
          onOpenCollection={() => {
            soundEngine.playClick();
            setIsCollectionOpen(true);
          }}
          onOpenSettings={() => {
            soundEngine.playClick();
            setIsSettingsOpen(true);
          }}
        />
      )}

      {route === 'survival' && (
        <ChessSurvivalScreen
          saveData={survivalSaveData}
          onUpdateSaveData={setSurvivalSaveData}
          onBackToMenu={() => {
            soundEngine.playClick();
            setRoute('menu');
          }}
        />
      )}

      {route === 'merge-map' && (
        <ChessMergeMap
          saveData={mergeSaveData}
          onSelectLevel={handleSelectMergeLevel}
          onBackToMenu={() => {
            soundEngine.playClick();
            setRoute('menu');
          }}
          onSwitchToQuest={() => {
            soundEngine.playClick();
            setSelectedWorldId(null);
            setRoute('world-map');
          }}
        />
      )}

      {route === 'merge-play' && activeMergeLevel && (
        <ChessMergeScreen
          level={activeMergeLevel}
          settings={saveData.settings}
          hasNextLevel={Boolean(getMergeLevelById(activeMergeLevel.id + 1))}
          onUpdateSettings={handleUpdateSettings}
          onLevelComplete={handleMergeLevelComplete}
          onNextLevel={handleNextMergeLevel}
          onExitToMap={() => {
            soundEngine.playClick();
            setRoute('merge-map');
          }}
        />
      )}

      {route === 'world-map' && (
        <WorldMap
          saveData={saveData}
          selectedWorldId={selectedWorldId}
          onSelectWorld={(worldId) => {
            soundEngine.playClick();
            setSelectedWorldId(worldId);
          }}
          onBackToMenu={() => {
            soundEngine.playClick();
            setSelectedWorldId(null);
            setRoute('menu');
          }}
          onSelectLevel={handleSelectLevel}
          onStartBossBattle={handleStartBossBattle}
        />
      )}

      {route === 'puzzle' && activeLevel && (() => {
        const nextBossTarget =
          activeLevel.id === 5 && !hasDefeatedBoss1(saveData)
            ? { label: 'Next Stage · Boss 1', bossId: 'boss-forest-guardian' }
            : activeLevel.id === 10 &&
              areLevels6To10Completed(saveData) &&
              !hasDefeatedBoss2(saveData)
            ? { label: 'Next Stage · Boss 2', bossId: 'boss-ice-queen' }
            : activeLevel.id === 15 &&
              areLevels11To15Completed(saveData) &&
              !hasDefeatedBoss3(saveData)
            ? { label: 'Next Stage · Boss 3', bossId: 'boss-sand-king' }
            : activeLevel.id === 20 &&
              areLevels16To20Completed(saveData) &&
              !hasDefeatedBoss4(saveData)
            ? { label: 'Next Stage · Boss 4', bossId: 'boss-shadow-sovereign' }
            : activeLevel.id === 25 &&
              areLevels21To25Completed(saveData) &&
              !hasDefeatedFrostSentinel(saveData)
            ? { label: 'Next Stage · Frost Boss 1', bossId: 'boss-frost-sentinel' }
            : activeLevel.id === 30 &&
              areLevels26To30Completed(saveData) &&
              !hasDefeatedCrystalArchmage(saveData)
            ? { label: 'Next Stage · Frost Boss 2', bossId: 'boss-crystal-archmage' }
            : activeLevel.id === 35 &&
              areLevels31To35Completed(saveData) &&
              !hasDefeatedBlizzardValkyrie(saveData)
            ? { label: 'Next Stage · Frost Boss 3', bossId: 'boss-blizzard-valkyrie' }
            : activeLevel.id === 40 &&
              areLevels36To40Completed(saveData) &&
              !hasDefeatedAuroraEmpress(saveData)
            ? { label: 'Next Stage · Empress Borealis', bossId: 'boss-aurora-empress' }
            : null;

        return (
          <PuzzleGameScreen
            level={activeLevel}
            settings={saveData.settings}
            canAdvanceToNextLevel={(() => {
              const nextId = getNextPlayableLevelId(activeLevel.id);
              if (nextId === null) return false;
              return canAdvanceToLevelId(nextId);
            })()}
            nextBossLabel={nextBossTarget?.label}
            onAdvanceToNextBoss={
              nextBossTarget
                ? () => handleStartBossBattle(activeLevel.worldId, nextBossTarget.bossId)
                : undefined
            }
            onLevelVictory={handleLevelVictory}
            onSelectNextLevel={handleSelectNextLevel}
            onExitToWorldMap={() => {
              soundEngine.playClick();
              setSelectedWorldId(activeLevel.worldId);
              setRoute('world-map');
            }}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        );
      })()}

      {route === 'boss-battle' && activeBossBattle && (() => {
        const nextLevelIdAfterBoss =
          activeBossBattle.id === 'boss-forest-guardian'
            ? 6
            : activeBossBattle.id === 'boss-ice-queen'
            ? 11
            : activeBossBattle.id === 'boss-sand-king'
            ? 16
            : activeBossBattle.id === 'boss-shadow-sovereign'
            ? 21
            : activeBossBattle.id === 'boss-frost-sentinel'
            ? 26
            : activeBossBattle.id === 'boss-crystal-archmage'
            ? 31
            : activeBossBattle.id === 'boss-blizzard-valkyrie'
            ? 36
            : null;
        const nextStage =
          nextLevelIdAfterBoss !== null ? getLevelById(nextLevelIdAfterBoss) : undefined;
        const canAdvanceAfterBoss =
          nextStage &&
          !nextStage.isDevelopmentPlaceholder &&
          isLevelUnlockedInSave(saveData, nextStage.id);

        return (
          <BossBattleScreen
            boss={activeBossBattle}
            settings={saveData.settings}
            nextStageLabel={
              nextStage
                ? activeBossBattle.id === 'boss-shadow-sovereign'
                  ? `Enter Frozen Castle · Level ${nextStage.id}`
                  : `Next Stage · Level ${nextStage.id}`
                : undefined
            }
            onAdvanceToNextStage={
              canAdvanceAfterBoss
                ? () => {
                    setActiveBossBattle(null);
                    setActiveLevel(nextStage);
                    setRoute('puzzle');
                  }
                : undefined
            }
            onBossVictory={handleBossVictory}
            onExitToWorldMap={() => {
              soundEngine.playClick();
              setSelectedWorldId(activeBossBattle.worldId);
              setRoute('world-map');
            }}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        );
      })()}

      <ChessCollectionModal
        isOpen={isCollectionOpen}
        onClose={() => {
          soundEngine.playClick();
          setIsCollectionOpen(false);
        }}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          soundEngine.playClick();
          setIsSettingsOpen(false);
        }}
        settings={saveData.settings}
        playerName={saveData.profile.name}
        onUpdateSettings={handleUpdateSettings}
        onUpdatePlayerName={handleUpdatePlayerName}
        onResetProgress={handleResetProgress}
      />

      <OfflineIndicator />
    </div>
  );
}
