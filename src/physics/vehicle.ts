import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import type { CarSpec } from '../car/carSpec';
import type { Tuning } from '../car/tuning';
import { STEP } from './world';

export interface DriverInput {
  /** 0 to 1 */
  throttle: number;
  /** 0 to 1; also reverses once the car has stopped */
  brake: number;
  /** -1 left to 1 right */
  steer: number;
  handbrake: boolean;
}

export interface WheelPose {
  /** Relative to the car. */
  position: Vector3;
  steer: number;
  spin: number;
}

export interface CarPose {
  position: Vector3;
  rotation: Quaternion;
  braking: boolean;
  wheels: WheelPose[];
}

const G = 9.81;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Arcade car: one rigid box held up by four springs. Each wheel is a ray cast
 * down from the body. Where it meets the ground it pushes up (spring), pushes
 * along (engine, brakes) and resists sliding sideways (tyre), all capped by grip.
 */
export class Vehicle {
  readonly body: RAPIER.RigidBody;
  readonly pose: CarPose;
  private readonly previous: CarPose;
  private readonly mounts: Vector3[];
  private steerAngle = 0;
  /** Signed speed along the car's nose, m/s. */
  forwardSpeed = 0;
  groundedWheels = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly spec: CarSpec,
    private readonly tuning: Tuning,
  ) {
    const { mass, body, centreOfMassY, wheel, suspension } = spec;
    const w = body.halfX * 2;
    const h = body.halfY * 2 + 0.5;
    const l = body.halfZ * 2;
    const inertia = {
      x: (mass * (h * h + l * l)) / 12,
      y: (mass * (w * w + l * l)) / 12,
      z: (mass * (w * w + h * h)) / 12,
    };
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setAdditionalMassProperties(mass, { x: 0, y: centreOfMassY, z: 0 }, inertia, { x: 0, y: 0, z: 0, w: 1 })
        .setAngularDamping(0.6)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(body.halfX, body.halfY, body.halfZ).setDensity(0).setFriction(0.3).setRestitution(0.1),
      this.body,
    );

    // Front left, front right, rear left, rear right.
    this.mounts = [
      new Vector3(-wheel.halfTrack, 0, wheel.frontZ),
      new Vector3(wheel.halfTrack, 0, wheel.frontZ),
      new Vector3(-wheel.halfTrack, 0, wheel.rearZ),
      new Vector3(wheel.halfTrack, 0, wheel.rearZ),
    ];
    const newPose = (): CarPose => ({
      position: new Vector3(),
      rotation: new Quaternion(),
      braking: false,
      wheels: this.mounts.map((m) => ({
        position: new Vector3(m.x, -suspension.travel, m.z),
        steer: 0,
        spin: 0,
      })),
    });
    this.pose = newPose();
    this.previous = newPose();
  }

  /** Puts the car on the ground, stationary, facing a direction. */
  place(x: number, z: number, dirX: number, dirZ: number): void {
    const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-dirX, -dirZ));
    const y = this.spec.wheel.radius + this.spec.suspension.travel;
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation(rotation, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steerAngle = 0;
    this.forwardSpeed = 0;
    this.readPose();
    copyPose(this.pose, this.previous); // do not smear the jump across frames
  }

  get isUpsideDown(): boolean {
    return new Vector3(0, 1, 0).applyQuaternion(this.pose.rotation).y < 0.3;
  }

  /** Applies one physics step's worth of forces. Call before world.step(). */
  applyForces(input: DriverInput): void {
    const { spec, tuning, body } = this;
    const position = new Vector3().copy(body.translation());
    const rotation = new Quaternion().copy(body.rotation());
    const centre = new Vector3().copy(body.worldCom());
    const velocity = new Vector3().copy(body.linvel());
    const spin = new Vector3().copy(body.angvel());
    const up = new Vector3(0, 1, 0).applyQuaternion(rotation);
    const forward = new Vector3(0, 0, -1).applyQuaternion(rotation);
    const right = new Vector3(1, 0, 0).applyQuaternion(rotation);
    const down = up.clone().negate();

    this.forwardSpeed = velocity.dot(forward);
    this.updateSteering(input.steer);

    const { radius } = spec.wheel;
    const { travel, frequency, damping, rollShare } = spec.suspension;
    const quarter = spec.mass / 4;
    const omega = 2 * Math.PI * frequency * Math.sqrt(tuning.suspension);
    const springRate = quarter * omega * omega;
    const dampRate = 2 * damping * quarter * omega;
    const drive = this.driveForce(input);

    this.pose.braking = input.handbrake || (input.brake > 0 && this.forwardSpeed > 0.5);
    this.groundedWheels = 0;

    this.mounts.forEach((mount, i) => {
      const isFront = i < 2;
      const wheel = this.pose.wheels[i]!;
      const steer = isFront ? this.steerAngle : 0;
      wheel.steer = steer;

      const origin = mount.clone().applyQuaternion(rotation).add(position);
      const hit = this.world.castRayAndGetNormal(
        new RAPIER.Ray(origin, down),
        travel + radius,
        true,
        undefined,
        undefined,
        undefined,
        body,
      );
      if (!hit) {
        wheel.position.y = -travel;
        wheel.spin += (this.forwardSpeed / radius) * STEP;
        return;
      }
      this.groundedWheels++;

      const reach = hit.timeOfImpact;
      wheel.position.y = -Math.max(reach - radius, 0);
      const contact = origin.clone().addScaledVector(down, reach);
      const normal = new Vector3().copy(hit.normal);
      const pointVelocity = contact.clone().sub(centre);
      pointVelocity.crossVectors(spin, pointVelocity).add(velocity);

      // Spring and damper. Tyres can push off the ground but never pull on it.
      const squash = travel + radius - reach;
      const load = Math.max(0, springRate * squash - dampRate * pointVelocity.dot(normal));

      const roll = forward.clone().multiplyScalar(Math.cos(steer)).addScaledVector(right, Math.sin(steer));
      roll.addScaledVector(normal, -roll.dot(normal)).normalize();
      const side = new Vector3().crossVectors(roll, normal);
      const rollSpeed = pointVelocity.dot(roll);
      const sideSpeed = pointVelocity.dot(side);

      const locked = input.handbrake && !isFront;
      const push = this.wheelPush(locked ? { force: 0, brake: spec.engine.brake } : drive, rollSpeed);
      const cornering = (-sideSpeed * quarter * spec.tyres.bite) / STEP;

      // One shared grip budget for cornering and pushing.
      const base = isFront ? spec.tyres.front : spec.tyres.rear;
      const limit = base * tuning.grip * (locked ? spec.tyres.handbrakeRear : 1) * load;
      const wanted = Math.hypot(push, cornering);
      const scale = wanted > limit ? limit / wanted : 1;

      // Raising the point the tyre force acts at makes the body lean less.
      const height = centre.clone().sub(contact).dot(normal);
      // The lean is capped so that even full cornering grip cannot tip the car over.
      const tipping = spec.wheel.halfTrack / (spec.tyres.rear * tuning.grip * Math.max(height, 0.1));
      const lean = Math.min(rollShare, 0.6 * tipping);
      const lever = contact.clone().addScaledVector(normal, height * (1 - lean));
      const tyreForce = roll.clone().multiplyScalar(push * scale).addScaledVector(side, cornering * scale);
      body.applyImpulseAtPoint(tyreForce.multiplyScalar(STEP), lever, true);
      body.applyImpulseAtPoint(normal.clone().multiplyScalar(load * STEP), contact, true);

      if (!locked) wheel.spin += (rollSpeed / radius) * STEP;
    });

    const speed = velocity.length();
    body.applyImpulse(velocity.clone().multiplyScalar(-spec.drag.air * speed * STEP), true);
  }

  /** Records where the car ended up. Call after world.step(). */
  readPose(): void {
    copyPose(this.pose, this.previous);
    this.pose.position.copy(this.body.translation());
    this.pose.rotation.copy(this.body.rotation());
  }

  /** Blends the last two physics steps so motion is smooth at any frame rate. */
  interpolate(alpha: number, out: CarPose): void {
    const { previous: a, pose: b } = this;
    out.position.lerpVectors(a.position, b.position, alpha);
    out.rotation.slerpQuaternions(a.rotation, b.rotation, alpha);
    out.braking = b.braking;
    out.wheels.forEach((w, i) => {
      const from = a.wheels[i]!;
      const to = b.wheels[i]!;
      w.position.lerpVectors(from.position, to.position, alpha);
      w.steer = from.steer + (to.steer - from.steer) * alpha;
      w.spin = from.spin + (to.spin - from.spin) * alpha;
    });
  }

  createPose(): CarPose {
    const out: CarPose = {
      position: new Vector3(),
      rotation: new Quaternion(),
      braking: false,
      wheels: this.mounts.map(() => ({ position: new Vector3(), steer: 0, spin: 0 })),
    };
    copyPose(this.pose, out);
    return out;
  }

  private updateSteering(steer: number): void {
    const { maxAngle, overreach, turnRate } = this.spec.steering;
    const { frontZ, rearZ } = this.spec.wheel;
    // At speed, full lock asks for only a little more than the tyres can give.
    const wheelbase = rearZ - frontZ;
    const speedSq = Math.max(this.forwardSpeed ** 2, 1);
    const useful = Math.atan((wheelbase * this.spec.tyres.front * this.tuning.grip * G) / speedSq);
    const limit = Math.min(maxAngle, useful * overreach + 0.02) * this.tuning.steering;
    const target = clamp(steer, -1, 1) * Math.min(limit, 0.95);
    const step = turnRate * STEP;
    this.steerAngle += clamp(target - this.steerAngle, -step, step);
  }

  /** What the pedals ask of each wheel: a push along the nose, and a braking limit. */
  private driveForce(input: DriverInput): { force: number; brake: number } {
    const { engine, drag } = this.spec;
    const v = this.forwardSpeed;
    const power = this.tuning.power;
    if (input.brake > 0) {
      if (v > 0.5 || input.throttle > 0) return { force: 0, brake: engine.brake * input.brake };
      const force = v > -engine.reverseMax ? -engine.reverseForce * input.brake : 0;
      return { force, brake: 0 };
    }
    if (input.throttle > 0) {
      if (v < -0.5) return { force: 0, brake: engine.brake * input.throttle };
      const force = Math.min(engine.force, engine.power / Math.max(v, 1)) * power * input.throttle;
      return { force, brake: 0 };
    }
    return { force: 0, brake: drag.coast };
  }

  /** One wheel's quarter of the drive or brake force. Braking stops at zero speed. */
  private wheelPush(drive: { force: number; brake: number }, rollSpeed: number): number {
    if (drive.brake === 0) return drive.force / 4;
    const toStop = (Math.abs(rollSpeed) * this.spec.mass) / 4 / STEP;
    return -Math.sign(rollSpeed) * Math.min(drive.brake / 4, toStop * 0.5);
  }
}

function copyPose(from: CarPose, to: CarPose): void {
  to.position.copy(from.position);
  to.rotation.copy(from.rotation);
  to.braking = from.braking;
  from.wheels.forEach((w, i) => {
    const t = to.wheels[i]!;
    t.position.copy(w.position);
    t.steer = w.steer;
    t.spin = w.spin;
  });
}
