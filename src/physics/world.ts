import RAPIER from '@dimforge/rapier3d-compat';
import type { TrackMap } from '../map/types';

export const STEP = 1 / 120;

let ready: Promise<void> | undefined;

/** Builds the solid world for a map. Knows nothing about cars or laps. */
export async function createWorld(map: TrackMap): Promise<RAPIER.World> {
  await (ready ??= RAPIER.init());
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;

  const { x, z, halfSize } = map.ground;
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfSize, 1, halfSize).setTranslation(x, -1, z));

  // Unseen walls at the edge of the ground, so nobody drives off the world.
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(dx ? 1 : halfSize, 6, dz ? 1 : halfSize)
        .setTranslation(x + dx * halfSize, 5, z + dz * halfSize)
        .setFriction(0.1),
    );
  }

  const half = Math.SQRT1_2;
  for (const b of map.bumps) {
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(b.length / 2, b.radius)
        .setTranslation(b.x, b.height - b.radius, b.z)
        .setRotation({ x: 0, y: 0, z: half, w: half }),
    );
  }

  world.step(); // lets the first wheel rays find the ground
  return world;
}
