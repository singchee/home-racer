import { PerspectiveCamera, Vector3 } from 'three';
import type { CarPose } from '../physics/vehicle';

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Sits behind the car, swings round a beat late, and pulls back as speed builds. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(62, 1, 0.1, 900);
  private yaw = 0;
  private height = 0;
  private pace = 0;

  snap(pose: CarPose): void {
    this.yaw = heading(pose);
    this.height = pose.position.y;
    this.pace = 0;
  }

  update(pose: CarPose, speed: number, dt: number): void {
    this.yaw += wrap(heading(pose) - this.yaw) * ease(5, dt);
    this.height += (pose.position.y - this.height) * ease(8, dt); // hides spring jitter
    this.pace += (Math.min(Math.abs(speed) / 50, 1) - this.pace) * ease(3, dt);

    const back = 6 + this.pace * 1.6;
    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    const { x, z } = pose.position;
    this.camera.position.set(x - dirX * back, this.height + 2.1, z - dirZ * back);
    this.camera.lookAt(new Vector3(x + dirX * 5, this.height + 0.5, z + dirZ * 5));

    const fov = 62 + this.pace * 16;
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}

function heading(pose: CarPose): number {
  const f = new Vector3(0, 0, -1).applyQuaternion(pose.rotation);
  return Math.atan2(f.x, f.z);
}
