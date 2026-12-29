import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Line3, Mesh, Vector3 } from 'three';
import { Movement } from '../src/lib/repeater/mechanism';
import { buildWatch } from '../src/lib/repeater/model';
import {
  indexAngle, jumperAngle, jumperArm, jumperPivot, pinBearing, pinOrbit, pinRadius, starCenter, starOutline,
} from '../src/lib/repeater/indexing';
import { channels, racks } from '../src/lib/repeater/snails';
import { layers, rimHeight } from '../src/lib/repeater/readers';

const clock = new Movement();
const watch = buildWatch(clock);

function update() {
  watch.update();
  watch.root.updateMatrixWorld(true);
}

function part(name: string, z: number, x: number) {
  const group = watch.parts.find(p => p.name === name && p.userData.base === z && Math.abs(p.position.x - x) < 1e-6);
  assert.ok(group, name);
  return group;
}

// Extract edges from the actual triangulated surfaces after batching. No
// calls to the contact solver or to the analytical tip path in these checks.
function triangles(group: Group, visit: (points: Vector3[]) => void) {
  for (const obj of group.children) {
    assert.ok(obj instanceof Mesh);
    const pos = obj.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      visit([0,1,2].map(j => new Vector3().fromBufferAttribute(pos, i + j)));
    }
  }
}

function findRim(cam: Group) {
  const edges: Line3[] = [];
  triangles(cam, points => {
    const top = points.filter(p => Math.abs(p.z - rimHeight) < 1e-6);
    if (top.length === 2 && points.some(p => p.z < 0) && top[0].length() > .61)
      edges.push(new Line3(top[0], top[1]));
  });
  assert.ok(edges.length > 100);
  return edges;
}

function findBladeTip(lever: Group) {
  const tips = new Map<string, Vector3>();
  triangles(lever, points => {
    for (const p of points) {
      if (Math.abs(p.z - rimHeight) < 1e-6 && p.length() > 1) tips.set(p.toArray().join(), p);
    }
  });
  assert.equal(tips.size, 1);
  return [...tips.values()][0];
}

test('each rendered knife edge seats on the actual rim at all 720 readings, assembled and exploded', () => {
  const readers = channels.map(id => {
    const cam = part(id + 'Cam', layers[id], racks[id].center[0]);
    const lever = part(id + 'Rack', layers[id], racks[id].pivot[0]);
    const edges = findRim(cam), tip = findBladeTip(lever), closest = new Vector3();
    return { id, gap() {
      const p = cam.worldToLocal(lever.localToWorld(tip.clone()));
      let gap = Infinity;
      for (const line of edges) {
        line.closestPointToPoint(p, true, closest);
        gap = Math.min(gap, closest.distanceTo(p));
      }
      return gap;
    }};
  });
  for (const explosion of [0, 1]) {
    clock.explosion = explosion;
    for (let m = 0; m < 720; ++m) {
      for (const s of [0, 29.375, 59.999]) {
        clock.repeater.reset();
        clock.setTime(m * 60 + s);
        clock.repeater.setSlide(1);
        clock.repeater.release(clock.driver);
        clock.advance(.24, () => assert.fail('impact on the drop stroke'));
        update();
        for (const reader of readers) {
          const gap = reader.gap();
          assert.ok(gap < .00003, `${reader.id} gap ${gap} at minute ${m} + ${s}s`);
        }
      }
    }
    clock.repeater.reset();
    update();
    for (const reader of readers) assert.ok(reader.gap() > .1, reader.id + ' must clear at rest');
  }
});

test('the minute arbor, sleeve and star arbor physically span their mating planes', () => {
  for (const explosion of [0, .5, 1]) {
    clock.explosion = explosion;
    update();
    for (const [name, x, bottom, top] of [
      ['cannon', 0, layers.cannon, layers.minuteHand],
      ['cannon', 0, layers.star, layers.minute],
      ['hourIndex', racks.hour.center[0], -.048, layers.hour],
    ] as const) {
      const group = part(name, (bottom + top) / 2, x);
      const bounds = new Box3().setFromObject(group, true);
      assert.ok(bounds.min.z <= bottom * clock.layerSpacing + 1e-6);
      assert.ok(bounds.max.z >= top * clock.layerSpacing - 1e-6);
      assert.ok(Math.abs(bounds.getCenter(new Vector3()).x - x) < 1e-6);
    }
  }
});

test('teaching stops before the first impact and resumes the same physical stroke', () => {
  const m = new Movement();
  m.setTime(3 * 3600 + 32 * 60);
  const heard: string[] = [];
  const hit = (event: { tone: string }) => heard.push(event.tone);
  m.repeater.start(true);
  m.advance(1, hit);
  assert.equal(m.repeater.phase, 'read');
  assert.equal(m.paused, true);
  for (const id of channels) assert.equal(m.repeater.touching(id), true);
  const frozen = m.seconds;
  assert.ok(Math.abs(frozen - (3 * 3600 + 32 * 60) - m.repeater.elapsed) < 1e-8);
  m.advance(25, hit);
  assert.equal(m.seconds, frozen);
  assert.deepEqual(heard, []);
  m.paused = false;
  m.advance(25, hit);
  assert.equal(m.repeater.busy, false);
  assert.equal(heard.map(t => t[0]).join(''), 'lllhlhlhh');
  for (const id of channels) assert.equal(m.repeater.touching(id), false);
});

test('the hourly pin drives one flank and the spring roller follows the star at every beat', () => {
  const edges = starOutline.map(([x,y], i) => {
    const [u,v] = starOutline[(i + 1) % starOutline.length];
    return new Line3(new Vector3(x,y,0), new Vector3(u,v,0));
  });
  const origin = new Vector3(...starCenter, 0);
  const axis = new Vector3(0,0,1);
  const closest = new Vector3();
  function gap(point: Vector3, angle: number) {
    point.sub(origin).applyAxisAngle(axis, -angle);
    let distance = Infinity;
    for (const edge of edges) {
      edge.closestPointToPoint(point, true, closest);
      distance = Math.min(distance, closest.distanceTo(point));
    }
    return distance - pinRadius;
  }
  let previous = 0, engaged = 0;
  for (let beat = 0; beat <= 14400; beat++) {
    const cannon = -2 * Math.PI * beat / 14400;
    const angle = indexAngle(cannon);
    const pin = new Vector3(pinOrbit,0,0).applyAxisAngle(axis, cannon + pinBearing);
    const roller = new Vector3(...jumperArm, 0).applyAxisAngle(axis, jumperAngle(angle))
      .add(new Vector3(...jumperPivot, 0));
    const clearance = gap(pin, angle);
    assert.ok(clearance > -1e-8);
    assert.ok(Math.abs(gap(roller, angle)) < .000002);
    assert.ok(angle >= previous);
    if (beat < 14400 && angle > previous) {
      assert.ok(Math.abs(clearance) < 1e-8);
      engaged++;
    }
    if (beat === 14399) assert.ok(Math.abs(angle - Math.PI / 12) < .001);
    previous = angle;
  }
  assert.ok(engaged > 0);
  assert.ok(Math.abs(previous - Math.PI / 6) < 1e-8);
});
