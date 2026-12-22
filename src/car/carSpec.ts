/**
 * The car's fixed shape and character. Things you tune live while driving are
 * in tuning.ts. Local axes: -Z is forward, +X is right, +Y is up; the origin is
 * level with the tops of the springs.
 */
export const carSpec = {
  mass: 1200,
  body: { halfX: 0.84, halfY: 0.26, halfZ: 1.9 },
  centreOfMassY: -0.12,

  wheel: { radius: 0.34, width: 0.28, halfTrack: 0.88, frontZ: -1.28, rearZ: 1.32 },

  suspension: {
    travel: 0.34,
    frequency: 2.1, // bounces per second at slider 1.0
    damping: 0.45, // 1 = no bounce at all
    rollShare: 0.55, // how much of the cornering force leans the body
  },

  tyres: {
    front: 1.65, // sideways g-force before the tyre lets go, at slider 1.0
    rear: 1.75, // a little more at the back keeps the tail in line
    handbrakeRear: 0.5,
    bite: 0.3, // share of sideways slip removed per physics step
  },

  engine: { force: 11500, power: 210_000, brake: 17000, reverseForce: 6500, reverseMax: 12 },
  drag: { air: 1.55, coast: 1300 },

  steering: {
    maxAngle: 0.6,
    /** How far past the tyre limit full lock may ask for at speed. */
    overreach: 1.35,
    turnRate: 4.5, // rad/s the wheels swing at
  },
};
export type CarSpec = typeof carSpec;
