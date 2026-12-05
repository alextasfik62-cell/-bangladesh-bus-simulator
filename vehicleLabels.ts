import * as THREE from 'three';

const LABEL_TEX_CACHE = new Map<string, THREE.CanvasTexture>();
const _projVec = new THREE.Vector3();

function getOrCreateLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${accentHex}`;
  const existing = LABEL_TEX_CACHE.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);

  // Clean dark translucent badge with crisp border
  ctx.fillStyle = 'rgba(11, 16, 23, 0.84)';
  ctx.beginPath();
  ctx.roundRect(14, 16, 484, 96, 18);
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  // Accent indicator strip
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(26, 28, 10, 72, 5);
  ctx.fill();

  // Vehicle name & model
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 31px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(title, 52, 48, 430);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, 52, 84, 430);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  LABEL_TEX_CACHE.set(key, tex);
  return tex;
}

export function createVehicleLabelSprite(
  title: string,
  subtitle: string,
  accentHex = '#38bdf8'
): THREE.Sprite {
  const tex = getOrCreateLabelTexture(title, subtitle, accentHex);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    sizeAttenuation: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 12;
  return sprite;
}

export interface LabelPlacementEntry {
  sprite: THREE.Sprite;
  worldPos: THREE.Vector3;
  baseHeight: number;
  distanceM: number;
}

/**
 * Updates 3D world-space vehicle labels with smooth distance scaling, distance culling,
 * and automatic screen-space anti-overlap staggering.
 */
export function updateWorldVehicleLabels(
  camera: THREE.Camera,
  entries: LabelPlacementEntry[],
  maxVisible = 10
): void {
  const active: Array<{
    entry: LabelPlacementEntry;
    ndcX: number;
    ndcY: number;
  }> = [];

  for (const entry of entries) {
    const d = entry.distanceM;
    if (d < 3.5 || d > 135) {
      entry.sprite.visible = false;
      continue;
    }

    _projVec.set(
      entry.worldPos.x,
      entry.worldPos.y + entry.baseHeight,
      entry.worldPos.z
    );
    _projVec.project(camera);

    if (_projVec.z > 1 || Math.abs(_projVec.x) > 1.05 || Math.abs(_projVec.y) > 1.05) {
      entry.sprite.visible = false;
      continue;
    }

    active.push({ entry, ndcX: _projVec.x, ndcY: _projVec.y });
  }

  // Prioritize closest vehicles first so nearby names stay crisp & lower-priority distant labels stagger/hide
  active.sort((a, b) => a.entry.distanceM - b.entry.distanceM);

  const placed: Array<{ x: number; y: number }> = [];
  let visibleCount = 0;

  for (const item of active) {
    if (visibleCount >= maxVisible) {
      item.entry.sprite.visible = false;
      continue;
    }

    let ndcY = item.ndcY;
    let extraHeight = 0;
    let hiddenByOverlap = false;

    for (const p of placed) {
      if (Math.abs(item.ndcX - p.x) < 0.19 && Math.abs(ndcY - p.y) < 0.068) {
        if (extraHeight < 1.8) {
          extraHeight += 1.05;
          ndcY += 0.072;
        } else {
          hiddenByOverlap = true;
          break;
        }
      }
    }

    if (hiddenByOverlap) {
      item.entry.sprite.visible = false;
      continue;
    }

    const d = item.entry.distanceM;
    const scaleH = THREE.MathUtils.clamp(d * 0.024, 0.58, 2.35);
    const scaleW = scaleH * 4.0;
    item.entry.sprite.scale.set(scaleW, scaleH, 1);
    item.entry.sprite.position.y = item.entry.baseHeight + extraHeight;

    const fade = d > 100 ? THREE.MathUtils.clamp(1 - (d - 100) / 35, 0.15, 1) : 1;
    (item.entry.sprite.material as THREE.SpriteMaterial).opacity = fade;
    item.entry.sprite.visible = true;

    placed.push({ x: item.ndcX, y: ndcY });
    visibleCount++;
  }
}
