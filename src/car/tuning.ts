/** The four values the driver can change on screen. All are multipliers; 1 is stock. */
export interface Tuning {
  grip: number;
  suspension: number;
  power: number;
  steering: number;
}

export const defaultTuning: Tuning = { grip: 1, suspension: 1, power: 1, steering: 1 };

export const tuningControls: {
  key: keyof Tuning;
  label: string;
  low: string;
  high: string;
  min: number;
  max: number;
}[] = [
  { key: 'grip', label: 'Grip', low: 'slides', high: 'sticks', min: 0.4, max: 2 },
  { key: 'suspension', label: 'Suspension', low: 'soft', high: 'stiff', min: 0.4, max: 3 },
  { key: 'power', label: 'Engine power', low: 'gentle', high: 'fierce', min: 0.3, max: 2.5 },
  { key: 'steering', label: 'Steering', low: 'calm', high: 'sharp', min: 0.5, max: 2 },
];
