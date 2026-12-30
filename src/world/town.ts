import type { BufferGeometry } from 'three';
import type { Collider } from '../physics/player';
import type { Vec3 } from '../physics/lorentz';
import type { Skin } from './finishes';
import * as furniture from './furniture';
import { BAY, buildHouse, randomHouse } from './houses';
import { BEACON, noticeRow, shopRow, STREET } from './layout';
import { MeshBuilder } from './meshBuilder';
import { random } from './random';
import { buildTree } from './vegetation';

export interface Town {
  /** everything opaque */
  solid: BufferGeometry;
  /** leaf cards, drawn double-sided and cut out by their detail map */
  leaves: BufferGeometry;
  /** overhead cables, too thin to be drawn like the rest */
  wires: BufferGeometry;
  colliders: Collider[];
  bounds: Collider;
}

const { halfLength, kerb, frontX, squareHalf, lampX, lampSpacing, roadHalfWidth } = STREET;

export function buildTown(): Town {
  const mesh = new MeshBuilder();
  const leaves = new MeshBuilder();
  const wires = new MeshBuilder();
  const colliders: Collider[] = [];
  const block = (x: number, z: number, w: number, d = w) =>
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  /** Places something on the raised pavement and, given a width, makes it solid. */
  const put = (x: number, z: number, yaw: number, width: number, build: () => void) => {
    mesh.at([x, kerb, z], yaw, () => leaves.at([x, kerb, z], yaw, build));
    if (width) block(x, z, width);
  };

  kerbs(mesh);
  houses(mesh, block);

  const rnd = random(21);
  const lampZ: number[] = [];
  for (let z = -halfLength + lampSpacing / 2; z < halfLength; z += lampSpacing) lampZ.push(z);
  for (const side of [-1, 1]) {
    for (const z of lampZ) put(side * lampX, z, 0, 0.35, () => furniture.streetLamp(mesh));
    // Trees midway between lamps, with benches and bins under some of them
    lampZ.slice(1).forEach((lz, i) => {
      for (const dz of [-6.2, 6.2]) {
        const z = lz - lampSpacing / 2 + dz;
        if (Math.abs(z) < squareHalf - 6) continue;
        put(side * 13, z, 0, 0.5, () => {
          mesh.lathe([0, 0, 0], [[0.75, 0.015], [0.3, 0.02]], 'iron', 12);
          mesh.lathe([0, 0, 0], [[0.3, 0.012], [0, 0.03]], 'soil', 12);
          buildTree(mesh, leaves, rnd.int(1, 1e6));
        });
      }
      const mid = lz - lampSpacing / 2;
      if (Math.abs(mid) < squareHalf) return;
      if (i % 2) put(side * 11.6, mid, (-side * Math.PI) / 2, 0.8, () => furniture.bench(mesh));
      else put(side * 14.2, mid, 0, 1.3, () => furniture.cafeTable(mesh, rnd.pick(['awningRed', 'awningGreen', 'awningBlue'] as const)));
      put(side * 11.2, mid + 2.2, 0, 0.5, () => furniture.bin(mesh));
      put(side * 15.9, mid + rnd.range(-3, 3), (-side * Math.PI) / 2, 0.8, () => furniture.planter(mesh, leaves, rnd));
    });
    for (const z of [-62.5, 62.5]) put(side * 10.4, z + 6, (-side * Math.PI) / 2, 1.4, () => furniture.shelter(mesh));
  }
  for (let z = -125; z <= 125; z += 25) for (const x of [-4.9, 4.9]) put(x, z, 0, 0.35, () => furniture.streetClock(mesh));
  for (const x of [-4.6, 4.6]) for (let z = -squareHalf + 2; z < squareHalf; z += 2.4) if (Math.abs(z) > 1.5) put(x, z, 0, 0.25, () => furniture.bollard(mesh));

  wires.at([0, kerb, 0], 0, () => furniture.overheadWires(wires, lampZ.filter((z) => Math.abs(z) > squareHalf)));
  for (const x of [-STREET.trackX, STREET.trackX])
    for (const end of [-1, 1]) {
      mesh.at([x, kerb, end * halfLength], end > 0 ? Math.PI : 0, () => furniture.tunnelPortal(mesh));
      block(x, end * (halfLength + 4), 5.6, 8.8);
    }

  square(mesh, leaves, put, rnd);
  signs(mesh, block);
  countryside(mesh, leaves);

  return {
    solid: mesh.build(),
    leaves: leaves.build(),
    wires: wires.build(),
    colliders,
    bounds: { minX: -38, maxX: 38, minZ: -halfLength + 2, maxZ: halfLength - 2 },
  };
}

type Put = (x: number, z: number, yaw: number, width: number, build: () => void) => void;

/** Kerbstones, painted alternately: a ruler of 1 m blocks running the length of the street. */
function kerbs(mesh: MeshBuilder) {
  for (const side of [-1, 1])
    for (let z = -halfLength; z < halfLength; z++) {
      const skin: Skin = z % 2 ? 'kerbBlack' : 'kerbWhite';
      const [x, h] = [side * roadHalfWidth, kerb + 0.01];
      mesh.at([x, 0, z + 0.5], (-side * Math.PI) / 2, () => {
        mesh.quad([-0.495, 0, 0.15], [0.99, 0, 0], [0, h - 0.03, 0], skin, 0.5);
        mesh.quad([-0.495, h - 0.03, 0.15], [0.99, 0, 0], [0, 0.03, -0.03], skin, 0.5);
        mesh.quad([-0.495, h, 0.12], [0.99, 0, 0], [0, 0, -0.27], skin, 0.5);
      });
    }
}

function houses(mesh: MeshBuilder, block: (x: number, z: number, w: number, d: number) => void) {
  const rnd = random(11);
  let index = 0;
  for (const side of [-1, 1])
    for (const half of [-1, 1]) {
      // From the square outwards, wall to wall with an occasional alley
      let z = squareHalf;
      while (z < halfLength + 6) {
        const bays = rnd.int(3, 6);
        const width = bays * BAY;
        const house = randomHouse(rnd, index++);
        const center = half * (z + width / 2);
        mesh.at([side * frontX, kerb, center], (-side * Math.PI) / 2, () => buildHouse(mesh, { ...house, bays }, rnd, shopRow));
        block(side * (frontX + house.depth / 2), center, house.depth, width);
        z += width + (rnd.chance(0.15) ? 3.5 : 0);
      }
    }
}

function square(mesh: MeshBuilder, leaves: MeshBuilder, put: Put, rnd: ReturnType<typeof random>) {
  put(BEACON.x, BEACON.z, 0, 3.6, () => furniture.lighthouse(mesh));
  put(-26, 0, 0, 6.4, () => furniture.fountain(mesh));
  for (const side of [-1, 1])
    for (const z of [-13, 13])
      for (const x of [20, 27, 34])
        put(side * x, z, 0, 0.5, () => buildTree(mesh, leaves, rnd.int(1, 1e6), 1.1));
  for (const z of [-8, 8])
    for (const x of [-30, -22, 22, 30]) put(x, z, z > 0 ? Math.PI : 0, 0.9, () => furniture.bench(mesh));
}

/** Gantries over the road. Ink finishes are readable only at the right Doppler shift. */
function signs(mesh: MeshBuilder, block: (x: number, z: number, w: number, d?: number) => void) {
  const limit: Skin = ['signBlue', noticeRow('limit')];
  const ruler: Skin = ['signBlue', noticeRow('kerb')];
  const infrared: Skin = ['signInfrared', noticeRow('infrared')];
  const ultraviolet: Skin = ['signUltraviolet', noticeRow('ultraviolet')];
  const at = (z: number, facingStart: Skin, facingEnd: Skin) => {
    mesh.at([0, kerb, z], 0, () => furniture.gantry(mesh, facingStart, facingEnd));
    for (const x of [-4.45, 4.45]) block(x, z, 0.2, 0.5);
  };
  at(105, limit, ultraviolet);
  at(55, infrared, ultraviolet);
  at(23, ruler, ruler);
  at(-55, infrared, infrared);
  at(-105, ultraviolet, limit);
}

/** Trees behind the square and hills on the horizon. */
function countryside(mesh: MeshBuilder, leaves: MeshBuilder) {
  const rnd = random(5);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const at: Vec3 = [side * rnd.range(48, 85), 0, rnd.range(-55, 55)];
    mesh.at(at, 0, () => leaves.at(at, 0, () => buildTree(mesh, leaves, rnd.int(1, 1e6), rnd.range(1.2, 1.7))));
  }
  const ridge = (a: number, r: number) =>
    (r - 700) * 0.12 * (1 + 0.55 * Math.sin(3 * a + 1) + 0.35 * Math.sin(7 * a + r / 400) + 0.2 * Math.sin(17 * a + 2 + r / 230) + 0.08 * Math.sin(41 * a));
  mesh.surface(
    (s, t) => {
      const a = 2 * Math.PI * s;
      const r = 700 + 1900 * t;
      return [r * Math.cos(a), Math.max(-1, ridge(a, r)), r * Math.sin(a)];
    }, 220, 10, 'hills', (s, t) => [s * 2 * Math.PI * 1500, t * 1900]);
}
