import * as THREE from 'three';
import { getCharacter } from '../characters/registry';
import { ITEM_RADIUS, SHIELD_RADIUS } from '../core/rules';
import { GameStateSnapshot } from '../core/types';

/**
 * Live 3D Hitbox / Hurtbox / Shield / Item wireframe debugger.
 * Supports up to 4 active fighters, pooled attack/projectile hitboxes, and floating items.
 */
export class HitboxDebugger {
  readonly group = new THREE.Group();
  private hurtboxes: THREE.Mesh[] = [];
  private hitboxes: THREE.Mesh[] = [];
  private shields: THREE.Mesh[] = [];
  private itemBoxes: THREE.Mesh[] = [];
  private unitSphere: THREE.SphereGeometry;
  private unitBox: THREE.BoxGeometry;
  private hurtMat: THREE.MeshBasicMaterial;
  private hitMat: THREE.MeshBasicMaterial;
  private shieldMat: THREE.MeshBasicMaterial;
  private itemMat: THREE.MeshBasicMaterial;

  constructor() {
    this.unitSphere = new THREE.SphereGeometry(1, 14, 10);
    this.unitBox = new THREE.BoxGeometry(1, 1, 0.9);
    this.hurtMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    this.hitMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      wireframe: true,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
      depthTest: false,
    });
    this.itemMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });

    for (let i = 0; i < 4; i++) {
      const h = new THREE.Mesh(this.unitBox, this.hurtMat);
      h.renderOrder = 20;
      h.visible = false;
      this.hurtboxes.push(h);
      this.group.add(h);

      const s = new THREE.Mesh(this.unitSphere, this.shieldMat);
      s.renderOrder = 21;
      s.visible = false;
      this.shields.push(s);
      this.group.add(s);
    }

    for (let i = 0; i < 12; i++) {
      const hb = new THREE.Mesh(this.unitSphere, this.hitMat);
      hb.renderOrder = 22;
      hb.visible = false;
      this.hitboxes.push(hb);
      this.group.add(hb);
    }

    for (let i = 0; i < 6; i++) {
      const ib = new THREE.Mesh(this.unitSphere, this.itemMat);
      ib.renderOrder = 23;
      ib.visible = false;
      this.itemBoxes.push(ib);
      this.group.add(ib);
    }

    this.group.visible = false;
  }

  update(state: GameStateSnapshot, enabled: boolean): void {
    this.group.visible = enabled;
    if (!enabled) return;

    let hitIdx = 0;
    for (let i = 0; i < 4; i++) {
      const f = state.fighters[i];
      const hbMesh = this.hurtboxes[i];
      const sMesh = this.shields[i];

      if (!f.active || f.state === 'ko') {
        hbMesh.visible = false;
        sMesh.visible = false;
        continue;
      }

      const def = getCharacter(f.characterId);
      hbMesh.visible = true;
      hbMesh.position.set(f.x, f.y + def.stats.hurtboxHeight * 0.5, 0);
      hbMesh.scale.set(def.stats.hurtboxWidth, def.stats.hurtboxHeight, 1);

      if (f.state === 'shield') {
        sMesh.visible = true;
        sMesh.position.set(f.x, f.y + def.stats.hurtboxHeight * 0.5, 0);
        const sc = SHIELD_RADIUS * (0.45 + 0.55 * (f.shieldHp / 100));
        sMesh.scale.set(sc, sc, sc);
      } else {
        sMesh.visible = false;
      }

      if (f.state === 'attack' && f.activeSkillId) {
        const move = def.skills[f.activeSkillId];
        if (move) {
          for (const h of move.hitboxes) {
            if (f.stateFrame >= h.activeStart && f.stateFrame <= h.activeEnd && hitIdx < this.hitboxes.length) {
              const m = this.hitboxes[hitIdx++];
              const sc = def.rig.bodyScale;
              m.visible = true;
              m.position.set(f.x + h.offsetX * f.facing * sc, f.y + h.offsetY * sc, 0);
              const r = h.radius * sc;
              m.scale.set(r, r, r);
            }
          }
        }
      }
    }

    // Active projectiles & bombs
    for (const p of state.projectiles) {
      if (hitIdx >= this.hitboxes.length) break;
      const m = this.hitboxes[hitIdx++];
      m.visible = true;
      m.position.set(p.x, p.y, 0);
      m.scale.set(p.radius, p.radius, p.radius);
    }

    for (; hitIdx < this.hitboxes.length; hitIdx++) {
      this.hitboxes[hitIdx].visible = false;
    }

    // Floating pickups
    let itemIdx = 0;
    for (const it of state.items) {
      if (itemIdx >= this.itemBoxes.length) break;
      const m = this.itemBoxes[itemIdx++];
      m.visible = true;
      m.position.set(it.x, it.y + 0.65, 0);
      m.scale.set(ITEM_RADIUS, ITEM_RADIUS, ITEM_RADIUS);
    }
    for (; itemIdx < this.itemBoxes.length; itemIdx++) {
      this.itemBoxes[itemIdx].visible = false;
    }
  }

  dispose(): void {
    this.unitSphere.dispose();
    this.unitBox.dispose();
    this.hurtMat.dispose();
    this.hitMat.dispose();
    this.shieldMat.dispose();
    this.itemMat.dispose();
  }
}
