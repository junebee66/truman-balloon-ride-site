// Record mode: the 3D view fills the window with every bit of UI hidden, for screen recordings and
// GIFs. A small panel (H hides it, Esc leaves) has section cuts that slice the building from each
// side, plus a button that levels the camera.
const SIDES = [
  ['px', '+X side', 'Cut in from the +X façade'],
  ['nx', '−X side', 'Cut in from the −X façade'],
  ['pz', '+Z side', 'Cut in from the +Z façade'],
  ['nz', '−Z side', 'Cut in from the −Z façade'],
  ['top', 'Top', 'Cut down from the roof'],
];

export function createRecordMode({T, renderer, scene, getCamera, orbit, getModel, onChange}) {
  const planes = {px: new T.Plane(new T.Vector3(-1, 0, 0), 0), nx: new T.Plane(new T.Vector3(1, 0, 0), 0), pz: new T.Plane(new T.Vector3(0, 0, -1), 0), nz: new T.Plane(new T.Vector3(0, 0, 1), 0), top: new T.Plane(new T.Vector3(0, -1, 0), 0)};
  const depth = {px: 0, nx: 0, pz: 0, nz: 0, top: 0};
  let active = false, bounds = null, timer = 0;

  const panel = document.createElement('div');
  panel.className = 'rec-panel glass'; panel.hidden = true;
  panel.innerHTML = `<div class="rec-head"><b><span class="rec-dot"></span>Record mode</b><button type="button" id="rec-exit" title="Leave record mode (Esc)">Exit</button></div>
<p class="rec-hint">All UI is hidden. Press <kbd>H</kbd> to hide this panel while you record, <kbd>Esc</kbd> to leave.</p>
<div class="rec-sec"><div class="rec-sub">Section cut <button type="button" class="text-button" id="rec-reset">Reset</button></div>
${SIDES.map(([k, label, title]) => `<label class="rec-row" title="${title}"><span>${label}</span><input type="range" id="rec-${k}" min="0" max="100" step="0.5" value="0"><output id="rec-${k}-v">off</output></label>`).join('')}</div>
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

  function onKey(e) {
    if (!active || e.target.closest?.('input,select,textarea')) return;
    if (e.key === 'Escape') { setActive(false); e.preventDefault(); }
    else if (e.key === 'h' || e.key === 'H') { panel.hidden = !panel.hidden; e.preventDefault(); }
  }
  addEventListener('keydown', onKey);

  function setActive(v) {
    active = !!v;
    document.body.classList.toggle('rec-mode', active);
    panel.hidden = !active;
    document.getElementById('record-toggle')?.setAttribute('aria-pressed', String(active));
    if (active) { bounds = measure(); place(); sync(); }
    apply();
    clearInterval(timer);
    if (active) timer = setInterval(() => { if (used().length) apply(); }, 200);
  }

  return {setActive, get active() { return active; }, level};
}
