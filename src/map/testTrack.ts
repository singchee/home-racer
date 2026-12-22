import { buildRoad, placeGates, roadAt, type Corner } from './path';
import type { TrackMap } from './types';

/**
 * Flat test loop in two halves:
 *  - a fast half, 12-14 m wide, for top speed and sweeping corners;
 *  - a street half, 7 m wide with tight right angles, about the size of a
 *    suburban street. If the car is no fun here it will be no fun on a real one.
 */
const corners: Corner[] = [
  { x: 0, z: 170, radius: 45, width: 14 },
  { x: 0, z: -130, radius: 55, width: 14 },
  { x: -90, z: -190, radius: 40, width: 14 },
  { x: -180, z: -120, radius: 45, width: 12 },
  { x: -150, z: -40, radius: 10, width: 7 },
  { x: -60, z: -40, radius: 9, width: 7 },
  { x: -60, z: 30, radius: 9, width: 7 },
  { x: -150, z: 30, radius: 9, width: 7 },
  { x: -170, z: 110, radius: 30, width: 12 },
  { x: -110, z: 190, radius: 40, width: 14 },
];

const START_X = 0;
const START_Z = 60;

export function createTestTrack(): TrackMap {
  const { road, length } = buildRoad(corners);
  const start = road.find((p) => p.x === START_X && p.z <= START_Z && p.dirZ < -0.99)!;
  const spawn = roadAt(road, length, start.distance - 12);
  return {
    name: 'Test track',
    ground: { x: -90, z: 0, halfSize: 260 },
    road,
    roadLength: length,
    gates: placeGates(road, length, start.distance, 8),
    // Speed humps on the open ground inside the loop, off the racing line.
    // On dead-flat ground the suspension slider would have little to show.
    bumps: [-30, -20, -10, 0, 10].map((z) => ({ x: -30, z, length: 8, height: 0.12, radius: 1.5 })),
    spawn: { x: spawn.x, z: spawn.z, dirX: spawn.dirX, dirZ: spawn.dirZ },
  };
}
