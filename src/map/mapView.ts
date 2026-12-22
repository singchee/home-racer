import * as THREE from 'three';
import type { Gate, RoadPoint, TrackMap } from './types';

const LINE_IDLE = 0xf4f1ea;
const LINE_NEXT = 0xffb21a;

export interface MapView {
  object: THREE.Object3D;
  /** Colours the gate the driver has to cross next. */
  highlightGate(index: number): void;
}

/** Draws a TrackMap. No scenery: ground grid, road, painted lines, humps. */
export function createMapView(map: TrackMap): MapView {
  const group = new THREE.Group();
  group.add(createGround(map));

  group.add(ribbon(map.road, (p) => [-p.width / 2, p.width / 2], 0.01, 0x3d434b));
  for (const side of [-1, 1]) {
    group.add(
      ribbon(
        map.road,
        (p) => {
          const edge = (p.width / 2 - 0.35) * side;
          return [edge - 0.1, edge + 0.1];
        },
        0.02,
        LINE_IDLE,
      ),
    );
  }

  for (const b of map.bumps) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(b.radius, b.radius, b.length, 64),
      new THREE.MeshStandardMaterial({ color: 0xe0b03a, roughness: 0.9 }),
    );
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(b.x, b.height - b.radius, b.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const gateMaterials = map.gates.map((gate, i) => {
    const material = new THREE.MeshBasicMaterial({ color: LINE_IDLE });
    group.add(gateLine(gate, material, i === 0 ? 1.5 : 0.9));
    return material;
  });

  return {
    object: group,
    highlightGate(index) {
      gateMaterials.forEach((m, i) => m.color.setHex(i === index ? LINE_NEXT : LINE_IDLE));
    },
  };
}

function createGround(map: TrackMap): THREE.Mesh {
  // A 10 m grid gives the eye something to judge speed by.
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7fa36b';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#789b65';
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(map.ground.halfSize / 10);
  texture.anisotropy = 16;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(map.ground.halfSize * 2, map.ground.halfSize * 2),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(map.ground.x, 0, map.ground.z);
  mesh.receiveShadow = true;
  return mesh;
}

/** A flat strip following the road between two sideways offsets (right is positive). */
function ribbon(
  road: RoadPoint[],
  offsets: (p: RoadPoint) => [number, number],
  y: number,
  color: number,
): THREE.Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  road.forEach((p, i) => {
    for (const o of offsets(p)) positions.push(p.x - p.dirZ * o, y, p.z + p.dirX * o);
    const a = i * 2;
    const b = ((i + 1) % road.length) * 2;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, flatPaint(new THREE.MeshStandardMaterial({ color, roughness: 1 }), y));
  mesh.receiveShadow = true;
  return mesh;
}

function gateLine(gate: Gate, material: THREE.Material, depth: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((gate.halfWidth - 2) * 2 - 1, depth),
    flatPaint(material, 0.03),
  );
  mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(-gate.dirX, -gate.dirZ));
  mesh.position.set(gate.x, 0.03, gate.z);
  return mesh;
}

/** Stops paint flickering against the ground it lies on. */
function flatPaint<T extends THREE.Material>(material: T, y: number): T {
  material.polygonOffset = true;
  material.polygonOffsetFactor = -y * 100;
  material.polygonOffsetUnits = -y * 400;
  return material;
}
