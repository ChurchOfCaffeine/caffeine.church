import * as THREE from 'three/webgpu';

const EYE = 1.65;
const RADIUS = 0.3;
const WALK = 2.2;
const RUN = 4.6;
const TOUR_SECONDS = 120;

const TOUR = [
  [[0, 2.2, 0.8], [0, 3, -20]],
  [[0, 4.5, -12], [0, 8, -46]],
  [[3.4, 7.5, -25], [0, 9.5, -45]],
  [[1.8, 7.8, -33], [0, 10, -44.6]],
  [[-3.2, 2.8, -39.2], [0, 2.2, -42.6]],
  [[-4.2, 2.6, -33.5], [0, 0.8, -32.8]],
  [[-8.0, 2.6, -24], [-10.4, 2.2, -15]],
  [[-3.5, 4.5, -9], [0, 12.5, 2]],
];

const BOUNDS = [
  { minX: -10.1, maxX: 10.1, minZ: -37.6, maxZ: 1.6 },
  { minX: -5.3, maxX: 5.3, minZ: -45.3, maxZ: -37 },
];

const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

function floorY(x, z) {
  if (Math.abs(x) >= 6) return 0;
  if (z <= -37) return 0.8;
  if (z <= -36.2) return 0.54;
  if (z <= -35.8) return 0.27;
  return 0;
}

export class Controls {
  constructor(camera, dom, colliders, { reducedMotion = false } = {}) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.reducedMotion = reducedMotion;
    this.mode = 'tour';
    this.tourT = 0;
    this.posCurve = new THREE.CatmullRomCurve3(TOUR.map(([p]) => new THREE.Vector3(...p)), true, 'centripetal');
    this.lookCurve = new THREE.CatmullRomCurve3(TOUR.map(([, l]) => new THREE.Vector3(...l)), true, 'centripetal');

    this.pos = new THREE.Vector2(0, 1.2);
    this.vel = new THREE.Vector2();
    this.yaw = 0;
    this.pitch = 0;
    this.eyeY = EYE;
    this.bob = 0;
    this.boost = 1;
    this.enabled = true;
    this.keys = new Set();
    this.stick = new THREE.Vector2();
    this.parallax = new THREE.Vector2();
    this.parallaxTarget = new THREE.Vector2();

    this.blend = null;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._bq = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._l = new THREE.Vector3();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');

    this.bind();
  }

  get locked() {
    return document.pointerLockElement === this.dom;
  }

  bind() {
    addEventListener('keydown', (e) => {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    document.addEventListener('mousemove', (e) => {
      if (this.mode === 'walk' && this.locked && this.enabled) this.look(e.movementX * 0.0022, e.movementY * 0.0022);
      if (this.mode === 'tour') this.parallaxTarget.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    });

    const pointers = new Map();
    const stickEl = document.getElementById('stick');
    const knob = stickEl?.firstElementChild;
    let stickId = null;
    let stickOrigin = null;
    const STICK_R = 48;

    this.dom.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'walk') return;
      if (e.pointerType === 'mouse') {
        if (!this.locked) this.dom.requestPointerLock?.()?.catch?.(() => {});
        if (!this.locked) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        return;
      }
      if (stickId === null && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.4) {
        stickId = e.pointerId;
        stickOrigin = { x: e.clientX, y: e.clientY };
        stickEl.style.transform = `translate(${e.clientX - 60}px, ${e.clientY - 60}px)`;
        stickEl.classList.add('on');
      } else {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      this.dom.setPointerCapture(e.pointerId);
    });

    this.dom.addEventListener('pointermove', (e) => {
      if (e.pointerId === stickId) {
        const dx = e.clientX - stickOrigin.x, dy = e.clientY - stickOrigin.y;
        const len = Math.min(Math.hypot(dx, dy), STICK_R);
        const a = Math.atan2(dy, dx);
        this.stick.set((Math.cos(a) * len) / STICK_R, (Math.sin(a) * len) / STICK_R);
        knob.style.transform = `translate(${Math.cos(a) * len}px, ${Math.sin(a) * len}px)`;
        return;
      }
      const p = pointers.get(e.pointerId);
      if (!p || this.mode !== 'walk' || this.locked || !this.enabled) return;
      const k = e.pointerType === 'mouse' ? 0.004 : 0.0055;
      this.look((e.clientX - p.x) * k, (e.clientY - p.y) * k);
      p.x = e.clientX;
      p.y = e.clientY;
    });

    const end = (e) => {
      if (e.pointerId === stickId) {
        stickId = null;
        this.stick.set(0, 0);
        knob.style.transform = '';
        stickEl.classList.remove('on');
      }
      pointers.delete(e.pointerId);
    };
    this.dom.addEventListener('pointerup', end);
    this.dom.addEventListener('pointercancel', end);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.35, 1.35);
  }

  forward() {
    return new THREE.Vector2(-Math.sin(this.yaw), -Math.cos(this.yaw));
  }

  enterWalk() {
    this.keys.clear();
    this.startBlend('walk', 1.8);
  }

  enterTour() {
    this.keys.clear();
    this.vel.set(0, 0);
    this.startBlend('tour', 2.4);
  }

  startBlend(to, duration) {
    this.blend = {
      to,
      t: 0,
      duration,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
    };
    this.mode = 'blend';
  }

  tourPose(pos, quat) {
    const t = this.tourT % 1;
    this.posCurve.getPoint(t, pos);
    this.lookCurve.getPoint(t, this._l);
    this._m.lookAt(pos, this._l, THREE.Object3D.DEFAULT_UP);
    quat.setFromRotationMatrix(this._m);
    this.parallax.lerp(this.parallaxTarget, 0.04);
    this._e.set(-this.parallax.y * 0.05, -this.parallax.x * 0.08, 0, 'YXZ');
    quat.multiply(this._q.setFromEuler(this._e));
  }

  walkPose(pos, quat) {
    pos.set(this.pos.x, this.eyeY + this.bobOffset(), this.pos.y);
    this._e.set(this.pitch, this.yaw, 0, 'YXZ');
    quat.setFromEuler(this._e);
  }

  bobOffset() {
    if (this.reducedMotion) return 0;
    return Math.sin(this.bob * 2) * 0.035 * Math.min(this.vel.length() / WALK, 1.4);
  }

  update(dt) {
    this.tourT += dt / (TOUR_SECONDS * (this.reducedMotion ? 2 : 1));
    if (this.mode === 'tour') {
      this.tourPose(this.camera.position, this.camera.quaternion);
      return;
    }
    if (this.mode === 'walk') {
      this.step(dt);
      this.walkPose(this.camera.position, this.camera.quaternion);
      return;
    }
    const b = this.blend;
    b.t += dt / b.duration;
    const k = ease(Math.min(b.t, 1));
    if (b.to === 'walk') this.walkPose(this._p, this._bq);
    else this.tourPose(this._p, this._bq);
    this.camera.position.lerpVectors(b.fromPos, this._p, k);
    this.camera.quaternion.slerpQuaternions(b.fromQuat, this._bq, k);
    if (b.t >= 1) {
      this.mode = b.to;
      this.blend = null;
    }
  }

  step(dt) {
    const k = this.keys;
    let fx = 0, fz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) fz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
    fx += this.stick.x;
    fz += this.stick.y;
    if (!this.enabled) fx = fz = 0;
    const len = Math.hypot(fx, fz);
    if (len > 1) {
      fx /= len;
      fz /= len;
    }
    const speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK) * this.boost;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const tx = (fx * c + fz * s) * speed;
    const tz = (-fx * s + fz * c) * speed;
    const a = 1 - Math.exp(-10 * dt);
    this.vel.x += (tx - this.vel.x) * a;
    this.vel.y += (tz - this.vel.y) * a;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.resolve();
    const stride = Math.floor(this.bob / Math.PI);
    this.bob += this.vel.length() * dt * 1.7;
    if (Math.floor(this.bob / Math.PI) !== stride && this.vel.length() > 0.6) this.onStep?.(this.vel.length() / RUN);
    const target = floorY(this.pos.x, this.pos.y) + EYE;
    this.eyeY += (target - this.eyeY) * (1 - Math.exp(-12 * dt));
  }

  resolve() {
    const p = this.pos;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders.circles) {
        const dx = p.x - c.x, dz = p.y - c.z;
        const d = Math.hypot(dx, dz), min = c.r + RADIUS;
        if (d < min && d > 1e-6) {
          p.x = c.x + (dx / d) * min;
          p.y = c.z + (dz / d) * min;
        }
      }
      for (const b of this.colliders.boxes) {
        const minX = b.minX - RADIUS, maxX = b.maxX + RADIUS, minZ = b.minZ - RADIUS, maxZ = b.maxZ + RADIUS;
        if (p.x <= minX || p.x >= maxX || p.y <= minZ || p.y >= maxZ) continue;
        const push = [p.x - minX, maxX - p.x, p.y - minZ, maxZ - p.y];
        const i = push.indexOf(Math.min(...push));
        if (i === 0) p.x = minX;
        else if (i === 1) p.x = maxX;
        else if (i === 2) p.y = minZ;
        else p.y = maxZ;
      }
    }
    const inside = (r) => p.x >= r.minX && p.x <= r.maxX && p.y >= r.minZ && p.y <= r.maxZ;
    if (BOUNDS.some(inside)) return;
    let best = null, bestD = Infinity;
    for (const r of BOUNDS) {
      const x = THREE.MathUtils.clamp(p.x, r.minX, r.maxX), z = THREE.MathUtils.clamp(p.y, r.minZ, r.maxZ);
      const d = (x - p.x) ** 2 + (z - p.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = [x, z];
      }
    }
    p.set(best[0], best[1]);
  }
}
