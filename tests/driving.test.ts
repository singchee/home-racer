import { describe, expect, it } from 'vitest';
import { carSpec } from '../src/car/carSpec';
import { defaultTuning, tuningControls, type Tuning } from '../src/car/tuning';
import { nearestRoadPoint, roadAt } from '../src/map/path';
import { createTestTrack } from '../src/map/testTrack';
import { Vehicle, type DriverInput } from '../src/physics/vehicle';
import { createWorld, STEP } from '../src/physics/world';
import { LapRules } from '../src/race/lapRules';

const idle: DriverInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

async function setup(tuning: Partial<Tuning> = {}, at?: { x: number; z: number }) {
  const map = createTestTrack();
  const world = await createWorld(map);
  const car = new Vehicle(world, carSpec, { ...defaultTuning, ...tuning });
  car.place(at?.x ?? map.spawn.x, at?.z ?? map.spawn.z, 0, -1);
  const run = (seconds: number, input: Partial<DriverInput>, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      car.applyForces({ ...idle, ...input });
      world.step();
      car.readPose();
      each?.();
    }
  };
  const yawRate = () => car.body.angvel().y;
  return { map, world, car, run, yawRate };
}

describe('car', () => {
  it('settles level and stays still', async () => {
    const { car, run } = await setup();
    run(2, {});
    const z = car.pose.position.z;
    run(3, {});
    expect(car.groundedWheels).toBe(4);
    expect(Math.abs(car.pose.position.z - z)).toBeLessThan(0.01);
    expect(car.pose.position.y).toBeGreaterThan(0.5);
  });

  it('accelerates briskly, brakes, then reverses', async () => {
    const { car, run } = await setup({}, { x: 0, z: 150 });
    run(4, { throttle: 1 });
    const fast = car.forwardSpeed;
    expect(fast * 3.6).toBeGreaterThan(100);
    expect(Math.abs(car.pose.position.x)).toBeLessThan(0.1);
    run(3, { brake: 1 });
    run(2, { brake: 1 });
    expect(car.forwardSpeed).toBeLessThan(-3);
  });

  it('steers right for positive steer', async () => {
    const { car, run } = await setup();
    run(1.5, { throttle: 1 });
    run(1, { throttle: 0.5, steer: 1 });
    expect(car.pose.position.x).toBeGreaterThan(1);
  });

  it('handbrake swings the tail further than steering alone', async () => {
    const slide = async (handbrake: boolean) => {
      const { car, run } = await setup();
      run(2.2, { throttle: 1 });
      let most = 0;
      run(1, { steer: 1, handbrake }, () => {
        const v = car.body.linvel();
        const nose = car.pose.rotation;
        const yaw = Math.atan2(2 * nose.w * nose.y, 1 - 2 * nose.y ** 2);
        const slip = Math.atan2(-v.x, -v.z) - yaw;
        most = Math.max(most, Math.abs(Math.atan2(Math.sin(slip), Math.cos(slip))));
      });
      return most;
    };
    expect(await slide(true)).toBeGreaterThan((await slide(false)) * 1.5);
  });

  it('never rolls over at any slider extreme', async () => {
    for (const grip of [0.4, 2])
      for (const suspension of [0.4, 3])
        for (const power of [0.3, 2.5])
          for (const steering of [0.5, 2]) {
            const { car, run } = await setup({ grip, suspension, power, steering }, { x: -30, z: 60 });
            const check = () => expect(car.isUpsideDown, JSON.stringify({ grip, suspension, power, steering })).toBe(false);
            run(3, { throttle: 1 }, check); // over the humps
            run(1.5, { throttle: 1, steer: 1 }, check);
            run(1.5, { throttle: 1, steer: -1 }, check);
            run(1, { steer: 1, handbrake: true }, check);
          }
  });
});

describe('sliders', () => {
  const measure = {
    // tightest steady turn at speed
    grip: async (v: number) => {
      const { car, run, yawRate } = await setup({ grip: v });
      run(2.5, { throttle: 1 });
      run(0.7, { steer: 1 });
      return Math.abs(yawRate() * car.forwardSpeed);
    },
    // how high the car rides on its springs
    suspension: async (v: number) => {
      const { car, run } = await setup({ suspension: v });
      run(3, {});
      return car.pose.position.y;
    },
    power: async (v: number) => {
      const { car, run } = await setup({ power: v });
      run(3, { throttle: 1 });
      return car.forwardSpeed;
    },
    steering: async (v: number) => {
      const { run, yawRate } = await setup({ steering: v });
      run(0.7, { throttle: 1 });
      run(0.5, { steer: 1 });
      return Math.abs(yawRate());
    },
  };
  for (const { key, min, max } of tuningControls)
    it(`${key} changes the car across its range`, async () => {
      const values = [await measure[key](min), await measure[key](1), await measure[key](max)];
      console.log(key, values.map((v) => v.toFixed(3)).join('  '));
      expect(values[1]).toBeGreaterThan(values[0]! * 1.02);
      expect(values[2]).toBeGreaterThan(values[1]! * 1.02);
    });
});

describe('a whole lap', () => {
  it('can be driven by a simple autopilot, staying on the road', async () => {
    const { map, car, run } = await setup();
    const race = new LapRules(map.gates);
    const input = { ...idle };
    let worst = 0;
    let top = 0;
    run(150, input, () => {
      const { x, z } = car.pose.position;
      race.update(x, z, STEP);
      const here = nearestRoadPoint(map.road, x, z);
      const v = car.forwardSpeed;
      worst = Math.max(worst, Math.hypot(here.x - x, here.z - z) - here.width / 2);
      top = Math.max(top, v);
      const aim = roadAt(map.road, map.roadLength, here.distance + 4 + v * 0.3);
      const q = car.pose.rotation;
      const yaw = Math.atan2(2 * q.w * q.y, 1 - 2 * q.y ** 2);
      const error = Math.atan2(-(aim.x - x), -(aim.z - z)) - yaw;
      input.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(error), Math.cos(error)) * 3));
      // Slowest corner within braking distance sets the speed.
      let safe = 60;
      for (let d = 0; d < 110; d += 4) {
        const a = roadAt(map.road, map.roadLength, here.distance + d);
        const b = roadAt(map.road, map.roadLength, here.distance + d + 4);
        const bend = Math.acos(Math.min(1, a.dirX * b.dirX + a.dirZ * b.dirZ)) / 4;
        safe = Math.min(safe, Math.sqrt(10 / Math.max(bend, 1e-3) + 2 * 8 * d));
      }
      input.throttle = v < safe ? 1 : 0;
      input.brake = v > safe + 1 ? 1 : 0;
    });
    console.log('best lap', race.state.bestLap, 'laps', race.state.lapsDone, 'top km/h', top * 3.6, 'off road m', worst, 'length', map.roadLength);
    expect(race.state.lapsDone).toBeGreaterThanOrEqual(2);
    expect(worst).toBeLessThan(0.5);
  });
});

describe('lap rules', () => {
  const gates = [0, 10, 20].map((x) => ({ x, z: 0, dirX: 1, dirZ: 0, halfWidth: 5 }));
  const cross = (r: LapRules, x: number, z = 0) => {
    r.teleported();
    r.update(x - 1, z, 1);
    r.update(x + 1, z, 1);
  };
  it('counts a lap only when every gate is crossed in order', () => {
    const r = new LapRules(gates);
    cross(r, 0);
    expect(r.state.lapTime).toBe(0);
    cross(r, 20); // skipped gate 1
    cross(r, 0);
    expect(r.state.lapsDone).toBe(0);
    cross(r, 10);
    cross(r, 20);
    cross(r, 0);
    expect(r.state.lapsDone).toBe(1);
  });
  it('ignores crossing backwards, wide of the gate, or by being moved', () => {
    const r = new LapRules(gates);
    r.update(1, 0, 1);
    r.update(-1, 0, 1);
    cross(r, 0, 9);
    r.update(-1, 0, 1);
    r.teleported();
    r.update(1, 0, 1);
    expect(r.state.lapTime).toBeNull();
  });
});
