import { defaultTuning, tuningControls, type Tuning } from '../car/tuning';

const STORAGE_KEY = 'home-racer.tuning';

/** Sliders that write straight into the live tuning object. Remembers settings. */
export function createTuningPanel(root: HTMLElement, tuning: Tuning): void {
  Object.assign(tuning, load());
  const rows = tuningControls.map((c) => {
    const row = document.createElement('label');
    row.innerHTML = `
      <span class="name">${c.label}</span><output></output>
      <input type="range" id="tune-${c.key}" min="${c.min}" max="${c.max}" step="0.05">
      <span class="end">${c.low}</span><span class="end right">${c.high}</span>`;
    const input = row.querySelector('input')!;
    const output = row.querySelector('output')!;
    const show = () => {
      input.value = String(tuning[c.key]);
      output.textContent = `${tuning[c.key].toFixed(2)}×`;
    };
    input.addEventListener('input', () => {
      tuning[c.key] = Number(input.value);
      show();
      save(tuning);
    });
    // After a mouse drag, give the arrow keys back to the car.
    input.addEventListener('pointerup', () => input.blur());
    root.append(row);
    show();
    return show;
  });

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Back to stock';
  reset.addEventListener('click', () => {
    Object.assign(tuning, defaultTuning);
    rows.forEach((show) => show());
    save(tuning);
    reset.blur();
  });
  root.append(reset);
}

function load(): Partial<Tuning> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    const out: Partial<Tuning> = {};
    for (const { key, min, max } of tuningControls) {
      const v = saved[key];
      if (typeof v === 'number' && v >= min && v <= max) out[key] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function save(tuning: Tuning): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tuning));
  } catch {
    // Private windows may refuse storage; the sliders still work.
  }
}
