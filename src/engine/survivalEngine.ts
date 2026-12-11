import type {
  SurvivalCoord,
  SurvivalFaction,
  SurvivalGameState,
  SurvivalOutpost,
  SurvivalPieceType,
  SurvivalStageSnapshot,
  SurvivalStageTemplate,
  SurvivalTerrainType,
  SurvivalUnit,
} from '../types/survival';

export const SURVIVAL_MAX_ESCORTS = 8;

export const SURVIVAL_PIECE_NAMES: Record<SurvivalPieceType, string> = {
  k: 'Vua',
  q: 'Hậu',
  r: 'Xe',
  b: 'Tượng',
  n: 'Mã',
  p: 'Tốt',
};

export const SURVIVAL_GOLD_REWARDS: Record<SurvivalPieceType, number> = {
  p: 5,
  n: 15,
  b: 15,
  r: 20,
  q: 30,
  k: 0, // Enemy Kings strictly never drop gold
};

export const SURVIVAL_UNIT_PRICES: Record<Exclude<SurvivalPieceType, 'k'>, number> = {
  p: 10,
  n: 25,
  b: 25,
  r: 35,
  q: 60,
};

export const SURVIVAL_DISENGAGE_RADIUS = 8;
export const SURVIVAL_DISENGAGE_ROUNDS_REQUIRED = 2;

export function coordToKey(c: SurvivalCoord): string {
  return `${c.r},${c.c}`;
}

export function sameCoord(a: SurvivalCoord | null | undefined, b: SurvivalCoord | null | undefined): boolean {
  return Boolean(a && b && a.r === b.r && a.c === b.c);
}

export function chebyshevDist(a: SurvivalCoord, b: SurvivalCoord): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c));
}

export function isInsideGrid(state: Pick<SurvivalGameState, 'width' | 'height'>, c: SurvivalCoord): boolean {
  return c.r >= 0 && c.r < state.height && c.c >= 0 && c.c < state.width;
}

export function isImpassableTerrain(t: SurvivalTerrainType): boolean {
  return t === 'wall' || t === 'mountain';
}

export function isLandableTerrain(t: SurvivalTerrainType): boolean {
  return t !== 'wall' && t !== 'mountain' && t !== 'river';
}

export function getUnitAt(units: SurvivalUnit[], coord: SurvivalCoord): SurvivalUnit | undefined {
  return units.find((u) => u.coord.r === coord.r && u.coord.c === coord.c);
}

export function getOutpostAt(outposts: SurvivalOutpost[], coord: SurvivalCoord): SurvivalOutpost | undefined {
  return outposts.find((op) =>
    op.territoryTiles.some((t) => t.r === coord.r && t.c === coord.c)
  );
}

/**
 * Checks whether a Knight jump from `from` to `to` tries to pass directly
 * through solid impassable walls/mountains along ALL shortest grid routes.
 * Knights freely jump over rivers, bushes, and other chess pieces.
 */
function knightBlockedByWalls(
  state: Pick<SurvivalGameState, 'grid' | 'width' | 'height'>,
  from: SurvivalCoord,
  to: SurvivalCoord
): boolean {
  const dr = to.r - from.r;
  const dc = to.c - from.c;
  const stepR = Math.sign(dr);
  const stepC = Math.sign(dc);

  // Two natural L-corridors between from and to:
  // Path A: 2 steps along long axis then 1 along short axis (or diagonal + straight)
  // If long-axis neighbor is impassable AND diagonal midpoint is impassable, path is sealed by wall/mountain.
  if (Math.abs(dr) === 2 && Math.abs(dc) === 1) {
    const midOrtho1 = state.grid[from.r + stepR][from.c];
    const midOrtho2 = state.grid[from.r + 2 * stepR][from.c];
    const midSide1 = state.grid[from.r][from.c + stepC];
    const midSide2 = state.grid[from.r + stepR][from.c + stepC];
    const pathAClear = !isImpassableTerrain(midOrtho1) && !isImpassableTerrain(midOrtho2);
    const pathBClear = !isImpassableTerrain(midSide1) && !isImpassableTerrain(midSide2);
    const diagClear = !isImpassableTerrain(midOrtho1) || !isImpassableTerrain(midSide2);
    return !pathAClear && !pathBClear && !diagClear;
  }

  if (Math.abs(dr) === 1 && Math.abs(dc) === 2) {
    const midOrtho1 = state.grid[from.r][from.c + stepC];
    const midOrtho2 = state.grid[from.r][from.c + 2 * stepC];
    const midSide1 = state.grid[from.r + stepR][from.c];
    const midSide2 = state.grid[from.r + stepR][from.c + stepC];
    const pathAClear = !isImpassableTerrain(midOrtho1) && !isImpassableTerrain(midOrtho2);
    const pathBClear = !isImpassableTerrain(midSide1) && !isImpassableTerrain(midSide2);
    const diagClear = !isImpassableTerrain(midOrtho1) || !isImpassableTerrain(midSide2);
    return !pathAClear && !pathBClear && !diagClear;
  }

  return false;
}

/**
 * Computes all legal Survival chess moves for a single unit, strictly obeying:
 * - Standard chess movement geometry
 * - Survival terrain: walls/mountains impassable; rivers crossable ONLY by Knights jumping;
 *   bushes block sliding attacks passing through them for B/R/Q (can land on bush, stops ray)
 *   while pieces inside a bush can still attack/move outward legally.
 * - Special Pawn rules: 1 orthogonal step (up/down/left/right) onto empty landable tile,
 *   1 diagonal capture onto enemy unit, NEVER promotes, and individual `previousCoord` block.
 * - Combat isolation: if `phase === 'combat'`, unit must be a participant and can only
 *   capture enemies inside `enemyParticipantIds` (allies) or `allyParticipantIds` (enemies).
 */
export function getOutpostOfUnit(
  outposts: SurvivalOutpost[],
  unit: SurvivalUnit
): SurvivalOutpost | undefined {
  if (unit.outpostId) {
    return outposts.find((op) => op.id === unit.outpostId);
  }
  return getOutpostAt(outposts, unit.coord);
}

export function getLegalSurvivalMoves(
  state: SurvivalGameState,
  unit: SurvivalUnit,
  options: { ignoreCombatLock?: boolean; attackOnly?: boolean } = {}
): SurvivalCoord[] {
  const { ignoreCombatLock = false, attackOnly = false } = options;

  // Player commands the ENTIRE allied army at all times; only enemy AI units are scoped to active encounter
  if (state.phase === 'combat' && !ignoreCombatLock && state.combat && unit.faction === 'enemy') {
    if (!state.combat.enemyParticipantIds.includes(unit.id)) {
      return [];
    }
  }

  const moves: SurvivalCoord[] = [];
  const { r, c } = unit.coord;

  const canCaptureTarget = (target: SurvivalUnit): boolean => {
    if (target.faction === unit.faction) return false;
    // Phase A Outpost Siege Rule: allies cannot initiate attacks against outpost defenders
    // until the Allied King physically enters that outpost's Command Area (assaultActive = true).
    if (unit.faction === 'ally' && target.faction === 'enemy') {
      const targetOutpost = getOutpostOfUnit(state.outposts, target);
      if (targetOutpost && !targetOutpost.captured && !targetOutpost.assaultActive) {
        return false;
      }
    }
    return true;
  };

  if (unit.type === 'p') {
    // 4 orthogonal step moves (onto empty landable tile, never back to previousCoord)
    if (!attackOnly) {
      const orthoDirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of orthoDirs) {
        const dest = { r: r + dr, c: c + dc };
        if (!isInsideGrid(state, dest)) continue;
        if (sameCoord(dest, unit.previousCoord)) continue;
        const terrain = state.grid[dest.r][dest.c];
        if (!isLandableTerrain(terrain)) continue;
        if (getUnitAt(state.units, dest)) continue;
        moves.push(dest);
      }
    }

    // 4 diagonal capture steps onto enemy units (also obeys previousCoord restriction)
    const diagDirs = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
    for (const [dr, dc] of diagDirs) {
      const dest = { r: r + dr, c: c + dc };
      if (!isInsideGrid(state, dest)) continue;
      if (sameCoord(dest, unit.previousCoord)) continue;
      const terrain = state.grid[dest.r][dest.c];
      if (!isLandableTerrain(terrain)) continue;
      const occupant = getUnitAt(state.units, dest);
      if (attackOnly) {
        if (!occupant || canCaptureTarget(occupant)) {
          moves.push(dest);
        }
      } else if (occupant && canCaptureTarget(occupant)) {
        moves.push(dest);
      }
    }
    return moves;
  }

  if (unit.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const dest = { r: r + dr, c: c + dc };
        if (!isInsideGrid(state, dest)) continue;
        const terrain = state.grid[dest.r][dest.c];
        if (!isLandableTerrain(terrain)) continue;
        const occupant = getUnitAt(state.units, dest);
        if (!occupant || canCaptureTarget(occupant)) {
          moves.push(dest);
        }
      }
    }
    return moves;
  }

  if (unit.type === 'n') {
    const jumps = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const dest = { r: r + dr, c: c + dc };
      if (!isInsideGrid(state, dest)) continue;
      const terrain = state.grid[dest.r][dest.c];
      if (!isLandableTerrain(terrain)) continue;
      if (knightBlockedByWalls(state, unit.coord, dest)) continue;
      const occupant = getUnitAt(state.units, dest);
      if (!occupant || canCaptureTarget(occupant)) {
        moves.push(dest);
      }
    }
    return moves;
  }

  // Sliding pieces: Rook ('r'), Bishop ('b'), Queen ('q')
  const exploredSet =
    unit.faction === 'ally' && state.exploredKeys.length > 0
      ? new Set(state.exploredKeys)
      : null;

  const rayDirs: [number, number][] = [];
  if (unit.type === 'r' || unit.type === 'q') {
    rayDirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  if (unit.type === 'b' || unit.type === 'q') {
    rayDirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }

  for (const [dr, dc] of rayDirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (isInsideGrid(state, { r: nr, c: nc })) {
      const dest = { r: nr, c: nc };
      const terrain = state.grid[nr][nc];

      // Walls, mountains, and rivers stop sliding pieces (cannot land on or cross)
      if (!isLandableTerrain(terrain)) {
        break;
      }

      const isTileExplored = !exploredSet || exploredSet.has(coordToKey(dest));

      const occupant = getUnitAt(state.units, dest);
      if (occupant) {
        if (canCaptureTarget(occupant)) {
          moves.push(dest);
        }
        break; // Blocked by piece
      }

      moves.push(dest);

      // Fog of War integrity: an ally may step at most 1 square into unexplored fog
      // per movement command, never chaining across multiple unexplored squares.
      if (!isTileExplored) {
        break;
      }

      // Bushes allow landing/attacking onto the bush tile, then BLOCK attacks/movement passing through!
      if (terrain === 'bush') {
        break;
      }

      nr += dr;
      nc += dc;
    }
  }

  return moves;
}

/**
 * Checks silently if the Allied King is currently attacked by any enemy unit
 * under full Survival terrain & piece movement rules.
 */
export function isAlliedKingInCheck(state: SurvivalGameState): boolean {
  const allyKing = state.units.find((u) => u.faction === 'ally' && u.type === 'k');
  if (!allyKing) return false;

  const enemies = state.units.filter((u) => u.faction === 'enemy');
  for (const enemy of enemies) {
    const attacks = getLegalSurvivalMoves(state, enemy, {
      ignoreCombatLock: true,
      attackOnly: true,
    });
    if (attacks.some((sq) => sameCoord(sq, allyKing.coord))) {
      return true;
    }
  }
  return false;
}

/**
 * Computes currently visible tiles & newly explored tiles from ALL allied unit positions.
 * Enemies inside bushes remain concealed unless an ally is adjacent (dist <= 1)
 * or currently engaged in combat with that hidden enemy.
 */
export function computeFogVisibility(state: SurvivalGameState): {
  visibleSet: Set<string>;
  exploredKeys: string[];
  concealedEnemyIds: Set<string>;
} {
  const visibleSet = new Set<string>();
  const exploredSet = new Set<string>(state.exploredKeys);

  const allies = state.units.filter((u) => u.faction === 'ally');
  for (const ally of allies) {
    const radius = ally.type === 'k' || ally.type === 'q' || ally.type === 'b' ? 4 : 3;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const pt = { r: ally.coord.r + dr, c: ally.coord.c + dc };
        if (!isInsideGrid(state, pt)) continue;
        if (Math.abs(dr) + Math.abs(dc) <= radius + 1) {
          const key = coordToKey(pt);
          visibleSet.add(key);
          exploredSet.add(key);
        }
      }
    }
  }

  const concealedEnemyIds = new Set<string>();
  for (const enemy of state.units) {
    if (enemy.faction !== 'enemy') continue;
    const terrain = state.grid[enemy.coord.r][enemy.coord.c];
    const enemyKey = coordToKey(enemy.coord);
    const inVision = visibleSet.has(enemyKey);

    if (!inVision) {
      concealedEnemyIds.add(enemy.id);
      continue;
    }

    if (terrain === 'bush') {
      const spottedClose = allies.some((a) => chebyshevDist(a.coord, enemy.coord) <= 1);
      const inCombatParticipant =
        state.phase === 'combat' &&
        Boolean(state.combat?.enemyParticipantIds.includes(enemy.id));
      if (!spottedClose && !inCombatParticipant) {
        concealedEnemyIds.add(enemy.id);
      }
    }
  }

  return {
    visibleSet,
    exploredKeys: Array.from(exploredSet),
    concealedEnemyIds,
  };
}

export function createSurvivalStateFromTemplate(
  template: SurvivalStageTemplate,
  snapshot: SurvivalStageSnapshot,
  customDeployment?: Array<{ id: string; type: SurvivalPieceType; coord: SurvivalCoord }>
): SurvivalGameState {
  const units: SurvivalUnit[] = [];

  const kingEntry = snapshot.alliedRoster.find((r) => r.type === 'k') ?? {
    id: 'ally-king',
    type: 'k' as SurvivalPieceType,
  };
  units.push({
    id: kingEntry.id,
    type: 'k',
    faction: 'ally',
    coord: { ...template.allyKingStart },
    previousCoord: null,
  });

  const occupiedKeys = new Set<string>([coordToKey(template.allyKingStart)]);

  const escorts = snapshot.alliedRoster
    .filter((r) => r.type !== 'k')
    .slice(0, SURVIVAL_MAX_ESCORTS);

  escorts.forEach((esc) => {
    const requestedCoord = customDeployment?.find((d) => d.id === esc.id)?.coord;
    let chosenSlot = requestedCoord;

    if (
      !chosenSlot ||
      !isLandableTerrain(template.grid[chosenSlot.r]?.[chosenSlot.c] ?? 'wall') ||
      occupiedKeys.has(coordToKey(chosenSlot))
    ) {
      chosenSlot = template.deploymentSlots.find(
        (sl) =>
          isLandableTerrain(template.grid[sl.r]?.[sl.c] ?? 'wall') &&
          !occupiedKeys.has(coordToKey(sl))
      );
    }

    if (chosenSlot) {
      occupiedKeys.add(coordToKey(chosenSlot));
      units.push({
        id: esc.id,
        type: esc.type,
        faction: 'ally',
        coord: { ...chosenSlot },
        previousCoord: null,
      });
    }
  });

  template.enemies.forEach((en) => {
    units.push({
      ...en,
      faction: 'enemy',
      coord: { ...en.coord },
      patrolAnchor: en.patrolAnchor ?? (!en.outpostId ? { ...en.coord } : undefined),
      previousCoord: null,
    });
  });

  const outposts: SurvivalOutpost[] = template.outposts.map((op) => ({
    ...op,
    centerCoord: { ...op.centerCoord },
    commandAreaTiles: op.commandAreaTiles.map((t) => ({ ...t })),
    territoryTiles: op.territoryTiles.map((t) => ({ ...t })),
    assaultActive: false,
    captured: false,
    enemyKingDefeated: false,
    shopStatus: 'locked',
    shopInventory: op.shopInventory.map((item) => ({ ...item })),
  }));

  const initial: SurvivalGameState = {
    stageId: template.id,
    regionName: template.regionName,
    title: template.title,
    width: template.width,
    height: template.height,
    grid: template.grid.map((row) => [...row]),
    units,
    outposts,
    gold: snapshot.gold,
    phase: 'free_march',
    combat: null,
    kingCheckRounds: 0,
    exploredKeys: [],
    marchStepCount: 0,
    enemiesDefeated: 0,
    lastEventMessage: null,
    isFinalStage: Boolean(template.isFinalStage),
  };

  const fog = computeFogVisibility(initial);
  initial.exploredKeys = fog.exploredKeys;
  return initial;
}

function buildCombatEncounter(
  state: SurvivalGameState,
  triggerAlly: SurvivalUnit,
  outpost: SurvivalOutpost | undefined,
  triggerEnemy: SurvivalUnit | undefined,
  initialTurn: 'ally' | 'enemy' = 'enemy',
  customMessage?: string
): SurvivalGameState {
  const encounterCenter = triggerEnemy?.coord ?? triggerAlly.coord;
  const enemyIds = new Set<string>();
  const allyIds = new Set<string>(
    state.units.filter((u) => u.faction === 'ally').map((u) => u.id)
  );

  if (outpost && !outpost.captured) {
    for (const u of state.units) {
      if (u.faction !== 'enemy') continue;
      const inTerr = outpost.territoryTiles.some((t) => sameCoord(t, u.coord));
      if (u.outpostId === outpost.id || inTerr) {
        enemyIds.add(u.id);
      }
    }
  } else if (triggerEnemy) {
    enemyIds.add(triggerEnemy.id);
    for (const u of state.units) {
      if (u.faction === 'enemy' && !u.outpostId && chebyshevDist(u.coord, encounterCenter) <= 5) {
        enemyIds.add(u.id);
      }
    }
  }

  if (enemyIds.size === 0) {
    return state;
  }

  const title = outpost && !outpost.captured
    ? outpost.assaultActive
      ? `Tổng công: ${outpost.name}`
      : `Trinh sát: ${outpost.name}`
    : 'Chạm trán đội tuần tra địch';

  const defaultMsg =
    initialTurn === 'enemy'
      ? outpost && !outpost.captured && !outpost.assaultActive
        ? `Quân thủ ${outpost.name} phát hiện trinh sát! Địch phản công trước (đưa Vua vào Khu Chỉ Huy để phản kích).`
        : `${title} — Địch nắm quyền phản công đầu tiên!`
      : `${title} — Lượt của bạn!`;

  return {
    ...state,
    phase: 'combat',
    kingCheckRounds: 0,
    combat: {
      outpostId: outpost && !outpost.captured ? outpost.id : null,
      encounterTitle: title,
      turn: initialTurn,
      roundCount: 0,
      allyParticipantIds: Array.from(allyIds),
      enemyParticipantIds: Array.from(enemyIds),
      disengagementRounds: 0,
      disengagementCountdownActive: false,
      allyActedInCurrentDisengageRound: false,
      enemyActedInCurrentDisengageRound: false,
      enemyRetreating: false,
    },
    lastEventMessage: customMessage ?? defaultMsg,
  };
}

export function evaluateCombatDisengagement(state: SurvivalGameState): {
  eligible: boolean;
  minDistance: number;
  blockedByThreat: boolean;
  blockedByOutpostArea: boolean;
} {
  if (state.phase !== 'combat' || !state.combat) {
    return {
      eligible: false,
      minDistance: 0,
      blockedByThreat: false,
      blockedByOutpostArea: false,
    };
  }

  const allies = state.units.filter((u) => u.faction === 'ally');
  const enemies = state.units.filter(
    (u) => u.faction === 'enemy' && state.combat!.enemyParticipantIds.includes(u.id)
  );

  if (allies.length === 0 || enemies.length === 0) {
    return {
      eligible: false,
      minDistance: Infinity,
      blockedByThreat: false,
      blockedByOutpostArea: false,
    };
  }

  let minDistance = Infinity;
  for (const enemy of enemies) {
    for (const ally of allies) {
      const d = chebyshevDist(enemy.coord, ally.coord);
      if (d < minDistance) minDistance = d;
    }
  }

  // Section 5: Outpost defenders inside their active outpost territory keep the siege active
  let blockedByOutpostArea = false;
  if (state.combat.outpostId) {
    const activeOp = state.outposts.find((op) => op.id === state.combat!.outpostId);
    if (activeOp && !activeOp.captured) {
      blockedByOutpostArea = enemies.some((e) =>
        activeOp.territoryTiles.some((t) => sameCoord(t, e.coord))
      );
    }
  }

  // Safety checks: actual legal attacks and King check keep combat active
  let blockedByThreat = isAlliedKingInCheck(state);
  if (!blockedByThreat) {
    for (const enemy of enemies) {
      const attacks = getLegalSurvivalMoves(state, enemy, {
        ignoreCombatLock: true,
        attackOnly: true,
      });
      if (attacks.some((sq) => allies.some((a) => sameCoord(sq, a.coord)))) {
        blockedByThreat = true;
        break;
      }
    }
  }

  const eligible =
    minDistance >= SURVIVAL_DISENGAGE_RADIUS &&
    !blockedByThreat &&
    !blockedByOutpostArea;

  return {
    eligible,
    minDistance,
    blockedByThreat,
    blockedByOutpostArea,
  };
}

function applyCombatDisengagementStep(
  state: SurvivalGameState,
  actorFinished: 'ally' | 'enemy',
  options: { enemyRetreatedMove?: boolean; preserveExistingMessage?: boolean } = {}
): SurvivalGameState {
  if (state.phase !== 'combat' || !state.combat) {
    return state;
  }

  const evalRes = evaluateCombatDisengagement(state);
  const prevCombat = state.combat;

  if (!evalRes.eligible) {
    if (prevCombat.disengagementCountdownActive) {
      const resetMsg = options.preserveExistingMessage && state.lastEventMessage
        ? `${state.lastEventMessage} · Địch đã quay lại tầm giao tranh — Bộ đếm rút lui đặt lại!`
        : 'Địch đã quay lại phạm vi giao tranh (< 8 ô) — Bộ đếm tách giao tranh đã đặt lại!';
      return {
        ...state,
        lastEventMessage: resetMsg,
        combat: {
          ...prevCombat,
          disengagementRounds: 0,
          disengagementCountdownActive: false,
          allyActedInCurrentDisengageRound: false,
          enemyActedInCurrentDisengageRound: false,
          enemyRetreating: false,
        },
      };
    }

    return {
      ...state,
      combat: {
        ...prevCombat,
        enemyRetreating:
          actorFinished === 'enemy' ? Boolean(options.enemyRetreatedMove) : prevCombat.enemyRetreating,
      },
    };
  }

  // Condition met: all participating enemies >= 8 squares away, no legal threat, not holding outpost defense
  if (!prevCombat.disengagementCountdownActive) {
    const startMsg = options.preserveExistingMessage && state.lastEventMessage
      ? `${state.lastEventMessage} · Địch lùi xa >= 8 ô, bắt đầu đếm ngược tách giao tranh (0/${SURVIVAL_DISENGAGE_ROUNDS_REQUIRED} vòng).`
      : `Địch đã lùi ra xa (>= ${SURVIVAL_DISENGAGE_RADIUS} ô) — Bắt đầu đếm ngược tách giao tranh (0/${SURVIVAL_DISENGAGE_ROUNDS_REQUIRED} vòng).`;
    return {
      ...state,
      lastEventMessage: startMsg,
      combat: {
        ...prevCombat,
        disengagementRounds: 0,
        disengagementCountdownActive: true,
        allyActedInCurrentDisengageRound: false,
        enemyActedInCurrentDisengageRound: false,
        enemyRetreating: true,
      },
    };
  }

  const allyActed = prevCombat.allyActedInCurrentDisengageRound || actorFinished === 'ally';
  const enemyActed = prevCombat.enemyActedInCurrentDisengageRound || actorFinished === 'enemy';

  if (allyActed && enemyActed) {
    const nextRounds = prevCombat.disengagementRounds + 1;
    if (nextRounds >= SURVIVAL_DISENGAGE_ROUNDS_REQUIRED) {
      return {
        ...state,
        phase: 'free_march',
        combat: null,
        kingCheckRounds: 0,
        lastEventMessage:
          'Giao tranh kết thúc – Trở lại Hành Quân Tự Do (Địch đã rút lui khỏi giao tranh).',
      };
    }

    return {
      ...state,
      lastEventMessage: `Địch tiếp tục rút lui — Đếm ngược tách giao tranh: ${nextRounds}/${SURVIVAL_DISENGAGE_ROUNDS_REQUIRED} vòng hoàn chỉnh.`,
      combat: {
        ...prevCombat,
        disengagementRounds: nextRounds,
        allyActedInCurrentDisengageRound: false,
        enemyActedInCurrentDisengageRound: false,
        enemyRetreating: true,
      },
    };
  }

  return {
    ...state,
    combat: {
      ...prevCombat,
      allyActedInCurrentDisengageRound: allyActed,
      enemyActedInCurrentDisengageRound: enemyActed,
      enemyRetreating: true,
    },
  };
}

function handleShopProximityForKing(
  outposts: SurvivalOutpost[],
  kingCoord: SurvivalCoord
): SurvivalOutpost[] {
  return outposts.map((op) => {
    if (!op.captured) return op;
    if (op.shopStatus === 'closed') return op;

    const kingInsideTerritory = op.territoryTiles.some((t) => sameCoord(t, kingCoord));
    if (!kingInsideTerritory) {
      // Shop closes permanently once Allied King leaves outpost area
      return { ...op, shopStatus: 'closed' };
    }
    return op;
  });
}

function resolveOutpostStatusesAndVictory(state: SurvivalGameState): SurvivalGameState {
  let nextOutposts = state.outposts.map((op) => {
    if (op.captured) return op;

    const outpostKingAlive = state.units.some(
      (u) => u.faction === 'enemy' && u.type === 'k' && u.outpostId === op.id
    );
    const enemyKingDefeated = op.enemyKingDefeated || !outpostKingAlive;
    return { ...op, enemyKingDefeated };
  });

  const allyKing = state.units.find((u) => u.faction === 'ally' && u.type === 'k');
  let capturedNowName: string | null = null;

  if (allyKing) {
    nextOutposts = nextOutposts.map((op) => {
      if (op.captured) return op;
      // Strict capture sequence: enemy King MUST be defeated first, then Allied King reaches center square
      if (op.enemyKingDefeated && sameCoord(allyKing.coord, op.centerCoord)) {
        capturedNowName = op.name;
        return {
          ...op,
          assaultActive: true,
          captured: true,
          shopStatus: op.shopInventory.some((item) => item.stock > 0) ? 'ready' : 'closed',
        };
      }
      return op;
    });

    nextOutposts = handleShopProximityForKing(nextOutposts, allyKing.coord);
  }

  let nextPhase = state.phase;
  let msg = state.lastEventMessage;

  if (capturedNowName) {
    msg = `Đã chiếm đóng ${capturedNowName}! Vua đồng minh có thể mở Trại Tuyển Quân 1 lần.`;
  }

  // Stage victory condition: ALL outposts captured
  const allCaptured = nextOutposts.length > 0 && nextOutposts.every((op) => op.captured);
  if (allCaptured && allyKing) {
    nextPhase = state.isFinalStage ? 'campaign_complete' : 'stage_victory';
    msg = state.isFinalStage
      ? 'Chiến thắng tối thượng! Bạn đã chinh phục toàn bộ chiến dịch CHESS SURVIVAL!'
      : `Hoàn thành ${state.title}! Toàn bộ tiền đồn đã được giải phóng.`;
  }

  return {
    ...state,
    outposts: nextOutposts,
    phase: nextPhase,
    combat: nextPhase === 'stage_victory' || nextPhase === 'campaign_complete' ? null : state.combat,
    lastEventMessage: msg,
  };
}

function advanceFreeMarchPatrols(state: SurvivalGameState): SurvivalGameState {
  let workingUnits = state.units.map((u) => ({ ...u, coord: { ...u.coord } }));
  let triggeredEnemy: SurvivalUnit | undefined;
  let triggeredAlly: SurvivalUnit | undefined;
  let patrolSpentAction = false;

  const allies = workingUnits.filter((u) => u.faction === 'ally');
  // Outpost defenders stay inside their defensive areas during Free March; only open patrols roam
  const patrols = workingUnits.filter((u) => u.faction === 'enemy' && !u.outpostId);

  const pursuingCandidates: Array<{
    patrol: SurvivalUnit;
    nearestAlly: SurvivalUnit;
    nearestDist: number;
  }> = [];

  // Pass 1: Check immediate close detection or bush ambush triggers without spending multiple enemy moves
  for (const patrol of patrols) {
    let nearestAlly: SurvivalUnit | null = null;
    let nearestDist = Infinity;
    for (const a of allies) {
      const d = chebyshevDist(patrol.coord, a.coord);
      if (d < nearestDist) {
        nearestDist = d;
        nearestAlly = a;
      }
    }

    if (!nearestAlly) continue;

    const inBush = state.grid[patrol.coord.r][patrol.coord.c] === 'bush';
    const awarenessRange = inBush ? 3 : (patrol.patrolRadius ?? 6);
    if (nearestDist > awarenessRange) continue;

    if (nearestDist <= 2) {
      triggeredEnemy = patrol;
      triggeredAlly = nearestAlly;
      patrolSpentAction = false;
      break;
    }

    if (inBush) {
      // Bush ambushers hold cover and strike only when an ally enters legal attack sight
      const tempState: SurvivalGameState = { ...state, units: workingUnits };
      const bushAttacks = getLegalSurvivalMoves(tempState, patrol, {
        ignoreCombatLock: true,
        attackOnly: true,
      });
      const allyInSight = allies.find((a) =>
        bushAttacks.some((sq) => sameCoord(sq, a.coord))
      );
      if (allyInSight) {
        triggeredEnemy = patrol;
        triggeredAlly = allyInSight;
        patrolSpentAction = false;
        break;
      }
      continue;
    }

    pursuingCandidates.push({ patrol, nearestAlly, nearestDist });
  }

  // Pass 2: Strict 1-to-1 action synchronization — AT MOST ONE enemy unit executes ONE legal move per allied movement action
  if (!triggeredEnemy) {
    let acted = false;

    if (pursuingCandidates.length > 0) {
      pursuingCandidates.sort((a, b) => a.nearestDist - b.nearestDist);
      const startIdx = state.marchStepCount % pursuingCandidates.length;

      for (let offset = 0; offset < pursuingCandidates.length && !acted; offset++) {
        const candidate = pursuingCandidates[(startIdx + offset) % pursuingCandidates.length];
        const { patrol, nearestAlly } = candidate;
        const tempState: SurvivalGameState = { ...state, units: workingUnits };
        const legal = getLegalSurvivalMoves(tempState, patrol, { ignoreCombatLock: true });
        if (legal.length === 0) continue;

        const anchor = patrol.patrolAnchor ?? patrol.coord;
        const maxRoam = (patrol.patrolRadius ?? 6) + 3;

        legal.sort((a, b) => {
          const aOutpostPenalty = getOutpostAt(state.outposts, a) ? 20 : 0;
          const bOutpostPenalty = getOutpostAt(state.outposts, b) ? 20 : 0;
          const aAnchorPenalty = chebyshevDist(a, anchor) > maxRoam ? 8 : 0;
          const bAnchorPenalty = chebyshevDist(b, anchor) > maxRoam ? 8 : 0;
          return (
            chebyshevDist(a, nearestAlly.coord) +
            aOutpostPenalty +
            aAnchorPenalty -
            (chebyshevDist(b, nearestAlly.coord) + bOutpostPenalty + bAnchorPenalty)
          );
        });

        const chosen = legal[0];
        const targetOccupant = getUnitAt(workingUnits, chosen);
        if (targetOccupant && targetOccupant.faction === 'ally') {
          triggeredEnemy = patrol;
          triggeredAlly = targetOccupant;
          patrolSpentAction = false;
          acted = true;
          break;
        }

        workingUnits = workingUnits.map((u) =>
          u.id === patrol.id
            ? {
                ...u,
                previousCoord: u.type === 'p' ? { ...u.coord } : null,
                coord: { ...chosen },
              }
            : u
        );
        acted = true;

        const movedPatrol = workingUnits.find((u) => u.id === patrol.id)!;
        if (chebyshevDist(movedPatrol.coord, nearestAlly.coord) <= 2) {
          triggeredEnemy = movedPatrol;
          triggeredAlly = nearestAlly;
          patrolSpentAction = true;
        }
      }
    }

    // If no patrol is pursuing an ally, optionally advance at most 1 open patrol neatly within its assigned patrol anchor zone
    if (!acted && patrols.length > 0) {
      const openPatrols = patrols.filter(
        (p) => state.grid[p.coord.r][p.coord.c] !== 'bush'
      );
      if (openPatrols.length > 0) {
        const patrol = openPatrols[state.marchStepCount % openPatrols.length];
        const anchor = patrol.patrolAnchor ?? patrol.coord;
        const roamLimit = Math.min(3, patrol.patrolRadius ?? 4);
        const tempState: SurvivalGameState = { ...state, units: workingUnits };
        const legal = getLegalSurvivalMoves(tempState, patrol, { ignoreCombatLock: true }).filter(
          (dest) =>
            !getOutpostAt(state.outposts, dest) &&
            !getUnitAt(workingUnits, dest) &&
            chebyshevDist(dest, anchor) <= roamLimit
        );

        if (legal.length > 0) {
          // Deterministic orbit around assigned patrol anchor (never abandons zone)
          const idx = (state.marchStepCount + patrol.coord.r + patrol.coord.c) % legal.length;
          const chosen = legal[idx];
          workingUnits = workingUnits.map((u) =>
            u.id === patrol.id
              ? {
                  ...u,
                  previousCoord: u.type === 'p' ? { ...u.coord } : null,
                  coord: { ...chosen },
                }
              : u
          );
        }
      }
    }
  }

  let nextState: SurvivalGameState = {
    ...state,
    units: workingUnits,
  };

  if (triggeredEnemy && triggeredAlly) {
    nextState = buildCombatEncounter(
      nextState,
      triggeredAlly,
      undefined,
      triggeredEnemy,
      patrolSpentAction ? 'ally' : 'enemy'
    );
  }

  return nextState;
}

/**
 * Executes a player move in either Free March or Combat phase.
 */
export function executeAlliedMove(
  state: SurvivalGameState,
  unitId: string,
  dest: SurvivalCoord
): { state: SurvivalGameState; moved: boolean; capturedUnit: SurvivalUnit | null } {
  if (
    state.phase === 'stage_victory' ||
    state.phase === 'stage_defeat' ||
    state.phase === 'campaign_complete'
  ) {
    return { state, moved: false, capturedUnit: null };
  }
  if (state.phase === 'combat' && state.combat?.turn !== 'ally') {
    return { state, moved: false, capturedUnit: null };
  }

  const mover = state.units.find((u) => u.id === unitId && u.faction === 'ally');
  if (!mover) return { state, moved: false, capturedUnit: null };

  const legal = getLegalSurvivalMoves(state, mover);
  if (!legal.some((m) => sameCoord(m, dest))) {
    return { state, moved: false, capturedUnit: null };
  }

  const prevFog = computeFogVisibility(state);
  const prevVisibleEnemyIds = new Set(
    state.units
      .filter(
        (u) =>
          u.faction === 'enemy' &&
          prevFog.visibleSet.has(coordToKey(u.coord)) &&
          !prevFog.concealedEnemyIds.has(u.id)
      )
      .map((u) => u.id)
  );

  const capturedUnit = getUnitAt(state.units, dest) ?? null;
  let goldGained = 0;
  let enemiesDefeatedDelta = 0;

  let nextUnits = state.units.filter((u) => !capturedUnit || u.id !== capturedUnit.id);
  nextUnits = nextUnits.map((u) =>
    u.id === mover.id
      ? {
          ...u,
          previousCoord: u.type === 'p' ? { ...u.coord } : null,
          coord: { ...dest },
        }
      : u
  );

  if (capturedUnit && capturedUnit.faction === 'enemy') {
    goldGained = SURVIVAL_GOLD_REWARDS[capturedUnit.type];
    enemiesDefeatedDelta = 1;
  }

  let msg: string | null = state.lastEventMessage;
  if (capturedUnit) {
    msg =
      capturedUnit.type === 'k'
        ? 'Đã tiêu diệt Vua địch! Đưa Vua đồng minh vào ô trung tâm để chiếm tiền đồn.'
        : `Hạ ${SURVIVAL_PIECE_NAMES[capturedUnit.type]} địch (+${goldGained} Vàng).`;
  } else {
    msg = null;
  }

  // Phase B Outpost Siege Trigger: check if Allied King just entered an outpost's Command Area
  const movedUnit = nextUnits.find((u) => u.id === mover.id)!;
  const landedOutpostRaw = getOutpostAt(state.outposts, dest);
  let justActivatedOutpostId: string | null = null;
  let nextOutposts = state.outposts;

  if (
    movedUnit.type === 'k' &&
    landedOutpostRaw &&
    !landedOutpostRaw.captured &&
    !landedOutpostRaw.assaultActive &&
    (landedOutpostRaw.commandAreaTiles.some((t) => sameCoord(t, dest)) ||
      sameCoord(landedOutpostRaw.centerCoord, dest))
  ) {
    justActivatedOutpostId = landedOutpostRaw.id;
    nextOutposts = state.outposts.map((op) =>
      op.id === landedOutpostRaw.id ? { ...op, assaultActive: true } : op
    );
  }

  const landedOutpost = nextOutposts.find((op) => op.id === landedOutpostRaw?.id);

  if (
    movedUnit.type === 'k' &&
    landedOutpost &&
    !landedOutpost.captured &&
    sameCoord(dest, landedOutpost.centerCoord)
  ) {
    const enemyKingAlive = nextUnits.some(
      (u) => u.faction === 'enemy' && u.type === 'k' && u.outpostId === landedOutpost.id
    );
    if (enemyKingAlive) {
      msg = 'Không thể chiếm tiền đồn khi Vua địch tại đây vẫn còn sống!';
    }
  }

  let nextState: SurvivalGameState = {
    ...state,
    units: nextUnits,
    outposts: nextOutposts,
    gold: state.gold + goldGained,
    enemiesDefeated: state.enemiesDefeated + enemiesDefeatedDelta,
    marchStepCount: state.phase === 'free_march' ? state.marchStepCount + 1 : state.marchStepCount,
    lastEventMessage: msg,
  };

  // Update outpost King status, capture pads, shop closure & victory check
  nextState = resolveOutpostStatusesAndVictory(nextState);

  if (
    nextState.phase === 'stage_victory' ||
    nextState.phase === 'campaign_complete'
  ) {
    const fog = computeFogVisibility(nextState);
    return {
      state: { ...nextState, exploredKeys: fog.exploredKeys },
      moved: true,
      capturedUnit,
    };
  }

  const activatedOutpost = justActivatedOutpostId
    ? nextState.outposts.find((op) => op.id === justActivatedOutpostId)
    : undefined;

  if (nextState.phase === 'combat' && nextState.combat) {
    const enemySet = new Set(nextState.combat.enemyParticipantIds);
    let nextOutpostId = nextState.combat.outpostId;
    let nextTitle = nextState.combat.encounterTitle;
    let nextMsg = nextState.lastEventMessage;

    // If Allied King activated an outpost assault mid-combat, bring all its defenders in & notify
    if (activatedOutpost && !activatedOutpost.captured) {
      for (const u of nextState.units) {
        if (
          u.faction === 'enemy' &&
          (u.outpostId === activatedOutpost.id ||
            activatedOutpost.territoryTiles.some((t) => sameCoord(t, u.coord)))
        ) {
          enemySet.add(u.id);
        }
      }
      nextOutpostId = activatedOutpost.id;
      nextTitle = `Tổng công: ${activatedOutpost.name}`;
      nextMsg = `Vua đã vào Khu Chỉ Huy ${activatedOutpost.name}! Tổng tấn công bắt đầu — toàn quân được phép tấn công!`;
    } else if (landedOutpost && !landedOutpost.captured && landedOutpost.assaultActive) {
      for (const u of nextState.units) {
        if (
          u.faction === 'enemy' &&
          (u.outpostId === landedOutpost.id ||
            landedOutpost.territoryTiles.some((t) => sameCoord(t, u.coord)))
        ) {
          enemySet.add(u.id);
        }
      }
    }

    for (const u of nextState.units) {
      if (
        u.faction === 'enemy' &&
        !u.outpostId &&
        chebyshevDist(u.coord, movedUnit.coord) <= 2
      ) {
        enemySet.add(u.id);
      }
    }

    const remainingEnemies = Array.from(enemySet).filter((eid) =>
      nextState.units.some((u) => u.id === eid)
    );
    const livingAllyIds = nextState.units
      .filter((u) => u.faction === 'ally')
      .map((u) => u.id);

    if (remainingEnemies.length === 0) {
      nextState = {
        ...nextState,
        phase: 'free_march',
        combat: null,
        kingCheckRounds: 0,
        lastEventMessage: 'Địch trong khu vực giao tranh đã bị tiêu diệt! Trở lại Hành Quân Tự Do.',
      };
    } else {
      nextState = {
        ...nextState,
        lastEventMessage: nextMsg,
        combat: {
          ...nextState.combat,
          outpostId: nextOutpostId,
          encounterTitle: nextTitle,
          allyParticipantIds: livingAllyIds,
          enemyParticipantIds: remainingEnemies,
          turn: 'enemy',
        },
      };

      nextState = applyCombatDisengagementStep(nextState, 'ally', {
        preserveExistingMessage: Boolean(capturedUnit || activatedOutpost),
      });
    }
  } else if (nextState.phase === 'free_march') {
    const nextFog = computeFogVisibility(nextState);

    // Trigger 1 (Phase B): Allied King entered an uncaptured outpost Command Area -> full assault begins, enemy responds first
    if (activatedOutpost && !activatedOutpost.captured) {
      const hasDefenders = nextState.units.some(
        (u) =>
          u.faction === 'enemy' &&
          (u.outpostId === activatedOutpost.id ||
            activatedOutpost.territoryTiles.some((t) => sameCoord(t, u.coord)))
      );
      if (hasDefenders) {
        nextState = buildCombatEncounter(
          nextState,
          movedUnit,
          activatedOutpost,
          undefined,
          'enemy',
          `Vua đã vào Khu Chỉ Huy ${activatedOutpost.name}! Tổng tấn công bắt đầu — quân thủ thành phản ứng trước!`
        );
      } else {
        nextState = {
          ...nextState,
          lastEventMessage: `Vua đã vào Khu Chỉ Huy ${activatedOutpost.name}. Địch đã sạch bóng — tiến vào Điểm Chiếm Đóng!`,
        };
      }
    }

    // Trigger 2 (Rule 1): Allied move discovered a hidden patrol through fog OR entered patrol detection radius -> enemy gets first combat response!
    if (nextState.phase === 'free_march') {
      const triggeredPatrol = nextState.units.find((u) => {
        if (u.faction !== 'enemy' || u.outpostId) return false;
        const key = coordToKey(u.coord);
        const nowVisible = nextFog.visibleSet.has(key) && !nextFog.concealedEnemyIds.has(u.id);
        const newlySpotted = nowVisible && !prevVisibleEnemyIds.has(u.id);
        if (newlySpotted) return true;

        const inBush = nextState.grid[u.coord.r][u.coord.c] === 'bush';
        const dist = chebyshevDist(u.coord, movedUnit.coord);
        if (inBush) {
          if (dist <= 2) return true;
          const bushAtk = getLegalSurvivalMoves(nextState, u, {
            ignoreCombatLock: true,
            attackOnly: true,
          });
          return bushAtk.some((sq) => sameCoord(sq, movedUnit.coord));
        }

        if (dist <= 3) return true;
        if (dist <= 5 && nowVisible) {
          const atk = getLegalSurvivalMoves(nextState, u, {
            ignoreCombatLock: true,
            attackOnly: true,
          });
          return atk.some((sq) => sameCoord(sq, movedUnit.coord));
        }
        return false;
      });

      if (triggeredPatrol) {
        nextState = buildCombatEncounter(nextState, movedUnit, undefined, triggeredPatrol, 'enemy');
      }
    }

    // Trigger 3 (Phase A Scouting / Outpost Alert): If inside an uncaptured outpost territory,
    // trigger combat with enemy first response when an outpost defender has a legal attack or spots ally at close range (<= 3).
    if (nextState.phase === 'free_march' && landedOutpost && !landedOutpost.captured) {
      const defenders = nextState.units.filter(
        (u) =>
          u.faction === 'enemy' &&
          (u.outpostId === landedOutpost.id ||
            landedOutpost.territoryTiles.some((t) => sameCoord(t, u.coord)))
      );

      if (defenders.length > 0) {
        const engagedDefender = landedOutpost.assaultActive
          ? defenders[0]
          : defenders.find((def) => {
              const dist = chebyshevDist(def.coord, movedUnit.coord);
              const defKey = coordToKey(def.coord);
              const visibleDef =
                nextFog.visibleSet.has(defKey) && !nextFog.concealedEnemyIds.has(def.id);
              if (dist <= 3 && visibleDef) return true;
              const defAttacks = getLegalSurvivalMoves(nextState, def, {
                ignoreCombatLock: true,
                attackOnly: true,
              });
              return defAttacks.some((sq) => sameCoord(sq, movedUnit.coord));
            });

        if (engagedDefender) {
          nextState = buildCombatEncounter(
            nextState,
            movedUnit,
            landedOutpost,
            engagedDefender,
            'enemy'
          );
        }
      }
    }

    // Advance open patrols slightly during Free March only if no encounter occurred yet
    if (nextState.phase === 'free_march') {
      nextState = advanceFreeMarchPatrols(nextState);
    }
  }

  const fog = computeFogVisibility(nextState);
  nextState.exploredKeys = fog.exploredKeys;
  return { state: nextState, moved: true, capturedUnit };
}

function getAlliedAttackCountMap(
  state: SurvivalGameState,
  unitsOverride: SurvivalUnit[]
): Map<string, number> {
  const counts = new Map<string, number>();
  const simState: SurvivalGameState = { ...state, units: unitsOverride };
  const allies = unitsOverride.filter((u) => u.faction === 'ally');
  for (const ally of allies) {
    const attacks = getLegalSurvivalMoves(simState, ally, {
      ignoreCombatLock: true,
      attackOnly: true,
    });
    const seenForAlly = new Set<string>();
    for (const sq of attacks) {
      const k = coordToKey(sq);
      if (seenForAlly.has(k)) continue;
      seenForAlly.add(k);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return counts;
}

function isEnemySquareProtected(
  state: SurvivalGameState,
  unitsOverride: SurvivalUnit[],
  movedEnemyId: string,
  coord: SurvivalCoord
): boolean {
  const simState: SurvivalGameState = { ...state, units: unitsOverride };
  for (const friend of unitsOverride) {
    if (friend.faction !== 'enemy' || friend.id === movedEnemyId) continue;
    // Check if another friendly unit covers `coord` geometrically
    if (friend.type === 'k') {
      if (chebyshevDist(friend.coord, coord) === 1) return true;
      continue;
    }
    if (friend.type === 'p') {
      const dr = Math.abs(friend.coord.r - coord.r);
      const dc = Math.abs(friend.coord.c - coord.c);
      if (dr === 1 && dc === 1 && !sameCoord(coord, friend.previousCoord)) return true;
      continue;
    }
    if (friend.type === 'n') {
      const dr = Math.abs(friend.coord.r - coord.r);
      const dc = Math.abs(friend.coord.c - coord.c);
      if (((dr === 2 && dc === 1) || (dr === 1 && dc === 2)) && !knightBlockedByWalls(state, friend.coord, coord)) {
        return true;
      }
      continue;
    }
    // Sliding friends ('r', 'b', 'q')
    const attacks = getLegalSurvivalMoves(simState, friend, {
      ignoreCombatLock: true,
      attackOnly: true,
    });
    if (attacks.some((sq) => sameCoord(sq, coord))) return true;
    // Also check 1-ray stop onto friendly unit itself
    const dr = coord.r - friend.coord.r;
    const dc = coord.c - friend.coord.c;
    const isOrtho = (dr === 0 || dc === 0) && (dr !== 0 || dc !== 0);
    const isDiag = Math.abs(dr) === Math.abs(dc) && dr !== 0;
    if (
      ((friend.type === 'r' || friend.type === 'q') && isOrtho) ||
      ((friend.type === 'b' || friend.type === 'q') && isDiag)
    ) {
      const sr = Math.sign(dr);
      const sc = Math.sign(dc);
      let cr = friend.coord.r + sr;
      let cc = friend.coord.c + sc;
      let clear = true;
      while (cr !== coord.r || cc !== coord.c) {
        const t = state.grid[cr]?.[cc];
        if (!t || !isLandableTerrain(t) || t === 'bush' || getUnitAt(unitsOverride, { r: cr, c: cc })) {
          clear = false;
          break;
        }
        cr += sr;
        cc += sc;
      }
      if (clear) return true;
    }
  }
  return false;
}

/**
 * Executes 1 Enemy turn during Combat phase using strict legal chess & terrain rules.
 * - Detects internally if an Enemy King is in check and enforces check-response priority:
 *   1) Move King to a safe square, 2) Capture attacking unit legally & safely, 3) Block check with another unit.
 * - Evaluates King safety against multiple allied attackers, terrain cover, and difficulty scaling.
 * - Updates the Allied King check warning & 2-complete-round defeat rule.
 */
export function executeEnemyCombatTurn(
  state: SurvivalGameState
): { state: SurvivalGameState; capturedAlly: SurvivalUnit | null } {
  if (state.phase !== 'combat' || !state.combat || state.combat.turn !== 'enemy') {
    return { state, capturedAlly: null };
  }

  const participantEnemies = state.units.filter(
    (u) => u.faction === 'enemy' && state.combat!.enemyParticipantIds.includes(u.id)
  );
  const participantAllies = state.units.filter((u) => u.faction === 'ally');

  if (participantEnemies.length === 0) {
    return {
      state: {
        ...state,
        phase: 'free_march',
        combat: null,
        kingCheckRounds: 0,
      },
      capturedAlly: null,
    };
  }

  const pieceValue: Record<SurvivalPieceType, number> = {
    k: 10000,
    q: 90,
    r: 50,
    b: 35,
    n: 32,
    p: 10,
  };

  const enemyKingsNow = participantEnemies.filter((u) => u.type === 'k');
  const currentAllyAttacks = getAlliedAttackCountMap(state, state.units);
  const enemyKingInCheckNow = enemyKingsNow.some(
    (ek) => (currentAllyAttacks.get(coordToKey(ek.coord)) ?? 0) > 0
  );

  const activeOutpost = state.combat.outpostId
    ? state.outposts.find((op) => op.id === state.combat!.outpostId)
    : undefined;
  const difficultyTier = Math.min(5, Math.max(1, state.stageId));
  const allyKing = state.units.find((u) => u.faction === 'ally' && u.type === 'k');

  interface EvaluatedMove {
    unit: SurvivalUnit;
    dest: SurvivalCoord;
    captured: SurvivalUnit | null;
    resolvesCheck: boolean;
    remainingKingAttackers: number;
    score: number;
  }

  const evaluated: EvaluatedMove[] = [];

  for (const enemy of participantEnemies) {
    const legal = getLegalSurvivalMoves(state, enemy);
    for (const dest of legal) {
      const target = getUnitAt(state.units, dest) ?? null;

      // Instant victory capture of Allied King always wins immediately
      if (target && target.faction === 'ally' && target.type === 'k') {
        evaluated.push({
          unit: enemy,
          dest,
          captured: target,
          resolvesCheck: true,
          remainingKingAttackers: 0,
          score: 1000000,
        });
        continue;
      }

      const simUnits = state.units
        .filter((u) => !target || u.id !== target.id)
        .map((u) =>
          u.id === enemy.id
            ? {
                ...u,
                previousCoord: u.type === 'p' ? { ...u.coord } : null,
                coord: { ...dest },
              }
            : u
        );

      const simState: SurvivalGameState = {
        ...state,
        units: simUnits,
      };

      const simAllyAttacks = getAlliedAttackCountMap(simState, simUnits);
      const simEnemyKings = simUnits.filter(
        (u) => u.faction === 'enemy' && u.type === 'k' && state.combat!.enemyParticipantIds.includes(u.id)
      );

      let remainingKingAttackers = 0;
      for (const ek of simEnemyKings) {
        remainingKingAttackers += simAllyAttacks.get(coordToKey(ek.coord)) ?? 0;
      }
      const resolvesCheck = remainingKingAttackers === 0;

      const destAttackCount = simAllyAttacks.get(coordToKey(dest)) ?? 0;
      const isMoverProtected = isEnemySquareProtected(simState, simUnits, enemy.id, dest);

      let score = 0;

      if (enemyKingInCheckNow) {
        if (resolvesCheck) {
          // Strict Priority Ranking for escaping Check:
          // 1. Move Enemy King to a safe unattacked square (+4500)
          // 2. Capture attacking unit legally & safely (+3900)
          // 3. Block attack line with another unit (+3300)
          if (enemy.type === 'k') {
            score += 4500;
            if (target) score += 280 + pieceValue[target.type] * 5;
            // Prefer King square with adjacent friendly guards and away from multiple allies
            let nearbyFriendlies = 0;
            for (const f of simUnits) {
              if (f.faction === 'enemy' && f.id !== enemy.id && chebyshevDist(f.coord, dest) <= 2) {
                nearbyFriendlies++;
              }
            }
            score += nearbyFriendlies * 25;
            if (state.grid[dest.r][dest.c] === 'bush') score += 30;
          } else if (target) {
            score += 3900 + pieceValue[target.type] * 8;
            if (destAttackCount > 0) {
              score -= isMoverProtected ? pieceValue[enemy.type] * 2 : pieceValue[enemy.type] * 6;
            }
          } else {
            score += 3300 - pieceValue[enemy.type] * 2;
            if (isMoverProtected) score += 160;
            if (destAttackCount > 0 && !isMoverProtected) score -= pieceValue[enemy.type] * 4;
          }
        } else {
          // Even in double check, strongly prefer reducing attackers or capturing an attacker
          score += target ? 1400 + pieceValue[target.type] * 6 : 0;
          score -= remainingKingAttackers * 600;
          if (enemy.type === 'k') {
            score -= destAttackCount * 450;
          }
        }
      } else {
        // General tactical evaluation (not currently in check)
        if (enemy.type === 'k') {
          if (destAttackCount > 0) {
            // Enemy King strictly avoids walking into allied attacks!
            score -= 5000 * destAttackCount;
          }
          // Avoid marching Enemy King onto Command Area or exposing King to frontline unnecessarily
          if (
            activeOutpost &&
            !activeOutpost.assaultActive &&
            activeOutpost.commandAreaTiles.some((t) => sameCoord(t, dest))
          ) {
            score -= 300;
          }
          if (!target) {
            score -= 55;
            if (allyKing && chebyshevDist(dest, allyKing.coord) <= 2) {
              score -= 90;
            }
          }
        }

        // Capture evaluation with trade safety
        if (target && target.faction === 'ally') {
          score += pieceValue[target.type] * 14;
          if (destAttackCount > 0) {
            score -= isMoverProtected
              ? pieceValue[enemy.type] * 3
              : pieceValue[enemy.type] * 9;
          }
        } else if (enemy.type !== 'k' && destAttackCount > 0) {
          // Penalize non-capture moves onto undefended attacked squares
          score -= isMoverProtected
            ? pieceValue[enemy.type] * 2
            : pieceValue[enemy.type] * 7;
        }
      }

      // Approach nearest participating ally & coordinate around Enemy King defense
      let minAllyDist = Infinity;
      for (const a of participantAllies) {
        const d = chebyshevDist(dest, a.coord);
        if (d < minAllyDist) minAllyDist = d;
      }
      if (minAllyDist < Infinity && enemy.type !== 'k') {
        score += (22 - minAllyDist) * (3 + difficultyTier * 0.6);
      }

      // Guard Enemy King when allies close in (higher difficulty coordinates defense more tightly)
      if (enemy.type !== 'k' && enemyKingsNow.length > 0) {
        const ek = enemyKingsNow[0];
        const allyNearKing = participantAllies.some((a) => chebyshevDist(a.coord, ek.coord) <= 7);
        if (allyNearKing) {
          const distToEk = chebyshevDist(dest, ek.coord);
          if (distToEk >= 1 && distToEk <= 3) {
            score += 18 + difficultyTier * 5;
          }
        }
      }

      // Prefer bush cover when not capturing
      if (!target && state.grid[dest.r][dest.c] === 'bush') {
        score += 12 + difficultyTier * 2;
      }

      // Check pressure onto Allied King
      if (allyKing) {
        const movedEnemy = simUnits.find((u) => u.id === enemy.id);
        if (movedEnemy) {
          const enemyAttacks = getLegalSurvivalMoves(simState, movedEnemy, {
            ignoreCombatLock: true,
            attackOnly: true,
          });
          if (enemyAttacks.some((sq) => sameCoord(sq, allyKing.coord))) {
            score += destAttackCount === 0 || isMoverProtected ? 50 + difficultyTier * 8 : 16;
          }
        }
      }

      evaluated.push({
        unit: enemy,
        dest,
        captured: target,
        resolvesCheck,
        remainingKingAttackers,
        score,
      });
    }
  }

  let pool = evaluated;
  if (enemyKingInCheckNow) {
    const checkEscapes = evaluated.filter((m) => m.resolvesCheck);
    if (checkEscapes.length > 0) {
      pool = checkEscapes;
    }
  }

  let nextUnits = state.units;
  let capturedAlly: SurvivalUnit | null = null;
  let eventMsg = state.lastEventMessage;
  let enemyRetreatedMove = false;

  if (pool.length > 0) {
    pool.sort((a, b) => b.score - a.score);
    const best = pool[0];
    capturedAlly = best.captured;

    if (!capturedAlly && participantAllies.length > 0) {
      let minDistBefore = Infinity;
      let minDistAfter = Infinity;
      for (const a of participantAllies) {
        minDistBefore = Math.min(minDistBefore, chebyshevDist(best.unit.coord, a.coord));
        minDistAfter = Math.min(minDistAfter, chebyshevDist(best.dest, a.coord));
      }
      if (minDistAfter > minDistBefore) {
        enemyRetreatedMove = true;
      }
    }

    nextUnits = state.units
      .filter((u) => !capturedAlly || u.id !== capturedAlly.id)
      .map((u) =>
        u.id === best.unit.id
          ? {
              ...u,
              previousCoord: u.type === 'p' ? { ...u.coord } : null,
              coord: { ...best.dest },
            }
          : u
      );

    if (capturedAlly) {
      eventMsg =
        capturedAlly.type === 'k'
          ? 'Vua đồng minh đã bị bắt!'
          : `${SURVIVAL_PIECE_NAMES[best.unit.type]} địch đã hạ ${SURVIVAL_PIECE_NAMES[capturedAlly.type]} của bạn!`;
    }
  }

  let nextState: SurvivalGameState = {
    ...state,
    units: nextUnits,
    lastEventMessage: eventMsg,
  };

  // Immediate defeat if Allied King is captured
  const kingAlive = nextState.units.some((u) => u.faction === 'ally' && u.type === 'k');
  if (!kingAlive) {
    return {
      state: {
        ...nextState,
        phase: 'stage_defeat',
        combat: null,
      },
      capturedAlly,
    };
  }

  const remainingAllies = nextState.units
    .filter((u) => u.faction === 'ally')
    .map((u) => u.id);

  // End of enemy combat action: evaluate Allied King check status & 2-complete-round rule
  const inCheck = isAlliedKingInCheck(nextState);
  const nextKingCheckRounds = inCheck ? state.kingCheckRounds + 1 : 0;

  if (nextKingCheckRounds >= 2) {
    return {
      state: {
        ...nextState,
        phase: 'stage_defeat',
        combat: null,
        kingCheckRounds: nextKingCheckRounds,
        lastEventMessage: 'Vua đồng minh không thoát hiểm sau 2 vòng đấu hoàn chỉnh. Thất bại!',
      },
      capturedAlly,
    };
  }

  nextState = {
    ...nextState,
    kingCheckRounds: nextKingCheckRounds,
    combat: {
      ...state.combat,
      allyParticipantIds: remainingAllies,
      turn: 'ally',
      roundCount: state.combat.roundCount + 1,
    },
  };

  nextState = applyCombatDisengagementStep(nextState, 'enemy', {
    enemyRetreatedMove: enemyRetreatedMove && !inCheck,
    preserveExistingMessage: Boolean(capturedAlly),
  });

  const fog = computeFogVisibility(nextState);
  nextState.exploredKeys = fog.exploredKeys;
  return { state: nextState, capturedAlly };
}

/**
 * Opens a captured outpost's shop (strictly allowed once; permanently closes on close or departure).
 */
export function openOutpostShop(state: SurvivalGameState, outpostId: string): SurvivalGameState {
  const op = state.outposts.find((o) => o.id === outpostId);
  if (!op || !op.captured || op.shopStatus !== 'ready') return state;

  const allyKing = state.units.find((u) => u.faction === 'ally' && u.type === 'k');
  if (!allyKing || !op.territoryTiles.some((t) => sameCoord(t, allyKing.coord))) {
    return state;
  }

  return {
    ...state,
    outposts: state.outposts.map((o) =>
      o.id === outpostId ? { ...o, shopStatus: 'open' } : o
    ),
  };
}

export function closeOutpostShopPermanently(
  state: SurvivalGameState,
  outpostId: string
): SurvivalGameState {
  return {
    ...state,
    outposts: state.outposts.map((o) =>
      o.id === outpostId && o.shopStatus !== 'locked'
        ? { ...o, shopStatus: 'closed' }
        : o
    ),
  };
}

/**
 * Purchases a single unit from an open outpost shop.
 * Enforces gold balance, shop stock, max 8 escorts, and spawns unit adjacent inside outpost.
 */
export function purchaseFromOutpostShop(
  state: SurvivalGameState,
  outpostId: string,
  pieceType: Exclude<SurvivalPieceType, 'k'>
): { state: SurvivalGameState; purchased: boolean; error?: string } {
  const op = state.outposts.find((o) => o.id === outpostId);
  if (!op || !op.captured || op.shopStatus !== 'open') {
    return { state, purchased: false, error: 'Cửa hàng không khả dụng.' };
  }

  const currentEscorts = state.units.filter((u) => u.faction === 'ally' && u.type !== 'k').length;
  if (currentEscorts >= SURVIVAL_MAX_ESCORTS) {
    return { state, purchased: false, error: 'Đội hình đã đạt tối đa 8 quân hộ tống.' };
  }

  const stockEntry = op.shopInventory.find((i) => i.type === pieceType);
  if (!stockEntry || stockEntry.stock <= 0) {
    return { state, purchased: false, error: 'Loại quân này đã hết hàng.' };
  }

  if (state.gold < stockEntry.price) {
    return { state, purchased: false, error: 'Không đủ Vàng để tuyển quân.' };
  }

  const allyKing = state.units.find((u) => u.faction === 'ally' && u.type === 'k');
  const candidateTiles = [...op.territoryTiles].sort((a, b) =>
    allyKing ? chebyshevDist(a, allyKing.coord) - chebyshevDist(b, allyKing.coord) : 0
  );
  const spawnCoord = candidateTiles.find(
    (t) => isLandableTerrain(state.grid[t.r][t.c]) && !getUnitAt(state.units, t)
  );

  if (!spawnCoord) {
    return { state, purchased: false, error: 'Không còn ô trống hợp lệ trong tiền đồn.' };
  }

  const newUnit: SurvivalUnit = {
    id: `ally-${pieceType}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type: pieceType,
    faction: 'ally',
    coord: { ...spawnCoord },
    previousCoord: null,
  };

  const nextOutposts = state.outposts.map((o) =>
    o.id === outpostId
      ? {
          ...o,
          shopInventory: o.shopInventory.map((item) =>
            item.type === pieceType ? { ...item, stock: item.stock - 1 } : item
          ),
        }
      : o
  );

  const nextState: SurvivalGameState = {
    ...state,
    gold: state.gold - stockEntry.price,
    units: [...state.units, newUnit],
    outposts: nextOutposts,
    lastEventMessage: `Đã tuyển ${SURVIVAL_PIECE_NAMES[pieceType]} vào đội hình!`,
  };

  const fog = computeFogVisibility(nextState);
  nextState.exploredKeys = fog.exploredKeys;
  return { state: nextState, purchased: true };
}

// ============================================================================
// FREE MARCH AUTO MOVEMENT: PATHFINDING & THREAT DETECTION
// ============================================================================

export interface SurvivalAutoMoveThreat {
  reason:
    | 'new_enemy'
    | 'nearby_enemy'
    | 'route_blocked'
    | 'outpost_border'
    | 'outpost_captured'
    | 'unexplored_fog';
  message: string;
}

export interface SurvivalAutoMovePlanResult {
  path: SurvivalCoord[] | null;
  reason?:
    | 'invalid_phase'
    | 'unexplored_destination'
    | 'unexplored_route'
    | 'impassable'
    | 'occupied'
    | 'unreachable';
  message?: string;
}

function getVisibleEnemySet(state: SurvivalGameState): {
  visibleEnemies: SurvivalUnit[];
  visibleEnemyIds: Set<string>;
} {
  const fog = computeFogVisibility(state);
  const visibleEnemies = state.units.filter(
    (u) =>
      u.faction === 'enemy' &&
      fog.visibleSet.has(coordToKey(u.coord)) &&
      !fog.concealedEnemyIds.has(u.id)
  );
  return {
    visibleEnemies,
    visibleEnemyIds: new Set(visibleEnemies.map((e) => e.id)),
  };
}

function isStepAllowedForPathfinding(
  unitType: SurvivalPieceType,
  from: SurvivalCoord,
  to: SurvivalCoord
): boolean {
  if (unitType === 'n') return true;
  // King, Pawn, Rook, Bishop, Queen step 1 square at a time during Auto Move
  // so every waypoint is a valid stopping square and never teleports past threats.
  return chebyshevDist(from, to) === 1;
}

function computePathHeuristic(
  unitType: SurvivalPieceType,
  a: SurvivalCoord,
  b: SurvivalCoord
): number {
  const dr = Math.abs(a.r - b.r);
  const dc = Math.abs(a.c - b.c);
  if (unitType === 'p' || unitType === 'r') {
    return dr + dc;
  }
  if (unitType === 'n') {
    return Math.max(Math.ceil(dr / 2), Math.ceil(dc / 2), Math.ceil((dr + dc) / 3));
  }
  return Math.max(dr, dc);
}

/**
 * Plans and strictly validates a Free March Auto Move route inside CURRENTLY EXPLORED territory only.
 * Rejects unexplored destinations and never plans across unexplored Fog-of-War tiles.
 */
export function planSurvivalAutoMove(
  state: SurvivalGameState,
  unitId: string,
  destination: SurvivalCoord
): SurvivalAutoMovePlanResult {
  if (state.phase !== 'free_march') {
    return {
      path: null,
      reason: 'invalid_phase',
      message: 'Tự động hành quân chỉ hoạt động trong Hành Quân Tự Do.',
    };
  }
  if (!isInsideGrid(state, destination)) {
    return { path: null, reason: 'unreachable', message: 'Ô đích nằm ngoài bản đồ.' };
  }

  const unit = state.units.find((u) => u.id === unitId && u.faction === 'ally');
  if (!unit) {
    return { path: null, reason: 'unreachable', message: 'Không tìm thấy quân đồng minh.' };
  }
  if (sameCoord(unit.coord, destination)) {
    return { path: null, reason: 'unreachable' };
  }

  // Strict Fog of War integrity: destination MUST already be explored
  const exploredSet = new Set(state.exploredKeys);
  if (!exploredSet.has(coordToKey(destination))) {
    return {
      path: null,
      reason: 'unexplored_destination',
      message: `Ô (${destination.r},${destination.c}) chưa được khám phá! Hãy tự di chuyển quân để mở sương mù trước khi ra lệnh Tự Động Hành Quân.`,
    };
  }

  const destTerrain = state.grid[destination.r]?.[destination.c];
  if (!destTerrain || !isLandableTerrain(destTerrain)) {
    return {
      path: null,
      reason: 'impassable',
      message: `Không thể đặt đích tại (${destination.r},${destination.c}) vì địa hình không thể đứng.`,
    };
  }

  // Bishop color parity check (cannot ever change square color)
  if (
    unit.type === 'b' &&
    (unit.coord.r + unit.coord.c) % 2 !== (destination.r + destination.c) % 2
  ) {
    return {
      path: null,
      reason: 'unreachable',
      message: 'Tượng không thể đi tới ô khác màu bàn cờ.',
    };
  }

  // Filter units known to the player: all allies + currently visible enemies (never leak hidden ones!)
  const { visibleEnemyIds } = getVisibleEnemySet(state);
  const knownUnits = state.units.filter(
    (u) => u.id !== unit.id && (u.faction === 'ally' || visibleEnemyIds.has(u.id))
  );

  // Destination cannot already hold an ally or visible enemy
  if (getUnitAt(knownUnits, destination)) {
    return {
      path: null,
      reason: 'occupied',
      message: `Ô (${destination.r},${destination.c}) đang có quân chiếm giữ.`,
    };
  }

  // Precompute visible enemy attack squares to prefer safer routes when possible
  const dangerKeys = new Set<string>();
  for (const enemy of knownUnits) {
    if (enemy.faction !== 'enemy') continue;
    const atkMoves = getLegalSurvivalMoves(state, enemy, {
      ignoreCombatLock: true,
      attackOnly: true,
    });
    for (const sq of atkMoves) {
      dangerKeys.add(coordToKey(sq));
    }
  }

  interface SearchNode {
    key: string;
    coord: SurvivalCoord;
    prevCoord: SurvivalCoord | null;
    g: number;
    f: number;
    parentKey: string | null;
  }

  const makeStateKey = (c: SurvivalCoord, prev: SurvivalCoord | null): string =>
    unit.type === 'p'
      ? `${c.r},${c.c}|${prev ? `${prev.r},${prev.c}` : 'n'}`
      : `${c.r},${c.c}`;

  const startKey = makeStateKey(unit.coord, unit.previousCoord);
  const openMap = new Map<string, SearchNode>();
  const closedSet = new Set<string>();
  const nodeRegistry = new Map<string, SearchNode>();

  const startNode: SearchNode = {
    key: startKey,
    coord: { ...unit.coord },
    prevCoord: unit.previousCoord ? { ...unit.previousCoord } : null,
    g: 0,
    f: computePathHeuristic(unit.type, unit.coord, destination),
    parentKey: null,
  };

  openMap.set(startKey, startNode);
  nodeRegistry.set(startKey, startNode);

  const maxIterations = state.width * state.height * 6;
  let iterations = 0;

  while (openMap.size > 0 && iterations < maxIterations) {
    iterations++;

    let current: SearchNode | null = null;
    for (const candidate of openMap.values()) {
      if (!current || candidate.f < current.f || (candidate.f === current.f && candidate.g < current.g)) {
        current = candidate;
      }
    }
    if (!current) break;

    if (sameCoord(current.coord, destination)) {
      const path: SurvivalCoord[] = [];
      let cursor: SearchNode | undefined = current;
      while (cursor && cursor.parentKey !== null) {
        path.push({ ...cursor.coord });
        cursor = nodeRegistry.get(cursor.parentKey);
      }
      path.reverse();

      // Double-check every step on the final path stays inside explored territory
      if (path.some((step) => !exploredSet.has(coordToKey(step)))) {
        return {
          path: null,
          reason: 'unexplored_route',
          message:
            'Lộ trình đi xuyên qua vùng sương mù chưa khám phá. Hãy tự di chuyển để mở đường trước.',
        };
      }
      return { path };
    }

    openMap.delete(current.key);
    closedSet.add(current.key);

    const simUnit: SurvivalUnit = {
      ...unit,
      coord: current.coord,
      previousCoord: current.prevCoord,
    };

    const simState: SurvivalGameState = {
      ...state,
      units: [...knownUnits, simUnit],
    };

    const legalNext = getLegalSurvivalMoves(simState, simUnit, { ignoreCombatLock: true });

    for (const nextCoord of legalNext) {
      if (!isStepAllowedForPathfinding(unit.type, current.coord, nextCoord)) {
        continue;
      }
      // Strict Fog-of-War restriction: NEVER route through unexplored fog-of-war tiles
      if (!exploredSet.has(coordToKey(nextCoord))) {
        continue;
      }
      // Do not pass through or land on any known unit during Auto Move pathfinding
      if (getUnitAt(knownUnits, nextCoord)) {
        continue;
      }

      const nextPrev = unit.type === 'p' ? current.coord : null;
      const nextKey = makeStateKey(nextCoord, nextPrev);
      if (closedSet.has(nextKey)) continue;

      const terrain = state.grid[nextCoord.r][nextCoord.c];
      let stepCost = 1;
      if (terrain === 'grass' || terrain === 'forest_floor' || terrain === 'capture_pad') {
        stepCost += 0.03;
      } else if (terrain === 'bush') {
        stepCost += 0.18;
      }
      if (dangerKeys.has(coordToKey(nextCoord))) {
        stepCost += 1.5;
      }
      const nextOutpost = getOutpostAt(state.outposts, nextCoord);
      if (nextOutpost && !nextOutpost.captured && !sameCoord(nextCoord, destination)) {
        stepCost += 2.0;
      }

      const tentativeG = current.g + stepCost;
      const existing = openMap.get(nextKey);
      if (!existing || tentativeG < existing.g) {
        const nextNode: SearchNode = {
          key: nextKey,
          coord: nextCoord,
          prevCoord: nextPrev,
          g: tentativeG,
          f: tentativeG + computePathHeuristic(unit.type, nextCoord, destination),
          parentKey: current.key,
        };
        openMap.set(nextKey, nextNode);
        nodeRegistry.set(nextKey, nextNode);
      }
    }
  }

  return {
    path: null,
    reason: 'unexplored_route',
    message: `${SURVIVAL_PIECE_NAMES[unit.type]} không có lộ trình hợp lệ trong vùng đã khám phá tới (${destination.r},${destination.c}). Hãy tự mở đường qua sương mù trước.`,
  };
}

/**
 * Convenience wrapper returning the planned path or null.
 */
export function findSurvivalAutoMovePath(
  state: SurvivalGameState,
  unitId: string,
  destination: SurvivalCoord
): SurvivalCoord[] | null {
  return planSurvivalAutoMove(state, unitId, destination).path;
}

/**
 * Evaluates after one Auto Move step whether newly visible enemies, blocked route,
 * unexplored fog, ambush danger, or outpost borders require pausing Auto Move for player control.
 * Strictly obeys fog-of-war: never reveals enemies still hidden in fog or bushes.
 */
export function evaluateAutoMoveStepThreat(
  prevState: SurvivalGameState,
  nextState: SurvivalGameState,
  movedUnitId: string,
  remainingRoute: SurvivalCoord[]
): SurvivalAutoMoveThreat | null {
  const movedUnit = nextState.units.find((u) => u.id === movedUnitId && u.faction === 'ally');
  if (!movedUnit) return null;

  const exploredSet = new Set(nextState.exploredKeys);
  if (remainingRoute.some((step) => !exploredSet.has(coordToKey(step)))) {
    return {
      reason: 'unexplored_fog',
      message: 'Lộ trình chạm vào vùng chưa khám phá! Tự động di chuyển đã dừng để bạn thám hiểm.',
    };
  }

  // Check if an outpost was just captured (don't march King straight out & lose 1-time shop!)
  const newlyCaptured = nextState.outposts.find(
    (op) => op.captured && !prevState.outposts.find((p) => p.id === op.id)?.captured
  );
  if (newlyCaptured && remainingRoute.length > 0) {
    return {
      reason: 'outpost_captured',
      message: `Đã chiếm ${newlyCaptured.name}! Tạm dừng để mở Trại Tuyển Quân nếu muốn.`,
    };
  }

  const prevVis = getVisibleEnemySet(prevState);
  const nextVis = getVisibleEnemySet(nextState);

  // 1. Newly spotted enemy becoming visible under fog-of-war rules
  const newlySpotted = nextVis.visibleEnemies.find(
    (e) => !prevVis.visibleEnemyIds.has(e.id)
  );
  if (newlySpotted) {
    return {
      reason: 'new_enemy',
      message: `Phát hiện ${SURVIVAL_PIECE_NAMES[newlySpotted.type]} địch tại (${newlySpotted.coord.r},${newlySpotted.coord.c})! Tự động di chuyển đã tạm dừng.`,
    };
  }

  if (remainingRoute.length > 0) {
    const nextStep = remainingRoute[0];
    const nextOccupant = getUnitAt(nextState.units, nextStep);

    // 2. Visible enemy or moving ally now blocks the next planned square
    if (
      nextOccupant &&
      (nextOccupant.faction === 'ally' || nextVis.visibleEnemyIds.has(nextOccupant.id))
    ) {
      return {
        reason: 'route_blocked',
        message: `Đường đi bị chắn tại (${nextStep.r},${nextStep.c}) bởi ${SURVIVAL_PIECE_NAMES[nextOccupant.type]}. Đã dừng hành quân.`,
      };
    }

    // 3. Stepping into an uncaptured outpost territory for the first time
    const prevOutpost = getOutpostAt(
      prevState.outposts,
      prevState.units.find((u) => u.id === movedUnitId)?.coord ?? movedUnit.coord
    );
    const nextOutpost = getOutpostAt(nextState.outposts, nextStep);
    if (
      nextOutpost &&
      !nextOutpost.captured &&
      prevOutpost?.id !== nextOutpost.id
    ) {
      const hasDefenders = nextState.units.some(
        (u) => u.faction === 'enemy' && (u.outpostId === nextOutpost.id || nextOutpost.territoryTiles.some((t) => sameCoord(t, u.coord)))
      );
      if (hasDefenders) {
        return {
          reason: 'outpost_border',
          message: `Sắp tiến vào lãnh địa ${nextOutpost.name}. Tạm dừng để bạn quyết định cách tiến công.`,
        };
      }
    }

    // 4. Visible enemy threatens the next step or moved dangerously close
    for (const enemy of nextVis.visibleEnemies) {
      if (chebyshevDist(enemy.coord, movedUnit.coord) <= 3) {
        return {
          reason: 'nearby_enemy',
          message: `Cảnh báo: ${SURVIVAL_PIECE_NAMES[enemy.type]} địch áp sát gần quân của bạn!`,
        };
      }
      const enemyAttacks = getLegalSurvivalMoves(nextState, enemy, {
        ignoreCombatLock: true,
        attackOnly: true,
      });
      if (enemyAttacks.some((sq) => sameCoord(sq, nextStep))) {
        return {
          reason: 'nearby_enemy',
          message: `Nguy hiểm: Ô kế tiếp nằm trong tầm đánh của ${SURVIVAL_PIECE_NAMES[enemy.type]} địch!`,
        };
      }
    }
  }

  return null;
}
