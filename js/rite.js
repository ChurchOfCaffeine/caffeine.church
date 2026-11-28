import * as THREE from 'three/webgpu';

const HIDDEN = { pos: [0.2, -0.5, -0.5], rot: [0, -0.3, 0] };
const HELD = { pos: [0.16, -0.16, -0.4], rot: [0.15, -0.3, 0.05] };
const LIPS = { pos: [0.02, -0.07, -0.2], rot: [0.35, 0, 0] };
const TIPPED = { pos: [0.01, -0.02, -0.16], rot: [1.25, 0, 0] };

const ease = (k) => k * k * (3 - 2 * k);

function cup() {
  const g = new THREE.Group();
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf4ede0, roughness: 0.25, emissive: 0x3a2a1a, emissiveIntensity: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c45a, metalness: 1, roughness: 0.2, emissive: 0x8a5a10, emissiveIntensity: 0.6 });
  const profile = [[0, 0], [0.022, 0], [0.025, 0.004], [0.03, 0.02], [0.034, 0.045], [0.036, 0.058], [0.033, 0.058], [0.03, 0.046], [0.026, 0.02], [0, 0.012]];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40), porcelain));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0345, 0.0018, 8, 48), gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.058;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 8, 24, Math.PI * 1.2), porcelain);
  handle.position.set(0.038, 0.032, 0);
  handle.rotation.z = -Math.PI * 0.6;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#3a1a08');
  grad.addColorStop(0.6, '#7a4418');
  grad.addColorStop(1, '#b07a3a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const crema = new THREE.Mesh(new THREE.CircleGeometry(0.031, 32), new THREE.MeshStandardMaterial({ map, roughness: 0.3, emissive: 0x2a1004, emissiveIntensity: 1 }));
  crema.rotation.x = -Math.PI / 2;
  crema.position.y = 0.05;
  g.add(rim, handle, crema);
  g.scale.setScalar(1.6);
  return g;
}

export class Rite {
  constructor(camera, { onSip, onDrunk }) {
    this.cup = cup();
    this.cup.visible = false;
    camera.add(this.cup);
    this.onSip = onSip;
    this.onDrunk = onDrunk;
    this.state = 'none';
    this.t = 0;
    this.count = 0;
    this.pose(HIDDEN, HIDDEN, 1);
  }

  take() {
    if (this.state !== 'none') return;
    this.state = 'raising';
    this.t = 0;
    this.cup.visible = true;
  }

  drink() {
    if (this.state !== 'held') return;
    this.state = 'drinking';
    this.t = 0;
    this.onSip?.();
  }

  drop() {
    this.state = 'none';
    this.cup.visible = false;
  }

  pose(a, b, k) {
    const e = ease(Math.min(Math.max(k, 0), 1));
    this.cup.position.set(...a.pos.map((v, i) => v + (b.pos[i] - v) * e));
    this.cup.rotation.set(...a.rot.map((v, i) => v + (b.rot[i] - v) * e));
  }

  update(dt, time) {
    if (this.state === 'none') return;
    this.t += dt;
    if (this.state === 'raising') {
      this.pose(HIDDEN, HELD, this.t / 0.7);
      if (this.t >= 0.7) this.state = 'held';
    } else if (this.state === 'held') {
      this.pose(HELD, HELD, 1);
      this.cup.position.y += Math.sin(time * 1.6) * 0.004;
      this.cup.rotation.z += Math.sin(time * 1.1) * 0.02;
    } else if (this.state === 'drinking') {
      const t = this.t;
      if (t < 0.8) this.pose(HELD, LIPS, t / 0.8);
      else if (t < 1.9) this.pose(LIPS, TIPPED, (t - 0.8) / 1.1);
      else this.pose(TIPPED, HIDDEN, (t - 1.9) / 0.6);
      if (t >= 2.5) {
        this.drop();
        this.onDrunk?.(this.count++);
      }
    }
  }
}
