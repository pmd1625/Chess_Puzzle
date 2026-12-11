import { SURVIVAL_UNIT_PRICES } from '../engine/survivalEngine';
import type {
  SurvivalCoord,
  SurvivalPieceType,
  SurvivalStageSnapshot,
  SurvivalStageTemplate,
  SurvivalTerrainType,
} from '../types/survival';

function createGrid(
  width: number,
  height: number,
  fill: SurvivalTerrainType = 'grass'
): SurvivalTerrainType[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => fill));
}

function paintRect(
  grid: SurvivalTerrainType[][],
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  terrain: SurvivalTerrainType
) {
  for (let r = Math.max(0, r1); r <= Math.min(grid.length - 1, r2); r++) {
    for (let c = Math.max(0, c1); c <= Math.min(grid[0].length - 1, c2); c++) {
      grid[r][c] = terrain;
    }
  }
}

function paintRoadSegment(
  grid: SurvivalTerrainType[][],
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  width = 1
) {
  let r = r1;
  let c = c1;
  while (r !== r2 || c !== c2) {
    for (let dr = 0; dr < width; dr++) {
      for (let dc = 0; dc < width; dc++) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr >= 0 && rr < grid.length && cc >= 0 && cc < grid[0].length) {
          grid[rr][cc] = grid[rr][cc] === 'river' ? 'bridge' : 'road';
        }
      }
    }
    if (r !== r2) r += Math.sign(r2 - r);
    else if (c !== c2) c += Math.sign(c2 - c);
  }
  if (r >= 0 && r < grid.length && c >= 0 && c < grid[0].length) {
    grid[r][c] = grid[r][c] === 'river' ? 'bridge' : 'road';
  }
}

function paintHorizontalRiver(
  grid: SurvivalTerrainType[][],
  startRow: number,
  cStart: number,
  cEnd: number,
  meanderOffsets: number[],
  bridgeCols: number[]
) {
  for (let c = cStart; c <= cEnd; c++) {
    const offset =
      meanderOffsets[
        Math.floor(((c - cStart) / Math.max(1, cEnd - cStart + 1)) * meanderOffsets.length)
      ] ?? 0;
    const r = Math.max(1, Math.min(grid.length - 2, startRow + offset));
    const isBridge = bridgeCols.some((bc) => Math.abs(bc - c) <= 0);
    grid[r][c] = isBridge ? 'bridge' : 'river';
  }
}

function paintBushPatch(grid: SurvivalTerrainType[][], coords: Array<[number, number]>) {
  for (const [r, c] of coords) {
    if (r >= 0 && r < grid.length && c >= 0 && c < grid[0].length) {
      grid[r][c] = 'bush';
    }
  }
}

function buildRectTiles(r1: number, c1: number, r2: number, c2: number): SurvivalCoord[] {
  const tiles: SurvivalCoord[] = [];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      tiles.push({ r, c });
    }
  }
  return tiles;
}

/**
 * Generates 8 well-spaced escort deployment slots around the King,
 * ALWAYS keeping immediate adjacent squares around `allyKingStart` open.
 */
function buildOpenCampSlots(king: SurvivalCoord): SurvivalCoord[] {
  return [
    { r: king.r, c: king.c - 2 },
    { r: king.r, c: king.c + 2 },
    { r: king.r - 2, c: king.c - 1 },
    { r: king.r - 2, c: king.c + 1 },
    { r: king.r + 1, c: king.c - 2 },
    { r: king.r + 1, c: king.c + 2 },
    { r: king.r + 2, c: king.c - 1 },
    { r: king.r + 2, c: king.c + 1 },
  ];
}

interface TacticalFortressSpec {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
  floorTerrain?: SurvivalTerrainType;
}

interface TacticalFortressLayout {
  territoryTiles: SurvivalCoord[];
  commandAreaTiles: SurvivalCoord[];
  centerCoord: SurvivalCoord;
  enemyKingCoord: SurvivalCoord;
  /** Layered defender positions: vanguard, flanks, inner sanctum */
  guardSlots: SurvivalCoord[];
  southGateCol: number;
  westGateRow: number;
  eastGateRow: number;
}

/**
 * Builds a multi-layered large outpost battlefield (18x18, 22x22, 24x24, 28x28, 32x32)
 * featuring:
 * - Outer perimeter wall with 4 wide approach gates (South, West, East, North)
 * - Clearly separated forward Command Area courtyard (safe staging behind cover pillars)
 * - Tactical courtyard cover walls, flank corridors, and bush lines blocking turn-1 snipes
 * - Defensible Inner Sanctum shielding the Enemy King & final Capture Pad
 */
function buildTacticalFortress(
  grid: SurvivalTerrainType[][],
  spec: TacticalFortressSpec
): TacticalFortressLayout {
  const { r1, c1, r2, c2, floorTerrain = 'grass' } = spec;
  const h = r2 - r1 + 1;
  const w = c2 - c1 + 1;
  const midR = Math.floor((r1 + r2) / 2);
  const midC = Math.floor((c1 + c2) / 2);

  // Base terrain inside fortress bounds
  paintRect(grid, r1, c1, r2, c2, floorTerrain);

  // Outer perimeter ring (inset 1 tile inside territoryTiles so border buffer is navigable)
  const wr1 = r1 + 1;
  const wc1 = c1 + 1;
  const wr2 = r2 - 1;
  const wc2 = c2 - 1;

  for (let c = wc1; c <= wc2; c++) {
    grid[wr1][c] = 'wall';
    grid[wr2][c] = 'wall';
  }
  for (let r = wr1; r <= wr2; r++) {
    grid[r][wc1] = 'wall';
    grid[r][wc2] = 'wall';
  }

  // 4 wide multi-route gates through the outer perimeter
  for (let dc = -1; dc <= 1; dc++) {
    grid[wr2][midC + dc] = 'road'; // South Main Gate (3 wide)
    grid[wr1][midC + dc] = 'road'; // North Rear Gate
  }
  for (let dr = -1; dr <= 1; dr++) {
    grid[midR + dr][wc1] = 'road'; // West Flank Gate
    grid[midR + dr][wc2] = 'road'; // East Flank Gate
  }

  // Main courtyard road network & flank ring road
  paintRoadSegment(grid, wr2, midC, wr1 + 3, midC, 1);
  paintRoadSegment(grid, midR, wc1, midR, wc2, 1);
  paintRoadSegment(grid, wr2 - 2, wc1 + 3, wr2 - 2, wc2 - 3, 1);

  // Command Area: 3x4 courtyard terrace just inside South Gate (safe behind flanking cover)
  const cmdR1 = wr2 - 4;
  const cmdR2 = wr2 - 2;
  const cmdC1 = midC - 1;
  const cmdC2 = midC + 2;
  paintRect(grid, cmdR1, cmdC1, cmdR2, cmdC2, 'road');
  const commandAreaTiles = buildRectTiles(cmdR1, cmdC1, cmdR2, cmdC2);

  // Protective courtyard bastion pillars directly North-Left & North-Right of Command Area
  // so no enemy Rook/Queen can snipe the King straight down midC on entry!
  const shieldRow = cmdR1 - 2;
  paintRect(grid, shieldRow, midC - 2, shieldRow, midC + 2, 'wall');
  // Open flank lanes around the shield wall + flanking bushes
  grid[shieldRow][midC - 3] = 'bush';
  grid[shieldRow][midC + 3] = 'bush';
  grid[cmdR1 - 1][cmdC1 - 1] = 'bush';
  grid[cmdR1 - 1][cmdC2 + 1] = 'bush';

  // Mid-courtyard tactical pillars & bush ambush lines scaling with outpost size
  const quarterR = r1 + Math.floor(h * 0.45);
  const leftBunkerC = c1 + Math.max(4, Math.floor(w * 0.25));
  const rightBunkerC = c2 - Math.max(4, Math.floor(w * 0.25));

  paintRect(grid, quarterR, leftBunkerC - 1, quarterR + 1, leftBunkerC, 'wall');
  paintRect(grid, quarterR, rightBunkerC, quarterR + 1, rightBunkerC + 1, 'wall');
  paintBushPatch(grid, [
    [quarterR - 1, leftBunkerC + 2],
    [quarterR + 2, leftBunkerC - 2],
    [quarterR - 1, rightBunkerC - 2],
    [quarterR + 2, rightBunkerC + 2],
    [midR + 2, wc1 + 3],
    [midR + 2, wc2 - 3],
  ]);

  if (w >= 24) {
    // Extra outer courtyard chokes & cover for Medium/Large (24x24+) outposts
    paintRect(grid, wr2 - 5, wc1 + 3, wr2 - 4, wc1 + 4, 'wall');
    paintRect(grid, wr2 - 5, wc2 - 4, wr2 - 4, wc2 - 3, 'wall');
    paintBushPatch(grid, [
      [wr2 - 6, wc1 + 5],
      [wr2 - 6, wc2 - 5],
      [midR - 3, wc1 + 4],
      [midR - 3, wc2 - 4],
    ]);
  }

  // Inner Sanctum (deep northern core of the outpost, >= 6-12 tiles from Command Area)
  const sanctumTop = wr1 + 2;
  const sanctumBot = Math.min(shieldRow - 3, sanctumTop + (h >= 26 ? 6 : 5));
  const sanctumLeft = Math.max(wc1 + 4, midC - (w >= 26 ? 5 : 4));
  const sanctumRight = Math.min(wc2 - 4, midC + (w >= 26 ? 5 : 4));

  for (let c = sanctumLeft; c <= sanctumRight; c++) {
    grid[sanctumBot][c] = 'wall';
  }
  for (let r = sanctumTop; r <= sanctumBot; r++) {
    grid[r][sanctumLeft] = 'wall';
    grid[r][sanctumRight] = 'wall';
  }
  // Multiple breaches into the Inner Sanctum (West side, East side, and 2 offset front passages)
  grid[sanctumBot][sanctumLeft + 1] = 'road';
  grid[sanctumBot][sanctumRight - 1] = 'road';
  grid[Math.floor((sanctumTop + sanctumBot) / 2)][sanctumLeft] = 'road';
  grid[Math.floor((sanctumTop + sanctumBot) / 2)][sanctumRight] = 'road';

  const centerCoord: SurvivalCoord = { r: sanctumTop + 1, c: midC };
  const enemyKingCoord: SurvivalCoord = { r: sanctumTop + 2, c: midC };
  grid[centerCoord.r][centerCoord.c] = 'capture_pad';
  grid[enemyKingCoord.r][enemyKingCoord.c] = 'road';

  // Ensure guard slots are completely clear & landable
  const guardSlots: SurvivalCoord[] = [
    // Layer 1: Inner Sanctum Royal Bodyguards (protecting Enemy King)
    { r: sanctumTop + 2, c: midC - 2 },
    { r: sanctumTop + 2, c: midC + 2 },
    { r: sanctumTop + 1, c: midC - 3 },
    { r: sanctumTop + 1, c: midC + 3 },
    // Layer 2: Mid-Courtyard Flank & Choke Defenders
    { r: quarterR - 2, c: leftBunkerC },
    { r: quarterR - 2, c: rightBunkerC },
    { r: midR - 1, c: wc1 + 3 },
    { r: midR - 1, c: wc2 - 3 },
    // Layer 3: Forward Outer Courtyard Vanguard (clearly separated from Command Area!)
    { r: shieldRow - 1, c: midC - 4 },
    { r: shieldRow - 1, c: midC + 4 },
  ];

  for (const gs of guardSlots) {
    if (grid[gs.r]?.[gs.c] === 'wall' || grid[gs.r]?.[gs.c] === 'river') {
      grid[gs.r][gs.c] = floorTerrain;
    }
  }

  return {
    territoryTiles: buildRectTiles(r1, c1, r2, c2),
    commandAreaTiles,
    centerCoord,
    enemyKingCoord,
    guardSlots,
    southGateCol: midC,
    westGateRow: midR,
    eastGateRow: midR,
  };
}

function mapOutpostDefenders(
  prefix: string,
  outpostId: string,
  layout: TacticalFortressLayout,
  types: Array<{ type: Exclude<SurvivalPieceType, 'k'>; slotIdx: number }>,
  isFinalBoss = false
) {
  const list: SurvivalStageTemplate['enemies'] = [
    {
      id: `${prefix}-king`,
      type: 'k',
      coord: layout.enemyKingCoord,
      outpostId,
      ...(isFinalBoss ? { isFinalBoss: true } : {}),
    },
  ];
  types.forEach((item, idx) => {
    const coord = layout.guardSlots[item.slotIdx % layout.guardSlots.length];
    list.push({
      id: `${prefix}-g${idx + 1}`,
      type: item.type,
      coord,
      outpostId,
    });
  });
  return list;
}

export function createInitialSurvivalSnapshot(): SurvivalStageSnapshot {
  return {
    stageId: 1,
    gold: 150,
    alliedRoster: [{ id: 'ally-king', type: 'k' }],
  };
}

// ============================================================================
// STAGE 1: GREEN FRONTIER (60x50) — 3 Small Outposts (~18x18 each)
// ============================================================================
function buildStage1(): SurvivalStageTemplate {
  const w = 60;
  const h = 50;
  const grid = createGrid(w, h, 'grass');

  paintRect(grid, 0, 0, 1, 5, 'mountain');
  paintRect(grid, 0, 56, 2, 59, 'mountain');
  paintRect(grid, 23, 27, 26, 31, 'mountain');
  paintRect(grid, 36, 23, 38, 27, 'mountain');

  paintRect(grid, 7, 23, 14, 34, 'forest_floor');
  paintRect(grid, 28, 39, 36, 51, 'forest_floor');

  // Winding river across row 20 with 4 bridges
  paintHorizontalRiver(grid, 20, 0, w - 1, [0, 0, -1, 0, 1, 0], [10, 24, 36, 48]);

  const opWest = buildTacticalFortress(grid, {
    r1: 23,
    c1: 2,
    r2: 40,
    c2: 19,
    floorTerrain: 'grass',
  });
  const opNW = buildTacticalFortress(grid, {
    r1: 2,
    c1: 2,
    r2: 19,
    c2: 19,
    floorTerrain: 'forest_floor',
  });
  const opNE = buildTacticalFortress(grid, {
    r1: 2,
    c1: 38,
    r2: 19,
    c2: 55,
    floorTerrain: 'grass',
  });

  paintBushPatch(grid, [
    [35, 31], [35, 32], [30, 42], [30, 43],
    [16, 26], [16, 27], [11, 31], [11, 32],
    [25, 48], [26, 48],
  ]);

  const kingStart: SurvivalCoord = { r: 45, c: 34 };
  paintRoadSegment(grid, 45, 34, 42, 34);
  paintRoadSegment(grid, 42, 34, 42, opWest.southGateCol);
  paintRoadSegment(grid, 42, opWest.southGateCol, 40, opWest.southGateCol);
  paintRoadSegment(grid, 42, 34, 24, 34);
  paintRoadSegment(grid, 24, 34, 24, 24);
  paintRoadSegment(grid, 24, 24, 15, 24);
  paintRoadSegment(grid, 15, 24, opNW.eastGateRow, 19);
  paintRoadSegment(grid, 24, 34, 24, 48);
  paintRoadSegment(grid, 24, 48, 19, 48);
  paintRoadSegment(grid, 19, 48, 19, opNE.southGateCol);

  return {
    id: 1,
    regionName: 'Green Frontier',
    title: 'Tiền Đồn Biên Giới',
    subtitle:
      'Chiến trường 60×50 với 3 tiền đồn 18×18 đa lớp: trinh sát bằng hộ tống, rồi đưa Vua vào Khu Chỉ Huy phát động tổng công.',
    difficultyLabel: 'Vùng 1 · 60×50 · 3 Tiền Đồn 18×18',
    width: w,
    height: h,
    grid,
    allyKingStart: kingStart,
    deploymentSlots: buildOpenCampSlots(kingStart),
    outposts: [
      {
        id: 's1-op-west',
        name: 'Trại Gác Tây Nam (18×18)',
        centerCoord: opWest.centerCoord,
        commandAreaTiles: opWest.commandAreaTiles,
        territoryColor: '#d4841c',
        territoryTint: 'rgba(212, 132, 28, 0.16)',
        territoryTiles: opWest.territoryTiles,
        shopInventory: [
          { type: 'n', stock: 2, price: SURVIVAL_UNIT_PRICES.n },
          { type: 'p', stock: 3, price: SURVIVAL_UNIT_PRICES.p },
        ],
      },
      {
        id: 's1-op-nw',
        name: 'Đồn Rừng Bắc (18×18)',
        centerCoord: opNW.centerCoord,
        commandAreaTiles: opNW.commandAreaTiles,
        territoryColor: '#2f6ec4',
        territoryTint: 'rgba(47, 110, 196, 0.16)',
        territoryTiles: opNW.territoryTiles,
        shopInventory: [
          { type: 'b', stock: 2, price: SURVIVAL_UNIT_PRICES.b },
          { type: 'r', stock: 1, price: SURVIVAL_UNIT_PRICES.r },
        ],
      },
      {
        id: 's1-op-ne',
        name: 'Pháo Đài Đông Bắc (18×18)',
        centerCoord: opNE.centerCoord,
        commandAreaTiles: opNE.commandAreaTiles,
        territoryColor: '#bf3436',
        territoryTint: 'rgba(191, 52, 54, 0.16)',
        territoryTiles: opNE.territoryTiles,
        shopInventory: [
          { type: 'q', stock: 1, price: SURVIVAL_UNIT_PRICES.q },
          { type: 'r', stock: 1, price: SURVIVAL_UNIT_PRICES.r },
        ],
      },
    ],
    enemies: [
      // Open-world patrols & bush ambushers (far from camp)
      { id: 's1-pat-1', type: 'p', coord: { r: 35, c: 32 }, patrolRadius: 5 },
      { id: 's1-pat-2', type: 'n', coord: { r: 30, c: 43 }, patrolRadius: 6 },
      { id: 's1-pat-3', type: 'b', coord: { r: 25, c: 48 }, patrolRadius: 5 },
      { id: 's1-pat-4', type: 'n', coord: { r: 16, c: 27 }, patrolRadius: 6 },
      { id: 's1-pat-5', type: 'p', coord: { r: 11, c: 32 }, patrolRadius: 5 },
      ...mapOutpostDefenders('s1-w', 's1-op-west', opWest, [
        { type: 'r', slotIdx: 0 },
        { type: 'p', slotIdx: 4 },
        { type: 'n', slotIdx: 8 },
      ]),
      ...mapOutpostDefenders('s1-nw', 's1-op-nw', opNW, [
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 5 },
        { type: 'p', slotIdx: 9 },
      ]),
      ...mapOutpostDefenders('s1-ne', 's1-op-ne', opNE, [
        { type: 'r', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 6 },
        { type: 'p', slotIdx: 8 },
      ]),
    ],
  };
}

// ============================================================================
// STAGE 2: SHADOW FOREST (74x56) — Outposts 20x20 & 22x22
// ============================================================================
function buildStage2(): SurvivalStageTemplate {
  const w = 74;
  const h = 56;
  const grid = createGrid(w, h, 'forest_floor');

  paintRect(grid, 34, 24, 55, 50, 'grass');
  paintRect(grid, 29, 12, 32, 17, 'mountain');
  paintRect(grid, 29, 57, 32, 62, 'mountain');

  paintHorizontalRiver(grid, 26, 0, w - 1, [0, 1, 0, -1, 0], [11, 27, 45, 61]);

  const opNW = buildTacticalFortress(grid, {
    r1: 2,
    c1: 2,
    r2: 21,
    c2: 21,
    floorTerrain: 'forest_floor',
  });
  const opMid = buildTacticalFortress(grid, {
    r1: 2,
    c1: 25,
    r2: 23,
    c2: 46,
    floorTerrain: 'grass',
  });
  const opNE = buildTacticalFortress(grid, {
    r1: 2,
    c1: 50,
    r2: 23,
    c2: 71,
    floorTerrain: 'forest_floor',
  });

  paintBushPatch(grid, [
    [40, 29], [40, 30], [38, 45], [38, 46],
    [33, 18], [33, 19], [33, 53], [33, 54],
    [13, 23], [14, 23], [13, 48], [14, 48],
  ]);

  const kingStart: SurvivalCoord = { r: 50, c: 37 };
  paintRoadSegment(grid, 50, 37, 43, 37);
  paintRoadSegment(grid, 43, 37, 43, 11);
  paintRoadSegment(grid, 43, 11, 21, 11);
  paintRoadSegment(grid, 43, 37, 29, 37);
  paintRoadSegment(grid, 29, 37, 29, 27);
  paintRoadSegment(grid, 29, 27, 23, 27);
  paintRoadSegment(grid, 24, 36, 23, opMid.southGateCol);
  paintRoadSegment(grid, 43, 37, 43, 61);
  paintRoadSegment(grid, 43, 61, 23, 61);

  return {
    id: 2,
    regionName: 'Shadow Forest',
    title: 'Rừng Bóng Tối',
    subtitle:
      'Rừng rậm 74×56 với các đồn gỗ 20×20 & 22×22 nhiều tuyến tiếp cận, bụi rậm phục kích và chốt chặn hai tầng.',
    difficultyLabel: 'Vùng 2 · 74×56 · Tiền Đồn 20×20 & 22×22',
    width: w,
    height: h,
    grid,
    allyKingStart: kingStart,
    deploymentSlots: buildOpenCampSlots(kingStart),
    outposts: [
      {
        id: 's2-op-nw',
        name: 'Lán Trinh Sát Tây (20×20)',
        centerCoord: opNW.centerCoord,
        commandAreaTiles: opNW.commandAreaTiles,
        territoryColor: '#2f6ec4',
        territoryTint: 'rgba(47, 110, 196, 0.16)',
        territoryTiles: opNW.territoryTiles,
        shopInventory: [
          { type: 'n', stock: 2, price: SURVIVAL_UNIT_PRICES.n },
          { type: 'b', stock: 1, price: SURVIVAL_UNIT_PRICES.b },
        ],
      },
      {
        id: 's2-op-mid',
        name: 'Đồn Rừng Trung Tâm (22×22)',
        centerCoord: opMid.centerCoord,
        commandAreaTiles: opMid.commandAreaTiles,
        territoryColor: '#d4841c',
        territoryTint: 'rgba(212, 132, 28, 0.16)',
        territoryTiles: opMid.territoryTiles,
        shopInventory: [
          { type: 'r', stock: 2, price: SURVIVAL_UNIT_PRICES.r },
          { type: 'p', stock: 2, price: SURVIVAL_UNIT_PRICES.p },
        ],
      },
      {
        id: 's2-op-ne',
        name: 'Thành Gỗ Hắc Ám (22×22)',
        centerCoord: opNE.centerCoord,
        commandAreaTiles: opNE.commandAreaTiles,
        territoryColor: '#bf3436',
        territoryTint: 'rgba(191, 52, 54, 0.16)',
        territoryTiles: opNE.territoryTiles,
        shopInventory: [
          { type: 'q', stock: 1, price: SURVIVAL_UNIT_PRICES.q },
          { type: 'n', stock: 1, price: SURVIVAL_UNIT_PRICES.n },
        ],
      },
    ],
    enemies: [
      { id: 's2-pat-1', type: 'n', coord: { r: 40, c: 30 }, patrolRadius: 5 },
      { id: 's2-pat-2', type: 'b', coord: { r: 38, c: 46 }, patrolRadius: 6 },
      { id: 's2-pat-3', type: 'p', coord: { r: 33, c: 19 }, patrolRadius: 5 },
      { id: 's2-pat-4', type: 'n', coord: { r: 33, c: 54 }, patrolRadius: 6 },
      { id: 's2-pat-5', type: 'r', coord: { r: 14, c: 23 }, patrolRadius: 5 },
      { id: 's2-pat-6', type: 'b', coord: { r: 14, c: 48 }, patrolRadius: 5 },
      ...mapOutpostDefenders('s2-nw', 's2-op-nw', opNW, [
        { type: 'b', slotIdx: 0 },
        { type: 'n', slotIdx: 5 },
        { type: 'p', slotIdx: 8 },
        { type: 'p', slotIdx: 9 },
      ]),
      ...mapOutpostDefenders('s2-m', 's2-op-mid', opMid, [
        { type: 'r', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 4 },
        { type: 'p', slotIdx: 8 },
      ]),
      ...mapOutpostDefenders('s2-ne', 's2-op-ne', opNE, [
        { type: 'q', slotIdx: 0 },
        { type: 'r', slotIdx: 1 },
        { type: 'b', slotIdx: 6 },
        { type: 'n', slotIdx: 9 },
      ]),
    ],
  };
}

// ============================================================================
// STAGE 3: BROKEN HIGHLANDS (82x66) — Medium Outposts 22x22 & 24x24
// ============================================================================
function buildStage3(): SurvivalStageTemplate {
  const w = 82;
  const h = 66;
  const grid = createGrid(w, h, 'grass');

  paintRect(grid, 33, 32, 37, 37, 'mountain');
  paintRect(grid, 33, 52, 37, 57, 'mountain');
  paintRect(grid, 48, 52, 51, 58, 'mountain');

  paintHorizontalRiver(grid, 29, 0, w - 1, [0, 0, -1, 0, 1, 0], [13, 39, 55, 69]);

  const opSW = buildTacticalFortress(grid, {
    r1: 32,
    c1: 2,
    r2: 53,
    c2: 23,
    floorTerrain: 'grass',
  });
  const opNW = buildTacticalFortress(grid, {
    r1: 2,
    c1: 2,
    r2: 25,
    c2: 25,
    floorTerrain: 'forest_floor',
  });
  const opMid = buildTacticalFortress(grid, {
    r1: 2,
    c1: 29,
    r2: 25,
    c2: 52,
    floorTerrain: 'grass',
  });
  const opNE = buildTacticalFortress(grid, {
    r1: 2,
    c1: 56,
    r2: 25,
    c2: 79,
    floorTerrain: 'grass',
  });

  paintBushPatch(grid, [
    [52, 41], [52, 42], [44, 30], [44, 31],
    [42, 62], [42, 63], [14, 27], [14, 54],
  ]);

  const kingStart: SurvivalCoord = { r: 60, c: 45 };
  paintRoadSegment(grid, 60, 45, 55, 45);
  paintRoadSegment(grid, 55, 45, 55, opSW.southGateCol);
  paintRoadSegment(grid, 55, opSW.southGateCol, 53, opSW.southGateCol);
  paintRoadSegment(grid, 55, 45, 39, 45);
  paintRoadSegment(grid, 39, 45, 39, 39);
  paintRoadSegment(grid, 39, 39, 25, 39);
  paintRoadSegment(grid, 26, 39, 25, opMid.southGateCol);
  paintRoadSegment(grid, 39, 45, 39, 69);
  paintRoadSegment(grid, 39, 69, 25, 69);

  return {
    id: 3,
    regionName: 'Broken Highlands',
    title: 'Cao Nguyên Đổ Nát',
    subtitle:
      'Chiến địa 82×66 gồm 4 tiền đồn 22×22 & 24×24: phối hợp nhiều cánh quân đột phá lớp phòng tuyến của Vua địch.',
    difficultyLabel: 'Vùng 3 · 82×66 · 4 Tiền Đồn 24×24',
    width: w,
    height: h,
    grid,
    allyKingStart: kingStart,
    deploymentSlots: buildOpenCampSlots(kingStart),
    outposts: [
      {
        id: 's3-op-sw',
        name: 'Hẻm Núi Tây (22×22)',
        centerCoord: opSW.centerCoord,
        commandAreaTiles: opSW.commandAreaTiles,
        territoryColor: '#d4841c',
        territoryTint: 'rgba(212, 132, 28, 0.16)',
        territoryTiles: opSW.territoryTiles,
        shopInventory: [
          { type: 'n', stock: 2, price: SURVIVAL_UNIT_PRICES.n },
          { type: 'r', stock: 1, price: SURVIVAL_UNIT_PRICES.r },
        ],
      },
      {
        id: 's3-op-nw',
        name: 'Đỉnh Gác Đá (24×24)',
        centerCoord: opNW.centerCoord,
        commandAreaTiles: opNW.commandAreaTiles,
        territoryColor: '#8246bf',
        territoryTint: 'rgba(130, 70, 191, 0.16)',
        territoryTiles: opNW.territoryTiles,
        shopInventory: [
          { type: 'b', stock: 2, price: SURVIVAL_UNIT_PRICES.b },
          { type: 'p', stock: 2, price: SURVIVAL_UNIT_PRICES.p },
        ],
      },
      {
        id: 's3-op-mid',
        name: 'Thành Cổ Cao Nguyên (24×24)',
        centerCoord: opMid.centerCoord,
        commandAreaTiles: opMid.commandAreaTiles,
        territoryColor: '#1f8794',
        territoryTint: 'rgba(31, 135, 148, 0.16)',
        territoryTiles: opMid.territoryTiles,
        shopInventory: [
          { type: 'q', stock: 1, price: SURVIVAL_UNIT_PRICES.q },
          { type: 'r', stock: 1, price: SURVIVAL_UNIT_PRICES.r },
        ],
      },
      {
        id: 's3-op-ne',
        name: 'Pháo Đài Đá Đỏ (24×24)',
        centerCoord: opNE.centerCoord,
        commandAreaTiles: opNE.commandAreaTiles,
        territoryColor: '#bf3436',
        territoryTint: 'rgba(191, 52, 54, 0.16)',
        territoryTiles: opNE.territoryTiles,
        shopInventory: [
          { type: 'r', stock: 1, price: SURVIVAL_UNIT_PRICES.r },
          { type: 'n', stock: 1, price: SURVIVAL_UNIT_PRICES.n },
        ],
      },
    ],
    enemies: [
      { id: 's3-pat-1', type: 'n', coord: { r: 52, c: 42 }, patrolRadius: 5 },
      { id: 's3-pat-2', type: 'b', coord: { r: 44, c: 31 }, patrolRadius: 6 },
      { id: 's3-pat-3', type: 'r', coord: { r: 42, c: 63 }, patrolRadius: 6 },
      { id: 's3-pat-4', type: 'n', coord: { r: 14, c: 27 }, patrolRadius: 6 },
      { id: 's3-pat-5', type: 'b', coord: { r: 14, c: 54 }, patrolRadius: 6 },
      ...mapOutpostDefenders('s3-sw', 's3-op-sw', opSW, [
        { type: 'r', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 4 },
        { type: 'p', slotIdx: 8 },
      ]),
      ...mapOutpostDefenders('s3-nw', 's3-op-nw', opNW, [
        { type: 'b', slotIdx: 0 },
        { type: 'r', slotIdx: 1 },
        { type: 'n', slotIdx: 5 },
        { type: 'p', slotIdx: 9 },
      ]),
      ...mapOutpostDefenders('s3-m', 's3-op-mid', opMid, [
        { type: 'q', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'r', slotIdx: 4 },
        { type: 'n', slotIdx: 6 },
        { type: 'p', slotIdx: 8 },
      ]),
      ...mapOutpostDefenders('s3-ne', 's3-op-ne', opNE, [
        { type: 'r', slotIdx: 0 },
        { type: 'n', slotIdx: 1 },
        { type: 'b', slotIdx: 5 },
        { type: 'p', slotIdx: 9 },
      ]),
    ],
  };
}

// ============================================================================
// STAGE 4: CRIMSON DOMINION (90x74) — Outposts 24x24 & Central 28x28
// ============================================================================
function buildStage4(): SurvivalStageTemplate {
  const w = 90;
  const h = 74;
  const grid = createGrid(w, h, 'grass');

  paintRect(grid, 36, 0, 52, 10, 'forest_floor');
  paintRect(grid, 36, 78, 52, 89, 'forest_floor');
  paintRect(grid, 41, 17, 46, 22, 'mountain');
  paintRect(grid, 41, 67, 46, 72, 'mountain');

  paintHorizontalRiver(grid, 60, 0, w - 1, [0, 0, -1, 0, 1, 0], [16, 45, 74]);
  paintHorizontalRiver(grid, 31, 0, w - 1, [0, 1, 0, -1, 0], [14, 45, 76]);

  const opMid = buildTacticalFortress(grid, {
    r1: 34,
    c1: 33,
    r2: 57,
    c2: 56,
    floorTerrain: 'grass',
  });
  const opNW = buildTacticalFortress(grid, {
    r1: 2,
    c1: 2,
    r2: 25,
    c2: 25,
    floorTerrain: 'forest_floor',
  });
  const opNC = buildTacticalFortress(grid, {
    r1: 2,
    c1: 31,
    r2: 29,
    c2: 58,
    floorTerrain: 'grass',
  });
  const opNE = buildTacticalFortress(grid, {
    r1: 2,
    c1: 64,
    r2: 25,
    c2: 87,
    floorTerrain: 'forest_floor',
  });

  paintBushPatch(grid, [
    [64, 29], [64, 30], [64, 60], [64, 61],
    [48, 25], [48, 26], [48, 63], [48, 64],
    [16, 28], [16, 61],
  ]);

  const kingStart: SurvivalCoord = { r: 68, c: 45 };
  paintRoadSegment(grid, 68, 45, 57, 45);
  paintRoadSegment(grid, 64, 45, 64, 16);
  paintRoadSegment(grid, 64, 16, 31, 16);
  paintRoadSegment(grid, 31, 14, 25, 14);
  paintRoadSegment(grid, 64, 45, 64, 74);
  paintRoadSegment(grid, 64, 74, 31, 74);
  paintRoadSegment(grid, 31, 76, 25, 76);
  paintRoadSegment(grid, 34, 45, 29, 45);

  return {
    id: 4,
    regionName: 'Crimson Dominion',
    title: 'Lãnh Địa Đỏ',
    subtitle:
      'Chiến trường 90×74 với 3 tiền đồn 24×24 và đại đồn trung tâm 28×28 được hộ vệ chặt chẽ nhiều lớp.',
    difficultyLabel: 'Vùng 4 · 90×74 · Tiền Đồn 24×24 & 28×28',
    width: w,
    height: h,
    grid,
    allyKingStart: kingStart,
    deploymentSlots: buildOpenCampSlots(kingStart),
    outposts: [
      {
        id: 's4-op-mid',
        name: 'Pháo Đài Cổng Đỏ (24×24)',
        centerCoord: opMid.centerCoord,
        commandAreaTiles: opMid.commandAreaTiles,
        territoryColor: '#d4841c',
        territoryTint: 'rgba(212, 132, 28, 0.16)',
        territoryTiles: opMid.territoryTiles,
        shopInventory: [
          { type: 'r', stock: 2, price: SURVIVAL_UNIT_PRICES.r },
          { type: 'n', stock: 2, price: SURVIVAL_UNIT_PRICES.n },
        ],
      },
      {
        id: 's4-op-nw',
        name: 'Trại Kỵ Binh Hắc Thiết (24×24)',
        centerCoord: opNW.centerCoord,
        commandAreaTiles: opNW.commandAreaTiles,
        territoryColor: '#b33974',
        territoryTint: 'rgba(179, 57, 116, 0.16)',
        territoryTiles: opNW.territoryTiles,
        shopInventory: [
          { type: 'b', stock: 2, price: SURVIVAL_UNIT_PRICES.b },
          { type: 'p', stock: 3, price: SURVIVAL_UNIT_PRICES.p },
        ],
      },
      {
        id: 's4-op-nc',
        name: 'Đại Đồn Huyết Chiến (28×28)',
        centerCoord: opNC.centerCoord,
        commandAreaTiles: opNC.commandAreaTiles,
        territoryColor: '#bf3436',
        territoryTint: 'rgba(191, 52, 54, 0.16)',
        territoryTiles: opNC.territoryTiles,
        shopInventory: [
          { type: 'q', stock: 1, price: SURVIVAL_UNIT_PRICES.q },
          { type: 'r', stock: 1, price: SURVIVAL_UNIT_PRICES.r },
        ],
      },
      {
        id: 's4-op-ne',
        name: 'Đồn Biên Đông (24×24)',
        centerCoord: opNE.centerCoord,
        commandAreaTiles: opNE.commandAreaTiles,
        territoryColor: '#1f8794',
        territoryTint: 'rgba(31, 135, 148, 0.16)',
        territoryTiles: opNE.territoryTiles,
        shopInventory: [
          { type: 'q', stock: 1, price: SURVIVAL_UNIT_PRICES.q },
          { type: 'n', stock: 1, price: SURVIVAL_UNIT_PRICES.n },
        ],
      },
    ],
    enemies: [
      { id: 's4-pat-1', type: 'n', coord: { r: 64, c: 30 }, patrolRadius: 5 },
      { id: 's4-pat-2', type: 'b', coord: { r: 64, c: 61 }, patrolRadius: 5 },
      { id: 's4-pat-3', type: 'r', coord: { r: 48, c: 26 }, patrolRadius: 6 },
      { id: 's4-pat-4', type: 'n', coord: { r: 48, c: 63 }, patrolRadius: 6 },
      { id: 's4-pat-5', type: 'b', coord: { r: 16, c: 28 }, patrolRadius: 6 },
      { id: 's4-pat-6', type: 'n', coord: { r: 16, c: 61 }, patrolRadius: 6 },
      ...mapOutpostDefenders('s4-m', 's4-op-mid', opMid, [
        { type: 'r', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 4 },
        { type: 'n', slotIdx: 5 },
        { type: 'p', slotIdx: 8 },
      ]),
      ...mapOutpostDefenders('s4-nw', 's4-op-nw', opNW, [
        { type: 'n', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'r', slotIdx: 4 },
        { type: 'p', slotIdx: 9 },
      ]),
      ...mapOutpostDefenders('s4-nc', 's4-op-nc', opNC, [
        { type: 'q', slotIdx: 0 },
        { type: 'r', slotIdx: 1 },
        { type: 'b', slotIdx: 2 },
        { type: 'n', slotIdx: 4 },
        { type: 'n', slotIdx: 5 },
        { type: 'p', slotIdx: 8 },
      ]),
      ...mapOutpostDefenders('s4-ne', 's4-op-ne', opNE, [
        { type: 'r', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 6 },
        { type: 'p', slotIdx: 9 },
      ]),
    ],
  };
}

// ============================================================================
// STAGE 5: BLACK KING'S CITADEL (96x82) — 26x26 Towers & 32x32 Grand Citadel
// ============================================================================
function buildStage5(): SurvivalStageTemplate {
  const w = 96;
  const h = 82;
  const grid = createGrid(w, h, 'grass');

  paintRect(grid, 0, 0, 6, 8, 'mountain');
  paintRect(grid, 0, 87, 6, 95, 'mountain');
  paintRect(grid, 43, 38, 53, 57, 'forest_floor');

  paintHorizontalRiver(grid, 66, 0, w - 1, [0, 0, 1, 0, -1, 0], [15, 38, 58, 81]);
  paintHorizontalRiver(grid, 35, 0, w - 1, [0, -1, 0, 1, 0], [15, 36, 48, 60, 81]);

  const opWest = buildTacticalFortress(grid, {
    r1: 38,
    c1: 2,
    r2: 63,
    c2: 27,
    floorTerrain: 'grass',
  });
  const opEast = buildTacticalFortress(grid, {
    r1: 38,
    c1: 68,
    r2: 63,
    c2: 93,
    floorTerrain: 'grass',
  });
  const opCitadel = buildTacticalFortress(grid, {
    r1: 2,
    c1: 32,
    r2: 33,
    c2: 63,
    floorTerrain: 'grass',
  });

  paintBushPatch(grid, [
    [70, 32], [70, 33], [70, 62], [70, 63],
    [48, 43], [48, 52], [45, 47], [45, 48],
    [22, 16], [22, 79],
  ]);

  const kingStart: SurvivalCoord = { r: 75, c: 48 };
  paintRoadSegment(grid, 75, 48, 33, 48);
  paintRoadSegment(grid, 69, 48, 69, 15);
  paintRoadSegment(grid, 69, 15, 63, 15);
  paintRoadSegment(grid, 69, 48, 69, 81);
  paintRoadSegment(grid, 69, 81, 63, 81);
  paintRoadSegment(grid, 38, 15, 22, 15);
  paintRoadSegment(grid, 22, 15, opCitadel.westGateRow, 32);
  paintRoadSegment(grid, 38, 81, 22, 81);
  paintRoadSegment(grid, 22, 81, opCitadel.eastGateRow, 63);

  return {
    id: 5,
    regionName: "Black King's Citadel",
    title: 'Thành Trì Vua Đen',
    subtitle:
      'Đại chiến trường 96×82 với 2 tháp canh 26×26 và Nội Thành Vua Đen 32×32 kiên cố ba tầng phòng ngự.',
    difficultyLabel: 'Vùng 5 · 96×82 · Đại Thành 32×32',
    width: w,
    height: h,
    isFinalStage: true,
    grid,
    allyKingStart: kingStart,
    deploymentSlots: buildOpenCampSlots(kingStart),
    outposts: [
      {
        id: 's5-op-west',
        name: 'Tháp Canh Tây (26×26)',
        centerCoord: opWest.centerCoord,
        commandAreaTiles: opWest.commandAreaTiles,
        territoryColor: '#d4841c',
        territoryTint: 'rgba(212, 132, 28, 0.16)',
        territoryTiles: opWest.territoryTiles,
        shopInventory: [
          { type: 'r', stock: 2, price: SURVIVAL_UNIT_PRICES.r },
          { type: 'b', stock: 2, price: SURVIVAL_UNIT_PRICES.b },
        ],
      },
      {
        id: 's5-op-east',
        name: 'Tháp Canh Đông (26×26)',
        centerCoord: opEast.centerCoord,
        commandAreaTiles: opEast.commandAreaTiles,
        territoryColor: '#2f6ec4',
        territoryTint: 'rgba(47, 110, 196, 0.16)',
        territoryTiles: opEast.territoryTiles,
        shopInventory: [
          { type: 'q', stock: 1, price: SURVIVAL_UNIT_PRICES.q },
          { type: 'n', stock: 2, price: SURVIVAL_UNIT_PRICES.n },
        ],
      },
      {
        id: 's5-op-citadel',
        name: 'Nội Thành Vua Đen (32×32)',
        centerCoord: opCitadel.centerCoord,
        commandAreaTiles: opCitadel.commandAreaTiles,
        territoryColor: '#a8222a',
        territoryTint: 'rgba(168, 34, 42, 0.2)',
        territoryTiles: opCitadel.territoryTiles,
        shopInventory: [],
      },
    ],
    enemies: [
      { id: 's5-pat-1', type: 'n', coord: { r: 70, c: 33 }, patrolRadius: 5 },
      { id: 's5-pat-2', type: 'b', coord: { r: 70, c: 63 }, patrolRadius: 5 },
      { id: 's5-pat-3', type: 'r', coord: { r: 48, c: 48 }, patrolRadius: 6 },
      { id: 's5-pat-4', type: 'n', coord: { r: 22, c: 16 }, patrolRadius: 6 },
      { id: 's5-pat-5', type: 'b', coord: { r: 22, c: 79 }, patrolRadius: 6 },
      ...mapOutpostDefenders('s5-w', 's5-op-west', opWest, [
        { type: 'r', slotIdx: 0 },
        { type: 'b', slotIdx: 1 },
        { type: 'n', slotIdx: 4 },
        { type: 'p', slotIdx: 8 },
        { type: 'p', slotIdx: 9 },
      ]),
      ...mapOutpostDefenders('s5-e', 's5-op-east', opEast, [
        { type: 'r', slotIdx: 0 },
        { type: 'n', slotIdx: 1 },
        { type: 'b', slotIdx: 5 },
        { type: 'p', slotIdx: 8 },
        { type: 'p', slotIdx: 9 },
      ]),
      ...mapOutpostDefenders(
        's5-final',
        's5-op-citadel',
        opCitadel,
        [
          { type: 'q', slotIdx: 0 },
          { type: 'r', slotIdx: 1 },
          { type: 'b', slotIdx: 2 },
          { type: 'b', slotIdx: 3 },
          { type: 'n', slotIdx: 4 },
          { type: 'n', slotIdx: 5 },
          { type: 'r', slotIdx: 6 },
          { type: 'p', slotIdx: 8 },
          { type: 'p', slotIdx: 9 },
        ],
        true
      ),
    ],
  };
}

export const SURVIVAL_STAGES: SurvivalStageTemplate[] = [
  buildStage1(),
  buildStage2(),
  buildStage3(),
  buildStage4(),
  buildStage5(),
];

export function getSurvivalStageById(stageId: number): SurvivalStageTemplate | undefined {
  return SURVIVAL_STAGES.find((s) => s.id === stageId);
}
