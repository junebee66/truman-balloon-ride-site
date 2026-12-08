// City panorama seen from the 65th–67th floors: painted procedurally on a canvas (no external
// assets) and wrapped on a sphere band around the scene. Three moods: day, golden hour, night.
const EYE = 260;               // metres above the street
const LAT = 50 * Math.PI / 180; // band covers -50°..+50° of latitude

export const PANO_MOODS = {
  day: {
    zenith: '#5b8fd2', sky: [[0, '#5b8fd2'], [.45, '#86b0e2'], [.8, '#c4d8ec'], [1, '#e4ecf2']],
    sunGlow: ['rgba(255,255,240,.85)', 'rgba(255,250,230,.25)'], sunR: .1, clouds: 'rgba(255,255,255,', cloudA: .5,
    mountains: 'rgba(120,138,165,.8)',
    ground: [[0, '#c9d2d8'], [.015, '#a3adb2'], [.08, '#7f8a8e'], [.3, '#687377'], [1, '#535c5f']],
    lights: false, roofs: ['#b9b4aa', '#d6d1c6', '#8c949a', '#a7a296', '#e8e4dc', '#7d8a7a'],
    tower: [120, 136, 152], towerHaze: [205, 215, 225], windows: ['#cfe0f0', '#e8f1fa', '#9fb4c8'], winRate: .55, winA: .55,
    haze: 'rgba(225,234,242,.55)', bg: 0x5b8fd2,
  },
  golden: {
    zenith: '#6a80b6', sky: [[0, '#6a80b6'], [.28, '#7085bb'], [.55, '#9d9cc6'], [.78, '#e6b3a0'], [.93, '#ffc995'], [1, '#ffd9a8']],
    sunGlow: ['rgba(255,214,150,.95)', 'rgba(255,170,110,.55)'], sunR: .22, clouds: 'rgba(255,215,185,', cloudA: .3,
    mountains: 'rgba(122,112,150,.75)',
    ground: [[0, '#a08aa2'], [.015, '#4d4262'], [.08, '#2a2440'], [.3, '#1b1829'], [1, '#121019']],
    lights: true, lightGain: 1, tower: [24, 23, 36], towerHaze: [134, 113, 136], windows: ['#ffd9a0', '#ffc277', '#ffe8c2', '#ffb35c', '#fff3dc'], winRate: .42, winA: 1,
    haze: 'rgba(240,196,182,.32)', bg: 0x6a80b6,
  },
  night: {
    zenith: '#05070f', sky: [[0, '#05070f'], [.4, '#0b1024'], [.75, '#1a1d38'], [.93, '#3a2c44'], [1, '#5a3c46']],
    sunGlow: null, clouds: 'rgba(90,80,120,', cloudA: .18, stars: true,
    mountains: 'rgba(28,26,44,.9)',
    ground: [[0, '#3a2c3c'], [.015, '#17131f'], [.08, '#0d0b14'], [1, '#07060b']],
    lights: true, lightGain: 1.5, tower: [12, 12, 20], towerHaze: [48, 40, 60], windows: ['#ffd9a0', '#ffc277', '#ffe8c2', '#ffb35c', '#fff3dc', '#cfe2ff'], winRate: .55, winA: 1.2,
    haze: 'rgba(110,70,90,.35)', bg: 0x05070f,
  },
};

export function createPanorama(T, sunDir, moodName = 'golden') {
  const M = PANO_MOODS[moodName] || PANO_MOODS.golden;
  const W = 8192, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  let seed = 977; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const yOf = elev => H / 2 - (elev / LAT) * (H / 2);
  const sunU = ((Math.atan2(sunDir.z, -sunDir.x) / (2 * Math.PI)) + 1) % 1;
  const hz = H / 2;

  // 1 — sky (opaque; the scene background matches the zenith colour above the band)
  const sky = x.createLinearGradient(0, 0, 0, hz); for (const [s, col] of M.sky) sky.addColorStop(s, col);
  x.fillStyle = sky; x.fillRect(0, 0, W, hz);
  if (M.stars) { for (let i = 0; i < 2500; i++) { x.globalAlpha = .2 + rand() * .7; x.fillStyle = '#fff'; const s = rand() < .1 ? 2 : 1.2; x.fillRect(rand() * W, rand() * hz * .8, s, s); } x.globalAlpha = 1; }
  if (M.sunGlow) for (const off of [0, -W, W]) {
    const sx = sunU * W + off, R = W * M.sunR, g = x.createRadialGradient(sx, hz, 0, sx, hz, R);
    g.addColorStop(0, M.sunGlow[0]); g.addColorStop(.18, M.sunGlow[1]); g.addColorStop(1, 'rgba(255,200,150,0)');
    x.fillStyle = g; x.fillRect(sx - R, hz - R, R * 2, R);
  }
  for (let i = 0; i < 70; i++) {
    const cx = rand() * W, cy = hz * (.45 + rand() * .45), rw = 180 + rand() * 520, rh = 10 + rand() * 26;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rw); g.addColorStop(0, M.clouds + (M.cloudA * (.5 + rand() * .7)).toFixed(2) + ')'); g.addColorStop(1, M.clouds + '0)');
    x.save(); x.translate(cx, cy); x.scale(1, rh / rw); x.translate(-cx, -cy); x.fillStyle = g; x.fillRect(cx - rw, cy - rw, rw * 2, rw * 2); x.restore();
  }

  // 2 — the Rockies, far west
  x.fillStyle = M.mountains; x.beginPath(); x.moveTo(0, hz);
  for (let px = 0; px <= W; px += 16) { const u = px / W, d = Math.abs(((u - sunU + 1.5) % 1) - .5); const amp = Math.max(0, 1 - d / .2); const h = amp * (16 + 22 * Math.abs(Math.sin(px * .011) + .6 * Math.sin(px * .037 + 1))); x.lineTo(px, hz - h); }
  x.lineTo(W, hz); x.fill();

  // 3 — the city floor
  const ground = x.createLinearGradient(0, hz, 0, H); for (const [s, col] of M.ground) ground.addColorStop(s, col);
  x.fillStyle = ground; x.fillRect(0, hz, W, H - hz);

  const toScreen = (wx, wz, wy = 0) => { const r = Math.hypot(wx, wz), a = Math.atan2(wz, -wx); return [(((a / (2 * Math.PI)) + 1) % 1) * W, yOf(Math.atan2(wy - EYE, r)), r]; };
  const pick = a => a[rand() * a.length | 0];
  const dot = (px, py, s, col, alpha, halo) => { x.fillStyle = col; if (halo && s > 1.6 && alpha > .45) { x.globalAlpha = alpha * .18; const h = s * 3.2; x.fillRect(px - h / 2, py - h / 2, h, h); } x.globalAlpha = Math.min(1, alpha); x.fillRect(px - s / 2, py - s / 2, s, s); if (px < 20) x.fillRect(px + W - s / 2, py - s / 2, s, s); };
  const WARM = ['#ffd9a0', '#ffc277', '#ffe8c2', '#ffb35c', '#fff3dc'], COOL = ['#cfe2ff', '#e6f0ff'];

  // 4 — street grid (lights at dusk/night, rooftops and streets by day)
  if (M.lights) x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90000; i++) {
    const r = 120 * Math.pow(220, rand()), a = rand() * Math.PI * 2; let wx = Math.cos(a) * r, wz = Math.sin(a) * r;
    if (rand() < .5) wx = Math.round(wx / 110) * 110; else wz = Math.round(wz / 110) * 110;
    const [px, py, d] = toScreen(wx, wz); if (py < hz + 1) continue;
    const fade = Math.max(.08, Math.min(1, 1.2 - Math.log10(d) / 4.6));
    if (M.lights) dot(px, py, Math.max(1.6, Math.min(5, 1300 / d)), rand() < .1 ? pick(COOL) : pick(WARM), fade * (.35 + rand() * .65) * 1.25 * M.lightGain, true);
    else dot(px, py, Math.max(1.4, Math.min(5, 1300 / d)), rand() < .5 ? '#d8d6d0' : '#6f7678', fade * (.25 + rand() * .35));
  }
  for (let i = 0; i < 70000; i++) {
    const r = 150 * Math.pow(160, rand()), a = rand() * Math.PI * 2, [px, py, d] = toScreen(Math.cos(a) * r, Math.sin(a) * r);
    if (py < hz + 1) continue; const fade = Math.min(1, 1.1 - Math.log10(d) / 4.8);
    if (M.lights) dot(px, py, Math.max(1.3, Math.min(4, 900 / d)), pick(WARM), (.15 + rand() * .45) * fade * M.lightGain, false);
    else dot(px, py, Math.max(2, Math.min(9, 2400 / d)), pick(M.roofs), (.35 + rand() * .45) * Math.max(.15, fade), false);
  }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;

  // 5 — towers
  const towers = [];
  for (let i = 0; i < 260; i++) { const r = 260 + Math.pow(rand(), 1.6) * 3800, a = rand() * Math.PI * 2; towers.push({ r, a, h: 40 + Math.pow(rand(), 1.8) * 230, w: 18 + rand() * 30 }); }
  towers.sort((p, q) => q.r - p.r);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t | 0);
  for (const t of towers) {
    const wx = Math.cos(t.a) * t.r, wz = Math.sin(t.a) * t.r, [px, yBase] = toScreen(wx, wz, 0), [, yTop] = toScreen(wx, wz, t.h);
    const pw = Math.max(2, t.w / t.r * W / (2 * Math.PI)), haze = Math.min(.85, t.r / 4600), [r, g, b] = mix(M.tower, M.towerHaze, haze);
    for (const off of [0, px < pw ? W : 0, px > W - pw ? -W : 0]) {
      if (off !== 0 && !(px < pw || px > W - pw)) continue; const X = px + off - pw / 2;
      x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(X, yTop, pw, yBase - yTop);
      if (M.sunGlow) { x.fillStyle = M.lights ? `rgba(255,190,140,${.25 * (1 - haze)})` : `rgba(255,255,255,${.35 * (1 - haze)})`; x.fillRect(X, yTop, Math.max(1, pw * .12), yBase - yTop); }
      const rows = Math.max(1, (yBase - yTop) / 3.2 | 0), cols = Math.max(1, pw / 3 | 0);
      for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) { if (rand() > M.winRate) continue; x.globalAlpha = Math.min(1, (.35 + rand() * .6) * (1 - haze * .8) * M.winA); x.fillStyle = pick(M.windows); x.fillRect(X + 1 + cc * (pw - 2) / cols, yTop + 1 + rr * 3.2, Math.max(1, pw / cols * .55), 1.3); }
      x.globalAlpha = 1;
    }
  }

  // 6 — horizon haze
  const haze = x.createLinearGradient(0, hz - 60, 0, hz + 140);
  haze.addColorStop(0, M.haze.replace(/[\d.]+\)$/, '0)')); haze.addColorStop(.35, M.haze); haze.addColorStop(1, M.haze.replace(/[\d.]+\)$/, '0)'));
  x.fillStyle = haze; x.fillRect(0, hz - 60, W, 200);

  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = T.RepeatWrapping;
  const geo = new T.SphereGeometry(700, 128, 32, 0, Math.PI * 2, Math.PI / 2 - LAT, LAT * 2);
  const mat = new T.MeshBasicMaterial({ map: tex, side: T.BackSide, depthWrite: false, fog: false, toneMapped: false });
  const mesh = new T.Mesh(geo, mat); mesh.name = 'City panorama (illustrative)'; mesh.renderOrder = -1; mesh.raycast = () => {};
  // close the bottom of the panorama so the background colour never shows below the city
  const capCol = M.ground[M.ground.length - 1][1];
  const cap = new T.Mesh(new T.SphereGeometry(699, 64, 12, 0, Math.PI * 2, Math.PI / 2 + LAT - .01, Math.PI / 2 - LAT + .01), new T.MeshBasicMaterial({ color: new T.Color(capCol).convertSRGBToLinear(), side: T.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  cap.renderOrder = -1; cap.raycast = () => {}; mesh.add(cap);
  // and the top, in the colour of the band's top row (after haze) through the same unlit pipeline, so looking up shows no seam
  const top = new T.Mesh(new T.SphereGeometry(699, 64, 12, 0, Math.PI * 2, 0, Math.PI / 2 - LAT + .01), new T.MeshBasicMaterial({ color: (() => { const row = x.getImageData(0, 0, W, 1).data; let r = 0, g = 0, b = 0; for (let i = 0; i < row.length; i += 4) { r += row[i]; g += row[i + 1]; b += row[i + 2]; } const n = row.length / 4; return new T.Color(r / n / 255, g / n / 255, b / n / 255).convertSRGBToLinear(); })(), side: T.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  top.renderOrder = -1; top.raycast = () => {}; mesh.add(top);
  mesh.userData.bg = M.bg; mesh.userData.mood = moodName;
  return mesh;
}
