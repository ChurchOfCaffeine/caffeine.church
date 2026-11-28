import * as THREE from 'three/webgpu';
import * as T from './textures.js';
import { archOutline, archBand, archCurve, archApex, shift, circlePoints, fitUV, boxUV, m4, Batch } from './geo.js';

export const L = {
  nave: 6,
  wall: 10.5,
  front: 2,
  back: -46,
  chancel: -37,
  columns: [-2, -8, -14, -20, -26, -32, -38],
  spring: 6,
  clerestory: 15,
  aisleCeil: 11,
  vaultK: 0.7,
  platform: 0.8,
  rose: { y: 17.4, r: 3.4 },
};

const PIER_R = 0.55;

function stoneMat(opts) {
  const map = T.texture(T.stone(opts), { repeat: [0.25, 0.25] });
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.2, roughness: 0.92 });
}

function glassMat(canvas, boost = 2.2) {
  return new THREE.MeshBasicMaterial({ map: T.texture(canvas), color: new THREE.Color(boost, boost * 0.92, boost * 0.85), side: THREE.DoubleSide });
}

function sideWallShape() {
  const u0 = -L.front, u1 = -L.back;
  const outline = [new THREE.Vector2(u0, 0)];
  const bayU = L.columns.map((z) => -z);
  for (let i = 0; i < bayU.length - 1; i++) {
    const c = (bayU[i] + bayU[i + 1]) / 2;
    outline.push(...shift(archOutline(3 - PIER_R, L.spring, 1, 0), c));
  }
  outline.push(new THREE.Vector2(u1, 0), new THREE.Vector2(u1, L.clerestory), new THREE.Vector2(u0, L.clerestory));
  const shape = new THREE.Shape(outline);
  for (const c of clerestoryU()) shape.holes.push(new THREE.Path(shift(archOutline(1, 12.6, 1.2, 11.6), c)));
  shape.holes.push(new THREE.Path(shift(archOutline(1.1, 8, 1.2, 3), 42)));
  return shape;
}

const clerestoryU = () => [5, 11, 17, 23, 29, 35, 42];
const bayCentersZ = () => [-5, -11, -17, -23, -29, -35];

export function buildChurch(scene) {
  const wall = stoneMat({ base: [96, 84, 72], seed: 1 });
  const trim = stoneMat({ base: [128, 114, 96], rows: 4, cols: 2, seed: 2 });
  const vaultTex = T.texture(T.vault(), { repeat: [0.3, 0.3] });
  const vault = new THREE.MeshStandardMaterial({ map: vaultTex, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: vaultTex, emissiveIntensity: 0.06 });
  const woodTex = T.texture(T.wood(4, [34, 18, 9]), { repeat: [0.5, 0.5] });
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a848, metalness: 1, roughness: 0.3, emissive: 0x8a5a10, emissiveIntensity: 0.5 });

  const batch = new Batch();
  const colliders = { circles: [], boxes: [] };

  const sideShape = sideWallShape();
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.8, bevelEnabled: false, curveSegments: 1 });
  for (const s of [-1, 1]) {
    batch.add(wall, sideGeo, m4([s * L.nave - 0.4, 0, 0], [0, Math.PI / 2, 0]));
    colliders.boxes.push({ minX: s * L.nave - 0.4, maxX: s * L.nave + 0.4, minZ: -2, maxZ: L.front });
    colliders.boxes.push({ minX: s * L.nave - 0.4, maxX: s * L.nave + 0.4, minZ: L.back, maxZ: -38 });
  }

  const archTrim = new THREE.ExtrudeGeometry(new THREE.Shape(archBand(3 - PIER_R, L.spring, 1, -0.02, 0.32)), { depth: 1.0, bevelEnabled: false });
  for (const s of [-1, 1]) {
    for (let i = 0; i < L.columns.length - 1; i++) {
      const z = (L.columns[i] + L.columns[i + 1]) / 2;
      batch.add(trim, archTrim, m4([s * L.nave - 0.5, 0, z], [0, Math.PI / 2, 0]));
    }
  }

  const pier = [
    [new THREE.CylinderGeometry(PIER_R, PIER_R, 5.6, 24), [0, 3.2, 0]],
    [new THREE.CylinderGeometry(0.8, 0.85, 0.4, 8), [0, 0.2, 0]],
    [new THREE.CylinderGeometry(0.7, 0.75, 0.15, 8), [0, 0.47, 0]],
    [new THREE.CylinderGeometry(0.78, 0.56, 0.45, 24), [0, 6.0, 0]],
    [boxUV(1.7, 0.22, 1.7), [0, 6.33, 0]],
  ];
  const shaft = new THREE.CylinderGeometry(0.17, 0.17, 5.6, 12);
  for (const z of L.columns) {
    for (const s of [-1, 1]) {
      const x = s * L.nave;
      for (const [g, p] of pier) batch.add(trim, g, m4([x + p[0], p[1], z + p[2]]));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        batch.add(trim, shaft, m4([x + Math.cos(a) * 0.52, 3.2, z + Math.sin(a) * 0.52]));
      }
      const up = new THREE.CylinderGeometry(0.15, 0.15, L.clerestory - 6.45, 12);
      batch.add(trim, up, m4([x - s * 0.5, (L.clerestory + 6.45) / 2, z]));
      colliders.circles.push({ x, z, r: 0.85 });
    }
  }

  const outerShape = new THREE.Shape([
    new THREE.Vector2(-L.front, 0), new THREE.Vector2(38, 0), new THREE.Vector2(38, L.aisleCeil), new THREE.Vector2(-L.front, L.aisleCeil),
  ]);
  const windowsZ = bayCentersZ();
  for (const z of windowsZ) outerShape.holes.push(new THREE.Path(shift(archOutline(1, 7, 1.25, 2.4), -z)));
  const outerGeo = new THREE.ExtrudeGeometry(outerShape, { depth: 0.6, bevelEnabled: false });
  for (const s of [-1, 1]) batch.add(wall, outerGeo, m4([s > 0 ? L.wall : -L.wall - 0.6, 0, 0], [0, Math.PI / 2, 0]));

  const aisleEnd = boxUV(L.wall - L.nave, L.aisleCeil, 0.6);
  for (const s of [-1, 1]) batch.add(wall, aisleEnd, m4([s * (L.nave + L.wall) / 2, L.aisleCeil / 2, -38.3]));

  const frontGeo = boxUV(2 * L.wall + 1.2, 26, 0.6);
  batch.add(wall, frontGeo, m4([0, 13, L.front + 0.3]));

  const backShape = new THREE.Shape([
    new THREE.Vector2(-L.nave - 0.5, 0), new THREE.Vector2(L.nave + 0.5, 0), new THREE.Vector2(L.nave + 0.5, 26), new THREE.Vector2(-L.nave - 0.5, 26),
  ]);
  backShape.holes.push(new THREE.Path(circlePoints(0, L.rose.y, L.rose.r, 72)));
  const backWall = new THREE.Mesh(new THREE.ExtrudeGeometry(backShape, { depth: 0.6, bevelEnabled: false }), wall);
  backWall.position.z = L.back - 0.6;
  backWall.receiveShadow = true;
  scene.add(backWall);

  const roseTrim = new THREE.Shape(circlePoints(0, L.rose.y, L.rose.r + 0.45, 72));
  roseTrim.holes.push(new THREE.Path(circlePoints(0, L.rose.y, L.rose.r, 72)));
  batch.add(trim, new THREE.ExtrudeGeometry(roseTrim, { depth: 0.25, bevelEnabled: false }), m4([0, 0, L.back]));

  const vaultHW = L.nave + 0.4;
  const vaultShape = new THREE.Shape([...archCurve(vaultHW, L.clerestory, L.vaultK, 0, 40), ...archCurve(vaultHW, L.clerestory, L.vaultK, 0.6, 40).reverse()]);
  const vaultGeo = new THREE.ExtrudeGeometry(vaultShape, { depth: L.front - L.back + 0.6, bevelEnabled: false });
  const vaultMesh = new THREE.Mesh(vaultGeo, vault);
  vaultMesh.position.z = L.back - 0.3;
  scene.add(vaultMesh);

  const rib = new THREE.ExtrudeGeometry(new THREE.Shape(archBand(vaultHW, L.clerestory, L.vaultK, -0.32, 0.05)), { depth: 0.4, bevelEnabled: false, curveSegments: 1 });
  const apexY = archApex(vaultHW, L.clerestory, L.vaultK);
  const boss = new THREE.SphereGeometry(0.32, 16, 12);
  for (const z of [...L.columns, -46 + 0.2]) {
    batch.add(trim, rib, m4([0, 0, z - 0.2]));
    batch.add(gold, boss, m4([0, apexY - 0.4, z]));
  }
  batch.add(trim, boxUV(0.3, 0.3, L.front - L.back), m4([0, apexY - 0.15, (L.front + L.back) / 2]));

  const ceil = new THREE.PlaneGeometry(L.wall - L.nave - 0.4, L.front + 38);
  for (const s of [-1, 1]) {
    batch.add(wood, ceil, m4([s * (L.nave + 0.4 + L.wall) / 2, L.aisleCeil, (L.front - 38) / 2], [Math.PI / 2, 0, 0]));
    for (let z = L.front - 1; z > -38; z -= 2) {
      batch.add(wood, boxUV(L.wall - L.nave - 0.4, 0.35, 0.25), m4([s * (L.nave + 0.4 + L.wall) / 2, L.aisleCeil - 0.17, z]));
    }
  }

  const floorTex = T.texture(T.floor(), { repeat: [(2 * L.wall) / 4, (L.front - L.back) / 4] });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45, metalness: 0.05 });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * L.wall, L.front - L.back), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, (L.front + L.back) / 2);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const carpetTex = T.texture(T.carpet(), { repeat: [1, (L.front - L.chancel) / 2.4] });
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, L.front - 0.6 - L.chancel), new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 1 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.01, (L.front - 0.6 + L.chancel) / 2);
  scene.add(carpet);

  const marbleTex = T.texture(T.floor(13), { repeat: [0.5, 0.5] });
  const marble = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.35 });
  const depth = L.chancel - L.back;
  batch.add(marble, boxUV(2 * L.nave, L.platform, depth), m4([0, L.platform / 2, (L.chancel + L.back) / 2]));
  batch.add(marble, boxUV(2 * L.nave, 0.54, 0.8), m4([0, 0.27, L.chancel + 0.4]));
  batch.add(marble, boxUV(2 * L.nave, 0.27, 1.2), m4([0, 0.135, L.chancel + 0.6]));

  const doorShape = new THREE.Shape(archOutline(1.8, 3.6, 1, 0));
  const door = new THREE.ExtrudeGeometry(doorShape, { depth: 0.18, bevelEnabled: false });
  const iron = new THREE.MeshStandardMaterial({ color: 0x141210, metalness: 0.8, roughness: 0.5 });
  batch.add(wood, door, m4([0, 0, L.front - 0.1], [0, Math.PI, 0]));
  batch.add(trim, new THREE.ExtrudeGeometry(new THREE.Shape(archBand(1.8, 3.6, 1, 0, 0.4)), { depth: 0.3, bevelEnabled: false }), m4([0, 0, L.front - 0.05], [0, Math.PI, 0]));
  for (const y of [0.8, 2.0, 3.2]) batch.add(iron, new THREE.BoxGeometry(3.5, 0.1, 0.05), m4([0, y, L.front - 0.3]));
  batch.add(iron, new THREE.BoxGeometry(0.06, 5.4, 0.05), m4([0, 2.7, L.front - 0.3]));
  for (const x of [-0.35, 0.35]) batch.add(iron, new THREE.TorusGeometry(0.16, 0.025, 8, 24), m4([x, 1.6, L.front - 0.34]));

  batch.build(scene);

  addWindows(scene, windowsZ);
  addBanners(scene);
  addInscriptions(scene);

  return { colliders, apexY };
}

function addWindows(scene, windowsZ) {
  const lancet = fitUV(new THREE.ShapeGeometry(new THREE.Shape(archOutline(1, 7, 1.25, 2.4)), 12));
  const clere = fitUV(new THREE.ShapeGeometry(new THREE.Shape(archOutline(1, 12.6, 1.2, 11.6)), 12));
  const chancelWin = fitUV(new THREE.ShapeGeometry(new THREE.Shape(archOutline(1.1, 8, 1.2, 3)), 12));
  let seed = 100;
  const motifs = T.MOTIF_NAMES;
  const pick = () => motifs[seed % motifs.length];
  for (const s of [-1, 1]) {
    const rot = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    windowsZ.forEach((z) => {
      const m = new THREE.Mesh(lancet, glassMat(T.stainedGlass(pick(), seed++)));
      m.position.set(s * (L.wall + 0.3), 0, z);
      m.rotation.y = rot;
      scene.add(m);
    });
    clerestoryU().forEach((u) => {
      const m = new THREE.Mesh(clere, glassMat(T.stainedGlass(pick(), seed++), 1.8));
      m.position.set(s * L.nave, 0, -u);
      m.rotation.y = rot;
      scene.add(m);
    });
    const cw = new THREE.Mesh(chancelWin, glassMat(T.stainedGlass('eye', seed++)));
    cw.position.set(s * L.nave, 0, -42);
    cw.rotation.y = rot;
    scene.add(cw);
  }
  const rose = new THREE.Mesh(new THREE.CircleGeometry(L.rose.r, 72), glassMat(T.roseWindow(), 2.6));
  rose.position.set(0, L.rose.y, L.back - 0.3);
  scene.add(rose);
}

function addBanners(scene) {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const geo = new THREE.PlaneGeometry(1.3, 3.9);
  for (const [k, z] of L.columns.slice(1, 6).entries()) {
    for (const s of [-1, 1]) {
      const i = s < 0 ? k : k + 5;
      const tex = T.texture(T.banner(200 + i, numerals[i]));
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.08 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(s * (L.nave - 0.72), 12.4, z);
      m.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(m);
    }
  }
}

export function plaque(text, w, opts) {
  const c = T.lettering(text, opts);
  const mat = new THREE.MeshBasicMaterial({ map: T.texture(c), transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, (w * c.height) / c.width), mat);
}

function addInscriptions(scene) {
  const veni = plaque('VENI · VIDI · BIBISTI', 7);
  veni.position.set(0, 7.9, L.front - 0.02);
  veni.rotation.y = Math.PI;
  scene.add(veni);

  const sees = plaque('THE BEAN SEES ALL', 5.6);
  sees.position.set(0, 9.0, L.front - 0.02);
  sees.rotation.y = Math.PI;
  scene.add(sees);

  const awakens = plaque('THE BEAN AWAKENS ALL', 8);
  awakens.position.set(0, 3.4, L.back + 0.02);
  scene.add(awakens);

  const beam = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.7, 0.35), new THREE.MeshStandardMaterial({ color: 0x1c0e06, roughness: 0.8 }));
  beam.position.set(0, 16.4, -37.5);
  scene.add(beam);
  const worthy = plaque('IF YOU ARE WORTHY · WE WILL FIND YOU', 11, { size: 80, spacing: 10 });
  worthy.position.set(0, 16.4, -37.3);
  scene.add(worthy);
}
