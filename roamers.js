// Visitors who are not on the ride: people strolling around and small groups chatting on the
// building's floors, plus people at the balcony edges watching the balloons. Purely ambient; they never join the queue and do not affect the simulation.
//
// Walkable spots are found by casting rays into the building model on each floor level: a spot
// counts if there is floor right under it, nothing overhead for 2 m, its neighbours are floor
// too (keeps people off edges), and it is clear of the queue pens, the boarding bays and the
// balloons' path near that floor. The grid is built a few rows per frame so loading never stalls.
import {makePerson, walkPose, standPose} from './people.js';

const STEP = .9;                 // grid spacing / m (world)
const FLOORS = [4.72, 9.45, 14.45]; // model floor levels (Y), scaled by config.scale
const WALKERS = 30, GROUPS = 7;  // ~30 strolling + 7 chatting groups of 2–3
const WATCH_SPOTS = 9;            // balcony spots at the atrium edge, 1–2 people each, watching the balloons

export function createRoamers({T, scene, getConfig, getColliders, getStation, getDock, getQueueFixtures, getRouteSamples, getBalloons = () => []}) {
  const root = new T.Group(); root.name = 'roaming-visitors'; scene.add(root);
  let enabled = true; try { enabled = localStorage.getItem('truman-roamers') !== '0'; } catch {}
  const ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0), up = new T.Vector3(0, 1, 0);
  let grid = null, build = null, key = '', people = [], last = performance.now();
  const tmp = new T.Vector3();

  // Random but repeatable from run to run.
  let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cellKey = (f, i, j) => f + ':' + i + ':' + j;

  // The collider meshes are hidden (the building is drawn from a merged copy) but still raycast.
  function meshes() { return getColliders().map(c => c.mesh); }

  function startBuild() {
    const cs = getColliders(); if (!cs.length) return;
    const box = new T.Box3(); for (const c of cs) box.expandByObject(c.mesh);
    if (box.isEmpty()) return;
    const p = getConfig(), sc = p.scale ?? 1;
    // Keep-out zones: queue pens and bays on the station floor, and the balloon path near each floor.
    const fixtureBox = new T.Box3(); for (const f of getQueueFixtures()) fixtureBox.union(f.box);
    if (!fixtureBox.isEmpty()) fixtureBox.expandByScalar(2.2);
    const dock = getDock(), station = getStation(), route = getRouteSamples();
    const levels = FLOORS.map(y => y * sc);
    build = {box, levels, sc, fixtureBox, dock, station, route, ms: meshes(), f: 0, i: 0,
      ni: Math.ceil((box.max.x - box.min.x) / STEP), nj: Math.ceil((box.max.z - box.min.z) / STEP), raw: new Map()};
    seed = 12345; // keep the old grid (people keep moving) until the new one is ready
  }

  function keepOut(b, x, y, z) {
    if (!b.fixtureBox.isEmpty() && x > b.fixtureBox.min.x && x < b.fixtureBox.max.x && z > b.fixtureBox.min.z && z < b.fixtureBox.max.z && Math.abs(y - b.fixtureBox.min.y) < 2.5) return true;
    for (const c of [b.dock, b.station]) if (Math.abs(y - c.y) < 2.5 && Math.hypot(x - c.x, z - c.z) < 5) return true;
    // Balloon gondolas hang ~4.1 m below the envelope centre; stay 2.5 m clear where one passes low over this floor.
    for (const r of b.route) if (r.y > y && r.y - 4.7 < y + 2.2 && Math.hypot(x - r.x, z - r.z) < 2.5) return true;
    return false;
  }

  // Sample a few grid rows per frame (about 6 ms) until all floors are done.
  function stepBuild() {
    const b = build, t0 = performance.now(), o = new T.Vector3();
    while (b && performance.now() - t0 < 6) {
      if (b.f >= b.levels.length) { finishBuild(); return; }
      const y = b.levels[b.f], x = b.box.min.x + (b.i + .5) * STEP;
      for (let j = 0; j < b.nj; j++) {
        const z = b.box.min.z + (j + .5) * STEP;
        ray.set(o.set(x, y + 1.1, z), down); ray.far = 1.6;
        const hit = ray.intersectObjects(b.ms, false)[0];
        if (!hit || Math.abs(hit.point.y - y) > .45) continue;
        const n = hit.face?.normal; if (n && Math.abs(n.clone().transformDirection(hit.object.matrixWorld).y) < .8) continue;
        ray.set(o.set(x, hit.point.y + .05, z), up); ray.far = 2.0;
        if (ray.intersectObjects(b.ms, false).length) continue;
        if (keepOut(b, x, hit.point.y, z)) continue;
        b.raw.set(cellKey(b.f, b.i, j), {f: b.f, i: b.i, j, x, y: hit.point.y, z});
      }
      if (++b.i >= b.ni) { b.i = 0; b.f++; }
    }
  }

  function finishBuild() {
    const b = build; build = null;
    // Keep only spots whose four neighbours are floor too, so nobody stands at a slab edge or wall.
    const cells = [], map = new Map();
    for (const [k, c] of b.raw) {
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].every(([di, dj]) => b.raw.has(cellKey(c.f, c.i + di, c.j + dj)))) { cells.push(c); map.set(k, c); }
    }
    // Balcony edges: floor spots whose missing neighbours face the balloon loop close by.
    const edges = [];
    for (const c of b.raw.values()) {
      if (map.has(cellKey(c.f, c.i, c.j))) continue;
      let mx = 0, mz = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!b.raw.has(cellKey(c.f, c.i + di, c.j + dj))) { mx += di; mz += dj; }
      const ml = Math.hypot(mx, mz); if (!ml) continue; mx /= ml; mz /= ml;
      let best = null, bd = 1e9;
      for (const r of b.route) { const d = Math.hypot(r.x - c.x, r.z - c.z); if (d < bd) { bd = d; best = r; } }
      if (!best || bd > 9 || bd < 1.5) continue;
      const tx = (best.x - c.x) / bd, tz = (best.z - c.z) / bd;
      if (mx * tx + mz * tz < .6) continue;
      // Stand a little back from the edge, facing out over the atrium.
      edges.push({f: c.f, x: c.x - mx * .3, y: c.y, z: c.z - mz * .3, out: Math.atan2(mx, mz)});
    }
    grid = {cells, map, ms: b.ms, edges};
    spawn();
  }

  // A straight walk is allowed if every half-step along it lands on a kept spot of the same floor
  // and nothing in the building blocks it at chest height.
  function clearPath(a, c) {
    const d = Math.hypot(c.x - a.x, c.z - a.z), n = Math.ceil(d / (STEP * .5));
    for (let s = 1; s < n; s++) {
      const x = a.x + (c.x - a.x) * s / n, z = a.z + (c.z - a.z) * s / n, ref = grid.cells[0];
      const i = Math.round((x - ref.x) / STEP) + ref.i, j = Math.round((z - ref.z) / STEP) + ref.j;
      if (!grid.map.has(cellKey(a.f, i, j))) return false;
    }
    ray.set(new T.Vector3(a.x, a.y + 1.1, a.z), new T.Vector3(c.x - a.x, 0, c.z - a.z).normalize()); ray.far = d;
    return !ray.intersectObjects(grid.ms, false).length;
  }

  function pickTarget(w) {
    const here = w.cell, near = grid.cells.filter(c => c.f === here.f && c !== here && Math.hypot(c.x - here.x, c.z - here.z) < 12);
    for (let tries = 0; tries < 12 && near.length; tries++) {
      const c = near[Math.floor(rnd() * near.length)];
      if (clearPath(here, c)) return c;
    }
    return null;
  }

  function clearPeople() { for (const p of people) { root.remove(p.o); p.o.traverse(n => { n.geometry?.dispose(); }); } people = []; }

  function spawn() {
    clearPeople(); if (!grid?.cells.length) return;
    const byFloor = FLOORS.map((_, f) => grid.cells.filter(c => c.f === f)).filter(a => a.length > 20);
    if (!byFloor.length) return;
    let idx = 200; const used = [];
    const free = c => used.every(u => u.f !== c.f || Math.hypot(u.x - c.x, u.z - c.z) > 2.2);
    for (let g = 0; g < GROUPS; g++) {
      const pool = byFloor[g % byFloor.length];
      for (let tries = 0; tries < 30; tries++) {
        const c = pool[Math.floor(rnd() * pool.length)]; if (!free(c)) continue;
        used.push(c); const n = 2 + (rnd() < .45 ? 1 : 0), a0 = rnd() * Math.PI * 2;
        for (let k = 0; k < n; k++) {
          const a = a0 + k * Math.PI * 2 / n, o = makePerson(T, idx++);
          o.position.set(c.x + Math.sin(a) * .55, c.y, c.z + Math.cos(a) * .55);
          o.rotation.y = Math.atan2(c.x - o.position.x, c.z - o.position.z) + (rnd() - .5) * .4;
          root.add(o); people.push({o, chat: true, phase: rnd() * 10, base: o.rotation.y});
        }
        break;
      }
    }
    const edges = grid.edges.slice();
    for (let w = 0; w < WATCH_SPOTS && edges.length; w++) {
      // Spread spots across floors: take the next spot on floor (w % 3) if there is one.
      const onFloor = edges.filter(e => e.f === w % FLOORS.length && free(e)), pool = onFloor.length ? onFloor : edges.filter(free);
      if (!pool.length) break;
      const e = pool[Math.floor(rnd() * pool.length)]; used.push(e);
      const n = rnd() < .5 ? 2 : 1, sx = Math.cos(e.out), sz = -Math.sin(e.out);
      for (let k = 0; k < n; k++) {
        const off = n === 2 ? (k ? .32 : -.32) : 0, o = makePerson(T, idx++);
        o.position.set(e.x + sx * off, e.y, e.z + sz * off); o.rotation.y = e.out; root.add(o);
        people.push({o, watch: true, out: e.out, look: e.out, phase: rnd() * 10});
      }
    }
    for (let w = 0; w < WALKERS; w++) {
      const pool = byFloor[w % byFloor.length];
      let c = null; for (let tries = 0; tries < 30 && !c; tries++) { const t = pool[Math.floor(rnd() * pool.length)]; if (free(t)) c = t; }
      if (!c) continue;
      const o = makePerson(T, idx++); o.position.set(c.x, c.y, c.z); o.rotation.y = rnd() * Math.PI * 2; root.add(o);
      people.push({o, chat: false, cell: c, from: null, to: null, t: 0, wait: rnd() * 6, speed: 1 + rnd() * .35, phase: rnd() * 10});
    }
    root.visible = enabled;
  }

  function update(layout) {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    const p = getConfig(), cs = getColliders();
    const k = cs.length ? [p.scale, p.stationFloor, p.queueAngle, p.queueX, p.queueZ, p.stationIndex].join() : '';
    if (k && k !== key) { key = k; startBuild(); }
    if (build) stepBuild();
    root.visible = enabled && !layout;
    if (!root.visible || !grid) return;
    const time = now / 1000;
    for (const w of people) {
      if (w.watch) {
        // Follow the nearest balloon, within 70° either side of looking straight out.
        let best = null, bd = 30; for (const b of getBalloons()) { if (!b.visible) continue; b.getWorldPosition(tmp); const d = tmp.distanceTo(w.o.position); if (d < bd) { bd = d; best = Math.atan2(tmp.x - w.o.position.x, tmp.z - w.o.position.z); } }
        let want = best ?? w.out, rel = Math.atan2(Math.sin(want - w.out), Math.cos(want - w.out)); rel = Math.max(-1.2, Math.min(1.2, rel));
        const goal = w.out + rel, diff = Math.atan2(Math.sin(goal - w.look), Math.cos(goal - w.look));
        w.look += diff * Math.min(1, dt * 1.5); w.o.rotation.y = w.look; standPose(w.o, time + w.phase); continue;
      }
      if (w.chat) {
        // Chatting: small turns of the body as the conversation moves around the group.
        w.o.rotation.y = w.base + Math.sin(time * .4 + w.phase) * .25; standPose(w.o, time + w.phase); continue;
      }
      if (!w.to) {
        w.wait -= dt; standPose(w.o, time + w.phase);
        if (w.wait <= 0) { const c = pickTarget(w); if (c) { w.from = w.cell; w.to = c; w.t = 0; w.len = Math.hypot(c.x - w.cell.x, c.z - w.cell.z); w.o.rotation.y = Math.atan2(c.x - w.cell.x, c.z - w.cell.z); } else w.wait = 1 + rnd() * 2; }
        continue;
      }
      w.t = Math.min(1, w.t + dt * w.speed / Math.max(.1, w.len));
      w.o.position.set(w.from.x + (w.to.x - w.from.x) * w.t, w.from.y + (w.to.y - w.from.y) * w.t, w.from.z + (w.to.z - w.from.z) * w.t);
      walkPose(w.o, time * 7 + w.phase, w.speed);
      if (w.t >= 1) { w.cell = w.to; w.to = null; w.wait = rnd() < .3 ? 4 + rnd() * 8 : rnd() * 1.5; }
    }
  }

  function setEnabled(v) {
    enabled = !!v; root.visible = enabled;
    try { localStorage.setItem('truman-roamers', enabled ? '1' : '0'); } catch {}
  }

  // Is there building floor within 0.45 m under (x, y, z)? Used to keep the queue pens on the slab.
  function floorAt(x, y, z) {
    ray.set(new T.Vector3(x, y + 1.1, z), down); ray.far = 1.6;
    const hit = ray.intersectObjects(meshes(), false)[0];
    return !!hit && Math.abs(hit.point.y - y) < .45;
  }

  return {update, setEnabled, floorAt, get enabled() { return enabled; }, get count() { return people.length; }, get ready() { return !!grid; }, group: root,
    debug: () => ({edges: grid?.edges.length ?? 0, watchers: people.filter(p => p.watch).length, cells: grid?.cells.length ?? 0, building: !!build, perFloor: FLOORS.map((_, f) => grid?.cells.filter(c => c.f === f).length ?? 0)})};
}
