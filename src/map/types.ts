/**
 * What a map is, as plain data. Physics, drawing and race rules all read this
 * and nothing else, so a real-street map only has to produce a TrackMap.
 *
 * Units are metres. +X is right, +Z is towards the viewer, +Y is up.
 */
export interface RoadPoint {
  x: number;
  z: number;
  /** Unit direction of travel. */
  dirX: number;
  dirZ: number;
  width: number;
  /** Distance along the road from the first point. */
  distance: number;
}

/** A line across the road that a lap must cross. Gate 0 is start/finish. */
export interface Gate {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  halfWidth: number;
}

export interface Bump {
  x: number;
  z: number;
  /** Length across the direction of travel (along X). */
  length: number;
  height: number;
  /** Radius of the buried cylinder that forms the bump. */
  radius: number;
}

export interface TrackMap {
  name: string;
  ground: { x: number; z: number; halfSize: number };
  /** Closed loop: the last point joins back to the first. */
  road: RoadPoint[];
  roadLength: number;
  gates: Gate[];
  bumps: Bump[];
  spawn: { x: number; z: number; dirX: number; dirZ: number };
}
