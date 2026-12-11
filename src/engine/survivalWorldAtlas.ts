/**
 * Procedural Age-of-Empires-inspired Ground Texture & 2.5D Prop Sprite Atlas
 *
 * Generates seamlessly tileable 256x256 terrain textures (toroidally periodic value noise)
 * and pre-rendered multi-variant 2.5D trees, bushes, rocks, and props once per session.
 */

export interface SurvivalWorldAtlas {
  grassCanvas: HTMLCanvasElement;
  meadowGoldCanvas: HTMLCanvasElement;
  forestFloorCanvas: HTMLCanvasElement;
  roadCanvas: HTMLCanvasElement;
  waterCanvas: HTMLCanvasElement;
  courtyardCanvas: HTMLCanvasElement;
  fogCloudCanvas: HTMLCanvasElement;
  treeSprites: HTMLCanvasElement[];
  bushSprites: HTMLCanvasElement[];
  rockSprites: HTMLCanvasElement[];
  propSprites: HTMLCanvasElement[];
}

let cachedAtlas: SurvivalWorldAtlas | null = null;

export function hash2d(r: number, c: number, salt = 0): number {
  let h =
    Math.imul(r + 374761393, 668265263) ^
    Math.imul(c + 1274126177, 2246822519) ^
    salt;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2d(x: number, y: number, salt = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2d(iy, ix, salt);
  const b = hash2d(iy, ix + 1, salt);
  const c = hash2d(iy + 1, ix, salt);
  const d = hash2d(iy + 1, ix + 1, salt);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2d(x: number, y: number, salt = 0): number {
  return (
    valueNoise2d(x * 0.28, y * 0.28, salt) * 0.62 +
    valueNoise2d(x * 0.68, y * 0.68, salt + 19) * 0.28 +
    valueNoise2d(x * 1.45, y * 1.45, salt + 53) * 0.1
  );
}

function wrapMod(n: number, period: number): number {
  const m = n % period;
  return m < 0 ? m + period : m;
}

function periodicNoise(
  x: number,
  y: number,
  period: number,
  salt: number
): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = wrapMod(ix, period);
  const x1 = wrapMod(ix + 1, period);
  const y0 = wrapMod(iy, period);
  const y1 = wrapMod(iy + 1, period);

  const a = hash2d(y0, x0, salt);
  const b = hash2d(y0, x1, salt);
  const c = hash2d(y1, x0, salt);
  const d = hash2d(y1, x1, salt);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm(px: number, py: number, size: number, salt: number): number {
  const u = px / size;
  const v = py / size;
  return (
    periodicNoise(u * 6, v * 6, 6, salt) * 0.45 +
    periodicNoise(u * 14, v * 14, 14, salt + 31) * 0.3 +
    periodicNoise(u * 32, v * 32, 32, salt + 79) * 0.17 +
    periodicNoise(u * 64, v * 64, 64, salt + 137) * 0.08
  );
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function buildSeamlessGroundTexture(
  size: number,
  salt: number,
  pixelFn: (
    x: number,
    y: number,
    fbm: number,
    fine: number,
    ridge: number
  ) => [number, number, number]
): HTMLCanvasElement {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = periodicFbm(x, y, size, salt);
      const fine = periodicNoise((x / size) * 48, (y / size) * 48, 48, salt + 211);
      const ridge = Math.abs(periodicNoise((x / size) * 16, (y / size) * 16, 16, salt + 331) - 0.5) * 2;
      const [r, g, b] = pixelFn(x, y, f, fine, ridge);
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function buildGrassTexture(): HTMLCanvasElement {
  const canvas = buildSeamlessGroundTexture(256, 101, (_x, _y, f, fine, ridge) => {
    // Rich sunlit Age-of-Empires Mediterranean meadow spectrum
    const dryMix = Math.max(0, (f - 0.56) * 2.1);
    const coolMix = Math.max(0, (0.44 - f) * 1.9);
    const r = 98 + f * 36 + dryMix * 24 - coolMix * 16 + (fine - 0.5) * 22 - ridge * 6;
    const g = 132 + f * 30 + dryMix * 8 - coolMix * 18 + (fine - 0.5) * 20;
    const b = 55 + f * 14 + dryMix * 10 - coolMix * 10 + (fine - 0.5) * 12;
    return [r, g, b];
  });

  // Add fine wrapped grass tufts & tiny meadow clover/straw strokes across seam boundaries
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.lineCap = 'round';
    for (let i = 0; i < 180; i++) {
      const bx = hash2d(i, 1, 701) * 256;
      const by = hash2d(i, 2, 701) * 256;
      const dark = i % 3 !== 0;
      const len = 3 + hash2d(i, 3, 701) * 4.5;
      ctx.strokeStyle = dark ? 'rgba(64, 92, 34, 0.42)' : 'rgba(162, 186, 88, 0.36)';
      ctx.lineWidth = 1.15;

      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          const px = bx + ox;
          const py = by + oy;
          if (px < -12 || px > 268 || py < -12 || py > 268) continue;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 1.5, py - len);
          ctx.moveTo(px + 2, py + 0.5);
          ctx.lineTo(px + 3.2, py - len * 0.88);
          ctx.stroke();
        }
      }
    }
  }
  return canvas;
}

function buildMeadowGoldTexture(): HTMLCanvasElement {
  return buildSeamlessGroundTexture(256, 203, (_x, _y, f, fine) => {
    const r = 128 + f * 34 + (fine - 0.5) * 20;
    const g = 144 + f * 26 + (fine - 0.5) * 18;
    const b = 62 + f * 18 + (fine - 0.5) * 12;
    return [r, g, b];
  });
}

function buildForestFloorTexture(): HTMLCanvasElement {
  const canvas = buildSeamlessGroundTexture(256, 307, (_x, _y, f, fine, ridge) => {
    const leafSpot = fine > 0.72 ? 1 : 0;
    const r = 58 + f * 30 + leafSpot * 18 + (fine - 0.5) * 18 - ridge * 8;
    const g = 74 + f * 28 + leafSpot * 6 + (fine - 0.5) * 16 - ridge * 6;
    const b = 36 + f * 14 + (fine - 0.5) * 10;
    return [r, g, b];
  });

  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Fallen autumn leaves, moss flecks & pine needles wrapped across edges
    for (let i = 0; i < 160; i++) {
      const bx = hash2d(i, 4, 809) * 256;
      const by = hash2d(i, 5, 809) * 256;
      const kind = i % 4;
      ctx.fillStyle =
        kind === 0
          ? 'rgba(136, 98, 46, 0.42)'
          : kind === 1
          ? 'rgba(72, 102, 42, 0.38)'
          : 'rgba(42, 54, 24, 0.45)';
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          const px = bx + ox;
          const py = by + oy;
          if (px < -10 || px > 266 || py < -10 || py > 266) continue;
          ctx.beginPath();
          ctx.ellipse(px, py, 2.5, 1.3, hash2d(i, 6, 809) * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  return canvas;
}

function buildRoadTexture(): HTMLCanvasElement {
  const canvas = buildSeamlessGroundTexture(256, 409, (_x, _y, f, fine, ridge) => {
    const pebble = fine > 0.84 ? -18 : fine < 0.14 ? 14 : 0;
    const r = 166 + f * 32 + (fine - 0.5) * 22 + pebble - ridge * 9;
    const g = 138 + f * 26 + (fine - 0.5) * 19 + pebble - ridge * 8;
    const b = 90 + f * 20 + (fine - 0.5) * 15 + pebble * 0.7 - ridge * 6;
    return [r, g, b];
  });

  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let i = 0; i < 110; i++) {
      const bx = hash2d(i, 7, 911) * 256;
      const by = hash2d(i, 8, 911) * 256;
      const sz = 1.1 + hash2d(i, 9, 911) * 1.8;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(104, 82, 52, 0.36)' : 'rgba(222, 198, 150, 0.32)';
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          const px = bx + ox;
          const py = by + oy;
          if (px < -8 || px > 264 || py < -8 || py > 264) continue;
          ctx.beginPath();
          ctx.arc(px, py, sz, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  return canvas;
}

function buildWaterTexture(): HTMLCanvasElement {
  return buildSeamlessGroundTexture(256, 503, (x, y, f, fine, ridge) => {
    const caustic = Math.max(0, 1 - ridge * 2.2);
    const wave = Math.sin((x + y * 0.45) * 0.14 + f * 6.0) * 0.5 + 0.5;
    const r = 28 + f * 20 + caustic * 16 + wave * 6 + (fine - 0.5) * 6;
    const g = 96 + f * 30 + caustic * 24 + wave * 12 + (fine - 0.5) * 8;
    const b = 128 + f * 28 + caustic * 22 + wave * 14 + (fine - 0.5) * 8;
    return [r, g, b];
  });
}

function buildCourtyardTexture(): HTMLCanvasElement {
  const canvas = buildSeamlessGroundTexture(256, 613, (_x, _y, f, fine) => {
    const r = 132 + f * 24 + (fine - 0.5) * 18;
    const g = 122 + f * 22 + (fine - 0.5) * 16;
    const b = 98 + f * 18 + (fine - 0.5) * 14;
    return [r, g, b];
  });

  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Subtle worn cobble joints
    ctx.strokeStyle = 'rgba(74, 66, 52, 0.24)';
    ctx.lineWidth = 1;
    for (let row = 0; row < 8; row++) {
      const py = row * 32;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(256, py);
      ctx.stroke();
      const offset = (row % 2) * 16;
      for (let col = 0; col < 8; col++) {
        const px = (col * 32 + offset) % 256;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py + 32);
        ctx.stroke();
      }
    }
  }
  return canvas;
}

function buildFogCloudTexture(): HTMLCanvasElement {
  return buildSeamlessGroundTexture(256, 719, (_x, _y, f, fine) => {
    // Rich dark slate-charcoal cloud texture (never stark flat #000000)
    const cloud = f * 0.78 + fine * 0.22;
    const r = 20 + cloud * 18;
    const g = 24 + cloud * 19;
    const b = 29 + cloud * 21;
    return [r, g, b];
  });
}

function drawOrganicFoliageCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  lobes: number,
  fill: string
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  const steps = lobes * 3;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const n =
      0.86 +
      0.19 * Math.sin(a * lobes + seed * 6.28) +
      0.11 * Math.cos(a * (lobes + 2) - seed * 4.1);
    const px = cx + Math.cos(a) * rx * n;
    const py = cy + Math.sin(a) * ry * n;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function buildTreeSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // Variant 0 & 1: Broad Age-of-Empires Medieval Oak Trees
  for (let v = 0; v < 2; v++) {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    if (ctx) {
      const seed = v === 0 ? 0.31 : 0.74;
      // Ground cast shadow (southeast)
      ctx.fillStyle = 'rgba(18, 28, 12, 0.36)';
      ctx.beginPath();
      ctx.ellipse(76, 102, 34, 18, 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Gnarled oak trunk + roots
      ctx.fillStyle = '#4e351e';
      ctx.beginPath();
      ctx.moveTo(57, 72);
      ctx.lineTo(71, 72);
      ctx.lineTo(75, 102);
      ctx.lineTo(67, 106);
      ctx.lineTo(62, 102);
      ctx.lineTo(54, 105);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#6b4b2c';
      ctx.fillRect(58, 74, 5, 28);

      // Deep shaded under-canopy
      drawOrganicFoliageCluster(ctx, 64, 58, 38, 30, seed, 7, '#264519');
      drawOrganicFoliageCluster(ctx, 44, 58, 22, 19, seed + 0.2, 6, '#2d501d');
      drawOrganicFoliageCluster(ctx, 82, 60, 21, 18, seed + 0.4, 6, '#244017');

      // Mid olive-green leafy masses
      drawOrganicFoliageCluster(ctx, 62, 48, 34, 27, seed + 0.6, 8, '#467428');
      drawOrganicFoliageCluster(ctx, 44, 50, 20, 17, seed + 0.8, 6, '#50812f');
      drawOrganicFoliageCluster(ctx, 78, 52, 19, 16, seed + 1.1, 6, '#3f6a24');

      // Sunlit upper-left canopy crown highlights
      drawOrganicFoliageCluster(ctx, 54, 38, 22, 17, seed + 1.4, 7, '#6f9f3e');
      drawOrganicFoliageCluster(ctx, 68, 36, 15, 12, seed + 1.7, 6, '#84b54d');
      drawOrganicFoliageCluster(ctx, 48, 32, 10, 8, seed + 2.0, 5, '#96c45a');
    }
    sprites.push(c);
  }

  // Variant 2 & 3: Tall Tiered Alpine / Cypress Pines
  for (let v = 0; v < 2; v++) {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    if (ctx) {
      const tilt = v === 0 ? -2 : 2;
      ctx.fillStyle = 'rgba(16, 26, 12, 0.35)';
      ctx.beginPath();
      ctx.ellipse(72, 106, 24, 13, 0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#472f1b';
      ctx.fillRect(60, 84, 8, 24);

      const tiers = [
        { y: 78, rx: 28, ry: 17, dark: '#1c3818', mid: '#2d5524', lit: '#497a37' },
        { y: 60, rx: 24, ry: 16, dark: '#1e3c1a', mid: '#336028', lit: '#53883e' },
        { y: 42, rx: 19, ry: 15, dark: '#21421c', mid: '#3b6d2e', lit: '#609648' },
        { y: 26, rx: 12, ry: 13, dark: '#264b20', mid: '#477d37', lit: '#72a854' },
      ];
      for (let t = 0; t < tiers.length; t++) {
        const tier = tiers[t];
        drawOrganicFoliageCluster(ctx, 64 + tilt * 0.5, tier.y + 3, tier.rx, tier.ry, 0.2 + t * 0.4 + v * 0.3, 6, tier.dark);
        drawOrganicFoliageCluster(ctx, 62 + tilt * 0.3, tier.y, tier.rx * 0.88, tier.ry * 0.86, 0.5 + t * 0.4, 6, tier.mid);
        drawOrganicFoliageCluster(ctx, 57 + tilt * 0.2, tier.y - 3, tier.rx * 0.54, tier.ry * 0.55, 0.9 + t * 0.3, 5, tier.lit);
      }
    }
    sprites.push(c);
  }

  // Variant 4: Sunlit Silver-Olive Orchard Tree
  {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(18, 28, 12, 0.34)';
      ctx.beginPath();
      ctx.ellipse(74, 102, 28, 15, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#63533d';
      ctx.beginPath();
      ctx.moveTo(58, 70);
      ctx.lineTo(70, 70);
      ctx.lineTo(72, 103);
      ctx.lineTo(56, 103);
      ctx.closePath();
      ctx.fill();

      drawOrganicFoliageCluster(ctx, 64, 54, 31, 24, 0.44, 7, '#3b5926');
      drawOrganicFoliageCluster(ctx, 59, 46, 27, 21, 0.88, 7, '#64873e');
      drawOrganicFoliageCluster(ctx, 52, 37, 17, 13, 1.32, 6, '#8fb059');
      drawOrganicFoliageCluster(ctx, 73, 44, 13, 11, 1.65, 5, '#7c9f4c');
    }
    sprites.push(c);
  }

  // Variant 5: Warm Russet-Amber Frontier Oak
  {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(20, 24, 12, 0.35)';
      ctx.beginPath();
      ctx.ellipse(74, 103, 30, 16, 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4a321c';
      ctx.fillRect(58, 70, 12, 34);

      drawOrganicFoliageCluster(ctx, 64, 54, 33, 26, 0.55, 7, '#4c461a');
      drawOrganicFoliageCluster(ctx, 61, 46, 28, 22, 1.05, 8, '#7c6e26');
      drawOrganicFoliageCluster(ctx, 53, 37, 18, 14, 1.55, 6, '#a68d34');
      drawOrganicFoliageCluster(ctx, 72, 43, 12, 10, 1.85, 5, '#8c8332');
    }
    sprites.push(c);
  }

  return sprites;
}

function buildBushSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];
  for (let v = 0; v < 4; v++) {
    const c = makeCanvas(96, 96);
    const ctx = c.getContext('2d');
    if (ctx) {
      const seed = 0.21 + v * 0.43;
      ctx.fillStyle = 'rgba(14, 24, 10, 0.36)';
      ctx.beginPath();
      ctx.ellipse(52, 62, 28, 15, 0.12, 0, Math.PI * 2);
      ctx.fill();

      drawOrganicFoliageCluster(ctx, 48, 52, 27, 20, seed, 6, '#1f421a');
      drawOrganicFoliageCluster(ctx, 36, 53, 15, 13, seed + 0.3, 5, '#275020');
      drawOrganicFoliageCluster(ctx, 60, 54, 15, 12, seed + 0.7, 5, '#234a1c');
      drawOrganicFoliageCluster(ctx, 46, 45, 22, 16, seed + 1.1, 6, '#396e2b');
      drawOrganicFoliageCluster(ctx, 41, 39, 13, 10, seed + 1.5, 5, '#59943e');

      // Subtle wild berry / blossom dots
      ctx.fillStyle = v % 2 === 0 ? '#c94c4c' : '#e6c660';
      for (let b = 0; b < 4; b++) {
        const bx = 34 + hash2d(v, b, 55) * 28;
        const by = 38 + hash2d(b, v, 77) * 18;
        ctx.beginPath();
        ctx.arc(bx, by, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    sprites.push(c);
  }
  return sprites;
}

function buildRockSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];
  for (let v = 0; v < 4; v++) {
    const c = makeCanvas(96, 96);
    const ctx = c.getContext('2d');
    if (ctx) {
      const shift = (v - 1.5) * 3;
      // Ground shadow
      ctx.fillStyle = 'rgba(16, 20, 14, 0.38)';
      ctx.beginPath();
      ctx.ellipse(54, 68, 29, 14, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Main boulder shaded face
      ctx.fillStyle = '#5c584e';
      ctx.beginPath();
      ctx.moveTo(20, 64);
      ctx.lineTo(34 + shift, 28);
      ctx.lineTo(54 + shift, 22);
      ctx.lineTo(76, 46);
      ctx.lineTo(78, 66);
      ctx.lineTo(44, 72);
      ctx.closePath();
      ctx.fill();

      // Sunlit northwest rock facet
      ctx.fillStyle = '#928c7e';
      ctx.beginPath();
      ctx.moveTo(20, 64);
      ctx.lineTo(34 + shift, 28);
      ctx.lineTo(54 + shift, 22);
      ctx.lineTo(52, 54);
      ctx.lineTo(44, 72);
      ctx.closePath();
      ctx.fill();

      // Top ridge highlight
      ctx.fillStyle = '#b4aea0';
      ctx.beginPath();
      ctx.moveTo(34 + shift, 28);
      ctx.lineTo(54 + shift, 22);
      ctx.lineTo(60, 34);
      ctx.lineTo(42, 42);
      ctx.closePath();
      ctx.fill();

      // Moss patch at base
      ctx.fillStyle = 'rgba(72, 102, 42, 0.55)';
      ctx.beginPath();
      ctx.ellipse(30, 64, 9, 4.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    sprites.push(c);
  }
  return sprites;
}

function buildPropSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // Prop 0: Supply Barrel & Wooden Crate cluster
  {
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(12, 14, 10, 0.42)';
      ctx.beginPath();
      ctx.ellipse(34, 46, 18, 9, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Crate
      ctx.fillStyle = '#75532f';
      ctx.fillRect(16, 26, 20, 18);
      ctx.fillStyle = '#966d40';
      ctx.fillRect(16, 20, 20, 8);
      ctx.strokeStyle = '#3d2814';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 20, 20, 24);
      ctx.beginPath();
      ctx.moveTo(16, 28);
      ctx.lineTo(36, 44);
      ctx.stroke();

      // Barrel
      ctx.fillStyle = '#855c34';
      ctx.beginPath();
      ctx.ellipse(42, 38, 8, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3b2814';
      ctx.stroke();
      ctx.fillStyle = '#a87d4b';
      ctx.beginPath();
      ctx.ellipse(42, 30, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    sprites.push(c);
  }

  // Prop 1: Archery Target / Banner Rack
  {
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(12, 14, 10, 0.38)';
      ctx.beginPath();
      ctx.ellipse(34, 48, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#4f371e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(24, 48);
      ctx.lineTo(32, 26);
      ctx.lineTo(40, 48);
      ctx.stroke();

      ctx.fillStyle = '#d6c396';
      ctx.beginPath();
      ctx.arc(32, 30, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b33838';
      ctx.beginPath();
      ctx.arc(32, 30, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2d68a';
      ctx.beginPath();
      ctx.arc(32, 30, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    sprites.push(c);
  }

  return sprites;
}

export function getSurvivalWorldAtlas(): SurvivalWorldAtlas | null {
  if (typeof document === 'undefined') return null;
  if (cachedAtlas) return cachedAtlas;

  cachedAtlas = {
    grassCanvas: buildGrassTexture(),
    meadowGoldCanvas: buildMeadowGoldTexture(),
    forestFloorCanvas: buildForestFloorTexture(),
    roadCanvas: buildRoadTexture(),
    waterCanvas: buildWaterTexture(),
    courtyardCanvas: buildCourtyardTexture(),
    fogCloudCanvas: buildFogCloudTexture(),
    treeSprites: buildTreeSprites(),
    bushSprites: buildBushSprites(),
    rockSprites: buildRockSprites(),
    propSprites: buildPropSprites(),
  };

  return cachedAtlas;
}
