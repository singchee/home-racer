import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CarPose } from '../physics/vehicle';
import type { CarSpec } from './carSpec';

export interface CarView {
  object: THREE.Object3D;
  update(pose: CarPose): void;
}

/** Same order as the physics: front left, front right, rear left, rear right. */
const WHEELS = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];

/**
 * The modelled car. car.glb has its nose along -Z, its origin on the ground, and
 * five named parts: `body` and the four wheels, each wheel centred on its axle.
 */
export async function createCarView(spec: CarSpec): Promise<CarView> {
  const { scene: root } = await new GLTFLoader().loadAsync(new URL('./car.glb', import.meta.url).href);

  const part = (name: string) => {
    const found = root.getObjectByName(name);
    if (!found) throw new Error(`car.glb has no part called "${name}"`);
    return found;
  };
  const body = part('body');
  const wheels = WHEELS.map(part);
  for (const wheel of wheels) wheel.rotation.order = 'YXZ'; // steer, then roll about the steered axle

  // The physics measures from the tops of the springs, the model from the ground.
  // Line them up where the springs settle under the car's own weight.
  const { travel, frequency } = spec.suspension;
  const sag = 9.81 / (2 * Math.PI * frequency) ** 2;
  body.position.y = sag - travel - spec.wheel.radius;

  let brakeLamp: THREE.MeshStandardMaterial | undefined;
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material.name === 'car_light_rear') brakeLamp = node.material;
  });
  brakeLamp?.emissive.setHex(0xff1a0a);

  return {
    object: root,
    update(pose) {
      root.position.copy(pose.position);
      root.quaternion.copy(pose.rotation);
      if (brakeLamp) brakeLamp.emissiveIntensity = pose.braking ? 1.6 : 0;
      pose.wheels.forEach((w, i) => {
        const wheel = wheels[i]!;
        wheel.position.copy(w.position);
        wheel.rotation.set(-w.spin, -w.steer, 0);
      });
    },
  };
}
