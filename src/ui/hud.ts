import type { RaceState } from '../race/lapRules';

export function createHud(doc: Document) {
  const el = (id: string) => doc.getElementById(id)!;
  const set = (id: string, text: string) => {
    const node = el(id);
    if (node.textContent !== text) node.textContent = text;
  };
  return {
    update(speed: number, race: RaceState, gateCount: number, gamepad: string | null) {
      set('speed', String(Math.round(Math.abs(speed) * 3.6)));
      set('lap', formatTime(race.lapTime));
      set('last', formatTime(race.lastLap));
      set('best', formatTime(race.bestLap));
      set(
        'gate',
        race.lapTime === null
          ? 'Cross the start line to begin'
          : race.nextGate === 0
            ? 'Next: finish line'
            : `Next: gate ${race.nextGate} of ${gateCount - 1}`,
      );
      set('pad', gamepad ? 'Gamepad connected' : 'Keyboard (press a gamepad button to connect it)');
    },
  };
}

export function formatTime(seconds: number | null): string {
  if (seconds === null) return '–';
  const hundredths = Math.floor(seconds * 100);
  const rest = hundredths % 6000;
  return `${Math.floor(hundredths / 6000)}:${(rest / 100).toFixed(2).padStart(5, '0')}`;
}
