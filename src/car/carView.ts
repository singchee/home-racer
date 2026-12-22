import * as THREE from 'three';
import type { CarPose } from '../physics/vehicle';
import type { CarSpec } from './carSpec';

export interface CarView {
  object: THREE.Object3D;
  update(pose: CarPose): void;
}

/** The box car. A modelled car later replaces this file and nothing else. */
export function createCarView(spec: CarSpec): CarView {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xd8432e, roughness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d2730, roughness: 0.2 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.9 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0x5a0e0a });

  const box = (x: number, y: number, z: number, material: THREE.Material, px = 0, py = 0, pz = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    root.add(mesh);
  };
  const { halfX, halfY, halfZ } = spec.body;
  box(halfX * 2, halfY * 2, halfZ * 2, paint);
  box(halfX * 1.65, 0.46, 1.9, glass, 0, halfY + 0.23, 0.35);
  box(halfX * 1.55, 0.05, 1.5, paint, 0, halfY + 0.48, 0.4);
  box(0.3, 0.02, 1.25, pale, 0, halfY + 0.01, -1.25);
  for (const side of [-1, 1]) {
    box(0.4, 0.14, 0.05, pale, side * 0.58, 0.05, -halfZ - 0.01);
    box(0.4, 0.14, 0.05, lamp, side * 0.58, 0.05, halfZ + 0.01);
  }

  const { radius, width } = spec.wheel;
  const tyreShape = new THREE.CylinderGeometry(radius, radius, width, 28).rotateZ(Math.PI / 2);
  const spokeShape = new THREE.BoxGeometry(width + 0.02, radius * 1.3, 0.1);
  const wheels = [0, 1, 2, 3].map(() => {
    const steer = new THREE.Group();
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(tyreShape, rubber);
    tyre.castShadow = true;
    const spoke = new THREE.Mesh(spokeShape, pale);
    const crossSpoke = new THREE.Mesh(spokeShape, pale);
    crossSpoke.rotation.x = Math.PI / 2;
    spin.add(tyre, spoke, crossSpoke);
    steer.add(spin);
    root.add(steer);
    return { steer, spin };
  });

  return {
    object: root,
    update(pose) {
      root.position.copy(pose.position);
      root.quaternion.copy(pose.rotation);
      lamp.color.setHex(pose.braking ? 0xff2a1a : 0x5a0e0a);
      pose.wheels.forEach((w, i) => {
        const wheel = wheels[i]!;
        wheel.steer.position.copy(w.position);
        wheel.steer.rotation.y = -w.steer;
        wheel.spin.rotation.x = -w.spin;
      });
    },
  };
}
