// Procedural architectural finishes for the Truman building (the source GLB has no textures).
// Every surface gets texture coordinates in real metres, so finishes keep their true size:
//  - floors (faces pointing up): warm travertine tiles, 1.2 m, glossy with matte grout
//  - ceilings (faces pointing down): plaster with warm recessed downlights on a 2.4 m grid
//  - walls and slab edges (vertical faces): curtain-wall glass with bronze mullions (1.5 m) and transoms
let TEX = null;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function noise(ctx, w, h, amount, rand, alpha = .06) {
  for (let i = 0; i < amount; i++) { const v = rand() > .5 ? 255 : 0; ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`; ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2); }
}

function stone(T) {
  const S = 1024, tiles = 2, step = S / tiles, rand = rng(7);
  const [c, x] = canvas(S, S), [r, rx] = canvas(S, S);
  rx.fillStyle = '#6a6a6a'; rx.fillRect(0, 0, S, S);
  for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
    const l = 80 + rand() * 4, hue = 32 + rand() * 6;
    x.fillStyle = `hsl(${hue},16%,${l}%)`; x.fillRect(i * step, j * step, step, step);
    // soft clouding and travertine veins
    for (let k = 0; k < 26; k++) { const gx = i * step + rand() * step, gy = j * step + rand() * step, gr = 20 + rand() * 90; const g = x.createRadialGradient(gx, gy, 0, gx, gy, gr); g.addColorStop(0, `hsla(${hue},30%,${l - 6 - rand() * 6}%,.22)`); g.addColorStop(1, 'hsla(0,0%,0%,0)'); x.fillStyle = g; x.fillRect(gx - gr, gy - gr, gr * 2, gr * 2); }
    x.strokeStyle = `hsla(${hue},25%,${l - 14}%,.28)`; x.lineWidth = 1.2;
    for (let k = 0; k < 7; k++) { x.beginPath(); let px = i * step, py = j * step + rand() * step; x.moveTo(px, py); while (px < (i + 1) * step) { px += 18 + rand() * 30; py += (rand() - .5) * 14; x.lineTo(px, py); } x.stroke(); }
    rx.fillStyle = `rgb(${34 + rand() * 18|0},${34 + rand() * 18|0},${34 + rand() * 18|0})`; rx.fillRect(i * step + 3, j * step + 3, step - 6, step - 6);
  }
  noise(x, S, S, 26000, rand);
  x.fillStyle = '#c9bfb2'; rx.fillStyle = '#b0b0b0';
  for (let i = 0; i <= tiles; i++) { x.fillRect(i * step - 2, 0, 4, S); x.fillRect(0, i * step - 2, S, 4); rx.fillRect(i * step - 3, 0, 6, S); rx.fillRect(0, i * step - 3, S, 6); }
  return [c, r];
}

function plaster() {
  const S = 512, rand = rng(11), [c, x] = canvas(S, S), [e, ex] = canvas(S, S);
  x.fillStyle = '#fbf7f1'; x.fillRect(0, 0, S, S); noise(x, S, S, 9000, rand, .05);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  const light = (cx, cy) => {
    const g = ex.createRadialGradient(cx, cy, 0, cx, cy, 60); g.addColorStop(0, 'rgba(255,214,150,.75)'); g.addColorStop(1, 'rgba(255,190,120,0)'); ex.fillStyle = g; ex.fillRect(cx - 60, cy - 60, 120, 120);
    ex.fillStyle = '#fff4dc'; ex.beginPath(); ex.arc(cx, cy, 11, 0, 7); ex.fill();
    x.fillStyle = '#cfc6ba'; x.beginPath(); x.arc(cx, cy, 14, 0, 7); x.fill(); x.fillStyle = '#fffaf0'; x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fill();
  };
  light(S / 2, S / 2);
  return [c, e];
}

// One tile = 1.5 m wide x 5 m tall: a mullion at each side, a transom at the slab line and one at 1.1 m (spandrel band).
function curtainWall() {
  const W = 300, H = 1000, [c, x] = canvas(W, H), [a, ax] = canvas(W, H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#7189a8'); g.addColorStop(.55, '#aab9cd'); g.addColorStop(1, '#6d82a0');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  ax.fillStyle = '#141414'; ax.fillRect(0, 0, W, H);
  const frame = '#8f9498', m = 7;
  // spandrel (slab edge band) near the bottom of each floor
  x.fillStyle = '#f4f0ea'; x.fillRect(0, H - 150, W, 110); x.fillStyle = '#ffd9a0'; x.fillRect(0, H - 52, W, 8); ax.fillStyle = '#f0f0f0'; ax.fillRect(0, H - 150, W, 110);
  x.fillStyle = frame; ax.fillStyle = '#ffffff';
  for (const [rx, ry, rw, rh] of [[0, 0, m, H], [W - m, 0, m, H], [0, 0, W, m], [0, H - m, W, m], [0, H - 150, W, m], [0, H - 40, W, m]]) { x.fillRect(rx, ry, rw, rh); ax.fillRect(rx, ry, rw, rh); }
  return [c, a];
}

function tex(T, cnv, repeatX, repeatY, srgb = true) {
  const t = new T.CanvasTexture(cnv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeatX, repeatY); t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace; return t;
}
function textures(T) {
  if (TEX) return TEX;
  const [sc, sr] = stone(T), [pc, pe] = plaster(), [gc, ga] = curtainWall();
  TEX = {
    floor: tex(T, sc, 1 / 2.4, 1 / 2.4), floorRough: tex(T, sr, 1 / 2.4, 1 / 2.4, false),
    ceil: tex(T, pc, 1 / 2.4, 1 / 2.4), ceilGlow: tex(T, pe, 1 / 2.4, 1 / 2.4),
    glass: tex(T, gc, 1 / 1.5, 1 / 5), glassAlpha: tex(T, ga, 1 / 1.5, 1 / 5, false),
  };
  return TEX;
}

export function buildingMaterials(T) {
  const t = textures(T);
  const glass = new T.MeshPhysicalMaterial({ color: 0xffffff, map: t.glass, alphaMap: t.glassAlpha, metalness: .08, roughness: .02, envMapIntensity: 1.25, clearcoat: 1, clearcoatRoughness: .03, transparent: true, depthWrite: false, side: T.DoubleSide });
  glass.userData = { structure: true, opacityScale: 1.7 };
  const floor = new T.MeshStandardMaterial({ color: 0xffffff, map: t.floor, roughnessMap: t.floorRough, roughness: .16, metalness: 0, envMapIntensity: 2.3, emissive: 0xffc890, emissiveIntensity: .04, transparent: true, depthWrite: false, side: T.DoubleSide });
  floor.userData = { structure: true, opacityScale: 2.5 };
  const ceil = new T.MeshStandardMaterial({ color: 0xffffff, map: t.ceil, emissive: 0xffd29a, emissiveMap: t.ceilGlow, emissiveIntensity: 1.0, roughness: .9, metalness: 0, transparent: true, depthWrite: false, side: T.DoubleSide });
  ceil.userData = { structure: true, opacityScale: 1.15 };
  const wall = new T.MeshStandardMaterial({ color: 0xf6f1ea, map: t.ceil, roughness: .7, metalness: 0, envMapIntensity: .9, emissive: 0xffe4c4, emissiveIntensity: .08, transparent: true, depthWrite: false, side: T.DoubleSide });
  wall.userData = { structure: true, opacityScale: 2.0 };
  return [glass, floor, ceil, wall];
}

// Rebuild a geometry as separate triangles grouped [walls, floors, ceilings] with metre-based UVs.
export function texturedGeometry(T, geo, matrix = null, bounds = null) {
  const pos = geo.attributes.position, index = geo.index, count = index ? index.count : pos.count;
  const get = i => index ? index.getX(i) : i;
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), e = new T.Vector3();
  const buckets = [[], [], [], []], w = new T.Vector3(), wn = new T.Vector3(), nm = matrix ? new T.Matrix3().getNormalMatrix(matrix) : null, EDGE = 1.3;
  for (let t = 0; t < count; t += 3) {
    a.fromBufferAttribute(pos, get(t)); b.fromBufferAttribute(pos, get(t + 1)); c.fromBufferAttribute(pos, get(t + 2));
    n.subVectors(c, b).cross(e.subVectors(a, b)); const len = n.length(); if (len < 1e-12) continue; n.divideScalar(len);
    let kind = n.y > .7 ? 1 : n.y < -.7 ? 2 : 0;
    // vertical faces: only the outer facade is curtain-wall glass; interior walls, balcony fronts and cores are white plaster
    if (!kind && bounds) { w.copy(a).add(b).add(c).divideScalar(3); if (matrix) w.applyMatrix4(matrix); wn.copy(n); if (nm) wn.applyMatrix3(nm).normalize();
      const nearX = Math.min(w.x - bounds.min.x, bounds.max.x - w.x) < EDGE && Math.abs(wn.x) > .6, nearZ = Math.min(w.z - bounds.min.z, bounds.max.z - w.z) < EDGE && Math.abs(wn.z) > .6;
      if (!nearX && !nearZ) kind = 3; }
    const out = buckets[kind];
    for (const p of [a, b, c]) {
      let u, v;
      if (kind === 1 || kind === 2) { u = p.x; v = p.z; } else if (Math.abs(n.x) > Math.abs(n.z)) { u = p.z; v = p.y; } else { u = p.x; v = p.y; }
      out.push(p.x, p.y, p.z, u, v);
    }
  }
  const total = buckets.reduce((s, q) => s + q.length / 5, 0);
  const P = new Float32Array(total * 3), U = new Float32Array(total * 2);
  const out = new T.BufferGeometry(); let vi = 0;
  buckets.forEach((q, gi) => {
    const start = vi;
    for (let k = 0; k < q.length; k += 5) { P.set([q[k], q[k + 1], q[k + 2]], vi * 3); U.set([q[k + 3], q[k + 4]], vi * 2); vi++; }
    out.addGroup(start, vi - start, gi);
  });
  out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('uv', new T.BufferAttribute(U, 2));
  out.computeVertexNormals(); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

// Opaque travertine for a flat pad of w x d metres (e.g. the boarding station), receiving shadows.
export function stoneFloorMaterial(T, w, d) {
  const t = textures(T), map = t.floor.clone(), rough = t.floorRough.clone();
  for (const x of [map, rough]) { x.repeat.set(w / 2.4, d / 2.4); x.needsUpdate = true; }
  return new T.MeshStandardMaterial({ color: 0xe8e2da, map, roughnessMap: rough, roughness: .22, metalness: 0, envMapIntensity: 2.2 });
}

// Atrium trim: finds the open slab edges around the atrium (floor-top edges used by only one triangle,
// away from the outer facade) and lines them with a warm LED cove under the lip and a glass balustrade
// with a slim handrail on top. Works in the model's own space (call before the model is transformed).
export function atriumTrim(T, meshes, bounds, { minArea = 25, edgeClear = 1.0, rail = 1.05, cove = .32, keepClear = [] } = {}) {
  const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), n = new T.Vector3();
  const tris = [], area = new Map(), key = v => Math.round(v * 20);
  for (const m of meshes) {
    m.updateMatrixWorld(true); const pos = m.geometry.attributes.position, idx = m.geometry.index, cnt = idx ? idx.count : pos.count;
    for (let t = 0; t < cnt; t += 3) {
      const g = k => idx ? idx.getX(k) : k;
      A.fromBufferAttribute(pos, g(t)).applyMatrix4(m.matrixWorld); B.fromBufferAttribute(pos, g(t + 1)).applyMatrix4(m.matrixWorld); C.fromBufferAttribute(pos, g(t + 2)).applyMatrix4(m.matrixWorld);
      n.crossVectors(e1.subVectors(B, A), e2.subVectors(C, A)); const len = n.length(); if (len < 1e-9) continue; n.divideScalar(len);
      if (Math.abs(n.y) < .95 || Math.abs(A.y - B.y) > .02 || Math.abs(A.y - C.y) > .02) continue;
      const y = (A.y + B.y + C.y) / 3, k = Math.round(y * 10); area.set(k, (area.get(k) || 0) + len / 2);
      tris.push([A.clone(), B.clone(), C.clone(), k]);
    }
  }
  const cand = [...area].filter(([k, a]) => a > minArea && k / 10 > bounds.min.y + 2 && k / 10 < 19);
  const levels = new Set(cand.filter(([k, a]) => !cand.some(([k2, a2]) => k2 !== k && Math.abs(k2 - k) <= 5 && a2 > a)).map(([k]) => k));
  const edges = new Map();
  for (const [a, b, c, k] of tris) {
    if (!levels.has(k)) continue;
    for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) {
      const kp = key(p.x) + ',' + key(p.z), kq = key(q.x) + ',' + key(q.z), id = (kp < kq ? kp + '|' + kq : kq + '|' + kp) + '|' + k;
      const e = edges.get(id); if (e) e.n++; else edges.set(id, { n: 1, p, q, r });
    }
  }
  const segs = [];
  for (const { n: count, p, q, r } of edges.values()) {
    if (count !== 1) continue; const L = Math.hypot(q.x - p.x, q.z - p.z); if (L < .08) continue;
    const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
    if (mx - bounds.min.x < edgeClear || bounds.max.x - mx < edgeClear || mz - bounds.min.z < edgeClear || bounds.max.z - mz < edgeClear) continue;
    if (keepClear.some(c => Math.abs(p.y - c.y) < 1.2 && Math.hypot(mx - c.x, mz - c.z) < c.r)) continue; // boarding edge stays open
    // outward = away from the triangle's third vertex
    let ox = -(q.z - p.z) / L, oz = (q.x - p.x) / L; if ((r.x - mx) * ox + (r.z - mz) * oz > 0) { ox = -ox; oz = -oz; }
    segs.push({ p, q, L, mx, mz, y: p.y, ox, oz, ang: Math.atan2(q.z - p.z, q.x - p.x) });
  }
  const g = new T.Group(); g.name = 'Atrium coves and glass balustrades'; if (!segs.length) return g;
  // glass balustrade panels (one merged geometry)
  const P = [];
  for (const s of segs) { const ix = -s.ox * .06, iz = -s.oz * .06, y0 = s.y, y1 = s.y + rail;
    P.push(s.p.x + ix, y0, s.p.z + iz, s.q.x + ix, y0, s.q.z + iz, s.q.x + ix, y1, s.q.z + iz, s.p.x + ix, y0, s.p.z + iz, s.q.x + ix, y1, s.q.z + iz, s.p.x + ix, y1, s.p.z + iz); }
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); gg.computeVertexNormals();
  const glass = new T.MeshPhysicalMaterial({ color: 0xe8f0f4, metalness: 0, roughness: .04, transmission: 0, transparent: true, opacity: .22, envMapIntensity: 1.8, clearcoat: 1, side: T.DoubleSide, depthWrite: false });
  glass.userData = { structure: true, opacityScale: .22 };
  const panels = new T.Mesh(gg, glass); panels.renderOrder = 3; g.add(panels);
  const m4 = new T.Object3D(), box = (w, h, d) => new T.BoxGeometry(1, h, d);
  const steel = new T.MeshStandardMaterial({ color: 0xd9d6cf, metalness: .85, roughness: .22, transparent: true }); steel.userData = { structure: true, opacityScale: 1 };
  const led = new T.MeshBasicMaterial({ color: 0xffc27a, transparent: true, toneMapped: false }); led.color.multiplyScalar(2.2); led.userData = { structure: true, opacityScale: 1 };
  const fascia = new T.MeshStandardMaterial({ color: 0xfaf6ef, roughness: .5, emissive: 0xffd9a8, emissiveIntensity: .35, transparent: true }); fascia.userData = { structure: true, opacityScale: 1.4 };
  const handrail = new T.InstancedMesh(box(1, .045, .07), steel, segs.length), strip = new T.InstancedMesh(box(1, .035, .05), led, segs.length * 2), lip = new T.InstancedMesh(box(1, .3, .04), fascia, segs.length);
  segs.forEach((s, i) => {
    const place = (mesh, j, y, off) => { m4.position.set(s.mx + s.ox * off, y, s.mz + s.oz * off); m4.rotation.set(0, -s.ang, 0); m4.scale.set(s.L + .02, 1, 1); m4.updateMatrix(); mesh.setMatrixAt(j, m4.matrix); };
    place(handrail, i, s.y + rail + .02, -.06);
    place(lip, i, s.y - .16, .01);                 // slab fascia, softly lit
    place(strip, i * 2, s.y - cove, -.05);         // LED line under the lip (the cove)
    place(strip, i * 2 + 1, s.y + .03, -.12);      // low LED line at the foot of the glass
  });
  g.add(handrail, strip, lip);
  g.traverse(o => { o.raycast = () => {}; });
  g.userData.segments = segs.length; g.userData.levels = [...levels].map(k => k / 10);
  return g;
}
