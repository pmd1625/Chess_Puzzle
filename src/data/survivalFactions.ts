import type { SurvivalOutpost, SurvivalUnit } from '../types/survival';

export type SurvivalFactionEmblem =
  | 'crown'
  | 'sun'
  | 'shield'
  | 'blade'
  | 'star'
  | 'diamond'
  | 'rose'
  | 'citadel'
  | 'chevron';

export interface SurvivalFactionTheme {
  id: string;
  label: string;
  emblem: SurvivalFactionEmblem;
  /** Main heraldic accent color (banners, trims, outpost markers, minimap objective) */
  primary: string;
  /** Bright highlight shade of the primary color */
  light: string;
  /** Deep shadow shade of the primary color */
  dark: string;
  /** Subtle RGBA wash used for outpost settlement ground/courtyard accents */
  territoryTint: string;
  /** Primary chess piece body gradient stops [top, mid, bottom] */
  pieceBody: [string, string, string];
  /** Secondary trim/plinth gradient stops [top, mid, bottom] */
  pieceTrim: [string, string, string];
  /** Sculpted 2.5D pedestal gradient stops [top, bottom] */
  pedestal: [string, string];
  /** Pedestal border color */
  pedestalBorder: string;
  /** Gem / centerpiece accent */
  gem: string;
  /** Outline stroke */
  outline: string;
  /** Rim specular highlight */
  rimHighlight: string;
}

/**
 * Player Faction: Pure Ivory White & Antique Gold.
 * Player units ALWAYS retain this theme regardless of terrain or outpost.
 */
export const PLAYER_FACTION_THEME: SurvivalFactionTheme = {
  id: 'ally-white-gold',
  label: 'Đồng Minh · Trắng Vàng',
  emblem: 'crown',
  primary: '#e5be5c',
  light: '#fff9e6',
  dark: '#8f6920',
  territoryTint: 'rgba(229, 190, 92, 0.14)',
  pieceBody: ['#fffef9', '#f2e4c2', '#c8a86a'],
  pieceTrim: ['#fcebaf', '#d4a644', '#86601e'],
  pedestal: ['#f8eed6', '#a8874c'],
  pedestalBorder: '#f4d378',
  gem: '#f7dc7d',
  outline: '#2b1e0a',
  rimHighlight: '#ffffff',
};

const ENEMY_OUTPOST_FACTION_PALETTES: Record<string, SurvivalFactionTheme> = {
  amber: {
    id: 'enemy-amber',
    label: 'Công Tước Hổ Phách',
    emblem: 'sun',
    primary: '#d4841c',
    light: '#f5b85c',
    dark: '#7d460a',
    territoryTint: 'rgba(212, 132, 28, 0.16)',
    pieceBody: ['#6d5336', '#463320', '#24190e'],
    pieceTrim: ['#f5b95c', '#d4841c', '#7c4509'],
    pedestal: ['#d4841c', '#5e3407'],
    pedestalBorder: '#f3be6b',
    gem: '#ffbe55',
    outline: '#170f06',
    rimHighlight: '#e8c491',
  },
  sapphire: {
    id: 'enemy-sapphire',
    label: 'Vệ Binh Lam Ngọc',
    emblem: 'shield',
    primary: '#2f6ec4',
    light: '#6ea6f0',
    dark: '#193b6e',
    territoryTint: 'rgba(47, 110, 196, 0.16)',
    pieceBody: ['#435470', '#2a3548', '#151b26'],
    pieceTrim: ['#78aff5', '#2f6ec4', '#183b6e'],
    pedestal: ['#3372c9', '#163561'],
    pedestalBorder: '#82b5f5',
    gem: '#6ab0ff',
    outline: '#0d1421',
    rimHighlight: '#b8d3f7',
  },
  crimson: {
    id: 'enemy-crimson',
    label: 'Quân Đoàn Huyết Kỳ',
    emblem: 'blade',
    primary: '#bf3436',
    light: '#ec7375',
    dark: '#691719',
    territoryTint: 'rgba(191, 52, 54, 0.16)',
    pieceBody: ['#61383c', '#3c2124', '#1d0f11'],
    pieceTrim: ['#ee7678', '#bf3436', '#691719'],
    pedestal: ['#bf3436', '#591416'],
    pedestalBorder: '#f08284',
    gem: '#ff6669',
    outline: '#17090a',
    rimHighlight: '#e3b2b4',
  },
  amethyst: {
    id: 'enemy-amethyst',
    label: 'Hội Tử Tinh',
    emblem: 'star',
    primary: '#8246bf',
    light: '#b988ed',
    dark: '#45206b',
    territoryTint: 'rgba(130, 70, 191, 0.16)',
    pieceBody: ['#55446b', '#362a47', '#1b1426'],
    pieceTrim: ['#be91f0', '#8246bf', '#45206b'],
    pedestal: ['#8246bf', '#3f1e63'],
    pedestalBorder: '#c59bf2',
    gem: '#c38aff',
    outline: '#120b1a',
    rimHighlight: '#d3bcf0',
  },
  teal: {
    id: 'enemy-teal',
    label: 'Hải Vệ Lam Lục',
    emblem: 'diamond',
    primary: '#1f8794',
    light: '#5ac4d1',
    dark: '#0f474f',
    territoryTint: 'rgba(31, 135, 148, 0.16)',
    pieceBody: ['#3b595e', '#23383c', '#111d20'],
    pieceTrim: ['#60cad6', '#1f8794', '#0e444b'],
    pedestal: ['#1f8794', '#0e4249'],
    pedestalBorder: '#70d2de',
    gem: '#5de0ef',
    outline: '#09171a',
    rimHighlight: '#afe2e8',
  },
  rose: {
    id: 'enemy-rose',
    label: 'Thiết Kỵ Tường Vi',
    emblem: 'rose',
    primary: '#b33974',
    light: '#e377ab',
    dark: '#5e1a3b',
    territoryTint: 'rgba(179, 57, 116, 0.16)',
    pieceBody: ['#5c3b4c', '#3b2430', '#1d1017'],
    pieceTrim: ['#e67cb0', '#b33974', '#5e1a3b'],
    pedestal: ['#b33974', '#571836'],
    pedestalBorder: '#ea8ab9',
    gem: '#ff70b8',
    outline: '#170a11',
    rimHighlight: '#e6b8cf',
  },
  citadel: {
    id: 'enemy-citadel',
    label: 'Hắc Vương Thành Trì',
    emblem: 'citadel',
    primary: '#a8222a',
    light: '#eb636b',
    dark: '#4d0b10',
    territoryTint: 'rgba(168, 34, 42, 0.2)',
    pieceBody: ['#433c4a', '#26212b', '#120f16'],
    pieceTrim: ['#e6656c', '#a8222a', '#520c11'],
    pedestal: ['#9c1e26', '#3d090d'],
    pedestalBorder: '#f2b868',
    gem: '#ff4d57',
    outline: '#0e0910',
    rimHighlight: '#cbbdd6',
  },
};

export const ENEMY_RAIDER_FACTION_THEME: SurvivalFactionTheme = {
  id: 'enemy-raider',
  label: 'Toán Tuần Tra Biên Giới',
  emblem: 'chevron',
  primary: '#9e4738',
  light: '#d67867',
  dark: '#542119',
  territoryTint: 'rgba(158, 71, 56, 0.15)',
  pieceBody: ['#574644', '#382c2b', '#1c1515'],
  pieceTrim: ['#d47766', '#9e4738', '#542119'],
  pedestal: ['#964335', '#471c15'],
  pedestalBorder: '#db8778',
  gem: '#e86854',
  outline: '#140c0b',
  rimHighlight: '#d4b8b2',
};

const OUTPOST_ID_TO_FACTION_KEY: Record<string, keyof typeof ENEMY_OUTPOST_FACTION_PALETTES> = {
  's1-op-west': 'amber',
  's1-op-nw': 'sapphire',
  's1-op-ne': 'crimson',
  's2-op-nw': 'sapphire',
  's2-op-mid': 'amber',
  's2-op-ne': 'crimson',
  's3-op-sw': 'amber',
  's3-op-nw': 'amethyst',
  's3-op-mid': 'teal',
  's3-op-ne': 'crimson',
  's4-op-mid': 'amber',
  's4-op-nw': 'rose',
  's4-op-nc': 'crimson',
  's4-op-ne': 'teal',
  's5-op-west': 'amber',
  's5-op-east': 'sapphire',
  's5-op-citadel': 'citadel',
};

export function resolveEnemyOutpostFactionTheme(outpost: SurvivalOutpost): SurvivalFactionTheme {
  const mappedKey = OUTPOST_ID_TO_FACTION_KEY[outpost.id];
  if (mappedKey && ENEMY_OUTPOST_FACTION_PALETTES[mappedKey]) {
    return ENEMY_OUTPOST_FACTION_PALETTES[mappedKey];
  }

  const hex = outpost.territoryColor.toLowerCase();
  if (hex.includes('f59e0b') || hex.includes('d4841c')) return ENEMY_OUTPOST_FACTION_PALETTES.amber;
  if (hex.includes('2f6ec4') || hex.includes('2d68bd')) return ENEMY_OUTPOST_FACTION_PALETTES.sapphire;
  if (hex.includes('a855f7') || hex.includes('8246bf')) return ENEMY_OUTPOST_FACTION_PALETTES.amethyst;
  if (hex.includes('06b6d4') || hex.includes('1f8794')) return ENEMY_OUTPOST_FACTION_PALETTES.teal;
  if (hex.includes('ec4899') || hex.includes('b33974')) return ENEMY_OUTPOST_FACTION_PALETTES.rose;
  return ENEMY_OUTPOST_FACTION_PALETTES.crimson;
}

/**
 * Resolves the visual faction theme of any Outpost.
 * Captured outposts always convert to the Player's White-and-Gold theme.
 */
export function resolveOutpostDisplayTheme(outpost: SurvivalOutpost): SurvivalFactionTheme {
  if (outpost.captured) {
    return PLAYER_FACTION_THEME;
  }
  return resolveEnemyOutpostFactionTheme(outpost);
}

/**
 * Resolves the visual faction theme of any unit.
 * - Allied units ALWAYS retain the White-and-Gold player theme regardless of location.
 * - Enemy units use the faction color/emblem of their associated outpost (or Raider theme for roaming patrols).
 */
export function resolveUnitFactionTheme(
  unit: SurvivalUnit,
  outposts: SurvivalOutpost[]
): SurvivalFactionTheme {
  if (unit.faction === 'ally') {
    return PLAYER_FACTION_THEME;
  }

  if (unit.outpostId) {
    const op = outposts.find((o) => o.id === unit.outpostId);
    if (op) {
      return resolveEnemyOutpostFactionTheme(op);
    }
  }

  const spatialOp = outposts.find((op) =>
    op.territoryTiles.some((t) => t.r === unit.coord.r && t.c === unit.coord.c)
  );
  if (spatialOp) {
    return resolveEnemyOutpostFactionTheme(spatialOp);
  }

  return ENEMY_RAIDER_FACTION_THEME;
}
