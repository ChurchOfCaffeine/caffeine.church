import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildChurch } from './church.js';
import { buildProps } from './props.js';
import { Controls } from './controls.js';
import { Ambience } from './audio.js';
import { Rite } from './rite.js';
import { commandments, ritual, confessions, initiations } from './scripture.js';

const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const audio = new Ambience();

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];

const PANELS = {
  commandment: ({ index }) => ({
    eyebrow: `✦ The ${ORDINALS[index]} Commandment ✦`,
    title: commandments[index].name,
    html: `<p class="numeral">${commandments[index].num}</p><p>${commandments[index].body}</p>`,
  }),
  ritual: () => ({
    eyebrow: '✦ The Daily Practice ✦',
    title: 'The Morning Ritual',
    html: `${ritual.map((p) => `<p>${p}</p>`).join('')}<p class="decree">If you are worthy,<br><em>we will find you.</em></p><p class="caveat">The Bean sees all. It is patient.</p>`,
  }),
  confession: () => ({
    eyebrow: '✦ The Confessional ✦',
    title: 'Thy Penance',
    html: `<p>${confessions[(Math.random() * confessions.length) | 0]}</p><p class="caveat">Go forth and grind.</p>`,
  }),
};

function showFallback(err) {
  console.error(err);
  $('loading').hidden = true;
  $('fallback').hidden = false;
  $('fallback-laws').innerHTML = commandments.map((c) => `<li><strong>${c.num}. ${c.name}.</strong> ${c.body}</li>`).join('');
}

async function start() {
  const fonts = ['600 50px Cinzel', '700 50px Cinzel', '900 70px "Cinzel Decorative"', 'italic 44px "IM Fell English"'];
  await Promise.all(fonts.map((f) => document.fonts.load(f))).catch(() => {});

  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: params.get('webgl') === 'true' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  await renderer.init();
  $('stage').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030201);
  scene.fog = new THREE.FogExp2(0x0b0705, 0.016);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.1;

  const camera = new THREE.PerspectiveCamera(touch && innerHeight > innerWidth ? 78 : 66, innerWidth / innerHeight, 0.05, 140);
  const { colliders } = buildChurch(scene);
  const world = buildProps(scene, colliders);
  const controls = new Controls(camera, renderer.domElement, colliders, { reducedMotion });
  controls.onStep = (k) => audio.step(k);
  scene.add(camera);
  let rush = Infinity;
  const rite = new Rite(camera, {
    onSip: () => audio.sip(),
    onDrunk: (n) => {
      rush = 0;
      audio.ring(0.2);
      proclaim(initiations[Math.min(n, initiations.length - 1)]);
    },
  });
  controls.update(0);

  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera, { samples: touch ? 0 : 4 });
  const color = scenePass.getTextureNode('output');
  pipeline.outputNode = color.add(bloom(color, 0.85, 0.55, 0.75));

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = touch && innerHeight > innerWidth ? 78 : 66;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  await renderer.compileAsync(scene, camera);
  setupUI(renderer, controls, rite);

  const scaler = adaptiveResolution(renderer);
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    const dt = Math.min(raw, 0.05);
    last = now;
    const t = now / 1000;
    rush += dt;
    renderer.toneMappingExposure = 1.2 + 0.45 * (rush < 1 ? rush : Math.exp(-(rush - 1) / 2.5));
    controls.boost = 1 + 0.4 * Math.max(0, 1 - rush / 30);
    controls.update(dt);
    rite.update(dt, t);
    world.update(t, dt, camera);
    updatePrompt(controls, world, rite);
    audio.setNear(1 - Math.min(camera.position.distanceTo(world.beanCenter) / 40, 1));
    scaler(raw);
    pipeline.render();
  });

  $('loading').classList.add('gone');
  document.body.classList.add('ready');
}

// Lowers the pixel ratio when frames are slow and never raises it again, so it cannot oscillate.
function adaptiveResolution(renderer) {
  const floor = 0.75;
  let ratio = renderer.getPixelRatio();
  let warmup = 4, sum = 0, frames = 0;
  return (raw) => {
    if (raw > 0.25) return;
    if (warmup > 0) {
      warmup -= raw;
      return;
    }
    sum += raw;
    frames++;
    if (sum < 2) return;
    if (sum / frames > 1 / 45 && ratio > floor) {
      ratio = Math.max(floor, ratio - 0.25);
      renderer.setPixelRatio(ratio);
    }
    sum = frames = 0;
  };
}

let current = null;
let panelOpen = false;

const DRINK = { id: 'drink', label: 'drink the holy espresso' };

function proclaim({ title, lines }) {
  const el = $('rite');
  clearTimeout(el.timer);
  el.innerHTML = `<p class="eyebrow">✦ ${title} ✦</p>${lines.map((l, i) => `<span style="transition-delay:${0.6 + i * 1.1}s">${l}</span>`).join('')}`;
  void el.offsetWidth;
  el.classList.add('show');
  el.timer = setTimeout(() => el.classList.remove('show'), (lines.length * 1.1 + 5) * 1000);
}

function setupUI(renderer, controls, rite) {
  const canvas = renderer.domElement;
  const lock = () => {
    if (!touch) canvas.requestPointerLock?.()?.catch?.(() => {});
  };

  const soundBtn = $('sound');
  const showSound = () => (soundBtn.textContent = audio.muted ? 'Sound off' : 'Sound on');
  showSound();
  soundBtn.addEventListener('click', () => {
    audio.toggle();
    showSound();
  });

  const hint = $('hint');
  const showHint = (ms) => {
    hint.classList.add('show');
    clearTimeout(hint.timer);
    if (ms) hint.timer = setTimeout(() => hint.classList.remove('show'), ms);
  };
  const toggleHint = () => {
    if (hint.classList.contains('show')) {
      clearTimeout(hint.timer);
      hint.classList.remove('show');
    } else {
      showHint();
    }
  };
  $('help').addEventListener('click', toggleHint);

  const walk = () => {
    document.body.classList.remove('touring', 'paused');
    document.body.classList.add('walking');
    audio.start();
    controls.enterWalk();
    lock();
    showHint(14000);
    setTimeout(() => document.body.classList.toggle('unlocked', !touch && !document.pointerLockElement), 800);
  };

  const tour = () => {
    document.body.classList.remove('walking', 'paused');
    document.body.classList.add('touring');
    if (document.pointerLockElement) document.exitPointerLock();
    rite.drop();
    controls.enterTour();
  };

  const activate = (item) => {
    if (item.id === 'font') rite.take();
    else if (item.id === 'drink') rite.drink();
    else openPanel(item);
  };

  $('enter').addEventListener('click', walk);
  $('resume').addEventListener('click', () => {
    document.body.classList.remove('paused');
    lock();
  });
  for (const b of document.querySelectorAll('[data-tour]')) b.addEventListener('click', tour);
  $('prompt').addEventListener('click', () => current && activate(current));
  $('close').addEventListener('click', () => closePanel());

  // Esc both closes a panel and makes the browser drop pointer lock; the lock loss must not read as a pause.
  let quietUntil = 0;
  document.addEventListener('pointerlockchange', () => {
    const locked = !!document.pointerLockElement;
    document.body.classList.toggle('unlocked', !locked);
    if (locked) {
      document.body.classList.remove('paused');
      return;
    }
    if (panelOpen) {
      closePanel(false);
      return;
    }
    if (controls.mode === 'walk' && performance.now() > quietUntil) document.body.classList.add('paused');
  });

  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (panelOpen) {
      if (e.code === 'Escape') {
        quietUntil = performance.now() + 600;
        closePanel(false);
      } else if (e.code === 'KeyE') {
        closePanel();
      }
      return;
    }
    if (controls.mode !== 'walk') return;
    if (e.code === 'KeyE' && current) activate(current);
    if (e.code === 'KeyH') toggleHint();
  });

  const sheet = document.querySelector('#panel .sheet');
  addEventListener('wheel', (e) => {
    if (panelOpen && document.pointerLockElement) sheet.scrollBy({ top: e.deltaY });
  });
  document.addEventListener('mousedown', () => {
    if (panelOpen && document.pointerLockElement) closePanel();
  });

  function openPanel(item) {
    const p = PANELS[item.id](item);
    $('panel-eyebrow').textContent = p.eyebrow;
    $('panel-title').textContent = p.title;
    $('panel-body').innerHTML = p.html;
    sheet.scrollTop = 0;
    panelOpen = true;
    document.body.classList.add('reading');
    controls.keys.clear();
    controls.enabled = false;
  }

  function closePanel(relock = true) {
    if (!panelOpen) return;
    panelOpen = false;
    controls.enabled = true;
    document.body.classList.remove('reading');
    if (relock && !document.pointerLockElement) lock();
  }
}

function updatePrompt(controls, world, rite) {
  let found = null;
  if (controls.mode === 'walk' && !panelOpen && rite.state === 'held') {
    found = DRINK;
  } else if (controls.mode === 'walk' && !panelOpen && rite.state === 'none') {
    const f = controls.forward();
    let best = Infinity;
    for (const it of world.interact) {
      const dx = it.x - controls.pos.x, dz = it.z - controls.pos.y;
      const d = Math.hypot(dx, dz);
      if (d > it.r || d >= best) continue;
      if (d > 0.6 && (dx * f.x + dz * f.y) / d < 0.35) continue;
      best = d;
      found = it;
    }
  }
  if (found !== current) {
    current = found;
    const el = $('prompt');
    if (found) el.innerHTML = `${touch ? 'Tap' : '<kbd>E</kbd>'} to ${found.label}`;
    el.classList.toggle('show', !!found);
  }
}

start().catch(showFallback);
