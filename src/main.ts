import * as THREE from 'three';
import { ChaseCamera } from './camera/chaseCamera';
import { carSpec } from './car/carSpec';
import { createCarView } from './car/carView';
import { defaultTuning } from './car/tuning';
import { createControls } from './input/controls';
import { createMapView } from './map/mapView';
import { nearestRoadPoint } from './map/path';
import { createTestTrack } from './map/testTrack';
import { Vehicle } from './physics/vehicle';
import { createWorld, STEP } from './physics/world';
import { LapRules } from './race/lapRules';
import { createHud } from './ui/hud';
import { createTuningPanel } from './ui/tuningPanel';
import './style.css';

/** Wires the modules together and runs the loop. No game logic lives here. */
async function start(): Promise<void> {
  const map = createTestTrack();
  const world = await createWorld(map);
  const tuning = { ...defaultTuning };
  const car = new Vehicle(world, carSpec, tuning);
  const race = new LapRules(map.gates);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  document.getElementById('view')!.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfdcec);
  scene.fog = new THREE.Fog(0xbfdcec, 180, 620);
  scene.add(new THREE.HemisphereLight(0xe8f3ff, 0x6f7f5c, 1.6));
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 80 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const mapView = createMapView(map);
  const carView = await createCarView(carSpec);
  scene.add(mapView.object, carView.object);
  const chase = new ChaseCamera();
  const pose = car.createPose();

  const placeCar = (at: { x: number; z: number; dirX: number; dirZ: number }) => {
    car.place(at.x, at.z, at.dirX, at.dirZ);
    race.teleported();
    chase.snap(car.pose);
  };
  const backOnRoad = () => placeCar(nearestRoadPoint(map.road, car.pose.position.x, car.pose.position.z));
  const backToGrid = () => {
    race.restart();
    placeCar(map.spawn);
  };
  backToGrid();

  const controls = createControls();
  controls.onReset = backOnRoad;
  controls.onRestart = backToGrid;
  createTuningPanel(document.getElementById('sliders')!, tuning);
  const hud = createHud(document);

  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    chase.resize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  let last = performance.now();
  let owed = 0;
  let upsideDownFor = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1); // after a stall, slow down rather than leap
    last = now;

    const input = controls.read(dt);
    owed += dt;
    while (owed >= STEP) {
      owed -= STEP;
      car.applyForces(input);
      world.step();
      car.readPose();
      race.update(car.pose.position.x, car.pose.position.z, STEP);
      upsideDownFor = car.isUpsideDown ? upsideDownFor + STEP : 0;
      if (upsideDownFor > 1.5 || car.pose.position.y < -5) {
        upsideDownFor = 0;
        backOnRoad();
      }
    }

    car.interpolate(owed / STEP, pose);
    carView.update(pose);
    chase.update(pose, car.forwardSpeed, dt);
    sun.target.position.copy(pose.position);
    sun.position.copy(pose.position).add(new THREE.Vector3(14, 30, 10));
    mapView.highlightGate(race.state.nextGate);
    hud.update(car.forwardSpeed, race.state, map.gates.length, controls.gamepadName());
    renderer.render(scene, chase.camera);
  });

  document.getElementById('loading')!.remove();
  if (import.meta.env.DEV) Object.assign(window, { game: { car, race, tuning, map } });
}

start().catch((error: unknown) => {
  console.error(error);
  document.getElementById('loading')!.textContent =
    'The game could not start. It needs a browser with 3D graphics (WebGL) switched on.';
});
