import type { Gate, RoadPoint } from './types';

/** A corner of the road: where it is, how round it is, how wide the road is there. */
export interface Corner {
  x: number;
  z: number;
  radius: number;
  width: number;
}

const STEP = 2;

/** Joins corners with straights and circular arcs into an evenly described closed road. */
export function buildRoad(corners: Corner[]): { road: RoadPoint[]; length: number } {
  const n = corners.length;
  const raw: { x: number; z: number; width: number }[] = [];

  const arcs = corners.map((c, i) => {
    const prev = corners[(i + n - 1) % n]!;
    const next = corners[(i + 1) % n]!;
    const inLen = Math.hypot(c.x - prev.x, c.z - prev.z);
    const outLen = Math.hypot(next.x - c.x, next.z - c.z);
    const ax = (c.x - prev.x) / inLen;
    const az = (c.z - prev.z) / inLen;
    const bx = (next.x - c.x) / outLen;
    const bz = (next.z - c.z) / outLen;
    const cross = ax * bz - az * bx;
    const turn = Math.atan2(cross, ax * bx + az * bz);
    const cut = c.radius * Math.tan(Math.abs(turn) / 2);
    return { c, ax, az, turn, cut, inLen };
  });

  arcs.forEach((arc, i) => {
    const before = arcs[(i + n - 1) % n]!;
    const straight = arc.inLen - arc.cut - before.cut;
    if (straight < 0) throw new Error(`Corner ${i} is too round for the straight before it`);

    // Straight leading into this corner; the width eases from one corner to the next.
    const startX = arc.c.x - arc.ax * arc.cut;
    const startZ = arc.c.z - arc.az * arc.cut;
    const steps = Math.max(1, Math.round(straight / STEP));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      raw.push({
        x: startX - arc.ax * straight * (1 - t),
        z: startZ - arc.az * straight * (1 - t),
        width: before.c.width + (arc.c.width - before.c.width) * t,
      });
    }

    // The arc: walk round the centre of the turn.
    const side = Math.sign(arc.turn);
    const centreX = startX - arc.az * side * arc.c.radius;
    const centreZ = startZ + arc.ax * side * arc.c.radius;
    const arcSteps = Math.max(2, Math.ceil((Math.abs(arc.turn) * arc.c.radius) / 1.5));
    for (let s = 0; s < arcSteps; s++) {
      const angle = (arc.turn * s) / arcSteps;
      const rx = startX - centreX;
      const rz = startZ - centreZ;
      raw.push({
        x: centreX + rx * Math.cos(angle) - rz * Math.sin(angle),
        z: centreZ + rx * Math.sin(angle) + rz * Math.cos(angle),
        width: arc.c.width,
      });
    }
  });

  let distance = 0;
  const road = raw.map((p, i) => {
    const prev = raw[(i + raw.length - 1) % raw.length]!;
    const next = raw[(i + 1) % raw.length]!;
    if (i > 0) distance += Math.hypot(p.x - prev.x, p.z - prev.z);
    const span = Math.hypot(next.x - prev.x, next.z - prev.z);
    return { ...p, dirX: (next.x - prev.x) / span, dirZ: (next.z - prev.z) / span, distance };
  });
  const first = raw[0]!;
  const last = raw[raw.length - 1]!;
  return { road, length: distance + Math.hypot(first.x - last.x, first.z - last.z) };
}

/** The road point at a distance along the loop (wraps round). */
export function roadAt(road: RoadPoint[], length: number, distance: number): RoadPoint {
  const d = ((distance % length) + length) % length;
  let lo = 0;
  let hi = road.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (road[mid]!.distance <= d) lo = mid;
    else hi = mid - 1;
  }
  return road[lo]!;
}

export function nearestRoadPoint(road: RoadPoint[], x: number, z: number): RoadPoint {
  let best = road[0]!;
  let bestSq = Infinity;
  for (const p of road) {
    const sq = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (sq < bestSq) {
      bestSq = sq;
      best = p;
    }
  }
  return best;
}

/** Evenly spaced gates; the first one is the start/finish line. */
export function placeGates(road: RoadPoint[], length: number, start: number, count: number): Gate[] {
  return Array.from({ length: count }, (_, i) => {
    const p = roadAt(road, length, start + (i * length) / count);
    // Two metres of slack each side, so clipping a verge still counts.
    return { x: p.x, z: p.z, dirX: p.dirX, dirZ: p.dirZ, halfWidth: p.width / 2 + 2 };
  });
}
