import type { DriverInput } from '../physics/vehicle';

export interface Controls {
  /** Current pedals and wheel, from whichever device is being used. */
  read(dt: number): DriverInput;
  onReset: () => void;
  onRestart: () => void;
  gamepadName(): string | null;
}

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyR', 'Backspace',
]);
const DEAD_ZONE = 0.12;

export function createControls(): Controls {
  const held = new Set<string>();
  let keySteer = 0;
  let padButtons = { reset: false, restart: false };

  const controls: Controls = { read, onReset: () => {}, onRestart: () => {}, gamepadName: () => pad()?.id ?? null };

  addEventListener('keydown', (e) => {
    if (!GAME_KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    // A slider or button picked with Tab keeps its own keys.
    const target = e.target as HTMLElement;
    if (target.matches('input') && e.code.startsWith('Arrow')) return;
    if (target.matches('button') && e.code === 'Space') return;
    e.preventDefault();
    held.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyR') controls.onReset();
    if (e.code === 'Backspace') controls.onRestart();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  function pad(): Gamepad | null {
    try {
      return navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard') ?? null;
    } catch {
      return null; // some embedded pages forbid gamepads
    }
  }

  function read(dt: number): DriverInput {
    const down = (...codes: string[]) => codes.some((c) => held.has(c));

    // Keys are all-or-nothing, so ease the wheel over; let go faster than it winds on.
    const want = Number(down('ArrowRight', 'KeyD')) - Number(down('ArrowLeft', 'KeyA'));
    const rate = (want === 0 || want * keySteer < 0 ? 9 : 5) * dt;
    keySteer += Math.min(rate, Math.max(-rate, want - keySteer));

    const input: DriverInput = {
      throttle: Number(down('ArrowUp', 'KeyW')),
      brake: Number(down('ArrowDown', 'KeyS')),
      steer: keySteer,
      handbrake: down('Space'),
    };

    const p = pad();
    if (p) {
      const value = (i: number) => p.buttons[i]?.value ?? 0;
      const pressed = (i: number) => p.buttons[i]?.pressed ?? false;
      const stick = p.axes[0] ?? 0;
      const beyond = Math.max(0, Math.abs(stick) - DEAD_ZONE) / (1 - DEAD_ZONE);
      // Gentle near the middle, full lock at the edge.
      if (beyond > 0) input.steer = Math.sign(stick) * beyond ** 1.5;
      input.throttle = Math.max(input.throttle, value(7));
      input.brake = Math.max(input.brake, value(6));
      input.handbrake ||= pressed(0);
      const now = { reset: pressed(3), restart: pressed(8) };
      if (now.reset && !padButtons.reset) controls.onReset();
      if (now.restart && !padButtons.restart) controls.onRestart();
      padButtons = now;
    }
    return input;
  }

  return controls;
}
