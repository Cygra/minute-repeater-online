import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Line3, Mesh, Vector3 } from 'three';
import { bells, hammerAngle } from '../src/lib/repeater/iwc/hammers';
import { buildModule, pallets, probe } from '../src/lib/repeater/iwc/model';
import { unit, xy } from '../src/lib/repeater/iwc/plate';
import { clutch, train } from '../src/lib/repeater/iwc/train';
import { axes, cams, iwcWorks, lands, tip, turn } from '../src/lib/repeater/iwc/works';
import { Movement, Repeater, type Impact } from '../src/lib/repeater/mechanism';
import { channels, type Tone } from '../src/lib/repeater/snails';
import { angle, mod, TAU, type XY } from '../src/lib/repeater/train';

const near = (actual: number, expected: number, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual-expected) < tolerance, `${actual} ≠ ${expected}`);
const driver = (m: number) => -m*TAU/60;
const fail = () => assert.fail('unintended hammer strike');
const sequence = (m: number) =>
  'L'.repeat(Math.floor(m/60) || 12) + 'HL'.repeat(Math.floor(m%60/15)) + 'H'.repeat(m%15);

function run(m: number) {
  const r = new Repeater(iwcWorks);
  const strikes: Impact[] = [];
  r.setSlide(1,driver(m));
  r.release(driver(m));
  r.advance(25,driver(m),e => strikes.push(e));
  assert.equal(r.phase,'idle');
  near(r.wind,0);
  return strikes;
}

test('IWC transmission turns once per 90 minutes, indexes every quarter and holds until the boundary', () => {
  near(cams(driver(90)).minute,-TAU);
  near(cams(driver(180)).quarter,TAU);
  near(cams(driver(720)).hour,-TAU);
  for (let m=-720; m<=1440; m++) {
    const a = iwcWorks.readContacts(cams(driver(m)));
    const b = iwcWorks.readContacts(cams(driver(m+59.999/60)));
    for (const id of channels) near(a[id],b[id]);
    const t = mod(m,720);
    assert.deepEqual(channels.map(id => iwcWorks.graduation(id,a[id])),
      [Math.floor(t/60) || 12,Math.floor(t%60/15),t%15]);
  }
});

test('all 720 IWC readings trip the two hammers in order, with a constant quarter interval', () => {
  for (let m=0; m<720; m++) {
    const strikes = run(m);
    assert.equal(strikes.map(e => e.tone === 'low' ? 'L':'H').join(''),sequence(m),String(m));
    if (m===59) near(strikes.at(-1)!.time,20,1);
  }
  const firstMinute = (m: number) => run(m).find(e => e.rack === 'minute')!.time;
  for (let i=1; i<4; i++) near(firstMinute(61+i*15),firstMinute(61),.015);
});

test('IWC stroke interlock and counter depth govern the strikes', () => {
  const r = new Repeater(iwcWorks);
  r.setSlide(.999,driver(59));
  assert.ok(r.travel.hour>0 && !r.travel.minute);
  r.release(driver(59));
  r.advance(1,driver(59),fail);
  near(r.travel.hour,0);
  near(r.governorAngle,0);
  assert.equal(r.busy,false);
  const p = lands[3].points[0];
  try {
    lands[3].points[0] = lands[9].points[0];
    assert.equal(run(63).filter(e => e.rack==='minute').length,9);
  } finally { lands[3].points[0]=p; }
});

test('the same reading survives 12:59:59, pause, slow motion and reset', () => {
  const m = new Movement(iwcWorks);
  m.setTime(12*3600+3599);
  const r = m.repeater;
  r.start(true);
  m.advance(2,fail);
  assert.ok(m.paused && channels.every(id => r.touching(id)));
  const frozen = m.seconds;
  m.advance(60,fail);
  near(m.seconds,frozen);
  m.paused = false;
  m.slow = true;
  const heard: Tone[] = [];
  m.advance(240,e => heard.push(e.tone));
  assert.equal(heard.length,32);
  r.reset();
  assert.equal(r.works,iwcWorks);
  assert.equal(iwcWorks.graduation('hour',iwcWorks.readContacts(m.cams).hour),1);
});

test('IWC gear pairs share pitch and phase, shoes meet the inner gong surface only on impact', () => {
  for (const [a,b] of [...train,clutch]) {
    const dx = b.at[0]-a.at[0], dy = b.at[1]-a.at[1], line = Math.atan2(dy,dx);
    near(a.module,b.module);
    near(a.radius+b.radius,Math.hypot(dx,dy));
    for (const t of [0,.17,3.06])
      near(mod((line-angle(a,t))*a.teeth+(line+Math.PI-angle(b,t))*b.teeth),Math.PI);
  }
  for (const tone of ['low','high'] as const) {
    const bell = bells[tone];
    const gap = (lift: number) => {
      const [x,y] = turn(bell.shoe,axes[tone],hammerAngle(tone,lift));
      return bell.r-9.5-Math.hypot(x-axes.gongs[0],y-axes.gongs[1]);
    };
    near(gap(0),0);
    assert.ok(gap(.18)>1 && gap(1)>gap(.18));
  }
});

const clock = new Movement(iwcWorks);
const module3d = buildModule(clock);
function update() {
  module3d.update();
  module3d.root.updateMatrixWorld(true);
}
function part(id: string, z: number) {
  const g = module3d.parts.find(g => g.name===id && Math.abs(g.userData.base-z*unit)<1e-7 && !g.userData.shaft);
  assert.ok(g,id);
  return g;
}

// Work on the batched, triangulated metal, independently of the cut profiles.
function vertices(g: Group) {
  const mesh = g.children[0];
  assert.ok(mesh instanceof Mesh);
  const pos = mesh.geometry.getAttribute('position');
  return Array.from({length:pos.count},(_,i) => new Vector3().fromBufferAttribute(pos,i));
}
function nearest(vs: Vector3[], p: Vector3) {
  const closest = vs.reduce((a,b) => a.distanceToSquared(p)<b.distanceToSquared(p) ? a : b);
  near(closest.distanceTo(p),0,1e-5);
  return closest;
}
function rim(g: Group) {
  const vs = vertices(g), edges: Line3[] = [];
  for (let i=0; i<vs.length; i+=3) {
    const tri = vs.slice(i,i+3);
    const top = tri.filter(p => Math.abs(p.z-2.5*unit)<1e-6);
    if (top.length===2 && tri.some(p => p.z<0)) edges.push(new Line3(top[0],top[1]));
  }
  assert.ok(edges.length>40);
  return edges;
}

test('the three physical feelers meet the drawn lands, also in exploded view', () => {
  const z = { hour:-4, quarter:0, minute:22 };
  clock.repeater.reset();
  update();
  const readers = channels.map(id => {
    const cam = part(id+'Cam',z[id]);
    const arm = part(id==='hour' ? 'slide' : id+'Rack',z[id]);
    const from = new Vector3(...xy(tip(id,0)),(z[id]+2.5)*unit);
    const pin = nearest(vertices(arm),arm.worldToLocal(from)), edges = rim(cam);
    return {id,cam,arm,pin,edges};
  });
  for (const explosion of [0,1]) {
    clock.explosion = explosion;
    for (let m=0; m<720; m++) {
      const r = clock.repeater;
      r.reset();
      clock.setTime(m*60+29);
      r.setSlide(1,clock.driver);
      r.release(clock.driver);
      clock.advance(.25,fail);
      update();
      for (const { id,cam,arm,pin,edges } of readers) {
        const world = arm.localToWorld(pin.clone());
        near(world.distanceTo(new Vector3(...probe(id,r.travel[id],clock.layerSpacing))),0,1e-5);
        const local = cam.worldToLocal(world), tmp = new Vector3();
        assert.ok(edges.some(e => e.closestPointToPoint(local,true,tmp).distanceTo(local)<.0001),id+' '+m);
      }
    }
  }
});

test('the shared rack and the minute rack place a tooth at each physical pallet crossing', () => {
  clock.explosion=0;
  for (const m of [14,29,44,59]) {
    const r = clock.repeater;
    r.reset();
    clock.setTime(m*60);
    r.setSlide(1,clock.driver);
    r.release(clock.driver);
    clock.advance(.3,fail);
    for (const id of channels) {
      const z = id==='minute' ? -25 : -17;
      const rack = part(id==='minute' ? 'minuteRack' : 'hourRack',z);
      const vs = vertices(rack);
      const trips = iwcWorks.racks[id].trips.filter(t => t.travel<=r.stops[id]);
      for (const t of trips) {
        r.phase=id;
        r.travel[id]=t.travel;
        update();
        const at = (pallets[id] as Partial<Record<Tone,XY>>)[t.tone]!;
        const h = z+(id==='quarter' && t.tone==='high' ? 6 : 0);
        const target = new Vector3(...xy(at),(h+2.5)*unit);
        nearest(vs,rack.worldToLocal(target));
      }
      r.travel[id]=0;
    }
  }
});

test('each of the six arm tips sweeps the physical counter face through its entire quarter', () => {
  clock.repeater.reset();
  clock.setTime(0);
  clock.explosion = 0;
  update();
  const wheel = part('cannon',39), follower = part('minuteCam',39);
  const vs = vertices(wheel), edges = rim(follower), tmp = new Vector3();
  for (let arm=0; arm<6; arm++) {
    const pt = turn([567,399],axes.minute,arm*TAU/6);
    const tip = nearest(vs,new Vector3((pt[0]-axes.minute[0])*unit,(axes.minute[1]-pt[1])*unit,2.5*unit));
    for (let s=0; s<900; s+=5) {
      clock.setTime(arm*900+s);
      update();
      const local = follower.worldToLocal(wheel.localToWorld(tip.clone()));
      assert.ok(edges.some(edge => edge.closestPointToPoint(local,true,tmp).distanceTo(local)<.0005),
        'arm '+arm+' second '+s);
    }
  }
});
