// Coordinates on the dial plane. Positive angles are counterclockwise, +Z faces the dial.
export const TAU = Math.PI * 2;
export const mod = (x: number, cycle = TAU) => ((x % cycle) + cycle) % cycle;
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
export type XY = [number, number];

export interface Wheel {
  at: XY;
  teeth: number;
  module: number;
  radius: number;
  phase: number;
  ratio: number;
}

function wheel(at: XY, teeth: number, module: number, ratio = 1, phase = 0): Wheel {
  return { at, teeth, module, ratio, phase, radius: module * teeth / 2 };
}

// A tooth is centred on local +X. At the line of centres the sum of the two
// tooth phases must be a half-integer, so a tooth always enters a space.
export const meshes: [Wheel, Wheel][] = [];
function mesh(a: Wheel, teeth: number, bearing: number) {
  const d = a.radius + teeth * a.module / 2;
  const b = wheel(
    [a.at[0] + d * Math.cos(bearing), a.at[1] + d * Math.sin(bearing)],
    teeth, a.module, -a.ratio * a.teeth / teeth,
    bearing + Math.PI - (Math.PI - (bearing - a.phase) * a.teeth) / teeth,
  );
  meshes.push([a, b]);
  return b;
}

function compound(a: Wheel, teeth: number, module: number) {
  return wheel(a.at, teeth, module, a.ratio);
}

const center: XY = [0, 0];
const barrelPinion = wheel(center, 12, .077);
const barrel = mesh(barrelPinion, 96, 2.42);
const centerWheel = compound(barrelPinion, 84, .08);
const secondsY = -4.95;
const first = (84 + 14) * .08 / 2;
const second = (120 + 12) * .06 / 2;
const thirdPinion = mesh(centerWheel, 14, -Math.PI / 2 -
  Math.acos((first ** 2 + secondsY ** 2 - second ** 2) / (-2 * first * secondsY)));
const third = compound(thirdPinion, 120, .06);
const fourthPinion = mesh(third, 12, Math.atan2(secondsY - third.at[1], -third.at[0]));
const fourth = compound(fourthPinion, 72, .071);
const escapePinion = mesh(fourth, 12, .21);
export const going = { barrel, barrelPinion, centerWheel, thirdPinion, third, fourthPinion, fourth, escapePinion };

const cannon = wheel(center, 16, .108);
const minuteWheel = mesh(cannon, 48, .38);
const hourPinion = compound(minuteWheel, 12, 2 * (cannon.radius + minuteWheel.radius) / 60);
const hours = mesh(hourPinion, 48, .38 + Math.PI);
const setting = mesh(minuteWheel, 24, -.34);
export const motion = { cannon, minuteWheel, hourPinion, hours, setting };

const spring = wheel([-5.68, .27], 50, .1);
const fastPinion = mesh(spring, 12, 1.23);
const fast = compound(fastPinion, 42, .095);
const fasterPinion = mesh(fast, 12, .81);
const faster = compound(fasterPinion, 38, .086);
const governor = mesh(faster, 12, .21);
export const strike = { spring, fastPinion, fast, fasterPinion, faster, governor };
export const winding = compound(spring, 16, .108);
export const SLIDE_LENGTH = 3.15;

export const angle = (w: Wheel, driver: number) => w.phase + driver * w.ratio;

// Involute flanks with short relieved tips and a small amount of backlash.
// 25 degrees accommodates the 12-tooth pinions without a deep undercut.
export const pressure = 25 * Math.PI / 180;
export function toothOutline({ teeth, module: m, radius: r }: Wheel) {
  const root = r - m * 1.2, tip = r + m * .94, base = r * Math.cos(pressure);
  const step = TAU / teeth;
  const involute = (a: number) => Math.tan(a) - a;
  const half = (radius: number) => step * .237 + involute(pressure)
    - involute(Math.acos(Math.min(1, base / radius)));
  const pts: XY[] = [];
  const put = (radius: number, a: number) => pts.push([radius * Math.cos(a), radius * Math.sin(a)]);
  for (let t = 0; t < teeth; t++) {
    const a = step * t;
    const foot = Math.max(root, base);
    if (root < base) put(root, a - half(foot));
    for (let i = 0; i <= 4; i++) {
      const rr = foot + (tip - foot) * i / 4;
      put(rr, a - half(rr));
    }
    for (let i = 4; i >= 0; i--) {
      const rr = foot + (tip - foot) * i / 4;
      put(rr, a + half(rr));
    }
    if (root < base) put(root, a + half(foot));
  }
  return pts;
}
