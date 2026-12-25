import * as THREE from 'three';

/**
 * Low-level procedural geometry & lifecycle utilities for standalone Pikachu VFX modules.
 * Contains ONLY pure math/mesh primitives (dynamic jagged ribbon builder, safe group cleanup,
 * curved bezier tube helper) — ZERO finished skill templates or shared visual effects!
 */


/** Jagged starburst / tapered crescent — no generic rings or sectors. */
export function splashGeo(r: number, arc = Math.PI * 2): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (arc < Math.PI * 1.9) {
    shape.absarc(0, 0, r, -arc / 2, arc / 2, false);
    shape.absarc(r * 0.38, 0, r * 0.82, arc / 2, -arc / 2, true);
  } else {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.68;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
  }
  return new THREE.ShapeGeometry(shape, 24);
}

export interface JaggedRibbonSpec {
  start: THREE.Vector3;
  end: THREE.Vector3;
  segments: number;
  jitter: number;
  width: number;
  color: string;
  opacity: number;
  archY?: number;
  taperEnds?: boolean;
}

export function buildJaggedRibbon(spec: JaggedRibbonSpec): THREE.Mesh {
  const {
    start,
    end,
    segments,
    jitter,
    width,
    color,
    opacity,
    archY = 0,
    taperEnds = true,
  } = spec;

  const pts: THREE.Vector3[] = [];
  const dir = new THREE.Vector3().subVectors(end, start);
  const perp = new THREE.Vector3(-dir.y, dir.x, 0);
  if (perp.lengthSq() < 0.0001) perp.set(1, 0, 0);
  perp.normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    const env = Math.sin(t * Math.PI);
    p.y += env * archY;
    if (i > 0 && i < segments) {
      const off = (Math.random() - 0.5) * 2 * jitter * (0.28 + 0.72 * env);
      const zOff = (Math.random() - 0.5) * jitter * 0.45 * env;
      p.addScaledVector(perp, off);
      p.z += zOff;
    }
    pts.push(p);
  }

  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t = i / (pts.length - 1);
    const w = taperEnds ? width * (0.3 + 0.7 * Math.sin(t * Math.PI)) : width;
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tang = new THREE.Vector3().subVectors(next, prev);
    const side = new THREE.Vector3(-tang.y, tang.x, 0);
    if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
    side.normalize();

    positions.push(
      p.x - side.x * w,
      p.y - side.y * w,
      p.z,
      p.x + side.x * w,
      p.y + side.y * w,
      p.z
    );
    if (i < pts.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

export function clearDynamicMeshes(g: THREE.Group): void {
  while (g.children.length > 0) {
    const ch = g.children[0];
    g.remove(ch);
    ch.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.LineSegments) {
        node.geometry.dispose();
        const m = node.material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else m.dispose();
      }
    });
  }
}

export interface BespokeVfxEffect {
  readonly group: THREE.Group;
  finished: boolean;
  update(dt: number, timeSec: number): void;
  dispose(): void;
}

/** Shared-geometry cache: bespoke effects used to build identical rings /
 *  puffs / strands on every cast and dispose them seconds later — steady
 *  allocation + GPU buffer churn that reads as occasional hitches on
 *  phones. Cached geometries are marked shared and never disposed. */
const geometryCache = new Map<string, THREE.BufferGeometry>();
export function cachedGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  let geo = geometryCache.get(key) as T | undefined;
  if (!geo) {
    geo = factory();
    geo.userData.sharedVfxGeometry = true;
    geometryCache.set(key, geo);
  }
  return geo;
}
/** Batch 29 material pool: bespoke effects built dozens of identical
 *  MeshBasicMaterials per cast and disposed them seconds later. Pooled
 *  instances are distinct while alive (per-part opacity fades still work)
 *  and returned here on dispose instead of GPU program churn. Opacity is
 *  boosted at creation (li: effects thicker/more obvious). */
const basicMatPool = new Map<string, THREE.MeshBasicMaterial[]>();
export function pooledBasicMaterial(color: string, opacity: number, additive = false): THREE.MeshBasicMaterial {
  const boosted = Math.min(1, opacity * 1.3 + 0.06);
  const key = `${color}|${boosted.toFixed(3)}|${additive ? 1 : 0}`;
  const bucket = basicMatPool.get(key);
  const mat = bucket?.pop();
  if (mat) { mat.opacity = boosted; return mat; }
  const fresh = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: boosted, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  fresh.userData.pooledBasicKey = key;
  return fresh;
}
function releaseBasicMaterial(mat: THREE.Material): boolean {
  const key = mat.userData.pooledBasicKey as string | undefined;
  if (!key) return false;
  let bucket = basicMatPool.get(key);
  if (!bucket) { bucket = []; basicMatPool.set(key, bucket); }
  if (bucket.length < 96) bucket.push(mat as THREE.MeshBasicMaterial);
  else mat.dispose();
  return true;
}

export function disposeEffectObject(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  root.traverse((n) => {
    if (n instanceof THREE.Mesh || n instanceof THREE.Line || n instanceof THREE.LineSegments) {
      if (!n.geometry.userData.sharedVfxGeometry && !seenGeo.has(n.geometry)) {
        seenGeo.add(n.geometry);
        n.geometry.dispose();
      }
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) {
        if (!seenMat.has(m)) { seenMat.add(m); if (!releaseBasicMaterial(m)) m.dispose(); }
      }
    }
  });
}
