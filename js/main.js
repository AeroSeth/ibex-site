import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { SITE, SECTORS, PROJECTS, STATUS_LABEL } from './config.js';
import * as W from './world.js';
import { SpaceAudio } from './audio.js';
import { rng } from './noise.js';

const $ = (s) => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches;
const DEBUG = new URLSearchParams(location.search).has('debug');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------------- Renderer ----------------
const app = $('#app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
labelRenderer.domElement.className = 'label-layer';
app.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#05040f');
scene.fog = new THREE.FogExp2('#0a0820', 0.00075);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 6000);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.45, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------- Lights ----------------
scene.add(new THREE.HemisphereLight('#8a7bff', '#0b2a33', 0.9));
scene.add(new THREE.AmbientLight('#3a3060', 0.6));
const sunLight = new THREE.DirectionalLight('#ffe2c4', 2.6);
sunLight.position.set(1500, 380, -520);
scene.add(sunLight);
const fill = new THREE.DirectionalLight('#ffd9c2', 1.1); fill.position.set(-200, 160, 600); scene.add(fill);
const rim = new THREE.DirectionalLight('#43e6c8', 0.7);
rim.position.set(-600, 120, 900);
scene.add(rim);

// ---------------- Backdrop ----------------
const sky = W.makeSky();
scene.add(sky);
const stars = W.makeStars(isTouch ? 3500 : 6500, PR);
scene.add(stars);
const dust = W.makeDust(isTouch ? 900 : 1800, PR);
scene.add(dust);
const sun = W.makeSun();
const SUN_OFFSET = new THREE.Vector3(1500, 380, -520).normalize().multiplyScalar(2200);
scene.add(sun);

// ---------------- Landmarks ----------------
const HUB_POS = new THREE.Vector3(0, 0, -210);
const CONTACT_POS = new THREE.Vector3(0, 0, 230);
const START_POS = new THREE.Vector3(0, 0, 40);
const landmarks = [];
const animated = [];

function addLandmark(lm) {
  lm.object.position.copy(lm.position);
  scene.add(lm.object);
  animated.push(lm.object);
  // label anchor
  const wrap = document.createElement('div');
  wrap.className = `label label-${lm.type}`;
  wrap.style.setProperty('--c', lm.color);
  wrap.innerHTML = `<button type="button" class="label-btn" aria-label="Fly to ${esc(lm.name)}">
      <span class="label-dot"></span>
      <span class="label-text"><span class="label-name">${esc(lm.name)}</span><span class="label-meta"><span>${esc(lm.meta)}</span><span class="label-dist"></span></span></span>
    </button>`;
  wrap.querySelector('button').addEventListener('click', (e) => {
    e.stopPropagation();
    engageAutopilot(lm);
  });
  wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
  const obj = new CSS2DObject(wrap);
  obj.position.copy(lm.position).add(new THREE.Vector3(0, lm.labelHeight, 0));
  scene.add(obj);
  lm.labelEl = wrap;
  lm.distEl = wrap.querySelector('.label-dist');
  landmarks.push(lm);
  return lm;
}

const hub = addLandmark({
  id: 'hub', type: 'hub', name: 'IBEX Station', meta: 'Mission control', color: '#ff7a45',
  position: HUB_POS, object: W.makeHub(), radius: 26, collide: 24, dockRadius: 85, labelHeight: -30,
});

const sectorById = {};
SECTORS.forEach((s) => {
  const pos = new THREE.Vector3(s.position[0], 0, s.position[1]);
  const obj = W.makeSectorPlanet(s.id, s.color);
  sectorById[s.id] = addLandmark({
    id: s.id, type: 'sector', name: s.title, meta: `Sector · ${s.name}`, color: s.color, data: s,
    position: pos, object: obj, radius: 42, collide: 44, dockRadius: 92, labelHeight: 64,
  });
});

SECTORS.forEach((s) => {
  const sec = sectorById[s.id];
  const list = PROJECTS.filter((p) => p.sector === s.id);
  const toHub = Math.atan2(HUB_POS.x - sec.position.x, HUB_POS.z - sec.position.z);
  list.forEach((p, i) => {
    const a = toHub + (i - (list.length - 1) / 2) * 1.05;
    const pos = sec.position.clone().add(new THREE.Vector3(Math.sin(a) * 125, 0, Math.cos(a) * 125));
    const obj = W.makeProjectModel(p.model, s.color, i + 1);
    const r = obj.userData.radius;
    addLandmark({
      id: p.id, type: 'project', name: p.name, meta: s.name, color: s.color, data: p, sector: s,
      position: pos, object: obj, radius: r, collide: r + 1, dockRadius: r + 34, labelHeight: r + 9,
    });
  });
});

const contact = addLandmark({
  id: 'contact', type: 'contact', name: 'Comms Beacon', meta: 'Say hello', color: '#ffc75a',
  position: CONTACT_POS, object: W.makeBeacon('#ffc75a'), radius: 11, collide: 11, dockRadius: 50, labelHeight: 30,
});

// Letters
const letters = W.makeLetters('IBEX', new THREE.Vector3(0, 0, -55));
scene.add(letters.mesh);
const subtitle = document.createElement('div');
subtitle.className = 'world-subtitle';
subtitle.innerHTML = `<span>TECHNOLOGIES</span><small>${esc(SITE.mission)}</small>`;
const subObj = new CSS2DObject(subtitle);
subObj.position.set(0, -6.5, -55);
scene.add(subObj);

// Boost rings along main routes
const boostRings = [];
function addRing(a, b, t = 0.5) {
  const r = W.makeBoostRing(boostRings.length % 2 ? '#ffc75a' : '#43e6c8');
  r.position.copy(a).lerp(b, t);
  r.lookAt(b);
  scene.add(r);
  boostRings.push(r);
}
addRing(START_POS, HUB_POS, 0.75);
SECTORS.forEach((s) => addRing(HUB_POS, sectorById[s.id].position, 0.45));
addRing(START_POS, CONTACT_POS, 0.55);

// Asteroids, kept clear of routes and landmarks
function segDist(p, a, b) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const t = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, a).dot(ab) / ab.lengthSq(), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}
const routes = [[START_POS, HUB_POS], [START_POS, CONTACT_POS], ...SECTORS.map((s) => [HUB_POS, sectorById[s.id].position])];
const WORLD_CENTER = new THREE.Vector3(0, 0, -260);
const WORLD_RADIUS = 1150;
const asteroidList = [];
{
  const r = rng(42);
  const ok = (p, s) => {
    for (const lm of landmarks) if (p.distanceTo(lm.position) < lm.radius + 70 + s) return false;
    for (const [a, b] of routes) if (segDist(p, a, b) < 34 + s) return false;
    if (Math.abs(p.z + 55) < 30 && Math.abs(p.x) < 50) return false;
    return true;
  };
  let tries = 0;
  // outer belt
  while (asteroidList.length < 260 && tries++ < 5000) {
    const a = r() * Math.PI * 2, d = 980 + r() * 160;
    const s = 2 + r() * r() * 14;
    const p = new THREE.Vector3(Math.cos(a) * d, (r() - 0.5) * 50, Math.sin(a) * d).add(WORLD_CENTER);
    if (ok(p, s)) asteroidList.push({ p, s });
  }
  // inner clusters
  const clusters = [[-250, -690], [250, -690], [-320, -90], [320, -90], [-160, 160], [180, 140], [0, -470]];
  for (const [cx, cz] of clusters) {
    let n = 0;
    tries = 0;
    while (n < 26 && tries++ < 600) {
      const s = 1.2 + r() * r() * 8;
      const p = new THREE.Vector3(cx + (r() - 0.5) * 140, (r() - 0.5) * 26, cz + (r() - 0.5) * 140);
      if (ok(p, s)) {
        asteroidList.push({ p, s });
        n++;
      }
    }
  }
}
const asteroids = W.makeAsteroids(asteroidList);
scene.add(asteroids.mesh);

// Ship + trail
const shipModel = W.makeShip();
scene.add(shipModel.group);
const trail = W.makeTrail(700, PR);
scene.add(trail.points);

// ---------------- State ----------------
const ship = {
  pos: START_POS.clone(),
  vel: new THREE.Vector3(),
  heading: 0,
  yawVel: 0,
  bank: 0,
  pitch: 0,
  ringBoost: 0,
  throttle: 0,
};
const state = { mode: 'intro', time: 0, autopilot: null, dock: null, zoom: 20, mapOpen: false, helpOpen: false, hits: 0 };
const keys = new Set();
const pointer = { active: false, x: 0, y: 0, id: null };
let boostHeld = false;
const audio = new SpaceAudio();

// ---------------- Input ----------------
const KEYMAP = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  boost: ['ShiftLeft', 'ShiftRight'], brake: ['Space'],
};
const held = (k) => KEYMAP[k].some((c) => keys.has(c));

addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (state.mode === 'intro') {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      launch();
    }
    return;
  }
  if (e.code === 'Escape') {
    closeMap();
    toggleHelp(false);
    return;
  }
  if (e.code === 'KeyM' || e.code === 'Tab') {
    e.preventDefault();
    state.mapOpen ? closeMap() : openMap();
    return;
  }
  if (state.mapOpen) return;
  if (e.code === 'KeyH' || e.key === '?') {
    toggleHelp();
    return;
  }
  if (e.code === 'Enter' && state.dock) {
    const a = $('#dockCard [data-primary]');
    if (a) a.click();
    return;
  }
  if (e.code === 'KeyN' && state.dock) {
    $('#dockCard [data-next]')?.click();
    return;
  }
  if (Object.values(KEYMAP).flat().includes(e.code)) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  pointer.active = false;
});

const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'flying') return;
  pointer.active = true;
  pointer.id = e.pointerId;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer.id) return;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
});
const endPointer = (e) => {
  if (e.pointerId === pointer.id) {
    pointer.active = false;
    pointer.id = null;
  }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  state.zoom = THREE.MathUtils.clamp(state.zoom + e.deltaY * 0.02, 12, 42);
}, { passive: true });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const boostBtn = $('#boostBtn');
boostBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  boostHeld = true;
  boostBtn.classList.add('is-held');
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((t) =>
  boostBtn.addEventListener(t, () => {
    boostHeld = false;
    boostBtn.classList.remove('is-held');
  }),
);

// ---------------- UI ----------------
const toastEl = $('#toast');
let toastTimer;
function toast(msg, ms = 2600) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), ms);
}

function engageAutopilot(lm) {
  if (state.mode !== 'flying') return;
  state.autopilot = lm;
  closeMap();
  audio.click();
  toast(`Autopilot set: ${lm.name}`);
  $('#apStatus').textContent = lm.name;
  $('#apChip').hidden = false;
}
function cancelAutopilot(reason) {
  if (!state.autopilot) return;
  state.autopilot = null;
  $('#apChip').hidden = true;
  if (reason) toast(reason, 1600);
}
$('#apCancel').addEventListener('click', () => cancelAutopilot('Manual control'));

function launch() {
  if (state.mode !== 'intro') return;
  state.mode = 'flying';
  audio.init();
  document.body.classList.add('is-flying');
  $('#intro').classList.add('is-gone');
  setTimeout(() => ($('#intro').hidden = true), 900);
  toggleHelp(true);
  setTimeout(() => {
    if (state.helpOpen && !state.dockedOnce) toggleHelp(false);
  }, 9000);
}
$('#launchBtn').addEventListener('click', launch);
$('#introTour').addEventListener('click', () => {
  launch();
  setTimeout(() => engageAutopilot(hub), 300);
});

function toggleHelp(force) {
  state.helpOpen = force ?? !state.helpOpen;
  $('#help').classList.toggle('is-on', state.helpOpen);
}
$('#helpBtn').addEventListener('click', () => toggleHelp());
$('#helpClose').addEventListener('click', () => toggleHelp(false));

const soundBtn = $('#soundBtn');
soundBtn.addEventListener('click', () => {
  audio.init();
  audio.setMuted(!audio.muted);
  soundBtn.setAttribute('aria-pressed', String(!audio.muted));
  soundBtn.querySelector('.sr').textContent = audio.muted ? 'Sound off' : 'Sound on';
  soundBtn.classList.toggle('is-muted', audio.muted);
});

// Star map
const mapEl = $('#starmap');
function buildMap() {
  const xs = landmarks.map((l) => l.position.x), zs = landmarks.map((l) => l.position.z);
  const pad = 120;
  const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad, minZ = Math.min(...zs) - pad, maxZ = Math.max(...zs) + pad;
  state.mapBox = { minX, minZ, w: maxX - minX, h: maxZ - minZ };
  const svg = $('#mapSvg');
  svg.setAttribute('viewBox', `${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}`);
  let html = '';
  for (const s of SECTORS) {
    const p = sectorById[s.id].position;
    html += `<line x1="${HUB_POS.x}" y1="${HUB_POS.z}" x2="${p.x}" y2="${p.z}" class="map-route" />`;
    html += `<circle cx="${p.x}" cy="${p.z}" r="125" class="map-orbit" style="--c:${s.color}" />`;
  }
  html += `<line x1="${HUB_POS.x}" y1="${HUB_POS.z}" x2="${CONTACT_POS.x}" y2="${CONTACT_POS.z}" class="map-route" />`;
  const mapText = (lm, r) => {
    const sec = lm.type === 'project' && lm.data && sectorById[lm.data.sector];
    let x = lm.position.x, y = lm.position.z + r + 30, a = 'middle';
    if (sec) {
      const dx = lm.position.x - sec.position.x;
      if (dx < -25) { x -= r + 10; y = lm.position.z + 10; a = 'end'; }
      else if (dx > 25) { x += r + 10; y = lm.position.z + 10; a = 'start'; }
    }
    return `<text x="${x}" y="${y}" text-anchor="${a}">`;
  };
  for (const lm of landmarks) {
    const r = lm.type === 'sector' ? 30 : lm.type === 'hub' ? 22 : 13;
    html += `<g class="map-node map-${lm.type}" data-id="${lm.id}" style="--c:${lm.color}" tabindex="0" role="button" aria-label="Fly to ${esc(lm.name)}">
      <circle cx="${lm.position.x}" cy="${lm.position.z}" r="${r}" />
      ${mapText(lm, r)}${esc(lm.type === 'sector' ? lm.data.name.toUpperCase() : lm.name)}</text></g>`;
  }
  html += `<g id="mapShip"><path d="M0,-22 L14,16 L0,8 L-14,16 Z" /></g>`;
  svg.innerHTML = html;
  svg.querySelectorAll('.map-node').forEach((n) => {
    const go = () => engageAutopilot(landmarks.find((l) => l.id === n.dataset.id));
    n.addEventListener('click', go);
    n.addEventListener('keydown', (e) => e.key === 'Enter' && go());
  });

  const list = $('#mapList');
  const item = (lm, extra = '') =>
    `<li><button type="button" class="map-item" data-id="${lm.id}" style="--c:${lm.color}">
      <span class="map-item-dot"></span><span class="map-item-name">${esc(lm.name)}</span>${extra}<span class="map-item-dist" data-dist="${lm.id}"></span></button></li>`;
  let lh = `<div class="map-group"><h3>Home</h3><ul>${item(hub)}${item(contact)}</ul></div>`;
  for (const s of SECTORS) {
    const projs = landmarks.filter((l) => l.type === 'project' && l.sector.id === s.id);
    lh += `<div class="map-group"><h3 style="--c:${s.color}">${esc(s.name)}</h3><ul>${item(sectorById[s.id])}${projs
      .map((p) => item(p, `<span class="pill pill-${p.data.status}">${STATUS_LABEL[p.data.status]}</span>`))
      .join('')}</ul></div>`;
  }
  list.innerHTML = lh;
  list.querySelectorAll('.map-item').forEach((b) => b.addEventListener('click', () => engageAutopilot(landmarks.find((l) => l.id === b.dataset.id))));
}
buildMap();
function updateMapShip() {
  const g = $('#mapShip');
  if (!g) return;
  g.setAttribute('transform', `translate(${ship.pos.x} ${ship.pos.z}) rotate(${(-ship.heading * 180) / Math.PI})`);
  mapEl.querySelectorAll('[data-dist]').forEach((el) => {
    const lm = landmarks.find((l) => l.id === el.dataset.dist);
    el.textContent = fmtDist(lm.position.distanceTo(ship.pos));
  });
}
function openMap() {
  if (state.mode !== 'flying') return;
  state.mapOpen = true;
  mapEl.hidden = false;
  requestAnimationFrame(() => mapEl.classList.add('is-on'));
  updateMapShip();
  audio.click();
  setTimeout(() => $('#mapClose').focus(), 50);
}
function closeMap() {
  if (!state.mapOpen) return;
  state.mapOpen = false;
  mapEl.classList.remove('is-on');
  setTimeout(() => !state.mapOpen && (mapEl.hidden = true), 250);
}
$('#mapBtn').addEventListener('click', () => (state.mapOpen ? closeMap() : openMap()));
$('#mapClose').addEventListener('click', closeMap);
mapEl.addEventListener('click', (e) => e.target === mapEl && closeMap());

const fmtDist = (d) => (d < 1000 ? `${Math.round(d * 10)} km` : `${(d / 100).toFixed(1)}k km`);

// Dock card
const card = $('#dockCard');
function nextProject(id) {
  const projs = landmarks.filter((l) => l.type === 'project');
  const i = projs.findIndex((p) => p.id === id);
  return projs[(i + 1) % projs.length];
}
function renderCard(lm) {
  let h = '';
  if (lm.type === 'project') {
    const p = lm.data;
    const nxt = nextProject(lm.id);
    h = `<div class="card-kicker"><span class="dot"></span>${esc(lm.sector.name)} · Docked</div>
      <h2 class="card-title">${esc(p.name)}</h2>
      <p class="card-tagline">${esc(p.tagline)}</p>
      <p class="card-desc">${esc(p.description)}</p>
      <div class="card-tags"><span class="pill pill-${p.status}">${STATUS_LABEL[p.status]}</span>${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      <div class="card-actions">
        ${p.url ? `<a class="btn btn-primary" data-primary href="${esc(p.url)}" target="_blank" rel="noopener">Visit site <span aria-hidden="true">↗</span></a>` : `<span class="btn btn-disabled" aria-disabled="true">Site launching soon</span>`}
        <button type="button" class="btn btn-ghost" data-next="${nxt.id}">Next: ${esc(nxt.name)} <span aria-hidden="true">→</span></button>
      </div>`;
  } else if (lm.type === 'sector') {
    const s = lm.data;
    const projs = landmarks.filter((l) => l.type === 'project' && l.sector.id === s.id);
    h = `<div class="card-kicker"><span class="dot"></span>Sector · ${esc(s.name)}</div>
      <h2 class="card-title">${esc(s.title)}</h2>
      <p class="card-desc">${esc(s.blurb)}</p>
      <ul class="card-list">${projs
        .map((p) => `<li><button type="button" class="card-row" data-go="${p.id}"><span class="card-row-name">${esc(p.name)}</span><span class="pill pill-${p.data.status}">${STATUS_LABEL[p.data.status]}</span><span aria-hidden="true" class="card-row-arrow">→</span></button></li>`)
        .join('')}</ul>`;
  } else if (lm.type === 'hub') {
    h = `<div class="card-kicker"><span class="dot"></span>IBEX Station · Mission control</div>
      <h2 class="card-title">${esc(SITE.mission)}</h2>
      <p class="card-desc">${esc(SITE.about)}</p>
      <ul class="card-list">${SECTORS.map((s) => `<li><button type="button" class="card-row" data-go="${s.id}" style="--c:${s.color}"><span class="card-row-dot"></span><span class="card-row-name">${esc(s.title)}</span><span aria-hidden="true" class="card-row-arrow">→</span></button></li>`).join('')}</ul>`;
  } else {
    const mail = SITE.contactEmail;
    const d = inquiryDraft;
    const opt = (v) => `<option value="${esc(v)}"${d.topic === v ? ' selected' : ''}>${esc(v)}</option>`;
    h = `<div class="card-kicker"><span class="dot"></span>Comms Beacon</div>
      <h2 class="card-title">Hail IBEX</h2>
      <p class="card-desc">Need a game, an app, a tool, or a smart glasses build? Tell us a little and we will get back to you.</p>
      <form class="inq" id="inqForm" novalidate>
        <div class="inq-row">
          <label class="inq-field"><span>Name</span><input name="name" autocomplete="name" required maxlength="80" value="${esc(d.name)}" /></label>
          <label class="inq-field"><span>Email</span><input name="email" type="email" autocomplete="email" inputmode="email" required maxlength="120" value="${esc(d.email)}" /></label>
        </div>
        <label class="inq-field"><span>What is it about?</span>
          <select name="topic">${SITE.inquiryTopics.map(opt).join('')}</select></label>
        <label class="inq-field"><span>Message</span><textarea name="message" rows="3" required maxlength="2000" placeholder="A few lines about your project, timeline, or question">${esc(d.message)}</textarea></label>
        <p class="inq-status" id="inqStatus" role="status" aria-live="polite"></p>
        <div class="card-actions">
          <button type="submit" class="btn btn-primary" data-primary>Send transmission <span aria-hidden="true">↗</span></button>
        </div>
        ${mail ? `<p class="inq-alt">Or write to <a class="card-mail" href="mailto:${esc(mail)}">${esc(mail)}</a></p>` : ''}
      </form>
      ${SITE.links.length ? `<div class="card-actions">${SITE.links.map((l) => `<a class="btn btn-ghost" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('')}</div>` : ''}`;
  }
  card.style.setProperty('--c', lm.color);
  card.dataset.type = lm.type;
  $('#dockBody').innerHTML = h;
  if (lm.type === 'contact') bindInquiry();
  card.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => engageAutopilot(landmarks.find((l) => l.id === b.dataset.go))));
  card.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => engageAutopilot(landmarks.find((l) => l.id === b.dataset.next))));
}
// ---------------- Inquiry form ----------------
const inquiryDraft = { name: '', email: '', topic: SITE.inquiryTopics[0], message: '' };
function bindInquiry() {
  const form = $('#inqForm');
  const status = $('#inqStatus');
  if (!form) return;
  form.addEventListener('input', () => {
    for (const k of Object.keys(inquiryDraft)) inquiryDraft[k] = form.elements[k].value;
  });
  form.addEventListener('pointerdown', (e) => e.stopPropagation());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = { name: f.name.value.trim(), email: f.email.value.trim(), topic: f.topic.value, message: f.message.value.trim() };
    form.querySelectorAll('.is-invalid').forEach((x) => x.classList.remove('is-invalid'));
    const bad = [];
    if (!data.name) bad.push(f.name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) bad.push(f.email);
    if (data.message.length < 5) bad.push(f.message);
    if (bad.length) {
      bad.forEach((x) => x.closest('.inq-field').classList.add('is-invalid'));
      status.textContent = 'Please add your name, a valid email, and a short message.';
      status.dataset.tone = 'error';
      bad[0].focus();
      return;
    }
    const btn = form.querySelector('[type=submit]');
    if (SITE.inquiryEndpoint) {
      btn.disabled = true;
      status.textContent = 'Transmitting…';
      status.dataset.tone = '';
      try {
        const r = await fetch(SITE.inquiryEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ ...data, _subject: `IBEX inquiry: ${data.topic}` }),
        });
        if (!r.ok) throw new Error(String(r.status));
        status.textContent = 'Transmission received. We will be in touch soon.';
        status.dataset.tone = 'ok';
        form.reset();
        Object.assign(inquiryDraft, { name: '', email: '', message: '', topic: SITE.inquiryTopics[0] });
        audio.chime();
      } catch {
        status.textContent = 'That did not go through. Try again, or use the email link below.';
        status.dataset.tone = 'error';
      } finally {
        btn.disabled = false;
      }
      return;
    }
    // No form service configured: open the visitor's email app with the message filled in.
    const subject = `IBEX inquiry: ${data.topic} from ${data.name}`;
    const body = `Name: ${data.name}\nEmail: ${data.email}\nTopic: ${data.topic}\n\n${data.message}`;
    location.href = `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    status.textContent = 'Your email app should open with the message ready to send.';
    status.dataset.tone = 'ok';
  });
}

function setDock(lm) {
  if (state.dock === lm) return;
  if (!lm && state.dock?.type === 'contact' && card.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) return;
  state.dock = lm;
  if (lm) {
    renderCard(lm);
    card.hidden = false;
    requestAnimationFrame(() => card.classList.add('is-on'));
    document.body.classList.add('card-open');
    audio.chime();
    if (!state.dockedOnce) {
      state.dockedOnce = true;
      toggleHelp(false);
    }
  } else {
    card.classList.remove('is-on');
    document.body.classList.remove('card-open');
    setTimeout(() => !state.dock && (card.hidden = true), 300);
  }
}
$('#dockClose').addEventListener('click', () => {
  card.classList.remove('is-on');
  state.dismissed = state.dock;
  setTimeout(() => (card.hidden = true), 300);
});

// Edge indicators
const indicatorWrap = $('#indicators');
const indicated = landmarks.filter((l) => l.type !== 'project');
indicated.forEach((lm) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'indicator';
  el.style.setProperty('--c', lm.color);
  el.innerHTML = `<span class="ind-arrow"></span><span class="ind-name">${esc(lm.type === 'sector' ? lm.data.name : lm.name)}</span>`;
  el.addEventListener('click', () => engageAutopilot(lm));
  indicatorWrap.appendChild(el);
  lm.indEl = el;
});

// ---------------- Simulation ----------------
const fwd = new THREE.Vector3();
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const camTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
camera.position.set(8, 4.5, 59);
lookTarget.set(innerWidth > 900 ? -46 : 0, 3, -50);

function step(dt) {
  state.time += dt;
  const t = state.time;
  const flying = state.mode === 'flying' && !state.mapOpen;

  // ---- Input → turn / thrust
  let turn = 0, thrust = 0, reverse = 0, brake = false, boost = false;
  if (flying) {
    turn = (held('left') ? 1 : 0) - (held('right') ? 1 : 0);
    thrust = held('up') ? 1 : 0;
    reverse = held('down') ? 1 : 0;
    brake = held('brake');
    boost = held('boost') || boostHeld;
    if (pointer.active) {
      const ndc = new THREE.Vector2((pointer.x / innerWidth) * 2 - 1, -(pointer.y / innerHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      plane.constant = -ship.pos.y;
      if (raycaster.ray.intersectPlane(plane, tmp)) {
        tmp.sub(ship.pos);
        tmp.y = 0;
        const d = tmp.length();
        const desired = Math.atan2(-tmp.x, -tmp.z);
        const diff = wrapAngle(desired - ship.heading);
        turn = THREE.MathUtils.clamp(diff * 2.4, -1, 1);
        thrust = d > 6 ? THREE.MathUtils.clamp(d / 35, 0.35, 1) * (Math.abs(diff) > 1.8 ? 0.25 : 1) : 0;
      }
    }
    if (turn || thrust || reverse || brake) cancelAutopilot();
    if (state.autopilot) {
      const lm = state.autopilot;
      tmp.subVectors(lm.position, ship.pos);
      tmp.y = 0;
      const d = tmp.length();
      const stop = lm.radius + 24;
      const remain = d - stop;
      let desired = Math.atan2(-tmp.x, -tmp.z);
      // gentle obstacle avoidance
      for (const o of landmarks) {
        if (o === lm) continue;
        tmp2.subVectors(o.position, ship.pos);
        tmp2.y = 0;
        const od = tmp2.length();
        if (od < o.collide + 40 && od < d) {
          const oa = Math.atan2(-tmp2.x, -tmp2.z);
          const rel = wrapAngle(oa - ship.heading);
          if (Math.abs(rel) < 1.2) desired += (rel > 0 ? -1 : 1) * (1 - od / (o.collide + 40)) * 1.4;
        }
      }
      const diff = wrapAngle(desired - ship.heading);
      turn = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
      const speed = ship.vel.length();
      if (remain > 0) {
        thrust = THREE.MathUtils.clamp(remain / 90, 0.12, 1) * (Math.abs(diff) > 1.2 ? 0.2 : 1);
        boost = remain > 260 && Math.abs(diff) < 0.3;
        if (remain < 70 && speed > remain * 0.9 + 8) brake = true;
      } else {
        brake = true;
        if (speed < 6) {
          state.autopilot = null;
          $('#apChip').hidden = true;
        }
      }
    }
  }

  // ---- Physics
  ship.yawVel = THREE.MathUtils.lerp(ship.yawVel, turn * 2.1, 1 - Math.exp(-6 * dt));
  ship.heading += ship.yawVel * dt;
  fwd.set(-Math.sin(ship.heading), 0, -Math.cos(ship.heading));
  if (ship.ringBoost > 0) ship.ringBoost -= dt;
  const boosting = (boost && thrust > 0) || ship.ringBoost > 0;
  const accel = boosting ? 150 : 62;
  const maxSpeed = boosting ? 160 : 72;
  ship.throttle = THREE.MathUtils.lerp(ship.throttle, Math.max(thrust, ship.ringBoost > 0 ? 1 : 0), 1 - Math.exp(-8 * dt));
  ship.vel.addScaledVector(fwd, (ship.ringBoost > 0 ? 1 : thrust) * accel * dt);
  ship.vel.addScaledVector(fwd, -reverse * 38 * dt);
  // lateral grip
  const fwdSpeed = ship.vel.dot(fwd);
  tmp.copy(fwd).multiplyScalar(fwdSpeed);
  tmp2.subVectors(ship.vel, tmp).multiplyScalar(Math.exp(-2.4 * dt));
  ship.vel.copy(tmp).add(tmp2);
  ship.vel.multiplyScalar(Math.exp(-(brake ? 2.6 : 0.55) * dt));
  const sp = ship.vel.length();
  if (sp > maxSpeed) ship.vel.multiplyScalar(THREE.MathUtils.lerp(1, maxSpeed / sp, 1 - Math.exp(-3 * dt)));
  ship.pos.addScaledVector(ship.vel, dt);
  ship.pos.y = 0;

  // ---- Collisions
  for (const lm of landmarks) {
    tmp.subVectors(ship.pos, lm.position);
    tmp.y = 0;
    const d = tmp.length();
    const min = lm.collide + 2.5;
    if (d < min && d > 0.001) {
      tmp.divideScalar(d);
      ship.pos.addScaledVector(tmp, min - d);
      const into = ship.vel.dot(tmp);
      if (into < 0) {
        ship.vel.addScaledVector(tmp, -into * 1.5);
        if (-into > 10) bump(-into);
      }
    }
  }
  for (const a of asteroids.data) {
    tmp.subVectors(ship.pos, a.p);
    const d = tmp.length();
    const min = a.s * 1.05 + 1.8;
    if (d < min && d > 0.001) {
      tmp.divideScalar(d);
      tmp.y = 0;
      ship.pos.addScaledVector(tmp, min - d);
      const into = ship.vel.dot(tmp);
      if (into < 0) {
        ship.vel.addScaledVector(tmp, -into * 1.6);
        if (-into > 8) bump(-into);
      }
    }
  }
  tmp.subVectors(ship.pos, WORLD_CENTER);
  tmp.y = 0;
  const wd = tmp.length();
  if (wd > WORLD_RADIUS) {
    ship.vel.addScaledVector(tmp.normalize(), -(wd - WORLD_RADIUS) * 3 * dt);
    if (!state.edgeWarned) {
      state.edgeWarned = true;
      toast('Edge of the IBEX system. Turning you back.');
      setTimeout(() => (state.edgeWarned = false), 6000);
    }
  }

  // ---- Letters
  const hit = letters.update(dt, ship.pos, ship.vel);
  if (hit > 6) {
    ship.vel.multiplyScalar(0.92);
    if (t - (state.lastLetterHit || 0) > 0.25) {
      state.lastLetterHit = t;
      audio.thud(hit / 60);
      state.hits++;
    }
  }

  // ---- Boost rings
  for (const r of boostRings) {
    r.userData.chev.rotation.z += dt * 0.8;
    r.userData.cooldown -= dt;
    tmp.copy(ship.pos);
    r.worldToLocal(tmp);
    if (r.userData.cooldown <= 0 && Math.abs(tmp.z) < 2.5 && Math.hypot(tmp.x, tmp.y) < 9) {
      r.userData.cooldown = 2;
      ship.ringBoost = 2.4;
      audio.whoosh();
      toast('Boost!', 900);
    }
  }

  // ---- Ship visuals
  const speedN = Math.min(ship.vel.length() / 160, 1);
  ship.bank = THREE.MathUtils.lerp(ship.bank, ship.yawVel * 0.32, 1 - Math.exp(-5 * dt));
  ship.pitch = THREE.MathUtils.lerp(ship.pitch, -ship.throttle * 0.06 + reverse * 0.05, 1 - Math.exp(-4 * dt));
  shipModel.group.position.copy(ship.pos);
  shipModel.group.position.y = Math.sin(t * 1.7) * 0.3;
  shipModel.group.rotation.y = ship.heading;
  shipModel.inner.rotation.z = ship.bank;
  shipModel.inner.rotation.x = ship.pitch + Math.sin(t * 1.3) * 0.02;
  const fl = 0.25 + ship.throttle * 0.9 + (boosting ? 0.9 : 0);
  shipModel.flames.forEach((f, i) => {
    f.scale.set(1, fl * (0.9 + Math.sin(t * 40 + i) * 0.1), 1);
    f.material.opacity = 0.35 + ship.throttle * 0.5;
  });
  shipModel.engineGlow.scale.setScalar(1.5 + ship.throttle * 3 + (boosting ? 3 : 0));
  shipModel.engineGlow.material.opacity = 0.25 + ship.throttle * 0.5;
  shipModel.group.updateMatrixWorld();
  const n = Math.round((ship.throttle * 2 + (boosting ? 2 : 0)) * 1.2);
  for (const ep of shipModel.engineLocal) {
    for (let i = 0; i < n; i++) {
      tmp.copy(ep);
      tmp.x += (Math.random() - 0.5) * 0.3;
      tmp.y += (Math.random() - 0.5) * 0.3;
      shipModel.inner.localToWorld(tmp);
      tmp2.copy(fwd).multiplyScalar(-8 - Math.random() * 6).addScaledVector(ship.vel, 0.6);
      trail.spawn(tmp, tmp2, boosting ? 0.9 : 0.6);
    }
  }
  trail.update(dt);

  // ---- World animation
  for (const o of animated) {
    const u = o.userData;
    if (u.spin) u.spin.rotation.y += dt * 0.05;
    if (u.body?.userData.spin) u.body.userData.spin.rotation.y += dt * 0.03;
    if (u.body?.userData.pivot) u.body.userData.pivot.rotation.y += dt * 0.08;
    if (u.pivot) u.pivot.rotation.y += dt * 0.25;
    if (u.spinGroup) u.spinGroup.rotation.y += dt * 0.18;
    if (u.ringA) u.ringA.rotation.y += dt * 0.1;
    if (u.ringB) u.ringB.rotation.z += dt * 0.06;
    if (u.blink) u.blink.visible = Math.sin(t * 4) > 0;
    if (u.bob) { u.bob.position.y = Math.sin(t * 0.9) * 1.2; u.bob.rotation.y = Math.sin(t * 0.25) * 0.6; }
    if (u.pulse) u.pulse.scale.setScalar(1 + Math.sin(t * 2.4) * 0.12);
    if (u.orb) {
      u.halo.material.opacity = 0.4 + Math.sin(t * 2) * 0.25;
      u.rings.forEach((r, i) => {
        r.rotation.x = Math.PI / 2 + Math.sin(t * 0.6 + i) * 0.5;
        r.rotation.y = t * (0.3 + i * 0.15);
      });
    }
  }
  asteroids.update();

  // ---- Camera
  if (state.mode === 'intro') {
    const a = Math.sin(t * 0.15) * 0.25 + 0.3;
    const rad = innerWidth / innerHeight < 0.8 ? 60 : 20;
    camTarget.set(ship.pos.x + Math.sin(a) * rad, 4.5 + Math.sin(t * 0.2) * 1.2, ship.pos.z + Math.cos(a) * rad);
    camera.position.lerp(camTarget, 1 - Math.exp(-1.5 * dt));
    const wide = innerWidth > 900;
    tmp.set(wide ? -46 : 0, wide ? 3 : -12, -50);
    lookTarget.lerp(tmp, 1 - Math.exp(-2 * dt));
  } else {
    const dist = state.zoom + speedN * 8;
    const h = 5.5 + state.zoom * 0.28;
    camTarget.copy(ship.pos).addScaledVector(fwd, -dist);
    camTarget.y += h;
    camera.position.lerp(camTarget, 1 - Math.exp(-3.5 * dt));
    tmp.copy(ship.pos).addScaledVector(fwd, 12);
    tmp.y += 1.5;
    lookTarget.lerp(tmp, 1 - Math.exp(-7 * dt));
  }
  camera.lookAt(lookTarget);
  const fov = 60 + speedN * 14;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, fov, 1 - Math.exp(-3 * dt));
    camera.updateProjectionMatrix();
  }

  sky.position.copy(camera.position);
  stars.position.copy(camera.position);
  sun.position.copy(camera.position).add(SUN_OFFSET);
  stars.material.uniforms.uTime.value = t;
  dust.material.uniforms.uCam.value.copy(camera.position);

  // ---- Docking
  if (state.mode === 'flying') {
    let best = null, bestScore = Infinity;
    for (const lm of landmarks) {
      const d = lm.position.distanceTo(ship.pos);
      const lim = state.dock === lm ? lm.dockRadius * 1.2 : lm.dockRadius;
      if (d < lim && d / lm.dockRadius < bestScore) {
        bestScore = d / lm.dockRadius;
        best = lm;
      }
    }
    if (state.dismissed && best !== state.dismissed) state.dismissed = null;
    const target = best && best === state.dismissed ? null : best;
    if (target !== state.dock) setDock(target);
  }

  audio.update(ship.throttle, speedN, boosting ? 1 : 0);
}

function bump(force) {
  if (performance.now() - (state.lastBump || 0) < 250) return;
  state.lastBump = performance.now();
  audio.thud(force / 60);
  document.body.classList.remove('is-bump');
  void document.body.offsetWidth;
  document.body.classList.add('is-bump');
}

// ---------------- HUD ----------------
const speedEl = $('#speedVal');
const nearEl = $('#nearVal');
const speedBar = $('#speedBar');
let hudTick = 0;
const v3 = new THREE.Vector3();
function updateHUD() {
  const sp = ship.vel.length();
  speedEl.textContent = String(Math.round(sp * 10)).padStart(4, '0');
  speedBar.style.transform = `scaleX(${Math.min(sp / 160, 1)})`;
  document.body.classList.toggle('is-boost', ship.ringBoost > 0 || ((held('boost') || boostHeld) && ship.throttle > 0.3));
  if (++hudTick % 6 === 0) {
    let near = null, nd = Infinity;
    for (const lm of landmarks) {
      const d = lm.position.distanceTo(ship.pos);
      if (d < nd) {
        nd = d;
        near = lm;
      }
      lm.distEl.textContent = ` · ${fmtDist(d)}`;
      const far = lm.type === 'project' ? 520 : 1600;
      const o = d > far ? 0 : d > far * 0.6 ? 1 - (d - far * 0.6) / (far * 0.4) : 1;
      lm._o = o;
      lm._d = d;
      lm.labelEl.classList.toggle('is-docked', state.dock === lm);
    }
    declutterLabels();
    nearEl.textContent = near ? `${near.name} · ${fmtDist(nd)}` : '—';
    if (state.mapOpen) updateMapShip();
  }
  // edge indicators
  const W2 = innerWidth, H2 = innerHeight;
  const show = state.mode === 'flying' && !state.mapOpen;
  const placed = [];
  for (const lm of indicated) {
    const el = lm.indEl;
    v3.copy(lm.position);
    v3.y += lm.labelHeight * 0.4;
    v3.project(camera);
    const behind = v3.z > 1;
    let x = v3.x, y = v3.y;
    if (behind) {
      x = -x;
      y = -y;
    }
    const onScreen = !behind && Math.abs(x) < 0.94 && Math.abs(y) < 0.9;
    const near = lm.position.distanceTo(ship.pos) < lm.dockRadius * 1.3;
    if (!show || onScreen || near) {
      el.classList.remove('is-on');
      continue;
    }
    const mx = isTouch ? 0.8 : 0.9;
    const padTop = (isTouch ? 84 : 90) / H2 * 2, padBot = (isTouch ? 150 : 130) / H2 * 2;
    const myTop = 1 - padTop, myBot = 1 - padBot;
    const my = y >= 0 ? myTop : myBot;
    const m = Math.max(Math.abs(x) / mx, Math.abs(y) / Math.max(my, 0.2), 1e-4);
    x /= m;
    y /= m;
    const ang = Math.atan2(y, x);
    const px = ((x + 1) / 2) * W2, py = ((1 - y) / 2) * H2;
    const iw = (el._w ||= el.offsetWidth || 110);
    if (placed.some((q) => Math.abs(q.x - px) < (q.w + iw) / 2 + 6 && Math.abs(q.y - py) < 32)) {
      el.classList.remove('is-on');
      continue;
    }
    placed.push({ x: px, y: py, w: iw });
    el.style.transform = `translate(${((x + 1) / 2) * W2}px, ${((1 - y) / 2) * H2}px) translate(-50%, -50%)`;
    el.style.setProperty('--ang', `${-ang}rad`);
    el.classList.add('is-on');
  }
}

// ---------------- Label declutter ----------------
// Hides labels that would overlap a more important (docked or closer) one.
const _rects = [];
function declutterLabels() {
  const W2 = innerWidth, H2 = innerHeight;
  const items = landmarks.map((lm) => {
    v3.copy(lm.position);
    v3.y += lm.labelHeight;
    v3.project(camera);
    const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && lm._o > 0.05;
    return { lm, vis, x: ((v3.x + 1) / 2) * W2, y: ((1 - v3.y) / 2) * H2, pri: state.dock === lm ? -1 : lm._d };
  });
  items.sort((a, b) => a.pri - b.pri);
  _rects.length = 0;
  for (const it of items) {
    const el = it.lm.labelEl;
    let o = it.lm._o;
    if (it.vis) {
      const w = (el._w ||= el.offsetWidth || 150), h = (el._h ||= el.offsetHeight || 44);
      const r = { l: it.x - w / 2 - 4, r: it.x + w / 2 + 4, t: it.y - h / 2 - 3, b: it.y + h / 2 + 3 };
      if (_rects.some((q) => r.l < q.r && r.r > q.l && r.t < q.b && r.b > q.t)) o = 0;
      else _rects.push(r);
    }
    el.style.opacity = o.toFixed(2);
    el.style.pointerEvents = o < 0.2 ? 'none' : '';
  }
  // world subtitle yields to any label it would cover
  v3.set(0, -6.5, -55).project(camera);
  const sx = ((v3.x + 1) / 2) * W2, sy = ((1 - v3.y) / 2) * H2;
  const sw = (subtitle._w ||= subtitle.offsetWidth || 300), sh = (subtitle._h ||= subtitle.offsetHeight || 50);
  const hit = v3.z < 1 && _rects.some((q) => sx - sw / 2 < q.r && sx + sw / 2 > q.l && sy - sh / 2 < q.b && sy + sh / 2 > q.t);
  subtitle.style.opacity = hit ? '0' : '';
}
addEventListener('resize', () => { landmarks.forEach((lm) => (lm.labelEl._w = 0)); subtitle._w = 0; });

// ---------------- Debug ----------------
let dbgEl;
if (DEBUG) {
  dbgEl = document.createElement('pre');
  dbgEl.className = 'debug';
  document.body.appendChild(dbgEl);
}
let fpsAcc = 0, fpsN = 0, fps = 0;

// ---------------- Loop ----------------
function render() {
  composer.render();
  labelRenderer.render(scene, camera);
  updateHUD();
}
let last = performance.now();
let manualTime = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (manualTime) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  step(dt);
  render();
  if (DEBUG) {
    fpsAcc += dt;
    fpsN++;
    if (fpsAcc > 0.5) {
      fps = fpsN / fpsAcc;
      fpsAcc = 0;
      fpsN = 0;
      const i = renderer.info.render;
      dbgEl.textContent = `fps ${fps.toFixed(0)}  calls ${i.calls}  tris ${i.triangles}\npos ${ship.pos.x.toFixed(0)},${ship.pos.z.toFixed(0)}  v ${ship.vel.length().toFixed(1)}`;
    }
  }
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloom.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
});

// ---------------- Test hooks ----------------
window.advanceTime = (ms) => {
  manualTime = true;
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) step(1 / 60);
  render();
};
window.resumeTime = () => {
  manualTime = false;
  last = performance.now();
};
window.render_game_to_text = () =>
  JSON.stringify({
    mode: state.mode,
    ship: { x: +ship.pos.x.toFixed(1), z: +ship.pos.z.toFixed(1), heading: +ship.heading.toFixed(2), speed: +ship.vel.length().toFixed(1) },
    autopilot: state.autopilot?.id ?? null,
    dock: state.dock?.id ?? null,
    mapOpen: state.mapOpen,
    letterHits: state.hits,
  });
window.__ibex = {
  teleport(id) {
    const lm = landmarks.find((l) => l.id === id);
    if (!lm) return;
    tmp.subVectors(ship.pos, lm.position).setY(0).normalize();
    ship.pos.copy(lm.position).addScaledVector(tmp, lm.radius + 22);
    ship.vel.set(0, 0, 0);
    ship.heading = Math.atan2(-(lm.position.x - ship.pos.x), -(lm.position.z - ship.pos.z));
    camera.position.copy(ship.pos).add(new THREE.Vector3(0, 12, 0)).addScaledVector(new THREE.Vector3(-Math.sin(ship.heading), 0, -Math.cos(ship.heading)), -20);
  },
  autopilot(id) {
    engageAutopilot(landmarks.find((l) => l.id === id));
  },
};
$('#app').classList.add('is-ready');
