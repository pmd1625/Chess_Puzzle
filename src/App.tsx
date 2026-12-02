import { useEffect, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { BossBattleScreen } from './components/BossBattleScreen';
import { ChessCollectionModal } from './components/ChessCollectionModal';
import { MainMenu } from './components/MainMenu';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PuzzleGameScreen } from './components/PuzzleGameScreen';
import { SettingsModal } from './components/SettingsModal';
import { WorldMap } from './components/WorldMap';
import { getBossBattleById, getBossBattleForWorld } from './data/bosses';
import { getLevelById, getNextPlayableLevelId } from './data/levels';
import {
  areLevels6To10Completed,
  areLevels11To15Completed,
  areLevels16To20Completed,
  hasDefeatedBoss1,
  hasDefeatedBoss2,
  hasDefeatedBoss3,
  hasDefeatedBoss4,
  isLevelUnlockedInSave,
  recordBossVictory,
  recordLevelCompletion,
  saveRepository,
  updatePlayerName,
  updatePlayerSettings,
} from './storage/saveSystem';
import type {
  BossBattleDefinition,
  PlayerSettings,
  PuzzleLevel,
  SaveData,
  ScreenRoute,
  WorldId,
} from './types/game';

export default function App() {
  const [saveData, setSaveData] = useState<SaveData>(() => saveRepository.load());
  const [route, setRoute] = useState<ScreenRoute>('menu');
  const [selectedWorldId, setSelectedWorldId] = useState<WorldId | null>(null);
  const [activeLevel, setActiveLevel] = useState<PuzzleLevel | null>(null);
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
      setSelectedWorldId('green-kingdom');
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

  return (
    <div className="min-h-[100dvh] bg-[#0b1612] text-[#f4efe4]">
      {route === 'menu' && (
        <MainMenu
          saveData={saveData}
          onPlay={() => {
            soundEngine.playClick();
            setSelectedWorldId(null);
            setRoute('world-map');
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
            nextStageLabel={nextStage ? `Next Stage · Stage ${nextStage.orderInWorld}` : undefined}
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
