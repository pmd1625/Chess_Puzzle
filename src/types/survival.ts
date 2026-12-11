export type SurvivalPieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

export type SurvivalFaction = 'ally' | 'enemy';

export type SurvivalTerrainType =
  | 'grass'
  | 'road'
  | 'forest_floor'
  | 'bush'
  | 'river'
  | 'bridge'
  | 'wall'
  | 'mountain'
  | 'capture_pad';

export interface SurvivalCoord {
  r: number;
  c: number;
}

export interface SurvivalUnit {
  id: string;
  type: SurvivalPieceType;
  faction: SurvivalFaction;
  coord: SurvivalCoord;
  /** Enforced individually ONLY for Pawns ('p') */
  previousCoord: SurvivalCoord | null;
  outpostId?: string;
  patrolAnchor?: SurvivalCoord;
  patrolRadius?: number;
  isFinalBoss?: boolean;
}

export type SurvivalShopItemPriceMap = Record<Exclude<SurvivalPieceType, 'k'>, number>;

export interface SurvivalShopStockItem {
  type: Exclude<SurvivalPieceType, 'k'>;
  stock: number;
  price: number;
}

export type SurvivalShopStatus = 'locked' | 'ready' | 'open' | 'closed';

export interface SurvivalOutpost {
  id: string;
  name: string;
  centerCoord: SurvivalCoord;
  commandAreaTiles: SurvivalCoord[];
  territoryColor: string;
  territoryTint: string;
  territoryTiles: SurvivalCoord[];
  assaultActive: boolean;
  captured: boolean;
  enemyKingDefeated: boolean;
  shopStatus: SurvivalShopStatus;
  shopInventory: SurvivalShopStockItem[];
}

export type SurvivalPhase =
  | 'free_march'
  | 'combat'
  | 'stage_victory'
  | 'stage_defeat'
  | 'campaign_complete';

export type SurvivalCombatTurn = 'ally' | 'enemy';

export interface SurvivalCombatContext {
  outpostId: string | null;
  encounterTitle: string;
  turn: SurvivalCombatTurn;
  roundCount: number;
  allyParticipantIds: string[];
  enemyParticipantIds: string[];
  disengagementRounds: number;
  disengagementCountdownActive: boolean;
  allyActedInCurrentDisengageRound: boolean;
  enemyActedInCurrentDisengageRound: boolean;
  enemyRetreating?: boolean;
}

export interface SurvivalStageSnapshot {
  stageId: number;
  gold: number;
  alliedRoster: Array<{
    id: string;
    type: SurvivalPieceType;
  }>;
}

export interface SurvivalStageTemplate {
  id: number;
  regionName: string;
  title: string;
  subtitle: string;
  difficultyLabel: string;
  width: number;
  height: number;
  grid: SurvivalTerrainType[][];
  deploymentSlots: SurvivalCoord[];
  allyKingStart: SurvivalCoord;
  outposts: Array<
    Omit<SurvivalOutpost, 'captured' | 'enemyKingDefeated' | 'shopStatus' | 'assaultActive'>
  >;
  enemies: Array<
    Omit<SurvivalUnit, 'faction' | 'previousCoord'>
  >;
  isFinalStage?: boolean;
}

export interface SurvivalGameState {
  stageId: number;
  regionName: string;
  title: string;
  width: number;
  height: number;
  grid: SurvivalTerrainType[][];
  units: SurvivalUnit[];
  outposts: SurvivalOutpost[];
  gold: number;
  phase: SurvivalPhase;
  combat: SurvivalCombatContext | null;
  /** Silent hidden counter: 2 complete combat rounds in check => stage_defeat */
  kingCheckRounds: number;
  exploredKeys: string[];
  marchStepCount: number;
  enemiesDefeated: number;
  lastEventMessage: string | null;
  isFinalStage: boolean;
}

export interface SurvivalSaveData {
  version: number;
  unlockedStageId: number;
  completedStageIds: number[];
  campaignCompleted: boolean;
  armyConfigured: boolean;
  stageStartSnapshot: SurvivalStageSnapshot;
  activeStageState: SurvivalGameState | null;
}
