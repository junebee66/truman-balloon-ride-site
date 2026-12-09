// Record mode: the 3D view fills the window with every bit of UI hidden, for screen recordings and
// GIFs. A small panel (H hides it, Esc leaves) has section cuts that slice the building from each
// side, a white model look, a button that levels the camera, and a GIF recorder.
import {GIFEncoder, quantize, applyPalette} from './vendor/gifenc.js';
const SIDES = [
  ['px', '+X side', 'Cut in from the +X façade'],
  ['nx', '−X side', 'Cut in from the −X façade'],
  ['pz', '+Z side', 'Cut in from the +Z façade'],
  ['nz', '−Z side', 'Cut in from the −Z façade'],
  ['top', 'Top', 'Cut down from the roof'],
];

export function createRecordMode({T, renderer, scene, getCamera, orbit, getModel, getBloom, onChange}) {
  const planes = {px: new T.Plane(new T.Vector3(-1, 0, 0), 0), nx: new T.Plane(new T.Vector3(1, 0, 0), 0), pz: new T.Plane(new T.Vector3(0, 0, -1), 0), nz: new T.Plane(new T.Vector3(0, 0, 1), 0), top: new T.Plane(new T.Vector3(0, -1, 0), 0)};
  const depth = {px: 0, nx: 0, pz: 0, nz: 0, top: 0};
  let active = false, bounds = null, timer = 0;

  const panel = document.createElement('div');
  panel.className = 'rec-panel glass'; panel.hidden = true;
  panel.innerHTML = `<div class="rec-head"><b><span class="rec-dot"></span>Record mode</b><button type="button" id="rec-exit" title="Leave record mode (Esc)">Exit</button></div>
<p class="rec-hint">All UI is hidden. Press <kbd>H</kbd> to hide this panel while you record, <kbd>Esc</kbd> to leave.</p>
<div class="rec-sec"><div class="rec-sub">Look</div><label class="rec-check" title="Matte white building, people and balloons on a plain background, in neutral light"><input type="checkbox" id="rec-white"> White model</label></div>
<div class="rec-sec"><div class="rec-sub">Section cut <button type="button" class="text-button" id="rec-reset">Reset</button></div>
${SIDES.map(([k, label, title]) => `<label class="rec-row" title="${title}"><span>${label}</span><input type="range" id="rec-${k}" min="0" max="100" step="0.5" value="0"><output id="rec-${k}-v">off</output></label>`).join('')}</div>
<div class="rec-sec"><div class="rec-sub">GIF</div>
<div class="rec-gif"><label>Length <select id="rec-len"><option value="3">3 s</option><option value="6" selected>6 s</option><option value="10">10 s</option><option value="15">15 s</option></select></label><label>Width <select id="rec-w"><option value="960">960 px</option><option value="1280">1280 px</option><option value="1920" selected>1920 px</option></select></label></div>
<button type="button" class="rec-go" id="rec-gif" title="Record the 3D view (16:9, no UI) and download it as a GIF">● Record GIF</button>
<p class="rec-hint" id="rec-gif-state">12 fps, 16:9, view only (this panel is never in the GIF). Uses the sim speed you set.</p></div>
<div class="rec-actions"><button type="button" id="rec-level" title="Make the camera look straight ahead, not up or down">⟷ Level camera</button><button type="button" id="rec-hide" title="Hide this panel (H)">Hide panel</button></div>`;
  document.body.append(panel);
  const $ = id => panel.querySelector('#' + id);

  function measure() {
    const model = getModel(); if (!model) return null;
    const walls = model.getObjectByName('Glass curtain walls');
    const b = new T.Box3().setFromObject(walls || model);
    return b.isEmpty() ? null : b;
  }
  // Max cut per side: across the whole building (or its full height).
  const span = k => !bounds ? 0 : k === 'top' ? bounds.max.y - bounds.min.y : k[1] === 'x' ? bounds.max.x - bounds.min.x : bounds.max.z - bounds.min.z;

  function place() {
    if (!bounds) return;
    const b = bounds;
    planes.px.constant = b.max.x - depth.px; // keeps x < max.x - d
    planes.nx.constant = -(b.min.x + depth.nx); // keeps x > min.x + d
    planes.pz.constant = b.max.z - depth.pz;
    planes.nz.constant = -(b.min.z + depth.nz);
    planes.top.constant = b.max.y - depth.top;
  }
  const used = () => Object.keys(depth).filter(k => active && depth[k] > 0).map(k => planes[k]);
  // Put the current planes on every material in the scene (building, people, queue, balloons), but
  // not the city backdrop. Re-run often: people are added as they arrive and view modes swap materials.
  function apply() {
    if (!getModel()) return;
    const list = used(), land = scene.getObjectByName('Illustrative outdoor landscape');
    renderer.localClippingEnabled = true;
    (function walk(o) {
      if (o === land) return;
      for (const c of o.children) walk(c);
      if (!o.material) return;
      for (const m of [o.material].flat()) {
        const had = m.clippingPlanes?.length || 0;
        if (!list.length && !had) continue;
        if (m.clippingPlanes !== list) { m.clippingPlanes = list.length ? list : null; if (had !== list.length) m.needsUpdate = true; }
      }
    })(scene);
    onChange?.();
  }

  // ---- White model ----
  // Every mesh but the city backdrop gets a matte white copy of its material (glass stays faintly
  // see-through), lights turn neutral white, and the sky becomes a plain off-white. Off restores it all.
  let white = false, saved = null;
  const swapped = new Map(), whiteOf = new Map();
  function whiteCopy(m) {
    let w = whiteOf.get(m); if (w) return w;
    const glass = (m.transparent && m.opacity < .7) || m.transmission > 0;
    w = new T.MeshStandardMaterial({color: 0xffffff, roughness: .9, metalness: 0, envMapIntensity: .35, side: m.side, transparent: glass, opacity: glass ? .12 : 1, depthWrite: !glass});
    w.userData.whiteModel = true; whiteOf.set(m, w); return w;
  }
  const land = () => scene.getObjectByName('Illustrative outdoor landscape');
  function whiteLook() {
    const L = land();
    (function walk(o) {
      if (o === L) return;
      for (const c of o.children) walk(c);
      if (!o.isMesh || !o.material) return;
      const cur = o.material, list = [cur].flat();
      if (list.every(m => m.userData.whiteModel)) { for (const m of list) m.color.setHex(0xffffff); return; }
      swapped.set(o, cur);
      o.material = Array.isArray(cur) ? cur.map(whiteCopy) : whiteCopy(cur);
    })(scene);
    if (L) L.visible = false;
    scene.background = saved.bgWhite; scene.fog = null;
    for (const [l] of saved.lights) {
      if (l.isPointLight || l.isSpotLight) { l.visible = false; continue; }
      l.color.setHex(0xffffff);
      if (l.isHemisphereLight) { l.groundColor.setHex(0xa9a9a7); l.intensity = 1.6; }
      else l.intensity = l.castShadow ? 2.6 : .5;
    }
    scene.environment = null; renderer.toneMappingExposure = 1; // neutral: no sunset reflections
    const b = getBloom?.(); if (b) b.enabled = false; // no glow halo on white surfaces
  }
  function setWhite(v) {
    if (!!v === white) return; white = !!v; $('rec-white').checked = white;
    if (white) {
      const lights = []; scene.traverse(o => { if (o.isLight) lights.push([o, o.color.clone(), o.intensity, o.visible, o.groundColor?.clone()]); });
      saved = {bg: scene.background, fog: scene.fog, land: land()?.visible, lights, bgWhite: new T.Color(0xf1f1ef), bloom: getBloom?.()?.enabled, env: scene.environment, exp: renderer.toneMappingExposure};
      whiteLook();
    } else {
      for (const [o, m] of swapped) if ([o.material].flat().every(x => x.userData.whiteModel)) o.material = m;
      swapped.clear();
      scene.background = saved.bg; scene.fog = saved.fog; const L = land(); if (L) L.visible = saved.land ?? true;
      for (const [l, c, i, vis, g] of saved.lights) { l.color.copy(c); l.intensity = i; l.visible = vis; if (g) l.groundColor.copy(g); }
      const b = getBloom?.(); if (b) b.enabled = saved.bloom ?? true;
      scene.environment = saved.env; renderer.toneMappingExposure = saved.exp;
      saved = null;
    }
    apply();
  }
  $('rec-white').addEventListener('change', e => setWhite(e.target.checked));

  function sync() {
    for (const [k] of SIDES) {
      const r = $('rec-' + k), max = span(k);
      r.max = max.toFixed(1); r.value = Math.min(depth[k], max);
      r.style.setProperty('--fill', (max ? depth[k] / max * 100 : 0) + '%');
      $('rec-' + k + '-v').textContent = depth[k] > 0 ? depth[k].toFixed(1) + ' m' : 'off';
    }
  }
  for (const [k] of SIDES) $('rec-' + k).addEventListener('input', e => { depth[k] = +e.target.value; place(); sync(); apply(); });
  $('rec-reset').onclick = () => { for (const k in depth) depth[k] = 0; place(); sync(); apply(); };
  $('rec-level').onclick = level;
  $('rec-hide').onclick = () => { panel.hidden = true; };
  $('rec-exit').onclick = () => setActive(false);

  function level() {
    const cam = getCamera(), t = orbit.target, d = cam.position.clone().sub(t);
    const flat = Math.hypot(d.x, d.z) || 1, len = d.length();
    // Same distance and direction around the building, camera at the target's height.
    cam.position.set(t.x + d.x / flat * len, t.y, t.z + d.z / flat * len);
    cam.lookAt(t); orbit.update(); onChange?.();
  }

  // ---- GIF recorder ----
  // While recording, the app's frame clock is frozen: each GIF frame steps time by exactly 5 × 1/60 s,
  // renders, and is captured and encoded before time moves on. So the GIF plays smoothly at 12 fps
  // however slow encoding is. Afterwards the clock resumes where it stopped (no jump in the sim).
  const FPS = 12, STEP = 1000 / 60, STEPS = 60 / FPS, MAX_BYTES = 49e6;
  const realNow = performance.now.bind(performance), realRAF = requestAnimationFrame.bind(window), realCAF = cancelAnimationFrame.bind(window);
  let offset = 0, frozen = null, qid = 0, installed = false, recording = false, cancel = false;
  function installClock() {
    if (installed) return; installed = true;
    performance.now = () => frozen ? frozen.vt : realNow() - offset;
    window.requestAnimationFrame = cb => { if (frozen) { frozen.q.push([++qid, cb]); return -qid; } return realRAF(t => cb(frozen ? frozen.vt : t - offset)); };
    window.cancelAnimationFrame = id => { if (id < 0) { if (frozen) frozen.q = frozen.q.filter(e => e[0] !== -id); } else realCAF(id); };
  }
  function step() { frozen.vt += STEP; const run = frozen.q; frozen.q = []; for (const [, cb] of run) { try { cb(frozen.vt); } catch (e) { console.error(e); } } }
  function thaw() { if (!frozen) return; offset = realNow() - frozen.vt; const q = frozen.q; frozen = null; for (const [, cb] of q) realRAF(t => cb(t - offset)); }
  const tick = () => new Promise(r => setTimeout(r, 0));
  const state = t => { $('rec-gif-state').textContent = t; };

  async function recordGif() {
    if (recording) { cancel = true; return; }
    const seconds = +$('rec-len').value, want = +$('rec-w').value, frames = seconds * FPS;
    recording = true; cancel = false; panel.classList.add('is-recording');
    $('rec-gif').textContent = '■ Stop'; for (const el of panel.querySelectorAll('select,input,#rec-level,#rec-exit,#rec-reset')) el.disabled = true;
    installClock();
    frozen = {vt: realNow() - offset, q: []};
    await new Promise(r => setTimeout(r, 60)); // let a frame already in flight land in the queue
    const src = renderer.domElement, cw = src.width, ch = src.height;
    const sw = Math.min(cw, Math.round(ch * 16 / 9)), sh = Math.round(sw * 9 / 16), sx = (cw - sw) / 2, sy = (ch - sh) / 2;
    const W = Math.min(want, sw) & ~1, H = Math.round(W * 9 / 16);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const ctx = out.getContext('2d', {willReadFrequently: true});
    const gif = GIFEncoder(); let n = 0, note = '';
    try {
      for (; n < frames && !cancel; n++) {
        for (let k = 0; k < STEPS; k++) step();
        ctx.drawImage(src, sx, sy, sw, sh, 0, 0, W, H); // same task as the render, so the frame is still there
        const rgba = ctx.getImageData(0, 0, W, H).data;
        const palette = quantize(rgba, 256, {format: 'rgb565'});
        gif.writeFrame(applyPalette(rgba, palette, 'rgb565'), W, H, {palette, delay: Math.round(1000 / FPS)});
        if (gif.bytesView().byteLength > MAX_BYTES) { n++; note = ' (stopped early to stay under 50 MB)'; break; }
        state(`Recording ${W}×${H}: frame ${n + 1} of ${frames}…`);
        await tick();
      }
    } finally { thaw(); }
    if (n) {
      gif.finish();
      const bytes = gif.bytes(), blob = new Blob([bytes], {type: 'image/gif'}), url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `truman-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.gif`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      state(`Saved ${a.download}: ${(n / FPS).toFixed(1)} s, ${W}×${H}, ${(bytes.length / 1e6).toFixed(1)} MB${note}`);
    } else state('Recording cancelled.');
    recording = false; panel.classList.remove('is-recording');
    $('rec-gif').textContent = '● Record GIF'; for (const el of panel.querySelectorAll('select,input,#rec-level,#rec-exit,#rec-reset')) el.disabled = false;
  }
  $('rec-gif').onclick = recordGif;

  function onKey(e) {
    if (!active || e.target.closest?.('input,select,textarea')) return;
    if (e.key === 'Escape') { if (recording) cancel = true; else setActive(false); e.preventDefault(); }
    else if (e.key === 'h' || e.key === 'H') { panel.hidden = !panel.hidden; e.preventDefault(); }
  }
  addEventListener('keydown', onKey);

  function setActive(v) {
    active = !!v;
    document.body.classList.toggle('rec-mode', active);
    panel.hidden = !active;
    document.getElementById('record-toggle')?.setAttribute('aria-pressed', String(active));
    if (active) { bounds = measure(); place(); sync(); } else setWhite(false);
    apply();
    clearInterval(timer);
    // Keep the look on things the app adds or changes while you watch (new guests, swapped materials).
    if (active) timer = setInterval(() => { if (white) whiteLook(); if (white || used().length) apply(); }, 200);
  }

  return {setActive, get active() { return active; }, level};
}
