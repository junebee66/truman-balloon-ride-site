// People for the Truman sim.
// Realistic: the six Microsoft Rocketbox travellers (MIT licence) used in the Lounge Check-in Simulator,
// with their walk / idle animations. No luggage. Seated riders are posed on the skeleton.
// Fallback: simple grey mannequins, shown until the realistic people finish loading (or if they fail to load).
import { GLTFLoader } from './vendor/GLTFLoader.js';

export const PERSON_PALETTE = [0xaeb4b8, 0xb7bcc0, 0x9fa6ab, 0xc2c6c9, 0x92999e, 0xb4b9bd];
export const PERSON_HEIGHT = 1.72;
const UNIT = PERSON_HEIGHT / 1.175;
const RB_FILES = ['female_adult_02','male_adult_03','female_adult_04','male_adult_04','female_adult_07','male_adult_08'];
const RB = { libs: [], clips: {}, ready: false, loading: null };
const wrappers = new Set();
let THREE = null;
const status = t => { const el = document.getElementById('people-status'); if (el) el.textContent = t; };

/* ---------- loading ---------- */
export function loadRealPeople(T) {
  THREE = T;
  if (RB.loading) return RB.loading;
  RB.loading = (async () => {
    const anims = await fetch('./people/rb_anims.json').then(r => { if (!r.ok) throw new Error('anims ' + r.status); return r.json(); });
    for (const c of anims.clips) RB.clips[c.name] = T.AnimationClip.parse(c);
    const loader = new GLTFLoader(); status('Loading realistic people… 0/' + RB_FILES.length);
    for (const f of RB_FILES) {
      try {
        const text = await fetch(`./people/rb_${f}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
        const gltf = await new Promise((res, rej) => loader.parse(text, './people/', res, rej));
        gltf.scene.traverse(o => {
          if (o.isMesh) {
            o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false;
            for (const m of [o.material].flat()) { if (!m) continue; m.envMapIntensity = .55; if (m.name?.includes('opacity')) { m.transparent = true; m.depthWrite = false; m.alphaTest = .35; } }
          }
        });
        RB.libs.push({ object: gltf.scene, gender: f[0] }); status('Loading realistic people… ' + RB.libs.length + '/' + RB_FILES.length);
      } catch (e) { console.warn('Rocketbox person did not load', f, e); status('Person ' + f + ' failed: ' + (e?.message || e)); }
    }
    RB.ready = RB.libs.length > 0;
    if (RB.ready) { for (const w of wrappers) upgrade(w); status('Realistic people loaded (' + RB.libs.length + '/6)'); }
    return RB.ready;
  })().catch(e => { console.warn('Realistic people did not load; using mannequins', e); status('Realistic people failed to load: ' + (e?.message || e)); return false; });
  return RB.loading;
}

function parallelTraverse(a, b, cb) { cb(a, b); for (let i = 0; i < a.children.length; i++) parallelTraverse(a.children[i], b.children[i], cb); }
function cloneSkinned(source) {
  const srcOf = new Map(), cloneOf = new Map(), clone = source.clone();
  parallelTraverse(source, clone, (a, b) => { srcOf.set(b, a); cloneOf.set(a, b); });
  clone.traverse(n => {
    if (!n.isSkinnedMesh) return;
    const s = srcOf.get(n);
    n.skeleton = s.skeleton.clone(); n.bindMatrix.copy(s.bindMatrix);
    n.skeleton.bones = s.skeleton.bones.map(b => cloneOf.get(b));
    n.bind(n.skeleton, n.bindMatrix);
  });
  return clone;
}

/* ---------- building a person ---------- */
export function makePerson(T, index = 0) {
  THREE = T;
  const g = new T.Group();
  g.userData.index = index;
  g.userData.phase = index * 1.7;
  if (RB.ready) buildReal(g); else buildMannequin(g);
  wrappers.add(g);
  g.addEventListener('removed', () => wrappers.delete(g));
  return g;
}

function clearChildren(g) {
  while (g.children.length) { const c = g.children[0]; g.remove(c); c.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
}
function upgrade(g) { if (g.userData.rb) return; clearChildren(g); buildReal(g); }

function buildReal(g) {
  const T = THREE, i = g.userData.index;
  const lib = RB.libs[(i * 7 + 3) % RB.libs.length], sex = lib.gender;
  const inner = cloneSkinned(lib.object);
  const holder = new T.Group(); holder.add(inner); g.add(holder);
  const mixer = new T.AnimationMixer(inner);
  const walk = mixer.clipAction(RB.clips[sex + '_walk']), idle = mixer.clipAction(RB.clips[sex + '_idle']);
  walk.play(); idle.play(); walk.setEffectiveWeight(0); idle.setEffectiveWeight(1);
  idle.time = (i * 3.7) % idle.getClip().duration; walk.time = (i * .37) % walk.getClip().duration;
  const b = n => inner.getObjectByName('Bip01_' + n);
  const bones = { lt: b('L_Thigh'), lc: b('L_Calf'), lf: b('L_Foot'), rt: b('R_Thigh'), rc: b('R_Calf'), rf: b('R_Foot'), lu: b('L_UpperArm'), lfa: b('L_Forearm'), lh: b('L_Hand'), ru: b('R_UpperArm'), rfa: b('R_Forearm'), rh: b('R_Hand'), toe: b('L_Toe0'), rtoe: b('R_Toe0') };
  Object.assign(g.userData, { rb: true, holder, inner, mixer, walk, idle, bones, last: 0, w: 0 });
}

function personMaterial(T, color) { const m = new T.MeshStandardMaterial({ color, roughness: .86, metalness: .04 }); m.color.multiplyScalar(.74); return m; }
function buildMannequin(g) {
  const T = THREE, unit = UNIT, rig = new T.Group(); g.add(rig);
  const bodyMat = personMaterial(T, PERSON_PALETTE[g.userData.index % PERSON_PALETTE.length]), shadeMat = personMaterial(T, 0x7f888e);
  const legL = new T.Group(); legL.position.set(-unit * .09, unit * .39, 0);
  const legR = new T.Group(); legR.position.set(unit * .09, unit * .39, 0);
  for (const leg of [legL, legR]) {
    const limb = new T.Mesh(new T.CylinderGeometry(unit * .035, unit * .045, unit * .36, 8), shadeMat); limb.position.y = -unit * .18; leg.add(limb);
    const foot = new T.Mesh(new T.SphereGeometry(unit * .038, 8, 8), shadeMat); foot.scale.set(1, .72, 1.35); foot.position.set(0, -unit * .365, unit * .018); leg.add(foot);
    rig.add(leg);
  }
  const body = new T.Mesh(new T.SphereGeometry(unit * .18, 14, 12), bodyMat); body.scale.set(1, 1.34, .9); body.position.y = unit * .67; rig.add(body);
  const head = new T.Mesh(new T.SphereGeometry(unit * .125, 14, 12), bodyMat); head.position.y = unit * 1.05; rig.add(head);
  const armL = new T.Group(); armL.position.set(-unit * .17, unit * .76, 0);
  const armR = new T.Group(); armR.position.set(unit * .17, unit * .76, 0);
  for (const arm of [armL, armR]) { const limb = new T.Mesh(new T.SphereGeometry(unit * .042, 8, 8), shadeMat); limb.scale.set(1, 2.45, 1); limb.position.y = -unit * .11; arm.add(limb); rig.add(arm); }
  Object.assign(g.userData, { rb: false, rig, legL, legR, armL, armR, head, body, unit });
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
}

/* ---------- skeleton posing helpers (same approach as the check-in simulator) ---------- */
let _wA, _wB, _wD, _wQ, _wQ2, _wQd, _F, _R, _U, _t, _q;
function ensureTmp() { if (_wA) return; const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(); _wA = V(); _wB = V(); _wD = V(); _wQ = Q(); _wQ2 = Q(); _wQd = Q(); _F = V(); _R = V(); _U = V(); _t = V(); _q = Q(); }
function aimBone(b, c, dir) {
  if (!b || !c) return; b.getWorldPosition(_wA); c.getWorldPosition(_wB); _wB.sub(_wA); if (_wB.lengthSq() < 1e-10) return; _wB.normalize();
  _wQd.setFromUnitVectors(_wB, _wD.copy(dir).normalize()); b.getWorldQuaternion(_wQ); b.parent.getWorldQuaternion(_wQ2);
  b.quaternion.copy(_wQ2.invert().multiply(_wQd.multiply(_wQ))); b.updateMatrixWorld(true);
}
function frameOf(g) { g.getWorldQuaternion(_q); _F.set(0, 0, 1).applyQuaternion(_q); _R.set(-1, 0, 0).applyQuaternion(_q); _U.set(0, 1, 0).applyQuaternion(_q); }
const dirOf = (f, u, r) => _t.set(0, 0, 0).addScaledVector(_F, f).addScaledVector(_U, u).addScaledVector(_R, r);

function tick(g, moving, speed = 1) {
  const ud = g.userData, now = performance.now() / 1000, dt = ud.last ? Math.min(.1, now - ud.last) : 0; ud.last = now;
  ud.w += ((moving ? 1 : 0) - ud.w) * Math.min(1, dt * 6);
  ud.walk.setEffectiveWeight(ud.w); ud.idle.setEffectiveWeight(1 - ud.w); ud.walk.timeScale = speed;
  ud.holder.position.set(0, 0, 0); ud.mixer.update(dt); g.updateMatrixWorld(true);
}
// The Rocketbox idle rests a hand on a suitcase handle; with no luggage, let that arm hang naturally.
function relaxRightArm(g) { const B = g.userData.bones; ensureTmp(); frameOf(g); aimBone(B.ru, B.rfa, dirOf(.05, -1, .12)); aimBone(B.rfa, B.rh, dirOf(.18, -1, .04)); }

/* ---------- poses used by the sim ---------- */
export function walkPose(person, phase, gait = 1) {
  const ud = person.userData;
  if (ud.rb) { tick(person, true, gait); return; }
  const swing = Math.sin(phase) * .62 * gait, lift = Math.abs(Math.sin(phase)) * gait;
  ud.rig.position.set(0, lift * ud.unit * .03, 0);
  ud.legL.rotation.x = swing; ud.legR.rotation.x = -swing;
  ud.armL.rotation.set(-swing * .72, 0, 0); ud.armR.rotation.set(swing * .72, 0, 0);
  ud.body.rotation.set(0, 0, Math.sin(phase * 2) * .02 * gait); ud.head.rotation.set(0, 0, 0);
}

export function standPose(person, time = 0) {
  const ud = person.userData;
  if (ud.rb) { tick(person, false); if (ud.w < .5) relaxRightArm(person); return; }
  const idle = Math.sin(time * 1.6 + ud.phase);
  ud.rig.position.set(0, 0, 0); ud.legL.rotation.x = 0; ud.legR.rotation.x = 0;
  ud.armL.rotation.set(0, 0, -.05); ud.armR.rotation.set(0, 0, .05);
  ud.body.rotation.set(0, 0, idle * .01); ud.head.rotation.set(0, idle * .18, 0);
}

// Seated with the hip joints at the person's origin: thighs forward, shins down, hands on the lap;
// now and then the right hand comes up to point at the view.
export function seatPose(person, time = 0) {
  const ud = person.userData;
  if (ud.rb) {
    tick(person, false); ensureTmp(); frameOf(person); const B = ud.bones;
    aimBone(B.lt, B.lc, dirOf(1, -.06, -.12)); aimBone(B.rt, B.rc, dirOf(1, -.06, .12));
    aimBone(B.lc, B.lf, dirOf(.18, -1, -.03)); aimBone(B.rc, B.rf, dirOf(.18, -1, .03));
    aimBone(B.lf, B.toe, dirOf(1, -.15, 0)); aimBone(B.rf, B.rtoe, dirOf(1, -.15, 0));
    const k = Math.max(0, Math.sin(time * .5 + ud.phase)) ** 6;
    aimBone(B.lu, B.lfa, dirOf(.35, -.92, -.12)); aimBone(B.lfa, B.lh, dirOf(1, -.35, .25));
    aimBone(B.ru, B.rfa, dirOf(.35 + .5 * k, -.92 + .9 * k, .12 + .2 * k)); aimBone(B.rfa, B.rh, dirOf(1, -.35 + .6 * k, -.25 + .3 * k));
    B.lt.getWorldPosition(_wA); B.rt.getWorldPosition(_wB); _wA.add(_wB).multiplyScalar(.5); person.worldToLocal(_wA);
    ud.holder.position.set(-_wA.x, -_wA.y, -_wA.z); person.updateMatrixWorld(true);
    return;
  }
  const wave = Math.sin(time * .9 + ud.phase);
  ud.rig.position.set(0, -ud.unit * .39, ud.unit * .04);
  ud.legL.rotation.x = -1.52; ud.legR.rotation.x = -1.52; ud.body.rotation.set(.06, 0, 0);
  ud.armL.rotation.set(-.35, 0, -.12); ud.armR.rotation.set(wave > .55 ? -1.35 : -.35, 0, .12);
  ud.head.rotation.set(0, Math.sin(time * .4 + ud.phase) * .35, 0);
}
