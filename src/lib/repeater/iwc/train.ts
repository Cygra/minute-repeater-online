import type { Movement } from '../mechanism';
import { clamp, TAU, toothOutline, type Wheel, type XY } from '../train';
import { arc, circle, spokeWindows, strip, type Layer } from './plate';
import { axes, radial, turn } from './works';

// The catalogue locates the centres. The tooth counts hidden under the
// bridges are estimates. Derive a common module and conjugate phase for
// each pair from its measured centre distance.
function pair(a: XY, b: XY, n: number, m: number, ratio = 1): [Wheel,Wheel] {
  const dx = b[0]-a[0], dy = b[1]-a[1], theta = Math.atan2(dy,dx);
  const moduleSize = 2*Math.hypot(dx,dy)/(n+m);
  const phase = theta+Math.PI-(Math.PI-theta*n)/m;
  return [
    { at:a, teeth:n, radius:moduleSize*n/2, module:moduleSize, phase:0, ratio },
    { at:b, teeth:m, radius:moduleSize*m/2, module:moduleSize, phase, ratio:-ratio*n/m },
  ];
}
const intermediate: XY = [947,595];
const first = pair(axes.barrel,axes.free,118,28);
const second = pair(axes.free,axes.second,26,56,first[1].ratio);
const third = pair(axes.second,intermediate,62,10,second[1].ratio);
const fourth = pair(intermediate,axes.third,76,10,third[1].ratio);
const last = pair(axes.third,axes.fly,76,10,fourth[1].ratio);
export const train = [first,second,third,fourth,last];
export const clutch = pair(axes.minute,axes.barrel,56,28);

function gear(w: Wheel) {
  return toothOutline(w).map(([x,y]): XY => [x+w.at[0],y+w.at[1]]);
}

export function buildTrain(layer: Layer, clock: Movement) {
  const rep = clock.repeater;
  const run = () => rep.governorAngle;
  // The freewheel's outer ring reverses during winding. Its separate pinion
  // only follows it on the return stroke. Keep the tooth phase across cycles.
  const wind = () => rep.wind;
  const stage = (w: Wheel, z: number, grey: number, spokes = 0, drive = run) => {
    const part = layer(w === first[0] ? 'spring' : 'governor',z,w.at,() => w.phase + w.ratio*drive());
    const holes = spokes ? spokeWindows(w.at,w.radius,spokes,-.55) : [];
    const tint = w === last[0] || w === third[0] ? 'copper' : spokes ? 'brass' : 'steel';
    part.plate(gear(w),grey,0,5,holes,0,tint,w.at);
    if (spokes) {
      part.lip(w.at,w.radius*.90,2.25,2.8,'brass');
      part.lip(w.at,w.radius*.33,1.9,2.8,'brass');
    }
    return part;
  };
  const drum = stage(first[0],-36,194,6,wind);
  drum.post(36,10);
  const coil = layer('spring',-41,axes.barrel,() => rep.wind*.4);
  coil.plate(strip(Array.from({length:451},(_,i) => radial(axes.barrel,28+i*.28,i*TAU/45)),4),141);
  const free = stage(first[1],-36,185,0,wind);
  free.post(1,8);
  const roller = stage(second[0],-25,211);
  roller.disc(axes.free,30,153,5);
  roller.disc(axes.free,24,244,8);
  roller.disc(axes.free,17,181,11);
  roller.screw(axes.free,10,-.45,13);

  const back = stage(second[1],-25,178,5);
  back.post(1,9);
  const front = stage(third[0],-5,234,5);
  front.bearing(axes.second,18);
  const pinion = stage(third[1],-5,190);
  pinion.post(-16,6);
  pinion.bearing(intermediate,9);
  stage(fourth[0],-16,201,5);
  stage(fourth[1],-16,170).post(9,8);
  const wheel = stage(last[0],8,233,5);
  wheel.bearing(axes.third,15);
  stage(last[1],8,135);
  const flyAngle = () => last[1].ratio*run();
  const rotor = layer('governor',-5,axes.fly,flyAngle);
  rotor.post(13,7);
  rotor.plate(strip([[917,704],[917,860]],31),153);
  rotor.bearing(axes.fly,12,17);
  for (const a of [0,Math.PI]) {
    const pivot = turn([917,855],axes.fly,a);
    // Each weight opens on its own moving hinge against a return spring.
    const wing = layer('governor',-12,pivot,
      () => flyAngle() + .16*clamp((rep.speed/rep.works.speed)**2),
      () => turn(pivot,axes.fly,flyAngle()));
    const shape = [...arc(axes.fly,89,-1.16,1.31),...arc([886,796],63,1.08,-1.4)];
    wing.plate(shape.map(p => turn(p,axes.fly,a)),237);
    wing.screw(pivot,13,a+1.38,13);
    wing.bearing(turn([883,846],axes.fly,a),15,6);
  }

  const wheelX = layer('minuteRack',15,axes.minute,() => -rep.travel.minute);
  wheelX.plate(gear(clutch[0]),218,0,5,spokeWindows(axes.minute,clutch[0].radius,5,.2),0,'copper',axes.minute);
  wheelX.lip(axes.minute,clutch[0].radius*.90,2.25,2.8,'brass');
  const pinionZ = layer('spring',15,axes.barrel,() => clutch[1].phase - rep.travel.minute*clutch[1].ratio);
  pinionZ.plate(gear(clutch[1]),231,0,5,[circle(axes.barrel,31)],0,'brass',axes.barrel);
  const driver = layer('spring',21,axes.barrel,() => rep.wind);
  driver.plate([...arc(axes.barrel,27,.15,TAU-.4),[688,451],[691,461]],174);
  driver.disc([696,454],6,242,5);
  driver.bearing(axes.barrel,15,9);
  const sync = layer('spring',28,[804,550],() => {
    if (rep.phase === 'minute') return -.12*clamp(rep.phaseTime/.09);
    return rep.phase === 'lock' ? -.12*(1-clamp(rep.phaseTime/.21)) : 0;
  });
  sync.plate('M660 481 Q704 490 703 449 Q697 410 719 422 C737 441 714 493 769 511 Q790 524 794 500 Q789 482 765 488 L762 483 Q805 471 834 497 L818 569 L804 550 Q721 582 695 507 Q692 500 678 502 Q663 503 654 497',225);
  sync.plate(strip('M646 473 Q636 438 668 428 Q686 418 705 435 Q738 385 756 439 C768 487 737 477 750 462',3),220,3);
  sync.screw([804,550],15,.75);
  sync.screw([819,499],15,.72);
}
