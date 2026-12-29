import assert from 'node:assert/strict';
import test from 'node:test';
import { Movement, Repeater, type Impact } from '../src/lib/repeater/mechanism';
import { clutch, train } from '../src/lib/repeater/iwc/train';
import { channels, contact, racks, snails } from '../src/lib/repeater/snails';
import { angle, going, meshes, mod, motion, TAU, toothOutline, type XY } from '../src/lib/repeater/train';

const near = (value: number, target: number, tolerance = 1e-8) =>
  assert.ok(Math.abs(value - target) < tolerance, `${value} ≠ ${target}`);

function run(driver: number, progress = 1) {
  const r = new Repeater();
  const events: Impact[] = [];
  r.setSlide(progress);
  r.release(driver);
  r.advance(25, driver, e => events.push(e));
  assert.equal(r.phase, 'idle');
  near(r.wind, 0);
  return events;
}

test('all 720 readings produce the expected physical impacts on both gongs', () => {
  for (let m = 0; m < 720; m++) {
    const expected = 'L'.repeat(Math.floor(m / 60) || 12) + 'HL'.repeat(Math.floor(m % 60 / 15)) + 'H'.repeat(m % 15);
    const hits = run(-m * TAU / 60);
    assert.equal(hits.map(e => e.tone === 'low' ? 'L' : 'H').join(''), expected, String(m));
    for (let i = 1; i < hits.length; i++) assert.ok(hits[i].time - hits[i-1].time > .16);
  }
});

test('each minute starts on its step, stays there to the last millisecond and wraps both ways', () => {
  for (let m = -720; m <= 1440; m++) {
    const a = snails(-m * TAU / 60), b = snails(-(m * 60 + 59.999) * TAU / 3600);
    for (const id of channels) {
      const rack = racks[id];
      const travel = contact(rack, a[id]);
      near(contact(rack, b[id]), travel);
      const arm = rack.rest - travel;
      const r = rack.radiusAt(arm);
      assert.ok(rack.outline.some(([x, y]) => Math.abs(Math.hypot(x, y) - r) < 1e-8));
    }
  }
});

test('a partial wind cannot strike, and no pallet trips on the outward stroke', () => {
  assert.equal(run(0, .999).length, 0);
  const r = new Repeater();
  r.start();
  r.advance(.75, 0, () => assert.fail('early strike'));
  assert.ok(r.locked);
});

test('physical probe depth, not the time, controls the number of strikes', () => {
  const step = racks.minute.profile[3], original = step.radius;
  try {
    step.radius = racks.minute.profile[9].radius;
    assert.equal(run(-TAU * 3 / 60).filter(x => x.rack === 'minute').length, 9);
  } finally { step.radius = original; }
});

test('matched pitch circles, constant tooth-to-space phase and train ratios', () => {
  for (const [a,b] of meshes) {
    const x = b.at[0] - a.at[0], y = b.at[1] - a.at[1], line = Math.atan2(y, x);
    near(Math.hypot(x, y), a.radius + b.radius);
    near(a.module, b.module);
    near(a.teeth * a.ratio, -b.teeth * b.ratio);
    for (const t of [-Math.PI, 0, .21, 42, 153]) {
      near(mod((line - angle(a,t)) * a.teeth + (line + Math.PI - angle(b,t)) * b.teeth), Math.PI);
    }
  }
  near(going.fourth.ratio, 60);
  near(going.escapePinion.ratio, -360);
  near(motion.hours.ratio, 1/12);
});

test('time setting, pause, slow motion and a quarter boundary during striking', () => {
  const m = new Movement();
  m.setTime(12 * 3600 + 3599.95);
  const r = m.repeater, hits: Impact[] = [];
  r.setSlide(1);
  r.release(m.driver);
  m.adjust(-60);
  m.slow = true;
  m.advance(10, e => hits.push(e));
  near(r.elapsed, 1);
  m.paused = true;
  m.advance(1, () => assert.fail());
  near(r.elapsed, 1);
  m.paused = false;
  m.advance(150, e => hits.push(e));
  assert.equal(hits.length, 32);
  assert.equal(r.busy, false);
});

test('the regulator pays out one escape half-tooth per beat and rewinds without jumping', () => {
  const m = new Movement();
  m.setTime(0);
  const initial = m.going.reserve;
  m.advance(.24, () => assert.fail());
  near(m.trainAngle, 0);
  m.advance(.01, () => assert.fail());
  near(m.trainAngle * going.escapePinion.ratio, TAU / 40);
  near(initial - m.going.reserve, m.trainAngle * going.barrel.ratio);
  m.advance(64 * 3600, () => assert.fail());
  near(m.trainAngle, -TAU * (64 + .25/3600));
  near(m.going.reserve, initial - TAU / (8*14400));
  m.adjust(7200);
  near(m.running, 64 * 3600 + .25);
  m.setTime(36917);
  near(mod(m.trainAngle * going.fourth.ratio), mod(-17 * TAU / 60));
});

// Test the actual generated contours independently of the phase formula.
// Transform vertices of both wheels into their mate's frame over a rolling pitch.
test('no teeth penetrate their mate over a full mesh cycle', () => {
  function inside(x: number, y: number, polygon: XY[]) {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [u,v] = polygon[i], [p,q] = polygon[j];
      if ((v > y) !== (q > y) && x < (p-u)*(y-v)/(q-v)+u) hit = !hit;
    }
    return hit;
  }
  for (const pair of [...meshes, ...train, clutch]) {
    for (const [a, b] of [pair, [pair[1], pair[0]]]) {
      const vertices = toothOutline(a), mate = toothOutline(b);
      for (let step = 0; step < 24; ++step) {
        const driver = TAU * step / (24 * a.teeth * a.ratio);
        const u = angle(a,driver), v = angle(b,driver);
        const cos = Math.cos(u), sin = Math.sin(u);
        for (const [x,y] of vertices) {
          const dx = a.at[0] - b.at[0] + x*cos - y*sin;
          const dy = a.at[1] - b.at[1] + y*cos + x*sin;
          if (dx*dx + dy*dy > (b.radius + b.module) ** 2) continue;
          const collision = inside(dx*Math.cos(v)+dy*Math.sin(v), dy*Math.cos(v)-dx*Math.sin(v), mate);
          assert.ok(!collision, `${a.teeth} / ${b.teeth} at step ${step}`);
        }
      }
    }
  }
});

test('crown sets the cannon independently, then both advance on the same beat', () => {
  const m = new Movement();
  m.setTime(59.95);
  const before = m.trainAngle;
  m.adjust(15 * 60);
  near(m.trainAngle, before);
  near(m.driver - before, -TAU / 4);
  m.advance(.12, () => assert.fail());
  near(m.driver - m.trainAngle, -TAU / 4);
  near(m.driver, -16 * TAU / 60);
  m.adjust(-60);
  near(m.driver, -TAU / 4);
  near(contact(racks.minute, m.cams.minute), racks.minute.clearance);
});
