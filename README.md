# Home Racer

A browser racing game. Arcade feel, not simulation.
Built with Three.js (drawing), Rapier (physics), Vite and TypeScript.

**Now: stage 2.** The modelled car, on the flat test track. The driving still needs
a test drive to sign it off.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints. `npm test` drives the car without a screen;
`npm run build` makes the files to host.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Accelerate / brake, then reverse | W / S or up / down | Right / left trigger |
| Steer | A / D or left / right | Left stick |
| Handbrake | Space | A |
| Back on the road | R | Y |
| Restart from the grid | Backspace | Back / View |

## Where things live

| Folder | Job | Knows nothing about |
|---|---|---|
| `src/map` | The road, gates and ground as plain data, plus how they are drawn | cars, laps |
| `src/car` | The car's numbers, slider settings and looks | maps, laps |
| `src/physics` | Solid ground, springs, tyres, engine | drawing, laps |
| `src/race` | Gate order and lap times | drawing, physics |
| `src/input`, `src/camera`, `src/ui` | Controls, chase camera, sliders and read-outs | |
| `src/main.ts` | Connects them and runs the loop | |

To make slider settings permanent, change the stock numbers in `src/car/carSpec.ts`.

## Plan

1. **Driving feel.** Done when a test drive says so.
2. **Real car model, made in Blender (now).** `src/car/car.glb`: nose along -Z, origin
   on the ground, parts named `body`, `wheel_FL`, `wheel_FR`, `wheel_RL` and
   `wheel_RR`. To update the car, export over that file. `src/car/carView.ts` draws
   it; the physics keeps its simple box. Aim for under about 50,000 triangles, 2K textures
   and 5 MB, so it still loads quickly.
3. **Real streets.** A script turns OpenStreetMap road data into the `TrackMap`
   format in `src/map/types.ts`. Still to add for this: hills, junctions, and
   solid kerbs and buildings. OpenStreetMap must be credited on screen.
   Keep a home location out of this repository while it is public.
