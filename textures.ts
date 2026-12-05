import * as THREE from 'three';
import { BusModel } from '../types/game';

export interface TextureBundle {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.DataTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltWet: THREE.CanvasTexture;
  asphaltWetRoughness: THREE.CanvasTexture;
  cityAsphalt: THREE.CanvasTexture;
  villageAsphalt: THREE.CanvasTexture;
  narrowAsphalt: THREE.CanvasTexture;
  brickRuralRoad: THREE.CanvasTexture;
  concreteRuralRoad: THREE.CanvasTexture;
  damagedAsphalt: THREE.CanvasTexture;
  coastalRoad: THREE.CanvasTexture;
  haorRoad: THREE.CanvasTexture;
  crossRoadAsphalt: THREE.CanvasTexture;
  terrain: THREE.CanvasTexture;
  terrainNormal: THREE.DataTexture;
  riceField: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  waterNormal: THREE.DataTexture;
  contactShadow: THREE.CanvasTexture;
  bridgeDeck: THREE.CanvasTexture;
  tunnelWall: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  buildingNormal: THREE.DataTexture;
  villageWall: THREE.CanvasTexture;
  roofTiles: THREE.CanvasTexture;
  industrialFacade: THREE.CanvasTexture;
  containerTex: THREE.CanvasTexture;
  rockCliff: THREE.CanvasTexture;
  marketAwning: THREE.CanvasTexture;
  shopSign: THREE.CanvasTexture;
  petrolSign: THREE.CanvasTexture;
  tollSign: THREE.CanvasTexture;
  highwaySign: THREE.CanvasTexture;
  weighStationSign: THREE.CanvasTexture;
  hotelSign: THREE.CanvasTexture;
  ferryGhatSign: THREE.CanvasTexture;
  dashboardGauge: THREE.CanvasTexture;
  skyClouds: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  tireTreadNormal: THREE.DataTexture;
  tireSidewall: THREE.CanvasTexture;
  coachBodyNormal: THREE.DataTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random helper so procedural textures never flicker and look crisp */
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Generate a tileable Tangent-Space Normal Map from procedural height noise */
function createNormalDataTexture(
  size: number,
  strength: number,
  pattern: 'asphalt' | 'terrain' | 'water' | 'brick',
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = 0.5;
      if (pattern === 'asphalt') {
        const fine = hash2d(x, y) * 0.65;
        const grain = Math.sin(x * 0.85 + y * 1.15) * 0.18 + Math.cos(x * 0.31 - y * 0.43) * 0.12;
        h = 0.3 + (fine + grain) * 0.45;
      } else if (pattern === 'terrain') {
        h =
          0.5 +
          0.25 * Math.sin((x / size) * Math.PI * 12) * Math.cos((y / size) * Math.PI * 10) +
          0.25 * hash2d(x, y);
      } else if (pattern === 'water') {
        h =
          0.5 +
          0.28 * Math.sin((x / size) * Math.PI * 10 + Math.cos((y / size) * Math.PI * 8)) +
          0.22 * Math.sin((y / size) * Math.PI * 16);
      } else if (pattern === 'brick') {
        const mortarY = y % 16 < 2;
        const offset = Math.floor(y / 16) % 2 === 0 ? 0 : 16;
        const mortarX = (x + offset) % 32 < 2;
        h = mortarX || mortarY ? 0.14 : 0.72 + hash2d(x, y) * 0.14;
      }
      height[y * size + x] = h;
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;

      const dX = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dY = (height[yp * size + x] - height[ym * size + x]) * strength;
      const len = Math.sqrt(dX * dX + dY * dY + 1);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dX / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dY / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createWorldTextures(maxAniso: number): TextureBundle {
  // 1. Ultra-Crisp 2048x2048 6-Lane Divided Highway Asphalt with Paved Shoulders, Double Yellow Center & Cat's-Eye Studs
  const [asphC, asphCtx] = makeCanvas(2048, 2048);
  asphCtx.fillStyle = '#191d23';
  asphCtx.fillRect(0, 0, 2048, 2048);

  // Subtle darker paved emergency shoulders along both outer edges
  asphCtx.fillStyle = '#202630';
  asphCtx.fillRect(0, 0, 140, 2048);
  asphCtx.fillRect(1908, 0, 140, 2048);

  // Fine multi-scale mineral aggregate
  for (let i = 0; i < 42000; i++) {
    const x = hash2d(i, 1) * 2048;
    const y = hash2d(i, 2) * 2048;
    const v = 24 + Math.floor(hash2d(i, 3) * 34);
    asphCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    asphCtx.fillRect(x, y, 2 + (i % 2), 2 + ((i + 1) % 2));
  }
  // Subtle polished tire wear tracks across all 6 lanes
  for (const wx of [275, 560, 845, 1205, 1490, 1775]) {
    const tGrad = asphCtx.createLinearGradient(wx - 48, 0, wx + 48, 0);
    tGrad.addColorStop(0, 'rgba(10,12,16,0)');
    tGrad.addColorStop(0.5, 'rgba(10,12,16,0.34)');
    tGrad.addColorStop(1, 'rgba(10,12,16,0)');
    asphCtx.fillStyle = tGrad;
    asphCtx.fillRect(wx - 48, 0, 96, 2048);
  }
  // Crisp outer shoulder lines + rumble strips
  asphCtx.fillStyle = '#f8fafc';
  asphCtx.fillRect(132, 0, 18, 2048);
  asphCtx.fillRect(1898, 0, 18, 2048);
  asphCtx.fillStyle = 'rgba(15, 23, 42, 0.52)';
  for (let y = 0; y < 2048; y += 32) {
    asphCtx.fillRect(96, y, 22, 12);
    asphCtx.fillRect(1930, y, 22, 12);
  }

  // Bold Double Yellow Center Dividing Lines
  asphCtx.fillStyle = '#f59e0b';
  asphCtx.fillRect(996, 0, 18, 2048);
  asphCtx.fillRect(1034, 0, 18, 2048);
  for (let y = 64; y < 2048; y += 256) {
    asphCtx.fillStyle = '#fde047';
    asphCtx.fillRect(1018, y, 12, 14);
  }

  // Crisp White Dashed Multi-Lane Dividers (3 lanes left + 3 lanes right)
  asphCtx.fillStyle = '#f8fafc';
  for (let y = 36; y < 2048; y += 256) {
    asphCtx.fillRect(418, y, 18, 132);
    asphCtx.fillRect(706, y, 18, 132);
    asphCtx.fillRect(1324, y, 18, 132);
    asphCtx.fillRect(1612, y, 18, 132);
  }
  const asphalt = finalizeTexture(asphC, maxAniso, 1, 1, true);
  const asphaltNormal = createNormalDataTexture(512, 1.6, 'asphalt', 4, 4);

  // Subtle asphalt roughness variation (linear)
  const [arC, arCtx] = makeCanvas(512, 512);
  arCtx.fillStyle = '#c8c8c8'; // ~0.78 roughness
  arCtx.fillRect(0, 0, 512, 512);
  for (const wx of [68, 140, 212, 300, 372, 444]) {
    arCtx.fillStyle = '#999999'; // smoother tire tracks
    arCtx.fillRect(wx - 12, 0, 24, 512);
  }
  const asphaltRoughness = finalizeTexture(arC, maxAniso, 1, 1, false);

  // 2. Wet Monsoon Asphalt + Specular Puddle Roughness Map (linear)
  const [wetC, wetCtx] = makeCanvas(1024, 1024);
  wetCtx.drawImage(asphC, 0, 0, 1024, 1024);
  wetCtx.fillStyle = 'rgba(8, 14, 24, 0.36)';
  wetCtx.fillRect(0, 0, 1024, 1024);

  const [roughC, roughCtx] = makeCanvas(512, 512);
  roughCtx.fillStyle = '#505050';
  roughCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    const px = hash2d(i, 7) * 512;
    const py = hash2d(i, 8) * 512;
    const rx = 20 + hash2d(i, 9) * 56;
    const ry = 36 + hash2d(i, 10) * 90;
    wetCtx.fillStyle = 'rgba(180, 215, 248, 0.09)';
    wetCtx.beginPath();
    wetCtx.ellipse(px * 2, py * 2, rx * 2, ry * 2, 0, 0, Math.PI * 2);
    wetCtx.fill();

    roughCtx.fillStyle = '#0e0e0e';
    roughCtx.beginPath();
    roughCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    roughCtx.fill();
  }
  const asphaltWet = finalizeTexture(wetC, maxAniso, 1, 1, true);
  const asphaltWetRoughness = finalizeTexture(roughC, maxAniso, 1, 1, false);

  // 2b. City Boulevard Asphalt (2048x2048 crisp 6-lane urban avenue + double yellow median)
  const [cityC, cityCtx] = makeCanvas(2048, 2048);
  cityCtx.fillStyle = '#1d222b';
  cityCtx.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 32000; i++) {
    const v = 30 + Math.floor(hash2d(i, 11) * 24);
    cityCtx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    cityCtx.fillRect(hash2d(i, 12) * 2048, hash2d(i, 13) * 2048, 2, 2);
  }
  cityCtx.fillStyle = '#e2e8f0';
  cityCtx.fillRect(28, 0, 28, 2048);
  cityCtx.fillRect(1992, 0, 28, 2048);
  cityCtx.fillStyle = '#facc15';
  cityCtx.fillRect(996, 0, 20, 2048);
  cityCtx.fillRect(1032, 0, 20, 2048);
  cityCtx.fillStyle = '#f8fafc';
  for (let y = 32; y < 2048; y += 256) {
    cityCtx.fillRect(365, y, 18, 144);
    cityCtx.fillRect(682, y, 18, 144);
    cityCtx.fillRect(1348, y, 18, 144);
    cityCtx.fillRect(1665, y, 18, 144);
  }
  const cityAsphalt = finalizeTexture(cityC, maxAniso, 1, 1, true);

  // 2c. Wide Multi-Vehicle Village & Market Highway (1024x1024 tarmac + bike/rickshaw shoulder lanes + dashed passing centerline)
  const [vilC, vilCtx] = makeCanvas(1024, 1024);
  vilCtx.fillStyle = '#282d35';
  vilCtx.fillRect(0, 0, 1024, 1024);
  // Wide compacted gravel outer shoulders + grass verge
  vilCtx.fillStyle = '#5a4633';
  vilCtx.fillRect(0, 0, 74, 1024);
  vilCtx.fillRect(950, 0, 74, 1024);
  vilCtx.fillStyle = '#3b5227';
  vilCtx.fillRect(0, 0, 20, 1024);
  vilCtx.fillRect(1004, 0, 20, 1024);
  for (let i = 0; i < 18000; i++) {
    const v = 34 + Math.floor(hash2d(i, 14) * 32);
    vilCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    vilCtx.fillRect(74 + hash2d(i, 15) * 876, hash2d(i, 16) * 1024, 3, 2);
  }
  // Solid white outer edge lines + dashed bike/rickshaw shoulder lanes + dashed amber center passing line
  vilCtx.fillStyle = '#f1f5f9';
  vilCtx.fillRect(82, 0, 10, 1024);
  vilCtx.fillRect(932, 0, 10, 1024);
  for (let y = 24; y < 1024; y += 140) {
    vilCtx.fillRect(236, y, 9, 76);
    vilCtx.fillRect(780, y, 9, 76);
  }
  vilCtx.fillStyle = '#f59e0b';
  for (let y = 32; y < 1024; y += 160) {
    vilCtx.fillRect(504, y, 16, 92);
  }
  const villageAsphalt = finalizeTexture(vilC, maxAniso, 1, 1, true);

  // 2d. Wide 2-Lane Mountain / Forest / Countryside Highway (1024x1024 tarmac + clear overtaking center line + gravel shoulders)
  const [narC, narCtx] = makeCanvas(1024, 1024);
  narCtx.fillStyle = '#30343c';
  narCtx.fillRect(0, 0, 1024, 1024);
  narCtx.fillStyle = '#634d36';
  narCtx.fillRect(0, 0, 88, 1024);
  narCtx.fillRect(936, 0, 88, 1024);
  for (let i = 0; i < 20000; i++) {
    const v = 38 + Math.floor(hash2d(i, 17) * 34);
    narCtx.fillStyle = `rgb(${v},${v - 1},${v - 2})`;
    narCtx.fillRect(88 + hash2d(i, 18) * 848, hash2d(i, 19) * 1024, 4, 3);
  }
  narCtx.fillStyle = '#e2e8f0';
  narCtx.fillRect(96, 0, 10, 1024);
  narCtx.fillRect(918, 0, 10, 1024);
  narCtx.fillStyle = '#fbbf24';
  for (let y = 40; y < 1024; y += 192) {
    narCtx.fillRect(506, y, 14, 96);
  }
  const narrowAsphalt = finalizeTexture(narC, maxAniso, 1, 1, true);

  // 2d-b. Bangladeshi Red Herringbone Brick Soling (HBB) Rural Road
  const [brkC, brkCtx] = makeCanvas(1024, 1024);
  brkCtx.fillStyle = '#5e4934'; // muddy earthen shoulders
  brkCtx.fillRect(0, 0, 1024, 1024);
  brkCtx.fillStyle = '#8b3a24'; // brick roadbed
  brkCtx.fillRect(96, 0, 832, 1024);
  const brickShades = ['#9a3f28', '#7d301d', '#a94b31', '#6e2a1a', '#b35539'];
  for (let row = 0; row < 64; row++) {
    const y = row * 16;
    const xOff = (row % 2) * 18;
    for (let x = 96 + xOff; x < 910; x += 36) {
      brkCtx.fillStyle = brickShades[(row * 7 + x) % brickShades.length];
      brkCtx.fillRect(x + 1, y + 1, 33, 13);
    }
  }
  brkCtx.fillStyle = '#473624';
  brkCtx.fillRect(92, 0, 12, 1024);
  brkCtx.fillRect(920, 0, 12, 1024);
  const brickRuralRoad = finalizeTexture(brkC, maxAniso, 1, 1, true);

  // 2d-c. Rural Concrete Slab (RCC) Road
  const [conRC, conRCtx] = makeCanvas(1024, 1024);
  conRCtx.fillStyle = '#5a5042';
  conRCtx.fillRect(0, 0, 1024, 1024);
  conRCtx.fillStyle = '#8f969e';
  conRCtx.fillRect(88, 0, 848, 1024);
  for (let i = 0; i < 14000; i++) {
    const shade = 128 + Math.floor(hash2d(i, 33) * 32);
    conRCtx.fillStyle = `rgb(${shade},${shade},${shade - 2})`;
    conRCtx.fillRect(88 + hash2d(i, 34) * 848, hash2d(i, 35) * 1024, 3, 3);
  }
  conRCtx.fillStyle = 'rgba(30,41,59,0.55)';
  for (let y = 0; y < 1024; y += 256) {
    conRCtx.fillRect(88, y, 848, 5);
  }
  conRCtx.fillRect(510, 0, 4, 1024);
  const concreteRuralRoad = finalizeTexture(conRC, maxAniso, 1, 1, true);

  // 2d-d. Damaged & Patched Regional Asphalt with Potholes
  const [dmgC, dmgCtx] = makeCanvas(1024, 1024);
  dmgCtx.drawImage(narC, 0, 0, 1024, 1024);
  for (let i = 0; i < 24; i++) {
    const px = 140 + hash2d(i, 41) * 740;
    const py = hash2d(i, 42) * 960;
    const rx = 18 + hash2d(i, 43) * 38;
    const ry = 14 + hash2d(i, 44) * 30;
    dmgCtx.fillStyle = i % 3 === 0 ? '#14171d' : '#4a3d31';
    dmgCtx.beginPath();
    dmgCtx.ellipse(px, py, rx, ry, hash2d(i, 45) * 2, 0, Math.PI * 2);
    dmgCtx.fill();
    dmgCtx.strokeStyle = 'rgba(15,23,42,0.75)';
    dmgCtx.lineWidth = 3;
    dmgCtx.stroke();
  }
  const damagedAsphalt = finalizeTexture(dmgC, maxAniso, 1, 1, true);

  // 2d-e. Cox's Bazar Coastal Marine Drive Highway (sand edge + crisp coastal divider)
  const [cstC, cstCtx] = makeCanvas(1024, 1024);
  cstCtx.drawImage(vilC, 0, 0, 1024, 1024);
  cstCtx.fillStyle = '#d6be8a'; // golden sea sand shoulders
  cstCtx.fillRect(0, 0, 68, 1024);
  cstCtx.fillRect(956, 0, 68, 1024);
  cstCtx.fillStyle = '#f8fafc';
  cstCtx.fillRect(72, 0, 10, 1024);
  cstCtx.fillRect(942, 0, 10, 1024);
  const coastalRoad = finalizeTexture(cstC, maxAniso, 1, 1, true);

  // 2d-f. Submersible Haor Causeway Road (RCC concrete + water-darkened curb strips)
  const [haorC, haorCtx] = makeCanvas(1024, 1024);
  haorCtx.drawImage(conRC, 0, 0, 1024, 1024);
  haorCtx.fillStyle = 'rgba(20, 83, 45, 0.35)';
  haorCtx.fillRect(0, 0, 96, 1024);
  haorCtx.fillRect(928, 0, 96, 1024);
  haorCtx.fillStyle = '#fde047';
  for (let y = 40; y < 1024; y += 220) {
    haorCtx.fillRect(505, y, 14, 110);
  }
  const haorRoad = finalizeTexture(haorC, maxAniso, 1, 1, true);

  // 2e. Clean Intersection Cross-Street Asphalt
  const [crC, crCtx] = makeCanvas(512, 512);
  crCtx.fillStyle = '#242932';
  crCtx.fillRect(0, 0, 512, 512);
  crCtx.fillStyle = '#f8fafc';
  for (let x = 24; x < 512; x += 96) {
    crCtx.fillRect(x, 250, 52, 10);
  }
  const crossRoadAsphalt = finalizeTexture(crC, maxAniso, 2, 1, true);

  // 3. Lush Tropical Countryside & Terraced Rice Field Base Terrain + Normal Map
  const [terC, terCtx] = makeCanvas(1024, 1024);
  terCtx.fillStyle = '#2e5421';
  terCtx.fillRect(0, 0, 1024, 1024);
  const patchColors = ['#3d6e29', '#2b4f1f', '#4e7e31', '#356024', '#5b8a36', '#26461b'];
  for (let i = 0; i < 420; i++) {
    terCtx.fillStyle = patchColors[i % patchColors.length];
    terCtx.fillRect(
      hash2d(i, 20) * 1024,
      hash2d(i, 21) * 1024,
      36 + hash2d(i, 22) * 140,
      28 + hash2d(i, 23) * 100
    );
  }
  // Earthen rice-terrace bund lines
  terCtx.strokeStyle = 'rgba(84, 68, 44, 0.45)';
  terCtx.lineWidth = 5;
  for (let g = 64; g < 1024; g += 128) {
    terCtx.beginPath();
    terCtx.moveTo(0, g);
    terCtx.lineTo(1024, g);
    terCtx.stroke();
  }
  const terrain = finalizeTexture(terC, maxAniso, 24, 24, true);
  const terrainNormal = createNormalDataTexture(512, 1.75, 'terrain', 24, 24);

  // 3b. Dedicated Detailed Rice Paddy Plot Texture (emerald stalks + shallow irrigated water glints)
  const [riceC, riceCtx] = makeCanvas(1024, 1024);
  riceCtx.fillStyle = '#29481f';
  riceCtx.fillRect(0, 0, 1024, 1024);
  // Irrigation water sheen bands
  for (let y = 0; y < 1024; y += 32) {
    riceCtx.fillStyle = y % 64 === 0 ? 'rgba(95, 145, 118, 0.34)' : 'rgba(42, 74, 34, 0.45)';
    riceCtx.fillRect(0, y, 1024, 14);
  }
  // Dense planted paddy rows
  for (let row = 0; row < 48; row++) {
    const ry = row * 21.3;
    for (let col = 0; col < 64; col++) {
      const rx = col * 16 + (row % 2) * 8;
      const gTone = 115 + Math.floor(hash2d(row, col) * 58);
      riceCtx.fillStyle = `rgb(${Math.floor(gTone * 0.48)}, ${gTone}, ${Math.floor(gTone * 0.34)})`;
      riceCtx.fillRect(rx, ry, 7, 13);
    }
  }
  // Perimeter mud bund
  riceCtx.strokeStyle = '#5c4932';
  riceCtx.lineWidth = 14;
  riceCtx.strokeRect(0, 0, 1024, 1024);
  const riceField = finalizeTexture(riceC, maxAniso, 3, 2, true);

  // 4. River & Paddy Water Albedo + Ripple Normal
  const [watC, watCtx] = makeCanvas(512, 512);
  const wGrad = watCtx.createLinearGradient(0, 0, 512, 512);
  wGrad.addColorStop(0, '#143b3c');
  wGrad.addColorStop(0.5, '#1d5654');
  wGrad.addColorStop(1, '#123536');
  watCtx.fillStyle = wGrad;
  watCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 320; i++) {
    watCtx.fillStyle = 'rgba(210, 240, 232, 0.11)';
    watCtx.fillRect(hash2d(i, 30) * 512, hash2d(i, 31) * 512, 24 + hash2d(i, 32) * 56, 3);
  }
  const water = finalizeTexture(watC, maxAniso, 14, 14, true);
  const waterNormal = createNormalDataTexture(256, 2.3, 'water', 14, 14);

  // 5. Contact Shadow Radial Map
  const [shC, shCtx] = makeCanvas(256, 256);
  const rGrad = shCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  rGrad.addColorStop(0, 'rgba(0,0,0,0.74)');
  rGrad.addColorStop(0.65, 'rgba(0,0,0,0.36)');
  rGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = rGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = finalizeTexture(shC, maxAniso, 1, 1, true);

  // 6. Bridge Concrete Deck
  const [brC, brCtx] = makeCanvas(1024, 1024);
  brCtx.fillStyle = '#3b4656';
  brCtx.fillRect(0, 0, 1024, 1024);
  brCtx.fillStyle = '#293342';
  for (let y = 0; y < 1024; y += 128) brCtx.fillRect(0, y, 1024, 8);
  brCtx.fillStyle = '#f8fafc';
  for (let y = 32; y < 1024; y += 192) {
    brCtx.fillRect(260, y, 16, 100);
    brCtx.fillRect(748, y, 16, 100);
  }
  brCtx.fillStyle = '#f59e0b';
  brCtx.fillRect(494, 0, 14, 1024);
  brCtx.fillRect(516, 0, 14, 1024);
  const bridgeDeck = finalizeTexture(brC, maxAniso, 1, 1, true);

  // 6b. Concrete Highway Tunnel Interior Wall (ribbed panels + yellow/black reflective safety chevron wainscot)
  const [tunC, tunCtx] = makeCanvas(1024, 512);
  tunCtx.fillStyle = '#475569';
  tunCtx.fillRect(0, 0, 1024, 512);
  for (let x = 0; x < 1024; x += 64) {
    tunCtx.fillStyle = x % 128 === 0 ? '#3f4d61' : '#4b596e';
    tunCtx.fillRect(x, 0, 60, 512);
  }
  // Lower painted wainscot + yellow-black hazard strip
  tunCtx.fillStyle = '#cbd5e1';
  tunCtx.fillRect(0, 340, 1024, 120);
  tunCtx.fillStyle = '#facc15';
  tunCtx.fillRect(0, 456, 1024, 34);
  tunCtx.fillStyle = '#0f172a';
  for (let x = 0; x < 1024; x += 64) {
    tunCtx.fillRect(x, 456, 32, 34);
  }
  const tunnelWall = finalizeTexture(tunC, maxAniso, 3, 1, true);

  // 7. Modern City Building Facade + Normal
  const [bldC, bldCtx] = makeCanvas(1024, 1024);
  bldCtx.fillStyle = '#b4533e';
  bldCtx.fillRect(0, 0, 1024, 1024);
  bldCtx.fillStyle = '#8c3c2b';
  for (let y = 0; y < 1024; y += 32) bldCtx.fillRect(0, y, 1024, 4);
  for (let row = 0; row < 4; row++) {
    const sy = row * 256;
    bldCtx.fillStyle = '#e2e8f0';
    bldCtx.fillRect(0, sy, 1024, 22);
    for (let col = 0; col < 4; col++) {
      const wx = 48 + col * 240;
      const wy = sy + 46;
      bldCtx.fillStyle = '#0f172a';
      bldCtx.fillRect(wx, wy, 152, 164);
      bldCtx.fillStyle = '#38bdf8';
      bldCtx.fillRect(wx + 10, wy + 10, 132, 144);
      bldCtx.fillStyle = 'rgba(255,255,255,0.28)';
      bldCtx.fillRect(wx + 20, wy + 20, 44, 124);
    }
  }
  const buildingFacade = finalizeTexture(bldC, maxAniso, 1, 1, true);
  const buildingNormal = createNormalDataTexture(256, 1.4, 'brick', 2, 2);

  // 7b. Village Tropical Shop & House Wall (cream/ochre plaster, wood shutter windows, lower concrete plinth)
  const [vilWallC, vilWallCtx] = makeCanvas(512, 512);
  vilWallCtx.fillStyle = '#efe6d5';
  vilWallCtx.fillRect(0, 0, 512, 512);
  vilWallCtx.fillStyle = '#9ca3af';
  vilWallCtx.fillRect(0, 410, 512, 102);
  // Timber door & shuttered windows
  vilWallCtx.fillStyle = '#5c3a21';
  vilWallCtx.fillRect(46, 210, 110, 200);
  for (const wx of [205, 355]) {
    vilWallCtx.fillStyle = '#3b2414';
    vilWallCtx.fillRect(wx, 180, 106, 130);
    vilWallCtx.fillStyle = '#fde68a';
    vilWallCtx.fillRect(wx + 12, 194, 82, 102);
  }
  const villageWall = finalizeTexture(vilWallC, maxAniso, 1, 1, true);

  // 7c. Terracotta Roof Tiles (Indonesian / South Asian Genteng clay roof)
  const [roofC, roofCtx] = makeCanvas(512, 512);
  roofCtx.fillStyle = '#9a3412';
  roofCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    for (let col = 0; col < 16; col++) {
      const x = col * 32;
      roofCtx.fillStyle = (row + col) % 2 === 0 ? '#b44118' : '#8a2d0f';
      roofCtx.fillRect(x + 2, y + 2, 28, 28);
    }
    roofCtx.fillStyle = 'rgba(0,0,0,0.28)';
    roofCtx.fillRect(0, y + 29, 512, 3);
  }
  const roofTiles = finalizeTexture(roofC, maxAniso, 2, 2, true);

  // 7d. Industrial Factory Wall (corrugated steel cladding, high vents, yellow-black loading bay stripe)
  const [indC, indCtx] = makeCanvas(512, 512);
  indCtx.fillStyle = '#475569';
  indCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 16) {
    indCtx.fillStyle = x % 32 === 0 ? '#3f4d61' : '#55657d';
    indCtx.fillRect(x, 0, 12, 512);
  }
  indCtx.fillStyle = '#334155';
  indCtx.fillRect(0, 390, 512, 122);
  indCtx.fillStyle = '#facc15';
  indCtx.fillRect(0, 372, 512, 20);
  indCtx.fillStyle = '#0f172a';
  for (let x = 0; x < 512; x += 48) indCtx.fillRect(x, 372, 24, 20);
  for (const vx of [48, 176, 304, 412]) {
    indCtx.fillStyle = '#1e293b';
    indCtx.fillRect(vx, 72, 68, 96);
    indCtx.fillStyle = '#94a3b8';
    for (let ly = 84; ly < 160; ly += 14) indCtx.fillRect(vx + 6, ly, 56, 5);
  }
  const industrialFacade = finalizeTexture(indC, maxAniso, 2, 1, true);

  // 7e. Intermodal Shipping Container Ribbed Steel Texture
  const [conC, conCtx] = makeCanvas(256, 256);
  conCtx.fillStyle = '#1d4ed8';
  conCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    conCtx.fillStyle = x % 32 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.08)';
    conCtx.fillRect(x, 0, 8, 256);
  }
  conCtx.fillStyle = 'rgba(255,255,255,0.85)';
  conCtx.font = 'bold 20px monospace';
  conCtx.fillText('BD CARGO', 32, 124);
  const containerTex = finalizeTexture(conC, maxAniso, 1, 1, true);

  // 7f. Stratified Mountain Rock Cliff Texture
  const [rockC, rockCtx] = makeCanvas(512, 512);
  rockCtx.fillStyle = '#4b5046';
  rockCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 22) {
    rockCtx.fillStyle = y % 44 === 0 ? '#5c6154' : '#3d4138';
    rockCtx.fillRect(0, y, 512, 16);
  }
  for (let i = 0; i < 6000; i++) {
    const shade = 45 + Math.floor(hash2d(i, 61) * 48);
    rockCtx.fillStyle = `rgb(${shade + 4},${shade + 2},${shade - 2})`;
    rockCtx.fillRect(hash2d(i, 62) * 512, hash2d(i, 63) * 512, 4, 3);
  }
  const rockCliff = finalizeTexture(rockC, maxAniso, 2, 2, true);

  // 7g. Colorful Bazaar Market Stall Canvas Awning
  const [awnC, awnCtx] = makeCanvas(256, 256);
  const stripeCols = ['#dc2626', '#f8fafc', '#059669', '#facc15'];
  for (let x = 0; x < 256; x += 32) {
    awnCtx.fillStyle = stripeCols[(x / 32) % stripeCols.length];
    awnCtx.fillRect(x, 0, 32, 256);
  }
  const marketAwning = finalizeTexture(awnC, maxAniso, 2, 1, true);

  // 8. Roadside Highway Restaurant & Warung Sign
  const [shopC, shopCtx] = makeCanvas(512, 128);
  shopCtx.fillStyle = '#065f46';
  shopCtx.fillRect(0, 0, 512, 128);
  shopCtx.strokeStyle = '#fbbf24';
  shopCtx.lineWidth = 6;
  shopCtx.strokeRect(6, 6, 500, 116);
  shopCtx.fillStyle = '#fef3c7';
  shopCtx.font = 'bold 34px sans-serif';
  shopCtx.textAlign = 'center';
  shopCtx.fillText('হাইওয়ে ফুড ভিলেজ ও চা', 256, 54);
  shopCtx.fillStyle = '#fde68a';
  shopCtx.font = 'bold 21px sans-serif';
  shopCtx.fillText('HIGHWAY RESTAURANT · REST STOP', 256, 94);
  const shopSign = finalizeTexture(shopC, maxAniso, 1, 1, true);

  // 9. Petrol Pump Signage
  const [petC, petCtx] = makeCanvas(512, 128);
  petCtx.fillStyle = '#991b1b';
  petCtx.fillRect(0, 0, 512, 128);
  petCtx.fillStyle = '#facc15';
  petCtx.fillRect(0, 92, 512, 36);
  petCtx.fillStyle = '#ffffff';
  petCtx.font = 'bold 34px sans-serif';
  petCtx.textAlign = 'center';
  petCtx.fillText('পদ্মা ফিলিং স্টেশন · DIESEL', 256, 56);
  petCtx.fillStyle = '#0f172a';
  petCtx.font = 'bold 20px sans-serif';
  petCtx.fillText('24H HIGHWAY FUEL & CNG PUMP', 256, 116);
  const petrolSign = finalizeTexture(petC, maxAniso, 1, 1, true);

  // 10. Toll Plaza Sign
  const [tolC, tolCtx] = makeCanvas(512, 128);
  tolCtx.fillStyle = '#1e3a8a';
  tolCtx.fillRect(0, 0, 512, 128);
  tolCtx.strokeStyle = '#ffffff';
  tolCtx.lineWidth = 6;
  tolCtx.strokeRect(6, 6, 500, 116);
  tolCtx.fillStyle = '#fde047';
  tolCtx.font = 'bold 34px sans-serif';
  tolCtx.textAlign = 'center';
  tolCtx.fillText('টোল প্লাজা · TOLL PLAZA', 256, 56);
  tolCtx.fillStyle = '#ffffff';
  tolCtx.font = 'bold 20px sans-serif';
  tolCtx.fillText('SLOW DOWN · BUS LANE LEFT', 256, 96);
  const tollSign = finalizeTexture(tolC, maxAniso, 1, 1, true);

  // 11. Green Highway Overhead Board
  const [signC, signCtx] = makeCanvas(512, 256);
  signCtx.fillStyle = '#047857';
  signCtx.fillRect(0, 0, 512, 256);
  signCtx.strokeStyle = '#ffffff';
  signCtx.lineWidth = 8;
  signCtx.strokeRect(10, 10, 492, 236);
  signCtx.fillStyle = '#ffffff';
  signCtx.font = 'bold 36px sans-serif';
  signCtx.textAlign = 'center';
  signCtx.fillText('জাতীয় মহাসড়ক · N1 / N8', 256, 88);
  signCtx.font = 'bold 26px sans-serif';
  signCtx.fillText('INTERCITY EXPRESSWAY CORRIDOR', 256, 148);
  signCtx.fillStyle = '#fde047';
  signCtx.font = 'bold 22px sans-serif';
  signCtx.fillText('KEEP LEFT · DRIVE SAFELY', 256, 202);
  const highwaySign = finalizeTexture(signC, maxAniso, 1, 1, true);

  // 11b. Highway Weigh Station Sign
  const [wgC, wgCtx] = makeCanvas(512, 128);
  wgCtx.fillStyle = '#b45309';
  wgCtx.fillRect(0, 0, 512, 128);
  wgCtx.strokeStyle = '#fef3c7';
  wgCtx.lineWidth = 6;
  wgCtx.strokeRect(6, 6, 500, 116);
  wgCtx.fillStyle = '#ffffff';
  wgCtx.font = 'bold 30px sans-serif';
  wgCtx.textAlign = 'center';
  wgCtx.fillText('ওজন নিয়ন্ত্রণ কেন্দ্র · WEIGH STATION', 256, 54);
  wgCtx.fillStyle = '#fde047';
  wgCtx.font = 'bold 20px sans-serif';
  wgCtx.fillText('HEAVY TRUCKS MUST ENTER SCALE', 256, 94);
  const weighStationSign = finalizeTexture(wgC, maxAniso, 1, 1, true);

  // 11c. Bangladeshi Highway Food-Village Hotel Sign
  const [htC, htCtx] = makeCanvas(512, 128);
  htCtx.fillStyle = '#7f1d1d';
  htCtx.fillRect(0, 0, 512, 128);
  htCtx.strokeStyle = '#f59e0b';
  htCtx.lineWidth = 6;
  htCtx.strokeRect(6, 6, 500, 116);
  htCtx.fillStyle = '#fef08a';
  htCtx.font = 'bold 31px sans-serif';
  htCtx.textAlign = 'center';
  htCtx.fillText('হাইওয়ে ফুড ভিলেজ ও বিরতি', 256, 52);
  htCtx.fillStyle = '#ffffff';
  htCtx.font = 'bold 21px sans-serif';
  htCtx.fillText('HIGHWAY HOTEL · BIRYANI · TEA STOP', 256, 94);
  const hotelSign = finalizeTexture(htC, maxAniso, 1, 1, true);

  // 11d. Ro-Ro Ferry Terminal Ghat Sign
  const [fgC, fgCtx] = makeCanvas(512, 128);
  fgCtx.fillStyle = '#0c4a6e';
  fgCtx.fillRect(0, 0, 512, 128);
  fgCtx.strokeStyle = '#38bdf8';
  fgCtx.lineWidth = 6;
  fgCtx.strokeRect(6, 6, 500, 116);
  fgCtx.fillStyle = '#fde047';
  fgCtx.font = 'bold 32px sans-serif';
  fgCtx.textAlign = 'center';
  fgCtx.fillText('বিআইডব্লিউটিসি ফেরি ঘাট', 256, 54);
  fgCtx.fillStyle = '#e0f2fe';
  fgCtx.font = 'bold 21px sans-serif';
  fgCtx.fillText('BIWTC RO-RO FERRY TERMINAL · BOARDING', 256, 94);
  const ferryGhatSign = finalizeTexture(fgC, maxAniso, 1, 1, true);

  // 12. Detailed Photorealistic 3D Cockpit LCD + Analog Instrument Cluster
  const [dashC, dashCtx] = makeCanvas(1024, 384);
  dashCtx.fillStyle = '#070b14';
  dashCtx.fillRect(0, 0, 1024, 384);

  // Subtle brushed bezel border
  dashCtx.strokeStyle = '#1e293b';
  dashCtx.lineWidth = 10;
  dashCtx.strokeRect(8, 8, 1008, 368);

  // Center TFT Driver Multi-Info Display
  dashCtx.fillStyle = '#0c1526';
  dashCtx.fillRect(362, 42, 300, 300);
  dashCtx.strokeStyle = '#38bdf8';
  dashCtx.lineWidth = 3;
  dashCtx.strokeRect(362, 42, 300, 300);
  dashCtx.fillStyle = '#38bdf8';
  dashCtx.font = 'bold 20px monospace';
  dashCtx.textAlign = 'center';
  dashCtx.fillText('JETBUS TELEMATICS', 512, 76);
  dashCtx.fillStyle = '#10b981';
  dashCtx.fillRect(392, 102, 240, 12);
  dashCtx.fillStyle = '#94a3b8';
  dashCtx.font = 'bold 17px monospace';
  dashCtx.fillText('AIR SYS   8.6 BAR', 512, 152);
  dashCtx.fillText('COOLANT   86 °C', 512, 186);
  dashCtx.fillText('ADBLUE    92 %', 512, 220);
  dashCtx.fillText('SUSPENSION  NORMAL', 512, 254);
  dashCtx.fillStyle = '#facc15';
  dashCtx.font = 'bold 22px monospace';
  dashCtx.fillText('ECO CRUISE ACTIVE', 512, 312);

  // Twin Analog + Backlit Rings (Speedo Left, Tachometer Right)
  for (const [cx, label, col, maxVal, step] of [
    [186, 'KM/H', '#38bdf8', 140, 20],
    [838, 'RPM x100', '#f59e0b', 30, 5],
  ] as const) {
    dashCtx.fillStyle = '#0b1120';
    dashCtx.beginPath();
    dashCtx.arc(cx, 192, 146, 0, Math.PI * 2);
    dashCtx.fill();
    dashCtx.strokeStyle = '#475569';
    dashCtx.lineWidth = 7;
    dashCtx.stroke();

    dashCtx.strokeStyle = col;
    dashCtx.lineWidth = 5;
    dashCtx.beginPath();
    dashCtx.arc(cx, 192, 130, Math.PI * 0.78, Math.PI * 2.22);
    dashCtx.stroke();

    // Tick marks & numerals
    const totalTicks = 28;
    for (let t = 0; t <= totalTicks; t++) {
      const frac = t / totalTicks;
      const ang = Math.PI * 0.78 + frac * Math.PI * 1.44;
      const isMajor = t % 4 === 0;
      const rIn = isMajor ? 104 : 114;
      const rOut = 124;
      dashCtx.strokeStyle = frac > 0.82 ? '#ef4444' : '#e2e8f0';
      dashCtx.lineWidth = isMajor ? 3 : 1.5;
      dashCtx.beginPath();
      dashCtx.moveTo(cx + Math.cos(ang) * rIn, 192 + Math.sin(ang) * rIn);
      dashCtx.lineTo(cx + Math.cos(ang) * rOut, 192 + Math.sin(ang) * rOut);
      dashCtx.stroke();

      if (isMajor) {
        const val = Math.round((t / totalTicks) * maxVal / step) * step;
        dashCtx.fillStyle = '#f8fafc';
        dashCtx.font = 'bold 16px monospace';
        dashCtx.textAlign = 'center';
        dashCtx.textBaseline = 'middle';
        dashCtx.fillText(String(val), cx + Math.cos(ang) * 84, 192 + Math.sin(ang) * 84);
      }
    }
    dashCtx.textBaseline = 'alphabetic';
    dashCtx.fillStyle = col;
    dashCtx.font = 'bold 20px monospace';
    dashCtx.textAlign = 'center';
    dashCtx.fillText(label, cx, 268);

    // Center hub cap (live 3D needle pivots above this in busBuilder)
    dashCtx.fillStyle = '#334155';
    dashCtx.beginPath();
    dashCtx.arc(cx, 192, 13, 0, Math.PI * 2);
    dashCtx.fill();
  }
  const dashboardGauge = finalizeTexture(dashC, maxAniso, 1, 1, true);

  // 13. High-Resolution Photorealistic Tropical Sky Dome & Volumetric-Look Cumulus Clouds (2048x1024)
  const [skyC, skyCtx] = makeCanvas(2048, 1024);
  const sGrad = skyCtx.createLinearGradient(0, 0, 0, 1024);
  sGrad.addColorStop(0.0, '#1340a3');
  sGrad.addColorStop(0.35, '#2563eb');
  sGrad.addColorStop(0.58, '#60a5fa');
  sGrad.addColorStop(0.76, '#bae6fd');
  sGrad.addColorStop(1.0, '#e0f2fe');
  skyCtx.fillStyle = sGrad;
  skyCtx.fillRect(0, 0, 2048, 1024);

  // Layered sunlit cumulus cloud banks
  for (let i = 0; i < 110; i++) {
    const cx = hash2d(i, 40) * 2048;
    const cy = 240 + hash2d(i, 41) * 420;
    const rw = 90 + hash2d(i, 42) * 240;
    const rh = 24 + hash2d(i, 43) * 46;
    const cg = skyCtx.createRadialGradient(cx, cy - rh * 0.25, 6, cx, cy, rw);
    cg.addColorStop(0, 'rgba(255,255,255,0.86)');
    cg.addColorStop(0.55, 'rgba(241,245,249,0.45)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    skyCtx.fillStyle = cg;
    skyCtx.beginPath();
    skyCtx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    skyCtx.fill();
  }
  const skyClouds = finalizeTexture(skyC, maxAniso, 1, 1, true);

  // 14. Commercial Bus Tire Tread Albedo + Matching Tangent-Space Normal Map (512x512)
  const treadSize = 512;
  const [trC, trCtx] = makeCanvas(treadSize, treadSize);
  trCtx.fillStyle = '#1d2026';
  trCtx.fillRect(0, 0, treadSize, treadSize);

  const treadHeight = new Float32Array(treadSize * treadSize);
  treadHeight.fill(0.85);

  // 4 deep circumferential water grooves
  const grooveXs = [92, 198, 314, 420];
  for (const gx of grooveXs) {
    trCtx.fillStyle = '#090a0d';
    trCtx.fillRect(gx - 14, 0, 28, treadSize);
    for (let y = 0; y < treadSize; y++) {
      for (let x = gx - 15; x <= gx + 15; x++) {
        if (x >= 0 && x < treadSize) {
          const dist = Math.abs(x - gx) / 15;
          treadHeight[y * treadSize + x] = 0.08 + dist * 0.25;
        }
      }
    }
  }
  // Angled shoulder blocks & highway sipes
  trCtx.fillStyle = '#0d0f13';
  for (let row = 0; row < 16; row++) {
    const baseY = row * 32;
    // Left & right shoulder lugs
    for (const [sx, dir] of [[0, 1], [430, -1]] as const) {
      trCtx.beginPath();
      trCtx.moveTo(sx, baseY + 4);
      trCtx.lineTo(sx + 82, baseY + 4 + dir * 10);
      trCtx.lineTo(sx + 82, baseY + 13 + dir * 10);
      trCtx.lineTo(sx, baseY + 13);
      trCtx.closePath();
      trCtx.fill();
    }
    // Center rib sipes
    trCtx.fillRect(216, baseY + 8, 80, 6);
    for (let y = baseY + 4; y < baseY + 13; y++) {
      const yy = y % treadSize;
      for (let x = 0; x < 84; x++) treadHeight[yy * treadSize + x] = 0.16;
      for (let x = 428; x < treadSize; x++) treadHeight[yy * treadSize + x] = 0.16;
    }
    for (let y = baseY + 8; y < baseY + 14; y++) {
      const yy = y % treadSize;
      for (let x = 216; x < 296; x++) treadHeight[yy * treadSize + x] = 0.24;
    }
  }
  // Subtle rubber grain
  for (let i = 0; i < 4500; i++) {
    const gx = Math.floor(hash2d(i, 71) * treadSize);
    const gy = Math.floor(hash2d(i, 72) * treadSize);
    const shade = 22 + Math.floor(hash2d(i, 73) * 16);
    trCtx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
    trCtx.fillRect(gx, gy, 2, 2);
  }
  const tireTread = finalizeTexture(trC, maxAniso, 1, 5, true);

  const treadNormData = new Uint8Array(treadSize * treadSize * 4);
  for (let y = 0; y < treadSize; y++) {
    for (let x = 0; x < treadSize; x++) {
      const xm = (x - 1 + treadSize) % treadSize;
      const xp = (x + 1) % treadSize;
      const ym = (y - 1 + treadSize) % treadSize;
      const yp = (y + 1) % treadSize;
      const dX = (treadHeight[y * treadSize + xp] - treadHeight[y * treadSize + xm]) * 3.2;
      const dY = (treadHeight[yp * treadSize + x] - treadHeight[ym * treadSize + x]) * 3.2;
      const len = Math.sqrt(dX * dX + dY * dY + 1);
      const idx = (y * treadSize + x) * 4;
      treadNormData[idx] = Math.round(((-dX / len) * 0.5 + 0.5) * 255);
      treadNormData[idx + 1] = Math.round(((-dY / len) * 0.5 + 0.5) * 255);
      treadNormData[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      treadNormData[idx + 3] = 255;
    }
  }
  const tireTreadNormal = new THREE.DataTexture(treadNormData, treadSize, treadSize, THREE.RGBAFormat);
  tireTreadNormal.wrapS = THREE.RepeatWrapping;
  tireTreadNormal.wrapT = THREE.RepeatWrapping;
  tireTreadNormal.repeat.set(1, 5);
  tireTreadNormal.needsUpdate = true;

  // 15. Commercial Tire Sidewall Map (512x512 radial bands + lettering)
  const [swC, swCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#15171c';
  swCtx.fillRect(0, 0, 512, 512);
  swCtx.strokeStyle = '#232730';
  swCtx.lineWidth = 4;
  for (const rad of [148, 178, 212, 238]) {
    swCtx.beginPath();
    swCtx.arc(256, 256, rad, 0, Math.PI * 2);
    swCtx.stroke();
  }
  swCtx.fillStyle = '#64748b';
  swCtx.font = 'bold 16px sans-serif';
  swCtx.textAlign = 'center';
  swCtx.fillText('295/80 R22.5 · HIGHWAY', 256, 66);
  swCtx.fillText('STEEL RADIAL TUBELESS', 256, 456);
  const tireSidewall = finalizeTexture(swC, maxAniso, 1, 1, true);

  // 16. Coach Sheet-Metal Body Panel Seam & Luggage Bay Door Normal Map (1024x512)
  const pnW = 1024;
  const pnH = 512;
  const pnHeight = new Float32Array(pnW * pnH);
  pnHeight.fill(0.75);
  const carveRect = (rx: number, ry: number, rw: number, rh: number, t = 2) => {
    for (let x = rx; x < rx + rw; x++) {
      for (let d = 0; d < t; d++) {
        if (x >= 0 && x < pnW) {
          if (ry + d >= 0 && ry + d < pnH) pnHeight[(ry + d) * pnW + x] = 0.12;
          if (ry + rh - 1 - d >= 0 && ry + rh - 1 - d < pnH) pnHeight[(ry + rh - 1 - d) * pnW + x] = 0.12;
        }
      }
    }
    for (let y = ry; y < ry + rh; y++) {
      for (let d = 0; d < t; d++) {
        if (y >= 0 && y < pnH) {
          if (rx + d >= 0 && rx + d < pnW) pnHeight[y * pnW + (rx + d)] = 0.12;
          if (rx + rw - 1 - d >= 0 && rx + rw - 1 - d < pnW) pnHeight[y * pnW + (rx + rw - 1 - d)] = 0.12;
        }
      }
    }
  };
  // Horizontal beltline & skirt panel seams
  for (const sy of [60, 188, 396]) {
    for (let x = 0; x < pnW; x++) {
      pnHeight[sy * pnW + x] = 0.14;
      pnHeight[(sy + 1) * pnW + x] = 0.14;
    }
  }
  // 4 Luggage compartment door seams between front & rear axles
  for (let bx = 260; bx <= 650; bx += 126) {
    carveRect(bx, 224, 118, 224, 2);
  }
  // Engine service hatch & fuel filler seam
  carveRect(56, 200, 112, 232, 2);
  carveRect(840, 210, 88, 130, 2);

  const pnData = new Uint8Array(pnW * pnH * 4);
  for (let y = 0; y < pnH; y++) {
    for (let x = 0; x < pnW; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(pnW - 1, x + 1);
      const ym = Math.max(0, y - 1);
      const yp = Math.min(pnH - 1, y + 1);
      const dX = (pnHeight[y * pnW + xp] - pnHeight[y * pnW + xm]) * 2.4;
      const dY = (pnHeight[yp * pnW + x] - pnHeight[ym * pnW + x]) * 2.4;
      const len = Math.sqrt(dX * dX + dY * dY + 1);
      const idx = (y * pnW + x) * 4;
      pnData[idx] = Math.round(((-dX / len) * 0.5 + 0.5) * 255);
      pnData[idx + 1] = Math.round(((-dY / len) * 0.5 + 0.5) * 255);
      pnData[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      pnData[idx + 3] = 255;
    }
  }
  const coachBodyNormal = new THREE.DataTexture(pnData, pnW, pnH, THREE.RGBAFormat);
  coachBodyNormal.wrapS = THREE.ClampToEdgeWrapping;
  coachBodyNormal.wrapT = THREE.ClampToEdgeWrapping;
  coachBodyNormal.needsUpdate = true;

  return {
    asphalt,
    asphaltNormal,
    asphaltRoughness,
    asphaltWet,
    asphaltWetRoughness,
    cityAsphalt,
    villageAsphalt,
    narrowAsphalt,
    brickRuralRoad,
    concreteRuralRoad,
    damagedAsphalt,
    coastalRoad,
    haorRoad,
    crossRoadAsphalt,
    terrain,
    terrainNormal,
    riceField,
    water,
    waterNormal,
    contactShadow,
    bridgeDeck,
    tunnelWall,
    buildingFacade,
    buildingNormal,
    villageWall,
    roofTiles,
    industrialFacade,
    containerTex,
    rockCliff,
    marketAwning,
    shopSign,
    petrolSign,
    tollSign,
    highwaySign,
    weighStationSign,
    hotelSign,
    ferryGhatSign,
    dashboardGauge,
    skyClouds,
    tireTread,
    tireTreadNormal,
    tireSidewall,
    coachBodyNormal,
  };
}

export function createDirectionalSignTexture(
  code: string,
  primaryLocation: string,
  nextTarget: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(28, 28, 112, 46);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(code.slice(0, 7), 84, 60);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(primaryLocation.slice(0, 22), 156, 62);

  ctx.fillStyle = '#d1fae5';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(`↑ NEXT: ${nextTarget.slice(0, 24)}`, 28, 134);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('LEFT-HAND DRIVE · FOLLOW LANE SIGNALS', 28, 200);

  return finalizeTexture(c, maxAniso, 1, 1, true);
}

function drawLiveryEmblem(
  ctx: CanvasRenderingContext2D,
  pattern: string,
  cx: number,
  cy: number,
  radius: number,
  primary: string,
  accent: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (pattern === 'sakura_blossom') {
    // 5-petal cherry blossom crest
    for (let p = 0; p < 5; p++) {
      ctx.save();
      ctx.rotate((p / 5) * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.52, radius * 0.28, radius * 0.48, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fbcfe8';
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
  } else if (pattern === 'eagle_flame_wing') {
    // Stylized soaring golden eagle wings
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-radius * 1.1, radius * 0.2);
    ctx.lineTo(-radius * 0.2, -radius * 0.75);
    ctx.lineTo(radius * 1.15, -radius * 0.35);
    ctx.lineTo(radius * 0.35, radius * 0.05);
    ctx.lineTo(radius * 0.85, radius * 0.45);
    ctx.lineTo(-radius * 0.15, radius * 0.2);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'shohagh_star_slash') {
    // 5-point crimson/gold star emblem
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? radius * 0.95 : radius * 0.42;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (pattern === 'imperial_royal_crown') {
    // Royal crown crest
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.85, radius * 0.45);
    ctx.lineTo(-radius * 0.95, -radius * 0.45);
    ctx.lineTo(-radius * 0.35, 0);
    ctx.lineTo(0, -radius * 0.75);
    ctx.lineTo(radius * 0.35, 0);
    ctx.lineTo(radius * 0.95, -radius * 0.45);
    ctx.lineTo(radius * 0.85, radius * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-radius * 0.85, radius * 0.52, radius * 1.7, radius * 0.2);
  } else if (pattern === 'green_line_racing') {
    // Twin racing leaf badge
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(-radius * 0.16, 0, radius * 0.44, radius * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(radius * 0.2, 0.08 * radius, radius * 0.36, radius * 0.18, 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Modern diamond / wing badge
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.88);
    ctx.lineTo(radius * 0.88, 0);
    ctx.lineTo(0, radius * 0.88);
    ctx.lineTo(-radius * 0.88, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

export function createBusLiveryTexture(
  bus: BusModel,
  maxAniso: number,
  routeLabel = 'DHAKA ⇄ BARISHAL',
  highRes = true
): THREE.CanvasTexture {
  const W = highRes ? 4096 : 2048;
  const H = highRes ? 2048 : 1024;
  const s = W / 2048;
  const [c, ctx] = makeCanvas(W, H);
  ctx.scale(s, s);

  const pattern = bus.liveryPattern ?? 'jetbus_swoosh';
  const effectiveRoute = bus.routeCorridor && routeLabel === 'DHAKA ⇄ CHATTOGRAM'
    ? bus.routeCorridor
    : routeLabel;

  // Base pearlescent upper & metallic lower coat
  const topGrad = ctx.createLinearGradient(0, 0, 0, 580);
  topGrad.addColorStop(0, bus.secondaryColor);
  topGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 2048, 1024);

  const bodyGrad = ctx.createLinearGradient(0, 430, 0, 1024);
  bodyGrad.addColorStop(0, bus.primaryColor);
  bodyGrad.addColorStop(0.7, bus.primaryColor);
  bodyGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 440, 2048, 584);

  // Fine metallic paint flake sheen
  for (let i = 0; i < 6500; i++) {
    const fx = hash2d(i, 91) * 2048;
    const fy = hash2d(i, 92) * 1024;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.032)';
    ctx.fillRect(fx, fy, 2, 2);
  }

  // Distinct company graphic designs per Dhaka-Barishal operator
  if (pattern === 'hanif_classic_arc') {
    // Classic Hanif Crimson-Red Sweep + Royal Navy & Gold Ribbon
    ctx.fillStyle = '#fef9f2';
    ctx.fillRect(0, 0, 2048, 495);
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.bezierCurveTo(420, 520, 760, 230, 1340, 205);
    ctx.lineTo(2048, 205);
    ctx.lineTo(2048, 520);
    ctx.closePath();
    ctx.fillStyle = '#b91c1c';
    ctx.fill();

    // Royal blue + gold accent dual arc
    ctx.beginPath();
    ctx.moveTo(0, 488);
    ctx.bezierCurveTo(420, 488, 760, 198, 1340, 174);
    ctx.lineTo(2048, 174);
    ctx.lineTo(2048, 202);
    ctx.lineTo(1340, 202);
    ctx.bezierCurveTo(760, 228, 420, 514, 0, 514);
    ctx.closePath();
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 534, 2048, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 558, 2048, 8);
  } else if (pattern === 'sakura_blossom') {
    // Pearl White Upper + Sakura Rose-Pink Lower + Magenta/Jade Flowing Wave + Blossom Petals
    ctx.fillStyle = '#fff5f7';
    ctx.fillRect(0, 0, 2048, 520);
    ctx.beginPath();
    ctx.moveTo(0, 500);
    ctx.bezierCurveTo(500, 340, 960, 560, 1540, 290);
    ctx.bezierCurveTo(1760, 190, 1920, 210, 2048, 230);
    ctx.lineTo(2048, 560);
    ctx.lineTo(0, 560);
    ctx.closePath();
    ctx.fillStyle = '#db2777';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.bezierCurveTo(500, 310, 960, 530, 1540, 260);
    ctx.lineTo(1560, 286);
    ctx.bezierCurveTo(960, 558, 500, 338, 0, 496);
    ctx.closePath();
    ctx.fillStyle = '#10b981';
    ctx.fill();

    // Scattered Cherry Blossoms along body flank
    drawLiveryEmblem(ctx, pattern, 1690, 620, 74, bus.primaryColor, bus.accentColor);
    drawLiveryEmblem(ctx, pattern, 1460, 460, 46, bus.primaryColor, bus.accentColor);
    drawLiveryEmblem(ctx, pattern, 1860, 440, 38, bus.primaryColor, bus.accentColor);
  } else if (pattern === 'labiba_emerald_ribbon') {
    // Crisp White + Deep Emerald Diagonal Speed Ribbons + Burnt Orange Arrow Blades
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 2048, 470);
    for (let k = 0; k < 3; k++) {
      const xOff = 380 + k * 210;
      ctx.beginPath();
      ctx.moveTo(xOff, 540);
      ctx.lineTo(xOff + 250, 160);
      ctx.lineTo(xOff + 365, 160);
      ctx.lineTo(xOff + 115, 540);
      ctx.closePath();
      ctx.fillStyle = k === 1 ? '#f97316' : '#047857';
      ctx.fill();
    }
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 536, 2048, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 558, 2048, 8);
  } else if (pattern === 'shohagh_star_slash') {
    // Deep Forest Green + Silver Pearl + Iconic Crimson Diagonal Slash + Golden Star Crest
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 2048, 490);
    ctx.beginPath();
    ctx.moveTo(0, 490);
    ctx.lineTo(820, 490);
    ctx.lineTo(1260, 145);
    ctx.lineTo(2048, 145);
    ctx.lineTo(2048, 520);
    ctx.lineTo(0, 520);
    ctx.closePath();
    ctx.fillStyle = '#064e3b';
    ctx.fill();

    // Bright Crimson Diagonal Speed Slash
    ctx.beginPath();
    ctx.moveTo(560, 540);
    ctx.lineTo(1060, 140);
    ctx.lineTo(1220, 140);
    ctx.lineTo(720, 540);
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 538, 2048, 14);
    drawLiveryEmblem(ctx, pattern, 1780, 390, 70, bus.primaryColor, '#dc2626');
  } else if (pattern === 'icon_navy_chevron') {
    // Midnight Navy + Metallic Silver + Bold Gold Geometric Chevrons
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 2048, 455);
    ctx.fillStyle = '#0f274a';
    ctx.fillRect(0, 455, 2048, 569);

    for (let k = 0; k < 4; k++) {
      const cx = 860 + k * 210;
      ctx.beginPath();
      ctx.moveTo(cx, 540);
      ctx.lineTo(cx + 120, 340);
      ctx.lineTo(cx, 150);
      ctx.lineTo(cx + 88, 150);
      ctx.lineTo(cx + 208, 340);
      ctx.lineTo(cx + 88, 540);
      ctx.closePath();
      ctx.fillStyle = k % 2 === 0 ? '#eab308' : '#1e3a8a';
      ctx.fill();
    }
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 544, 2048, 14);
  } else if (pattern === 'green_line_racing') {
    // British Racing Green + Crisp White + Sunburst Twin Racing Stripes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 2048, 445);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 445, 2048, 579);

    // Twin dynamic racing stripes sweeping up toward rear engine cowl
    ctx.beginPath();
    ctx.moveTo(0, 445);
    ctx.lineTo(1380, 445);
    ctx.lineTo(1760, 145);
    ctx.lineTo(2048, 145);
    ctx.lineTo(2048, 240);
    ctx.lineTo(1810, 240);
    ctx.lineTo(1430, 535);
    ctx.lineTo(0, 535);
    ctx.closePath();
    ctx.fillStyle = '#22c55e';
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 535, 2048, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 558, 2048, 10);
    drawLiveryEmblem(ctx, pattern, 1790, 430, 68, '#14532d', '#facc15');
  } else if (pattern === 'eagle_flame_wing') {
    // Obsidian Jet Black + Metallic Silver + Burnt Gold Eagle Flame Wing Graphic
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 2048, 460);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 460, 2048, 564);

    // Sweeping golden-orange flame blades
    ctx.beginPath();
    ctx.moveTo(140, 550);
    ctx.bezierCurveTo(640, 520, 1180, 390, 1980, 140);
    ctx.lineTo(2048, 210);
    ctx.bezierCurveTo(1360, 450, 740, 565, 140, 575);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(320, 578);
    ctx.bezierCurveTo(860, 550, 1340, 440, 2048, 290);
    ctx.lineTo(2048, 345);
    ctx.bezierCurveTo(1360, 495, 860, 590, 320, 602);
    ctx.closePath();
    ctx.fillStyle = '#ef4444';
    ctx.fill();

    drawLiveryEmblem(ctx, pattern, 1750, 450, 82, '#111827', '#f59e0b');
  } else if (pattern === 'tisha_sky_wave') {
    // Cobalt Sky Blue + Snow White + Tangerine Flame Wave
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 2048, 490);
    ctx.beginPath();
    ctx.moveTo(0, 490);
    ctx.bezierCurveTo(520, 360, 1020, 560, 1680, 260);
    ctx.lineTo(2048, 210);
    ctx.lineTo(2048, 540);
    ctx.lineTo(0, 540);
    ctx.closePath();
    ctx.fillStyle = '#0369a1';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 538);
    ctx.bezierCurveTo(620, 430, 1140, 595, 2048, 340);
    ctx.lineTo(2048, 395);
    ctx.bezierCurveTo(1140, 635, 620, 480, 0, 570);
    ctx.closePath();
    ctx.fillStyle = '#fb923c';
    ctx.fill();
  } else if (pattern === 'saintmartin_ocean_horizon') {
    // Ocean Turquoise + Aqua Mist + Coral Sunset Horizon Stripes
    ctx.fillStyle = '#ecfeff';
    ctx.fillRect(0, 0, 2048, 470);
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(0, 470, 2048, 554);

    for (const [yOff, col, thick] of [
      [430, '#06b6d4', 28],
      [464, '#f43f5e', 24],
      [494, '#fbbf24', 14],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(0, yOff + 50);
      ctx.bezierCurveTo(680, yOff - 55, 1340, yOff + 65, 2048, yOff - 40);
      ctx.lineTo(2048, yOff - 40 + thick);
      ctx.bezierCurveTo(1340, yOff + 65 + thick, 680, yOff - 55 + thick, 0, yOff + 50 + thick);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }
    drawLiveryEmblem(ctx, pattern, 1790, 395, 58, bus.primaryColor, '#f43f5e');
  } else if (pattern === 'imperial_royal_crown') {
    // Deep Burgundy Wine + Champagne Cream + Imperial Metallic Gold Crown Ribbon
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(0, 0, 2048, 430);
    ctx.fillStyle = '#6b1026';
    ctx.fillRect(0, 430, 2048, 594);

    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 432, 2048, 18);
    ctx.fillRect(0, 548, 2048, 14);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 456, 2048, 6);

    drawLiveryEmblem(ctx, pattern, 1780, 330, 68, '#6b1026', '#eab308');
  } else {
    // Classic Jetbus Bezier Coach Swoosh (for legacy fleet)
    ctx.beginPath();
    ctx.moveTo(0, 540);
    ctx.bezierCurveTo(460, 540, 620, 495, 860, 280);
    ctx.bezierCurveTo(1080, 95, 1340, 140, 2048, 150);
    ctx.lineTo(2048, 490);
    ctx.lineTo(0, 490);
    ctx.closePath();
    ctx.fillStyle = bus.primaryColor;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.bezierCurveTo(540, 465, 760, 395, 1040, 175);
    ctx.lineTo(1160, 175);
    ctx.bezierCurveTo(860, 435, 620, 515, 0, 512);
    ctx.closePath();
    ctx.fillStyle = bus.accentColor;
    ctx.fill();

    ctx.fillStyle = bus.accentColor;
    ctx.fillRect(0, 554, 2048, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 574, 2048, 6);
  }

  // Crisp Coach Branding Typography (high-contrast plaque behind company lettering for readability)
  const darkUpper = pattern === 'eagle_flame_wing';
  ctx.fillStyle = darkUpper ? '#f8fafc' : '#0f172a';
  ctx.font = 'bold 82px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(bus.companyName.toUpperCase(), 116, 338);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(bus.companyName.toUpperCase(), 112, 334);

  ctx.fillStyle = bus.accentColor;
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(bus.bnCompanyName, 114, 412);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 33px sans-serif';
  ctx.fillText(
    `${bus.chassis.toUpperCase()}  •  ${bus.isSleeper ? 'ROYAL SLEEPER AC' : bus.isAC ? 'BUSINESS LUXURY AC' : 'DHAKA–BARISHAL EXPRESS'}`,
    112,
    650
  );

  // Spec badge near rear engine bay
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(112, 682, 310, 46);
  ctx.strokeStyle = bus.accentColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(112, 682, 310, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(`${bus.horsePower} HP • ${bus.isAC ? 'CLIMATE AC' : 'AIR SUSPENSION'}`, 128, 712);

  // Detailed lower luggage bay doors, panel seams, piano hinges & chrome latches
  ctx.strokeStyle = 'rgba(0,0,0,0.62)';
  ctx.lineWidth = 6;
  for (let x = 490; x <= 1420; x += 248) {
    ctx.strokeRect(x, 608, 234, 344);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 6, 614, 222, 332);
    ctx.strokeStyle = 'rgba(0,0,0,0.62)';
    ctx.lineWidth = 6;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 92, 872, 50, 22);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x + 100, 878, 34, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + 105, 974, 24, 10);
  }

  // Rear engine vent shadow louver marks
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
    ctx.fillRect(118, 766 + i * 26, 220, 12);
  }

  // LED Route Marquee Plate
  ctx.fillStyle = '#090d16';
  ctx.fillRect(1236, 250, 692, 92);
  ctx.strokeStyle = bus.accentColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(1236, 250, 692, 92);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(effectiveRoute.slice(0, 26), 1582, 310);

  const tex = finalizeTexture(c, maxAniso, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * High-contrast front forehead & rear engine-fascia branding plaque texture
 * displaying company emblem, English name & Bengali branding on every coach.
 */
export function createCoachBrandPlaqueTexture(
  bus: BusModel,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, bus.primaryColor);
  grad.addColorStop(1, '#0b101b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = bus.accentColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  drawLiveryEmblem(
    ctx,
    bus.liveryPattern ?? 'jetbus_swoosh',
    58,
    64,
    30,
    bus.primaryColor,
    bus.accentColor
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(bus.companyName.toUpperCase().slice(0, 20), 104, 58);

  ctx.fillStyle = bus.accentColor;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`${bus.bnCompanyName} • ${bus.isAC ? 'AC' : 'EXPRESS'}`, 104, 96);

  const tex = finalizeTexture(c, maxAniso, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createLicensePlateTexture(plateText: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  // Top registration header band
  ctx.fillStyle = '#065f46';
  ctx.fillRect(16, 16, 480, 32);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BANGLADESH TRANSPORT AUTHORITY • COACH', 256, 39);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px monospace';
  ctx.fillText(plateText.slice(0, 18), 256, 98);

  // Corner mounting bolts
  ctx.fillStyle = '#94a3b8';
  for (const [bx, by] of [[28, 28], [484, 28], [28, 100], [484, 100]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeTexture(c, maxAniso, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createDestinationBoardTexture(routeText: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 32px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(routeText.slice(0, 24), 256, 60);
  return finalizeTexture(c, maxAniso, 1, 1, true);
}

/**
 * District Welcome Arch Banner Texture (Bilingual Bangla + English)
 */
export function createDistrictGateTexture(
  districtName: string,
  bnName: string,
  division: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#065f46');
  grad.addColorStop(0.5, '#047857');
  grad.addColorStop(1, '#065f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Red-green Bangladesh heritage accent band
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 1024, 20);
  ctx.fillRect(0, 236, 1024, 20);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 24, 1000, 208);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`স্বাগতম · ${bnName} জেলায় প্রবেশ`, 512, 98);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`WELCOME TO ${districtName.toUpperCase()} DISTRICT`, 512, 162);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`${division} DIVISION · DRIVE SAFE · সড়ক ও জনপথ অধিদপ্তর`, 512, 208);

  const tex = finalizeTexture(c, maxAniso, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Bilingual green RHD roadside km & destination signboard
 */
export function createBilingualHighwaySignTexture(
  enTitle: string,
  bnTitle: string,
  distanceLabel: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(bnTitle.slice(0, 24), 256, 76);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(enTitle.toUpperCase().slice(0, 24), 256, 134);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(100, 164, 312, 54);
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(distanceLabel.slice(0, 20), 256, 200);

  const tex = finalizeTexture(c, maxAniso, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

