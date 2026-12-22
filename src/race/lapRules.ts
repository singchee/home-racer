import type { Gate } from '../map/types';

export interface RaceState {
  /** Seconds into the current lap, or null before the start line is first crossed. */
  lapTime: number | null;
  lastLap: number | null;
  bestLap: number | null;
  lapsDone: number;
  /** Index of the gate to cross next; 0 is start/finish. */
  nextGate: number;
}

/**
 * Time-trial rules: cross every gate in order, in the right direction. Skipping
 * one means the lap does not finish until you go back for it. Works on
 * positions only, so it knows nothing about physics or drawing.
 */
export class LapRules {
  readonly state: RaceState = { lapTime: null, lastLap: null, bestLap: null, lapsDone: 0, nextGate: 0 };
  private last: { x: number; z: number } | null = null;

  constructor(private readonly gates: Gate[]) {}

  update(x: number, z: number, dt: number): void {
    const s = this.state;
    if (s.lapTime !== null) s.lapTime += dt;
    const from = this.last;
    this.last = { x, z };
    if (!from || !crosses(this.gates[s.nextGate]!, from.x, from.z, x, z)) return;

    if (s.nextGate === 0) {
      if (s.lapTime !== null) {
        s.lastLap = s.lapTime;
        s.bestLap = Math.min(s.bestLap ?? Infinity, s.lapTime);
        s.lapsDone++;
      }
      s.lapTime = 0;
    }
    s.nextGate = (s.nextGate + 1) % this.gates.length;
  }

  /** Call when the car is moved by hand, so the jump cannot count as a crossing. */
  teleported(): void {
    this.last = null;
  }

  /** Back to the grid: drops the current lap, keeps the best time. */
  restart(): void {
    this.state.lapTime = null;
    this.state.nextGate = 0;
    this.last = null;
  }
}

function crosses(g: Gate, x0: number, z0: number, x1: number, z1: number): boolean {
  const before = (x0 - g.x) * g.dirX + (z0 - g.z) * g.dirZ;
  const after = (x1 - g.x) * g.dirX + (z1 - g.z) * g.dirZ;
  if (before >= 0 || after < 0) return false;
  const t = before / (before - after);
  const sideways = (x0 + (x1 - x0) * t - g.x) * -g.dirZ + (z0 + (z1 - z0) * t - g.z) * g.dirX;
  return Math.abs(sideways) <= g.halfWidth;
}
