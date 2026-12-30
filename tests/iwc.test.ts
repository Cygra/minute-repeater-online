import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, BufferAttribute, Group, Line3, Mesh, Vector3 } from 'three';
import { labelBody, onRoute, routeIds, routeLabels } from '../src/lib/repeater/iwc/guides';
import { bells, gongRadius, hammerAngle, tails, tailRadius } from '../src/lib/repeater/iwc/hammers';
import { buildModule, pallets, probe } from '../src/lib/repeater/iwc/model';
import { unit, xy } from '../src/lib/repeater/iwc/plate';
import { clutch, display, train, winding } from '../src/lib/repeater/iwc/train';
import { arbor, axes, cams, comb, combinedAngle, gatheringPin, iwcWorks, lands, leverTravel, rollerEngagement, tip, turn } from '../src/lib/repeater/iwc/works';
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
    if (m===59) near(strikes.at(-1)!.time,17,.25);
  }
  const firstMinute = (m: number) => run(m).find(e => e.rack === 'minute')!.time;
  for (let i=1; i<4; i++) near(firstMinute(61+i*15),firstMinute(61),.015);
});

test('the IWC governor changes the cadence without changing barrel travel', () => {
  const r = new Repeater(iwcWorks);
  for (const [minute,travel] of [[59,4.11],[212,1.56],[476,3.06]]) {
    r.reset();
    r.setSlide(1,driver(minute));
    near(r.wind,travel);
  }
  near(iwcWorks.period.hour,.625);
  near(iwcWorks.period.quarter,5/6);
  near(iwcWorks.period.minute,5/12);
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
  for (const [a,b] of [...train,clutch,winding,display]) {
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

test('batched IWC surfaces keep their brushing coordinates and the gongs retain their striking radii', () => {
  for (const g of module3d.parts) {
    const [mesh] = g.children;
    assert.ok(mesh instanceof Mesh);
    for (const name of ['position','color','grain']) {
      const attribute: BufferAttribute = mesh.geometry.getAttribute(name);
      assert.equal(attribute.count,mesh.geometry.getAttribute('position').count);
      assert.ok(attribute.array.every(Number.isFinite),g.name + ' ' + name);
    }
  }
  for (const tone of ['low','high'] as const) {
    const gong = part(tone,12);
    const radii = vertices(gong).map(v => Math.hypot(v.x+gong.position.x,v.y+gong.position.y)/unit);
    near(Math.min(...radii),bells[tone].r-gongRadius,.001);
    near(Math.max(...radii),bells[tone].r+gongRadius,.001);
  }
});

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
      const z = id==='minute' ? 15 : -17;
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

test('the optional dial clears the module and reuses its meshes when toggled', () => {
  const m = new Movement(iwcWorks);
  const model = buildModule(m);
  const depth = (g: Group) => new Box3().setFromObject(g,true);
  const front = depth(model.root).max.z;
  const count = model.parts.length;
  assert.ok(!model.parts.some(g => g.name === 'dial' || g.name === 'crown'));
  m.dialVisible = true;
  model.update();
  const added = model.parts.slice(count);
  const [plate,hour,minute,seconds] = added.filter(g => g.name === 'dial');
  assert.ok(added.some(g => g.name === 'crown'));
  assert.ok(depth(plate).min.z > front);
  for (const spacing of [0,1]) {
    m.explosion = spacing;
    model.update();
    assert.ok(depth(seconds).max.z < depth(hour).min.z);
    assert.ok(depth(hour).max.z < depth(minute).min.z);
  }
  for (const visible of [false,true,false,true]) {
    m.dialVisible = visible;
    model.update();
    assert.equal(model.parts.length,count+added.length);
    assert.ok(added.every(g => g.visible === visible && g.parent === model.root));
  }
});

test('the dial follows the live train across the hour while the repeater finishes the previous reading', () => {
  const m = new Movement(iwcWorks);
  m.dialVisible = true;
  m.setTime(12*3600 + 58*60 + 59);
  const model = buildModule(m);
  const [,hour,minute,seconds] = model.parts.filter(g => g.name === 'dial');
  const checkTime = (time: number) => {
    model.update();
    near(hour.rotation.z,-TAU*time/43200);
    near(minute.rotation.z,-TAU*time/3600);
    near(seconds.rotation.z,-TAU*(time-60)/60);
  };
  const initialSeconds = seconds.rotation.z;
  m.adjust(60);
  checkTime(13*3600-1);
  near(seconds.rotation.z,initialSeconds);
  m.repeater.setSlide(1,m.driver);
  m.repeater.release(m.driver);
  const heard: Impact[] = [];
  const record = (e: Impact) => heard.push(e);
  m.advance(.5,record);
  m.paused = true;
  m.dialVisible = false;
  model.update();
  m.advance(2,record);
  m.dialVisible = true;
  checkTime(13*3600-.5);
  m.paused = false;
  m.advance(.75,record);
  checkTime(13*3600+.25);
  assert.ok(m.repeater.busy);
  m.advance(24,record);
  assert.equal(heard.map(e => e.tone === 'low' ? 'L' : 'H').join(''),sequence(59));
});

test('each annotated point belongs to a visible body on the chosen route', () => {
  for (const route of routeIds) {
    for (const label of routeLabels(route)) {
      const body = labelBody(module3d.parts,label);
      assert.ok(body && onRoute(body,route),route+' '+label.name);
      const [x,y] = body.userData.pivot;
      const anchor = new Vector3((label.at[0]-x)*unit,(y-label.at[1])*unit,0);
      assert.ok(new Box3().setFromPoints(vertices(body)).expandByScalar(.05).containsPoint(anchor),label.name);
    }
  }
});

test('winding meshes with z, then the shared rack stops while z continues and X runs at half speed', () => {
  const r = new Repeater(iwcWorks);
  for (const m of [59,61,239,256,180]) {
    const a = arbor(r), g = combinedAngle(r);
    r.setSlide(0,driver(m));
    near(arbor(r),a);
    near(combinedAngle(r),g);
    for (let i=1; i<=20; i++) {
      const before = r.governorAngle;
      r.setSlide(i/20,driver(m));
      near(leverTravel(r),-arbor(r)*winding[1].ratio);
      near(r.governorAngle,before);
      near(r.travel.minute,0);
    }
    const wound = arbor(r);
    near(rollerEngagement(r),0);
    r.release(driver(m));
    near(arbor(r),wound);
    const parked = -.1-.2*Math.floor(m%60/15);
    let sampleCount = 0;
    while (r.busy) {
      r.advance(.01,driver(m),()=>{});
      if (r.phase === 'minute') {
        near(rollerEngagement(r),1);
        near(combinedAngle(r),parked);
        const driveAngle = arbor(r)+.1*(m%15);
        near(driveAngle,2*r.travel.minute,.002);
        sampleCount++;
      }
    }
    assert.ok(sampleCount>20);
    near(arbor(r),-.1*(m%15));
    near(combinedAngle(r),parked);
  }
});

test('the minute tips face inward from the bow, and the hammer hooks are on different levels', () => {
  const rack = part('minuteRack',15), vs = vertices(rack);
  const [x,y] = pallets.minute.high;
  const radius = Math.hypot(x-axes.minute[0],y-axes.minute[1]);
  const a = Math.atan2(y-axes.minute[1],x-axes.minute[0]);
  for (const { travel } of iwcWorks.racks.minute.trips) {
    const at = a+travel;
    for (const [angle,r] of [[at,radius],[at-.025,radius+12]]) {
      nearest(vs,new Vector3(Math.cos(angle)*r*unit,-Math.sin(angle)*r*unit,2.5*unit));
    }
  }
  for (const z of [-11,15]) assert.equal(part('high',z).userData.pivot,axes.highPallet);
});

// Intersect each rocker with the pin on its hammer, using the rendered
// side-wall edge, not the function that computes the rocker angle.
test('the ends of the levers stay tangent to their hammer pins throughout the lift', () => {
  const r = clock.repeater;
  r.reset();
  for (const tone of ['low','high'] as const) {
    const pivot = tone === 'low' ? axes.lowPallet : axes.highPallet;
    const arm = module3d.parts.find(p => p.name===tone && p.userData.pivot===pivot &&
      Math.abs(p.userData.base-35*unit)<1e-6)!;
    const vs = vertices(arm);
    const edges: Line3[] = [];
    for (let i=0; i<vs.length; i+=3) {
      const tri = vs.slice(i,i+3);
      const top = tri.filter(p => Math.abs(p.z-3*unit)<1e-6);
      if (top.length===2 && tri.some(p=>p.z<0)) edges.push(new Line3(top[0],top[1]));
    }
    for (const explosion of [0,1]) {
      clock.explosion = explosion;
      for (const tension of [.1,.3,.5,.8,1]) {
        const lift = .18+.82*tension;
        r.hammers[tone].pallet = tension;
        r.hammers[tone].lift = lift;
        update();
        const pin = turn(tails[tone],axes[tone],hammerAngle(tone,lift));
        const p = arm.worldToLocal(new Vector3(...xy(pin),(35*clock.layerSpacing+3)*unit));
        const distance = Math.min(...edges.map(e => e.closestPointToPoint(p,true,new Vector3()).distanceTo(p)));
        near(distance/unit,tailRadius,.0001);
      }
    }
  }
  clock.explosion = 0;
  r.reset();
});

test('the gathering pin stays in the selected one of four comb gaps until G stops', () => {
  for (let q=0; q<=3; q++) {
    const r = new Repeater(iwcWorks);
    r.setSlide(1,driver(60+q*15));
    r.release(driver(60+q*15));
    r.phase = 'quarter';
    r.travel.hour = 0;
    for (let i=0; i<=100; i++) {
      r.travel.quarter = r.stops.quarter-q*comb.step*i/100;
      const p = turn(gatheringPin,axes.barrel,combinedAngle(r));
      const [x,y] = turn(p,axes.hand,r.travel.quarter);
      const radius = Math.hypot(x-axes.hand[0],y-axes.hand[1]);
      const theta = Math.atan2(y-axes.hand[1],x-axes.hand[0]);
      const offset = Math.abs(theta-comb.first-q*comb.step);
      assert.ok(offset+Math.asin(comb.pinRadius/radius)<comb.halfGap);
      assert.ok(radius-comb.pinRadius>comb.inner && radius+comb.pinRadius<comb.outer);
    }
  }
});
