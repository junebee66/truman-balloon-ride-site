// Landing screen: the live 3D sim in Eye level view, full-window, with minimal chrome over it.
(() => {
  const landing = document.getElementById('landing');
  const $ = id => document.getElementById(id);
  if (!landing) return;

  // Boot screen: stays up until the building is ready and all realistic people have loaded,
  // so the sim never opens on grey placeholders.
  (function boot() {
    const el = $('boot'); if (!el) return;
    const t0 = performance.now();
    const tick = () => {
      const ready = !!window.__trumanReady, st = $('people-status')?.textContent || '';
      const m = /(\d+)\s*\/\s*(\d+)/.exec(st), done = /loaded/i.test(st), failed = /fail/i.test(st);
      const people = m ? +m[1] / +m[2] : 0;
      const f = (ready ? .3 : Math.min(.25, (performance.now() - t0) / 12000)) + .7 * (done ? 1 : people);
      $('boot-fill').style.width = Math.round(Math.min(1, f) * 100) + '%';
      $('boot-text').textContent = !ready ? 'Loading the Truman Building…' : done ? 'Ready' : failed ? 'Realistic people unavailable — continuing' : `Loading realistic people… ${m ? m[1] + ' / ' + m[2] : ''}`;
      if (ready && (done || failed || performance.now() - t0 > 60000)) {
        setTimeout(() => { dispatchEvent(new Event('truman-booted')); requestAnimationFrame(() => el.classList.add('done')); setTimeout(() => el.remove(), 700); }, 350);
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  })();

  // Put the sim into Eye level as soon as it is ready.
  (function startHero(tries = 0) {
    const b = document.querySelector('[data-view="hero"]');
    if (b && window.__trumanReady) { if (!landing.hidden) b.click(); dispatchEvent(new Event('resize')); return; }
    if (tries < 400) setTimeout(() => startHero(tries + 1), 100);
  })();

  const secs = t => { if (!t) return 0; const h = /(\d+)\s*h/.exec(t), m = /(\d+)\s*min/.exec(t), s = /(\d+)\s*sec/.exec(t); return (h ? +h[1] * 3600 : 0) + (m ? +m[1] * 60 : 0) + (s ? +s[1] : 0); };
  const mmss = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
  const PLAY = '<svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M2 1l9 5-9 5z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor"/></svg>';

  // Two copies of the timeline: 'l' on the landing, 's' over the scene (toggled from the view bar).
  const stageBar = $('stage-timeline');
  const barOn = p => p === 'l' ? !landing.hidden : !!stageBar && !stageBar.hidden && landing.hidden;
  function update() {
    liveStats();
    for (const p of ['l', 's']) if ($(p + '-time') && barOn(p)) updateBar(p);
  }
  function updateBar(p) {
    const D = window.__trumanTime;
    if (D) {
      const hours = D.hours(), t = D.get(), f = Math.min(1, t / (hours * 3600)), demand = D.demand(), h = Math.min(hours - 1, Math.floor(t / 3600));
      drawHist(D, p);
      const S = window.__trumanStats?.(), line = S ? ` · ${S.waiting} in line` : '';
      $(p + '-time').innerHTML = `${clockText(D.openAt() * 3600 + t)}<small>${demand.length ? Math.round(demand[h % demand.length]) + ' arriving / hr' + line : ''}</small>`;
      $(p + '-fill').style.width = (f * 100) + '%'; $(p + '-knob').style.left = (f * 100) + '%';
      $(p + '-hist').querySelectorAll('em').forEach((e, i) => e.classList.toggle('on', i <= h));
    }
    const ts = $('timescale'); if (ts) $(p + '-speed').textContent = ts.value + '×';
    const paused = /play/i.test($('play')?.textContent || ''), btn = $(p + '-play');
    if (btn.dataset.state !== String(paused)) { btn.innerHTML = paused ? PLAY : PAUSE; btn.dataset.state = String(paused); }
  }
  // Live ride numbers shown over every view except Edit.
  const cad = n => '$' + Math.round(n).toLocaleString('en-CA') + ' CAD';
  const setText = (id, t) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
  const flightLog = [];
  function liveStats() {
    const S = window.__trumanStats?.(); if (!S) return;
    const f = S.fmt;
    setText('ls-total', f(S.total));
    setText('ls-loadin', f(S.loadIn) + ' load-in');
    setText('ls-ride', f(S.ride) + ' experience');
    setText('ls-loadout', f(S.loadOut) + ' load-out');
    setText('ls-fleet', 'x' + S.fleet + ' balloon' + (S.fleet === 1 ? '' : 's'));
    // Running average of the live count over the last ~10 simulated minutes (not the timing formula).
    const now = window.__trumanTime?.get() ?? 0; if (now < flightLog.at(-1)?.t) flightLog.length = 0;
    if (!flightLog.length || now - flightLog.at(-1).t >= 5) flightLog.push({ t: now, n: S.inFlight });
    while (flightLog.length && now - flightLog[0].t > 600) flightLog.shift();
    const avg = flightLog.reduce((s, e) => s + e.n, 0) / Math.max(1, flightLog.length);
    setText('ls-flight', 'x' + S.inFlight + ' in flight now (' + avg.toFixed(1) + ' recent average)');
    setText('ls-boarding', 'x' + (S.fleet - S.inFlight) + ' at the bays or waiting');
    setText('ls-singles', 'x' + S.singles + ' single-rider');
    setText('ls-doubles', 'x' + S.doubles + ' double-rider');
    setText('ls-rides', Math.floor(S.rides) + ' / hr max');
    setText('ls-people', Math.floor(S.people) + ' people per hour max');
    setText('ls-revenue', cad(S.revenue));
    setText('ls-riders', S.riders.toLocaleString('en-CA') + ' riders so far');
    setText('ls-price', cad(S.price) + ' per ticket');
  }
  const clockText = s => { const h = Math.floor(s / 3600) % 24, m = Math.floor(s % 3600 / 60); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const histKey = {};
  function drawHist(D, p) {
    const demand = D.demand(), hours = D.hours(), key = demand.join() + '|' + hours + '|' + D.openAt(); if (key === histKey[p]) return; histKey[p] = key;
    const max = Math.max(1, ...demand);
    $(p + '-hist').innerHTML = Array.from({ length: hours }, (_, i) => `<em data-hour="${i}" style="height:${Math.max(6, (demand[i % demand.length] || 0) / max * 100)}%" title="${clockText((D.openAt() + i) * 3600)}: ${demand[i % demand.length] || 0} guests arriving. Click to change"></em>`).join('');
    $(p + '-hours').innerHTML = [0, .25, .5, .75, 1].map(f => `<span>${clockText((D.openAt() + f * hours) * 3600).replace(':00', '')}</span>`).join('');
  }
  // Drag along the bar to scrub through the operating day.
  for (const p of ['l', 's']) (function scrub() {
    const track = $(p + '-track'); if (!track) return;
    const seek = e => { const D = window.__trumanTime; if (!D) return; const r = track.getBoundingClientRect(); D.set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * D.hours() * 3600); update(); };
    track.addEventListener('pointerdown', e => { e.stopPropagation(); track.setPointerCapture(e.pointerId); seek(e); const move = ev => seek(ev), up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); }; track.addEventListener('pointermove', move); track.addEventListener('pointerup', up); });
    track.addEventListener('click', e => e.stopPropagation());
  })();
  // Click an hour bar: jump to that hour and type how many guests arrive in it.
  const pop = document.createElement('form');
  pop.className = 'hour-pop'; pop.hidden = true;
  pop.innerHTML = '<label><span id="hp-title"></span><input id="hp-input" type="number" min="0" max="5000" step="1" inputmode="numeric"> <em>guests</em></label><button type="submit">Set</button><button type="button" id="hp-cancel" aria-label="Cancel">×</button>';
  document.body.appendChild(pop);
  let popHour = -1;
  const closePop = () => { pop.hidden = true; popHour = -1; };
  function openPop(bar, h) {
    const D = window.__trumanTime; if (!D) return;
    popHour = h;
    $('hp-title').textContent = `Arriving ${clockText((D.openAt() + h) * 3600).replace(':00', '')}–${clockText((D.openAt() + h + 1) * 3600).replace(':00', '')}`;
    const demand = D.demand(); $('hp-input').value = Math.round(demand.length ? demand[h % demand.length] : 0);
    pop.hidden = false;
    const r = bar.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.top = Math.max(8, r.top - pop.offsetHeight - 10) + 'px';
    $('hp-input').focus(); $('hp-input').select();
  }
  pop.addEventListener('submit', e => {
    e.preventDefault(); const D = window.__trumanTime, n = Number($('hp-input').value);
    if (!D?.setDemand || popHour < 0 || !Number.isFinite(n) || n < 0) return;
    D.setDemand(popHour, Math.min(5000, n)); closePop(); update();
  });
  $('hp-cancel').addEventListener('click', closePop);
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); e.stopPropagation(); });
  for (const e of ['pointerdown', 'click']) pop.addEventListener(e, ev => ev.stopPropagation());
  addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target)) closePop(); });
  for (const p of ['l', 's']) $(p + '-hist')?.addEventListener('pointerdown', e => {
    const bar = e.target.closest('em[data-hour]'); if (!bar) return;
    e.stopPropagation(); e.preventDefault();
    const D = window.__trumanTime, h = +bar.dataset.hour;
    if (D) { D.set(h * 3600); update(); }
    openPop(bar, h);
  });

  setInterval(update, 250); update();

  for (const p of ['l', 's']) {
    $(p + '-speed')?.addEventListener('click', e => {
      e.stopPropagation(); const ts = $('timescale'); if (!ts) return;
      const opts = [...ts.options].map(o => o.value), i = (opts.indexOf(ts.value) + 1) % opts.length;
      ts.value = opts[i]; ts.dispatchEvent(new Event('change', { bubbles: true })); update();
    });
    // Play/pause works from either timeline.
    $(p + '-play')?.addEventListener('click', e => { e.stopPropagation(); $('play')?.click(); update(); });
  }

  // Timeline toggle in the view bar: shows the same day timeline over the scene in every view.
  const toggle = $('timeline-toggle');
  function showTimeline(on) {
    if (!stageBar || !toggle) return;
    stageBar.hidden = !on; toggle.setAttribute('aria-pressed', String(on));
    try { localStorage.setItem('truman-timeline', on ? '1' : '0'); } catch {}
    update();
  }
  toggle?.addEventListener('click', () => showTimeline(stageBar.hidden));
  $('s-close')?.addEventListener('click', () => showTimeline(false));
  let savedTimeline = null; try { savedTimeline = localStorage.getItem('truman-timeline'); } catch {}
  showTimeline(savedTimeline === '1');

  function enter(go) {
    landing.classList.add('leaving');
    setTimeout(() => { landing.hidden = true; landing.classList.remove('leaving'); document.body.classList.remove('landing-open'); dispatchEvent(new Event('resize')); }, 500);
    const view = { overview: 'hero', plan: 'top', building: 'building' }[go];
    if (view) document.querySelector(`[data-view="${view}"]`)?.click();
    if (go === 'edit') { document.querySelector('[data-view="ride"]')?.click(); $('edit')?.click(); }
    if (go === 'fullscreen') document.documentElement.requestFullscreen?.().catch(() => {});
  }
  landing.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && b.dataset.go !== 'play') enter(b.dataset.go); });

  // The logo in the sim header brings the landing back.
  document.querySelector('header .brand')?.addEventListener('click', () => {
    landing.hidden = false; document.body.classList.add('landing-open'); scrollTo(0, 0);
    document.querySelector('[data-view="hero"]')?.click(); dispatchEvent(new Event('resize')); update();
  });
})();
