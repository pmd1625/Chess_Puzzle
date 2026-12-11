import type {
  LineMatch,
  MergeBoard,
  MergeBoosterCounts,
  MergeCell,
  MergeCoord,
  MergeDropTrack,
  MergeMission,
  MergePieceType,
  MergeProgressStats,
  MergePromoteResolution,
  MergeRemoveResolution,
  MergeSkillEvent,
  MergeSpawnEvent,
  MergeSwapResolution,
  MergeWave,
} from '../types/merge';

export const DEFAULT_MERGE_BOOSTERS: MergeBoosterCounts = {
  remove: 2,
  promote: 2,
  'free-swap': 2,
};

export const PAWN_PROMOTION_POOL: readonly Exclude<MergePieceType, 'p' | 'k'>[] = [
  'n',
  'r',
  'b',
  'q',
];

export const MERGE_BOARD_SIZE = 8;

export const MERGE_PIECE_TYPES: MergePieceType[] = ['p', 'n', 'r', 'b', 'q', 'k'];

export const MERGE_PIECE_NAMES: Record<MergePieceType, string> = {
  p: 'Tốt',
  n: 'Mã',
  r: 'Xe',
  b: 'Tượng',
  q: 'Hậu',
  k: 'Vua',
};

export const MERGE_PIECE_SCORES: Record<MergePieceType, number> = {
  p: 10,
  n: 20,
  r: 30,
  b: 40,
  q: 50,
  k: 100,
};

/**
 * Exact Match-4 Upgrade Chain per spec:
 * 4 Tốt -> 1 Hậu
 * 4 Mã -> 1 Xe
 * 4 Xe -> 1 Tượng
 * 4 Tượng -> 1 Hậu
 * 4 Hậu -> 1 Vua
 * (4 Vua clears cleanly without upgrading further)
 */
export const MERGE_FOUR_UPGRADE_MAP: Record<MergePieceType, MergePieceType | null> = {
  p: 'q',
  n: 'r',
  r: 'b',
  b: 'q',
  q: 'k',
  k: null,
};

// Balanced piece spawn weights across all 6 piece types
const SPAWN_WEIGHTS: { type: MergePieceType; weight: number }[] = [
  { type: 'p', weight: 19 },
  { type: 'n', weight: 18 },
  { type: 'r', weight: 17 },
  { type: 'b', weight: 16 },
  { type: 'q', weight: 15 },
  { type: 'k', weight: 15 },
];
const TOTAL_SPAWN_WEIGHT = SPAWN_WEIGHTS.reduce((s, item) => s + item.weight, 0);

let pieceCounter = 1;
export function createPieceId(): string {
  pieceCounter += 1;
  return `mp_${Date.now().toString(36)}_${pieceCounter}`;
}

export function createEmptyPieceCounter(): Record<MergePieceType, number> {
  return { p: 0, n: 0, r: 0, b: 0, q: 0, k: 0 };
}

export function pickBalancedRandomPiece(rng: () => number = Math.random): MergePieceType {
  let roll = rng() * TOTAL_SPAWN_WEIGHT;
  for (const item of SPAWN_WEIGHTS) {
    roll -= item.weight;
    if (roll <= 0) return item.type;
  }
  return 'p';
}

export function cloneMergeBoard(board: MergeBoard): MergeBoard {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function createCell(type: MergePieceType): MergeCell {
  return { id: createPieceId(), type };
}

export function isValidCoord(r: number, c: number): boolean {
  return r >= 0 && r < MERGE_BOARD_SIZE && c >= 0 && c < MERGE_BOARD_SIZE;
}

export function areAdjacent(a: MergeCoord, b: MergeCoord): boolean {
  const dr = Math.abs(a.r - b.r);
  const dc = Math.abs(a.c - b.c);
  return (dr === 1 && dc === 0) || (dr === 0 && dc === 1);
}

/**
 * Finds all orthogonal (horizontal and vertical) contiguous runs of >= 3 identical pieces.
 * Diagonal runs are NEVER matched.
 */
export function findAllLineMatches(
  board: MergeBoard,
  preferredPivots: MergeCoord[] = []
): LineMatch[] {
  const matches: LineMatch[] = [];

  const pickPivot = (cells: MergeCoord[]): MergeCoord => {
    for (const pref of preferredPivots) {
      if (cells.some((cell) => cell.r === pref.r && cell.c === pref.c)) {
        return { r: pref.r, c: pref.c };
      }
    }
    return { ...cells[Math.floor(cells.length / 2)] };
  };

  // Horizontal runs
  for (let r = 0; r < MERGE_BOARD_SIZE; r++) {
    let c = 0;
    while (c < MERGE_BOARD_SIZE) {
      const startCell = board[r][c];
      if (!startCell) {
        c += 1;
        continue;
      }
      let end = c + 1;
      while (end < MERGE_BOARD_SIZE && board[r][end]?.type === startCell.type) {
        end += 1;
      }
      const length = end - c;
      if (length >= 3) {
        const cells: MergeCoord[] = [];
        for (let k = c; k < end; k++) {
          cells.push({ r, c: k });
        }
        matches.push({
          orientation: 'horizontal',
          type: startCell.type,
          cells,
          length,
          kind: length >= 5 ? 'match5' : length === 4 ? 'match4' : 'match3',
          pivot: pickPivot(cells),
        });
      }
      c = end;
    }
  }

  // Vertical runs
  for (let c = 0; c < MERGE_BOARD_SIZE; c++) {
    let r = 0;
    while (r < MERGE_BOARD_SIZE) {
      const startCell = board[r][c];
      if (!startCell) {
        r += 1;
        continue;
      }
      let end = r + 1;
      while (end < MERGE_BOARD_SIZE && board[end][c]?.type === startCell.type) {
        end += 1;
      }
      const length = end - r;
      if (length >= 3) {
        const cells: MergeCoord[] = [];
        for (let k = r; k < end; k++) {
          cells.push({ r: k, c });
        }
        matches.push({
          orientation: 'vertical',
          type: startCell.type,
          cells,
          length,
          kind: length >= 5 ? 'match5' : length === 4 ? 'match4' : 'match3',
          pivot: pickPivot(cells),
        });
      }
      r = end;
    }
  }

  return matches;
}

/**
 * Computes sweep target cells for Match-5 skills (for non-pawn pieces).
 */
export function getMatch5SweepCoords(
  pieceType: Exclude<MergePieceType, 'p'>,
  pivot: MergeCoord
): MergeCoord[] {
  const coords: MergeCoord[] = [];
  const seen = new Set<string>();
  const add = (r: number, c: number) => {
    if (!isValidCoord(r, c)) return;
    const key = `${r},${c}`;
    if (seen.has(key)) return;
    seen.add(key);
    coords.push({ r, c });
  };

  if (pieceType === 'n') {
    const offsets = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      add(pivot.r + dr, pivot.c + dc);
    }
    return coords;
  }

  if (pieceType === 'r' || pieceType === 'q') {
    for (let i = 0; i < MERGE_BOARD_SIZE; i++) {
      add(pivot.r, i);
      add(i, pivot.c);
    }
  }

  if (pieceType === 'b' || pieceType === 'q') {
    const dirs = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
    for (const [dr, dc] of dirs) {
      let r = pivot.r + dr;
      let c = pivot.c + dc;
      while (isValidCoord(r, c)) {
        add(r, c);
        r += dr;
        c += dc;
      }
    }
    add(pivot.r, pivot.c);
  }

  if (pieceType === 'k') {
    for (let r = 0; r < MERGE_BOARD_SIZE; r++) {
      for (let c = 0; c < MERGE_BOARD_SIZE; c++) {
        add(r, c);
      }
    }
  }

  return coords;
}

/**
 * Finds all valid orthogonal swaps on the current board that produce >= 1 match.
 */
export function findValidMoves(board: MergeBoard): { from: MergeCoord; to: MergeCoord }[] {
  const validMoves: { from: MergeCoord; to: MergeCoord }[] = [];
  const working = cloneMergeBoard(board);

  const testSwap = (r1: number, c1: number, r2: number, c2: number) => {
    const a = working[r1][c1];
    const b = working[r2][c2];
    if (!a || !b || a.type === b.type) return false;
    working[r1][c1] = b;
    working[r2][c2] = a;
    const hasMatch = findAllLineMatches(working).length > 0;
    working[r1][c1] = a;
    working[r2][c2] = b;
    return hasMatch;
  };

  for (let r = 0; r < MERGE_BOARD_SIZE; r++) {
    for (let c = 0; c < MERGE_BOARD_SIZE; c++) {
      if (c + 1 < MERGE_BOARD_SIZE && testSwap(r, c, r, c + 1)) {
        validMoves.push({ from: { r, c }, to: { r, c: c + 1 } });
      }
      if (r + 1 < MERGE_BOARD_SIZE && testSwap(r, c, r + 1, c)) {
        validMoves.push({ from: { r, c }, to: { r: r + 1, c } });
      }
    }
  }

  return validMoves;
}

/**
 * Shuffles the board when no valid swap exists:
 * - Costs 0 moves
 * - Guarantees 0 immediate matches and >= 1 valid move
 */
export function shuffleBoardPreservingPieces(
  board: MergeBoard,
  rng: () => number = Math.random
): MergeBoard {
  const flatTypes: MergePieceType[] = [];
  for (let r = 0; r < MERGE_BOARD_SIZE; r++) {
    for (let c = 0; c < MERGE_BOARD_SIZE; c++) {
      flatTypes.push(board[r][c]?.type ?? pickBalancedRandomPiece(rng));
    }
  }

  for (let attempt = 0; attempt < 80; attempt++) {
    const pool = [...flatTypes];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    const candidate: MergeBoard = Array.from({ length: MERGE_BOARD_SIZE }, (_, r) =>
      Array.from({ length: MERGE_BOARD_SIZE }, (_, c) => createCell(pool[r * MERGE_BOARD_SIZE + c]))
    );

    if (findAllLineMatches(candidate).length === 0 && findValidMoves(candidate).length > 0) {
      return candidate;
    }
  }

  return createInitialMergeBoard(rng);
}

/**
 * Creates a clean 8x8 starting board with 0 immediate >=3 matches and >=1 guaranteed valid move.
 */
export function createInitialMergeBoard(rng: () => number = Math.random): MergeBoard {
  for (let attempt = 0; attempt < 50; attempt++) {
    const board: MergeBoard = Array.from({ length: MERGE_BOARD_SIZE }, () =>
      Array.from({ length: MERGE_BOARD_SIZE }, () => null)
    );

    for (let r = 0; r < MERGE_BOARD_SIZE; r++) {
      for (let c = 0; c < MERGE_BOARD_SIZE; c++) {
        let chosen = pickBalancedRandomPiece(rng);
        for (let tries = 0; tries < 24; tries++) {
          const causesHoriz =
            c >= 2 && board[r][c - 1]?.type === chosen && board[r][c - 2]?.type === chosen;
          const causesVert =
            r >= 2 && board[r - 1][c]?.type === chosen && board[r - 2][c]?.type === chosen;
          if (!causesHoriz && !causesVert) break;
          chosen = pickBalancedRandomPiece(rng);
        }
        board[r][c] = createCell(chosen);
      }
    }

    if (findAllLineMatches(board).length === 0 && findValidMoves(board).length > 0) {
      return board;
    }
  }

  // Deterministic safe fallback pattern (never produces 3-in-a-row, guaranteed swap at (0,0)<->(0,1))
  const fallbackPattern: MergePieceType[] = ['p', 'n', 'r', 'b', 'q', 'k'];
  const fallback: MergeBoard = Array.from({ length: MERGE_BOARD_SIZE }, (_, r) =>
    Array.from({ length: MERGE_BOARD_SIZE }, (_, c) =>
      createCell(fallbackPattern[(r * 2 + c) % fallbackPattern.length])
    )
  );
  // Create guaranteed valid swap: (0,0)='p' <-> (0,1)='n' after setting (0,2)='p' and (0,3)='p'
  fallback[0][0] = createCell('p');
  fallback[0][1] = createCell('n');
  fallback[0][2] = createCell('p');
  fallback[0][3] = createCell('p');
  return fallback;
}

function applyGravityAndRefill(
  board: MergeBoard,
  rng: () => number
): { nextBoard: MergeBoard; dropTracks: MergeDropTrack[] } {
  const nextBoard: MergeBoard = Array.from({ length: MERGE_BOARD_SIZE }, () =>
    Array.from({ length: MERGE_BOARD_SIZE }, () => null)
  );
  const dropTracks: MergeDropTrack[] = [];

  for (let c = 0; c < MERGE_BOARD_SIZE; c++) {
    const survivors: { cell: MergeCell; origR: number }[] = [];
    for (let r = MERGE_BOARD_SIZE - 1; r >= 0; r--) {
      const cell = board[r][c];
      if (cell) {
        survivors.push({ cell, origR: r });
      }
    }

    let writeR = MERGE_BOARD_SIZE - 1;
    for (const item of survivors) {
      nextBoard[writeR][c] = item.cell;
      if (item.origR !== writeR) {
        dropTracks.push({
          id: item.cell.id,
          type: item.cell.type,
          fromR: item.origR,
          toR: writeR,
          c,
        });
      }
      writeR -= 1;
    }

    let spawnDepth = 1;
    while (writeR >= 0) {
      const newCell = createCell(pickBalancedRandomPiece(rng));
      nextBoard[writeR][c] = newCell;
      dropTracks.push({
        id: newCell.id,
        type: newCell.type,
        fromR: -spawnDepth,
        toR: writeR,
        c,
      });
      spawnDepth += 1;
      writeR -= 1;
    }
  }

  return { nextBoard, dropTracks };
}

function resolveSingleWave(
  board: MergeBoard,
  waveIndex: number,
  preferredPivots: MergeCoord[],
  rng: () => number
): MergeWave | null {
  const matches = findAllLineMatches(board, preferredPivots);
  if (matches.length === 0) return null;

  // Deduplicate cleared cells across ALL matches and Match-5 sweeps in this wave
  const clearedMap = new Map<string, { coord: MergeCoord; type: MergePieceType }>();
  const spawns: MergeSpawnEvent[] = [];
  const spawnCoordSet = new Set<string>();
  const skills: MergeSkillEvent[] = [];

  const markClear = (coord: MergeCoord) => {
    if (!isValidCoord(coord.r, coord.c)) return;
    const cell = board[coord.r][coord.c];
    if (!cell) return;
    const key = `${coord.r},${coord.c}`;
    if (!clearedMap.has(key)) {
      clearedMap.set(key, { coord: { r: coord.r, c: coord.c }, type: cell.type });
    }
  };

  for (const match of matches) {
    for (const cellCoord of match.cells) {
      markClear(cellCoord);
    }

    if (match.kind === 'match4') {
      const upgraded = MERGE_FOUR_UPGRADE_MAP[match.type];
      if (upgraded) {
        const key = `${match.pivot.r},${match.pivot.c}`;
        if (!spawnCoordSet.has(key)) {
          spawnCoordSet.add(key);
          spawns.push({
            coord: { ...match.pivot },
            type: upgraded,
            sourceType: match.type,
            reason: 'upgrade4',
          });
        }
      }
    } else if (match.kind === 'match5') {
      if (match.type === 'p') {
        // 5 Tốt: score 5 Pawns first (50 pts), then spawn 1 King (no sweep, no +100 pts)
        const key = `${match.pivot.r},${match.pivot.c}`;
        if (!spawnCoordSet.has(key)) {
          spawnCoordSet.add(key);
          spawns.push({
            coord: { ...match.pivot },
            type: 'k',
            sourceType: 'p',
            reason: 'pawn5',
          });
        }
      } else {
        const affected = getMatch5SweepCoords(match.type, match.pivot);
        for (const target of affected) {
          markClear(target);
        }
        skills.push({
          type: match.type,
          pivot: { ...match.pivot },
          affectedCells: affected,
        });
      }
    }
  }

  const clearedCoords: MergeCoord[] = [];
  const clearedByType = createEmptyPieceCounter();
  let baseScore = 0;

  for (const entry of clearedMap.values()) {
    clearedCoords.push(entry.coord);
    clearedByType[entry.type] += 1;
    baseScore += MERGE_PIECE_SCORES[entry.type];
  }

  // Balanced cascade & skill bonuses:
  // Wave 0 has 1.0x multiplier so e.g. 5 Tốt on a single swap yields exact 50 pts.
  const comboMultiplier = waveIndex === 0 ? 1 : 1 + Math.min(waveIndex, 6) * 0.2;
  const skillBonus = skills.reduce((sum, s) => sum + (s.type === 'k' ? 120 : 50), 0);
  const waveScore = Math.round(baseScore * comboMultiplier) + skillBonus;

  const boardAfterClear = cloneMergeBoard(board);
  for (const coord of clearedCoords) {
    boardAfterClear[coord.r][coord.c] = null;
  }

  // Place spawned upgraded pieces (Match-4 upgrades & 5-Pawn -> King)
  for (const spawn of spawns) {
    boardAfterClear[spawn.coord.r][spawn.coord.c] = createCell(spawn.type);
  }

  const { nextBoard: boardAfterGravity, dropTracks } = applyGravityAndRefill(
    boardAfterClear,
    rng
  );

  return {
    waveIndex,
    matches,
    clearedCoords,
    clearedByType,
    spawns,
    skills,
    waveScore,
    boardAfterClear,
    boardAfterGravity,
    dropTracks,
  };
}

/**
 * Attempts a player swap from `from` to `to`.
 * - Rejects non-adjacent swaps or swaps yielding 0 matches (board stays unchanged).
 * - Resolves all initial matches, Match-4 upgrades, Match-5 skills, gravity, and cascades.
 * - Automatically shuffles (at 0 move cost) if the settled board has 0 valid swaps.
 */
export function resolveSwap(
  board: MergeBoard,
  from: MergeCoord,
  to: MergeCoord,
  rng: () => number = Math.random
): MergeSwapResolution {
  const emptyCounts = createEmptyPieceCounter();
  if (
    !isValidCoord(from.r, from.c) ||
    !isValidCoord(to.r, to.c) ||
    !areAdjacent(from, to)
  ) {
    return {
      valid: false,
      from,
      to,
      waves: [],
      finalBoard: cloneMergeBoard(board),
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  const working = cloneMergeBoard(board);
  const pieceFrom = working[from.r][from.c];
  const pieceTo = working[to.r][to.c];
  if (!pieceFrom || !pieceTo || pieceFrom.type === pieceTo.type) {
    return {
      valid: false,
      from,
      to,
      waves: [],
      finalBoard: cloneMergeBoard(board),
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  // Perform swap
  working[from.r][from.c] = pieceTo;
  working[to.r][to.c] = pieceFrom;

  // Quick validity check
  if (findAllLineMatches(working, [to, from]).length === 0) {
    return {
      valid: false,
      from,
      to,
      waves: [],
      finalBoard: cloneMergeBoard(board),
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  const waves: MergeWave[] = [];
  const totalClearedByType = createEmptyPieceCounter();
  let totalScoreGained = 0;
  let totalUpgradesCreated = 0;
  let totalMatch5Skills = 0;

  let currentBoard = working;
  let waveIndex = 0;

  while (waveIndex < 40) {
    const preferred = waveIndex === 0 ? [to, from] : [];
    const wave = resolveSingleWave(currentBoard, waveIndex, preferred, rng);
    if (!wave) break;

    waves.push(wave);
    totalScoreGained += wave.waveScore;
    totalUpgradesCreated += wave.spawns.length;
    totalMatch5Skills += wave.skills.length;
    for (const type of MERGE_PIECE_TYPES) {
      totalClearedByType[type] += wave.clearedByType[type];
    }

    currentBoard = wave.boardAfterGravity;
    waveIndex += 1;
  }

  let didAutoShuffle = false;
  let shuffledBoard: MergeBoard | null = null;

  if (findValidMoves(currentBoard).length === 0) {
    didAutoShuffle = true;
    shuffledBoard = shuffleBoardPreservingPieces(currentBoard, rng);
    currentBoard = shuffledBoard;
  }

  return {
    valid: true,
    from,
    to,
    waves,
    finalBoard: currentBoard,
    totalScoreGained,
    totalClearedByType,
    totalUpgradesCreated,
    totalMatch5Skills,
    didAutoShuffle,
    shuffledBoard,
  };
}

function runCascadeLoopAndShuffle(
  startingBoard: MergeBoard,
  firstWavePreferredPivots: MergeCoord[],
  rng: () => number
): {
  waves: MergeWave[];
  finalBoard: MergeBoard;
  cascadeScore: number;
  cascadeClearedByType: Record<MergePieceType, number>;
  upgradesCreated: number;
  match5Skills: number;
  didAutoShuffle: boolean;
  shuffledBoard: MergeBoard | null;
} {
  const waves: MergeWave[] = [];
  const cascadeClearedByType = createEmptyPieceCounter();
  let cascadeScore = 0;
  let upgradesCreated = 0;
  let match5Skills = 0;

  let currentBoard = startingBoard;
  let waveIndex = 0;

  while (waveIndex < 40) {
    const preferred = waveIndex === 0 ? firstWavePreferredPivots : [];
    const wave = resolveSingleWave(currentBoard, waveIndex, preferred, rng);
    if (!wave) break;

    waves.push(wave);
    cascadeScore += wave.waveScore;
    upgradesCreated += wave.spawns.length;
    match5Skills += wave.skills.length;
    for (const type of MERGE_PIECE_TYPES) {
      cascadeClearedByType[type] += wave.clearedByType[type];
    }

    currentBoard = wave.boardAfterGravity;
    waveIndex += 1;
  }

  let didAutoShuffle = false;
  let shuffledBoard: MergeBoard | null = null;
  if (findValidMoves(currentBoard).length === 0) {
    didAutoShuffle = true;
    shuffledBoard = shuffleBoardPreservingPieces(currentBoard, rng);
    currentBoard = shuffledBoard;
  }

  return {
    waves,
    finalBoard: currentBoard,
    cascadeScore,
    cascadeClearedByType,
    upgradesCreated,
    match5Skills,
    didAutoShuffle,
    shuffledBoard,
  };
}

/**
 * Booster 1: Remove Piece – removes any single piece, drops pieces above, and triggers cascades.
 * Costs 0 moves. Returns valid: false if target cell is empty or out of bounds.
 */
export function resolveRemovePieceBooster(
  board: MergeBoard,
  target: MergeCoord,
  rng: () => number = Math.random
): MergeRemoveResolution {
  const emptyCounts = createEmptyPieceCounter();
  if (!isValidCoord(target.r, target.c)) {
    const cloned = cloneMergeBoard(board);
    return {
      valid: false,
      target,
      removedType: null,
      initialBoardAfterClear: cloned,
      initialBoardAfterGravity: cloned,
      initialDropTracks: [],
      initialScoreGained: 0,
      waves: [],
      finalBoard: cloned,
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  const targetCell = board[target.r][target.c];
  if (!targetCell) {
    const cloned = cloneMergeBoard(board);
    return {
      valid: false,
      target,
      removedType: null,
      initialBoardAfterClear: cloned,
      initialBoardAfterGravity: cloned,
      initialDropTracks: [],
      initialScoreGained: 0,
      waves: [],
      finalBoard: cloned,
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  const removedType = targetCell.type;
  const initialScoreGained = MERGE_PIECE_SCORES[removedType];

  const initialBoardAfterClear = cloneMergeBoard(board);
  initialBoardAfterClear[target.r][target.c] = null;

  const { nextBoard: initialBoardAfterGravity, dropTracks: initialDropTracks } =
    applyGravityAndRefill(initialBoardAfterClear, rng);

  const cascade = runCascadeLoopAndShuffle(initialBoardAfterGravity, [], rng);

  const totalClearedByType = { ...cascade.cascadeClearedByType };
  totalClearedByType[removedType] += 1;

  return {
    valid: true,
    target,
    removedType,
    initialBoardAfterClear,
    initialBoardAfterGravity,
    initialDropTracks,
    initialScoreGained,
    waves: cascade.waves,
    finalBoard: cascade.finalBoard,
    totalScoreGained: initialScoreGained + cascade.cascadeScore,
    totalClearedByType,
    totalUpgradesCreated: cascade.upgradesCreated,
    totalMatch5Skills: cascade.match5Skills,
    didAutoShuffle: cascade.didAutoShuffle,
    shuffledBoard: cascade.shuffledBoard,
  };
}

/**
 * Booster 2: Pawn Promotion – transforms a selected Pawn ('p') randomly into
 * Knight ('n'), Rook ('r'), Bishop ('b'), or Queen ('q') — NEVER King ('k').
 * Does NOT award points immediately for the promoted piece itself; any resulting
 * line match is processed normally. Costs 0 moves.
 */
export function resolvePawnPromotionBooster(
  board: MergeBoard,
  target: MergeCoord,
  rng: () => number = Math.random
): MergePromoteResolution {
  const emptyCounts = createEmptyPieceCounter();
  if (!isValidCoord(target.r, target.c) || board[target.r][target.c]?.type !== 'p') {
    const cloned = cloneMergeBoard(board);
    return {
      valid: false,
      target,
      promotedTo: null,
      boardAfterPromote: cloned,
      waves: [],
      finalBoard: cloned,
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  const idx = Math.min(
    PAWN_PROMOTION_POOL.length - 1,
    Math.floor(rng() * PAWN_PROMOTION_POOL.length)
  );
  const promotedTo = PAWN_PROMOTION_POOL[idx];

  const boardAfterPromote = cloneMergeBoard(board);
  boardAfterPromote[target.r][target.c] = createCell(promotedTo);

  const cascade = runCascadeLoopAndShuffle(boardAfterPromote, [target], rng);

  return {
    valid: true,
    target,
    promotedTo,
    boardAfterPromote,
    waves: cascade.waves,
    finalBoard: cascade.finalBoard,
    totalScoreGained: cascade.cascadeScore,
    totalClearedByType: cascade.cascadeClearedByType,
    totalUpgradesCreated: cascade.upgradesCreated,
    totalMatch5Skills: cascade.match5Skills,
    didAutoShuffle: cascade.didAutoShuffle,
    shuffledBoard: cascade.shuffledBoard,
  };
}

/**
 * Booster 3: Free Swap – swaps any two distinct pieces anywhere on the 8x8 board
 * without adjacency restrictions, then checks & resolves all valid matches.
 * Rejects same-cell or identical piece types without consuming the booster.
 */
export function resolveFreeSwapBooster(
  board: MergeBoard,
  from: MergeCoord,
  to: MergeCoord,
  rng: () => number = Math.random
): MergeSwapResolution {
  const emptyCounts = createEmptyPieceCounter();
  if (
    !isValidCoord(from.r, from.c) ||
    !isValidCoord(to.r, to.c) ||
    (from.r === to.r && from.c === to.c)
  ) {
    return {
      valid: false,
      from,
      to,
      waves: [],
      finalBoard: cloneMergeBoard(board),
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  const working = cloneMergeBoard(board);
  const pieceFrom = working[from.r][from.c];
  const pieceTo = working[to.r][to.c];

  if (!pieceFrom || !pieceTo || pieceFrom.type === pieceTo.type) {
    return {
      valid: false,
      from,
      to,
      waves: [],
      finalBoard: cloneMergeBoard(board),
      totalScoreGained: 0,
      totalClearedByType: emptyCounts,
      totalUpgradesCreated: 0,
      totalMatch5Skills: 0,
      didAutoShuffle: false,
      shuffledBoard: null,
    };
  }

  working[from.r][from.c] = pieceTo;
  working[to.r][to.c] = pieceFrom;

  const cascade = runCascadeLoopAndShuffle(working, [to, from], rng);

  return {
    valid: true,
    from,
    to,
    waves: cascade.waves,
    finalBoard: cascade.finalBoard,
    totalScoreGained: cascade.cascadeScore,
    totalClearedByType: cascade.cascadeClearedByType,
    totalUpgradesCreated: cascade.upgradesCreated,
    totalMatch5Skills: cascade.match5Skills,
    didAutoShuffle: cascade.didAutoShuffle,
    shuffledBoard: cascade.shuffledBoard,
  };
}

export interface MissionProgressSnapshot {
  score: number;
  collectedByType: Record<MergePieceType, number>;
  upgradesCreated: number;
  match5SkillsTriggered: number;
}

export function getMissionCurrentValue(
  mission: MergeMission,
  snapshot: MissionProgressSnapshot
): number {
  switch (mission.type) {
    case 'collect':
      return mission.pieceType ? snapshot.collectedByType[mission.pieceType] ?? 0 : 0;
    case 'score':
      return snapshot.score;
    case 'upgrade':
      return snapshot.upgradesCreated;
    case 'match5':
      return snapshot.match5SkillsTriggered;
  }
}

export function isMissionCompleted(
  mission: MergeMission,
  snapshot: MissionProgressSnapshot
): boolean {
  return getMissionCurrentValue(mission, snapshot) >= mission.target;
}

export function areAllMissionsCompleted(
  missions: MergeMission[],
  snapshot: MissionProgressSnapshot
): boolean {
  return missions.every((m) => isMissionCompleted(m, snapshot));
}

export function calculateMergeStars(
  score: number,
  starThresholds: [number, number, number],
  missionsCompleted: boolean
): number {
  if (!missionsCompleted) return 0;
  if (score >= starThresholds[2]) return 3;
  if (score >= starThresholds[1]) return 2;
  return 1;
}

export function createEmptyMergeStats(): MergeProgressStats {
  return {
    totalScore: 0,
    totalMatches: 0,
    totalUpgrades: 0,
    totalMatch5Skills: 0,
    collectedByType: createEmptyPieceCounter(),
  };
}
