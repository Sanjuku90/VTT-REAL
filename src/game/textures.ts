import * as THREE from 'three';

function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface ProceduralTextureSet {
  groundBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  finishBanner: THREE.CanvasTexture;
  checkpointBanner: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Subtle tileable earth/gravel bump map for terrain
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 256;
  groundCanvas.height = 256;
  const gCtx = groundCanvas.getContext('2d')!;
  gCtx.fillStyle = '#808080';
  gCtx.fillRect(0, 0, 256, 256);
  const gRand = createSeededRand(101);
  for (let i = 0; i < 1600; i++) {
    const x = gRand() * 256;
    const y = gRand() * 256;
    const r = 1 + gRand() * 4;
    const v = Math.floor(95 + gRand() * 75);
    gCtx.fillStyle = `rgb(${v},${v},${v})`;
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  const groundBump = new THREE.CanvasTexture(groundCanvas);
  groundBump.wrapS = THREE.RepeatWrapping;
  groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(20, 90);
  groundBump.anisotropy = aniso;

  // 2. Weathered timber planks (bridges, ramps, arches)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wCtx = woodCanvas.getContext('2d')!;
  const woodBumpCanvas = document.createElement('canvas');
  woodBumpCanvas.width = 256;
  woodBumpCanvas.height = 256;
  const wbCtx = woodBumpCanvas.getContext('2d')!;

  const plankCount = 8;
  const plankH = 256 / plankCount;
  const wRand = createSeededRand(202);
  for (let p = 0; p < plankCount; p++) {
    const y = p * plankH;
    const shade = 128 + Math.floor((wRand() - 0.5) * 38);
    const r = Math.min(255, shade + 24);
    const g = Math.min(255, shade - 8);
    const b = Math.min(255, shade - 42);
    wCtx.fillStyle = `rgb(${r},${g},${b})`;
    wCtx.fillRect(0, y, 256, plankH - 2);
    wCtx.fillStyle = '#3B281B';
    wCtx.fillRect(0, y + plankH - 2, 256, 2);

    wbCtx.fillStyle = '#9A9A9A';
    wbCtx.fillRect(0, y, 256, plankH - 2);
    wbCtx.fillStyle = '#242424';
    wbCtx.fillRect(0, y + plankH - 2, 256, 2);

    // Subtle grain streaks
    for (let s = 0; s < 14; s++) {
      const sy = y + wRand() * (plankH - 4);
      wCtx.fillStyle = `rgba(60,38,22,${0.12 + wRand() * 0.14})`;
      wCtx.fillRect(0, sy, 256, 1 + wRand() * 1.5);
      wbCtx.fillStyle = `rgba(70,70,70,${0.25})`;
      wbCtx.fillRect(0, sy, 256, 1);
    }
  }
  const woodAlbedo = new THREE.CanvasTexture(woodCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.anisotropy = aniso;

  const woodBump = new THREE.CanvasTexture(woodBumpCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.anisotropy = aniso;

  // 3. Granite rock micro-relief bump
  const rockCanvas = document.createElement('canvas');
  rockCanvas.width = 256;
  rockCanvas.height = 256;
  const rCtx = rockCanvas.getContext('2d')!;
  rCtx.fillStyle = '#7E7E7E';
  rCtx.fillRect(0, 0, 256, 256);
  const rRand = createSeededRand(303);
  for (let i = 0; i < 240; i++) {
    const x = rRand() * 256;
    const y = rRand() * 256;
    const w = 10 + rRand() * 34;
    const h = 6 + rRand() * 24;
    const v = Math.floor(75 + rRand() * 110);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    rCtx.fillRect(x, y, w, h);
  }
  const rockBump = new THREE.CanvasTexture(rockCanvas);
  rockBump.wrapS = THREE.RepeatWrapping;
  rockBump.wrapT = THREE.RepeatWrapping;
  rockBump.anisotropy = aniso;

  // 4. Soft radial contact shadow disc
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 16, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 16, 12, 0.34)');
  grad.addColorStop(1, 'rgba(12, 16, 12, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shCanvas);
  shadowDisc.colorSpace = THREE.SRGBColorSpace;

  // 5. Finish banner texture (alpine checkered + cream/orange stripe)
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

  // 6. Checkpoint banner texture
  const cpCanvas = document.createElement('canvas');
  cpCanvas.width = 512;
  cpCanvas.height = 96;
  const cpCtx = cpCanvas.getContext('2d')!;
  cpCtx.fillStyle = '#F6F1E7';
  cpCtx.fillRect(0, 0, 512, 96);
  cpCtx.fillStyle = '#E8632B';
  cpCtx.fillRect(0, 0, 512, 16);
  cpCtx.fillRect(0, 80, 512, 16);
  // Chevron directional arrows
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
    woodAlbedo,
    woodBump,
    rockBump,
    shadowDisc,
    finishBanner,
    checkpointBanner,
    dispose() {
      groundBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      rockBump.dispose();
      shadowDisc.dispose();
      finishBanner.dispose();
      checkpointBanner.dispose();
    },
  };
}
