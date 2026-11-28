import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';
import { m4, Batch, fitUV, boxUV } from './geo.js';
import { L, plaque } from './church.js';
import { commandments } from './scripture.js';

const UP = new THREE.Vector3(0, 1, 0);

class Billboards {
  constructor(scene, count, map, { upright = false, blending = THREE.AdditiveBlending } = {}) {
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending, toneMapped: true });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color());
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.size = new Float32Array(count * 2);
    this.color = new Float32Array(count * 3);
    this.upright = upright;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.c = new THREE.Color();
    scene.add(this.mesh);
  }

  set(i, x, y, z, sx, sy, r, g, b) {
    this.pos.set([x, y, z], i * 3);
    this.size.set([sx, sy], i * 2);
    this.color.set([r, g, b], i * 3);
  }

  commit(camera) {
    if (this.upright) {
      camera.getWorldDirection(this.v);
      this.q.setFromAxisAngle(UP, Math.atan2(-this.v.x, -this.v.z));
    } else {
      this.q.copy(camera.quaternion);
    }
    for (let i = 0; i < this.count; i++) {
      this.v.fromArray(this.pos, i * 3);
      this.s.set(this.size[i * 2], this.size[i * 2 + 1], 1);
      this.mesh.setMatrixAt(i, this.m.compose(this.v, this.q, this.s));
      this.mesh.setColorAt(i, this.c.fromArray(this.color, i * 3));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

export function beanGeometry(detail = 64) {
  let g = new THREE.SphereGeometry(1, Math.round(detail * 1.5), detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    let z = p.getZ(i);
    if (z > 0) z *= 0.5;
    const d = x - 0.14 * Math.sin(y * 2.4);
    z -= Math.exp(-(d * d) / 0.006) * Math.max(0, z) * (1 - Math.abs(y) * 0.35) * 0.75;
    p.setXYZ(i, x * 0.66, y, z * 0.62);
  }
  g.computeVertexNormals();
  return g;
}

function lathe(points, segs = 32) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

function hash(i) {
  const s = Math.sin(i * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export function buildProps(scene, colliders) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a848, metalness: 1, roughness: 0.28, emissive: 0x9a6a18, emissiveIntensity: 0.35 });
  const brightGold = new THREE.MeshStandardMaterial({ color: 0xffd070, metalness: 1, roughness: 0.25, emissive: 0xffa030, emissiveIntensity: 0.55 });
  const polishedGold = new THREE.MeshStandardMaterial({ color: 0xa87a2c, metalness: 1, roughness: 0.34, envMapIntensity: 2.5 });
  const woodTex = T.texture(T.wood(9, [40, 20, 10]), { repeat: [1, 1] });
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x1a0c05, roughness: 0.75 });
  const stoneTex = T.texture(T.stone({ base: [150, 136, 118], rows: 3, cols: 2, seed: 31 }), { repeat: [0.5, 0.5] });
  const pale = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.6 });
  const wax = new THREE.MeshStandardMaterial({ color: 0xeadcc0, roughness: 0.6, emissive: 0x3a2010, emissiveIntensity: 0.6 });
  const crimson = new THREE.MeshStandardMaterial({ color: 0x4a0608, roughness: 1 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x121010, metalness: 0.7, roughness: 0.5 });

  const batch = new Batch();
  const candles = [];
  const steamEmitters = [];
  const interact = [];
  const updaters = [];

  const rows = [];
  for (let z = -5; z > -29.6; z -= 1.3) rows.push(z);
  const pewParts = [
    [new THREE.BoxGeometry(3.9, 0.07, 0.44), [0, 0.46, 0], [0, 0, 0]],
    [new THREE.BoxGeometry(3.9, 0.55, 0.06), [0, 0.8, 0.24], [-0.12, 0, 0]],
    [new THREE.BoxGeometry(3.9, 0.08, 0.16), [0, 0.13, -0.42], [0, 0, 0]],
    [new THREE.BoxGeometry(3.9, 0.1, 0.05), [0, 0.22, 0.22], [0, 0, 0]],
  ];
  const pewEnd = new THREE.BoxGeometry(0.08, 0.98, 0.66);
  const pewCap = new THREE.CylinderGeometry(0.33, 0.33, 0.08, 16, 1, false, 0, Math.PI);
  for (const z of rows) {
    for (const s of [-1, 1]) {
      const cx = s * 3.55;
      for (const [g, p, r] of pewParts) batch.add(wood, g, m4([cx + p[0], p[1], z + p[2]], r));
      for (const e of [-1.97, 1.97]) {
        batch.add(darkWood, pewEnd, m4([cx + e, 0.49, z + 0.02]));
        batch.add(darkWood, pewCap, m4([cx + e, 0.98, z + 0.02], [0, 0, Math.PI / 2]));
      }
      colliders.boxes.push({ minX: cx - 2.02, maxX: cx + 2.02, minZ: z - 0.25, maxZ: z + 0.29 });
    }
  }

  const top = L.platform;
  const altarZ = -42.6;
  batch.add(pale, boxUV(3.4, 1.1, 1.3), m4([0, top + 0.55, altarZ]));
  batch.add(pale, boxUV(3.8, 0.12, 1.55), m4([0, top + 1.16, altarZ]));
  batch.add(gold, new THREE.BoxGeometry(3.5, 0.06, 1.4), m4([0, top + 0.03, altarZ]));
  const frontal = plaque('✦ IN CAFFEINE VERITAS ✦', 3.0, { size: 120, color: '#e0b860', spacing: 14 });
  frontal.position.set(0, top + 0.62, altarZ + 0.66);
  scene.add(frontal);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), crimson);
  cloth.position.set(0, top + 0.62, altarZ + 0.655);
  scene.add(cloth);
  colliders.boxes.push({ minX: -2, maxX: 2, minZ: altarZ - 0.8, maxZ: altarZ + 0.8 });
  const altarTop = top + 1.22;

  const chalice = lathe([[0, 0], [0.17, 0], [0.17, 0.025], [0.07, 0.06], [0.035, 0.13], [0.06, 0.17], [0.035, 0.2], [0.05, 0.22], [0.13, 0.26], [0.16, 0.33], [0.165, 0.4], [0.15, 0.4], [0.14, 0.34], [0, 0.3]]);
  batch.add(brightGold, chalice, m4([0, altarTop, altarZ + 0.15]));
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.145, 32), new THREE.MeshStandardMaterial({ color: 0x1a0904, roughness: 0.08, emissive: 0x2a1000, emissiveIntensity: 0.5 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(0, altarTop + 0.37, altarZ + 0.15);
  scene.add(coffee);
  steamEmitters.push({ x: 0, y: altarTop + 0.4, z: altarZ + 0.15, spread: 0.08, size: 0.25, rise: 0.35, life: 3.2 });

  const mokaX = 0.95;
  batch.add(gold, new THREE.CylinderGeometry(0.13, 0.17, 0.26, 8), m4([mokaX, altarTop + 0.13, altarZ]));
  batch.add(gold, new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8), m4([mokaX, altarTop + 0.285, altarZ]));
  batch.add(gold, new THREE.CylinderGeometry(0.17, 0.12, 0.3, 8), m4([mokaX, altarTop + 0.46, altarZ]));
  batch.add(gold, new THREE.ConeGeometry(0.17, 0.08, 8), m4([mokaX, altarTop + 0.65, altarZ]));
  batch.add(darkWood, new THREE.SphereGeometry(0.03, 10, 8), m4([mokaX, altarTop + 0.7, altarZ]));
  batch.add(darkWood, new THREE.BoxGeometry(0.05, 0.28, 0.05), m4([mokaX - 0.22, altarTop + 0.47, altarZ]));
  batch.add(gold, new THREE.ConeGeometry(0.04, 0.12, 6), m4([mokaX + 0.18, altarTop + 0.58, altarZ], [0, 0, -1.1]));

  const bookX = -0.95;
  batch.add(crimson, new THREE.BoxGeometry(0.62, 0.03, 0.44), m4([bookX, altarTop + 0.02, altarZ]));
  const pages = new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 0.9, emissive: 0x3a2a10, emissiveIntensity: 0.4 });
  for (const s of [-1, 1]) batch.add(pages, new THREE.BoxGeometry(0.28, 0.04, 0.4), m4([bookX + s * 0.15, altarTop + 0.06, altarZ], [0, 0, s * -0.12]));

  const stick = lathe([[0, 0], [0.15, 0], [0.15, 0.03], [0.06, 0.08], [0.035, 0.2], [0.055, 0.36], [0.03, 0.5], [0.03, 0.82], [0.075, 0.88], [0.075, 0.92], [0, 0.92]], 24);
  for (const s of [-1, 1]) {
    batch.add(gold, stick, m4([s * 1.5, altarTop, altarZ]));
    candles.push({ x: s * 1.5, y: altarTop + 0.92, z: altarZ, h: 0.5, r: 0.04, big: true });
  }

  const wallZ = L.back + 0.45;
  const BEAN = 1.5;
  const beanCenter = new THREE.Vector3(0, 10.2, wallZ + 1.15);
  const rays = new THREE.Group();
  const rayGeo = new THREE.BoxGeometry(1, 0.07, 0.03);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const len = i % 2 ? 1.4 : 2.4;
    const r = new THREE.Mesh(rayGeo, polishedGold);
    r.scale.set(len, i % 2 ? 1 : 1.6, 1);
    r.position.set(Math.cos(a) * (1.85 + len / 2), Math.sin(a) * (1.85 + len / 2), 0);
    r.rotation.z = a;
    r.castShadow = true;
    rays.add(r);
  }
  rays.position.set(beanCenter.x, beanCenter.y, wallZ + 0.22);
  scene.add(rays);

  const beanMat = new THREE.MeshPhysicalMaterial({ color: 0x6a3410, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18, emissive: 0x5a2206, emissiveIntensity: 0.35 });
  const bean = new THREE.Mesh(beanGeometry(72), beanMat);
  bean.scale.setScalar(BEAN);
  bean.position.copy(beanCenter);
  bean.castShadow = true;
  scene.add(bean);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 16, 96), polishedGold);
  halo.position.set(0, beanCenter.y + 1.4, wallZ + 0.3);
  scene.add(halo);
  const crown = new THREE.Group();
  crown.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 40), darkWood));
  const thorn = new THREE.ConeGeometry(0.025, 0.16, 6);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const t = new THREE.Mesh(thorn, darkWood);
    t.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.43, (hash(i) - 0.5) * 0.06);
    t.rotation.z = a - Math.PI / 2 + (hash(i + 9) - 0.5) * 0.8;
    crown.add(t);
  }
  crown.rotation.x = Math.PI / 2 - 0.25;
  crown.position.set(0, beanCenter.y + 1.2, beanCenter.z - 0.1);
  crown.scale.set(1.62, 0.92, 1.3);
  scene.add(crown);
  updaters.push((t) => {
    rays.rotation.z = t * 0.03;
    beanMat.emissiveIntensity = 0.35 + Math.sin(t * 0.9) * 0.15;
    bean.position.y = beanCenter.y + Math.sin(t * 0.6) * 0.02;
  });

  const spot = new THREE.SpotLight(0xffb868, 260, 34, 0.42, 0.7, 2);
  spot.position.set(0, 18, -35.5);
  spot.target.position.copy(beanCenter);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004;
  spot.shadow.camera.near = 4;
  spot.shadow.camera.far = 30;
  scene.add(spot, spot.target);

  const tabShape = new THREE.Shape();
  tabShape.moveTo(-0.7, 0);
  tabShape.lineTo(-0.7, 1.4);
  tabShape.absarc(0, 1.4, 0.7, Math.PI, 0, true);
  tabShape.lineTo(0.7, 0);
  tabShape.closePath();
  const tabGeo = new THREE.ExtrudeGeometry(tabShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 32 });
  const faceGeo = fitUV(new THREE.ShapeGeometry(tabShape, 32));
  const tabStone = new THREE.MeshStandardMaterial({ color: 0x7a6e5e, roughness: 0.85 });
  const shelf = boxUV(1.8, 0.16, 0.42);
  const corbel = boxUV(0.8, 0.34, 0.3);
  commandments.forEach((item, i) => {
    const s = i < 5 ? -1 : 1;
    const z = L.columns[1 + (i % 5)];
    const g = new THREE.Group();
    g.position.set(s * L.wall, 0, z);
    g.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    const slab = new THREE.Mesh(tabGeo, tabStone);
    slab.position.set(0, 1.25, 0.03);
    const tex = T.texture(T.tablet(item, 40 + i));
    const face = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0xffd8a0, emissiveMap: tex, emissiveIntensity: 0.1 }));
    face.position.set(0, 1.25, 0.198);
    const ledge = new THREE.Mesh(shelf, pale);
    ledge.position.set(0, 1.1, 0.21);
    const brace = new THREE.Mesh(corbel, pale);
    brace.position.set(0, 0.86, 0.15);
    g.add(slab, face, ledge, brace);
    scene.add(g);
    g.updateMatrix();
    for (const dx of [-0.78, 0.78]) {
      const p = new THREE.Vector3(dx, 1.18, 0.26).applyMatrix4(g.matrix);
      candles.push({ x: p.x, y: p.y, z: p.z, h: 0.22, r: 0.035 });
    }
    interact.push({ id: 'commandment', index: i, x: s * (L.wall - 1.4), z, r: 2.4, label: `read Commandment ${item.num}` });
  });

  const tallStick = lathe([[0, 0], [0.26, 0], [0.26, 0.05], [0.1, 0.14], [0.06, 0.4], [0.09, 0.62], [0.05, 0.8], [0.05, 1.3], [0.12, 1.38], [0.12, 1.42], [0, 1.42]], 24);
  for (const s of [-1, 1]) {
    batch.add(gold, tallStick, m4([s * 4.1, top, -40.4]));
    candles.push({ x: s * 4.1, y: top + 1.42, z: -40.4, h: 0.6, r: 0.065, big: true });
    colliders.circles.push({ x: s * 4.1, z: -40.4, r: 0.4 });
  }
  interact.push({ id: 'ritual', x: 0, z: altarZ + 1.2, r: 2.6, label: 'kneel at the altar' });

  for (const s of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const x = s * (1.6 + hash(i * 3 + s) * 3.8);
      const z = L.chancel - 0.2 - hash(i * 7 + s) * 1.4;
      candles.push({ x, y: top, z, h: 0.12 + hash(i * 11 + s) * 0.45, r: 0.035 + hash(i * 5) * 0.03 });
    }
  }

  const sigilZ = -32.8;
  const sigilMat = new THREE.MeshBasicMaterial({ map: T.texture(T.sigil()), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1.2, 0.7, 0.3) });
  const sigil = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), sigilMat);
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.set(0, 0.02, sigilZ);
  scene.add(sigil);
  updaters.push((t) => {
    const k = 0.75 + Math.sin(t * 0.7) * 0.25;
    sigilMat.color.setRGB(1.4 * k, 0.75 * k, 0.3 * k);
    sigil.rotation.z = t * 0.01;
  });
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    candles.push({ x: Math.cos(a) * 1.98, y: 0, z: sigilZ + Math.sin(a) * 1.98, h: 0.32, r: 0.06 });
  }

  const fontX = -3.2, fontZ = -1.4;
  batch.add(pale, lathe([[0, 0], [0.55, 0], [0.55, 0.12], [0.32, 0.2], [0.22, 0.35], [0.22, 0.75], [0.3, 0.82], [0.75, 0.95], [0.82, 1.08], [0.74, 1.1], [0.62, 1.0], [0, 0.94]], 32), m4([fontX, 0, fontZ]));
  const crema = document.createElement('canvas');
  crema.width = crema.height = 256;
  const cg = crema.getContext('2d');
  const grad = cg.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, '#0c0502');
  grad.addColorStop(0.7, '#1e0c04');
  grad.addColorStop(0.9, '#5a3416');
  grad.addColorStop(1, '#7a5228');
  cg.fillStyle = grad;
  cg.fillRect(0, 0, 256, 256);
  const espresso = new THREE.Mesh(new THREE.CircleGeometry(0.68, 48), new THREE.MeshStandardMaterial({ map: T.texture(crema), roughness: 0.05 }));
  espresso.rotation.x = -Math.PI / 2;
  espresso.position.set(fontX, 1.03, fontZ);
  scene.add(espresso);
  steamEmitters.push({ x: fontX, y: 1.05, z: fontZ, spread: 0.45, size: 0.5, rise: 0.3, life: 4 });
  colliders.circles.push({ x: fontX, z: fontZ, r: 0.95 });
  interact.push({ id: 'font', x: fontX, z: fontZ, r: 2.2, label: 'take a cup of the holy espresso' });

  const cx = -9.7, cz = -11;
  batch.add(darkWood, new THREE.BoxGeometry(0.1, 2.8, 3.2), m4([cx - 0.65, 1.4, cz]));
  for (const dz of [-1.6, 1.6]) batch.add(darkWood, new THREE.BoxGeometry(1.4, 2.8, 0.1), m4([cx, 1.4, cz + dz]));
  for (const dz of [-0.55, 0.55]) batch.add(darkWood, new THREE.BoxGeometry(1.4, 2.6, 0.08), m4([cx, 1.3, cz + dz]));
  batch.add(darkWood, new THREE.BoxGeometry(1.7, 0.25, 3.5), m4([cx, 2.92, cz]));
  batch.add(gold, new THREE.BoxGeometry(1.72, 0.05, 3.52), m4([cx, 2.8, cz]));
  batch.add(wood, new THREE.BoxGeometry(0.06, 2.3, 1.0), m4([cx + 0.68, 1.2, cz]));
  batch.add(iron, new THREE.BoxGeometry(0.04, 0.4, 0.4), m4([cx + 0.72, 1.7, cz]));
  const curtainGeo = new THREE.PlaneGeometry(1.0, 2.3, 24, 1);
  const cp = curtainGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 26) * 0.035);
  curtainGeo.computeVertexNormals();
  for (const dz of [-1.07, 1.07]) batch.add(crimson, curtainGeo, m4([cx + 0.7, 1.25, cz + dz], [0, Math.PI / 2, 0]));
  const confess = plaque('CONFESS THY DECAF', 2.6, { size: 110 });
  confess.position.set(cx + 0.87, 2.93, cz);
  confess.rotation.y = Math.PI / 2;
  scene.add(confess);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.1) }));
  lamp.position.set(cx + 0.7, 2.55, cz);
  scene.add(lamp);
  colliders.boxes.push({ minX: -10.6, maxX: cx + 0.8, minZ: cz - 1.7, maxZ: cz + 1.7 });
  interact.push({ id: 'confession', x: cx + 1.2, z: cz, r: 2.4, label: 'confess' });

  const votives = [];
  for (const rz of [-11, -23]) {
    const rx = 9.6;
    for (let tier = 0; tier < 3; tier++) {
      const y = 0.9 + tier * 0.22, x = rx - 0.25 + tier * 0.25;
      batch.add(iron, new THREE.BoxGeometry(0.28, 0.04, 2.2), m4([x, y, rz]));
      for (let k = 0; k < 9; k++) votives.push([x, y + 0.02, rz - 0.96 + k * 0.24]);
    }
    for (const dz of [-1.05, 1.05]) batch.add(iron, new THREE.BoxGeometry(0.06, 1.4, 0.06), m4([rx, 0.7, rz + dz]));
    colliders.boxes.push({ minX: rx - 0.5, maxX: 10.6, minZ: rz - 1.2, maxZ: rz + 1.2 });
  }
  const cup = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.04, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0x500606, emissive: 0xb01810, emissiveIntensity: 1.4, roughness: 0.2 }), votives.length);
  votives.forEach(([x, y, z], i) => {
    cup.setMatrixAt(i, m4([x, y + 0.04, z]));
    candles.push({ x, y: y + 0.06, z, h: 0, r: 0, votive: true });
  });
  scene.add(cup);

  for (const z of [-8, -22]) {
    const y = 7.6;
    const ring = new THREE.TorusGeometry(1.5, 0.05, 8, 64);
    batch.add(gold, ring, m4([0, y, z], [Math.PI / 2, 0, 0]));
    batch.add(gold, new THREE.TorusGeometry(1.38, 0.03, 8, 64), m4([0, y - 0.12, z], [Math.PI / 2, 0, 0]));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const from = new THREE.Vector3(Math.cos(a) * 1.5, y, z + Math.sin(a) * 1.5);
      const to = new THREE.Vector3(0, y + 2.6, z);
      const len = from.distanceTo(to);
      const mid = from.clone().add(to).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize());
      const chain = new THREE.CylinderGeometry(0.012, 0.012, len, 4);
      chain.applyQuaternion(q);
      batch.add(iron, chain, m4([mid.x, mid.y, mid.z]));
    }
    batch.add(iron, new THREE.CylinderGeometry(0.015, 0.015, 23 - (y + 2.6), 4), m4([0, (23 + y + 2.6) / 2, z]));
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      candles.push({ x: Math.cos(a) * 1.5, y: y + 0.05, z: z + Math.sin(a) * 1.5, h: 0.22, r: 0.03 });
    }
  }

  for (const z of L.columns.slice(0, 6)) {
    for (const s of [-1, 1]) {
      const x = s * (L.nave - 0.78);
      batch.add(iron, new THREE.BoxGeometry(0.28, 0.04, 0.12), m4([x + s * 0.1, 3.2, z]));
      candles.push({ x, y: 3.22, z, h: 0.2, r: 0.03 });
    }
  }

  const hb = document.createElement('canvas');
  hb.width = 512;
  hb.height = 768;
  const hctx = hb.getContext('2d');
  hctx.fillStyle = '#1a0c05';
  hctx.fillRect(0, 0, 512, 768);
  hctx.strokeStyle = '#b8862c';
  hctx.lineWidth = 10;
  hctx.strokeRect(16, 16, 480, 736);
  hctx.fillStyle = '#e8d8b8';
  hctx.textAlign = 'center';
  hctx.font = '700 58px Cinzel, serif';
  hctx.fillText("TODAY'S DOSE", 256, 110);
  hctx.font = '600 66px Cinzel, serif';
  ['II · RISTRETTO', 'IV · DOPPIO', 'VII · LUNGO', 'X · REFILL'].forEach((l, i) => hctx.fillText(l, 256, 250 + i * 135));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.5), new THREE.MeshStandardMaterial({ map: T.texture(hb), roughness: 0.8, emissive: 0xffffff, emissiveMap: T.texture(hb), emissiveIntensity: 0.05 }));
  board.position.set(L.nave - 0.9, 2.6, -31.15);
  board.rotation.y = -Math.PI / 2 + 0.5;
  scene.add(board);
  batch.add(iron, new THREE.BoxGeometry(0.05, 1.85, 0.05), m4([L.nave - 0.92, 0.93, -31.17]));

  const eye = new THREE.Group();
  eye.position.set(0, 13.2, L.front - 0.05);
  eye.rotation.y = Math.PI;
  const tri = (s) => [new THREE.Vector2(0, 1.85 * s), new THREE.Vector2(-1.6 * s, -0.92 * s), new THREE.Vector2(1.6 * s, -0.92 * s)];
  const triShape = new THREE.Shape(tri(1));
  triShape.holes.push(new THREE.Path(tri(0.86).reverse()));
  eye.add(new THREE.Mesh(new THREE.ExtrudeGeometry(triShape, { depth: 0.08, bevelEnabled: false }), brightGold));
  const almond = new THREE.Shape();
  almond.moveTo(-0.78, 0);
  almond.quadraticCurveTo(0, 0.62, 0.78, 0);
  almond.quadraticCurveTo(0, -0.62, -0.78, 0);
  const white = new THREE.Mesh(new THREE.ShapeGeometry(almond, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.78, 0.6) }));
  white.position.set(0, -0.05, 0.05);
  eye.add(white);
  const iris = new THREE.Group();
  const irisDisc = new THREE.Mesh(new THREE.CircleGeometry(0.23, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.14, 0.04) }));
  const pupil = new THREE.Mesh(beanGeometry(24), new THREE.MeshBasicMaterial({ color: 0x050201 }));
  pupil.scale.set(0.13, 0.13, 0.05);
  pupil.position.z = 0.02;
  iris.add(irisDisc, pupil);
  iris.position.set(0, -0.05, 0.07);
  eye.add(iris);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const len = i % 2 ? 0.7 : 1.3;
    const r = new THREE.Mesh(rayGeo, brightGold);
    r.scale.set(len, 0.8, 1);
    r.position.set(Math.cos(a) * (2.15 + len / 2), Math.sin(a) * (2.15 + len / 2), 0);
    r.rotation.z = a;
    eye.add(r);
  }
  scene.add(eye);
  const local = new THREE.Vector3();
  updaters.push((t, camera) => {
    eye.worldToLocal(local.copy(camera.position));
    const d = local.length() || 1;
    iris.position.x = THREE.MathUtils.clamp((local.x / d) * 0.6, -0.38, 0.38);
    iris.position.y = -0.05 + THREE.MathUtils.clamp((local.y / d) * 0.6, -0.2, 0.12);
  });

  batch.build(scene);

  buildCultists(scene, colliders, updaters, sigilZ, rows);
  buildRays(scene);
  buildLights(scene, updaters);

  const flames = buildCandles(scene, candles, wax);
  const steam = buildSteam(scene, steamEmitters);
  const dust = buildDust(scene);

  return {
    interact,
    beanCenter,
    update(t, dt, camera) {
      for (const u of updaters) u(t, camera);
      flames(t, camera);
      steam(t, dt, camera);
      dust(t, dt, camera);
    },
  };
}

function buildCandles(scene, list, wax) {
  const bodies = list.filter((c) => c.h > 0);
  const body = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), wax, bodies.length);
  bodies.forEach((c, i) => body.setMatrixAt(i, m4([c.x, c.y + c.h / 2, c.z], [0, 0, 0], [c.r, c.h, c.r])));
  scene.add(body);
  const flameBB = new Billboards(scene, list.length, T.texture(T.flame()), { upright: true });
  const haloBB = new Billboards(scene, list.length, T.texture(T.glow('rgba(255,170,70,1)', 'rgba(255,120,30,0.18)')));
  return (t, camera) => {
    list.forEach((c, i) => {
      const f = 0.82 + 0.12 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i * 3.1);
      const s = c.big ? 1.5 : c.votive ? 0.8 : 1;
      const y = c.y + c.h + 0.045 * s;
      flameBB.set(i, c.x, y, c.z, 0.05 * s, 0.11 * s * f, 3 * f, 2.6 * f, 2 * f);
      haloBB.set(i, c.x, y, c.z, 0.55 * s, 0.55 * s, 0.25 * f, 0.13 * f, 0.05 * f);
    });
    flameBB.commit(camera);
    haloBB.commit(camera);
  };
}

function buildSteam(scene, emitters) {
  const per = 40;
  const n = emitters.length * per;
  const bb = new Billboards(scene, n, T.texture(T.glow('rgba(255,240,220,0.6)', 'rgba(255,235,210,0.2)')));
  const parts = [];
  emitters.forEach((e, ei) => {
    for (let i = 0; i < per; i++) parts.push({ e, age: (i / per) * e.life, seed: ei * 100 + i });
  });
  return (t, dt, camera) => {
    parts.forEach((p, i) => {
      p.age += dt;
      if (p.age > p.e.life) {
        p.age -= p.e.life;
        p.seed += 17;
      }
      const k = p.age / p.e.life;
      const a = hash(p.seed) * Math.PI * 2;
      const r = hash(p.seed + 1) * p.e.spread;
      const sway = Math.sin(t * 0.8 + p.seed) * 0.08 * k;
      const x = p.e.x + Math.cos(a) * r + sway;
      const z = p.e.z + Math.sin(a) * r;
      const y = p.e.y + p.age * p.e.rise;
      const size = p.e.size * (0.4 + k * 1.4);
      const b = Math.sin(Math.PI * k) * 0.06;
      bb.set(i, x, y, z, size, size, b, b * 0.92, b * 0.82);
    });
    bb.commit(camera);
  };
}

function buildDust(scene) {
  const n = 450;
  const bb = new Billboards(scene, n, T.texture(T.glow()));
  const p = [];
  for (let i = 0; i < n; i++) {
    p.push({ x: (hash(i) - 0.5) * 20, y: 0.4 + hash(i + 0.5) * 16, z: 1 - hash(i + 0.25) * 46, s: 0.015 + hash(i + 0.75) * 0.03 });
  }
  return (t, dt, camera) => {
    p.forEach((d, i) => {
      d.y += dt * 0.05;
      if (d.y > 16.5) d.y = 0.4;
      const x = d.x + Math.sin(t * 0.13 + i) * 0.5;
      const z = d.z + Math.cos(t * 0.11 + i * 0.7) * 0.5;
      const b = (0.35 + 0.35 * Math.sin(t * 0.9 + i * 2.3)) * 0.9;
      bb.set(i, x, d.y, z, d.s, d.s, b, b * 0.75, b * 0.45);
    });
    bb.commit(camera);
  };
}

function buildCultists(scene, colliders, updaters, sigilZ, rows) {
  const robeParts = [
    lathe([[0.001, 0], [0.44, 0], [0.42, 0.2], [0.36, 0.7], [0.3, 1.1], [0.26, 1.35], [0.21, 1.46], [0.1, 1.52], [0.001, 1.53]], 20),
    new THREE.SphereGeometry(0.2, 16, 12).applyMatrix4(m4([0, 1.63, 0], [0, 0, 0], [1, 1.15, 1.1])),
    new THREE.ConeGeometry(0.17, 0.45, 16).applyMatrix4(m4([0, 1.9, -0.04], [-0.3, 0, 0])),
    new THREE.CylinderGeometry(0.1, 0.12, 0.56, 10).applyMatrix4(m4([0, 1.05, 0.22], [0, 0, Math.PI / 2])),
  ];
  const robe = new Batch();
  const robeMat = new THREE.MeshStandardMaterial({ color: 0x2a0806, roughness: 1 });
  for (const g of robeParts) robe.add(robeMat, g);
  const [proto] = robe.build(new THREE.Group());
  const face = new THREE.CircleGeometry(0.12, 20).applyMatrix4(m4([0, 1.6, 0.228], [-0.12, 0, 0], [1, 1.3, 1]));

  const people = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
    const x = Math.sin(a) * 2.95, z = sigilZ + Math.cos(a) * 2.95;
    people.push({ x, y: 0, z, ry: Math.atan2(-x, sigilZ - z), bow: true, phase: 0 });
    colliders.circles.push({ x, z, r: 0.5 });
  }
  for (const s of [-1, 1]) {
    people.push({ x: s * 2.7, y: L.platform, z: -43.8, ry: 0, phase: s });
    colliders.circles.push({ x: s * 2.7, z: -43.8, r: 0.5 });
  }
  const n = rows.length;
  for (const [x, z] of [[-4.6, rows[n - 1]], [-2.4, rows[n - 2]], [3.1, rows[n - 1]], [4.4, rows[n - 3]]]) {
    people.push({ x, y: 0, z: z - 0.63, ry: Math.PI, phase: x });
    colliders.circles.push({ x, z: z - 0.63, r: 0.4 });
  }
  people.push({ x: -8.4, y: 0, z: -6.4, ry: Math.PI / 2 + 0.3, phase: 2 });
  colliders.circles.push({ x: -8.4, z: -6.4, r: 0.5 });

  const robes = new THREE.InstancedMesh(proto.geometry, robeMat, people.length);
  const faces = new THREE.InstancedMesh(face, new THREE.MeshBasicMaterial({ color: 0x000000 }), people.length);
  robes.frustumCulled = faces.frustumCulled = false;
  scene.add(robes, faces);
  const mtx = new THREE.Matrix4();
  updaters.push((t) => {
    const bow = Math.pow(Math.max(0, Math.sin(t * 0.45)), 3) * 0.32;
    people.forEach((p, i) => {
      const lean = p.bow ? bow : Math.sin(t * 0.5 + p.phase) * 0.015;
      const breathe = 1 + Math.sin(t * 1.3 + p.phase * 2 + i) * 0.006;
      mtx.copy(m4([p.x, p.y, p.z], [lean, p.ry, 0], [1, breathe, 1]));
      robes.setMatrixAt(i, mtx);
      faces.setMatrixAt(i, mtx);
    });
    robes.instanceMatrix.needsUpdate = true;
    faces.instanceMatrix.needsUpdate = true;
  });
}

function buildRays(scene) {
  const tex = T.texture(T.shaft(), { color: false });
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const add = (from, to, width, color) => {
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    for (const turn of [0, Math.PI / 2]) {
      const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const m = new THREE.Mesh(geo, mat);
      m.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(dir, turn).multiply(q));
      m.position.copy(from);
      m.scale.set(width, len, 1);
      scene.add(m);
    }
  };
  const rose = new THREE.Vector3(0, L.rose.y, L.back + 0.2);
  for (const [x, z, w] of [[0, -37.5, 3.6], [-2.2, -39, 2.2], [2.4, -38.5, 2.4]]) {
    add(rose.clone().add(new THREE.Vector3(x * 0.3, 0, 0)), new THREE.Vector3(x, 0.8, z), w, new THREE.Color(0.16, 0.1, 0.045));
  }
  [-5, -17, -29].forEach((z, i) => {
    add(new THREE.Vector3(-L.nave + 0.3, 13, z), new THREE.Vector3(1.5, 0, z + 2), 1.7, i % 2 ? new THREE.Color(0.11, 0.035, 0.025) : new THREE.Color(0.1, 0.06, 0.02));
  });
}

function buildLights(scene, updaters) {
  scene.add(new THREE.HemisphereLight(0x4a3424, 0x0a0604, 0.9));
  const moon = new THREE.DirectionalLight(0x8a7a90, 0.12);
  moon.position.set(-10, 14, 4);
  scene.add(moon);
  const defs = [
    [0, 2.8, -41.6, 0xffa040, 22, 14],
    [0, 1.3, -32.8, 0xff8a20, 16, 11],
    [0, 1.8, -38.2, 0xff9a40, 16, 11],
    [-9.4, 2.4, -17, 0xffa050, 7, 9],
    [-9.4, 2.4, -29, 0xffa050, 7, 9],
    [9.4, 2.4, -6, 0xffa050, 7, 9],
    [9.4, 2.4, -29, 0xffa050, 7, 9],
    [-3.2, 1.8, -1.4, 0xffa860, 6, 8],
    [9.0, 1.6, -17, 0xff7020, 10, 12],
    [-8.8, 2.6, -11, 0xff2a10, 6, 7],
    [0, 7.2, -8, 0xffa850, 26, 18],
    [0, 7.2, -22, 0xffa850, 26, 18],
  ];
  const lights = defs.map(([x, y, z, color, intensity, distance], i) => {
    const l = new THREE.PointLight(color, intensity, distance, 2);
    l.position.set(x, y, z);
    l.userData.base = intensity;
    l.userData.seed = i * 2.3;
    scene.add(l);
    return l;
  });
  updaters.push((t) => {
    for (const l of lights) {
      const s = l.userData.seed;
      l.intensity = l.userData.base * (0.9 + 0.07 * Math.sin(t * 7.3 + s) + 0.03 * Math.sin(t * 17.1 + s * 3));
    }
  });
}
