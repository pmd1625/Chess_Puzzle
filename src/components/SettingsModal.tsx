import { RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import React, { useState } from 'react';
import type { AIDifficulty, PlayerSettings } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PlayerSettings;
  playerName: string;
  onUpdateSettings: (partial: Partial<PlayerSettings>) => void;
  onUpdatePlayerName: (name: string) => void;
  onResetProgress: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  playerName,
  onUpdateSettings,
  onUpdatePlayerName,
  onResetProgress,
}) => {
  const [nameInput, setNameInput] = useState(playerName);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!isOpen) return null;

  const difficulties: { id: AIDifficulty; label: string; hint: string }[] = [
    { id: 'easy', label: 'Easy', hint: '1-ply lookahead' },
    { id: 'smart', label: 'Smart', hint: 'Default tactical defense' },
    { id: 'hard', label: 'Hard', hint: 'Deep search defense' },
  ];

  const handleSaveName = () => {
    onUpdatePlayerName(nameInput);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 pt-safe pb-safe px-safe"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto survival-swipe-y overscroll-contain rounded-3xl border border-emerald-700/40 bg-[#10221b] p-4 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-emerald-800/45">
          <h2 id="settings-title" className="font-display text-xl font-bold text-amber-100">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#163026] text-emerald-100 hover:bg-[#1e3f32] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Player Name */}
          <div>
            <label htmlFor="player-name-input" className="block text-xs font-semibold text-emerald-200/85 mb-2">
              Adventurer Name
            </label>
            <div className="flex gap-2">
              <input
                id="player-name-input"
                type="text"
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 min-h-[44px] rounded-xl border border-emerald-700/50 bg-[#0b1813] px-3.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleSaveName}
                className="min-h-[44px] rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300 transition whitespace-nowrap shrink-0"
              >
                Save
              </button>
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              className="w-full min-h-[48px] flex items-center justify-between rounded-xl border border-emerald-800/45 bg-[#132921] px-4 py-3 text-left hover:border-emerald-600/50 transition"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-emerald-50">
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-amber-300" />
                ) : (
                  <VolumeX className="w-4 h-4 text-emerald-300/60" />
                )}
                Sound Effects
              </span>
              <span
                className={`text-xs font-semibold ${
                  settings.soundEnabled ? 'text-emerald-300' : 'text-emerald-200/50'
                }`}
              >
                {settings.soundEnabled ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ showCoordinates: !settings.showCoordinates })}
              className="w-full min-h-[48px] flex items-center justify-between rounded-xl border border-emerald-800/45 bg-[#132921] px-4 py-3 text-left hover:border-emerald-600/50 transition"
            >
              <span className="text-sm font-medium text-emerald-50">Board Coordinates (a–h, 1–8)</span>
              <span
                className={`text-xs font-semibold ${
                  settings.showCoordinates ? 'text-emerald-300' : 'text-emerald-200/50'
                }`}
              >
                {settings.showCoordinates ? 'Visible' : 'Hidden'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ animationsEnabled: !settings.animationsEnabled })}
              className="w-full min-h-[48px] flex items-center justify-between rounded-xl border border-emerald-800/45 bg-[#132921] px-4 py-3 text-left hover:border-emerald-600/50 transition"
            >
              <span className="text-sm font-medium text-emerald-50">Board Animations</span>
              <span
                className={`text-xs font-semibold ${
                  settings.animationsEnabled ? 'text-emerald-300' : 'text-emerald-200/50'
                }`}
              >
                {settings.animationsEnabled ? 'On' : 'Reduced'}
              </span>
            </button>
          </div>

          {/* Opponent AI Difficulty */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-xs font-semibold text-emerald-200/85">Opponent AI Difficulty</span>
              <span className="text-xs text-emerald-300/65">Default: Smart</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {difficulties.map((diff) => {
                const active = settings.aiDifficulty === diff.id;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => onUpdateSettings({ aiDifficulty: diff.id })}
                    className={`min-h-[48px] rounded-xl border px-2 py-2 text-center transition ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 text-amber-100'
                        : 'border-emerald-800/45 bg-[#132921] text-emerald-200/75 hover:border-emerald-600/50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{diff.label}</div>
                    <div className="text-[10px] text-emerald-200/65 mt-0.5 truncate">{diff.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PWA Install & Reset Row */}
          <div className="pt-3 border-t border-emerald-800/45 flex flex-wrap items-center justify-between gap-3">
            <PWAInstallButton />
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/30 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-900/40 transition whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Progress
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition whitespace-nowrap"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] rounded-xl border border-emerald-700/45 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-900/40 transition"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
