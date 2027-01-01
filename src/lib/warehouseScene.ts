import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  BasementQuadrantId,
  BuildingVisibilityMode,
} from '../types/inventory';

export interface QuadrantMeta {
  id: BasementQuadrantId;
  label: string;
  shortLabel: string;
  color: string;
  hex: number;
  defaultRackCode: string;
  defaultGavetaCode: string;
  level: 'lower' | 'upper';
  aboveId?: BasementQuadrantId;
  /** World center of the quadrant floor pad */
  center: [number, number, number];
  /** World anchor for the floating HTML label */
  labelAnchor: [number, number, number];
  /** Recommended camera position when focusing this quadrant */
  focusCam: [number, number, number];
  /** Recommended OrbitControls target when focusing this quadrant */
  focusTarget: [number, number, number];
}

export const FLOOR_BASE_Y = 0;
export const BASEMENT_FLOOR_Y = -3.6;
export const UPPER_FLOOR_Y = 0.08;
export const BASEMENT_WALL_TOP_Y = -0.35;
export const BUILDING_W = 14;
export const BUILDING_D = 14;

export const DEFAULT_CAMERA_POS: [number, number, number] = [21, 16, 25];
export const DEFAULT_CAMERA_TARGET: [number, number, number] = [0, 3.0, 0];

export const BASEMENT_QUADRANTS: QuadrantMeta[] = [
  {
    id: 'sotano1',
    label: 'Sótano 1',
    shortLabel: 'S1',
    color: '#8B5CF6',
    hex: 0x8b5cf6,
    defaultRackCode: 'SR01',
    defaultGavetaCode: 'SG01',
    level: 'lower',
    center: [3.4, BASEMENT_FLOOR_Y, 3.4],
    labelAnchor: [3.4, -0.55, 3.4],
    focusCam: [10.5, 4.2, 13.5],
    focusTarget: [3.4, -2.3, 3.4],
  },
  {
    id: 'sotano2',
    label: 'Sótano 2',
    shortLabel: 'S2',
    color: '#38BDF8',
    hex: 0x38bdf8,
    defaultRackCode: 'SR02',
    defaultGavetaCode: 'SG02',
    level: 'lower',
    center: [-3.4, BASEMENT_FLOOR_Y, 3.4],
    labelAnchor: [-3.4, -0.55, 3.4],
    focusCam: [-10.5, 4.2, 13.5],
    focusTarget: [-3.4, -2.3, 3.4],
  },
  {
    id: 'sotano3',
    label: 'Sótano 3',
    shortLabel: 'S3',
    color: '#10B981',
    hex: 0x10b981,
    defaultRackCode: 'SR03',
    defaultGavetaCode: 'SG03',
    level: 'lower',
    center: [-3.4, BASEMENT_FLOOR_Y, -3.4],
    labelAnchor: [-3.4, -0.55, -3.4],
    focusCam: [-10.5, 4.2, -13.5],
    focusTarget: [-3.4, -2.3, -3.4],
  },
  {
    id: 'sotano4',
    label: 'Sótano 4',
    shortLabel: 'S4',
    color: '#F59E0B',
    hex: 0xf59e0b,
    defaultRackCode: 'SR04',
    defaultGavetaCode: 'SG04',
    level: 'lower',
    center: [3.4, BASEMENT_FLOOR_Y, -3.4],
    labelAnchor: [3.4, -0.55, -3.4],
    focusCam: [10.5, 4.2, -13.5],
    focusTarget: [3.4, -2.3, -3.4],
  },
  {
    id: 'sotano5',
    label: 'Sótano 5',
    shortLabel: 'S5',
    color: '#EC4899',
    hex: 0xec4899,
    defaultRackCode: 'SR05',
    defaultGavetaCode: 'SG05',
    level: 'upper',
    aboveId: 'sotano1',
    center: [3.4, UPPER_FLOOR_Y, 3.4],
    labelAnchor: [3.4, UPPER_FLOOR_Y + 3.0, 3.4],
    focusCam: [11.5, 7.6, 13.8],
    focusTarget: [3.4, UPPER_FLOOR_Y + 1.25, 3.4],
  },
  {
    id: 'sotano6',
    label: 'Sótano 6',
    shortLabel: 'S6',
    color: '#6366F1',
    hex: 0x6366f1,
    defaultRackCode: 'SR06',
    defaultGavetaCode: 'SG06',
    level: 'upper',
    aboveId: 'sotano4',
    center: [3.4, UPPER_FLOOR_Y, -3.4],
    labelAnchor: [3.4, UPPER_FLOOR_Y + 3.0, -3.4],
    focusCam: [11.5, 7.6, -13.8],
    focusTarget: [3.4, UPPER_FLOOR_Y + 1.25, -3.4],
  },
];

export const QUADRANT_MAP: Record<BasementQuadrantId, QuadrantMeta> = {
  sotano1: BASEMENT_QUADRANTS[0],
  sotano2: BASEMENT_QUADRANTS[1],
  sotano3: BASEMENT_QUADRANTS[2],
  sotano4: BASEMENT_QUADRANTS[3],
  sotano5: BASEMENT_QUADRANTS[4],
  sotano6: BASEMENT_QUADRANTS[5],
};

export interface UpperLevelVisibility {
  sotano5: boolean;
  sotano6: boolean;
}

export interface ProjectedLabelPosition {
  id: BasementQuadrantId;
  x: number;
  y: number;
  visible: boolean;
}

export interface WarehouseSceneOptions {
  container: HTMLElement;
  onSelectQuadrant: (id: BasementQuadrantId | null) => void;
  onHoverQuadrant?: (id: BasementQuadrantId | null) => void;
  onProjectLabels?: (positions: ProjectedLabelPosition[]) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface WarehouseSceneController {
  setBuildingMode: (mode: BuildingVisibilityMode) => void;
  setUpperVisibility: (visibility: UpperLevelVisibility) => void;
  setSelectedQuadrant: (id: BasementQuadrantId | null) => void;
  setHighlightedQuadrants: (ids: BasementQuadrantId[]) => void;
  focusQuadrant: (id: BasementQuadrantId) => void;
  resetCamera: () => void;
  dispose: () => void;
}

const detectSoftwareGl = (gl: WebGLRenderingContext | WebGL2RenderingContext): boolean => {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    return /swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(rendererStr);
  } catch {
    return false;
  }
};

function createBrickTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const c = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const b = bumpCanvas.getContext('2d')!;

  // Mortar base
  c.fillStyle = '#B87A56';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#404040';
  b.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const brickH = size / rows;
  const brickW = size / cols;
  const mortar = 2;

  // Deterministic pseudo-random helper
  const hash = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : brickW / 2;
    for (let col = -1; col <= cols; col++) {
      const rnd = hash(col + 10, r + 3);
      const baseR = Math.round(205 + (rnd - 0.5) * 28);
      const baseG = Math.round(118 + (rnd - 0.5) * 20);
      const baseB = Math.round(70 + (rnd - 0.5) * 16);

      const x = col * brickW + offset + mortar / 2;
      const y = r * brickH + mortar / 2;
      const w = brickW - mortar;
      const h = brickH - mortar;

      c.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      c.fillRect(x, y, w, h);

      // Subtle vertical weathering inside brick
      c.fillStyle = `rgba(255,220,190,${0.05 + rnd * 0.06})`;
      c.fillRect(x, y, w, 3);
      c.fillStyle = `rgba(90,38,18,${0.06 + (1 - rnd) * 0.06})`;
      c.fillRect(x, y + h - 3, w, 3);

      const bv = Math.round(190 + (rnd - 0.5) * 45);
      b.fillStyle = `rgb(${bv},${bv},${bv})`;
      b.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

function createGarageDoorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ECECE8';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal door sections
  const sections = 4;
  const secH = h / sections;
  for (let s = 0; s < sections; s++) {
    const sy = s * secH;
    // Seam line between panels
    ctx.fillStyle = '#CACAC4';
    ctx.fillRect(0, sy, w, 2);

    // 2 raised panels per section (matches attached street photo)
    const padX = 20;
    const gapX = 22;
    const panelW = (w - padX * 2 - gapX) / 2;
    const panelH = secH - 28;
    for (let c = 0; c < 2; c++) {
      const px = padX + c * (panelW + gapX);
      const py = sy + 14;
      ctx.strokeStyle = '#C9C9C2';
      ctx.lineWidth = 3;
      ctx.strokeRect(px, py, panelW, panelH);

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, panelW - 6, panelH - 6);

      ctx.fillStyle = '#F3F3F0';
      ctx.fillRect(px + 4, py + 4, panelW - 8, panelH - 8);
    }
  }

  // Tiny red prohibition decal centered near top (subtle authentic detail)
  ctx.strokeStyle = '#B84B39';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, 34, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 5, 29);
  ctx.lineTo(w / 2 + 5, 39);
  ctx.stroke();

  // Outer door frame shadow
  ctx.strokeStyle = '#B7B7B0';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWindowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark tinted greenish glass base (matches photo blinds tint)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#5A7B6D');
  grad.addColorStop(0.5, '#6C8F80');
  grad.addColorStop(1, '#4C6B5E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Horizontal venetian blind slats
  for (let y = 10; y < h - 10; y += 7) {
    ctx.fillStyle = 'rgba(232,240,235,0.62)';
    ctx.fillRect(10, y, w - 20, 3);
    ctx.fillStyle = 'rgba(30,48,40,0.35)';
    ctx.fillRect(10, y + 3, w - 20, 1.5);
  }

  // Diagonal light reflection across glass
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(w * 0.15, 0);
  ctx.lineTo(w * 0.42, 0);
  ctx.lineTo(w * 0.18, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // White aluminum window frame & sliding mullion bars
  ctx.strokeStyle = '#ECECE8';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.fillStyle = '#ECECE8';
  ctx.fillRect(w / 2 - 4, 0, 8, h);
  ctx.fillStyle = '#E0E0DC';
  ctx.fillRect(w * 0.25 - 2, 0, 4, h);
  ctx.fillRect(w * 0.75 - 2, 0, 4, h);

  // Inner dark shadow groove
  ctx.strokeStyle = '#2B3532';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBasementFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#191B26';
  ctx.fillRect(0, 0, size, size);

  // Concrete subtle grain
  for (let i = 0; i < 650; i++) {
    const x = ((i * 73) % size);
    const y = ((i * 197) % size);
    const alpha = 0.02 + (i % 5) * 0.008;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.6})`;
    ctx.fillRect(x, y, 4, 4);
  }

  // Architectural floor tile grid
  ctx.strokeStyle = 'rgba(148,163,184,0.14)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4B4C56';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#3A3B44';
  ctx.lineWidth = 3;
  for (let p = 0; p <= size; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(size, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildPalletRack(
  accentHex: number,
  shared: {
    postMat: THREE.MeshStandardMaterial;
    beamMat: THREE.MeshStandardMaterial;
    shelfMat: THREE.MeshStandardMaterial;
    boxMatA: THREE.MeshStandardMaterial;
    boxMatB: THREE.MeshStandardMaterial;
  },
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const rackW = 2.9;
  const rackD = 1.05;
  const rackH = 2.55;
  const postS = 0.085;

  const postGeo = trackGeo(new THREE.BoxGeometry(postS, rackH, postS));
  const footGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.16));

  const xOff = rackW / 2 - postS / 2;
  const zOff = rackD / 2 - postS / 2;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, shared.postMat);
      post.position.set(sx * xOff, rackH / 2, sz * zOff);
      group.add(post);

      const foot = new THREE.Mesh(footGeo, shared.postMat);
      foot.position.set(sx * xOff, 0.02, sz * zOff);
      group.add(foot);
    }

    // Side cross-bars
    for (const hy of [0.45, 1.3, 2.15]) {
      const brace = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.04, 0.04, rackD - postS)),
        shared.postMat,
      );
      brace.position.set(sx * xOff, hy, 0);
      group.add(brace);
    }
  }

  // 3 Shelf levels with beams, wire decks, and boxes
  const levels = [0.22, 1.08, 1.94];
  const beamGeo = trackGeo(new THREE.BoxGeometry(rackW, 0.09, 0.06));
  const deckGeo = trackGeo(new THREE.BoxGeometry(rackW - 0.12, 0.035, rackD - 0.1));
  const tagMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.25,
      roughness: 0.4,
      metalness: 0.2,
    }),
  );

  levels.forEach((ly, idx) => {
    const frontBeam = new THREE.Mesh(beamGeo, shared.beamMat);
    frontBeam.position.set(0, ly, zOff);
    group.add(frontBeam);

    const backBeam = new THREE.Mesh(beamGeo, shared.beamMat);
    backBeam.position.set(0, ly, -zOff);
    group.add(backBeam);

    const deck = new THREE.Mesh(deckGeo, shared.shelfMat);
    deck.position.set(0, ly + 0.04, 0);
    group.add(deck);

    // Subtle quadrant color label strip on front beam
    const strip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.55, 0.045, 0.02)),
      tagMat,
    );
    strip.position.set(-rackW / 2 + 0.48, ly, zOff + 0.035);
    group.add(strip);

    // Corrugated storage boxes seated cleanly on deck
    const boxY = ly + 0.058;
    const boxes =
      idx === 0
        ? [
            { x: -0.9, w: 0.72, h: 0.56, d: 0.68, mat: shared.boxMatA },
            { x: 0.0, w: 0.8, h: 0.46, d: 0.7, mat: shared.boxMatB },
            { x: 0.92, w: 0.68, h: 0.52, d: 0.66, mat: shared.boxMatA },
          ]
        : idx === 1
        ? [
            { x: -0.82, w: 0.64, h: 0.44, d: 0.62, mat: shared.boxMatB },
            { x: 0.1, w: 0.66, h: 0.5, d: 0.64, mat: shared.boxMatA },
            { x: 0.94, w: 0.56, h: 0.36, d: 0.58, mat: shared.boxMatB },
          ]
        : [
            { x: -0.65, w: 0.78, h: 0.42, d: 0.64, mat: shared.boxMatA },
            { x: 0.45, w: 0.68, h: 0.38, d: 0.62, mat: shared.boxMatB },
          ];

    for (const bx of boxes) {
      const boxMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bx.w, bx.h, bx.d)),
        bx.mat,
      );
      boxMesh.position.set(bx.x, boxY + bx.h / 2, 0);
      boxMesh.castShadow = true;
      boxMesh.receiveShadow = true;
      group.add(boxMesh);
    }
  });

  return group;
}

function buildGavetaBank(
  accentHex: number,
  shared: {
    bodyMat: THREE.MeshStandardMaterial;
    drawerMat: THREE.MeshStandardMaterial;
    handleMat: THREE.MeshStandardMaterial;
  },
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const w = 1.95;
  const h = 1.65;
  const d = 0.78;

  const body = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(w, h, d)),
    shared.bodyMat,
  );
  body.position.set(0, h / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Colored top header stripe matching quadrant identity
  const headerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.3,
      roughness: 0.35,
      metalness: 0.35,
    }),
  );
  const topTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(w + 0.03, 0.09, d + 0.03)),
    headerMat,
  );
  topTrim.position.set(0, h - 0.045, 0);
  group.add(topTrim);

  // 3 cols × 4 rows of modular drawers / gavetas
  const cols = 3;
  const rows = 4;
  const pad = 0.07;
  const cellW = (w - pad * (cols + 1)) / cols;
  const cellH = (h - 0.16 - pad * (rows + 1)) / rows;

  const drawerGeo = trackGeo(new THREE.BoxGeometry(cellW, cellH, 0.04));
  const handleGeo = trackGeo(new THREE.BoxGeometry(cellW * 0.45, 0.03, 0.045));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = -w / 2 + pad + cellW / 2 + c * (cellW + pad);
      const dy = pad + cellH / 2 + r * (cellH + pad);

      const drawer = new THREE.Mesh(drawerGeo, shared.drawerMat);
      drawer.position.set(dx, dy, d / 2 + 0.02);
      group.add(drawer);

      const handle = new THREE.Mesh(handleGeo, shared.handleMat);
      handle.position.set(dx, dy + cellH * 0.12, d / 2 + 0.055);
      group.add(handle);
    }
  }

  return group;
}

export function createWarehouseScene(
  options: WarehouseSceneOptions,
): WarehouseSceneController {
  const {
    container,
    onSelectQuadrant,
    onHoverQuadrant,
    onProjectLabels,
    onContextLost,
    onContextRestored,
  } = options;

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  const isSoftwareGl = detectSoftwareGl(renderer.getContext());

  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  // Resource trackers for clean unmount disposal
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Scene & Fog
  const scene = new THREE.Scene();
  const bgColor = new THREE.Color('#090A12');
  scene.background = bgColor;
  scene.fog = new THREE.FogExp2(0x090a12, 0.0095);

  // PMREM Studio environment (gives metals, glass, and terracotta realistic sheen)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(envRoom, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  envRoom.dispose();
  pmremGenerator.dispose();

  // Camera
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 220);
  camera.position.set(...DEFAULT_CAMERA_POS);

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...DEFAULT_CAMERA_TARGET);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.minDistance = 7;
  controls.maxDistance = 68;
  controls.maxPolarAngle = Math.PI * 0.54; // allows slightly low angle to inspect basement
  controls.minPolarAngle = 0.14;
  controls.update();

  // Lighting: cool sky hemisphere + warm key directional + violet rim back-light + interior basement fill
  const hemiLight = new THREE.HemisphereLight(0xb8c8f5, 0x262030, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
  keyLight.position.set(18, 28, 20);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 75;
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 22;
  keyLight.shadow.camera.bottom = -22;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x8b5cf6, 0.85);
  rimLight.position.set(-18, 12, -18);
  scene.add(rimLight);

  // Subtle basement internal fill so racks/gavetas read vividly even in Solid exterior mode
  const basementLight = new THREE.PointLight(0xe0e7ff, 18, 28, 1.2);
  basementLight.position.set(0, -1.2, 0);
  scene.add(basementLight);

  // ---------------------------------------------------------------------------
  // 1. ARCHITECTURAL GROUND PLANE (with rectangular hole over basement!)
  // ---------------------------------------------------------------------------
  const groundOuter = new THREE.Shape();
  const gHalf = 55;
  groundOuter.moveTo(-gHalf, -gHalf);
  groundOuter.lineTo(gHalf, -gHalf);
  groundOuter.lineTo(gHalf, gHalf);
  groundOuter.lineTo(-gHalf, gHalf);
  groundOuter.closePath();

  const holeHalfX = BUILDING_W / 2 + 0.15;
  const holeHalfZ = BUILDING_D / 2 + 0.15;
  const basementHole = new THREE.Path();
  basementHole.moveTo(-holeHalfX, -holeHalfZ);
  basementHole.lineTo(holeHalfX, -holeHalfZ);
  basementHole.lineTo(holeHalfX, holeHalfZ);
  basementHole.lineTo(-holeHalfX, holeHalfZ);
  basementHole.closePath();
  groundOuter.holes.push(basementHole);

  const groundGeo = trackGeo(new THREE.ShapeGeometry(groundOuter));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e1018,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.y = -0.04;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Subtle architectural grid lines around the building perimeter
  const grid = new THREE.GridHelper(90, 45, 0x26263d, 0x151624);
  grid.position.y = -0.03;
  // Slightly hide center lines crossing the cutaway hole via a mask? Better: keep grid outside via 4 subtle strips
  grid.visible = false;
  scene.add(grid);

  // Perimeter curb ring + concrete driveway apron in front (+Z)
  const sidewalkTex = trackTex(createSidewalkTexture(maxAnisotropy));
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const apron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W + 2.4, 0.12, 3.6)),
    sidewalkMat,
  );
  apron.position.set(0, -0.06, BUILDING_D / 2 + 1.95);
  apron.receiveShadow = true;
  scene.add(apron);

  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x333443,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  const curb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W + 2.4, 0.16, 0.3)),
    curbMat,
  );
  curb.position.set(0, -0.05, BUILDING_D / 2 + 3.9);
  scene.add(curb);

  // Subtle violet reference border around the building cutaway opening
  const rimPts = [
    new THREE.Vector3(-holeHalfX, -0.02, -holeHalfZ),
    new THREE.Vector3(holeHalfX, -0.02, -holeHalfZ),
    new THREE.Vector3(holeHalfX, -0.02, holeHalfZ),
    new THREE.Vector3(-holeHalfX, -0.02, holeHalfZ),
  ];
  const openingBorder = new THREE.LineLoop(
    trackGeo(new THREE.BufferGeometry().setFromPoints(rimPts)),
    trackMat(new THREE.LineBasicMaterial({ color: 0x3a3756 })),
  );
  scene.add(openingBorder);

  // ---------------------------------------------------------------------------
  // 2. BASEMENT CUTAWAY LEVEL (4 quadrants forming a cross + Racks + Gavetas)
  // ---------------------------------------------------------------------------
  const basementGroup = new THREE.Group();
  scene.add(basementGroup);

  const floorTex = trackTex(createBasementFloorTexture(maxAnisotropy));
  const basementSlabMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.85,
      metalness: 0.12,
    }),
  );
  const basementSlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W + 0.3, 0.38, BUILDING_D + 0.3)),
    basementSlabMat,
  );
  basementSlab.position.y = BASEMENT_FLOOR_Y - 0.19;
  basementSlab.receiveShadow = true;
  basementGroup.add(basementSlab);

  // Structural cutaway retaining walls (half-height low rim on front/sides for clear inspection)
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e2c,
      roughness: 0.82,
      metalness: 0.1,
    }),
  );
  const wallH = BASEMENT_WALL_TOP_Y - BASEMENT_FLOOR_Y;
  const wallThick = 0.24;

  const backWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W + 0.3, wallH, wallThick)),
    wallMat,
  );
  backWall.position.set(0, BASEMENT_FLOOR_Y + wallH / 2, -BUILDING_D / 2 - 0.03);
  basementGroup.add(backWall);

  const leftWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, wallH * 0.72, BUILDING_D + 0.3)),
    wallMat,
  );
  leftWall.position.set(-BUILDING_W / 2 - 0.03, BASEMENT_FLOOR_Y + (wallH * 0.72) / 2, 0);
  basementGroup.add(leftWall);

  const rightWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, wallH * 0.72, BUILDING_D + 0.3)),
    wallMat,
  );
  rightWall.position.set(BUILDING_W / 2 + 0.03, BASEMENT_FLOOR_Y + (wallH * 0.72) / 2, 0);
  basementGroup.add(rightWall);

  const frontLip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W + 0.3, 0.35, wallThick)),
    wallMat,
  );
  frontLip.position.set(0, BASEMENT_FLOOR_Y + 0.175, BUILDING_D / 2 + 0.03);
  basementGroup.add(frontLip);

  // Central cross dividers (+) forming the 4 equal basement quadrants
  const crossMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f3349,
      roughness: 0.65,
      metalness: 0.22,
    }),
  );
  const crossH = 0.28;
  const crossW = 0.44;
  const crossX = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W - 0.1, crossH, crossW)),
    crossMat,
  );
  crossX.position.set(0, BASEMENT_FLOOR_Y + crossH / 2, 0);
  basementGroup.add(crossX);

  const crossZ = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(crossW, crossH, BUILDING_D - 0.1)),
    crossMat,
  );
  crossZ.position.set(0, BASEMENT_FLOOR_Y + crossH / 2, 0);
  basementGroup.add(crossZ);

  // Central structural column at cross intersection
  const coreCol = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, wallH + 0.1, 0.68)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b3f57,
        roughness: 0.6,
        metalness: 0.3,
      }),
    ),
  );
  coreCol.position.set(0, BASEMENT_FLOOR_Y + (wallH + 0.1) / 2, 0);
  coreCol.castShadow = true;
  basementGroup.add(coreCol);

  // Shared materials for racks and gavetas
  const rackShared = {
    postMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }),
    ),
    beamMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.35 }),
    ),
    shelfMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.55 }),
    ),
    boxMatA: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb68d60, roughness: 0.85, metalness: 0.02 }),
    ),
    boxMatB: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9b744b, roughness: 0.88, metalness: 0.02 }),
    ),
  };

  const gavetaShared = {
    bodyMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x24283b, roughness: 0.48, metalness: 0.55 }),
    ),
    drawerMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x323850, roughness: 0.42, metalness: 0.6 }),
    ),
    handleMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 }),
    ),
  };

  // Interactive quadrant visual handles
  interface QuadrantVisual {
    id: BasementQuadrantId;
    group: THREE.Group;
    level: 'lower' | 'upper';
    padMat: THREE.MeshStandardMaterial;
    frameMat: THREE.MeshStandardMaterial;
    glowMat: THREE.MeshBasicMaterial;
    hitMesh: THREE.Mesh;
  }

  const quadrantVisuals = new Map<BasementQuadrantId, QuadrantVisual>();
  const hitMeshes: THREE.Mesh[] = [];
  const qSize = 6.25;
  const mezzDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26293c,
      roughness: 0.52,
      metalness: 0.62,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const mezzColumnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3e445c,
      roughness: 0.4,
      metalness: 0.72,
    }),
  );
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.35,
      metalness: 0.78,
    }),
  );

  for (const q of BASEMENT_QUADRANTS) {
    const isUpper = q.level === 'upper';
    const qGroup = new THREE.Group();
    qGroup.position.set(q.center[0], q.center[1], q.center[2]);
    // Upper levels (Sótano 5 & Sótano 6) start hidden so they never obstruct the view by default
    if (isUpper) {
      qGroup.visible = false;
    }
    basementGroup.add(qGroup);

    // Elevated mezzanine steel deck, support columns, and safety guardrail for Sótano 5 & 6
    if (isUpper) {
      const deckSlab = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(qSize + 0.14, 0.14, qSize + 0.14)),
        mezzDeckMat,
      );
      deckSlab.position.y = -0.07;
      deckSlab.receiveShadow = true;
      qGroup.add(deckSlab);

      const colH = UPPER_FLOOR_Y - BASEMENT_FLOOR_Y - 0.1;
      const colGeo = trackGeo(new THREE.BoxGeometry(0.14, colH, 0.14));
      const cOff = qSize / 2 - 0.1;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const col = new THREE.Mesh(colGeo, mezzColumnMat);
          col.position.set(sx * cOff, -colH / 2 - 0.08, sz * cOff);
          qGroup.add(col);
        }
      }

      // Low perimeter safety rails on outer edges so mezzanine reads clearly as an upper floor
      const railH = 0.72;
      const railGeoX = trackGeo(new THREE.BoxGeometry(qSize, 0.045, 0.045));
      const railGeoZ = trackGeo(new THREE.BoxGeometry(0.045, 0.045, qSize));
      const rNorth = new THREE.Mesh(railGeoX, railMat);
      rNorth.position.set(0, railH, -qSize / 2 + 0.05);
      const rSouth = rNorth.clone();
      rSouth.position.z = qSize / 2 - 0.05;
      const rWest = new THREE.Mesh(railGeoZ, railMat);
      rWest.position.set(-qSize / 2 + 0.05, railH, 0);
      const rEast = rWest.clone();
      rEast.position.x = qSize / 2 - 0.05;
      qGroup.add(rNorth, rSouth, rWest, rEast);
    }

    // Colored floor pad
    const padMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: q.hex,
        emissive: q.hex,
        emissiveIntensity: 0.14,
        roughness: 0.72,
        metalness: 0.15,
        transparent: true,
        opacity: isUpper ? 0.36 : 0.34,
      }),
    );
    const pad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(qSize, 0.06, qSize)),
      padMat,
    );
    pad.position.y = 0.03;
    pad.receiveShadow = true;
    qGroup.add(pad);

    // Raised perimeter rim highlight frame around each quadrant
    const frameMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: q.hex,
        emissive: q.hex,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.25,
      }),
    );
    const barT = 0.12;
    const barH = 0.09;
    const north = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(qSize, barH, barT)), frameMat);
    north.position.set(0, barH / 2 + 0.02, -qSize / 2 + barT / 2);
    const south = north.clone();
    south.position.z = qSize / 2 - barT / 2;
    const west = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barT, barH, qSize)), frameMat);
    west.position.set(-qSize / 2 + barT / 2, barH / 2 + 0.02, 0);
    const east = west.clone();
    east.position.x = qSize / 2 - barT / 2;
    qGroup.add(north, south, west, east);

    // Soft additive vertical glow halo visible when selected / matched by search
    const glowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: q.hex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const haloH = isUpper ? 2.6 : 2.95;
    const haloGeo = trackGeo(new THREE.BoxGeometry(qSize + 0.08, haloH, qSize + 0.08));
    const halo = new THREE.Mesh(haloGeo, glowMat);
    halo.position.y = haloH / 2 + 0.05;
    qGroup.add(halo);

    // Realistic Pallet Rack (SR01–SR06) placed neatly toward back edge of quadrant
    const rack = buildPalletRack(q.hex, rackShared, trackGeo, trackMat);
    const isBackRow = q.center[2] < 0;
    const isRightCol = q.center[0] > 0;
    rack.position.set(isRightCol ? 0.5 : -0.5, 0.06, isBackRow ? -1.45 : -1.55);
    qGroup.add(rack);

    // Modular Gaveta Cabinet Bank (SG01–SG06) placed cleanly opposite aisle
    const gaveta = buildGavetaBank(q.hex, gavetaShared, trackGeo, trackMat);
    gaveta.position.set(isRightCol ? 1.55 : -1.55, 0.06, 1.55);
    gaveta.rotation.y = isRightCol ? -Math.PI / 2 : Math.PI / 2;
    qGroup.add(gaveta);

    // Invisible click/hover hit volume covering entire quadrant
    const hitMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(qSize, isUpper ? 2.6 : 2.9, qSize)),
      hitMat,
    );
    hitMesh.position.y = isUpper ? 1.3 : 1.45;
    hitMesh.userData.quadrantId = q.id;
    qGroup.add(hitMesh);
    hitMeshes.push(hitMesh);

    quadrantVisuals.set(q.id, {
      id: q.id,
      group: qGroup,
      level: q.level,
      padMat,
      frameMat,
      glowMat,
      hitMesh,
    });
  }

  // ---------------------------------------------------------------------------
  // 3. SIMPLIFIED 4-LEVEL ORANGE BUILDING EXTERIOR (from attached photos)
  // ---------------------------------------------------------------------------
  const buildingGroup = new THREE.Group();
  scene.add(buildingGroup);

  const exteriorMaterials: THREE.MeshStandardMaterial[] = [];
  const registerExtMat = (m: THREE.MeshStandardMaterial) => {
    trackMat(m);
    exteriorMaterials.push(m);
    return m;
  };

  const { map: brickMap, bumpMap: brickBump } = createBrickTextures(maxAnisotropy);
  trackTex(brickMap);
  trackTex(brickBump);
  brickMap.repeat.set(3.2, 2.8);
  brickBump.repeat.set(3.2, 2.8);

  const garageTex = trackTex(createGarageDoorTexture(maxAnisotropy));
  const windowTex = trackTex(createWindowTexture(maxAnisotropy));

  const brickMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      map: brickMap,
      bumpMap: brickBump,
      bumpScale: 0.06,
      roughness: 0.86,
      metalness: 0.02,
      color: 0xffffff,
    }),
  );

  const corniceMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      color: 0x878075,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );

  const frameStoneMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      color: 0xccc9c0,
      roughness: 0.75,
      metalness: 0.05,
    }),
  );

  const garageMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      map: garageTex,
      roughness: 0.55,
      metalness: 0.14,
    }),
  );

  const windowMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      map: windowTex,
      roughness: 0.22,
      metalness: 0.35,
    }),
  );

  const roofMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c5b59,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );

  const acUnitMat = registerExtMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8d6ce,
      roughness: 0.5,
      metalness: 0.2,
    }),
  );

  const buildingH = 11.4; // Ground (3.7) + P2 (3.7) + P3 (3.7) + cornice
  const mainBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W, buildingH, BUILDING_D)),
    brickMat,
  );
  mainBody.position.y = FLOOR_BASE_Y + buildingH / 2;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  buildingGroup.add(mainBody);

  // Horizontal grey-taupe stone cornice bands separating every level (matching photo)
  const corniceLevels = [3.7, 7.45, 11.3, 12.45];
  for (let i = 0; i < corniceLevels.length; i++) {
    const cy = corniceLevels[i];
    const thick = i === 3 ? 0.24 : 0.22;
    const band = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(BUILDING_W + 0.32, thick, BUILDING_D + 0.32)),
      corniceMat,
    );
    band.position.y = cy;
    band.castShadow = true;
    band.receiveShadow = true;
    buildingGroup.add(band);
  }

  // Top parapet wall (4th level roofline) + recessed flat roof slab + rooftop core
  const parapetH = 1.05;
  const pThick = 0.42;
  const frontParapet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W, parapetH, pThick)),
    brickMat,
  );
  frontParapet.position.set(0, buildingH + parapetH / 2, BUILDING_D / 2 - pThick / 2);
  const backParapet = frontParapet.clone();
  backParapet.position.z = -BUILDING_D / 2 + pThick / 2;
  const leftParapet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pThick, parapetH, BUILDING_D)),
    brickMat,
  );
  leftParapet.position.set(-BUILDING_W / 2 + pThick / 2, buildingH + parapetH / 2, 0);
  const rightParapet = leftParapet.clone();
  rightParapet.position.x = BUILDING_W / 2 - pThick / 2;
  buildingGroup.add(frontParapet, backParapet, leftParapet, rightParapet);

  const roofDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(BUILDING_W - 0.6, 0.2, BUILDING_D - 0.6)),
    roofMat,
  );
  roofDeck.position.set(0, buildingH + 0.1, 0);
  roofDeck.receiveShadow = true;
  buildingGroup.add(roofDeck);

  // Subtle rooftop stair/warehouse bulkhead inspired by the aerial view
  const roofBulkhead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 1.35, 3.6)),
    frameStoneMat,
  );
  roofBulkhead.position.set(-3.2, buildingH + 0.85, -3.1);
  roofBulkhead.castShadow = true;
  buildingGroup.add(roofBulkhead);

  // Ground floor: 4 white raised-panel garage doors along front facade (+Z)
  const doorW = 2.85;
  const doorH = 3.25;
  const doorSpacing = 3.32;
  const startDoorX = -((3 * doorSpacing) / 2);

  for (let i = 0; i < 4; i++) {
    const dx = startDoorX + i * doorSpacing;
    const doorMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(doorW, doorH, 0.12)),
      garageMat,
    );
    doorMesh.position.set(dx, doorH / 2 + 0.02, BUILDING_D / 2 + 0.04);
    doorMesh.castShadow = true;
    doorMesh.receiveShadow = true;
    buildingGroup.add(doorMesh);
  }

  // Classical light grey column on the left corner of the front facade (matches photo)
  const leftCol = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 3.55, 16)),
    frameStoneMat,
  );
  leftCol.position.set(-BUILDING_W / 2 - 0.08, 1.77, BUILDING_D / 2 + 0.12);
  buildingGroup.add(leftCol);

  const colCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.7, 0.22, 0.7)),
    frameStoneMat,
  );
  colCap.position.set(-BUILDING_W / 2 - 0.08, 3.55, BUILDING_D / 2 + 0.12);
  buildingGroup.add(colCap);

  // Upper 2 window floors (Level 2 & Level 3): 4 horizontal-blind windows each
  const winW = 2.42;
  const winH = 1.75;
  const winSpacing = 3.28;
  const startWinX = -((3 * winSpacing) / 2);
  const floorWinYs = [5.6, 9.35];

  for (const wy of floorWinYs) {
    for (let i = 0; i < 4; i++) {
      const wx = startWinX + i * winSpacing;
      // Stone outer trim casing
      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(winW + 0.26, winH + 0.26, 0.12)),
        frameStoneMat,
      );
      trim.position.set(wx, wy, BUILDING_D / 2 + 0.03);
      buildingGroup.add(trim);

      // Glazed window with blinds
      const win = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(winW, winH, 0.08)),
        windowMat,
      );
      win.position.set(wx, wy, BUILDING_D / 2 + 0.08);
      buildingGroup.add(win);
    }
  }

  // Two subtle mini-split AC condensers under outer windows of Level 2 (matches photo)
  for (const wx of [startWinX, startWinX + 3 * winSpacing]) {
    const ac = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.88, 0.56, 0.34)),
      acUnitMat,
    );
    ac.position.set(wx + (wx < 0 ? 0.35 : -0.35), 4.28, BUILDING_D / 2 + 0.2);
    buildingGroup.add(ac);
  }

  // Side walls secondary minimalist windows so rear/side orbits look architecturally finished
  for (const side of [-1, 1]) {
    for (const wy of floorWinYs) {
      for (const wz of [-3.6, 3.6]) {
        const sideWin = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.08, 1.55, 2.0)),
          windowMat,
        );
        sideWin.position.set(side * (BUILDING_W / 2 + 0.03), wy, wz);
        buildingGroup.add(sideWin);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. STATE, RAYCASTING, TRANSITIONS & COALESCED ON-DEMAND RENDER LOOP
  // ---------------------------------------------------------------------------
  let buildingMode: BuildingVisibilityMode = 'transparent';
  let selectedId: BasementQuadrantId | null = null;
  let hoveredId: BasementQuadrantId | null = null;
  let highlightedIds = new Set<BasementQuadrantId>();

  const applyBuildingMode = (mode: BuildingVisibilityMode) => {
    buildingMode = mode;
    if (mode === 'hidden') {
      buildingGroup.visible = false;
      return;
    }
    buildingGroup.visible = true;
    const isTrans = mode === 'transparent';
    for (const mat of exteriorMaterials) {
      mat.transparent = isTrans;
      mat.opacity = isTrans ? 0.2 : 1.0;
      mat.depthWrite = !isTrans;
      mat.needsUpdate = true;
    }
  };

  const updateQuadrantVisuals = () => {
    for (const [id, vis] of quadrantVisuals.entries()) {
      const isSelected = selectedId === id;
      const isMatch = highlightedIds.has(id);
      const isHovered = hoveredId === id;

      if (isSelected) {
        vis.padMat.opacity = 0.72;
        vis.padMat.emissiveIntensity = 0.55;
        vis.frameMat.emissiveIntensity = 1.45;
        vis.glowMat.opacity = 0.16;
      } else if (isMatch) {
        vis.padMat.opacity = 0.62;
        vis.padMat.emissiveIntensity = 0.48;
        vis.frameMat.emissiveIntensity = 1.25;
        vis.glowMat.opacity = 0.13;
      } else if (isHovered) {
        vis.padMat.opacity = 0.5;
        vis.padMat.emissiveIntensity = 0.34;
        vis.frameMat.emissiveIntensity = 0.9;
        vis.glowMat.opacity = 0.08;
      } else {
        vis.padMat.opacity = highlightedIds.size > 0 ? 0.18 : 0.34;
        vis.padMat.emissiveIntensity = highlightedIds.size > 0 ? 0.06 : 0.16;
        vis.frameMat.emissiveIntensity = highlightedIds.size > 0 ? 0.25 : 0.5;
        vis.glowMat.opacity = 0;
      }
    }
  };

  // Pre-allocated math helpers for zero-GC animation & projection
  const tempCamGoal = new THREE.Vector3(...DEFAULT_CAMERA_POS);
  const tempTargetGoal = new THREE.Vector3(...DEFAULT_CAMERA_TARGET);
  const tempProj = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let isTransitioning = false;
  let lastFrameTime = performance.now();
  let disposed = false;
  let contextLost = false;
  let pendingRaf = false;
  let afterDrawTimer: number | null = null;
  let drawToken = 0;

  const projectLabels = () => {
    if (!onProjectLabels) return;
    const rectW = renderer.domElement.clientWidth || container.clientWidth || 1;
    const rectH = renderer.domElement.clientHeight || container.clientHeight || 1;
    const positions: ProjectedLabelPosition[] = BASEMENT_QUADRANTS.map((q) => {
      const vis = quadrantVisuals.get(q.id);
      if (vis && !vis.group.visible) {
        return { id: q.id, x: 0, y: 0, visible: false };
      }
      tempProj.set(q.labelAnchor[0], q.labelAnchor[1], q.labelAnchor[2]);
      tempProj.project(camera);
      const inFront = tempProj.z >= -1 && tempProj.z <= 1;
      return {
        id: q.id,
        x: ((tempProj.x + 1) / 2) * rectW,
        y: (-(tempProj.y - 1) / 2) * rectH,
        visible:
          inFront &&
          tempProj.x >= -1.15 &&
          tempProj.x <= 1.15 &&
          tempProj.y >= -1.15 &&
          tempProj.y <= 1.15,
      };
    });
    onProjectLabels(positions);
  };

  const renderFrame = (now: number) => {
    if (disposed || contextLost) return;
    const dt = Math.min((now - lastFrameTime) / 1000, 0.08);
    lastFrameTime = now;

    let keepRendering = false;

    if (isTransitioning) {
      if (isSoftwareGl) {
        camera.position.copy(tempCamGoal);
        controls.target.copy(tempTargetGoal);
        isTransitioning = false;
      } else {
        const lambda = 6.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, tempCamGoal.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, tempCamGoal.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, tempCamGoal.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, tempTargetGoal.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, tempTargetGoal.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, tempTargetGoal.z, lambda, dt);

        if (
          camera.position.distanceTo(tempCamGoal) < 0.04 &&
          controls.target.distanceTo(tempTargetGoal) < 0.04
        ) {
          camera.position.copy(tempCamGoal);
          controls.target.copy(tempTargetGoal);
          isTransitioning = false;
        } else {
          keepRendering = true;
        }
      }
    }

    const dampedChanged = controls.update();
    if (dampedChanged && !isSoftwareGl) {
      keepRendering = true;
    }

    renderer.render(scene, camera);
    projectLabels();

    if (keepRendering) {
      requestRender();
    }
  };

  const requestRender = () => {
    if (disposed || contextLost || pendingRaf) return;
    pendingRaf = true;
    if (isSoftwareGl) {
      const token = ++drawToken;
      afterDrawTimer = window.setTimeout(() => {
        if (disposed || token !== drawToken) return;
        pendingRaf = false;
        renderFrame(performance.now());
      }, 16);
    } else {
      window.requestAnimationFrame((now) => {
        pendingRaf = false;
        renderFrame(now);
      });
    }
  };

  // Cancel camera transition whenever user grabs OrbitControls manually
  controls.addEventListener('start', () => {
    isTransitioning = false;
  });
  controls.addEventListener('change', () => {
    requestRender();
  });

  // Click vs drag discrimination for clean quadrant picking
  let pointerDownX = 0;
  let pointerDownY = 0;

  const updatePointer = (ev: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const handlePointerDown = (ev: PointerEvent) => {
    pointerDownX = ev.clientX;
    pointerDownY = ev.clientY;
  };

  const getActiveHitMeshes = () => hitMeshes.filter((m) => m.parent?.visible !== false);

  const handlePointerMove = (ev: PointerEvent) => {
    if (ev.buttons !== 0) return;
    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getActiveHitMeshes(), false);
    const nextHover =
      hits.length > 0
        ? (hits[0].object.userData.quadrantId as BasementQuadrantId)
        : null;
    if (nextHover !== hoveredId) {
      hoveredId = nextHover;
      renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      updateQuadrantVisuals();
      onHoverQuadrant?.(nextHover);
      requestRender();
    }
  };

  const handlePointerUp = (ev: PointerEvent) => {
    const dist = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
    if (dist > 6) return; // drag orbit, not a click

    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getActiveHitMeshes(), false);
    if (hits.length > 0) {
      const hitId = hits[0].object.userData.quadrantId as BasementQuadrantId;
      selectedId = hitId;
      updateQuadrantVisuals();
      onSelectQuadrant(hitId);
      requestRender();
    }
  };

  renderer.domElement.style.cursor = 'grab';
  renderer.domElement.addEventListener('pointerdown', handlePointerDown);
  renderer.domElement.addEventListener('pointermove', handlePointerMove);
  renderer.domElement.addEventListener('pointerup', handlePointerUp);

  // WebGL context loss/restore resilience
  const handleContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    onContextLost?.();
  };
  const handleContextRestored = () => {
    contextLost = false;
    onContextRestored?.();
    requestRender();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  // ResizeObserver for seamless layout changes (e.g., sidebar/drawer toggle)
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const nw = Math.max(container.clientWidth, 1);
    const nh = Math.max(container.clientHeight, 1);
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
    requestRender();
  });
  resizeObserver.observe(container);

  // Initial state & first frame
  applyBuildingMode(buildingMode);
  updateQuadrantVisuals();
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  renderFrame(performance.now());

  return {
    setBuildingMode(mode) {
      applyBuildingMode(mode);
      requestRender();
    },
    setUpperVisibility(visibility) {
      const s1 = quadrantVisuals.get('sotano1');
      const s4 = quadrantVisuals.get('sotano4');
      const s5 = quadrantVisuals.get('sotano5');
      const s6 = quadrantVisuals.get('sotano6');
      if (s5) s5.group.visible = visibility.sotano5;
      if (s1) s1.group.visible = !visibility.sotano5;
      if (s6) s6.group.visible = visibility.sotano6;
      if (s4) s4.group.visible = !visibility.sotano6;
      if (
        (hoveredId === 'sotano5' && !visibility.sotano5) ||
        (hoveredId === 'sotano1' && visibility.sotano5) ||
        (hoveredId === 'sotano6' && !visibility.sotano6) ||
        (hoveredId === 'sotano4' && visibility.sotano6)
      ) {
        hoveredId = null;
      }
      updateQuadrantVisuals();
      requestRender();
    },
    setSelectedQuadrant(id) {
      selectedId = id;
      updateQuadrantVisuals();
      requestRender();
    },
    setHighlightedQuadrants(ids) {
      highlightedIds = new Set(ids);
      updateQuadrantVisuals();
      requestRender();
    },
    focusQuadrant(id) {
      const q = QUADRANT_MAP[id];
      tempCamGoal.set(...q.focusCam);
      tempTargetGoal.set(...q.focusTarget);
      isTransitioning = true;
      requestRender();
    },
    resetCamera() {
      tempCamGoal.set(...DEFAULT_CAMERA_POS);
      tempTargetGoal.set(...DEFAULT_CAMERA_TARGET);
      isTransitioning = true;
      requestRender();
    },
    dispose() {
      disposed = true;
      if (afterDrawTimer !== null) window.clearTimeout(afterDrawTimer);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
