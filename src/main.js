import * as THREE from 'three';
import './style.css';
import { createAudio } from './audio.js';
import {
  CONTROL,
  KEYS,
  MISSION as mission,
  PASS_RADIUS,
  RING,
  STEER_KEYS,
  cueScore,
  formatScore,
  gateAligned as isGateAligned,
  gateCenterFor,
  gateDepthFor,
  hintOpacity,
  isLetterKey,
  shuffleKeys,
  steerHint,
} from './course.js';
import {
  classifyFlightKey,
  classifyTestKey,
  hasSystemModifier,
  isHelpKey,
  isPauseKey,
  keyFromEvent,
  shouldIgnoreTypingTarget,
} from './input.js';
import { compareRuns, statsForRun } from './stats.js';
import { saveFlightResult, updateLastReplayAnswer } from './storage.js';

const $ = (id) => document.getElementById(id);
const screens = ['home', 'test', 'game', 'results'].reduce((o, id) => ((o[id] = $(id)), o), {});
const audio = createAudio();

let scene, camera, renderer, plane, planeParts = {}, sun, horizonGlow, ground, runway, clouds = [], hills = [], stars, gate, drone, shot, clock;
let mode = 'home', testMode = 'before', testDeck = [], testIndex = 0, testStarted = 0, testTimes = [], testErrors = 0, beforeStats = null, testTransitioning = false;
let missionIndex = 0, score = 0, speed = 145, altitude = 1240, skipped = 0, goodStreak = 0, helpPinned = false, toastTimer = 0, shake = 0, traveled = 0;
let missionTransitioning = false, missionTimer = 0, missionInputAccepted = false, recenterTime = 0, paused = false, testTimer = 0;
const HOME = { x: 0, y: 0.35, z: 0 };
const IDLE = { x: 2.35, y: -0.15, z: 0 };

const STEER = { speed: 8, response: 12, maxX: 6.2, minY: -4.6, maxY: 5.4, minZ: -13, maxZ: 11 };
const APPROACH_SPEED = 6, GATE_START_Z = -34, STOP_Z = 0, THROUGH_SPEED = 18, THROUGH_END_Z = 22, ADVANCE_DELAY_MS = 800;
const held = new Set(), steerVel = { x: 0, y: 0, z: 0 }, kick = { pitch: 0, roll: 0 };
const shotOffset = new THREE.Vector3(0, 0.25, -1.6);
let gateState = 'open', altBase = 1240, lineStatusText = '', reticle;
let lastFocused = null;

function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function showScreen(id) {
  for (const [name, el] of Object.entries(screens)) el.classList.toggle('hidden', name !== id);
  document.body.dataset.mode = id;
  $('pause-toggle')?.classList.toggle('hidden', id !== 'game');
}

function announce(msg) {
  $('live-announcement').textContent = msg;
}

function say(text, wrong = false) {
  const box = $('toast');
  box.textContent = text;
  box.classList.toggle('wrong', wrong);
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 1100);
}

function setScore(next) {
  score = next;
  $('score-readout').textContent = formatScore(score);
  $('combo-readout').textContent = String(Math.max(0, goodStreak));
}

function renderPixelRatio() {
  const lowPower = matchMedia('(pointer: coarse)').matches || innerWidth <= 820;
  return Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.5);
}

function viewportSize() {
  const width = Math.max(1, innerWidth || 1);
  const height = Math.max(1, innerHeight || 1);
  return { width, height };
}

function initScene() {
  try {
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#719bb3');
    scene.fog = new THREE.FogExp2('#719bb3', 0.009);
    const { width, height } = viewportSize();
    camera = new THREE.PerspectiveCamera(57, width / height, 0.1, 650);
    camera.position.set(0, 6.2, 12.4);
    renderer = new THREE.WebGLRenderer({ canvas: $('flight-canvas'), antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(renderPixelRatio());
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene.add(new THREE.HemisphereLight(0xd9f5ff, 0x334f61, 2.1));
    const key = new THREE.DirectionalLight(0xffe5c1, 3.0);
    key.position.set(-15, 24, 9);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x6fd4e8, 2.1);
    rim.position.set(14, 7, -26);
    scene.add(rim);
    makeSky();
    makeLandscape();
    makePlane();
    makeGate();
    makeDrone();
    makeShot();
    clock = new THREE.Clock();
    window.addEventListener('resize', resize);
    $('flight-canvas').addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      announce('The 3D view was interrupted. Reload the page to restore flight.');
    });
    animate();
  } catch {
    document.body.classList.add('no-webgl');
    document.querySelector('.webgl-fallback')?.classList.remove('hidden');
    announce('This browser could not start the 3D flight view. Keyboard practice still works on the flight check.');
  }
}

function makeSky() {
  sun = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd89f }));
  sun.position.set(-47, 36, -155);
  scene.add(sun);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe1b1, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
  horizonGlow = new THREE.Mesh(new THREE.PlaneGeometry(110, 42), glowMat);
  horizonGlow.position.set(0, 17, -95);
  scene.add(horizonGlow);
  const pos = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 280;
    pos[i * 3 + 1] = Math.random() * 90 + 8;
    pos[i * 3 + 2] = -Math.random() * 300;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  stars = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xeafffc, size: 0.22, transparent: true, opacity: 0.7 }));
  scene.add(stars);
  for (let i = 0; i < 12; i++) clouds.push(makeCloud((Math.random() - 0.5) * 90, Math.random() * 17 + 10, -25 - Math.random() * 150, 0.65 + Math.random() * 1.3));
}

let cloudGeo, cloudMat;
function makeCloud(x, y, z, s) {
  cloudGeo ||= new THREE.SphereGeometry(1, 10, 8);
  cloudMat ||= new THREE.MeshStandardMaterial({ color: 0xf3faf4, roughness: 1, transparent: true, opacity: 0.72 });
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(cloudGeo, cloudMat);
    b.scale.set((1.2 + Math.random()) * s, (0.48 + Math.random() * 0.3) * s, (0.7 + Math.random() * 0.35) * s);
    b.position.set((i - 1.5) * 1.25 * s, Math.random() * 0.4 * s, Math.random() * 0.4 * s);
    g.add(b);
  }
  g.position.set(x, y, z);
  scene.add(g);
  return g;
}

function makeLandscape() {
  const matte = new THREE.MeshStandardMaterial({ color: 0x526d66, roughness: 1 });
  ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 650), new THREE.MeshStandardMaterial({ color: 0x526f68, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -12, -230);
  ground.receiveShadow = true;
  scene.add(ground);
  runway = new THREE.Mesh(new THREE.PlaneGeometry(8, 800), new THREE.MeshStandardMaterial({ color: 0x52667a, roughness: 0.92 }));
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, -11.85, -290);
  scene.add(runway);
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe6d7ac, roughness: 0.7 });
  for (let i = 0; i < 36; i++) {
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 3.3), stripeMat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(0, -11.78, -i * 18 - 8);
    scene.add(mark);
  }
  const hillGeo = new THREE.ConeGeometry(1, 1, 6);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const h = 11 + Math.random() * 23, w = 10 + Math.random() * 14;
      const hill = new THREE.Mesh(hillGeo, matte);
      hill.scale.set(w, h, w);
      hill.position.set(side * (28 + Math.random() * 22), -12 + h / 2, -i * 24 - 18);
      hill.rotation.y = Math.random();
      scene.add(hill);
      hills.push(hill);
    }
  }
}

function mat(color, roughness = 0.55, metalness = 0.12) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makePlane() {
  plane = new THREE.Group();
  plane.position.set(IDLE.x, IDLE.y, IDLE.z);
  scene.add(plane);
  const navy = mat(0x173047, 0.32, 0.48), teal = mat(0x78e3cc, 0.29, 0.36), glass = mat(0x182c42, 0.2, 0.5), orange = mat(0xffb45f, 0.38, 0.2), light = mat(0xf0f1e1, 0.36, 0.2);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.39, 2.5, 5, 10), navy);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  plane.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.92, 12), teal);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.7;
  nose.castShadow = true;
  plane.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, 0.78), teal);
  wing.position.set(0, -0.04, 0.1);
  wing.castShadow = true;
  plane.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(2, 0.11, 0.47), navy);
  tail.position.z = 1.28;
  plane.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.82, 0.63), orange);
  fin.position.set(0, 0.43, 1.15);
  plane.add(fin);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.47, 14, 12), glass);
  canopy.scale.set(0.77, 0.63, 1.15);
  canopy.position.set(0, 0.32, -0.5);
  plane.add(canopy);
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.62, 10), light);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 2.1, -0.08, 0.3);
    plane.add(pod);
    const glow = new THREE.PointLight(side < 0 ? 0x84ffe0 : 0xffb670, 1.3, 5);
    glow.position.set(side * 2.1, -0.1, 0.55);
    plane.add(glow);
  }
  const prop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 24), orange);
  prop.position.z = -2.05;
  plane.add(prop);
  planeParts.prop = prop;
}

function makeGate() {
  gate = new THREE.Group();
  const frame = mat(0x90efd0, 0.25, 0.38), torus = new THREE.Mesh(new THREE.TorusGeometry(RING.radius, RING.tube, 10, 56), frame);
  torus.castShadow = true;
  gate.add(torus);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(RING.radius + RING.tube + 0.22, 0.03, 5, 56), new THREE.MeshBasicMaterial({ color: 0xd8ffec, transparent: true, opacity: 0.72 }));
  gate.add(inner);
  const light = new THREE.PointLight(0x78ffce, 3.2, 18);
  gate.add(light);
  gate.position.set(0, 0, GATE_START_Z);
  scene.add(gate);
  reticle = new THREE.Group();
  const rmat = () => new THREE.MeshBasicMaterial({ color: 0xffc78a, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), rmat()), halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 32), rmat());
  for (const m of [dot, halo]) m.renderOrder = 20;
  reticle.add(dot, halo);
  reticle.userData.mats = [dot.material, halo.material];
  reticle.visible = false;
  scene.add(reticle);
}

function makeDrone() {
  drone = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.84, 1), mat(0xffc478, 0.27, 0.43));
  shell.castShadow = true;
  drone.add(shell);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 0.34), mat(0xf8efe0, 0.35, 0.2));
  drone.add(wing);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 9, 8), new THREE.MeshBasicMaterial({ color: 0xff795e }));
    eye.position.set(s * 0.46, 0.08, 0.62);
    drone.add(eye);
  }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.035, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffdf99, transparent: true, opacity: 0.8 }));
  drone.add(halo);
  drone.userData.halo = halo;
  drone.position.set(0, 1.2, -26);
  scene.add(drone);
}

function makeShot() {
  shot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0xbaffdf }));
  shot.visible = false;
  shot.userData.start = new THREE.Vector3();
  shot.userData.target = new THREE.Vector3();
  scene.add(shot);
}

function resize() {
  if (!renderer || !camera) return;
  const { width, height } = viewportSize();
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(renderPixelRatio());
}

function setTestTitle(which) {
  const title = $('test-title');
  title.replaceChildren();
  title.append(which === 'before' ? 'Find your' : 'Let’s see what', document.createElement('br'));
  const em = document.createElement('em');
  em.textContent = which === 'before' ? 'flight keys.' : 'stuck.';
  title.append(em);
}

function startTest(which) {
  resetFlightState();
  hidePause();
  testMode = which;
  mode = 'test';
  testDeck = shuffleKeys();
  testIndex = 0;
  testTimes = [];
  testErrors = 0;
  testTransitioning = false;
  showScreen('test');
  $('test-results').classList.add('hidden');
  $('test-phase-label').textContent = which === 'before' ? 'FLIGHT CHECK · BEFORE' : 'FLIGHT CHECK · AFTER';
  setTestTitle(which);
  $('test-feedback').textContent = 'Get ready';
  $('test-feedback').className = 'test-feedback';
  nextTestPrompt();
}

function nextTestPrompt() {
  if (mode !== 'test') return;
  const key = testDeck[testIndex];
  if (!key) {
    finishTest();
    return;
  }
  testTransitioning = false;
  testStarted = performance.now();
  $('test-letter').textContent = key;
  $('test-letter').setAttribute('aria-label', `Tap to answer ${key}, ${CONTROL[key].action.toLowerCase()}`);
  $('test-action').textContent = CONTROL[key].action;
  $('test-count').textContent = `${String(testIndex + 1).padStart(2, '0')} / 07`;
  $('test-progress-fill').style.width = `${(testIndex / 7) * 100}%`;
  $('test-feedback').textContent = 'Find it on your keyboard';
  $('test-feedback').className = 'test-feedback';
  announce(`Find ${key}, ${CONTROL[key].action}`);
}

function handleTestKey(key) {
  if (testTransitioning) return;
  const expected = testDeck[testIndex];
  const verdict = classifyTestKey(key, expected);
  if (verdict === 'ignore') return;
  if (verdict === 'wrong') {
    testErrors++;
    $('test-feedback').textContent = `Not ${key} — find ${expected} on your keyboard`;
    $('test-feedback').className = 'test-feedback bad';
    say(`TRY ${expected} — ${CONTROL[expected].action}`, true);
    audio.play(190, 0.13, 'triangle');
    return;
  }
  testTransitioning = true;
  const elapsed = performance.now() - testStarted;
  testTimes.push(elapsed);
  $('test-feedback').textContent = `Found in ${(elapsed / 1000).toFixed(2)} sec`;
  $('test-feedback').className = 'test-feedback good';
  $('test-progress-fill').style.width = `${((testIndex + 1) / 7) * 100}%`;
  audio.play(740, 0.1);
  testIndex++;
  clearTimeout(testTimer);
  testTimer = setTimeout(nextTestPrompt, 460);
}

function finishTest() {
  const stats = statsForRun(testTimes, testErrors);
  if (testMode === 'before') {
    beforeStats = stats;
    mode = 'home';
    showScreen('game');
    startMission();
    return;
  }
  showResults(stats);
}

function startMission() {
  clearTimeout(missionTimer);
  missionTransitioning = false;
  paused = false;
  hidePause();
  mode = 'game';
  missionIndex = 0;
  skipped = 0;
  goodStreak = 0;
  speed = 145;
  recenterTime = 0;
  altitude = altBase = 1240;
  traveled = 0;
  if (shot) shot.visible = false;
  held.clear();
  steerVel.x = steerVel.y = steerVel.z = 0;
  kick.pitch = kick.roll = 0;
  if (plane) {
    plane.position.set(HOME.x, HOME.y, HOME.z);
    plane.rotation.set(0, 0, 0);
  }
  setScore(0);
  showScreen('game');
  $('game').classList.remove('hidden');
  setHelpPinned(false);
  document.querySelector('.keyboard-card').classList.remove('fading');
  updateMission();
  say('U/D · L/R · F/B TO FLY', false);
  announce('Flight mission started. Hold U and D to climb or descend, L and R to fly left or right, F and B to fly forward or backward. Fly through each ring; press S to shoot the drone. Press P or Escape to pause.');
}

function setHelpPinned(pinned) {
  helpPinned = pinned;
  $('help-toggle').setAttribute('aria-pressed', String(helpPinned));
  $('help-toggle').replaceChildren(document.createTextNode(helpPinned ? 'HINTS PINNED ' : 'HINTS ON '));
  const mark = document.createElement('span');
  mark.textContent = helpPinned ? '⌃' : '⌄';
  $('help-toggle').append(mark);
  updateKeyDeck();
}

function updateKeyDeck() {
  const all = document.querySelectorAll('#keyboard .key-btn');
  const expected = mission[missionIndex]?.key;
  const opacity = hintOpacity(goodStreak, helpPinned);
  for (const el of all) {
    const k = el.dataset.key;
    el.classList.toggle('target', KEYS.includes(k));
    el.classList.toggle('cue', k === expected && (!missionInputAccepted || gateState === 'shoot'));
    el.classList.toggle('active', k === expected && (!missionInputAccepted || gateState === 'shoot'));
    el.style.opacity = KEYS.includes(k) ? String(opacity) : '.42';
  }
  document.querySelector('.keyboard-card').classList.toggle('fading', goodStreak >= 8 && !helpPinned);
}

function setGateState(state) {
  gateState = state;
  updateKeyDeck();
  renderCue();
  updateGateLook();
}

function renderCue() {
  const m = mission[missionIndex];
  if (!m) return;
  const c = CONTROL[m.key], isShot = m.key === 'S';
  const stepKey = $('step-key'), stepFly = $('step-fly');
  $('step-key-cap').textContent = m.key;
  $('step-key-text').textContent = isShot ? 'to shoot the drone' : `to ${c.action.toLowerCase()} through the ring`;
  $('next-key-cap').textContent = m.key;
  $('next-key-action').textContent = c.action;
  stepFly.classList.remove('hidden');
  stepKey.classList.toggle('active', !missionInputAccepted && gateState !== 'cleared');
  stepKey.classList.toggle('done', missionInputAccepted || gateState === 'cleared');
  stepFly.classList.toggle('active', gateState === 'open');
  stepFly.classList.toggle('done', gateState === 'cleared');
  const title = { locked: c.title, shoot: c.title, open: c.title, cleared: 'Checkpoint cleared — nice flying.' }[gateState];
  const sub = { locked: c.hint, shoot: c.hint, open: `${c.hint} · ring waits at its position`, cleared: 'On to the next flight cue' }[gateState];
  $('mission-title').textContent = title;
  $('mission-subtitle').textContent = sub;
}

function updateGateLook() {
  const m = mission[missionIndex];
  if (!m || m.key === 'S' || !gate) return;
  const col = new THREE.Color(CONTROL[m.key].color);
  gate.children[0].material.color.copy(col);
  gate.children[1].material.color.copy(col);
  gate.children[2].color.copy(col);
  gate.children[1].material.opacity = 0.78;
  gate.children[2].intensity = 3.2;
}

function updateMission() {
  if (missionIndex >= mission.length) {
    completeMission();
    return;
  }
  missionTransitioning = false;
  missionInputAccepted = false;
  const m = mission[missionIndex];
  $('stage-label').textContent = m.stage;
  $('stage-progress').textContent = `${String(missionIndex + 1).padStart(2, '0')} / ${String(mission.length).padStart(2, '0')}`;
  $('mission-meter-fill').style.width = `${(missionIndex / mission.length) * 100}%`;
  gateState = m.key === 'S' ? 'shoot' : 'open';
  updateKeyDeck();
  renderCue();
  if (!gate) return;
  const ctr = gateCenterFor(m.key);
  gate.userData.stopZ = gateDepthFor(m.key);
  gate.position.set(ctr.x, ctr.y, GATE_START_Z);
  gate.scale.setScalar(1);
  gate.visible = m.key !== 'S';
  reticle.visible = false;
  updateGateLook();
  drone.visible = m.key === 'S';
  drone.scale.setScalar(1);
  drone.position.set(HOME.x + (Math.random() - 0.5) * 2, HOME.y + 1 + Math.random() * 2, HOME.z - 22);
  shot.visible = false;
}

function fireShot() {
  shot.visible = true;
  shot.position.copy(plane.position).add(shotOffset);
  shot.userData.target.copy(drone.position);
  shot.userData.start.copy(shot.position);
  shot.userData.life = 0;
  shot.userData.duration = 0.58;
  drone.userData.hit = false;
}

function advanceMission(delay = ADVANCE_DELAY_MS) {
  clearTimeout(missionTimer);
  missionTransitioning = true;
  recenterTime = delay / 1000;
  held.clear();
  const current = mission[missionIndex];
  if (current.key === 'S') {
    $('mission-title').textContent = 'Target tagged — nice flying.';
    $('mission-subtitle').textContent = 'On to the next flight cue';
    say('TARGET TAGGED');
  } else {
    say('GATE CLEARED +60');
  }
  audio.play(760, 0.12);
  missionTimer = setTimeout(() => {
    missionIndex++;
    updateMission();
  }, delay);
}

function flashKey(key, className) {
  const keys = document.querySelectorAll('#keyboard .key-btn');
  for (const el of keys) {
    if (el.dataset.key === key) {
      el.classList.add(className);
      setTimeout(() => el.classList.remove(className), 280);
    }
  }
}

function doCorrect() {
  if (missionTransitioning || missionInputAccepted) return;
  const m = mission[missionIndex];
  missionInputAccepted = true;
  goodStreak++;
  setScore(score + cueScore(goodStreak));
  flashKey(m.key, 'active');
  updateKeyDeck();
  renderCue();
  if (m.key === 'S') {
    missionTransitioning = true;
    fireShot();
    $('mission-title').textContent = 'Eyes on the drone…';
    $('mission-subtitle').textContent = 'Shooting — watch the target';
    announce('Shot fired. Watch the drone.');
    audio.play(480, 0.11, 'triangle');
    return;
  }
  say(`${m.key} · ${CONTROL[m.key].verb}${goodStreak > 2 ? ` · COMBO ${goodStreak}` : ''}`, false);
  audio.play(720, 0.11);
  announce(`${CONTROL[m.key].action}. Keep flying through the ring.`);
}

function doWrong(key) {
  const expected = mission[missionIndex]?.key;
  if (!expected) return;
  goodStreak = 0;
  setScore(score);
  flashKey(key, 'wrong');
  flashKey(expected, 'cue');
  setHelpPinned(helpPinned);
  document.querySelector('.keyboard-card').classList.remove('fading');
  say(`FIND ${expected} — ${CONTROL[expected].action}`, true);
  audio.play(180, 0.12, 'triangle');
  announce(`That was ${key}. Find ${expected} for ${CONTROL[expected].action}.`);
  if (!prefersReducedMotion()) shake = 0.18;
}

function handleGameKey(key) {
  if (isHelpKey(key)) {
    setHelpPinned(!helpPinned);
    return;
  }
  if (missionTransitioning) return;
  const expected = mission[missionIndex]?.key;
  const verdict = classifyFlightKey(key, expected, missionInputAccepted);
  if (verdict === 'correct') doCorrect();
  else if (verdict === 'wrong') doWrong(key);
}

function completeMission() {
  mode = 'game';
  missionTransitioning = true;
  if (gate) gate.visible = false;
  if (reticle) reticle.visible = false;
  $('mission-title').textContent = 'Flight path complete.';
  $('mission-subtitle').textContent = 'You flew the course. One last flight check — no hints.';
  $('mission-meter-fill').style.width = '100%';
  $('stage-progress').textContent = 'COMPLETE';
  clearTimeout(missionTimer);
  missionTimer = setTimeout(() => startTest('after'), 1400);
}

function renderComparison(cells) {
  const root = $('comparison');
  root.replaceChildren();
  for (const [label, value, note] of cells) {
    const cell = document.createElement('div');
    cell.className = 'compare-cell';
    const span = document.createElement('span');
    span.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = value;
    const em = document.createElement('em');
    em.textContent = note;
    cell.append(span, strong, em);
    root.append(cell);
  }
}

function showResults(after) {
  mode = 'results';
  paused = false;
  hidePause();
  showScreen('results');
  const comparison = compareRuns(beforeStats, after, score, skipped);
  renderComparison(comparison.cells);
  const saved = saveFlightResult({
    before: beforeStats,
    after,
    score,
    skipped,
    elapsed: mission.length,
    again: null,
    date: new Date().toISOString(),
  });
  if (!saved) announce('Mission complete. Your result could not be saved in this browser.');
  if (comparison.delta > 0) say(`${comparison.delta}% FASTER THIS TIME`);
  const beforeAvg = beforeStats?.avg ?? 0;
  announce(`Mission complete. Average key location time changed from ${(beforeAvg / 1000).toFixed(2)} to ${(after.avg / 1000).toFixed(2)} seconds.`);
}

function gateOffsets() {
  return { dx: gate.position.x - plane.position.x, dy: gate.position.y - plane.position.y, dz: gate.position.z - plane.position.z };
}

function gateAligned() {
  const { dx, dy, dz } = gateOffsets();
  return isGateAligned(dx, dy, dz, PASS_RADIUS);
}

function passGate() {
  setScore(score + 60);
  setGateState('cleared');
  gate.children[0].material.color.set(0xb9ffd8);
  announce('Gate cleared.');
  advanceMission();
}

function skipCurrent() {
  if (mode !== 'game' || paused || missionIndex >= mission.length) return;
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  clearTimeout(missionTimer);
  if (gateState !== 'cleared') skipped++;
  missionIndex++;
  recenterTime = ADVANCE_DELAY_MS / 1000;
  held.clear();
  goodStreak = 0;
  setScore(score);
  updateMission();
  say('CHECKPOINT SKIPPED', true);
}

function updateGate(dt) {
  const m = mission[missionIndex];
  if (!m || m.key === 'S' || !gate?.visible) return;
  if (gateState === 'open') {
    gate.position.z = Math.min(gate.userData.stopZ ?? STOP_Z, gate.position.z + dt * APPROACH_SPEED);
    if (gate.position.z >= (gate.userData.stopZ ?? STOP_Z) && gateAligned() && missionInputAccepted) passGate();
  } else {
    gate.position.z += dt * THROUGH_SPEED;
    if (gate.position.z > THROUGH_END_Z) gate.visible = false;
  }
  const live = gate.visible && gateState === 'open';
  reticle.visible = live;
  if (live) {
    reticle.position.set(plane.position.x, plane.position.y, gate.position.z);
    const ok = gateAligned();
    for (const mt of reticle.userData.mats) mt.color.set(ok ? 0x9dffd0 : 0xffc78a);
    const pulse = prefersReducedMotion() || ok ? 0 : 0.12 * Math.sin(clock.elapsedTime * 9);
    reticle.scale.setScalar(1 + pulse);
    gate.children[0].material.color.set(ok ? 0xb9ffd8 : CONTROL[m.key].color);
  }
}

function updateSteering(dt, t) {
  if (recenterTime > 0) {
    recenterTime -= dt;
    const r = Math.min(1, dt * 6);
    steerVel.x = steerVel.y = steerVel.z = 0;
    plane.position.x += (HOME.x - plane.position.x) * r;
    plane.position.y += (HOME.y - plane.position.y) * r;
    plane.position.z += (HOME.z - plane.position.z) * r;
  } else {
    let ix = (held.has('R') ? 1 : 0) - (held.has('L') ? 1 : 0), iy = (held.has('U') ? 1 : 0) - (held.has('D') ? 1 : 0), iz = (held.has('B') ? 1 : 0) - (held.has('F') ? 1 : 0), k = Math.min(1, dt * STEER.response);
    const axes = [ix, iy, iz].filter(Boolean).length;
    if (axes > 1) {
      ix /= Math.sqrt(axes);
      iy /= Math.sqrt(axes);
      iz /= Math.sqrt(axes);
    }
    steerVel.x += (ix * STEER.speed - steerVel.x) * k;
    steerVel.y += (iy * STEER.speed - steerVel.y) * k;
    steerVel.z += (iz * STEER.speed - steerVel.z) * k;
    plane.position.x = THREE.MathUtils.clamp(plane.position.x + steerVel.x * dt, -STEER.maxX, STEER.maxX);
    plane.position.y = THREE.MathUtils.clamp(plane.position.y + steerVel.y * dt, STEER.minY, STEER.maxY);
    plane.position.z = THREE.MathUtils.clamp(plane.position.z + steerVel.z * dt, STEER.minZ, STEER.maxZ);
  }
  kick.pitch *= Math.max(0, 1 - dt * 3);
  kick.roll *= Math.max(0, 1 - dt * 3);
  plane.rotation.z += (-steerVel.x * 0.06 + kick.roll - plane.rotation.z) * Math.min(1, dt * 8);
  const bob = prefersReducedMotion() ? 0 : Math.sin(t * 1.3) * 0.018;
  plane.rotation.x = bob + steerVel.y * 0.03 + kick.pitch;
}

function updateLineStatus() {
  const m = mission[missionIndex];
  let text, ok = false;
  if (!m) return;
  if (gateState === 'shoot') text = missionTransitioning ? 'TARGET LOCKED' : `STEER FREELY · PRESS ${m.key} TO FIRE`;
  else if (gateState === 'cleared') text = 'RING CLEARED ✓';
  else if (gateState === 'open') {
    const { dx, dy } = gateOffsets(), dz = (gate.userData.stopZ ?? gate.position.z) - plane.position.z;
    const aligned = gateAligned();
    ok = aligned && missionInputAccepted;
    text = ok ? 'ALIGNED · THROUGH THE RING ✓' : aligned ? `ALIGNED · PRESS ${m.key} TO GO THROUGH` : `HOLD ${steerHint(dx, dy, dz)} · RING WAITS`;
  } else text = `FLY ${m.key} TOWARD THE RING`;
  const alt = Math.round((altBase + plane.position.y * 70) / 10) * 10;
  if (alt !== altitude) {
    altitude = alt;
    $('altitude-readout').textContent = alt.toLocaleString();
  }
  if (text === lineStatusText) return;
  lineStatusText = text;
  const el = $('line-status');
  el.textContent = text;
  el.classList.toggle('ok', ok);
}

function releaseSteering() {
  held.clear();
}

function pauseFlight() {
  if (mode !== 'game' || paused) return;
  paused = true;
  releaseSteering();
  lastFocused = document.activeElement;
  $('pause-overlay').classList.remove('hidden');
  $('pause-overlay').hidden = false;
  $('resume-flight').focus();
  announce('Flight paused.');
}

function resumeFlight() {
  if (!paused) return;
  paused = false;
  hidePause();
  if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  announce('Flight resumed.');
}

function hidePause() {
  paused = false;
  const overlay = $('pause-overlay');
  overlay.classList.add('hidden');
  overlay.hidden = true;
}

function restartFlight() {
  hidePause();
  if (beforeStats) startMission();
  else startTest('before');
}

function goHome() {
  clearTimeout(testTimer);
  resetFlightState();
  hidePause();
  mode = 'home';
  showScreen('home');
  announce('Back at base.');
}

function handleKey(event) {
  if (hasSystemModifier(event) || shouldIgnoreTypingTarget(event.target)) return;
  if (isPauseKey(event) && (mode === 'game' || paused)) {
    event.preventDefault();
    if (event.repeat) return;
    if (paused) resumeFlight();
    else pauseFlight();
    return;
  }
  if (paused) return;
  const key = keyFromEvent(event);
  if (mode === 'game' && STEER_KEYS.includes(key)) {
    event.preventDefault();
    held.add(key);
  }
  if (event.repeat) return;
  if (KEYS.includes(key) || isLetterKey(key) || isHelpKey(key)) event.preventDefault();
  pressKey(key);
}

function resetFlightState() {
  clearTimeout(missionTimer);
  missionTransitioning = false;
  recenterTime = 0;
  held.clear();
  paused = false;
  steerVel.x = steerVel.y = steerVel.z = 0;
  kick.pitch = kick.roll = 0;
  if (gate) gate.visible = false;
  if (drone) drone.visible = false;
  if (shot) shot.visible = false;
  if (reticle) reticle.visible = false;
}

function tapHold(k) {
  held.add(k);
  pressKey(k);
  setTimeout(() => held.delete(k), 300);
}

function pressKey(key) {
  if (paused) return;
  if (mode === 'test') handleTestKey(key);
  else if (mode === 'game') handleGameKey(key);
}

function trapPauseFocus(event) {
  if (!paused || event.key !== 'Tab') return;
  const buttons = [...$('pause-overlay').querySelectorAll('button')];
  if (!buttons.length) return;
  const first = buttons[0], last = buttons[buttons.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

window.addEventListener('keydown', handleKey);
window.addEventListener('keydown', trapPauseFocus);
window.addEventListener('keyup', (e) => {
  held.delete(keyFromEvent(e));
});
window.addEventListener('blur', () => {
  releaseSteering();
  if (mode === 'game' && !paused) pauseFlight();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseSteering();
    if (mode === 'game' && !paused) pauseFlight();
  }
});
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

function animate() {
  requestAnimationFrame(animate);
  if (!scene || !clock || !renderer) return;
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  const motion = prefersReducedMotion() ? 0.35 : 1;
  if (mode === 'game' && !paused) {
    traveled += dt * (speed / 145) * 3.3;
    planeParts.prop.rotation.z += dt * 15;
    updateSteering(dt, t);
    const cf = Math.min(1, dt * 6);
    camera.position.x += (plane.position.x * 0.5 - camera.position.x) * cf;
    camera.position.y += (5.8 + plane.position.y * 0.5 - camera.position.y) * cf;
    camera.position.z += (plane.position.z + 12.4 - camera.position.z) * cf;
    camera.lookAt(plane.position.x * 0.4, plane.position.y * 0.4, plane.position.z - 8);
    updateGate(dt);
    updateLineStatus();
    drone.position.y += Math.sin(t * 2.2) * dt * 0.35 * motion;
    drone.rotation.y += dt * 0.65 * motion;
    drone.userData.halo.rotation.z += dt * 0.5 * motion;
    if (shot.visible) {
      shot.userData.life += dt;
      const p = Math.min(shot.userData.life / shot.userData.duration, 1);
      shot.position.lerpVectors(shot.userData.start, shot.userData.target, p);
      if (p >= 1) {
        shot.visible = false;
        drone.userData.hit = true;
        drone.scale.setScalar(0.01);
        setScore(score + 50);
        announce('Training drone tagged. Great shot.');
        advanceMission();
      }
    }
    if (shake > 0 && !prefersReducedMotion()) {
      shake -= dt;
      camera.position.x += (Math.random() - 0.5) * 0.11;
    }
  } else if (mode === 'game' && paused) {
    reticle.visible = Boolean(gate?.visible && gateState === 'open');
  } else {
    if (reticle) reticle.visible = false;
    const e = Math.min(1, dt * 4);
    const idleX = innerWidth <= 760 ? 0.2 : IDLE.x;
    const idleY = innerWidth <= 760 ? -2.15 : IDLE.y;
    camera.position.x += ((prefersReducedMotion() ? 0 : Math.sin(t * 0.12) * 0.35) - camera.position.x) * e;
    camera.position.y += (6.3 + (prefersReducedMotion() ? 0 : Math.sin(t * 0.19) * 0.25) - camera.position.y) * e;
    camera.position.z += (12.4 - camera.position.z) * e;
    camera.lookAt(0, 1, -7);
    if (plane) {
      plane.position.x += (idleX - plane.position.x) * e;
      plane.position.z += (IDLE.z - plane.position.z) * e;
      plane.position.y += (idleY + (prefersReducedMotion() ? 0 : Math.sin(t * 1.3) * 0.12) - plane.position.y) * e;
      plane.rotation.x += (0 - plane.rotation.x) * e;
      plane.rotation.z += ((prefersReducedMotion() ? 0 : Math.sin(t * 0.4) * 0.025) - plane.rotation.z) * e;
      planeParts.prop.rotation.z += dt * 5 * motion;
    }
  }
  const flying = mode === 'game' && !paused;
  for (const c of clouds) {
    c.position.z += dt * (flying ? (speed / 145) * 6 : 1.2) * motion;
    if (c.position.z > 15) {
      c.position.z = -155 - Math.random() * 75;
      c.position.x = (Math.random() - 0.5) * 90;
      c.position.y = 10 + Math.random() * 20;
    }
  }
  for (const h of hills) {
    h.position.z += dt * (flying ? (speed / 145) * 4.2 : 0.55) * motion;
    if (h.position.z > 30) h.position.z = -390 - Math.random() * 80;
  }
  if (runway) {
    runway.position.z += dt * (flying ? (speed / 145) * 8 : 1) * motion;
    if (runway.position.z > 20) runway.position.z = -310;
  }
  renderer.render(scene, camera);
}

$('start-test').addEventListener('click', () => {
  audio.unlock();
  startTest('before');
});
$('help-toggle').addEventListener('click', () => handleGameKey('?'));
$('skip-mission').addEventListener('click', skipCurrent);
$('pause-toggle').addEventListener('click', () => (paused ? resumeFlight() : pauseFlight()));
$('resume-flight').addEventListener('click', resumeFlight);
$('restart-flight').addEventListener('click', restartFlight);
$('quit-flight').addEventListener('click', goHome);
$('home-link').addEventListener('click', (event) => {
  event.preventDefault();
  if (mode === 'game' && !paused) pauseFlight();
  else goHome();
});
document.querySelectorAll('[data-steer]').forEach((btn) => {
  const k = btn.dataset.steer, release = () => held.delete(k);
  btn.addEventListener('pointerdown', (e) => {
    if (paused) return;
    e.preventDefault();
    held.add(k);
    pressKey(k);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => btn.addEventListener(name, release));
  btn.addEventListener('click', (e) => {
    if (e.detail === 0) tapHold(k);
  });
});
document.querySelectorAll('#keyboard .key-btn').forEach((btn) => {
  const k = btn.dataset.key;
  btn.setAttribute('aria-label', KEYS.includes(k) ? `${k} key, ${CONTROL[k].action.toLowerCase()}` : `${k} key`);
  if (STEER_KEYS.includes(k)) {
    const release = () => held.delete(k);
    btn.addEventListener('pointerdown', (e) => {
      if (mode === 'game' && !paused) {
        e.preventDefault();
        held.add(k);
        pressKey(k);
      }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => btn.addEventListener(name, release));
  }
  btn.addEventListener('click', (e) => {
    const byPointer = e.detail > 0;
    if (paused) return;
    if (STEER_KEYS.includes(k) && mode === 'game') {
      if (!byPointer) tapHold(k);
    } else pressKey(k);
    if (byPointer) btn.blur();
  });
});
$('test-letter').addEventListener('click', (e) => {
  if (mode === 'test') handleTestKey(testDeck[testIndex]);
  if (e.detail > 0) e.currentTarget.blur();
});
$('sound-toggle').addEventListener('click', () => {
  audio.unlock();
  const enabled = !audio.isEnabled();
  audio.setEnabled(enabled);
  $('sound-toggle').textContent = enabled ? '◖))' : '◖̸';
  $('sound-toggle').setAttribute('aria-pressed', String(enabled));
  $('sound-toggle').setAttribute('aria-label', enabled ? 'Mute sound' : 'Enable sound');
  if (enabled) audio.play(560, 0.12);
});
$('replay-answer').addEventListener('change', (e) => {
  updateLastReplayAnswer(e.target.value);
});
$('replay').addEventListener('click', () => {
  beforeStats = null;
  $('replay-answer').value = '';
  startTest('before');
});
$('back-home').addEventListener('click', goHome);
showScreen('home');
initScene();
