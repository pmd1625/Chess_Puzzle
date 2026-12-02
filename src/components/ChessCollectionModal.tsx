import type { PieceSymbol } from 'chess.js';
import { X } from 'lucide-react';
import React, { useState } from 'react';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PieceInfo {
  type: PieceSymbol;
  name: string;
  value: string;
  movement: string;
  tacticalRole: string;
}

const PIECES: PieceInfo[] = [
  {
    type: 'k',
    name: 'King',
    value: 'Royal Objective',
    movement: 'Moves one square in any direction. Can castle with an unmoved Rook.',
    tacticalRole:
      'Protect your White King at all costs and coordinate your army to checkmate the Black King.',
  },
  {
    type: 'q',
    name: 'Queen',
    value: '9 Points',
    movement: 'Slides any number of squares horizontally, vertically, or diagonally.',
    tacticalRole:
      'Your strongest attacker. Pairs cleanly with Bishops and Rooks for direct checkmate batteries.',
  },
  {
    type: 'r',
    name: 'Rook',
    value: '5 Points',
    movement: 'Slides any number of squares along ranks and files.',
    tacticalRole:
      'Controls open files and delivers lethal back-rank checkmates when enemy pawns trap their King.',
  },
  {
    type: 'b',
    name: 'Bishop',
    value: '3 Points',
    movement: 'Slides any number of squares diagonally on its starting square color.',
    tacticalRole:
      'Supports long-range diagonal mates and shields attacking pieces from afar.',
  },
  {
    type: 'n',
    name: 'Knight',
    value: '3 Points',
    movement: 'Jumps in an L-shape (two squares then one perpendicular). Can leap over pieces.',
    tacticalRole:
      'Excels at forks and smothered mates where the enemy King is hemmed in by its own pieces.',
  },
  {
    type: 'p',
    name: 'Pawn',
    value: '1 Point',
    movement: 'Advances one square forward (two on first move), captures diagonally, promotes on rank 8.',
    tacticalRole:
      'Seals escape squares around the enemy King and promotes into a Queen or Rook if it reaches the end.',
  },
];

export const ChessCollectionModal: React.FC<ChessCollectionModalProps> = ({ isOpen, onClose }) => {
  const [previewColor, setPreviewColor] = useState<'w' | 'b'>('w');

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 pt-safe pb-safe px-safe"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-title"
    >
      <div className="w-full max-w-2xl max-h-[calc(100dvh-2rem)] flex flex-col rounded-3xl border border-emerald-700/40 bg-[#10221b] shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-emerald-800/45">
          <div className="min-w-0">
            <h2 id="collection-title" className="font-display text-lg sm:text-xl font-bold text-amber-100">
              Chess Collection
            </h2>
            <p className="text-xs text-emerald-200/75 mt-0.5">
              White Guild vs. Black Shadow Forces · Standard Chess Rules
            </p>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#091511] border border-emerald-800/50">
              <button
                type="button"
                onClick={() => setPreviewColor('w')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap min-h-[40px] ${
                  previewColor === 'w'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-emerald-200/75 hover:text-white'
                }`}
              >
                White
              </button>
              <button
                type="button"
                onClick={() => setPreviewColor('b')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap min-h-[40px] ${
                  previewColor === 'b'
                    ? 'bg-emerald-600 text-white'
                    : 'text-emerald-200/75 hover:text-white'
                }`}
              >
                Black
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Chess Collection"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#163026] text-emerald-100 hover:bg-[#1e3f32] transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {PIECES.map((piece) => (
            <div
              key={piece.type}
              className="flex items-start gap-3.5 rounded-2xl border border-emerald-800/45 bg-[#132921] p-3.5"
            >
              <div className="w-14 h-14 shrink-0 rounded-xl bg-[#0d1c16] border border-emerald-700/35 p-2 flex items-center justify-center">
                <ChessPieceSvg type={piece.type} color={previewColor} />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-display text-base font-bold text-amber-100">{piece.name}</h3>
                  <span className="text-xs text-emerald-300/75 font-medium">· {piece.value}</span>
                </div>
                <p className="text-xs text-emerald-100/80 mt-1 leading-relaxed">{piece.movement}</p>
                <p className="text-xs text-amber-200/80 mt-1.5 leading-relaxed">{piece.tacticalRole}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
