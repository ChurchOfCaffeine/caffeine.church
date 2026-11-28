import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// k is the arc radius as a multiple of the span: 0.5 is a round arch, 1 is equilateral, above 1 is a lancet.
export function archCurve(hw, spring, k = 1, offset = 0, segs = 20) {
  const r = Math.max(k * 2 * hw, hw);
  const c = r - hw;
  const R = r + offset;
  const apex = Math.acos(-c / R);
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = Math.PI + (apex - Math.PI) * (i / segs);
    pts.push(new THREE.Vector2(c + R * Math.cos(t), spring + R * Math.sin(t)));
  }
  const start = Math.acos(c / R);
  for (let i = 1; i <= segs; i++) {
    const t = start * (1 - i / segs);
    pts.push(new THREE.Vector2(-c + R * Math.cos(t), spring + R * Math.sin(t)));
  }
  return pts;
}

export function archApex(hw, spring, k = 1) {
  const r = Math.max(k * 2 * hw, hw);
  const c = r - hw;
  return spring + Math.sqrt(r * r - c * c);
}

export function archOutline(hw, spring, k, bottom = 0, offset = 0) {
  const curve = archCurve(hw, spring, k, offset);
  return [new THREE.Vector2(-hw - offset, bottom), ...curve, new THREE.Vector2(hw + offset, bottom)];
}

export function archBand(hw, spring, k, inner, outer) {
  return [...archCurve(hw, spring, k, outer), ...archCurve(hw, spring, k, inner).reverse()];
}

export const shift = (pts, dx, dy = 0) => pts.map((p) => new THREE.Vector2(p.x + dx, p.y + dy));

export function circlePoints(cx, cy, r, segs = 64) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

export function boxUV(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [fu, fv] = faces[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * fu, uv.getY(i) * fv);
  }
  return g;
}

export function fitUV(geometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
    uv[i * 2 + 1] = (pos.getY(i) - min.y) / (max.y - min.y);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export function m4(pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2], 'YXZ');
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), _q.setFromEuler(_e), new THREE.Vector3(...scale));
}

function clean(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) {
    if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  }
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  out.clearGroups();
  return out;
}

export class Batch {
  constructor() {
    this.groups = new Map();
  }

  add(material, geometry, matrix) {
    const g = clean(geometry);
    if (matrix) g.applyMatrix4(matrix);
    if (!this.groups.has(material)) this.groups.set(material, []);
    this.groups.get(material).push(g);
    return this;
  }

  build(parent, { cast = false, receive = true } = {}) {
    const meshes = [];
    for (const [material, list] of this.groups) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}
