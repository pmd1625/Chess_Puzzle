import { ChevronDown, ChevronUp, Map as MapIcon, Maximize2, Minimize2 } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { resolveOutpostDisplayTheme } from '../data/survivalFactions';
import { coordToKey } from '../engine/survivalEngine';
import { fbm2d } from '../engine/survivalWorldAtlas';
import type { SurvivalGameState } from '../types/survival';

interface SurvivalMinimapProps {
  gameState: SurvivalGameState;
  exploredSet: Set<string>;
  visibleSet: Set<string>;
  mapScrollRef: React.RefObject<HTMLDivElement | null>;
  boardGridRef: React.RefObject<HTMLDivElement | null>;
  baseTileSize: number;
  zoomScale: number;
}

type MinimapSizeTier = 'sm' | 'md' | 'lg';

const SIZE_LABELS: Record<MinimapSizeTier, string> = {
  sm: 'Nhỏ',
  md: 'Vừa',
  lg: 'Lớn',
};

/**
 * Strategic RTS World Minimap:
 * - Always renders 100% of the entire battlefield map (60x50 .. 96x82) proportionally inside its frame.
 * - Uses smoothed geographical terrain colors (meadow, forest, river, road lines, rock ridges) and soft fog.
 * - Shows allied escorts (green), Allied King (distinctive White-Gold marker), and outpost objectives.
 * - NEVER displays enemy units, enemy patrols, or enemy King markers anywhere on the minimap.
 */
export const SurvivalMinimap: React.FC<SurvivalMinimapProps> = ({
  gameState,
  exploredSet,
  visibleSet,
  mapScrollRef,
  boardGridRef,
  baseTileSize,
  zoomScale,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [sizeTier, setSizeTier] = useState<MinimapSizeTier>('md');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const displayWidthPx = (() => {
    if (isMobileViewport) {
      return sizeTier === 'sm' ? 118 : sizeTier === 'md' ? 148 : 178;
    }
    return sizeTier === 'sm' ? 156 : sizeTier === 'md' ? 204 : 256;
  })();

  const displayHeightPx = Math.round(
    (displayWidthPx * gameState.height) / Math.max(1, gameState.width)
  );

  const drawMinimap = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || collapsed) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = 3;
    const targetW = gameState.width * scale;
    const targetH = gameState.height * scale;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    // 1. Strategic Geographical Terrain + Smooth Fog Pixel Pass (zero enemy radar)
    const img = ctx.createImageData(targetW, targetH);
    const data = img.data;
    const grid = gameState.grid;

    for (let r = 0; r < gameState.height; r++) {
      const row = grid[r];
      for (let c = 0; c < gameState.width; c++) {
        const key = `${r},${c}`;
        const exp = exploredSet.has(key);
        const vis = exp && visibleSet.has(key);
        const terrain = row[c];
        const geo = fbm2d(c * 0.38, r * 0.38, 131);

        let tr = 24;
        let tg = 28;
        let tb = 33;

        if (exp) {
          switch (terrain) {
            case 'grass':
              tr = Math.round(92 + geo * 28);
              tg = Math.round(124 + geo * 26);
              tb = Math.round(54 + geo * 14);
              break;
            case 'forest_floor':
              tr = Math.round(44 + geo * 18);
              tg = Math.round(74 + geo * 20);
              tb = Math.round(33 + geo * 10);
              break;
            case 'bush':
              tr = 38;
              tg = 64;
              tb = 28;
              break;
            case 'road':
              tr = 176;
              tg = 148;
              tb = 102;
              break;
            case 'bridge':
              tr = 166;
              tg = 132;
              tb = 84;
              break;
            case 'river':
              tr = 42;
              tg = 114;
              tb = 146;
              break;
            case 'wall':
              tr = 152;
              tg = 144;
              tb = 128;
              break;
            case 'mountain':
              tr = Math.round(122 + geo * 26);
              tg = Math.round(116 + geo * 22);
              tb = Math.round(104 + geo * 18);
              break;
            case 'capture_pad':
              tr = 172;
              tg = 162;
              tb = 142;
              break;
          }

          // State 2: Previously explored (outside active LOS) -> darker & desaturated
          if (!vis) {
            const lum = tr * 0.299 + tg * 0.587 + tb * 0.114;
            tr = Math.round((tr * 0.65 + lum * 0.35) * 0.54);
            tg = Math.round((tg * 0.65 + lum * 0.35) * 0.56);
            tb = Math.round((tb * 0.65 + lum * 0.35) * 0.60);
          }
        } else {
          // Unexplored shroud with subtle cloudy variation
          const fogV = Math.round(22 + geo * 10);
          tr = fogV;
          tg = fogV + 3;
          tb = fogV + 7;
        }

        for (let sy = 0; sy < scale; sy++) {
          const py = r * scale + sy;
          for (let sx = 0; sx < scale; sx++) {
            const px = c * scale + sx;
            const idx = (py * targetW + px) * 4;
            data[idx] = tr;
            data[idx + 1] = tg;
            data[idx + 2] = tb;
            data[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // 2. Explored Outpost Territory & Objective Crests (faction color or White-Gold if captured)
    for (const op of gameState.outposts) {
      const theme = resolveOutpostDisplayTheme(op);

      ctx.fillStyle = theme.territoryTint;
      for (const tile of op.territoryTiles) {
        if (!exploredSet.has(coordToKey(tile))) continue;
        ctx.fillRect(tile.c * scale, tile.r * scale, scale, scale);
      }

      if (!op.captured && !op.assaultActive) {
        ctx.fillStyle = 'rgba(235, 200, 112, 0.45)';
        for (const cmdTile of op.commandAreaTiles) {
          if (!exploredSet.has(coordToKey(cmdTile))) continue;
          ctx.fillRect(cmdTile.c * scale, cmdTile.r * scale, scale, scale);
        }
      }

      if (exploredSet.has(coordToKey(op.centerCoord))) {
        const cx = (op.centerCoord.c + 0.5) * scale;
        const cy = (op.centerCoord.r + 0.5) * scale;
        const rad = Math.max(4.4, scale * 1.5);

        ctx.fillStyle = theme.primary;
        ctx.strokeStyle = op.captured ? '#2b1e0a' : theme.light;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(cx, cy - rad);
        ctx.lineTo(cx + rad, cy);
        ctx.lineTo(cx, cy + rad);
        ctx.lineTo(cx - rad, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // 3. Allied Units ONLY (strictly NEVER draw enemy units, patrols, or enemy Kings)
    for (const unit of gameState.units) {
      if (unit.faction !== 'ally') continue;
      const ux = (unit.coord.c + 0.5) * scale;
      const uy = (unit.coord.r + 0.5) * scale;

      if (unit.type === 'k') {
        const rKing = Math.max(4.6, scale * 1.55);
        ctx.fillStyle = '#fff9e6';
        ctx.strokeStyle = '#d4a644';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ux, uy, rKing, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#2e9e64';
        ctx.beginPath();
        ctx.arc(ux, uy, Math.max(1.8, scale * 0.62), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#4be396';
        ctx.strokeStyle = '#0c2919';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ux, uy, Math.max(2.5, scale * 0.9), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 4. Synchronized Main Camera Viewport Rectangle
    const scrollEl = mapScrollRef.current;
    if (scrollEl) {
      const offsetLeft = boardGridRef.current?.offsetLeft ?? 0;
      const offsetTop = boardGridRef.current?.offsetTop ?? 0;
      const viewLeftTile = (scrollEl.scrollLeft - offsetLeft) / baseTileSize;
      const viewTopTile = (scrollEl.scrollTop - offsetTop) / baseTileSize;
      const viewWidthTiles = scrollEl.clientWidth / baseTileSize;
      const viewHeightTiles = scrollEl.clientHeight / baseTileSize;

      const rawVx = viewLeftTile * scale;
      const rawVy = viewTopTile * scale;
      const rawVr = (viewLeftTile + viewWidthTiles) * scale;
      const rawVb = (viewTopTile + viewHeightTiles) * scale;

      const vx = Math.max(0, Math.min(targetW - 3, rawVx));
      const vy = Math.max(0, Math.min(targetH - 3, rawVy));
      const vr = Math.min(targetW, Math.max(vx + 3, rawVr));
      const vb = Math.min(targetH, Math.max(vy + 3, rawVb));
      const vw = vr - vx;
      const vh = vb - vy;

      if (vw > 0 && vh > 0) {
        ctx.fillStyle = 'rgba(255, 245, 200, 0.14)';
        ctx.fillRect(vx, vy, vw, vh);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#f5d982';
        ctx.strokeRect(vx + 0.5, vy + 0.5, Math.max(2, vw - 1), Math.max(2, vh - 1));
      }
    }
  }, [
    collapsed,
    gameState,
    exploredSet,
    visibleSet,
    mapScrollRef,
    boardGridRef,
    baseTileSize,
  ]);

  const scheduleRedraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      drawMinimap();
    });
  }, [drawMinimap]);

  useEffect(() => {
    drawMinimap();
  }, [drawMinimap, sizeTier, zoomScale]);

  useEffect(() => {
    const scrollEl = mapScrollRef.current;
    if (!scrollEl || collapsed) return;

    const handleScroll = () => scheduleRedraw();
    scrollEl.addEventListener('scroll', handleScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => scheduleRedraw());
      ro.observe(scrollEl);
    }

    return () => {
      scrollEl.removeEventListener('scroll', handleScroll);
      ro?.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [mapScrollRef, collapsed, scheduleRedraw]);

  const panMainCameraToClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      const scrollEl = mapScrollRef.current;
      if (!canvas || !scrollEl) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));

      const targetC = nx * gameState.width;
      const targetR = ny * gameState.height;

      const offsetLeft = boardGridRef.current?.offsetLeft ?? 0;
      const offsetTop = boardGridRef.current?.offsetTop ?? 0;

      const rawLeft = offsetLeft + targetC * baseTileSize - scrollEl.clientWidth / 2;
      const rawTop = offsetTop + targetR * baseTileSize - scrollEl.clientHeight / 2;

      const maxLeft = Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth);
      const maxTop = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);

      scrollEl.scrollLeft = Math.min(maxLeft, Math.max(0, rawLeft));
      scrollEl.scrollTop = Math.min(maxTop, Math.max(0, rawTop));
      scheduleRedraw();
    },
    [mapScrollRef, boardGridRef, gameState.width, gameState.height, baseTileSize, scheduleRedraw]
  );

  const cycleSizeTier = () => {
    setSizeTier((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'));
  };

  if (collapsed) {
    return (
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className="absolute top-2 left-2 sm:top-3 sm:right-3 sm:left-auto z-25"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="min-h-[40px] px-2.5 rounded-lg border border-[#8c6b32]/80 bg-[#14171c]/92 backdrop-blur-md text-[#e2c074] hover:border-[#e2c074] shadow-[0_10px_24px_rgba(0,0,0,0.75)] inline-flex items-center gap-1.5 text-xs font-bold transition"
          aria-label="Mở bản đồ chiến thuật"
        >
          <MapIcon className="w-4 h-4 shrink-0" />
          <span>Bản Đồ ({gameState.width}×{gameState.height})</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onPointerCancel={(e) => e.stopPropagation()}
      className="absolute top-2 left-2 sm:top-3 sm:right-3 sm:left-auto z-25 rounded-xl border border-[#8c6b32]/85 bg-[#14171c]/94 backdrop-blur-md shadow-[0_16px_38px_rgba(0,0,0,0.85)] p-1.5 flex flex-col gap-1.5 select-none"
      aria-label="Bản đồ chiến thuật toàn cảnh"
    >
      {/* Compact Header Bar */}
      <div className="flex items-center justify-between gap-1.5 px-1">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#e2c074] truncate">
          <MapIcon className="w-3 h-3 shrink-0" />
          <span>Toàn Cảnh {gameState.width}×{gameState.height}</span>
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={cycleSizeTier}
            className="h-6 px-1.5 rounded border border-[#2f3643] bg-[#191d24] hover:border-[#c9a24d] text-[10px] font-semibold text-[#d8d1c3] inline-flex items-center gap-1 transition"
            title={`Đổi kích thước bản đồ nhỏ (hiện tại: ${SIZE_LABELS[sizeTier]})`}
            aria-label="Đổi kích thước bản đồ nhỏ"
          >
            {sizeTier === 'lg' ? (
              <Minimize2 className="w-3 h-3 text-[#c9a24d]" />
            ) : (
              <Maximize2 className="w-3 h-3 text-[#c9a24d]" />
            )}
            <span>{SIZE_LABELS[sizeTier]}</span>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="h-6 w-6 rounded border border-[#2f3643] bg-[#191d24] hover:border-[#c9a24d] flex items-center justify-center text-[#c9c3b6] transition"
            title="Thu gọn bản đồ nhỏ"
            aria-label="Thu gọn bản đồ nhỏ"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Full-Battlefield Interactive Minimap Canvas (100% map overview, zero enemy radar) */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          draggingRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore pointer capture issues
          }
          panMainCameraToClientPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (!draggingRef.current) return;
          panMainCameraToClientPoint(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          draggingRef.current = false;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          draggingRef.current = false;
        }}
        style={{
          width: displayWidthPx,
          height: displayHeightPx,
        }}
        className="rounded-md border border-[#5c4a2b] bg-[#181c20] cursor-crosshair touch-none block"
      />

      {/* Compact Strategic Legend (Allies, King, Objectives only — never enemy radar) */}
      <div className="flex items-center justify-between gap-1.5 px-0.5 text-[9px] text-[#c2bcb0]">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#4be396] inline-block" />
          Quân ta
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#fff9e6] border border-[#d4a644] inline-block" />
          Vua
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rotate-45 bg-[#e5be5c] inline-block" />
          Đồn
        </span>
      </div>
    </div>
  );
};
