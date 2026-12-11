export type MergePieceType = 'p' | 'n' | 'r' | 'b' | 'q' | 'k';

export interface MergeCoord {
  r: number; // 0..7 (top to bottom)
  c: number; // 0..7 (left to right)
}

export interface MergeCell {
  id: string;
  type: MergePieceType;
}

export type MergeBoard = (MergeCell | null)[][];

export type MatchKind = 'match3' | 'match4' | 'match5';

export interface LineMatch {
  orientation: 'horizontal' | 'vertical';
  type: MergePieceType;
  cells: MergeCoord[];
  length: number;
  kind: MatchKind;
  pivot: MergeCoord;
}

export interface MergeSpawnEvent {
  coord: MergeCoord;
  type: MergePieceType;
  sourceType: MergePieceType;
  reason: 'upgrade4' | 'pawn5';
}

export interface MergeSkillEvent {
  type: Exclude<MergePieceType, 'p'>;
  pivot: MergeCoord;
  affectedCells: MergeCoord[];
}

export interface MergeDropTrack {
  id: string;
  type: MergePieceType;
  fromR: number; // negative if spawned above top row
  toR: number;
  c: number;
}

export interface MergeWave {
  waveIndex: number;
  matches: LineMatch[];
  clearedCoords: MergeCoord[];
  clearedByType: Record<MergePieceType, number>;
  spawns: MergeSpawnEvent[];
  skills: MergeSkillEvent[];
  waveScore: number;
  boardAfterClear: MergeBoard;
  boardAfterGravity: MergeBoard;
  dropTracks: MergeDropTrack[];
}

export interface MergeSwapResolution {
  valid: boolean;
  from: MergeCoord;
  to: MergeCoord;
  waves: MergeWave[];
  finalBoard: MergeBoard;
  totalScoreGained: number;
  totalClearedByType: Record<MergePieceType, number>;
  totalUpgradesCreated: number;
  totalMatch5Skills: number;
  didAutoShuffle: boolean;
  shuffledBoard: MergeBoard | null;
}

export type MergeMissionType = 'collect' | 'score' | 'upgrade' | 'match5';

export interface MergeMission {
  id: string;
  type: MergeMissionType;
  target: number;
  pieceType?: MergePieceType; // required for 'collect'
  label: string;
}

export type MergeBiomeId =
  | 'emerald-woods'
  | 'frost-peaks'
  | 'golden-desert'
  | 'shadow-citadel';

export interface MergeBiomeTheme {
  id: MergeBiomeId;
  order: number;
  name: string;
  subtitle: string;
  levelRange: [number, number];
  bannerUrl: string;
  bgGradient: string;
  roadColor: string;
  roadGlow: string;
  accentHex: string;
  nodeRingClass: string;
  cardBorderClass: string;
}

export interface MergeLevelDefinition {
  id: number;
  biomeId: MergeBiomeId;
  name: string;
  maxMoves: number;
  missions: MergeMission[];
  starThresholds: [number, number, number];
  tutorialTip?: string;
}

export interface MergeLevelRecord {
  levelId: number;
  completed: boolean;
  stars: number; // 1..3
  bestScore: number;
  lastPlayedAt: string;
}

export interface MergeProgressStats {
  totalScore: number;
  totalMatches: number;
  totalUpgrades: number;
  totalMatch5Skills: number;
  collectedByType: Record<MergePieceType, number>;
}

export interface MergeSaveData {
  version: number;
  unlockedLevelIds: number[];
  highestUnlockedLevelId: number;
  levelRecords: Record<number, MergeLevelRecord>;
  stats: MergeProgressStats;
}

export type MergeBoosterType = 'remove' | 'promote' | 'free-swap';

export type MergeBoosterCounts = Record<MergeBoosterType, number>;

export interface MergeRemoveResolution {
  valid: boolean;
  target: MergeCoord;
  removedType: MergePieceType | null;
  initialBoardAfterClear: MergeBoard;
  initialBoardAfterGravity: MergeBoard;
  initialDropTracks: MergeDropTrack[];
  initialScoreGained: number;
  waves: MergeWave[];
  finalBoard: MergeBoard;
  totalScoreGained: number;
  totalClearedByType: Record<MergePieceType, number>;
  totalUpgradesCreated: number;
  totalMatch5Skills: number;
  didAutoShuffle: boolean;
  shuffledBoard: MergeBoard | null;
}

export interface MergePromoteResolution {
  valid: boolean;
  target: MergeCoord;
  promotedTo: Exclude<MergePieceType, 'p' | 'k'> | null;
  boardAfterPromote: MergeBoard;
  waves: MergeWave[];
  finalBoard: MergeBoard;
  totalScoreGained: number;
  totalClearedByType: Record<MergePieceType, number>;
  totalUpgradesCreated: number;
  totalMatch5Skills: number;
  didAutoShuffle: boolean;
  shuffledBoard: MergeBoard | null;
}
