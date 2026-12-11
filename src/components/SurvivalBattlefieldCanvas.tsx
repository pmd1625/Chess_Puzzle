import React, { useEffect, useMemo, useRef } from 'react';
import { resolveOutpostDisplayTheme } from '../data/survivalFactions';
import { coordToKey } from '../engine/survivalEngine';
import { fbm2d, getSurvivalWorldAtlas, hash2d } from '../engine/survivalWorldAtlas';
import type { SurvivalGameState, SurvivalOutpost, SurvivalTerrainType } from '../types/survival';

interface SurvivalBattlefieldCanvasProps {
  gameState: SurvivalGameState;
  exploredSet: Set<string>;
  visibleSet: Set<string>;
  outpostLookup: Map<string, SurvivalOutpost>;
  commandZoneLookup: Map<string, SurvivalOutpost>;
  mapScrollRef: React.RefObject<HTMLDivElement | null>;
  boardGridRef: React.RefObject<HTMLDivElement | null>;
  baseTileSize: number;
  zoomScale: number;
}

const MASK_SUB = 4;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function isRoadLike(t: SurvivalTerrainType | undefined): boolean {
  return t === 'road' || t === 'bridge' || t === 'capture_pad';
}

function isWaterLike(t: SurvivalTerrainType | undefined): boolean {
  return t === 'river' || t === 'bridge';
}

interface DepthRenderItem {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

function fillWorldPattern(
  ctx: CanvasRenderingContext2D,
  pattern: CanvasPattern | null,
  originX: number,
  originY: number,
  cssW: number,
  cssH: number,
  tile: number,
  scrollOffsetX = 0,
  scrollOffsetY = 0
) {
  if (!pattern) return;
  const texScale = tile / 48;
  ctx.save();
  ctx.scale(texScale, texScale);
  const wx = (originX + scrollOffsetX) / texScale;
  const wy = (originY + scrollOffsetY) / texScale;
  ctx.translate(-wx, -wy);
  ctx.fillStyle = pattern;
  ctx.fillRect(wx, wy, cssW / texScale + 2, cssH / texScale + 2);
  ctx.restore();
}

export const SurvivalBattlefieldCanvas: React.FC<SurvivalBattlefieldCanvasProps> = ({
  gameState,
  exploredSet,
  visibleSet,
  outpostLookup,
  commandZoneLookup,
  mapScrollRef,
  boardGridRef,
  baseTileSize,
  zoomScale,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const roadLineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fogMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fogLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const rafRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const reducedMotionRef = useRef<boolean>(false);

  const latestPropsRef = useRef({
    gameState,
    exploredSet,
    visibleSet,
    outpostLookup,
    commandZoneLookup,
    baseTileSize,
    zoomScale,
  });
  latestPropsRef.current = {
    gameState,
    exploredSet,
    visibleSet,
    outpostLookup,
    commandZoneLookup,
    baseTileSize,
    zoomScale,
  };

  const capturePadOutpostMap = useMemo(() => {
    const map = new Map<string, SurvivalOutpost>();
    for (const op of gameState.outposts) {
      map.set(coordToKey(op.centerCoord), op);
    }
    return map;
  }, [gameState.outposts]);

  const drawFrame = useMemo(() => {
    return (timeMs: number) => {
      const canvas = canvasRef.current;
      const scrollEl = mapScrollRef.current;
      const atlas = getSurvivalWorldAtlas();
      if (!canvas || !atlas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const {
        gameState: gs,
        exploredSet: explored,
        visibleSet: visible,
        outpostLookup: outposts,
        commandZoneLookup: cmdZones,
        baseTileSize: tile,
      } = latestPropsRef.current;

      const totalW = gs.width * tile;
      const totalH = gs.height * tile;

      const offsetLeft = boardGridRef.current?.offsetLeft ?? 0;
      const offsetTop = boardGridRef.current?.offsetTop ?? 0;

      const scrollLeft = scrollEl ? scrollEl.scrollLeft - offsetLeft : 0;
      const scrollTop = scrollEl ? scrollEl.scrollTop - offsetTop : 0;
      const clientW = scrollEl ? Math.max(320, scrollEl.clientWidth) : totalW;
      const clientH = scrollEl ? Math.max(320, scrollEl.clientHeight) : totalH;

      // Viewport culling with 2-tile overscan
      const overscan = 2;
      const c1 = Math.max(0, Math.floor(scrollLeft / tile) - overscan);
      const r1 = Math.max(0, Math.floor(scrollTop / tile) - overscan);
      const c2 = Math.min(gs.width - 1, Math.ceil((scrollLeft + clientW) / tile) + overscan);
      const r2 = Math.min(gs.height - 1, Math.ceil((scrollTop + clientH) / tile) + overscan);

      if (c2 < c1 || r2 < r1) return;

      const cols = c2 - c1 + 1;
      const rows = r2 - r1 + 1;
      const originX = c1 * tile;
      const originY = r1 * tile;
      const cssW = cols * tile;
      const cssH = rows * tile;
      const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }

      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.style.transform = `translate3d(${originX}px, ${originY}px, 0)`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;

      const animSec = reducedMotionRef.current ? 0 : timeMs * 0.001;
      const grid = gs.grid;

      const getTerrain = (rr: number, cc: number): SurvivalTerrainType | undefined => {
        if (rr < 0 || rr >= gs.height || cc < 0 || cc >= gs.width) return undefined;
        return grid[rr][cc];
      };

      const isPlazaRoadTile = (rr: number, cc: number): boolean => {
        if (!isRoadLike(getTerrain(rr, cc))) return false;
        // Command areas & wide plazas form 2x2+ blocks -> render as smooth stone plaza rather than road trail
        for (let dr = -1; dr <= 0; dr++) {
          for (let dc = -1; dc <= 0; dc++) {
            if (
              isRoadLike(getTerrain(rr + dr, cc + dc)) &&
              isRoadLike(getTerrain(rr + dr + 1, cc + dc)) &&
              isRoadLike(getTerrain(rr + dr, cc + dc + 1)) &&
              isRoadLike(getTerrain(rr + dr + 1, cc + dc + 1))
            ) {
              return true;
            }
          }
        }
        return false;
      };

      // Smooth bilinear sampler over tile-centered boolean predicates (eliminates square boundaries)
      const sampleField = (
        pred: (rr: number, cc: number) => boolean,
        wx: number,
        wy: number
      ): number => {
        const sx = wx - 0.5;
        const sy = wy - 0.5;
        const c0 = Math.floor(sx);
        const r0 = Math.floor(sy);
        const fx = sx - c0;
        const fy = sy - r0;
        const ux = fx * fx * (3 - 2 * fx);
        const uy = fy * fy * (3 - 2 * fy);

        const clampR = (rr: number) => Math.max(0, Math.min(gs.height - 1, rr));
        const clampC = (cc: number) => Math.max(0, Math.min(gs.width - 1, cc));

        const v00 = pred(clampR(r0), clampC(c0)) ? 1 : 0;
        const v10 = pred(clampR(r0), clampC(c0 + 1)) ? 1 : 0;
        const v01 = pred(clampR(r0 + 1), clampC(c0)) ? 1 : 0;
        const v11 = pred(clampR(r0 + 1), clampC(c0 + 1)) ? 1 : 0;

        return (
          v00 * (1 - ux) * (1 - uy) +
          v10 * ux * (1 - uy) +
          v01 * (1 - ux) * uy +
          v11 * ux * uy
        );
      };

      // Prepare reusable offscreen canvases
      const maskW = cols * MASK_SUB;
      const maskH = rows * MASK_SUB;

      if (!maskCanvasRef.current) maskCanvasRef.current = document.createElement('canvas');
      const maskCanvas = maskCanvasRef.current;
      if (maskCanvas.width !== maskW || maskCanvas.height !== maskH) {
        maskCanvas.width = maskW;
        maskCanvas.height = maskH;
      }
      const maskCtx = maskCanvas.getContext('2d')!;
      const maskImg = maskCtx.createImageData(maskW, maskH);

      if (!scratchCanvasRef.current) scratchCanvasRef.current = document.createElement('canvas');
      const scratchCanvas = scratchCanvasRef.current;
      const scratchW = Math.max(1, Math.round(cssW));
      const scratchH = Math.max(1, Math.round(cssH));
      if (scratchCanvas.width !== scratchW || scratchCanvas.height !== scratchH) {
        scratchCanvas.width = scratchW;
        scratchCanvas.height = scratchH;
      }
      const sCtx = scratchCanvas.getContext('2d')!;
      sCtx.imageSmoothingEnabled = true;

      const grassPat = ctx.createPattern(atlas.grassCanvas, 'repeat');
      const meadowPat = sCtx.createPattern(atlas.meadowGoldCanvas, 'repeat');
      const forestPat = sCtx.createPattern(atlas.forestFloorCanvas, 'repeat');
      const roadPat = sCtx.createPattern(atlas.roadCanvas, 'repeat');
      const waterPat = sCtx.createPattern(atlas.waterCanvas, 'repeat');
      const courtyardPat = sCtx.createPattern(atlas.courtyardCanvas, 'repeat');

      const compositeMaskedPattern = (
        pattern: CanvasPattern | null,
        scrollX = 0,
        scrollY = 0
      ) => {
        if (!pattern) return;
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.clearRect(0, 0, scratchW, scratchH);
        sCtx.drawImage(maskCanvas, 0, 0, scratchW, scratchH);
        sCtx.globalCompositeOperation = 'source-in';
        fillWorldPattern(sCtx, pattern, originX, originY, scratchW, scratchH, tile, scrollX, scrollY);
        sCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(scratchCanvas, 0, 0, cssW, cssH);
      };

      // =====================================================================
      // LAYER 1: CONTINUOUS SEAMLESS MEADOW GRASS + MACRO BIOME SUNLIGHT
      // =====================================================================
      fillWorldPattern(ctx, grassPat, originX, originY, cssW, cssH, tile);

      // Large sweeping sunlit meadow variation (continuous across entire map, zero square tiles)
      {
        const d = maskImg.data;
        for (let py = 0; py < maskH; py++) {
          const wy = r1 + (py + 0.5) / MASK_SUB;
          for (let px = 0; px < maskW; px++) {
            const wx = c1 + (px + 0.5) / MASK_SUB;
            const macro = fbm2d(wx * 0.24, wy * 0.24, 113);
            const alpha = smoothstep(0.45, 0.72, macro) * 215;
            const idx = (py * maskW + px) * 4;
            d[idx] = 255;
            d[idx + 1] = 255;
            d[idx + 2] = 255;
            d[idx + 3] = Math.round(alpha);
          }
        }
        maskCtx.putImageData(maskImg, 0, 0);
        compositeMaskedPattern(meadowPat);
      }

      // =====================================================================
      // LAYER 2: ORGANIC FOREST FLOOR UNDERGROWTH & OUTPOST COURTYARDS
      // =====================================================================
      {
        const d = maskImg.data;
        const isForest = (rr: number, cc: number) => grid[rr][cc] === 'forest_floor';
        for (let py = 0; py < maskH; py++) {
          const wy = r1 + (py + 0.5) / MASK_SUB;
          for (let px = 0; px < maskW; px++) {
            const wx = c1 + (px + 0.5) / MASK_SUB;
            const fVal =
              sampleField(isForest, wx, wy) +
              (fbm2d(wx * 1.15, wy * 1.15, 223) - 0.5) * 0.34;
            const alpha = smoothstep(0.35, 0.58, fVal) * 240;
            const idx = (py * maskW + px) * 4;
            d[idx] = 255;
            d[idx + 1] = 255;
            d[idx + 2] = 255;
            d[idx + 3] = Math.round(alpha);
          }
        }
        maskCtx.putImageData(maskImg, 0, 0);
        compositeMaskedPattern(forestPat);
      }

      // Soft medieval stone plaza inside Command Areas & Outpost Inner Courtyards
      {
        const d = maskImg.data;
        const isCourtyard = (rr: number, cc: number) => {
          if (isPlazaRoadTile(rr, cc) || grid[rr][cc] === 'capture_pad') return true;
          const op = outposts.get(`${rr},${cc}`);
          if (!op) return false;
          // Inside outer wall perimeter
          return (
            outposts.get(`${rr - 1},${cc}`)?.id === op.id &&
            outposts.get(`${rr + 1},${cc}`)?.id === op.id &&
            outposts.get(`${rr},${cc - 1}`)?.id === op.id &&
            outposts.get(`${rr},${cc + 1}`)?.id === op.id &&
            grid[rr][cc] !== 'forest_floor' &&
            grid[rr][cc] !== 'wall'
          );
        };

        for (let py = 0; py < maskH; py++) {
          const wy = r1 + (py + 0.5) / MASK_SUB;
          for (let px = 0; px < maskW; px++) {
            const wx = c1 + (px + 0.5) / MASK_SUB;
            const tr = Math.max(0, Math.min(gs.height - 1, Math.floor(wy)));
            const tc = Math.max(0, Math.min(gs.width - 1, Math.floor(wx)));
            const isCmdPlaza = isPlazaRoadTile(tr, tc) || grid[tr][tc] === 'capture_pad';
            const cVal =
              sampleField(isCourtyard, wx, wy) +
              (fbm2d(wx * 1.4, wy * 1.4, 317) - 0.5) * 0.24;
            const alpha = smoothstep(0.38, 0.62, cVal) * (isCmdPlaza ? 225 : 140);
            const idx = (py * maskW + px) * 4;
            d[idx] = 255;
            d[idx + 1] = 255;
            d[idx + 2] = 255;
            d[idx + 3] = Math.round(alpha);
          }
        }
        maskCtx.putImageData(maskImg, 0, 0);
        compositeMaskedPattern(courtyardPat);
      }

      // =====================================================================
      // LAYER 3A: CONTINUOUS ORGANIC DIRT ROADS (NO REPEATING CIRCLES!)
      // =====================================================================
      {
        if (!roadLineCanvasRef.current) roadLineCanvasRef.current = document.createElement('canvas');
        const rlCanvas = roadLineCanvasRef.current;
        if (rlCanvas.width !== maskW || rlCanvas.height !== maskH) {
          rlCanvas.width = maskW;
          rlCanvas.height = maskH;
        }
        const rlCtx = rlCanvas.getContext('2d')!;
        rlCtx.clearRect(0, 0, maskW, maskH);
        rlCtx.lineCap = 'round';
        rlCtx.lineJoin = 'round';

        const toMaskX = (wc: number) => (wc - c1) * MASK_SUB;
        const toMaskY = (wr: number) => (wr - r1) * MASK_SUB;

        // Draw smooth continuous connected curves & segments across visible road graph
        rlCtx.strokeStyle = '#ffffff';
        rlCtx.lineWidth = MASK_SUB * 0.68;

        for (let r = Math.max(0, r1 - 1); r <= Math.min(gs.height - 1, r2 + 1); r++) {
          for (let c = Math.max(0, c1 - 1); c <= Math.min(gs.width - 1, c2 + 1); c++) {
            const t = grid[r][c];
            if (!isRoadLike(t)) continue;
            if (isPlazaRoadTile(r, c)) continue;

            const rN = isRoadLike(getTerrain(r - 1, c));
            const rS = isRoadLike(getTerrain(r + 1, c));
            const rW = isRoadLike(getTerrain(r, c - 1));
            const rE = isRoadLike(getTerrain(r, c + 1));

            const cx = c + 0.5;
            const cy = r + 0.5;
            // Subtle deterministic organic lateral bend for natural medieval trail feel
            const bendX = (fbm2d(cx * 0.7, cy * 0.7, 443) - 0.5) * 0.14;
            const bendY = (fbm2d(cx * 0.7, cy * 0.7, 449) - 0.5) * 0.14;

            const mx = toMaskX(cx + bendX);
            const my = toMaskY(cy + bendY);

            // Smooth curved elbows when turning 90 degrees
            if (rN && rE && !rS && !rW) {
              rlCtx.beginPath();
              rlCtx.moveTo(toMaskX(c + 0.5), toMaskY(r));
              rlCtx.quadraticCurveTo(mx, my, toMaskX(c + 1), toMaskY(r + 0.5));
              rlCtx.stroke();
            } else if (rN && rW && !rS && !rE) {
              rlCtx.beginPath();
              rlCtx.moveTo(toMaskX(c + 0.5), toMaskY(r));
              rlCtx.quadraticCurveTo(mx, my, toMaskX(c), toMaskY(r + 0.5));
              rlCtx.stroke();
            } else if (rS && rE && !rN && !rW) {
              rlCtx.beginPath();
              rlCtx.moveTo(toMaskX(c + 0.5), toMaskY(r + 1));
              rlCtx.quadraticCurveTo(mx, my, toMaskX(c + 1), toMaskY(r + 0.5));
              rlCtx.stroke();
            } else if (rS && rW && !rN && !rE) {
              rlCtx.beginPath();
              rlCtx.moveTo(toMaskX(c + 0.5), toMaskY(r + 1));
              rlCtx.quadraticCurveTo(mx, my, toMaskX(c), toMaskY(r + 0.5));
              rlCtx.stroke();
            } else {
              if (rS) {
                rlCtx.beginPath();
                rlCtx.moveTo(mx, my);
                const nx = c + 0.5 + (fbm2d((c + 0.5) * 0.7, (r + 1.5) * 0.7, 443) - 0.5) * 0.14;
                const ny = r + 1.5 + (fbm2d((c + 0.5) * 0.7, (r + 1.5) * 0.7, 449) - 0.5) * 0.14;
                rlCtx.lineTo(toMaskX(nx), toMaskY(ny));
                rlCtx.stroke();
              }
              if (rE) {
                rlCtx.beginPath();
                rlCtx.moveTo(mx, my);
                const nx = c + 1.5 + (fbm2d((c + 1.5) * 0.7, (r + 0.5) * 0.7, 443) - 0.5) * 0.14;
                const ny = r + 0.5 + (fbm2d((c + 1.5) * 0.7, (r + 0.5) * 0.7, 449) - 0.5) * 0.14;
                rlCtx.lineTo(toMaskX(nx), toMaskY(ny));
                rlCtx.stroke();
              }
              if (!rN && !rS && !rW && !rE) {
                rlCtx.beginPath();
                rlCtx.arc(mx, my, MASK_SUB * 0.3, 0, Math.PI * 2);
                rlCtx.fillStyle = '#ffffff';
                rlCtx.fill();
              }
            }
          }
        }

        // Erode & feather road mask edges organically with continuous noise so edges are irregular dirt!
        const roadData = rlCtx.getImageData(0, 0, maskW, maskH);
        const rd = roadData.data;
        const vd = maskImg.data;
        for (let py = 0; py < maskH; py++) {
          const wy = r1 + (py + 0.5) / MASK_SUB;
          for (let px = 0; px < maskW; px++) {
            const wx = c1 + (px + 0.5) / MASK_SUB;
            const idx = (py * maskW + px) * 4;
            const baseA = rd[idx + 3] / 255;
            const n = fbm2d(wx * 2.1, wy * 2.1, 467);
            const warped = baseA + (n - 0.5) * 0.42;

            // Soft earthen verge behind road
            const vergeA = smoothstep(0.18, 0.45, warped) * 145;
            vd[idx] = 104;
            vd[idx + 1] = 86;
            vd[idx + 2] = 52;
            vd[idx + 3] = Math.round(vergeA);

            // Crisp organic inner dirt mask
            const dirtA = smoothstep(0.38, 0.64, warped) * 245;
            rd[idx] = 255;
            rd[idx + 1] = 255;
            rd[idx + 2] = 255;
            rd[idx + 3] = Math.round(dirtA);
          }
        }
        // Paint soft earthen road shoulder onto main canvas first
        maskCtx.putImageData(maskImg, 0, 0);
        ctx.drawImage(maskCanvas, 0, 0, cssW, cssH);

        // Composite textured dirt road surface
        maskCtx.putImageData(roadData, 0, 0);
        compositeMaskedPattern(roadPat);
      }

      // =====================================================================
      // LAYER 3B: CONTINUOUS WINDING RIVERS WITH IRREGULAR SANDY BANKS & FLOW
      // =====================================================================
      {
        const isRiver = (rr: number, cc: number) => isWaterLike(getTerrain(rr, cc));
        const bankImg = maskCtx.createImageData(maskW, maskH);
        const bd = bankImg.data;
        const wd = maskImg.data;

        for (let py = 0; py < maskH; py++) {
          const wy = r1 + (py + 0.5) / MASK_SUB;
          for (let px = 0; px < maskW; px++) {
            const wx = c1 + (px + 0.5) / MASK_SUB;
            const wRaw = sampleField(isRiver, wx, wy);
            const wField = wRaw + (fbm2d(wx * 1.35, wy * 1.35, 557) - 0.5) * 0.25;
            const idx = (py * maskW + px) * 4;

            // Sloped golden sandy-mud riverbank
            const bankAlpha = smoothstep(0.26, 0.41, wField) * (1 - smoothstep(0.56, 0.68, wField) * 0.35);
            const sandShade = 0.85 + fbm2d(wx * 2.5, wy * 2.5, 571) * 0.25;
            bd[idx] = Math.min(255, Math.round(168 * sandShade));
            bd[idx + 1] = Math.min(255, Math.round(145 * sandShade));
            bd[idx + 2] = Math.min(255, Math.round(98 * sandShade));
            bd[idx + 3] = Math.round(bankAlpha * 245);

            // Flowing water body mask
            const waterAlpha = smoothstep(0.45, 0.57, wField);
            wd[idx] = 255;
            wd[idx + 1] = 255;
            wd[idx + 2] = 255;
            wd[idx + 3] = Math.round(waterAlpha * 255);
          }
        }

        // Draw sandy shoreline first
        maskCtx.putImageData(bankImg, 0, 0);
        ctx.drawImage(maskCanvas, 0, 0, cssW, cssH);

        // Draw animated flowing river water textured with waterCanvas
        maskCtx.putImageData(maskImg, 0, 0);
        compositeMaskedPattern(waterPat, -animSec * 11, animSec * 2.5);
      }

      // River water ripples, shoreline reeds & arched timber/stone bridges
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const terrain = grid[r][c];
          if (terrain !== 'river' && terrain !== 'bridge') continue;
          const x = (c - c1) * tile;
          const y = (r - r1) * tile;
          const n1 = hash2d(r, c, 601);
          const n2 = hash2d(r, c, 619);

          if (terrain === 'river') {
            // Gentle sunlit flowing water glint
            const flow = ((animSec * 14 + n1 * 24) % (tile * 0.5)) - tile * 0.18;
            ctx.strokeStyle = 'rgba(218, 246, 255, 0.42)';
            ctx.lineWidth = Math.max(1, tile * 0.032);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x + tile * 0.2 + flow * 0.5, y + tile * 0.42);
            ctx.quadraticCurveTo(
              x + tile * 0.48 + flow * 0.5,
              y + tile * 0.37,
              x + tile * 0.75 + flow * 0.5,
              y + tile * 0.44
            );
            ctx.stroke();

            // Shoreline reeds on northern/southern grass margins
            const gN = !isWaterLike(getTerrain(r - 1, c));
            const gS = !isWaterLike(getTerrain(r + 1, c));
            if (gN && n2 > 0.42) {
              const rx = x + tile * (0.22 + n1 * 0.56);
              const ry = y + tile * 0.12;
              const sway = Math.sin(animSec * 2.1 + c) * (tile * 0.025);
              ctx.strokeStyle = '#476b2c';
              ctx.lineWidth = Math.max(1, tile * 0.024);
              ctx.beginPath();
              ctx.moveTo(rx, ry);
              ctx.lineTo(rx - tile * 0.04 + sway, ry - tile * 0.14);
              ctx.moveTo(rx + tile * 0.04, ry);
              ctx.lineTo(rx + tile * 0.07 + sway, ry - tile * 0.16);
              ctx.stroke();
            }
            if (gS && n1 > 0.55) {
              const rx = x + tile * (0.2 + n2 * 0.58);
              const ry = y + tile * 0.9;
              const sway = Math.sin(animSec * 2.1 + c + 1) * (tile * 0.025);
              ctx.strokeStyle = '#3f6127';
              ctx.lineWidth = Math.max(1, tile * 0.024);
              ctx.beginPath();
              ctx.moveTo(rx, ry);
              ctx.lineTo(rx + sway, ry - tile * 0.13);
              ctx.stroke();
            }
          }

          if (terrain === 'bridge') {
            const waterNS = isWaterLike(getTerrain(r - 1, c)) || isWaterLike(getTerrain(r + 1, c));
            const roadEW = isRoadLike(getTerrain(r, c - 1)) || isRoadLike(getTerrain(r, c + 1));
            const horizontal = roadEW && !waterNS ? true : !waterNS;

            ctx.fillStyle = 'rgba(12, 24, 34, 0.42)';
            ctx.fillRect(x + tile * 0.04, y + tile * 0.1, tile * 0.92, tile * 0.86);

            if (horizontal) {
              ctx.fillStyle = '#9c7344';
              ctx.fillRect(x - 1, y + tile * 0.14, tile + 2, tile * 0.72);
              ctx.strokeStyle = 'rgba(54, 34, 16, 0.56)';
              ctx.lineWidth = Math.max(1, tile * 0.026);
              for (let p = 1; p <= 5; p++) {
                const px = x + (tile * p) / 6;
                ctx.beginPath();
                ctx.moveTo(px, y + tile * 0.15);
                ctx.lineTo(px, y + tile * 0.85);
                ctx.stroke();
              }
              ctx.fillStyle = '#9e9686';
              ctx.fillRect(x - 1, y + tile * 0.09, tile + 2, tile * 0.09);
              ctx.fillStyle = '#696256';
              ctx.fillRect(x - 1, y + tile * 0.82, tile + 2, tile * 0.09);
            } else {
              ctx.fillStyle = '#9c7344';
              ctx.fillRect(x + tile * 0.14, y - 1, tile * 0.72, tile + 2);
              ctx.strokeStyle = 'rgba(54, 34, 16, 0.56)';
              ctx.lineWidth = Math.max(1, tile * 0.026);
              for (let p = 1; p <= 5; p++) {
                const py = y + (tile * p) / 6;
                ctx.beginPath();
                ctx.moveTo(x + tile * 0.15, py);
                ctx.lineTo(x + tile * 0.85, py);
                ctx.stroke();
              }
              ctx.fillStyle = '#9e9686';
              ctx.fillRect(x + tile * 0.09, y - 1, tile * 0.09, tile + 2);
              ctx.fillStyle = '#696256';
              ctx.fillRect(x + tile * 0.82, y - 1, tile * 0.09, tile + 2);
            }
          }
        }
      }

      // =====================================================================
      // LAYER 3C: OUTPOST TERRITORY HERALDRY, COMMAND TERRACE & KEEP DAIS
      // =====================================================================
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const key = `${r},${c}`;
          const x = (c - c1) * tile;
          const y = (r - r1) * tile;

          const outpost = outposts.get(key);
          if (outpost) {
            const theme = resolveOutpostDisplayTheme(outpost);
            const sameN = outposts.get(`${r - 1},${c}`)?.id === outpost.id;
            const sameS = outposts.get(`${r + 1},${c}`)?.id === outpost.id;
            const sameW = outposts.get(`${r},${c - 1}`)?.id === outpost.id;
            const sameE = outposts.get(`${r},${c + 1}`)?.id === outpost.id;

            // Subtle ground border markers along outer frontier instead of harsh rectangular boxes
            if (!sameN || !sameS || !sameW || !sameE) {
              ctx.fillStyle = theme.territoryTint;
              ctx.fillRect(x, y, tile, tile);

              ctx.strokeStyle = `${theme.primary}88`;
              ctx.lineWidth = Math.max(1.5, tile * 0.04);
              ctx.setLineDash([tile * 0.2, tile * 0.14]);
              if (!sameN) {
                ctx.beginPath();
                ctx.moveTo(x, y + 1.5);
                ctx.lineTo(x + tile, y + 1.5);
                ctx.stroke();
              }
              if (!sameS) {
                ctx.beginPath();
                ctx.moveTo(x, y + tile - 1.5);
                ctx.lineTo(x + tile, y + tile - 1.5);
                ctx.stroke();
              }
              if (!sameW) {
                ctx.beginPath();
                ctx.moveTo(x + 1.5, y);
                ctx.lineTo(x + 1.5, y + tile);
                ctx.stroke();
              }
              if (!sameE) {
                ctx.beginPath();
                ctx.moveTo(x + tile - 1.5, y);
                ctx.lineTo(x + tile - 1.5, y + tile);
                ctx.stroke();
              }
              ctx.setLineDash([]);
            }
          }

          const cmdOp = cmdZones.get(key);
          if (cmdOp) {
            const theme = resolveOutpostDisplayTheme(cmdOp);
            // Warm sunlit commander staging plaza contour (drawn smoothly on outer perimeter of Command Area)
            const cN = cmdZones.get(`${r - 1},${c}`)?.id === cmdOp.id;
            const cS = cmdZones.get(`${r + 1},${c}`)?.id === cmdOp.id;
            const cW = cmdZones.get(`${r},${c - 1}`)?.id === cmdOp.id;
            const cE = cmdZones.get(`${r},${c + 1}`)?.id === cmdOp.id;

            ctx.fillStyle = cmdOp.assaultActive
              ? 'rgba(232, 200, 114, 0.22)'
              : 'rgba(222, 186, 98, 0.24)';
            ctx.fillRect(x, y, tile, tile);

            ctx.strokeStyle = cmdOp.assaultActive ? '#f7df94' : theme.light;
            ctx.lineWidth = Math.max(1.6, tile * 0.045);
            if (!cN) {
              ctx.beginPath();
              ctx.moveTo(x + 1, y + 2);
              ctx.lineTo(x + tile - 1, y + 2);
              ctx.stroke();
            }
            if (!cS) {
              ctx.beginPath();
              ctx.moveTo(x + 1, y + tile - 2);
              ctx.lineTo(x + tile - 1, y + tile - 2);
              ctx.stroke();
            }
            if (!cW) {
              ctx.beginPath();
              ctx.moveTo(x + 2, y + 1);
              ctx.lineTo(x + 2, y + tile - 1);
              ctx.stroke();
            }
            if (!cE) {
              ctx.beginPath();
              ctx.moveTo(x + tile - 2, y + 1);
              ctx.lineTo(x + tile - 2, y + tile - 1);
              ctx.stroke();
            }
          }

          if (grid[r][c] === 'capture_pad') {
            const padOp = capturePadOutpostMap.get(key) ?? outpost;
            const theme = padOp ? resolveOutpostDisplayTheme(padOp) : null;
            const cx = x + tile * 0.5;
            const cy = y + tile * 0.5;

            // Raised Stone Keep Capture Dais
            ctx.fillStyle = '#9e9685';
            ctx.fillRect(x + tile * 0.05, y + tile * 0.05, tile * 0.9, tile * 0.9);
            ctx.strokeStyle = '#5e584d';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(x + tile * 0.05, y + tile * 0.05, tile * 0.9, tile * 0.9);

            ctx.fillStyle = theme ? theme.dark : '#4a2022';
            ctx.beginPath();
            ctx.arc(cx, cy, tile * 0.36, 0, Math.PI * 2);
            ctx.fill();

            ctx.lineWidth = Math.max(2, tile * 0.058);
            ctx.strokeStyle = theme ? theme.light : '#f2d68a';
            ctx.beginPath();
            ctx.arc(cx, cy, tile * 0.33, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = theme ? theme.primary : '#e2c074';
            ctx.beginPath();
            ctx.moveTo(cx, cy - tile * 0.22);
            ctx.lineTo(cx + tile * 0.07, cy - tile * 0.07);
            ctx.lineTo(cx + tile * 0.22, cy);
            ctx.lineTo(cx + tile * 0.07, cy + tile * 0.07);
            ctx.lineTo(cx, cy + tile * 0.22);
            ctx.lineTo(cx - tile * 0.07, cy + tile * 0.07);
            ctx.lineTo(cx - tile * 0.22, cy);
            ctx.lineTo(cx - tile * 0.07, cy - tile * 0.07);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // =====================================================================
      // LAYER 4 & 5: Y-SORTED 2.5D FORESTS, BUSHES, ROCKS, WALLS & KEEP FLAGS
      // (Varied multi-species AoE sprites clustered organically, zero grid clones)
      // =====================================================================
      const renderItems: DepthRenderItem[] = [];
      const rStart = Math.max(0, r1 - 1);
      const rEnd = Math.min(gs.height - 1, r2 + 1);
      const cStart = Math.max(0, c1 - 1);
      const cEnd = Math.min(gs.width - 1, c2 + 1);

      for (let r = rStart; r <= rEnd; r++) {
        for (let c = cStart; c <= cEnd; c++) {
          const terrain = grid[r][c];
          const x = (c - c1) * tile;
          const y = (r - r1) * tile;
          const n1 = hash2d(r, c, 101);
          const n2 = hash2d(r, c, 211);
          const n3 = hash2d(r, c, 313);
          const sway = Math.sin(animSec * 1.9 + c * 0.8 + r * 0.5) * (tile * 0.018);

          // 4A. Organic Multi-Species Forest Clusters
          if (terrain === 'forest_floor') {
            const treeCount = n1 > 0.68 ? 3 : 2;
            for (let ti = 0; ti < treeCount; ti++) {
              const sA = hash2d(r * 7 + ti, c * 11 + ti, 733);
              const sB = hash2d(r * 13 + ti, c * 5 + ti, 757);
              const sC = hash2d(r * 3 + ti, c * 17 + ti, 787);

              // Scatter organically in outer quadrants around tile center so units stay readable
              const angle = sA * Math.PI * 2 + ti * 2.1;
              const radius = 0.24 + sB * 0.24;
              const cx = x + tile * (0.5 + Math.cos(angle) * radius);
              const cy = y + tile * (0.5 + Math.sin(angle) * radius);

              const spriteIdx = Math.floor(sC * atlas.treeSprites.length) % atlas.treeSprites.length;
              const sprite = atlas.treeSprites[spriteIdx];
              const sizePx = tile * (0.76 + sB * 0.44);
              const flip = sA > 0.5 ? -1 : 1;

              renderItems.push({
                sortY: cy + sizePx * 0.34,
                draw: (ctx2) => {
                  ctx2.save();
                  ctx2.translate(cx + sway * 0.45, cy);
                  ctx2.scale(flip, 1);
                  ctx2.drawImage(sprite, -sizePx * 0.5, -sizePx * 0.78, sizePx, sizePx);
                  ctx2.restore();
                },
              });
            }
          } else if (terrain === 'grass' && n1 > 0.86) {
            // Subtle wild edge saplings/boulders only where grass meets forest/mountain
            const nearForest =
              getTerrain(r - 1, c) === 'forest_floor' ||
              getTerrain(r + 1, c) === 'forest_floor' ||
              getTerrain(r, c - 1) === 'forest_floor' ||
              getTerrain(r, c + 1) === 'forest_floor';
            if (nearForest) {
              const sprite = atlas.treeSprites[Math.floor(n2 * atlas.treeSprites.length)];
              const sz = tile * (0.58 + n3 * 0.18);
              const tx = x + tile * (0.18 + n2 * 0.64);
              const ty = y + tile * (0.2 + n3 * 0.6);
              renderItems.push({
                sortY: ty + sz * 0.28,
                draw: (ctx2) => {
                  ctx2.drawImage(sprite, tx - sz * 0.5, ty - sz * 0.78, sz, sz);
                },
              });
            }
          }

          // 4B. Irregular Overlapping Tactical Bush Thickets
          if (terrain === 'bush') {
            const clusters = n1 > 0.45 ? 2 : 1;
            for (let bi = 0; bi < clusters; bi++) {
              const sA = hash2d(r + bi * 3, c - bi * 5, 811);
              const sB = hash2d(r - bi * 7, c + bi * 2, 829);
              const sprite = atlas.bushSprites[Math.floor(sA * atlas.bushSprites.length)];
              const sz = tile * (clusters === 1 ? 0.96 : 0.74 + sB * 0.16);
              const bx = x + tile * (clusters === 1 ? 0.5 : bi === 0 ? 0.37 : 0.64) + (sA - 0.5) * tile * 0.12;
              const by = y + tile * (clusters === 1 ? 0.54 : bi === 0 ? 0.48 : 0.62) + (sB - 0.5) * tile * 0.1;
              renderItems.push({
                sortY: by + sz * 0.2,
                draw: (ctx2) => {
                  ctx2.drawImage(sprite, bx - sz * 0.5 + sway * 0.35, by - sz * 0.58, sz, sz);
                },
              });
            }
          }

          // 4C. Connected 2.5D Limestone Mountain Massifs & Scattered Boulders
          if (terrain === 'mountain') {
            const mS = getTerrain(r + 1, c) === 'mountain';
            const rockSprite = atlas.rockSprites[Math.floor(n1 * atlas.rockSprites.length)];
            const rockSz = tile * (1.12 + n2 * 0.22);

            renderItems.push({
              sortY: y + tile * 0.88,
              draw: (ctx2) => {
                // Flanking talus rock base
                ctx2.drawImage(
                  rockSprite,
                  x + tile * 0.5 - rockSz * 0.5 + (n3 - 0.5) * tile * 0.16,
                  y + tile * 0.56 - rockSz * 0.58,
                  rockSz,
                  rockSz
                );

                // Tall sculpted mountain crag rising above ridge
                const peakX = x + tile * (0.48 + (n1 - 0.5) * 0.16);
                const peakY = y - tile * (0.06 + n2 * 0.12);
                const baseY = y + tile * (mS ? 0.96 : 0.84);

                ctx2.fillStyle = 'rgba(18, 22, 16, 0.38)';
                ctx2.beginPath();
                ctx2.moveTo(x + tile * 0.2, baseY);
                ctx2.lineTo(x + tile * 0.98, baseY + tile * 0.08);
                ctx2.lineTo(x + tile * 0.88, y + tile * 0.44);
                ctx2.closePath();
                ctx2.fill();

                ctx2.fillStyle = '#5e594e';
                ctx2.beginPath();
                ctx2.moveTo(peakX, peakY);
                ctx2.lineTo(x + tile * 0.92, baseY - tile * 0.04);
                ctx2.lineTo(x + tile * 0.52, baseY);
                ctx2.closePath();
                ctx2.fill();

                ctx2.fillStyle = '#9c9686';
                ctx2.beginPath();
                ctx2.moveTo(peakX, peakY);
                ctx2.lineTo(x + tile * 0.52, baseY);
                ctx2.lineTo(x + tile * 0.08, baseY - tile * 0.05);
                ctx2.closePath();
                ctx2.fill();

                ctx2.fillStyle = '#c4beb0';
                ctx2.beginPath();
                ctx2.moveTo(peakX, peakY);
                ctx2.lineTo(peakX + tile * 0.11, peakY + tile * 0.24);
                ctx2.lineTo(peakX - tile * 0.02, peakY + tile * 0.3);
                ctx2.lineTo(peakX - tile * 0.15, peakY + tile * 0.21);
                ctx2.closePath();
                ctx2.fill();
              },
            });
          }

          // 5A. AoE Medieval Stone Walls & Faction Watchtower Bastions
          if (terrain === 'wall') {
            const wN = getTerrain(r - 1, c) === 'wall';
            const wS = getTerrain(r + 1, c) === 'wall';
            const wW = getTerrain(r, c - 1) === 'wall';
            const wE = getTerrain(r, c + 1) === 'wall';
            const wallOutpost = outposts.get(`${r},${c}`);
            const wallTheme = wallOutpost ? resolveOutpostDisplayTheme(wallOutpost) : null;

            const isCornerOrEnd =
              (!wN && !wW) || (!wN && !wE) || (!wS && !wW) || (!wS && !wE) ||
              (wN && !wS && !wW && !wE) || (!wN && wS && !wW && !wE) ||
              (!wN && !wS && wW && !wE) || (!wN && !wS && !wW && wE);

            renderItems.push({
              sortY: y + tile * 0.9,
              draw: (ctx2) => {
                ctx2.fillStyle = 'rgba(16, 20, 14, 0.42)';
                ctx2.fillRect(x + tile * 0.18, y + tile * 0.22, tile * 0.84, tile * 0.8);

                const m = tile * 0.14;
                const left = wW ? x : x + m;
                const right = wE ? x + tile : x + tile - m;
                const top = wN ? y : y + m;
                const bottom = wS ? y + tile : y + tile - m;

                ctx2.fillStyle = '#5e594f';
                ctx2.fillRect(left, top, right - left, bottom - top);

                ctx2.fillStyle = '#999284';
                ctx2.fillRect(
                  left + 1,
                  top + 1,
                  Math.max(2, right - left - 2),
                  Math.max(2, bottom - top - tile * 0.2)
                );

                ctx2.fillStyle = '#c9c2b4';
                if (!wN) ctx2.fillRect(left, top, right - left, Math.max(2, tile * 0.08));
                if (!wW) ctx2.fillRect(left, top, Math.max(2, tile * 0.08), bottom - top - tile * 0.08);

                ctx2.strokeStyle = 'rgba(42, 39, 34, 0.45)';
                ctx2.lineWidth = 1;
                ctx2.beginPath();
                ctx2.moveTo(x + tile * 0.5, top + tile * 0.06);
                ctx2.lineTo(x + tile * 0.5, bottom - tile * 0.18);
                ctx2.stroke();

                if (isCornerOrEnd) {
                  // Elevated Watchtower Bastion with Faction Roof
                  ctx2.fillStyle = '#756e62';
                  ctx2.fillRect(x + tile * 0.14, y + tile * 0.1, tile * 0.72, tile * 0.72);
                  ctx2.fillStyle = '#aba394';
                  ctx2.fillRect(x + tile * 0.14, y + tile * 0.1, tile * 0.72, tile * 0.5);
                  ctx2.fillStyle = '#d4cdbf';
                  ctx2.fillRect(x + tile * 0.14, y + tile * 0.08, tile * 0.16, tile * 0.14);
                  ctx2.fillRect(x + tile * 0.7, y + tile * 0.08, tile * 0.16, tile * 0.14);

                  if (wallTheme) {
                    ctx2.fillStyle = wallTheme.primary;
                    ctx2.fillRect(x + tile * 0.3, y + tile * 0.2, tile * 0.4, tile * 0.25);
                    ctx2.fillStyle = wallTheme.light;
                    ctx2.fillRect(x + tile * 0.3, y + tile * 0.2, tile * 0.4, tile * 0.07);
                    ctx2.strokeStyle = wallTheme.dark;
                    ctx2.lineWidth = 1;
                    ctx2.strokeRect(x + tile * 0.3, y + tile * 0.2, tile * 0.4, tile * 0.25);
                  }
                }
              },
            });
          }

          // 5B. Tall Fluttering Outpost Keep Standard
          if (terrain === 'capture_pad') {
            const padOp = capturePadOutpostMap.get(`${r},${c}`) ?? outposts.get(`${r},${c}`);
            const theme = padOp ? resolveOutpostDisplayTheme(padOp) : null;
            renderItems.push({
              sortY: y + tile * 0.92,
              draw: (ctx2) => {
                const poleX = x + tile * 0.8;
                const poleTopY = y + tile * 0.04;
                const poleBotY = y + tile * 0.52;
                const flutter = Math.sin(animSec * 3.6 + r + c) * (tile * 0.045);

                ctx2.strokeStyle = '#3d2a14';
                ctx2.lineWidth = Math.max(1.8, tile * 0.055);
                ctx2.beginPath();
                ctx2.moveTo(poleX, poleBotY);
                ctx2.lineTo(poleX, poleTopY);
                ctx2.stroke();

                ctx2.fillStyle = theme ? theme.primary : '#bf3436';
                ctx2.beginPath();
                ctx2.moveTo(poleX, poleTopY);
                ctx2.quadraticCurveTo(
                  poleX + tile * 0.14,
                  poleTopY + tile * 0.04 + flutter,
                  poleX + tile * 0.26,
                  poleTopY + tile * 0.07 - flutter
                );
                ctx2.lineTo(poleX + tile * 0.18, poleTopY + tile * 0.12);
                ctx2.lineTo(poleX + tile * 0.25, poleTopY + tile * 0.17 - flutter);
                ctx2.lineTo(poleX, poleTopY + tile * 0.19);
                ctx2.closePath();
                ctx2.fill();
                ctx2.strokeStyle = theme ? theme.dark : '#5a1214';
                ctx2.lineWidth = 0.8;
                ctx2.stroke();

                ctx2.fillStyle = '#f5d982';
                ctx2.beginPath();
                ctx2.arc(poleX, poleTopY, tile * 0.042, 0, Math.PI * 2);
                ctx2.fill();
              },
            });
          }

          // 5C. Living Courtyard Supply Crates / Archery Targets inside Outposts (non-blocking)
          if (terrain === 'grass' && outposts.has(`${r},${c}`) && n1 > 0.89) {
            const nearWall =
              getTerrain(r - 1, c) === 'wall' ||
              getTerrain(r + 1, c) === 'wall' ||
              getTerrain(r, c - 1) === 'wall' ||
              getTerrain(r, c + 1) === 'wall';
            if (nearWall) {
              const prop = atlas.propSprites[n2 > 0.5 ? 0 : 1];
              const sz = tile * 0.62;
              renderItems.push({
                sortY: y + tile * 0.72,
                draw: (ctx2) => {
                  ctx2.drawImage(prop, x + tile * 0.18, y + tile * 0.2, sz, sz);
                },
              });
            }
          }
        }
      }

      renderItems.sort((a, b) => a.sortY - b.sortY);
      for (let i = 0; i < renderItems.length; i++) {
        renderItems[i].draw(ctx);
      }

      // =====================================================================
      // LAYER 7: CONTINUOUS SOFT CLOUD-TEXTURED 3-STATE FOG OF WAR
      // (Zero black rectangular blocks, zero unexplored leaks!)
      // =====================================================================
      {
        const isExploredTile = (rr: number, cc: number) => explored.has(`${rr},${cc}`);
        const isVisibleTile = (rr: number, cc: number) => visible.has(`${rr},${cc}`);

        if (!fogMaskCanvasRef.current) fogMaskCanvasRef.current = document.createElement('canvas');
        const fogMaskCanvas = fogMaskCanvasRef.current;
        if (fogMaskCanvas.width !== maskW || fogMaskCanvas.height !== maskH) {
          fogMaskCanvas.width = maskW;
          fogMaskCanvas.height = maskH;
        }
        const fmCtx = fogMaskCanvas.getContext('2d')!;
        const fogMaskImg = fmCtx.createImageData(maskW, maskH);
        const fmd = fogMaskImg.data;

        const dimImg = maskCtx.createImageData(maskW, maskH);
        const dd = dimImg.data;

        const driftX = animSec * 0.06;
        const driftY = -animSec * 0.035;

        for (let py = 0; py < maskH; py++) {
          const wy = r1 + (py + 0.5) / MASK_SUB;
          const tr = Math.max(0, Math.min(gs.height - 1, Math.floor(wy)));
          for (let px = 0; px < maskW; px++) {
            const wx = c1 + (px + 0.5) / MASK_SUB;
            const tc = Math.max(0, Math.min(gs.width - 1, Math.floor(wx)));
            const idx = (py * maskW + px) * 4;

            const tileExp = explored.has(`${tr},${tc}`);
            if (!tileExp) {
              // State 3: Never explored -> 100% opaque shroud (ZERO terrain reveal!)
              fmd[idx] = 255;
              fmd[idx + 1] = 255;
              fmd[idx + 2] = 255;
              fmd[idx + 3] = 255;
              dd[idx + 3] = 0;
              continue;
            }

            // State 1 & 2: Explored terrain with organic billowing fog coastline & smooth dim veil
            const expField = sampleField(isExploredTile, wx, wy);
            const cloud = fbm2d(wx * 1.15 + driftX, wy * 1.15 + driftY, 907);

            // Soft feathered fog fringe encroaching slightly onto explored border (never exposing unexplored tiles)
            const edgeBlend = expField < 0.94 ? 1 - smoothstep(0.32, 0.92, expField + (cloud - 0.5) * 0.24) : 0;
            fmd[idx] = 255;
            fmd[idx + 1] = 255;
            fmd[idx + 2] = 255;
            fmd[idx + 3] = Math.round(edgeBlend * 245);

            // Smooth twilight dim & desaturation over previously-explored outside current LOS
            const visField = sampleField(isVisibleTile, wx, wy);
            const dimAmt = 1 - smoothstep(0.25, 0.85, visField + (cloud - 0.5) * 0.12);
            dd[idx] = 20;
            dd[idx + 1] = 24;
            dd[idx + 2] = 28;
            dd[idx + 3] = Math.round(dimAmt * 124);
          }
        }

        // Apply State 2 (Previously explored dimmer shroud)
        maskCtx.putImageData(dimImg, 0, 0);
        ctx.drawImage(maskCanvas, 0, 0, cssW, cssH);

        // Apply State 3 (Textured soft dark charcoal-slate Fog Cloud Shroud)
        if (!fogLayerCanvasRef.current) fogLayerCanvasRef.current = document.createElement('canvas');
        const flCanvas = fogLayerCanvasRef.current;
        if (flCanvas.width !== scratchW || flCanvas.height !== scratchH) {
          flCanvas.width = scratchW;
          flCanvas.height = scratchH;
        }
        const flCtx = flCanvas.getContext('2d')!;
        flCtx.imageSmoothingEnabled = true;
        const fogPat = flCtx.createPattern(atlas.fogCloudCanvas, 'repeat');

        fmCtx.putImageData(fogMaskImg, 0, 0);
        flCtx.globalCompositeOperation = 'source-over';
        flCtx.clearRect(0, 0, scratchW, scratchH);
        flCtx.drawImage(fogMaskCanvas, 0, 0, scratchW, scratchH);
        flCtx.globalCompositeOperation = 'source-in';
        fillWorldPattern(flCtx, fogPat, originX, originY, scratchW, scratchH, tile, animSec * 3.5, -animSec * 1.8);
        flCtx.globalCompositeOperation = 'source-over';

        ctx.drawImage(flCanvas, 0, 0, cssW, cssH);
      }
    };
  }, [mapScrollRef, boardGridRef, capturePadOutpostMap]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    drawFrame(performance.now());

    const scrollEl = mapScrollRef.current;
    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame((ts) => {
        rafRef.current = null;
        drawFrame(ts);
      });
    };

    scrollEl?.addEventListener('scroll', onScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (scrollEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => onScroll());
      ro.observe(scrollEl);
    }

    if (!reducedMotionRef.current) {
      animTimerRef.current = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        drawFrame(performance.now());
      }, 65);
    }

    return () => {
      scrollEl?.removeEventListener('scroll', onScroll);
      ro?.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (animTimerRef.current !== null) {
        window.clearInterval(animTimerRef.current);
        animTimerRef.current = null;
      }
    };
  }, [drawFrame, mapScrollRef, gameState, exploredSet, visibleSet, baseTileSize, zoomScale]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-0"
    />
  );
};
