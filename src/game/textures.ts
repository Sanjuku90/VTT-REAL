import * as THREE from 'three';

function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Fast seamless tileable hash noise for procedural PBR baking. */
function hash2i(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy, period, seed);
  const b = hash2i(ix + 1, iy, period, seed);
  const c = hash2i(ix, iy + 1, period, seed);
  const d = hash2i(ix + 1, iy + 1, period, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise(u * period, v * period, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/** Bake a seamless OpenGL tangent-space RGB normal map from a float heightfield [0..1]. */
function bakeNormalMap(
  heights: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) =>
    heights[(((y % size) + size) % size) * size + (((x % size) + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 3x3 Sobel filter for crisp baked micro-normal bevels
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function bakeGrayscaleTexture(
  values: Float32Array,
  size: number,
  anisotropy: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  groundBump: THREE.Texture;
  groundNormal: THREE.Texture;
  groundRoughness: THREE.Texture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.Texture;
  woodNormal: THREE.Texture;
  woodRoughness: THREE.Texture;
  barkAlbedo: THREE.CanvasTexture;
  barkNormal: THREE.Texture;
  rockBump: THREE.Texture;
  rockNormal: THREE.Texture;
  rockRoughness: THREE.Texture;
  waterNormal: THREE.Texture;
  fogWisp: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  finishBanner: THREE.CanvasTexture;
  checkpointBanner: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Baked terrain height, tangent-space normal & roughness maps (256x256 seamless fBM + gravel)
  const gSize = 256;
  const gHeight = new Float32Array(gSize * gSize);
  const gRough = new Float32Array(gSize * gSize);
  for (let y = 0; y < gSize; y++) {
    const v = y / gSize;
    for (let x = 0; x < gSize; x++) {
      const u = x / gSize;
      const macro = tileableFbm(u, v, 4, 4, 101);
      const micro = tileableValueNoise(u * 28, v * 28, 28, 177);
      const grit = tileableValueNoise(u * 56, v * 56, 56, 233);
      const h = macro * 0.58 + micro * 0.28 + grit * 0.14;
      gHeight[y * gSize + x] = h;
      // Packed dirt/stone slightly smoother on high compacted pebbles, rougher in loose crevices
      gRough[y * gSize + x] = Math.max(0.58, Math.min(0.98, 0.96 - macro * 0.18 + (1 - grit) * 0.08));
    }
  }
  const gRand = createSeededRand(101);
  for (let i = 0; i < 900; i++) {
    const px = Math.floor(gRand() * gSize);
    const py = Math.floor(gRand() * gSize);
    const rad = 1 + Math.floor(gRand() * 2.5);
    const bump = 0.18 + gRand() * 0.24;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy <= rad * rad) {
          const sx = ((px + dx) % gSize + gSize) % gSize;
          const sy = ((py + dy) % gSize + gSize) % gSize;
          const idx = sy * gSize + sx;
          gHeight[idx] = Math.min(1, gHeight[idx] + bump * (1 - Math.hypot(dx, dy) / (rad + 1)));
          gRough[idx] = Math.max(0.55, gRough[idx] - 0.14);
        }
      }
    }
  }
  const groundBump = bakeGrayscaleTexture(gHeight, gSize, aniso);
  groundBump.repeat.set(16, 72);
  const groundNormal = bakeNormalMap(gHeight, gSize, 2.2, aniso);
  groundNormal.repeat.set(16, 72);
  const groundRoughness = bakeGrayscaleTexture(gRough, gSize, aniso);
  groundRoughness.repeat.set(16, 72);

  // 2. Weathered alpine timber planks (albedo, height, baked normal, roughness + knots + nails + lichen)
  const wSize = 256;
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = wSize;
  woodCanvas.height = wSize;
  const wCtx = woodCanvas.getContext('2d')!;
  const wImg = wCtx.createImageData(wSize, wSize);
  const wHeight = new Float32Array(wSize * wSize);
  const wRough = new Float32Array(wSize * wSize);

  const plankCount = 8;
  const plankH = wSize / plankCount;
  const wRand = createSeededRand(202);
  const plankTones = Array.from({ length: plankCount }, () => ({
    shade: 132 + (wRand() - 0.5) * 34,
    moss: wRand() * 0.28,
    knotU: 0.15 + wRand() * 0.7,
    knotV: 0.25 + wRand() * 0.5,
  }));

  for (let y = 0; y < wSize; y++) {
    const pIdx = Math.min(plankCount - 1, Math.floor(y / plankH));
    const localY = (y % plankH) / plankH;
    const tone = plankTones[pIdx];
    const isGap = localY < 0.045 || localY > 0.955;
    const bevel = isGap ? 0.15 : Math.min(1, Math.min(localY - 0.045, 0.955 - localY) * 14);

    for (let x = 0; x < wSize; x++) {
      const u = x / wSize;
      const v = y / wSize;
      const ring = tileableFbm(u * 1.5, v * 8.0, 8, 3, 211 + pIdx * 13);
      const fine = tileableValueNoise(u * 18, v * 84, 84, 293 + pIdx * 7);
      const dk = Math.hypot((u - tone.knotU) * 1.6, localY - tone.knotV);
      const knot = Math.exp(-dk * dk * 95);
      const grain = Math.sin((localY + ring * 0.26 + knot * 0.55) * 28) * 0.5 + 0.5;

      let h = (0.35 + grain * 0.35 + fine * 0.18 - knot * 0.28) * bevel;
      let r = tone.shade + 26 + grain * 20 - knot * 36;
      let g = tone.shade - 6 + grain * 12 - knot * 30;
      let b = tone.shade - 38 + grain * 4 - knot * 22;
      let rough = 0.76 + (1 - grain) * 0.16 + knot * 0.06;

      // Subtle green moss weathering along plank seams
      const seamDist = Math.min(localY, 1 - localY);
      const mossMask = Math.max(0, 1 - seamDist * 7.5) * tone.moss * ring;
      if (mossMask > 0.02 && !isGap) {
        r = r * (1 - mossMask) + 64 * mossMask;
        g = g * (1 - mossMask) + 86 * mossMask;
        b = b * (1 - mossMask) + 48 * mossMask;
        rough = Math.min(0.96, rough + mossMask * 0.15);
      }

      if (isGap) {
        r = 34;
        g = 24;
        b = 17;
        h = 0.05;
        rough = 0.96;
      }

      // Iron bolt/nail heads near plank ends
      for (const nx of [0.06, 0.94]) {
        for (const ny of [0.24, 0.76]) {
          if (Math.hypot((u - nx) * wSize, (localY - ny) * plankH) < 2.2) {
            r = 58;
            g = 56;
            b = 54;
            h = 0.92;
            rough = 0.42;
          }
        }
      }

      const idx = y * wSize + x;
      wHeight[idx] = Math.max(0, Math.min(1, h));
      wRough[idx] = Math.max(0.35, Math.min(0.98, rough));
      const p4 = idx * 4;
      wImg.data[p4] = Math.max(0, Math.min(255, Math.round(r)));
      wImg.data[p4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      wImg.data[p4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      wImg.data[p4 + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);

  const woodAlbedo = new THREE.CanvasTexture(woodCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.anisotropy = aniso;

  const woodBump = bakeGrayscaleTexture(wHeight, wSize, aniso);
  const woodNormal = bakeNormalMap(wHeight, wSize, 2.8, aniso);
  const woodRoughness = bakeGrayscaleTexture(wRough, wSize, aniso);

  // 3. Dedicated furrowed spruce/pine bark (albedo + baked normal)
  const bSize = 128;
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = bSize;
  barkCanvas.height = bSize;
  const bCtx = barkCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(bSize, bSize);
  const bHeight = new Float32Array(bSize * bSize);
  for (let y = 0; y < bSize; y++) {
    const v = y / bSize;
    for (let x = 0; x < bSize; x++) {
      const u = x / bSize;
      const furrow = tileableFbm(u * 3.0, v * 0.8, 6, 4, 419);
      const ridge = Math.pow(Math.abs(Math.sin(u * Math.PI * 16 + furrow * 5.2)), 0.72);
      const h = ridge * 0.72 + furrow * 0.28;
      const idx = y * bSize + x;
      bHeight[idx] = h;
      const p4 = idx * 4;
      bImg.data[p4] = Math.round(52 + h * 58);
      bImg.data[p4 + 1] = Math.round(37 + h * 42);
      bImg.data[p4 + 2] = Math.round(25 + h * 26);
      bImg.data[p4 + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  const barkAlbedo = new THREE.CanvasTexture(barkCanvas);
  barkAlbedo.colorSpace = THREE.SRGBColorSpace;
  barkAlbedo.wrapS = THREE.RepeatWrapping;
  barkAlbedo.wrapT = THREE.RepeatWrapping;
  barkAlbedo.anisotropy = aniso;
  const barkNormal = bakeNormalMap(bHeight, bSize, 3.2, aniso);

  // 4. Stratified granite rock (height, baked normal & roughness)
  const rSize = 256;
  const rHeight = new Float32Array(rSize * rSize);
  const rRough = new Float32Array(rSize * rSize);
  for (let y = 0; y < rSize; y++) {
    const v = y / rSize;
    for (let x = 0; x < rSize; x++) {
      const u = x / rSize;
      const strata = tileableFbm(u, v * 2.2, 4, 4, 303);
      const crag = tileableFbm(u, v, 8, 3, 353);
      const crack = Math.abs(tileableValueNoise(u * 10, v * 10, 10, 389) - 0.5) * 2;
      const h = Math.max(0, Math.min(1, strata * 0.52 + crag * 0.36 + (crack < 0.08 ? -0.35 : crack * 0.12)));
      const idx = y * rSize + x;
      rHeight[idx] = h;
      rRough[idx] = Math.max(0.55, Math.min(0.98, 0.92 - h * 0.22 + (crack < 0.08 ? 0.1 : 0)));
    }
  }
  const rockBump = bakeGrayscaleTexture(rHeight, rSize, aniso);
  const rockNormal = bakeNormalMap(rHeight, rSize, 2.9, aniso);
  const rockRoughness = bakeGrayscaleTexture(rRough, rSize, aniso);

  // 5. Seamless alpine stream ripple normal map
  const waSize = 128;
  const waHeight = new Float32Array(waSize * waSize);
  for (let y = 0; y < waSize; y++) {
    const v = y / waSize;
    for (let x = 0; x < waSize; x++) {
      const u = x / waSize;
      const flowA = Math.sin((u * 6 + v * 2) * Math.PI * 2) * 0.25;
      const flowB = Math.cos((u * 3 - v * 5) * Math.PI * 2) * 0.22;
      const n = tileableFbm(u, v, 6, 3, 613);
      waHeight[y * waSize + x] = 0.5 + flowA * 0.35 + flowB * 0.35 + (n - 0.5) * 0.65;
    }
  }
  const waterNormal = bakeNormalMap(waHeight, waSize, 2.4, aniso);
  waterNormal.repeat.set(4, 2);

  // 6. Soft drifting valley fog wisp texture
  const fogCanvas = document.createElement('canvas');
  fogCanvas.width = 128;
  fogCanvas.height = 128;
  const fogCtx = fogCanvas.getContext('2d')!;
  const fg = fogCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  fg.addColorStop(0, 'rgba(235, 240, 244, 0.42)');
  fg.addColorStop(0.45, 'rgba(220, 228, 235, 0.22)');
  fg.addColorStop(1, 'rgba(220, 228, 235, 0)');
  fogCtx.fillStyle = fg;
  fogCtx.fillRect(0, 0, 128, 128);
  const fogWisp = new THREE.CanvasTexture(fogCanvas);
  fogWisp.colorSpace = THREE.SRGBColorSpace;

  // 7. Soft elliptical contact shadow disc matching bike wheelbase
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, 'rgba(10, 14, 11, 0.78)');
  grad.addColorStop(0.45, 'rgba(10, 14, 11, 0.42)');
  grad.addColorStop(0.75, 'rgba(10, 14, 11, 0.14)');
  grad.addColorStop(1, 'rgba(10, 14, 11, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shCanvas);
  shadowDisc.colorSpace = THREE.SRGBColorSpace;

  // 8. Finish banner texture (alpine checkered + cream/orange stripe)
  const finCanvas = document.createElement('canvas');
  finCanvas.width = 512;
  finCanvas.height = 128;
  const fCtx = finCanvas.getContext('2d')!;
  fCtx.fillStyle = '#18231E';
  fCtx.fillRect(0, 0, 512, 128);
  const sq = 32;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 16; col++) {
      if ((row + col) % 2 === 0 && (col < 3 || col > 12)) {
        fCtx.fillStyle = '#F6F1E7';
        fCtx.fillRect(col * sq, row * sq, sq, sq);
      }
    }
  }
  fCtx.fillStyle = '#E8632B';
  fCtx.fillRect(96, 12, 320, 104);
  fCtx.fillStyle = '#F6F1E7';
  fCtx.font = '800 62px "Barlow Condensed", sans-serif';
  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.fillText('ARRIVÉE', 256, 66);
  const finishBanner = new THREE.CanvasTexture(finCanvas);
  finishBanner.colorSpace = THREE.SRGBColorSpace;
  finishBanner.anisotropy = aniso;

  // 9. Checkpoint banner texture
  const cpCanvas = document.createElement('canvas');
  cpCanvas.width = 512;
  cpCanvas.height = 96;
  const cpCtx = cpCanvas.getContext('2d')!;
  cpCtx.fillStyle = '#F6F1E7';
  cpCtx.fillRect(0, 0, 512, 96);
  cpCtx.fillStyle = '#E8632B';
  cpCtx.fillRect(0, 0, 512, 16);
  cpCtx.fillRect(0, 80, 512, 16);
  cpCtx.fillStyle = '#1A2621';
  cpCtx.font = '700 40px "Barlow Condensed", sans-serif';
  cpCtx.textAlign = 'center';
  cpCtx.textBaseline = 'middle';
  cpCtx.fillText('PASSAGE  ·  CRÊTE', 256, 50);
  const checkpointBanner = new THREE.CanvasTexture(cpCanvas);
  checkpointBanner.colorSpace = THREE.SRGBColorSpace;
  checkpointBanner.anisotropy = aniso;

  return {
    groundBump,
    groundNormal,
    groundRoughness,
    woodAlbedo,
    woodBump,
    woodNormal,
    woodRoughness,
    barkAlbedo,
    barkNormal,
    rockBump,
    rockNormal,
    rockRoughness,
    waterNormal,
    fogWisp,
    shadowDisc,
    finishBanner,
    checkpointBanner,
    dispose() {
      groundBump.dispose();
      groundNormal.dispose();
      groundRoughness.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      woodNormal.dispose();
      woodRoughness.dispose();
      barkAlbedo.dispose();
      barkNormal.dispose();
      rockBump.dispose();
      rockNormal.dispose();
      rockRoughness.dispose();
      waterNormal.dispose();
      fogWisp.dispose();
      shadowDisc.dispose();
      finishBanner.dispose();
      checkpointBanner.dispose();
    },
  };
}
