import { mod, TAU, type XY } from './train';

// One pin on the minute sleeve picks up the trailing flank of a star tooth.
// The jumper takes over at half pitch and seats the next valley on the hour.
export const starCenter: XY = [3.05, 3.27];
const centers = Math.hypot(...starCenter);
const pitch = TAU / 12;
const root = 1.43, tip = 1.88, halfWidth = .19;
export const pinRadius = .084;
export const pinOrbit = 2.66;
export const pinBearing = Math.atan2(starCenter[1], starCenter[0]);
const polar = (r: number, a: number): XY => [r * Math.cos(a), r * Math.sin(a)];

// Offset a straight flank by the pin radius. Near the end of the flank
// the centre of the round pin follows a circle about the tooth vertex.
const slope = Math.atan2(root * Math.sin(halfWidth), tip - root * Math.cos(halfWidth));
const offset = tip * Math.sin(slope) + pinRadius;
const tangent = Math.hypot(tip + pinRadius * Math.sin(slope), pinRadius * Math.cos(slope));
function contactWidth(distance: number) {
  if (distance >= tip + pinRadius) return 0;
  if (distance < tangent) return Math.asin(offset / distance) - slope;
  return Math.acos(Math.min(1, (tip ** 2 + distance ** 2 - pinRadius ** 2) / (2 * tip * distance)));
}

const lead = contactWidth(centers - pinOrbit) - pitch / 2;
const firstTooth = pinBearing + Math.PI + lead;
export const starOutline = Array.from({ length: 12 }, (_, i) => {
  const a = firstTooth + i * pitch;
  return [polar(root, a - halfWidth), polar(tip, a), polar(root, a + halfWidth)];
}).flat();

export function indexAngle(cannon: number) {
  const turn = Math.floor(-cannon / TAU + 1e-12);
  const detent = turn * pitch;
  const remaining = (turn + 1) * TAU + cannon;
  if (remaining >= Math.PI) return detent;
  const x = centers - pinOrbit * Math.cos(remaining), y = pinOrbit * Math.sin(remaining);
  const distance = Math.hypot(x, y);
  if (distance >= tip + pinRadius) return detent;
  return detent + Math.max(0, contactWidth(distance) - Math.atan2(y, x) - lead);
}

// Place the jumper pivot on the perpendicular bisector of its two end
// positions, so the roller reaches the tooth crest at the half-pitch point.
const valley = firstTooth - 4.5 * pitch;
const seated = root * Math.cos(pitch / 2 - halfWidth) + pinRadius;
const middle = (seated + tip + pinRadius) / 2;
const span = 1.35;
const limit = Math.atan((middle - seated) / span);
const pivot = polar(Math.hypot(middle, span), valley - Math.atan2(span, middle));
export const jumperPivot: XY = [starCenter[0] + pivot[0], starCenter[1] + pivot[1]];
const leverLength = Math.hypot(span, middle - seated);
export const jumperArm = polar(leverLength, valley + Math.PI / 2);

export function jumperAngle(star: number) {
  const lift = mod(star, pitch);
  if (lift < 1e-10 || pitch - lift < 1e-10) return limit;
  // Solve on the pivot arc for the first position clear of the passing tooth.
  let clear = -limit, blocked = limit;
  for (let i = 0; i < 18; i++) {
    const a = (clear + blocked) / 2;
    const x = middle - Math.sin(a) * leverLength;
    const y = Math.cos(a) * leverLength - span;
    const r = Math.hypot(x, y);
    const separation = Math.abs(mod(Math.atan2(y,x) - lift, pitch) - pitch / 2);
    // The short flat between adjacent teeth turns under the roller too.
    const floorDistance = x * Math.cos(lift) + y * Math.sin(lift);
    if (separation < contactWidth(r) || floorDistance < seated) blocked = a;
    else clear = a;
  }
  return clear;
}
