import { BookOpen, Crown, Play, Settings, Star, Trophy } from 'lucide-react';
import React, { useState } from 'react';
import { MENU_BACKDROP_URL } from '../data/worlds';
import { getCompletedLevelCount, getTotalStars } from '../storage/saveSystem';
import type { SaveData } from '../types/game';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PWAInstallButton } from './PWAInstallButton';

interface MainMenuProps {
  saveData: SaveData;
  onPlay: () => void;
  onOpenCollection: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  saveData,
  onPlay,
  onOpenCollection,
  onOpenSettings,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const totalStars = getTotalStars(saveData);
  const completedCount = getCompletedLevelCount(saveData);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto bg-[#0a1511] flex flex-col justify-between">
      {/* Fantasy Kingdom Backdrop */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {!imgFailed ? (
          <img
            src={MENU_BACKDROP_URL}
            alt="Enchanted forest castle of Chess Quest"
            referrerPolicy="no-referrer"
            loading="eager"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-emerald-950 via-[#0d2219] to-[#08100d]" />
        )}
        {/* Measured scrim for >= 4.5:1 text legibility */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#07110d]/85 via-[#091712]/65 to-[#060d0a]/95" />
      </div>

      {/* Top Profile & Progress Bar */}
      <header className="relative z-10 pt-safe px-safe px-4 sm:px-8 pt-3 sm:pt-4 flex items-center justify-between gap-2.5 sm:gap-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-amber-400/35 bg-[#12261e]/90 p-1.5 flex items-center justify-center shrink-0 shadow-lg backdrop-blur-md">
            <ChessPieceSvg type="k" color="w" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-amber-50 truncate">{saveData.profile.name}</p>
            <p className="text-[11px] sm:text-xs text-emerald-200/75 truncate">{saveData.profile.title}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 rounded-xl border border-amber-400/25 bg-[#0f1f18]/85 px-2.5 sm:px-3.5 py-1.5 sm:py-2 backdrop-blur-md shadow-md">
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-amber-300 font-mono-nums">
              <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-amber-400 text-amber-400" />
              {totalStars}
            </span>
            <span className="text-emerald-500/50" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-emerald-100 font-mono-nums whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-emerald-400" />
              {completedCount} Cleared
            </span>
          </div>
        </div>
      </header>

      {/* Main Focal Hero & Actions */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 px-safe py-6 landscape:py-3 sm:py-8 max-w-5xl w-full mx-auto">
        <div className="w-full max-w-lg text-center flex flex-col items-center">
          {/* Emblem */}
          <div className="w-16 h-16 sm:w-22 sm:h-22 landscape:w-14 landscape:h-14 lg:landscape:w-22 lg:landscape:h-22 rounded-2xl border border-amber-400/40 bg-gradient-to-b from-[#173126]/95 to-[#0c1a14]/95 p-2.5 sm:p-3 shadow-[0_18px_40px_rgba(0,0,0,0.6)] backdrop-blur-md flex items-center justify-center mb-3.5 sm:mb-5 landscape:mb-2">
            <ChessPieceSvg type="q" color="w" />
          </div>

          <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-wide text-amber-100 drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] text-balance">
            CHESS QUEST
          </h1>
          <p className="mt-1.5 sm:mt-2.5 text-sm sm:text-lg font-medium text-emerald-100/90 tracking-wide">
            A Strategic Puzzle Adventure
          </p>
          <p className="mt-2 sm:mt-3 text-xs sm:text-sm text-emerald-100/75 max-w-md leading-relaxed landscape:hidden sm:landscape:block">
            Command your White pieces across enchanted kingdoms and checkmate the enemy King within the move limit.
          </p>

          {/* Primary Action Stack */}
          <div className="mt-6 landscape:mt-4 sm:mt-8 w-full max-w-xs space-y-2.5 sm:space-y-3">
            <button
              type="button"
              onClick={onPlay}
              className="w-full min-h-[52px] sm:min-h-[54px] rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 font-display text-lg font-bold tracking-wide shadow-[0_10px_28px_rgba(245,158,11,0.35)] hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] transition flex items-center justify-center gap-2.5"
            >
              <Play className="w-5 h-5 fill-slate-950" />
              <span>Play</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onOpenCollection}
                className="min-h-[48px] rounded-xl border border-emerald-500/30 bg-[#12241d]/90 backdrop-blur-md px-3 py-2.5 text-sm font-semibold text-emerald-50 hover:bg-[#193127] active:scale-[0.98] transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Collection</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[48px] rounded-xl border border-emerald-500/30 bg-[#12241d]/90 backdrop-blur-md px-3 py-2.5 text-sm font-semibold text-emerald-50 hover:bg-[#193127] active:scale-[0.98] transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Settings className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Settings</span>
              </button>
            </div>

            <div className="pt-1 flex justify-center">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 pb-safe px-safe px-5 pb-3 sm:pb-4 text-center">
        <div className="inline-flex items-center gap-2 text-xs text-emerald-200/65">
          <Crown className="w-3.5 h-3.5 text-amber-400/80" />
          <span>World 1: Green Kingdom</span>
          <span aria-hidden="true">·</span>
          <span>Standard Chess Rules</span>
        </div>
      </footer>
    </div>
  );
};
