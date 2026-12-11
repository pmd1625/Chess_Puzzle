import { Crown, Flag } from 'lucide-react';
import React from 'react';
import warroomBackdrop from '../assets/images/survival_warroom_bg_1796312078604.jpg';
import {
  PLAYER_FACTION_THEME,
  resolveUnitFactionTheme,
  type SurvivalFactionEmblem,
  type SurvivalFactionTheme,
} from '../data/survivalFactions';
import type {
  SurvivalOutpost,
  SurvivalPieceType,
  SurvivalTerrainType,
  SurvivalUnit,
} from '../types/survival';

export const SURVIVAL_WARROOM_BACKDROP = warroomBackdrop;

interface SurvivalUnitPortraitSvgProps {
  type: SurvivalPieceType;
  className?: string;
}

/**
 * Bespoke Dark Fantasy medieval heraldic unit illustrations for the Army Forge,
 * King Showcase, Socket Cards, and Outpost Armory Shop.
 */
const SurvivalUnitPortraitSvgComponent: React.FC<SurvivalUnitPortraitSvgProps> = ({
  type,
  className = 'w-12 h-12',
}) => {
  const uid = `sv-${type}`;

  return (
    <svg
      viewBox="0 0 80 80"
      className={`${className} select-none pointer-events-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-bg`} cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor={type === 'k' ? '#2c2516' : '#1b2421'} />
          <stop offset="68%" stopColor="#12161c" />
          <stop offset="100%" stopColor="#090b0f" />
        </radialGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3dc9a" />
          <stop offset="48%" stopColor="#c9a24d" />
          <stop offset="100%" stopColor="#7a5921" />
        </linearGradient>
        <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#eef2f6" />
          <stop offset="52%" stopColor="#9aa5b5" />
          <stop offset="100%" stopColor="#465161" />
        </linearGradient>
        <linearGradient id={`${uid}-emerald`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3c9871" />
          <stop offset="100%" stopColor="#1c4d39" />
        </linearGradient>
      </defs>

      {/* Beveled octagonal dark-fantasy medallion */}
      <polygon
        points="22,6 58,6 74,22 74,58 58,74 22,74 6,58 6,22"
        fill={`url(#${uid}-bg)`}
        stroke={`url(#${uid}-gold)`}
        strokeWidth="2.2"
      />
      <polygon
        points="24,10 56,10 70,24 70,56 56,70 24,70 10,56 10,24"
        fill="none"
        stroke="rgba(201,162,77,0.22)"
        strokeWidth="1"
      />

      {/* KING: Sovereign Crown & Crossed Greatsword */}
      {type === 'k' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Upright Greatsword behind crown */}
          <path d="M40 12v52" stroke={`url(#${uid}-steel)`} strokeWidth="4" />
          <path d="M38 16l2-5 2 5z" fill="#f3dc9a" />
          <path d="M30 51h20" stroke={`url(#${uid}-gold)`} strokeWidth="3.2" />
          <circle cx="40" cy="64" r="3.2" fill={`url(#${uid}-gold)`} />

          {/* Emerald Royal Mantle */}
          <path
            d="M21 56c3-9 9-14 19-14s16 5 19 14H21z"
            fill={`url(#${uid}-emerald)`}
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.6"
          />

          {/* Imperial Crown */}
          <path
            d="M22 40l-3-16 12 7 9-13 9 13 12-7-3 16H22z"
            fill={`url(#${uid}-gold)`}
            stroke="#2a1d08"
            strokeWidth="1.8"
          />
          <rect x="22" y="39" width="36" height="5" rx="1.5" fill={`url(#${uid}-gold)`} stroke="#2a1d08" strokeWidth="1.4" />
          <circle cx="40" cy="29" r="2.6" fill="#2e7d5b" stroke="#f3dc9a" strokeWidth="1" />
          <circle cx="29" cy="34" r="1.8" fill="#9e2a2b" />
          <circle cx="51" cy="34" r="1.8" fill="#9e2a2b" />
        </g>
      )}

      {/* PAWN: Vanguard Spearman Shield & Iron Helm */}
      {type === 'p' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Diagonal Spear */}
          <line x1="20" y1="62" x2="60" y2="18" stroke="#8c6b32" strokeWidth="2.8" />
          <path d="M56 16l7-2-2 7-5-5z" fill={`url(#${uid}-steel)`} stroke="#1a202c" strokeWidth="1.2" />

          {/* Heater Shield */}
          <path
            d="M25 27h30v17c0 11-15 19-15 19s-15-8-15-19V27z"
            fill={`url(#${uid}-emerald)`}
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.2"
          />
          <path d="M40 30v29M28 39h24" stroke={`url(#${uid}-gold)`} strokeWidth="2" opacity="0.85" />

          {/* Steel Kettle Helm Crest */}
          <path
            d="M31 27c0-6 4-10 9-10s9 4 9 10H31z"
            fill={`url(#${uid}-steel)`}
            stroke="#1a202c"
            strokeWidth="1.6"
          />
          <path d="M27 27h26" stroke={`url(#${uid}-gold)`} strokeWidth="2.2" />
        </g>
      )}

      {/* KNIGHT: Armoured Warhorse Charger & Lance Pennon */}
      {type === 'n' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Lance & Crimson/Emerald Pennon */}
          <line x1="22" y1="62" x2="22" y2="16" stroke={`url(#${uid}-gold)`} strokeWidth="2.6" />
          <path d="M23 17l15 5-15 5z" fill={`url(#${uid}-emerald)`} stroke={`url(#${uid}-gold)`} strokeWidth="1.2" />

          {/* Warhorse Silhouette in Steel Barding */}
          <path
            d="M28 60c0-10 5-15 9-20-3 1-7 1-9-1-2-1.5-2-4.5 0-6.5 3.5-4 7-7 11-9.5l2-5 5 3.5c6 1.5 11 7 12 15.5.8 6-.5 13-3.5 23H28z"
            fill={`url(#${uid}-steel)`}
            stroke="#151922"
            strokeWidth="1.8"
          />
          {/* Gold Chamfron & Bridle */}
          <path d="M35 28l9-3 4 9-9 4-4-10z" fill={`url(#${uid}-gold)`} opacity="0.9" stroke="#2a1d08" strokeWidth="1.2" />
          <circle cx="38" cy="27" r="1.8" fill="#12161c" />
        </g>
      )}

      {/* BISHOP: Runed Battle Mitre & Arcana Staff */}
      {type === 'b' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Tall Clerical Staff */}
          <line x1="56" y1="64" x2="56" y2="20" stroke={`url(#${uid}-gold)`} strokeWidth="2.8" />
          <circle cx="56" cy="17" r="4" fill={`url(#${uid}-emerald)`} stroke={`url(#${uid}-gold)`} strokeWidth="1.6" />

          {/* Pointed Mitre & Cloak */}
          <path
            d="M22 61c2-10 6-16 11-20h14c5 4 9 10 11 20H22z"
            fill={`url(#${uid}-emerald)`}
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.8"
          />
          <path
            d="M29 41c-4-7-2-16 11-24 13 8 15 17 11 24H29z"
            fill={`url(#${uid}-steel)`}
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.8"
          />
          <path d="M40 23v14M34 30h12" stroke={`url(#${uid}-gold)`} strokeWidth="2.2" />
        </g>
      )}

      {/* ROOK: Crenellated Siege Bastion Tower */}
      {type === 'r' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Twin flanking spears */}
          <line x1="20" y1="60" x2="20" y2="24" stroke={`url(#${uid}-gold)`} strokeWidth="2" opacity="0.8" />
          <line x1="60" y1="60" x2="60" y2="24" stroke={`url(#${uid}-gold)`} strokeWidth="2" opacity="0.8" />

          {/* Heavy Stone Tower */}
          <path d="M23 62h34l-3-7H26l-3 7z" fill={`url(#${uid}-gold)`} stroke="#241908" strokeWidth="1.6" />
          <path d="M27 55l2-24h22l2 24H27z" fill={`url(#${uid}-steel)`} stroke="#151922" strokeWidth="1.8" />
          {/* Battlements */}
          <path
            d="M23 31l2-13h6v5h5v-5h8v5h5v-5h6l2 13H23z"
            fill={`url(#${uid}-gold)`}
            stroke="#241908"
            strokeWidth="1.6"
          />
          {/* Arrow slit */}
          <rect x="38" y="37" width="4" height="12" rx="1" fill="#12161c" stroke={`url(#${uid}-gold)`} strokeWidth="1" />
        </g>
      )}

      {/* QUEEN: Imperial Diadem & Twin Royal Blades */}
      {type === 'q' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Twin Crossed Blades */}
          <path d="M20 60L58 18" stroke={`url(#${uid}-steel)`} strokeWidth="3.2" />
          <path d="M60 60L22 18" stroke={`url(#${uid}-steel)`} strokeWidth="3.2" />

          {/* Crimson-Emerald Royal Crest & Diadem */}
          <path
            d="M22 57l-5-24 12 9 11-18 11 18 12-9-5 24H22z"
            fill={`url(#${uid}-gold)`}
            stroke="#261907"
            strokeWidth="1.8"
          />
          <rect x="22" y="55" width="36" height="5" rx="1.5" fill={`url(#${uid}-emerald)`} stroke={`url(#${uid}-gold)`} strokeWidth="1.5" />
          <circle cx="40" cy="21" r="3" fill="#f3dc9a" stroke="#261907" strokeWidth="1.2" />
          <circle cx="28" cy="27" r="2.2" fill="#2e7d5b" />
          <circle cx="52" cy="27" r="2.2" fill="#2e7d5b" />
          <circle cx="40" cy="44" r="3.4" fill="#9e2a2b" stroke="#f3dc9a" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};

export const SurvivalUnitPortraitSvg = React.memo(SurvivalUnitPortraitSvgComponent);

interface SurvivalTerrainLayerProps {
  terrain: SurvivalTerrainType;
  isEven: boolean;
  isExplored: boolean;
  outpost?: SurvivalOutpost;
}

const TERRAIN_PALETTE: Record<SurvivalTerrainType, { even: string; odd: string }> = {
  grass: { even: '#213426', odd: '#1c2d21' },
  road: { even: '#4c3f31', odd: '#43372a' },
  forest_floor: { even: '#17281e', odd: '#14231a' },
  bush: { even: '#143321', odd: '#102a1b' },
  river: { even: '#12384c', odd: '#0f3042' },
  bridge: { even: '#675037', odd: '#5c4730' },
  wall: { even: '#2f343d', odd: '#282c34' },
  mountain: { even: '#23262d', odd: '#1e2027' },
  capture_pad: { even: '#3b301c', odd: '#322817' },
};

/**
 * Lightweight 2.5D top-down terrain layer rendered inside each explored tile.
 * Uses pure inline shapes without backdrop-blur so 48×38 maps scroll at 60fps.
 */
const SurvivalTerrainLayerComponent: React.FC<SurvivalTerrainLayerProps> = ({
  terrain,
  isEven,
  isExplored,
  outpost,
}) => {
  const palette = TERRAIN_PALETTE[terrain];
  const baseBg = isEven ? palette.even : palette.odd;

  return (
    <>
      <span
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundColor: baseBg }}
      />

      {isExplored && terrain === 'road' && (
        <span
          className="absolute inset-[14%] rounded-[2px] border border-[#6e5c47]/45 bg-[#5a4b3a]/35 pointer-events-none"
        />
      )}

      {isExplored && terrain === 'forest_floor' && (
        <svg viewBox="0 0 32 32" className="absolute inset-0 w-full h-full pointer-events-none opacity-40">
          <circle cx="9" cy="10" r="1.4" fill="#3a6b4c" />
          <circle cx="22" cy="21" r="1.6" fill="#3a6b4c" />
          <circle cx="23" cy="8" r="1" fill="#2c553b" />
        </svg>
      )}

      {isExplored && terrain === 'wall' && (
        <div className="absolute inset-[2px] rounded-[3px] bg-gradient-to-b from-[#555d6b] via-[#373d47] to-[#1e2229] border-t border-[#7a8496]/60 border-b-2 border-[#0b0d10]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] pointer-events-none">
          <div className="absolute inset-x-1 top-1 h-[2px] bg-[#191c22]/55" />
          <div className="absolute left-1/2 top-1 bottom-1 w-[1px] bg-[#191c22]/55" />
        </div>
      )}

      {isExplored && terrain === 'mountain' && (
        <svg viewBox="0 0 32 32" className="absolute inset-0 w-full h-full pointer-events-none">
          <polygon points="4,28 15,6 27,28" fill="#383e4a" stroke="#14171c" strokeWidth="1.2" />
          <polygon points="15,6 27,28 17,28" fill="#1e2229" />
          <polygon points="11,14 15,6 19,14 16,12 13,15" fill="#70798a" opacity="0.55" />
        </svg>
      )}

      {isExplored && terrain === 'river' && (
        <svg viewBox="0 0 32 32" className="absolute inset-0 w-full h-full pointer-events-none">
          <path d="M3 10 Q9 7 15 10 T29 10" fill="none" stroke="#4da3c9" strokeWidth="1.4" opacity="0.55" />
          <path d="M4 21 Q10 18 16 21 T28 21" fill="none" stroke="#3787ad" strokeWidth="1.3" opacity="0.45" />
        </svg>
      )}

      {isExplored && terrain === 'bridge' && (
        <div className="absolute inset-[3px] rounded-[2px] border-y-2 border-[#c9a24d]/70 bg-gradient-to-b from-[#826444] to-[#5a422b] shadow-inner pointer-events-none flex flex-col justify-evenly py-0.5">
          <span className="h-[1px] w-full bg-[#3d2b19]/70" />
          <span className="h-[1px] w-full bg-[#3d2b19]/70" />
        </div>
      )}

      {isExplored && terrain === 'bush' && (
        <svg viewBox="0 0 32 32" className="absolute inset-0 w-full h-full pointer-events-none">
          <circle cx="11" cy="18" r="6" fill="#1f4d32" stroke="#0d2417" strokeWidth="1.1" />
          <circle cx="21" cy="18" r="5.5" fill="#1b442c" stroke="#0d2417" strokeWidth="1.1" />
          <circle cx="16" cy="13" r="6.5" fill="#2c6b45" stroke="#133320" strokeWidth="1.1" />
          <circle cx="14.5" cy="11.5" r="2.2" fill="#469666" opacity="0.55" />
        </svg>
      )}

      {isExplored && terrain === 'capture_pad' && (
        <div
          className={`w-[74%] h-[74%] rounded-full border-2 flex items-center justify-center pointer-events-none relative ${
            outpost?.captured
              ? 'border-[#4aa87c] bg-[#2e7d5b]/30 shadow-[0_0_10px_rgba(46,125,91,0.4)]'
              : 'border-[#c9a24d] bg-[#9e2a2b]/25 shadow-[0_0_10px_rgba(158,42,43,0.35)]'
          }`}
        >
          <Flag
            className={`w-[48%] h-[48%] ${
              outpost?.captured ? 'text-[#7ce0b2]' : 'text-[#e2c074]'
            }`}
          />
        </div>
      )}
    </>
  );
};

export const SurvivalTerrainLayer = React.memo(SurvivalTerrainLayerComponent);

const FactionEmblemMark: React.FC<{
  emblem: SurvivalFactionEmblem;
  color: string;
}> = ({ emblem, color }) => {
  switch (emblem) {
    case 'crown':
      return <path d="M2 8.5L1.5 4l2.5 2L6 2.5 8 6l2.5-2L10 8.5H2z" fill={color} />;
    case 'sun':
      return (
        <>
          <circle cx="6" cy="6" r="2.4" fill={color} />
          <path d="M6 1v1.4M6 9.6V11M1 6h1.4M9.6 6H11M2.5 2.5l1 1M8.5 8.5l1 1M9.5 2.5l-1 1M3.5 8.5l-1 1" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case 'shield':
      return <path d="M2.5 2.2h7v3.6c0 2.5-3.5 4.2-3.5 4.2S2.5 8.3 2.5 5.8V2.2z" fill={color} />;
    case 'blade':
      return <path d="M2.2 9.8L9.8 2.2M4.5 2.2l5.3 5.3M2.2 7.5l2.3 2.3" stroke={color} strokeWidth="1.6" strokeLinecap="round" />;
    case 'star':
      return <polygon points="6,1.2 7.4,4.3 10.8,4.6 8.2,6.9 9,10.2 6,8.4 3,10.2 3.8,6.9 1.2,4.6 4.6,4.3" fill={color} />;
    case 'diamond':
      return <polygon points="6,1.5 10.2,6 6,10.5 1.8,6" fill={color} />;
    case 'rose':
      return (
        <>
          <circle cx="6" cy="6" r="2.2" fill={color} />
          <circle cx="6" cy="2.8" r="1.4" fill={color} opacity="0.85" />
          <circle cx="9" cy="6.2" r="1.4" fill={color} opacity="0.85" />
          <circle cx="3" cy="6.2" r="1.4" fill={color} opacity="0.85" />
          <circle cx="6" cy="9.2" r="1.4" fill={color} opacity="0.85" />
        </>
      );
    case 'citadel':
      return <path d="M2.5 10V3h2v1.6h3V3h2v7H2.5z" fill={color} />;
    case 'chevron':
    default:
      return <path d="M2.2 7.5L6 3.5l3.8 4" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />;
  }
};

interface SurvivalMiniatureSvgProps {
  type: SurvivalPieceType;
  faction: 'ally' | 'enemy';
  theme: SurvivalFactionTheme;
}

/**
 * Bespoke 2.5D Fantasy Chess Miniature artwork exclusive to CHESS SURVIVAL.
 * Leaves shared ChessPieceSvg untouched for CHESS QUEST and CHESS MERGE.
 * Player units remain crisp White & Gold; enemy units wear their outpost/faction colors.
 */
const SurvivalMiniatureSvg: React.FC<SurvivalMiniatureSvgProps> = React.memo(
  ({ type, faction, theme }) => {
    const uid = `sm-${faction}-${theme.id}-${type}`;
    const bodyGradId = `${uid}-body`;
    const trimGradId = `${uid}-trim`;

    return (
      <svg
        viewBox="0 0 64 64"
        className="relative z-10 w-full h-full -translate-y-[6%] drop-shadow-[0_4px_5px_rgba(0,0,0,0.75)] select-none pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bodyGradId} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor={theme.pieceBody[0]} />
            <stop offset="52%" stopColor={theme.pieceBody[1]} />
            <stop offset="100%" stopColor={theme.pieceBody[2]} />
          </linearGradient>

          <linearGradient id={trimGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={theme.pieceTrim[0]} />
            <stop offset="55%" stopColor={theme.pieceTrim[1]} />
            <stop offset="100%" stopColor={theme.pieceTrim[2]} />
          </linearGradient>
        </defs>

        {/* Sculpted Miniature Plinth */}
        <path
          d="M14 55h36l-3.5-7.5h-29L14 55z"
          fill={`url(#${trimGradId})`}
          stroke={theme.outline}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {type === 'p' && (
          <g stroke={theme.outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M21 47.5c2-7 3-13 3.5-17.5h15c.5 4.5 1.5 10.5 3.5 17.5H21z" fill={`url(#${bodyGradId})`} />
            <ellipse cx="32" cy="29.5" rx="10.5" ry="3.2" fill={`url(#${trimGradId})`} />
            <circle cx="32" cy="19" r="9.2" fill={`url(#${bodyGradId})`} />
            <path d="M27.5 15.5c1.5-2.2 4-2.8 6-2" fill="none" stroke={theme.rimHighlight} strokeWidth="1.7" />
            <circle cx="32" cy="29.5" r="2.2" fill={theme.gem} stroke={theme.outline} strokeWidth="1.2" />
          </g>
        )}

        {type === 'r' && (
          <g stroke={theme.outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M19 47.5l2.5-23.5h21l2.5 23.5H19z" fill={`url(#${bodyGradId})`} />
            <path
              d="M15 24l2-12h6.5v4.5h5V12h7v4.5h5V12H47l2 12H15z"
              fill={`url(#${trimGradId})`}
            />
            <rect x="29.5" y="29" width="5" height="12" rx="1.5" fill={theme.outline} />
            <line x1="21" y1="43" x2="43" y2="43" stroke={`url(#${trimGradId})`} strokeWidth="2" />
            <path d="M23 26v14" fill="none" stroke={theme.rimHighlight} strokeWidth="1.3" opacity="0.65" />
          </g>
        )}

        {type === 'n' && (
          <g stroke={theme.outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path
              d="M19 47.5c0-9.5 5-15 8.5-20-3.2 1-6.5 2-9.5.5-2.2-1.2-2.5-3.8-1-5.8 3.2-4.6 6.8-8.2 10.5-10.8L29 6.5l5.5 3.8c6.5 1.2 11.8 6.8 12.8 15 .8 6-.6 13-3.8 22.2H19z"
              fill={`url(#${bodyGradId})`}
            />
            <path d="M27 25l8.5-3 3.5 7.5-8 3.5-4-8z" fill={`url(#${trimGradId})`} />
            <circle cx="29" cy="18.5" r="1.9" fill={theme.gem} stroke="none" />
            <path d="M35 13c4.2 3.2 7 8.5 7 15" fill="none" stroke={theme.rimHighlight} strokeWidth="1.6" opacity="0.7" />
          </g>
        )}

        {type === 'b' && (
          <g stroke={theme.outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M20.5 47.5c1.2-8.2 2.8-13.5 4.2-17.5h14.6c1.4 4 3 9.3 4.2 17.5H20.5z" fill={`url(#${bodyGradId})`} />
            <path d="M22.5 30c-3.5-5.5-2.2-13.5 9.5-20.5 11.7 7 13 15 9.5 20.5h-19z" fill={`url(#${bodyGradId})`} />
            <circle cx="32" cy="8.2" r="3.4" fill={`url(#${trimGradId})`} />
            <line x1="27.5" y1="18" x2="36.5" y2="24.5" stroke={`url(#${trimGradId})`} strokeWidth="2.3" />
            <ellipse cx="32" cy="30.5" rx="10" ry="2.6" fill={`url(#${trimGradId})`} />
            <circle cx="32" cy="39" r="2.2" fill={theme.gem} stroke={theme.outline} strokeWidth="1.2" />
          </g>
        )}

        {type === 'q' && (
          <g stroke={theme.outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M17.5 47.5L12 19.5l11 9.5 9-17 9 17 11-9.5-5.5 28H17.5z" fill={`url(#${bodyGradId})`} />
            <path d="M18.5 41.5h27" stroke={`url(#${trimGradId})`} strokeWidth="3" />
            <circle cx="11.5" cy="17" r="2.9" fill={`url(#${trimGradId})`} />
            <circle cx="22.5" cy="15.5" r="2.7" fill={`url(#${trimGradId})`} />
            <circle cx="32" cy="9.5" r="3.5" fill={`url(#${trimGradId})`} />
            <circle cx="41.5" cy="15.5" r="2.7" fill={`url(#${trimGradId})`} />
            <circle cx="52.5" cy="17" r="2.9" fill={`url(#${trimGradId})`} />
            <circle cx="32" cy="33" r="3.1" fill={theme.gem} stroke={theme.outline} strokeWidth="1.3" />
          </g>
        )}

        {type === 'k' && (
          <g stroke={theme.outline} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M32 3.5v11.5M26.2 8.5h11.6" stroke={`url(#${trimGradId})`} strokeWidth="3.6" />
            <path
              d="M17 47.5l-3.8-17c-1-5.5 2.8-10.2 8.2-10.2 3.8 0 7.2 2.2 10.6 5.5 3.4-3.3 6.8-5.5 10.6-5.5 5.4 0 9.2 4.7 8.2 10.2l-3.8 17H17z"
              fill={`url(#${bodyGradId})`}
            />
            <rect x="18" y="40.5" width="28" height="4.8" rx="1.6" fill={`url(#${trimGradId})`} />
            <circle cx="32" cy="31.5" r="3.4" fill={theme.gem} stroke={theme.outline} strokeWidth="1.4" />
            <path d="M20 25c2.2-1.2 4.8-1 6.8.5" fill="none" stroke={theme.rimHighlight} strokeWidth="1.5" opacity="0.75" />
          </g>
        )}
      </svg>
    );
  }
);

interface SurvivalBattlefieldPieceProps {
  unit: SurvivalUnit;
  outposts?: SurvivalOutpost[];
  factionTheme?: SurvivalFactionTheme;
  isSelected: boolean;
  justArrived: boolean;
}

/**
 * 2.5D Tabletop chess miniature with grounded cast shadow, sculpted faction pedestal,
 * crisp silhouette, heraldic emblem badge, and unmistakable King & selection distinction.
 */
const SurvivalBattlefieldPieceComponent: React.FC<SurvivalBattlefieldPieceProps> = ({
  unit,
  outposts = [],
  factionTheme,
  isSelected,
  justArrived,
}) => {
  const isAlly = unit.faction === 'ally';
  const isKing = unit.type === 'k';
  const theme =
    factionTheme ??
    (isAlly ? PLAYER_FACTION_THEME : resolveUnitFactionTheme(unit, outposts));

  return (
    <div
      className={`relative z-10 w-[92%] h-[92%] flex items-center justify-center transition-transform duration-150 ${
        isSelected ? 'scale-[1.13] -translate-y-[4%]' : ''
      } ${justArrived ? 'animate-survival-arrive' : ''}`}
    >
      {/* Grounded 2.5D Southeast Cast Shadow */}
      <span className="absolute bottom-[2%] left-[14%] right-[7%] h-[25%] rounded-full bg-black/58 blur-[1.5px] pointer-events-none" />

      {/* Royal Aura for Allied King & Enemy Sovereigns */}
      {isKing && (
        <span
          className="absolute -inset-[2%] rounded-full pointer-events-none"
          style={{
            border: `1.5px solid ${theme.light}`,
            boxShadow: `0 0 12px ${theme.primary}80`,
            background: `radial-gradient(circle, ${theme.primary}30 0%, transparent 72%)`,
          }}
        />
      )}

      {/* 2.5D Sculpted Faction Pedestal */}
      <span
        className="absolute bottom-[5%] inset-x-[7%] h-[33%] rounded-full pointer-events-none"
        style={{
          background: `linear-gradient(180deg, ${theme.pedestal[0]} 0%, ${theme.pedestal[1]} 100%)`,
          border: `${isKing ? 2 : 1.5}px solid ${theme.pedestalBorder}`,
          boxShadow: `0 3px 7px rgba(0,0,0,0.48)`,
        }}
      />

      {/* Luminous Selection Ring */}
      {isSelected && (
        <span className="absolute -inset-[7%] rounded-full border-2 border-[#fff3be] shadow-[0_0_14px_rgba(245,216,122,0.95)] animate-survival-select pointer-events-none" />
      )}

      {/* Bespoke 2.5D Fantasy Miniature */}
      <SurvivalMiniatureSvg type={unit.type} faction={unit.faction} theme={theme} />

      {/* Heraldic Faction Emblem (avoids relying on color alone for enemy factions) */}
      {!isAlly && (
        <span
          className="absolute bottom-[1%] left-0 z-20 w-3.5 h-3.5 rounded-full flex items-center justify-center shadow pointer-events-none"
          style={{
            backgroundColor: theme.dark,
            border: `1.2px solid ${theme.light}`,
          }}
        >
          <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" aria-hidden="true">
            <FactionEmblemMark emblem={theme.emblem} color={theme.light} />
          </svg>
        </span>
      )}

      {/* King / Final Boss Crown Emblem */}
      {isKing && (
        <span
          className="absolute -top-1 -right-0.5 z-20 w-4 h-4 rounded-full flex items-center justify-center shadow-md"
          style={{
            backgroundColor: isAlly ? '#2a1d08' : theme.dark,
            border: `1.4px solid ${theme.light}`,
          }}
        >
          <Crown
            className="w-2.5 h-2.5"
            style={{ color: isAlly ? '#ffe282' : theme.light }}
          />
        </span>
      )}
    </div>
  );
};

export const SurvivalBattlefieldPiece = React.memo(SurvivalBattlefieldPieceComponent);
