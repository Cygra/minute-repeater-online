// IWC dial-side module. Coordinates are in the 1408 × 1166 plan, clockwise
// positive. Only the drawing adapter converts to Three's right-handed frame.
import { contact, cutSnail, probeTip, type Channel, type Positions, type Tone } from '../snails';
import { mod, TAU, type XY } from '../train';

export const axes = {
  minute: [555,501], counter: [457,315], quarter: [562,409], hour: [375,613],
  wind: [223,523], hand: [658,329], barrel: [675,456], low: [972,309], high: [1080,618],
  lowPallet: [730,343], highPallet: [803,412], free: [895,367], second: [932,495],
  third: [869,677], fly: [917,782], gongs: [652,591],
} satisfies Record<string, XY>;

export function turn([x,y]: XY, [u,v]: XY, a: number): XY {
  const c = Math.cos(a), s = Math.sin(a);
  return [u + (x-u)*c - (y-v)*s, v + (x-u)*s + (y-v)*c];
}

export function radial([x,y]: XY, r: number, a: number): XY {
  return [x + r*Math.cos(a), y + r*Math.sin(a)];
}

// Watkins, The Repeater, figs. 108–109. Six fingers advance a 12-point
// quarter star. Three fingers on its arbor in turn advance the hour star.
// Model the jumper's snap as instantaneous, with the new land owning the edge.
const sector = TAU / 6;
const index = TAU / 12;
export function cams(driver: number): Positions {
  const minute = driver * 2 / 3;
  const quarters = Math.floor(-minute / sector + 1e-10);
  return { minute, quarter: quarters * index, hour: -Math.floor(quarters / 4) * index };
}

const hour = cutSnail({
  id: 'hour', center: axes.hour, pivot: axes.wind, sign: -1, outer: .37, pitch: .015, clearance: .043,
  cuts: [11,0,1,2,3,4,5,6,7,8,9,10], teeth: 12, pallets: [],
});
const quarter = cutSnail({
  id: 'quarter', center: axes.quarter, pivot: axes.hand, sign: 1, outer: .49, pitch: .047, clearance: .055,
  cuts: [0,3,2,1, 0,3,2,1, 0,3,2,1], teeth: 3, pallets: [],
}, true);

// The six smooth arms are NOT stepped snails. A curved follower converts
// each 60° sweep to the rocking motion of a separate 15-land counter T.
// Construct both contact faces by inverse motion in the counter's frame.
const armStart: XY = [567,399];
const pinStart: XY = [425,342];
const counterStep = .023;
const minutePitch = .05, clearance = .055;
const minuteAngle = sector / 15;
export const armTip = (n: number) => turn(armStart, axes.minute, -minuteAngle*n);
export const follower = (n: number) => turn(armTip(n), axes.counter, -counterStep*n);
export const counterAngle = (a: number) => mod(-a / minuteAngle + 1e-9, 15) * counterStep;
export const minutePin = (travel: number) => turn(pinStart, axes.minute, clearance - travel);
export const lands = Array.from({ length: 15 }, (_, i) => {
  const travel = clearance + minutePitch * i;
  const pin = minutePin(travel);
  const start = counterStep * i;
  const points = Array.from({ length: 5 }, (_, j) => turn(pin, axes.counter, -start - j*counterStep/4));
  return { start, points };
});

// The pin on X follows a circle about M. Intersect it with the exposed
// arc on T about M′. The angular interval selects the land, not its depth.
const bearing = (p: XY) => Math.atan2(p[1]-axes.minute[1],p[0]-axes.minute[0]);
const distance = (a: XY,b: XY) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const centerDistance = distance(axes.minute, axes.counter);
const orbit = distance(axes.minute,pinStart);
function pinContact(land: typeof lands[number]) {
  const radius = distance(axes.counter,land.points[0]);
  const offset = Math.acos((orbit**2 + centerDistance**2 - radius**2)/(2*orbit*centerDistance));
  return bearing(pinStart) + clearance - bearing(axes.counter) + offset;
}

export function readContacts(rotations: Positions) {
  const a = counterAngle(rotations.minute);
  const land = lands.find(l => a >= l.start && a < l.start + counterStep)!;
  return {
    hour: contact(hour, rotations.hour),
    quarter: contact(quarter, rotations.quarter),
    minute: pinContact(land),
  };
}

// The same teeth are used for the geometry and the pallet crossings.
// G is one rigid hour/quarter rack on the barrel arbor. X is the independent
// minute rack on the six-arm wheel's sleeve, driven at half the arbor speed.
// Keep the barrel travel per tooth fixed when adjusting governor speed (rad/s).
const speed = .24;
const period = { hour: .15 / speed, quarter: .20 / speed, minute: 2 * minutePitch / speed };
export const gearing = {
  hour: speed * period.hour / hour.pitch,
  quarter: speed * period.quarter / quarter.pitch,
  minute: 1,
};
function rack(id: Channel, pitch: number, clearance: number, count: number, pallets: [Tone, number][]) {
  const trips = pallets.flatMap(([tone, offset]) =>
    Array.from({ length: count }, (_, i) => ({ tone, travel: clearance + pitch * (i + offset) })));
  return { id, pitch, clearance, trips };
}
const racks = {
  hour: rack('hour', hour.pitch, hour.clearance, 12, [['low', .5]]),
  quarter: rack('quarter', quarter.pitch, quarter.clearance, 3, [['high', .74], ['low', .26]]),
  minute: rack('minute', minutePitch, clearance, 14, [['high', .5]]),
};
export const readers = { hour, quarter };
export function tip(id: Channel, travel: number): XY {
  if (id === 'minute') return minutePin(travel);
  const rack = readers[id], [x,y] = probeTip(rack, travel);
  return [rack.pivot[0]+x, rack.pivot[1]+y];
}

export function graduation(id: Channel, travel: number) {
  const { pitch, clearance } = racks[id];
  return Math.max(0, Math.round((travel - clearance) / pitch));
}

export const iwcWorks = {
  cams, readContacts, racks, graduation, period, speed, fullWind: 4.4, readHourOnWind: true,
  // The arbor traverses the unused part of the quarter sector in silence
  // before the roller clutch engages, even at zero quarters (figs. 125–128).
  delays(stops: Positions) {
    const unused = 3 - graduation('quarter', stops.quarter);
    const gap = period.quarter / 2;
    return { hour: gap, quarter: gap + unused * period.quarter, minute: clearance / minutePitch * period.minute };
  },
};
