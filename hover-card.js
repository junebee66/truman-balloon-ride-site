// Hover a guest (in the queue, walking, or seated in a balloon) to see a small live status card:
// what they are doing, how long they waited, and where they are in load-in → experience → load-out.
// Hit-testing is done in screen space against each person's projected head-to-feet line, which is
// cheap, steady while people animate, and does not depend on the skinned models' raycast support.
const RIDE_STATES = {Moving: 'Riding the loop', 'Look-down pause': 'Look-down pause', 'Vertical descent': 'Vertical descent'};
const mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function installHoverCard({T, canvas, getCamera, getFlow, getTime, getWalkers, getBalloons}) {
  const card = document.createElement('div');
  card.className = 'guest-card'; card.hidden = true; card.setAttribute('role', 'status');
  document.body.appendChild(card);
  let mouse = null, down = false, pending = false;
  const v = new T.Vector3(), w = new T.Vector3();

  function toScreen(p, rect, cam) { v.copy(p).project(cam); return {x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height, z: v.z}; }

  // Every visible person with the guest id they stand for and their screen-space head/feet.
  function people(flow) {
    const out = [];
    for (const o of getWalkers()) if (o.visible && o.userData.guestId !== undefined) {
      o.getWorldPosition(w); out.push({id: o.userData.guestId, feet: w.clone(), head: w.clone().add(new T.Vector3(0, 1.75, 0))});
    }
    getBalloons().forEach((b, i) => {
      const fb = flow.balloons?.[i]; if (!fb || !b.visible || !['riding', 'boarding', 'unloading'].includes(fb.state)) return;
      (b.userData.riders || []).forEach((r, k) => {
        const id = fb.guests?.[k]; if (id === undefined || !r.visible) return;
        r.getWorldPosition(w); out.push({id, feet: w.clone().add(new T.Vector3(0, -.5, 0)), head: w.clone().add(new T.Vector3(0, .9, 0))});
      });
    });
    return out;
  }

  function pick(flow) {
    const rect = canvas.getBoundingClientRect(), cam = getCamera(); let best = null;
    for (const p of people(flow)) {
      const a = toScreen(p.feet, rect, cam), b = toScreen(p.head, rect, cam);
      if (a.z > 1 || b.z > 1) continue;
      const h = Math.hypot(b.x - a.x, b.y - a.y), half = Math.max(9, h * .2);
      const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y), cx = (a.x + b.x) / 2;
      if (mouse.x < cx - half || mouse.x > cx + half || mouse.y < top - 4 || mouse.y > bottom + 4) continue;
      const depth = p.feet.distanceTo(cam.position);
      if (!best || depth < best.depth) best = {...p, depth};
    }
    return best;
  }

  function describe(flow, id, t) {
    const g = flow.guests[id]; if (!g) return null;
    const bid = g.balloon ?? g.reservation, b = bid !== undefined ? flow.balloons[bid] : null;
    const ready = g.readyAt ?? g.arrival;
    let status;
    if (g.state === 'approaching') status = 'Walking to the queue';
    else if (g.state === 'waiting') status = b ? `Waiting · next on B${bid + 1}` : 'Waiting in the queue';
    else if (g.state === 'boarding') status = t - g.boardAt < 8 ? 'Walking to the boarding bay' : 'Boarding';
    else if (g.state === 'riding') status = RIDE_STATES[flow.routeState?.(bid)?.state] || 'Riding the loop';
    else if (g.state === 'unloading') status = 'Unloading';
    else if (g.state === 'exiting') status = 'Leaving the ride';
    else status = g.state;
    const waited = g.boardAt !== undefined ? g.boardAt - ready : g.state === 'approaching' ? 0 : t - ready;
    let trip = null;
    if (b && g.boardAt !== undefined && b.departAt !== undefined) {
      const inT = b.departAt - b.boardAt, rideT = b.returnAt - b.departAt, outT = Math.max(0, (b.offloadEnd ?? b.returnAt) - b.returnAt);
      const total = inT + rideT + outT, el = Math.min(total, Math.max(0, t - b.boardAt));
      const phase = el < inT ? ['Load-in', el, inT] : el < inT + rideT ? ['Experience', el - inT, rideT] : ['Load-out', el - inT - rideT, outT];
      trip = {inT, rideT, outT, total, el, phase};
    }
    return {g, bid, status, waited, trip};
  }

  function render(d) {
    const {g, bid, status, waited, trip} = d;
    const seat = g.line === 'single' ? 'Single rider' : 'Double rider';
    let html = `<div class="gc-head"><b>Guest ${g.id + 1}</b><span>${seat}${bid !== undefined ? ` · B${bid + 1}` : ''}</span></div>`
      + `<div class="gc-status">${status}</div>`
      + `<div class="gc-row"><span>${g.boardAt !== undefined ? 'Waited' : 'Waiting'}</span><b>${mmss(waited)}</b></div>`;
    if (trip) {
      const pc = x => (x / trip.total * 100).toFixed(2) + '%';
      html += `<div class="gc-row"><span>${trip.phase[0]}</span><b>${mmss(trip.phase[1])} / ${mmss(trip.phase[2])}</b></div>`
        + `<div class="gc-bar"><i style="width:${pc(trip.inT)}"></i><i style="width:${pc(trip.rideT)}"></i><i style="width:${pc(trip.outT)}"></i><em style="left:${pc(trip.el)}"></em></div>`
        + `<div class="gc-row gc-foot"><span>Trip</span><b>${mmss(trip.el)} / ${mmss(trip.total)}</b></div>`;
    } else html += `<div class="gc-row gc-foot"><span>Trip</span><b>not started</b></div>`;
    card.innerHTML = html;
  }

  function update() {
    pending = false;
    const flow = getFlow();
    if (!mouse || down || !flow) { card.hidden = true; return; }
    const hit = pick(flow), d = hit && describe(flow, hit.id, getTime());
    if (!d) { card.hidden = true; canvas.style.cursor = ''; return; }
    render(d); card.hidden = false; canvas.style.cursor = 'help';
    const r = card.getBoundingClientRect(), x = mouse.x + 16 + r.width > innerWidth ? mouse.x - r.width - 16 : mouse.x + 16;
    card.style.left = `${x}px`; card.style.top = `${Math.min(innerHeight - r.height - 8, mouse.y + 14)}px`;
  }
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(update); } };
  canvas.addEventListener('pointermove', e => { mouse = {x: e.clientX, y: e.clientY}; schedule(); });
  canvas.addEventListener('pointerdown', () => { down = true; card.hidden = true; });
  addEventListener('pointerup', () => { down = false; });
  canvas.addEventListener('pointerleave', () => { mouse = null; card.hidden = true; canvas.style.cursor = ''; });
  // Keep the card live while the pointer rests on someone as the simulation runs.
  setInterval(() => { if (mouse && !card.hidden) schedule(); }, 250);
  return {card};
}
