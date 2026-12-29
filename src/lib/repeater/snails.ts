import { indexAngle, starCenter } from './indexing';
import { angle, motion, mod, TAU, type XY } from './train';

export type Channel = 'hour' | 'quarter' | 'minute';
export type Tone = 'low' | 'high';
export const channels: Channel[] = ['hour', 'quarter', 'minute'];

interface RackDesign {
  id: Channel;
  center: XY;
  pivot: XY;
  sign: number;
  // Angle between the arm and the pivot-to-centre line at the outermost step.
  outer: number;
  pitch: number;
  clearance: number;
  cuts: number[]; // blank depths in tooth pitches, in CCW order
  teeth: number;
  pallets: { tone: Tone; point: XY; offset: number }[];
}

export function cutSnail(spec: RackDesign, indexed = spec.id === 'hour') {
  const { pivot, center, sign, outer, pitch, clearance, cuts } = spec;
  const dx = pivot[0] - center[0], dy = pivot[1] - center[1];
  const length = Math.hypot(dx, dy), bearing = Math.atan2(dy, dx);
  const rest = outer + clearance + (spec.id === 'hour' ? pitch : 0);
  const step = TAU / cuts.length;
  // Point on the path of a probe of length L swinging around its pivot.
  // Both the step boundaries and the feeler follow this same circular arc.
  const radiusAt = (arm: number) => 2 * length * Math.sin(arm / 2);
  const azimuth = (arm: number) => bearing - sign * (Math.PI - arm) / 2;
  const zero = azimuth(0) - (indexed ? step / 2 : 0);
  const profile = cuts.map((cut, index) => {
    const arm = outer - pitch * cut;
    return { start: zero + index * step, radius: radiusAt(arm) };
  });
  const outline: XY[] = [];
  const point = (r: number, a: number): XY => [r * Math.cos(a), r * Math.sin(a)];
  const skew = (r: number) => sign * Math.asin(r / (2 * length));
  profile.forEach(({ start, radius }, i) => {
    const last = profile[mod(i - 1, profile.length)].radius;
    const divisions = Math.ceil(Math.abs(last - radius) / .045);
    for (let j = 0; j < divisions; ++j) {
      const r = last + (radius - last) * j / divisions;
      outline.push(point(r, start + skew(r)));
    }
    const resolution = Math.ceil(step * 108);
    for (let j = 0; j < resolution; ++j)
      outline.push(point(radius, start + skew(radius) + j * step / resolution));
  });

  const trips = spec.pallets.flatMap(({ tone, offset, point: [x, y] }) => {
    const a = Math.atan2(y - pivot[1], x - pivot[0]);
    const radius = Math.hypot(y - pivot[1], x - pivot[0]);
    return Array.from({ length: spec.teeth }, (_, i) => {
      const travel = clearance + pitch * (i + offset);
      return { tone, travel, radius, angle: a + sign * travel };
    });
  });
  return { ...spec, length, bearing, rest, radiusAt, azimuth, outline, profile, step, trips };
}

export const racks = {
  hour: cutSnail({
    id: 'hour', center: starCenter, pivot: [2.67, -.57], sign: -1,
    outer: .435, pitch: .024, clearance: .062, teeth: 12,
    cuts: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    pallets: [{ tone: 'low', point: [3.62, -4.83], offset: .5 }],
  }),
  quarter: cutSnail({
    id: 'quarter', center: [0, 0], pivot: [0, -2.91], sign: 1,
    outer: .642, pitch: .116, clearance: .09, teeth: 3,
    cuts: [0, 1, 2, 3],
    pallets: [
      { tone: 'high', point: [-3.57, -4.76], offset: .72 },
      { tone: 'low', point: [3.57, -4.76], offset: .28 },
    ],
  }),
  minute: cutSnail({
    id: 'minute', center: [0, 0], pivot: [-3.55, -.74], sign: 1,
    outer: .656, pitch: .03, clearance: .086, teeth: 14,
    cuts: Array.from({ length: 4 }, () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).flat(),
    pallets: [{ tone: 'high', point: [-3.62, -4.83], offset: .5 }],
  }),
};

export type Rack = typeof racks[Channel];
export type Positions = Record<Channel, number>;
export const positions = (): Positions => ({ hour: 0, quarter: 0, minute: 0 });

export function snails(driver: number): Positions {
  const cannon = angle(motion.cannon, driver);
  return { hour: indexAngle(cannon), quarter: cannon, minute: cannon };
}

// Local coordinates relative to the rack pivot. At zero travel this is the
// vertex of the knife edge. It follows a circle, not a radial straight line.
export function probeTip(rack: Rack, travel: number): XY {
  const a = rack.bearing + rack.sign * (rack.rest - travel);
  return [-rack.length * Math.cos(a), -rack.length * Math.sin(a)];
}

export function contact(rack: Rack, rotation: number) {
  // Intersect the moving tip with each concentric arc of the *drawn* snail.
  // Use a half-open angular interval so a step change has one owner.
  for (const { start, radius } of rack.profile) {
    const arm = 2 * Math.asin(radius / (2 * rack.length));
    const local = rack.azimuth(arm) - rotation - rack.sign * arm / 2;
    if (mod(local - start + 1e-10) < rack.step) return rack.rest - arm;
  }
  throw new Error('Open snail contour');
}

export function readContacts(rotations: Positions) {
  const result = positions();
  for (const id of channels) result[id] = contact(racks[id], rotations[id]);
  return result;
}

// Diagnostic scale only. The strike train receives angular travel, never counts.
export function graduation(id: Channel, travel: number) {
  return Math.max(0, Math.round((travel - racks[id].clearance) / racks[id].pitch));
}
