import { BookOpen, Crown, Grid3x3, Play, Settings, Star, Swords, Trophy } from 'lucide-react';
import React, { useState } from 'react';
import { MENU_BACKDROP_URL } from '../data/worlds';
import { getMergeCompletedCount, getMergeTotalStars } from '../storage/mergeSaveSystem';
import { getCompletedLevelCount, getTotalStars } from '../storage/saveSystem';
import type { SaveData } from '../types/game';
import type { MergeSaveData } from '../types/merge';
import type { SurvivalSaveData } from '../types/survival';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PWAInstallButton } from './PWAInstallButton';
import { SURVIVAL_WARROOM_BACKDROP, SurvivalUnitPortraitSvg } from './SurvivalArt';

interface MainMenuProps {
  saveData: SaveData;
  mergeSaveData: MergeSaveData;
  survivalSaveData: SurvivalSaveData;
  onPlay: () => void;
  onPlayMerge: () => void;
  onPlaySurvival: () => void;
  onOpenCollection: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  saveData,
  mergeSaveData,
  survivalSaveData,
  onPlay,
  onPlayMerge,
  onPlaySurvival,
  onOpenCollection,
  onOpenSettings,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const totalStars = getTotalStars(saveData);
  const completedCount = getCompletedLevelCount(saveData);
  const mergeStars = getMergeTotalStars(mergeSaveData);
  const mergeCompleted = getMergeCompletedCount(mergeSaveData);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto survival-swipe-y overscroll-contain bg-[#0a1511] flex flex-col justify-between">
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
              {totalStars + mergeStars}
            </span>
            <span className="text-emerald-500/50" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-emerald-100 font-mono-nums whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-emerald-400" />
              {completedCount + mergeCompleted} Cleared
            </span>
          </div>
        </div>
      </header>

      {/* Main Focal Hero & Triple Mode Selection */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 px-safe py-5 landscape:py-3 sm:py-8 max-w-6xl w-full mx-auto">
        <div className="w-full max-w-4xl text-center flex flex-col items-center">
          {/* Emblem */}
          <div className="w-16 h-16 sm:w-20 sm:h-20 landscape:w-14 landscape:h-14 lg:landscape:w-20 lg:landscape:h-20 rounded-2xl border border-amber-400/40 bg-gradient-to-b from-[#173126]/95 to-[#0c1a14]/95 p-2.5 sm:p-3 shadow-[0_18px_40px_rgba(0,0,0,0.6)] backdrop-blur-md flex items-center justify-center mb-3 sm:mb-4 landscape:mb-2">
            <ChessPieceSvg type="q" color="w" />
          </div>

          <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-wide text-amber-100 drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] text-balance">
            CHESS QUEST
          </h1>
          <p className="mt-1.5 sm:mt-2 text-sm sm:text-base font-medium text-emerald-100/90 tracking-wide">
            Chọn chế độ phiêu lưu của bạn
          </p>

          {/* Triple Mode Selector Cards */}
          <div className="mt-5 sm:mt-6 w-full grid grid-cols-1 md:grid-cols-3 gap-3 text-left">
            <button
              type="button"
              onClick={onPlay}
              className="group rounded-2xl border border-amber-400/50 bg-gradient-to-b from-[#173328]/95 to-[#0d1f18]/95 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.5)] hover:border-amber-300 active:scale-[0.98] transition flex flex-col justify-between gap-3 min-h-[124px]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Giải Đố Cờ Vua
                  </span>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white mt-0.5">
                    CHESS QUEST
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <Swords className="w-5 h-5 text-amber-300" />
                </div>
              </div>

              <p className="text-xs text-emerald-100/80 leading-relaxed">
                Chiếu hết Vua địch trong giới hạn nước đi và chinh phục các Boss vương quốc.
              </p>

              <div className="pt-2 border-t border-emerald-700/40 flex items-center justify-between text-xs font-semibold">
                <span className="font-mono-nums text-amber-300 inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {totalStars} · {completedCount} màn
                </span>
                <span className="inline-flex items-center gap-1 text-amber-200 group-hover:translate-x-0.5 transition-transform">
                  <Play className="w-3.5 h-3.5 fill-amber-300" />
                  Vào chơi
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onPlayMerge}
              className="group rounded-2xl border border-cyan-400/50 bg-gradient-to-b from-[#112e3b]/95 to-[#091a24]/95 p-4 shadow-[0_12px_28px_rgba(6,182,212,0.2)] hover:border-cyan-300 active:scale-[0.98] transition flex flex-col justify-between gap-3 min-h-[124px]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                    Ghép Quân 8×8
                  </span>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white mt-0.5">
                    CHESS MERGE
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-xl bg-cyan-400/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
                  <Grid3x3 className="w-5 h-5 text-cyan-300" />
                </div>
              </div>

              <p className="text-xs text-sky-100/80 leading-relaxed">
                Hoán đổi & ghép 3–5 quân cờ, nâng cấp Hậu/Vua và kích hoạt kỹ năng quét bàn cờ.
              </p>

              <div className="pt-2 border-t border-cyan-700/40 flex items-center justify-between text-xs font-semibold">
                <span className="font-mono-nums text-cyan-300 inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {mergeStars} · {mergeCompleted} màn
                </span>
                <span className="inline-flex items-center gap-1 text-cyan-200 group-hover:translate-x-0.5 transition-transform">
                  <Play className="w-3.5 h-3.5 fill-cyan-300" />
                  Vào chơi
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onPlaySurvival}
              className="group relative overflow-hidden rounded-2xl border border-[#8c6b32]/80 bg-gradient-to-b from-[#171b22]/95 to-[#0d1015]/98 p-4 shadow-[0_14px_32px_rgba(0,0,0,0.65)] hover:border-[#e2c074] active:scale-[0.98] transition flex flex-col justify-between gap-3 min-h-[124px]"
            >
              <img
                src={SURVIVAL_WARROOM_BACKDROP}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="absolute inset-0 w-full h-full object-cover opacity-20 group-hover:opacity-30 transition-opacity pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#e2c074]">
                    Viễn Chinh Sinh Tồn
                  </span>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#f7f2e7] mt-0.5">
                    CHESS SURVIVAL
                  </h2>
                </div>
                <div className="w-11 h-11 shrink-0">
                  <SurvivalUnitPortraitSvg type="k" className="w-full h-full" />
                </div>
              </div>

              <p className="relative z-10 text-xs text-[#cdc6b8] leading-relaxed">
                Tự tuyển đội hình 8 hộ tống, dẫn Vua vượt chiến trường 40×30+, chiếm tiền đồn và hạ Vua Đen.
              </p>

              <div className="relative z-10 pt-2 border-t border-[#8c6b32]/35 flex items-center justify-between text-xs font-semibold">
                <span className="font-mono-nums text-[#e2c074] inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-[#c9a24d]" />
                  Vùng {survivalSaveData.unlockedStageId}/5 · {survivalSaveData.stageStartSnapshot.gold}g
                </span>
                <span className="inline-flex items-center gap-1 text-[#f2d68a] group-hover:translate-x-0.5 transition-transform">
                  <Play className="w-3.5 h-3.5 fill-[#e2c074]" />
                  Xuất quân
                </span>
              </div>
            </button>
          </div>

          {/* Secondary Action Stack */}
          <div className="mt-4 sm:mt-5 w-full max-w-sm space-y-2.5">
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
          <span>Chess Quest · Chess Merge · Chess Survival</span>
          <span aria-hidden="true">·</span>
          <span>Ba chế độ độc lập</span>
        </div>
      </footer>
    </div>
  );
};
