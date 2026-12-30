import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fbm3, rng } from './noise.js';

const C = (hex) => new THREE.Color(hex);
const glow = (hex, k = 2.5) => new THREE.Color(hex).multiplyScalar(k);

// ---------- Sky ----------
export function makeSky() {
  const geo = new THREE.SphereGeometry(3000, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }
      float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float n1 = fbm(d*2.0 + vec3(1.7,0.,3.1));
        float n2 = fbm(d*3.6 + vec3(-2.,5.,1.) + n1);
        float n3 = fbm(d*2.8 + vec3(4.,1.,-3.));
        float band = exp(-pow(d.y*2.4 + (n1-0.5)*1.4, 2.0)*1.6);
        vec3 col = vec3(0.004,0.003,0.016);
        col += vec3(0.10,0.045,0.22) * smoothstep(0.35,0.85,n1);
        col += vec3(0.26,0.05,0.16) * smoothstep(0.45,0.85,n2) * band;
        col += vec3(0.02,0.13,0.16) * smoothstep(0.5,0.85,n3) * (0.4+band);
        col += vec3(0.35,0.12,0.05) * pow(smoothstep(0.55,0.9,n2*n1*1.8), 2.0) * band;
        col *= 0.45 + 0.75*band;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

// ---------- Stars (far shell) ----------
export function makeStars(n, pr) {
  const r = rng(7);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const palette = [C('#ffffff'), C('#cfe0ff'), C('#ffe2c4'), C('#bfb2ff'), C('#a8fff0')];
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const R = 2400;
    pos.set([Math.cos(th) * s * R, u * R, Math.sin(th) * s * R], i * 3);
    const c = palette[(r() * palette.length) | 0];
    const b = 0.5 + r() * 0.8;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    size[i] = r() < 0.03 ? 5 + r() * 4 : 1.2 + r() * 2.2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uPR: { value: pr } },
    vertexShader: `attribute float aSize; attribute vec3 aColor; varying vec3 vC; uniform float uTime; uniform float uPR;
      void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
      float tw=0.7+0.3*sin(uTime*1.7+position.x*0.13+position.y*0.07); gl_PointSize=aSize*uPR*tw; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); a*=a; gl_FragColor=vec4(vC*a*1.4,a); }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  p.renderOrder = -9;
  return p;
}

// ---------- Space dust that wraps around the camera (sense of speed) ----------
export function makeDust(n, pr) {
  const r = rng(11);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([(r() - 0.5) * 240, (r() - 0.5) * 120, (r() - 0.5) * 240], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uCam: { value: new THREE.Vector3() }, uPR: { value: pr } },
    vertexShader: `uniform vec3 uCam; uniform float uPR; varying float vA;
      void main(){ vec3 box=vec3(240.,120.,240.); vec3 p = mod(position - uCam + box*0.5, box) - box*0.5 + uCam;
        vec4 mv = viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
        float dist = length(p-uCam); vA = smoothstep(115.,40.,dist) * smoothstep(2.,10.,dist);
        gl_PointSize = uPR * clamp(140./-mv.z, 1., 4.); }`,
    fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,d)*vA*0.7; gl_FragColor=vec4(vec3(0.75,0.8,1.0)*a,a); }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}

// ---------- Radial glow sprite texture ----------
let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
export function makeGlow(color, scale, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  s.scale.setScalar(scale);
  return s;
}

export function makeSun() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.6), fog: false })));
  g.add(makeGlow('#ffb070', 900, 0.9));
  g.add(makeGlow('#ff6a3d', 1800, 0.35));
  return g;
}

// ---------- Planet helpers ----------
function ramp(stops) {
  const cols = stops.map(([h, hex]) => [h, C(hex)]);
  const out = new THREE.Color();
  return (h) => {
    if (h <= cols[0][0]) return out.copy(cols[0][1]);
    for (let i = 1; i < cols.length; i++) {
      if (h <= cols[i][0]) {
        const t = (h - cols[i - 1][0]) / (cols[i][0] - cols[i - 1][0]);
        return out.copy(cols[i - 1][1]).lerp(cols[i][1], t);
      }
    }
    return out.copy(cols[cols.length - 1][1]);
  };
}

const planetMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0.04 });

export function makeRockyPlanet({ radius, detail = 5, seed = 1, stops, amp = 0.12, freq = 1.6, water = null }) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const hs = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let h = (fbm3(v.x * freq + 10, v.y * freq + 20, v.z * freq + 30, seed, 5) - 0.5) * 2.4;
    if (water && h < water) h = water;
    hs[i] = h;
    v.multiplyScalar(radius * (1 + h * amp));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const colors = new Float32Array(pos.count * 3);
  const col = ramp(stops);
  const r = rng(seed * 31);
  for (let f = 0; f < pos.count; f += 3) {
    const h = (hs[f] + hs[f + 1] + hs[f + 2]) / 3;
    const c = col(h).clone().multiplyScalar(0.9 + r() * 0.2);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, planetMat());
}

export function makeGasGiant({ radius, seed = 3, bands, ring }) {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(radius, 5);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cols = bands.map(C);
  const v = new THREE.Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) v.add(new THREE.Vector3().fromBufferAttribute(pos, f + k));
    v.normalize();
    const turb = fbm3(v.x * 3, v.y * 3, v.z * 3, seed, 4) - 0.5;
    let t = (v.y * 0.5 + 0.5) * cols.length * 1.6 + turb * 2.2;
    const i0 = ((Math.floor(t) % cols.length) + cols.length) % cols.length;
    const i1 = (i0 + 1) % cols.length;
    const c = cols[i0].clone().lerp(cols[i1], t - Math.floor(t));
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, planetMat());
  g.add(body);
  if (ring) {
    const rg = new THREE.RingGeometry(radius * ring.inner, radius * ring.outer, 128, 6);
    const rp = rg.attributes.position;
    const rc = new Float32Array(rp.count * 3);
    const rcols = ring.colors.map(C);
    for (let i = 0; i < rp.count; i++) {
      const d = Math.hypot(rp.getX(i), rp.getY(i)) / radius;
      const t = (d - ring.inner) / (ring.outer - ring.inner);
      const stripe = 0.55 + 0.45 * Math.sin(t * 40 + Math.sin(t * 13) * 2);
      const c = rcols[0].clone().lerp(rcols[1], t).multiplyScalar(stripe);
      rc.set([c.r, c.g, c.b], i * 3);
    }
    rg.setAttribute('color', new THREE.BufferAttribute(rc, 3));
    const rm = new THREE.Mesh(
      rg,
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.85, roughness: 1, metalness: 0 }),
    );
    rm.rotation.x = -Math.PI / 2 + (ring.tilt || 0.35);
    g.add(rm);
  }
  g.userData.spin = body;
  return g;
}

function addAtmosphere(group, radius, color, k = 1.55) {
  const s = makeGlow(color, radius * 2 * k, 0.35);
  group.add(s);
  return s;
}

// ---------- Sector planets ----------
export function makeSectorPlanet(id, color) {
  const g = new THREE.Group();
  let body;
  if (id === 'games') {
    body = makeGasGiant({
      radius: 42, seed: 5,
      bands: ['#ff7a45', '#ffb36b', '#c2412a', '#ffd9a0', '#8f2d2a', '#ff9a5a'],
      ring: { inner: 1.45, outer: 2.35, colors: ['#ffd6a8', '#7a3c58'], tilt: 0.42 },
    });
  } else if (id === 'apps') {
    body = new THREE.Group();
    const p = makeRockyPlanet({
      radius: 40, detail: 6, seed: 9, amp: 0.09, water: -0.05,
      stops: [[-0.05, '#0e5d73'], [0.0, '#e9dcae'], [0.12, '#2fb48f'], [0.35, '#1f7d68'], [0.55, '#e8f4f0']],
    });
    body.add(p);
    body.userData.spin = p;
    const moon = makeRockyPlanet({ radius: 7, detail: 3, seed: 2, amp: 0.15, stops: [[-0.5, '#56607a'], [0.5, '#cfd6e6']] });
    const pivot = new THREE.Group();
    moon.position.set(70, 8, 0);
    pivot.add(moon);
    body.add(pivot);
    body.userData.pivot = pivot;
  } else {
    body = new THREE.Group();
    const p = makeRockyPlanet({
      radius: 40, detail: 5, seed: 21, amp: 0.16, freq: 2.2,
      stops: [[-0.5, '#2a1f55'], [-0.1, '#5b44b8'], [0.2, '#9b7bff'], [0.45, '#d9cdff']],
    });
    body.add(p);
    body.userData.spin = p;
    // orbiting debris ring
    const deb = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1.4, 0), new THREE.MeshStandardMaterial({ color: '#b9a8ff', flatShading: true, roughness: 0.6, metalness: 0.4 }), 220);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    const r = rng(99);
    for (let i = 0; i < 220; i++) {
      const a = r() * Math.PI * 2, d = 62 + r() * 20;
      e.set(r() * 6, r() * 6, r() * 6);
      q.setFromEuler(e);
      s.setScalar(0.4 + r() * 1.3);
      m.compose(new THREE.Vector3(Math.cos(a) * d, (r() - 0.5) * 3, Math.sin(a) * d), q, s);
      deb.setMatrixAt(i, m);
    }
    const pivot = new THREE.Group();
    pivot.add(deb);
    pivot.rotation.x = 0.25;
    body.add(pivot);
    body.userData.pivot = pivot;
  }
  g.add(body);
  addAtmosphere(g, 42, color, 1.5);
  g.userData.body = body;
  return g;
}

// ---------- Project models ----------
export function makeProjectModel(type, color, seed = 1) {
  const g = new THREE.Group();
  let radius = 12;
  if (type === 'rocky') {
    const p = makeRockyPlanet({
      radius: 12, detail: 4, seed: 40 + seed, amp: 0.18, freq: 2.0,
      stops: [[-0.5, '#3a0f17'], [-0.1, '#8c2a22'], [0.15, '#e0582f'], [0.4, '#ffc07a']],
    });
    g.add(p);
    g.userData.spin = p;
    const moon = makeRockyPlanet({ radius: 2.6, detail: 2, seed: 3, amp: 0.2, stops: [[-0.5, '#444'], [0.5, '#bbb']] });
    const pivot = new THREE.Group();
    moon.position.set(22, 3, 0);
    pivot.add(moon);
    g.add(pivot);
    g.userData.pivot = pivot;
    addAtmosphere(g, 12, '#ff5a3a', 1.6);
  } else if (type === 'jungle') {
    const p = makeRockyPlanet({
      radius: 13, detail: 4, seed: 70 + seed, amp: 0.14, freq: 2.4, water: -0.1,
      stops: [[-0.1, '#155a6b'], [-0.02, '#c9b77a'], [0.08, '#4f9a3a'], [0.3, '#2c6b2c'], [0.5, '#6e5a3c']],
    });
    g.add(p);
    g.userData.spin = p;
    // floating vine ring of leafy blobs
    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#7fd65a', flatShading: true, roughness: 0.8 }), 40);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      m.makeTranslation(Math.cos(a) * 19, Math.sin(a * 3) * 1.5, Math.sin(a) * 19);
      m.scale(new THREE.Vector3(1, 1, 1).multiplyScalar(0.6 + ((i * 7) % 5) * 0.15));
      leaves.setMatrixAt(i, m);
    }
    const pivot = new THREE.Group();
    pivot.add(leaves);
    pivot.rotation.z = 0.3;
    g.add(pivot);
    g.userData.pivot = pivot;
    addAtmosphere(g, 13, '#7fe0a0', 1.6);
    radius = 13;
  } else if (type === 'road') {
    // rusty desert world with a highway around it and one stubborn car
    radius = 14;
    const p = makeRockyPlanet({
      radius: 12, detail: 4, seed: 90 + seed, amp: 0.12, freq: 2.2,
      stops: [[-0.5, '#4a2418'], [-0.1, '#9a4a26'], [0.15, '#c9853f'], [0.4, '#e8cf9a']],
    });
    g.add(p);
    g.userData.spin = p;
    const R = 14.2;
    const track = new THREE.Group();
    track.rotation.set(0.42, 0, 0.18);
    const asphalt = new THREE.MeshStandardMaterial({ color: '#3b3840', roughness: 0.9, side: THREE.DoubleSide });
    track.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 5, 72, 1, true), asphalt));
    const edge = new THREE.MeshStandardMaterial({ color: '#e3d8bd', roughness: 0.8 });
    for (const s of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.TorusGeometry(R, 0.14, 4, 72), edge);
      line.rotation.x = Math.PI / 2;
      line.position.y = s * 2.4;
      track.add(line);
    }
    const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.3, 1.5), new THREE.MeshBasicMaterial({ color: glow('#ffc75a', 1.5) }), 26);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      m.makeRotationY(a);
      m.setPosition(Math.cos(a) * (R + 0.05), 0, -Math.sin(a) * (R + 0.05));
      dashes.setMatrixAt(i, m);
    }
    track.add(dashes);
    // Car parts: +x is up (away from the planet), -z is forward
    const paint = new THREE.MeshStandardMaterial({ color: '#b5402a', roughness: 0.6, metalness: 0.3, flatShading: true });
    const patch = new THREE.MeshStandardMaterial({ color: '#4f9a93', roughness: 0.7, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#17151c', roughness: 0.7, flatShading: true });
    const car = new THREE.Group();
    const part = (geo, mat, x, y, z) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      car.add(o);
      return o;
    };
    part(new THREE.BoxGeometry(1.1, 2.6, 5.6), paint, 1.2, 0, 0);
    part(new THREE.BoxGeometry(1.1, 2.2, 2.6), dark, 2.2, 0, 0.5);
    part(new THREE.BoxGeometry(0.25, 2.3, 2.7), paint, 2.85, 0, 0.5);
    part(new THREE.BoxGeometry(0.2, 2.3, 1.5), patch, 1.8, 0, -1.9);
    part(new THREE.BoxGeometry(0.8, 1.5, 1.6), patch, 3.35, 0, 0.6);
    for (const y of [-1.35, 1.35]) {
      for (const z of [-1.8, 1.8]) part(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 10), dark, 0.75, y, z);
      part(new THREE.BoxGeometry(0.4, 0.5, 0.15), new THREE.MeshBasicMaterial({ color: glow('#ffe9b0', 3) }), 1.3, y * 0.65, -2.85);
      part(new THREE.BoxGeometry(0.35, 0.5, 0.15), new THREE.MeshBasicMaterial({ color: glow('#ff3a2a', 2.5) }), 1.3, y * 0.65, 2.85);
    }
    car.position.x = R;
    const lap = new THREE.Group();
    lap.add(car);
    track.add(lap);
    g.add(track);
    g.userData.spinGroup = lap;
    addAtmosphere(g, 12, '#e8a04a', 1.4);
  } else if (type === 'station') {
    radius = 14;
    const hull = new THREE.MeshStandardMaterial({ color: '#dfe7ea', roughness: 0.45, metalness: 0.5, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#283246', roughness: 0.6, metalness: 0.6, flatShading: true });
    const lit = new THREE.MeshBasicMaterial({ color: glow(color, 2.2) });
    const spin = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(13, 1.8, 8, 36), hull);
    torus.rotation.x = Math.PI / 2;
    spin.add(torus);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 26), dark);
      sp.rotation.y = (i * Math.PI) / 4;
      spin.add(sp);
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.4), lit);
      w.position.set(Math.cos(a) * 14.85, 0, Math.sin(a) * 14.85);
      w.lookAt(0, 0, 0);
      spin.add(w);
    }
    g.add(spin);
    g.userData.spinGroup = spin;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 10, 8), hull);
    g.add(core);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 1, 8), lit);
    g.add(band);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 9, 5), dark);
    ant.position.y = 9;
    g.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshBasicMaterial({ color: glow('#ff7a45', 4) }));
    tip.position.y = 13.6;
    g.add(tip);
    g.userData.blink = tip;
    g.add(makeGlow(color, 46, 0.25));
  } else if (type === 'network') {
    radius = 14;
    const hull = new THREE.MeshStandardMaterial({ color: '#e4ddf7', roughness: 0.4, metalness: 0.5, flatShading: true });
    const panel = new THREE.MeshStandardMaterial({ color: '#2b2f8a', emissive: '#2a3cff', emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.8 });
    const nodeMat = new THREE.MeshBasicMaterial({ color: glow(color, 3) });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 1), nodeMat);
    g.add(core);
    g.userData.pulse = core;
    const spin = new THREE.Group();
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const sat = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 3.2), hull);
      sat.add(body);
      for (const s of [-1, 1]) {
        const pnl = new THREE.Mesh(new THREE.BoxGeometry(6, 0.15, 2.4), panel);
        pnl.position.x = s * 4.4;
        sat.add(pnl);
      }
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 3), hull);
      dish.rotation.x = Math.PI / 2;
      dish.position.z = -2.4;
      sat.add(dish);
      const p = new THREE.Vector3(Math.cos(a) * 14, (i % 2 ? 3 : -3), Math.sin(a) * 14);
      sat.position.copy(p);
      sat.lookAt(0, 0, 0);
      spin.add(sat);
      pts.push(p);
    }
    const lp = [];
    for (let i = 0; i < pts.length; i++) {
      lp.push(0, 0, 0, pts[i].x, pts[i].y, pts[i].z);
      const n = pts[(i + 1) % pts.length];
      lp.push(pts[i].x, pts[i].y, pts[i].z, n.x, n.y, n.z);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    spin.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: glow(color, 2), transparent: true, opacity: 0.8 })));
    g.add(spin);
    g.userData.spinGroup = spin;
    g.add(makeGlow(color, 40, 0.35));
  } else if (type === 'glasses') {
    // giant floating pair of smart glasses with a HUD lens glow
    radius = 15;
    const frame = new THREE.MeshStandardMaterial({ color: '#1c1f2e', roughness: 0.35, metalness: 0.7, flatShading: true });
    const lensMat = new THREE.MeshBasicMaterial({ color: glow(color, 1.6), transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const hudMat = new THREE.MeshBasicMaterial({ color: glow(color, 3) });
    const rig = new THREE.Group();
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(5, 0.9, 8, 28), frame);
      rim.scale.set(1.15, 0.85, 1);
      rim.position.x = s * 6.6;
      rig.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(5, 28), lensMat);
      lens.scale.set(1.15, 0.85, 1);
      lens.position.x = s * 6.6;
      rig.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 14), frame);
      arm.position.set(s * 12.2, 1, -7);
      rig.add(arm);
      const cam = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), hudMat);
      cam.position.set(s * 11.6, 2.2, 0.6);
      rig.add(cam);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 0.9), frame);
    bridge.position.y = 1.4;
    rig.add(bridge);
    // HUD lines on the right lens (a quote being drafted)
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(i === 3 ? 2.4 : 4.2 - i * 0.6, 0.35), hudMat);
      bar.position.set(6.2 - (i === 3 ? 0.9 : 0), 1.6 - i * 1.1, 0.15);
      rig.add(bar);
    }
    g.add(rig);
    g.userData.bob = rig;
    // orbiting signal rings to the off-device AI
    const signal = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(18 + i * 3, 0.12, 4, 64), new THREE.MeshBasicMaterial({ color: glow(color, 1.4), transparent: true, opacity: 0.5 - i * 0.12 }));
      ring.rotation.x = Math.PI / 2 + i * 0.25;
      signal.add(ring);
    }
    g.add(signal);
    g.userData.spinGroup = signal;
    g.add(makeGlow(color, 44, 0.3));
  } else {
    // hangar — classified
    radius = 10;
    const body = new THREE.Mesh(
      new THREE.DodecahedronGeometry(8, 0),
      new THREE.MeshStandardMaterial({ color: '#2a2742', roughness: 0.35, metalness: 0.75, flatShading: true }),
    );
    g.add(body);
    g.userData.spin = body;
    const band = new THREE.Mesh(new THREE.TorusGeometry(9, 0.35, 6, 48), new THREE.MeshBasicMaterial({ color: glow(color, 2.4) }));
    band.rotation.x = Math.PI / 2;
    g.add(band);
    const cage = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(12.5, 1)),
      new THREE.LineBasicMaterial({ color: glow(color, 1.2), transparent: true, opacity: 0.35 }),
    );
    g.add(cage);
    g.userData.spinGroup = cage;
    g.add(makeGlow(color, 30, 0.2));
  }
  g.userData.radius = radius;
  return g;
}

// ---------- IBEX hub station ----------
export function makeHub() {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: '#efe9de', roughness: 0.4, metalness: 0.45, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: '#1d1b33', roughness: 0.5, metalness: 0.7, flatShading: true });
  const coral = new THREE.MeshBasicMaterial({ color: glow('#ff7a45', 2.6) });
  const teal = new THREE.MeshBasicMaterial({ color: glow('#43e6c8', 2.2) });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(9, 1), hull);
  core.scale.set(1, 1.5, 1);
  g.add(core);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.7, 6, 32), coral);
  belt.rotation.x = Math.PI / 2;
  g.add(belt);

  const ringA = new THREE.Group();
  const tA = new THREE.Mesh(new THREE.TorusGeometry(24, 1.6, 8, 64), hull);
  tA.rotation.x = Math.PI / 2;
  ringA.add(tA);
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 48), dark);
    sp.rotation.y = (i * Math.PI) / 6;
    ringA.add(sp);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const w = new THREE.Mesh(new THREE.BoxGeometry(1, 0.45, 0.3), i % 6 === 0 ? coral : teal);
    w.position.set(Math.cos(a) * 25.7, 0, Math.sin(a) * 25.7);
    w.lookAt(0, 0, 0);
    ringA.add(w);
  }
  g.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(32, 0.5, 6, 80), new THREE.MeshBasicMaterial({ color: glow('#ffc75a', 1.6), transparent: true, opacity: 0.8 }));
  ringB.rotation.x = Math.PI / 2 + 0.25;
  g.add(ringB);

  for (const s of [-1, 1]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(2.2, 16, 6), dark);
    sp.position.y = s * 20;
    if (s < 0) sp.rotation.x = Math.PI;
    g.add(sp);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), coral);
    tip.position.y = s * 28.5;
    g.add(tip);
  }
  g.add(makeGlow('#ff9a60', 80, 0.35));
  g.userData = { ringA, ringB, radius: 26 };
  return g;
}

// ---------- Comms beacon ----------
export function makeBeacon(color) {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: '#d8d3e8', roughness: 0.45, metalness: 0.55, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 3, 6), hull);
  base.position.y = -8;
  g.add(base);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 26, 6), hull);
  mast.position.y = 5;
  g.add(mast);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), new THREE.MeshBasicMaterial({ color: glow(color, 3) }));
  orb.position.y = 19;
  g.add(orb);
  const halo = makeGlow(color, 30, 0.6);
  halo.position.y = 19;
  g.add(halo);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(5 + i * 3, 0.25, 6, 48), new THREE.MeshBasicMaterial({ color: glow(color, 1.6), transparent: true, opacity: 0.7 }));
    r.position.y = 19;
    rings.push(r);
    g.add(r);
  }
  g.userData = { orb, halo, rings, radius: 11 };
  return g;
}

// ---------- Ship ----------
export function makeShip() {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const hull = new THREE.MeshStandardMaterial({ color: '#ece6da', roughness: 0.42, metalness: 0.3, flatShading: true });
  const hullDS = hull.clone();
  hullDS.side = THREE.DoubleSide;
  const accent = new THREE.MeshStandardMaterial({ color: '#ff7a45', roughness: 0.5, metalness: 0.2, flatShading: true, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2740', roughness: 0.6, metalness: 0.5, flatShading: true });
  const glass = new THREE.MeshStandardMaterial({ color: '#5ef2ff', emissive: '#1aa7c0', emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.3 });

  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.95, 4.2, 6), hull);
  fus.rotation.x = -Math.PI / 2;
  inner.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 6), accent);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.8;
  inner.add(nose);
  const cock = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  cock.scale.set(0.9, 0.8, 1.9);
  cock.position.set(0, 0.42, -0.6);
  inner.add(cock);

  const shape = new THREE.Shape();
  shape.moveTo(0.4, -0.6);
  shape.lineTo(3.4, 1.3);
  shape.lineTo(3.4, 2.05);
  shape.lineTo(0.4, 1.7);
  shape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, 0.07, 0);
  for (const s of [1, -1]) {
    const w = new THREE.Mesh(wingGeo, hullDS);
    w.scale.x = s;
    w.position.y = -0.1;
    inner.add(w);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 1.1), accent);
    tip.position.set(s * 3.45, -0.05, 1.6);
    inner.add(tip);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: s > 0 ? glow('#43e6c8', 4) : glow('#ff7a45', 4) }));
    light.position.set(s * 3.45, 0.15, 1.05);
    inner.add(light);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.3), accent);
  fin.position.set(0, 0.75, 1.4);
  fin.rotation.x = -0.35;
  inner.add(fin);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 2.6), accent);
  stripe.position.set(0, 0.62, 0.6);
  stripe.rotation.x = 0.17;
  inner.add(stripe);

  const flames = [];
  const engineLocal = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.6, 8), dark);
    e.rotation.x = -Math.PI / 2;
    e.position.set(s * 0.8, -0.05, 1.6);
    inner.add(e);
    const disk = new THREE.Mesh(new THREE.CircleGeometry(0.27, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.7, 0.7) }));
    disk.position.set(s * 0.8, -0.05, 2.41);
    inner.add(disk);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 1.8, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, 0.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.geometry.translate(0, -0.9, 0);
    flame.position.set(s * 0.8, -0.05, 2.45);
    inner.add(flame);
    flames.push(flame);
    engineLocal.push(new THREE.Vector3(s * 0.8, -0.05, 2.6));
  }
  const engineGlow = makeGlow('#ff8a4a', 4, 0.8);
  engineGlow.position.set(0, 0, 2.7);
  inner.add(engineGlow);
  return { group, inner, flames, engineLocal, engineGlow };
}

// ---------- Engine trail ----------
export function makeTrail(max, pr) {
  const pos = new Float32Array(max * 3), life = new Float32Array(max);
  const vel = new Float32Array(max * 3), ttl = new Float32Array(max), age = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uPR: { value: pr } },
    vertexShader: `attribute float aLife; uniform float uPR; varying float vL;
      void main(){ vL=aLife; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize = aLife <= 0. ? 0. : (2.0+9.0*aLife)*uPR*(30.0/max(-mv.z,1.0)); }`,
    fragmentShader: `varying float vL; void main(){ if(vL<=0.) discard; float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d)*vL;
      vec3 c=mix(vec3(0.45,0.3,1.0), vec3(1.0,0.55,0.25), vL); gl_FragColor=vec4(c*a*1.6,a); }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  let head = 0;
  return {
    points,
    spawn(p, v, t = 0.7) {
      const i = head;
      head = (head + 1) % max;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      vel[i * 3] = v.x; vel[i * 3 + 1] = v.y; vel[i * 3 + 2] = v.z;
      ttl[i] = t; age[i] = 0; life[i] = 1;
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        life[i] = Math.max(0, 1 - age[i] / ttl[i]);
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.aLife.needsUpdate = true;
    },
  };
}

// ---------- Voxel IBEX letters ----------
const GLYPHS = {
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
};
export function makeLetters(word = 'IBEX', origin = new THREE.Vector3(0, 0, -60)) {
  const cell = 2.3;
  const cubes = [];
  const cols = word.length * 5 + (word.length - 1) * 2;
  const x0 = -((cols - 1) * cell) / 2;
  const top = 10.5;
  [...word].forEach((ch, li) => {
    GLYPHS[ch].forEach((row, r) => {
      [...row].forEach((c, k) => {
        if (c !== '#') return;
        const home = new THREE.Vector3(x0 + (li * 7 + k) * cell, top - r * cell, 0).add(origin);
        cubes.push({ home, p: home.clone(), v: new THREE.Vector3(), q: new THREE.Quaternion(), av: new THREE.Vector3(), free: 0, li });
      });
    });
  });
  const mesh = new THREE.InstancedMesh(
    new RoundedBoxGeometry(2.1, 2.1, 2.1, 2, 0.25),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.15, emissive: '#ff5a2a', emissiveIntensity: 0.12 }),
    cubes.length,
  );
  const palette = [C('#ff7a45'), C('#ffc75a'), C('#43e6c8'), C('#9b7bff')];
  const tmp = new THREE.Color();
  cubes.forEach((c, i) => {
    tmp.copy(palette[c.li % 4]).multiplyScalar(0.85 + Math.random() * 0.25);
    mesh.setColorAt(i, tmp);
  });
  const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), dq = new THREE.Quaternion(), ident = new THREE.Quaternion(), tmpV = new THREE.Vector3();
  function write() {
    cubes.forEach((c, i) => mesh.setMatrixAt(i, m.compose(c.p, c.q, one)));
    mesh.instanceMatrix.needsUpdate = true;
  }
  write();
  return {
    mesh,
    cubes,
    update(dt, shipPos, shipVel) {
      let hit = 0;
      const sp = shipVel.length();
      for (const c of cubes) {
        const d = c.p.distanceTo(shipPos);
        if (d < 2.9) {
          tmpV.subVectors(c.p, shipPos).normalize();
          const imp = sp * 0.55 + 7;
          c.v.addScaledVector(tmpV, imp).addScaledVector(shipVel, 0.35);
          c.av.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(imp * 0.5);
          c.free = 4 + Math.random() * 1.5;
          hit = Math.max(hit, sp);
        }
        if (c.free > 0) {
          c.free -= dt;
          c.v.multiplyScalar(Math.exp(-0.9 * dt));
          c.av.multiplyScalar(Math.exp(-0.6 * dt));
        } else {
          tmpV.subVectors(c.home, c.p);
          c.v.addScaledVector(tmpV, 7 * dt).multiplyScalar(Math.exp(-3.2 * dt));
          c.av.multiplyScalar(Math.exp(-4 * dt));
          c.q.slerp(ident, 1 - Math.exp(-3 * dt));
        }
        c.p.addScaledVector(c.v, dt);
        const al = c.av.length();
        if (al > 1e-4) {
          dq.setFromAxisAngle(tmpV.copy(c.av).divideScalar(al), al * dt);
          c.q.premultiply(dq);
        }
      }
      write();
      return hit;
    },
  };
}

// ---------- Boost ring ----------
export function makeBoostRing(color = '#43e6c8') {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.55, 8, 56), new THREE.MeshBasicMaterial({ color: glow(color, 2.6) }));
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.15, 6, 56), new THREE.MeshBasicMaterial({ color: glow(color, 1.5), transparent: true, opacity: 0.6 }));
  g.add(inner);
  const disk = new THREE.Mesh(
    new THREE.CircleGeometry(8.6, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  g.add(disk);
  const chev = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 0.2), new THREE.MeshBasicMaterial({ color: glow(color, 2) }));
    const a = (i / 6) * Math.PI * 2;
    c.position.set(Math.cos(a) * 10.6, Math.sin(a) * 10.6, 0);
    c.rotation.z = a + Math.PI / 2;
    chev.add(c);
  }
  g.add(chev);
  g.userData = { chev, disk, cooldown: 0 };
  return g;
}

// ---------- Asteroids ----------
export function makeAsteroids(list) {
  const geo = new THREE.DodecahedronGeometry(1, 1);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 1.7 + 5, v.y * 1.7, v.z * 1.7, 4, 3);
    v.multiplyScalar(0.75 + n * 0.55);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1, metalness: 0.05 }), list.length);
  const cols = [C('#6d6680'), C('#5a5470'), C('#857a8f'), C('#4b4560'), C('#7a6a62')];
  const r = rng(5);
  const data = list.map((a, i) => {
    mesh.setColorAt(i, cols[(r() * cols.length) | 0]);
    return {
      p: a.p, s: a.s,
      scale: new THREE.Vector3(a.s * (0.8 + r() * 0.5), a.s * (0.7 + r() * 0.4), a.s * (0.8 + r() * 0.5)),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
      spin: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), (r() - 0.5) * 0.02),
    };
  });
  const m = new THREE.Matrix4();
  return {
    mesh,
    data,
    update() {
      for (let i = 0; i < data.length; i++) {
        const d = data[i];
        d.q.multiply(d.spin);
        mesh.setMatrixAt(i, m.compose(d.p, d.q, d.scale));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
