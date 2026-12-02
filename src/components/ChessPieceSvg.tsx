import type { Color, PieceSymbol } from 'chess.js';
import React from 'react';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: Color;
  className?: string;
}

const ChessPieceSvgComponent: React.FC<ChessPieceSvgProps> = ({ type, color, className = 'w-full h-full' }) => {
  const isWhite = color === 'w';
  const fillMain = isWhite ? 'url(#whitePieceGrad)' : 'url(#blackPieceGrad)';
  const strokeMain = isWhite ? '#4a3520' : '#0f172a';
  const detailStroke = isWhite ? '#b47d2a' : '#7dd3a8';
  const detailFill = isWhite ? '#f59e0b' : '#34d399';

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] select-none pointer-events-none`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="whitePieceGrad" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="55%" stopColor="#f3e6cf" />
          <stop offset="100%" stopColor="#d4b98d" />
        </linearGradient>
        <linearGradient id="blackPieceGrad" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="50%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#090f1a" />
        </linearGradient>
      </defs>

      {/* Subtle 2.5D pedestal shadow */}
      <ellipse cx="32" cy="56" rx="18" ry="4" fill="rgba(0,0,0,0.32)" />

      {type === 'p' && (
        <g stroke={strokeMain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M19 53h26l-2.5-6H21.5L19 53z" fill={fillMain} />
          <path d="M23 47c2-7 3-13 3-17h12c0 4 1 10 3 17H23z" fill={fillMain} />
          <ellipse cx="32" cy="29" rx="9" ry="3" fill={detailFill} stroke={strokeMain} strokeWidth="1.6" />
          <circle cx="32" cy="19" r="8.5" fill={fillMain} />
          <path d="M28 16.5c1.2-2 3.5-2.5 5.2-1.8" fill="none" stroke={isWhite ? '#ffffff' : '#94a3b8'} strokeWidth="1.6" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={strokeMain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M16 54h32l-3-7H19l-3 7z" fill={fillMain} />
          <path d="M21 47l2-23h18l2 23H21z" fill={fillMain} />
          <path d="M17 24l2-11h6v4h4v-4h6v4h4v-4h6l2 11H17z" fill={fillMain} />
          <line x1="22" y1="30" x2="42" y2="30" stroke={detailStroke} strokeWidth="1.8" />
          <line x1="21" y1="42" x2="43" y2="42" stroke={detailStroke} strokeWidth="1.8" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={strokeMain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M16 54h32l-3-7H19l-3 7z" fill={fillMain} />
          <path
            d="M21 47c0-9 5-14 8-19-3 1-6 2-9 1-2-1-2.5-3.5-1-5.5 3-4.5 6.5-8 10-10.5l1.5-4.5 5 3.5c6 1 11 6.5 12 14.5.7 5.5-.5 12-3.5 20.5H21z"
            fill={fillMain}
          />
          <circle cx="29" cy="21" r="1.7" fill={detailFill} stroke="none" />
          <path d="M35 16c4 3 6.5 8 6.5 14" fill="none" stroke={detailStroke} strokeWidth="1.8" />
        </g>
      )}

      {type === 'b' && (
        <g stroke={strokeMain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M17 54h30l-3-7H20l-3 7z" fill={fillMain} />
          <path d="M22 47c1-8 2.5-13 4-17h12c1.5 4 3 9 4 17H22z" fill={fillMain} />
          <path d="M24 30c-3-5-2-12 8-18 10 6 11 13 8 18H24z" fill={fillMain} />
          <circle cx="32" cy="9.5" r="3.2" fill={detailFill} />
          <line x1="28" y1="19" x2="36" y2="25" stroke={detailStroke} strokeWidth="2" />
          <line x1="24" y1="31" x2="40" y2="31" stroke={detailStroke} strokeWidth="1.8" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={strokeMain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M15 54h34l-3.5-7H18.5L15 54z" fill={fillMain} />
          <path d="M19 47L14 21l10 9 8-16 8 16 10-9-5 26H19z" fill={fillMain} />
          <circle cx="13.5" cy="18.5" r="2.8" fill={detailFill} />
          <circle cx="24" cy="17" r="2.6" fill={detailFill} />
          <circle cx="32" cy="11.5" r="3.2" fill={detailFill} />
          <circle cx="40" cy="17" r="2.6" fill={detailFill} />
          <circle cx="50.5" cy="18.5" r="2.8" fill={detailFill} />
          <path d="M20 42h24" stroke={detailStroke} strokeWidth="2" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={strokeMain} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M32 6v10M27 10.5h10" stroke={detailFill} strokeWidth="3.2" />
          <path d="M15 54h34l-3.5-7H18.5L15 54z" fill={fillMain} />
          <path
            d="M19 47l-3-16c-1-5 2.5-9.5 7.5-9.5 3.5 0 6.5 2 8.5 5 2-3 5-5 8.5-5 5 0 8.5 4.5 7.5 9.5l-3 16H19z"
            fill={fillMain}
          />
          <path d="M21 42h22" stroke={detailStroke} strokeWidth="2" />
          <circle cx="32" cy="31" r="2.6" fill={detailFill} stroke={strokeMain} strokeWidth="1.4" />
        </g>
      )}
    </svg>
  );
};

export const ChessPieceSvg = React.memo(ChessPieceSvgComponent);
