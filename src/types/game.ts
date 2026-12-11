import type { Color, PieceSymbol, Square } from 'chess.js';

export type WorldId =
  | 'green-kingdom'
  | 'frozen-castle'
  | 'lost-desert'
  | 'shadow-realm'
  | 'grandmaster-kingdom';

export type AIDifficulty = 'easy' | 'smart' | 'hard';

export type ScreenRoute =
  | 'menu'
  | 'world-map'
  | 'puzzle'
  | 'boss-battle'
  | 'merge-map'
  | 'merge-play'
  | 'survival';

export type EnvironmentMechanicType =
  | 'stone_wall'
  | 'locked_gate'
  | 'fragile_tile'
  | 'portal'
  | 'treasure_tile';

export interface EnvironmentTile {
  square: Square;
  type: EnvironmentMechanicType;
  label?: string;
  targetSquare?: Square; // Used by portals
  unlocked?: boolean; // Used by locked gates
}

export interface WorldDefinition {
  id: WorldId;
  order: number;
  name: string;
  subtitle: string;
  levelRange: [number, number];
  bossName: string;
  bossTitle: string;
  bossPortraitUrl?: string;
  bannerUrl?: string;
  themeAccent: string;
  themeBgGradient: string;
  requiredStarsToUnlock: number;
  isImplemented: boolean;
  description: string;
}

export interface PuzzleHintInfo {
  title: string;
  description: string;
  recommendedFrom?: Square;
  recommendedTo?: Square;
}

export interface PuzzleLevel {
  id: number;
  worldId: WorldId;
  orderInWorld: number;
  name: string;
  difficultyLabel: 'Novice' | 'Adept' | 'Tactician' | 'Master' | 'Boss';
  initialFen: string;
  playerColor: 'w';
  moveLimit: number;
  optimalMoves: number;
  missionDescription: string;
  objectiveLabel: string;
  hint: PuzzleHintInfo;
  verifiedSolutionSan: string[];
  isBoss?: boolean;
  isDevelopmentPlaceholder: boolean;
  environmentTiles: EnvironmentTile[];
}

export interface BossPuzzle {
  id: string;
  order: number; // 1..5
  title: string;
  difficultyLabel: 'Medium' | 'Upper-Medium' | 'Hard' | 'Very Hard' | 'Final Trial';
  initialFen: string;
  firstMover: 'w' | 'b';
  openingBlackMoveSan?: string;
  maxWhiteMoves: number;
  expectedSteps: number; // Total half-moves (White + Black) in target solution line
  objectiveLabel: string;
  description: string;
  verifiedSolutionSan: string[];
}

export interface BossRewardBadge {
  id: string;
  name: string;
  description: string;
}

export interface BossRewardCosmetic {
  id: string;
  name: string;
  description: string;
  worldId: WorldId;
}

export interface BossBattleDefinition {
  id: string;
  worldId: WorldId;
  stageOrder: number;
  bossName: string;
  bossTitle: string;
  bossPortraitUrl?: string;
  visualTheme?: 'forest' | 'frost' | 'sand' | 'obsidian';
  frostAccent?: 'sentinel' | 'archmage' | 'valkyrie' | 'empress';
  completesWorld?: boolean;
  totalTimeSeconds: number;
  wrongMovePenaltySeconds: number;
  puzzles: BossPuzzle[];
  badgeReward: BossRewardBadge;
  cosmeticReward: BossRewardCosmetic;
  nextWorldId?: WorldId;
  nextAreaLabel: string;
}

export interface BossRecord {
  bossId: string;
  worldId: WorldId;
  defeated: boolean;
  bestStars: number; // 0..3
  bestTimeRemainingSec: number | null;
  defeatedAt: string;
}

export type GameOutcomeStatus = 'playing' | 'ai_thinking' | 'victory' | 'defeat';

export type DefeatReason =
  | 'move_limit_exhausted'
  | 'player_checkmated'
  | 'draw_stalemate'
  | 'draw_insufficient'
  | 'draw_repetition'
  | 'draw_fifty_move'
  | 'mate_unreachable';

export interface MoveRecord {
  ply: number;
  color: Color;
  san: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
}

export interface TurnSnapshot {
  fen: string;
  playerMovesUsed: number;
  lastMove: { from: Square; to: Square } | null;
  moveHistory: MoveRecord[];
}

export interface LevelRecord {
  levelId: number;
  completed: boolean;
  stars: number; // 0..3
  bestMovesUsed: number | null;
  lastPlayedAt: string;
}

export interface PlayerSettings {
  soundEnabled: boolean;
  animationsEnabled: boolean;
  showCoordinates: boolean;
  aiDifficulty: AIDifficulty;
}

export interface PlayerProfile {
  name: string;
  title: string;
}

export interface SaveData {
  version: number;
  profile: PlayerProfile;
  settings: PlayerSettings;
  unlockedLevelIds: number[];
  unlockedWorldIds: WorldId[];
  levelRecords: Record<number, LevelRecord>;
  bossRecords?: Record<string, BossRecord>;
  unlockedBadges?: string[];
  unlockedCosmetics?: string[];
  conqueredWorldIds?: WorldId[];
}
