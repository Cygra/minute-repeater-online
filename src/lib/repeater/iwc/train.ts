import type { Movement } from '../mechanism';
import { clamp, mod, TAU, toothOutline, type Wheel, type XY } from '../train';
import { arc, circle, spokeWindows, strip, type Layer } from './plate';
import { arbor, axes, radial, rollerEngagement, turn } from './works';
import { clutch, display, train, winding } from './layout';
export { clutch, display, train, winding } from './layout';

const [drive,first,second,third,fourth,last] = train;
const intermediate = third[1].at;

function gear(w: Wheel) {
  return toothOutline(w).map(([x,y]): XY => [x+w.at[0],y+w.at[1]]);
}

// A sector is cut from the same tooth blank as its full wheel. Finish
// at root spaces so neither end leaves a thin sliver of a tooth.
export function sector(w: Wheel, start: number, end: number, inside: number) {
  const step = TAU/w.teeth;
  const a = (Math.floor(start/step)-.5)*step, b = (Math.ceil(end/step)+.5)*step;
  const teeth = toothOutline(w).map(([x,y]) => ({x,y,angle:mod(Math.atan2(y,x)-a)}))
    .filter(t => t.angle < b-a).sort((u,v) => u.angle-v.angle);
  return [...teeth.map(({x,y}): XY => [w.at[0]+x,w.at[1]+y]), ...arc(w.at,inside,b,a)];
}

export function buildTrain(layer: Layer, clock: Movement) {
  const rep = clock.repeater;
  const run = () => rep.governorAngle;
  const wind = () => arbor(rep);
  const stage = (w: Wheel, z: number, grey: number, spokes = 0, driver = run, key: 'spring'|'governor'|'cannon' = 'governor') => {
    const part = layer(key,z,w.at,() => w.phase+w.ratio*driver());
    const holes = spokes ? spokeWindows(w.at,w.radius,spokes,-.55) : [];
    const tint = w === last[0] || w === third[0] ? 'copper' : spokes ? 'brass' : 'steel';
    part.plate(gear(w),grey,0,5,holes,0,tint,w.at);
    if (spokes) {
      part.lip(w.at,w.radius*.90,2.25,2.8,'brass');
      part.lip(w.at,w.radius*.33,1.9,2.8,'brass');
    }
    return part;
  };

  // The 90-minute wheel drives the 60-minute hand, not vice versa.
  const motion = () => clock.driver*2/3;
  stage(display[0],-55,203,5,motion,'cannon').post(39,8);
  const hand = stage(display[1],-55,208,4,motion,'cannon');
  hand.post(45,9);
  const cap = layer('cannon',45,axes.gongs,() => -clock.driver);
  cap.disc(axes.gongs,17,206,0);
  cap.bearing(axes.gongs,12,2);

  const z = stage(drive[0],-45,231,0,wind,'spring');
  z.disc(axes.barrel,19,199,3,3,'brass');
  z.plate([[666,447],[684,447],[684,465],[666,465]],218,5,3,[],.6,'blued');
  z.post(28,10);
  const c = winding[1];
  const rack = layer('slide',-45,c.at,() => c.ratio*wind());
  const line = Math.atan2(axes.barrel[1]-c.at[1],axes.barrel[0]-c.at[0]);
  rack.plate(sector(c,line-.23,line+.36,c.radius-27).map(p=>turn(p,c.at,
    mod(c.phase+Math.PI/c.teeth,TAU/c.teeth)-Math.PI/c.teeth)),212,0,5,[],0);
  rack.plate('M207 514 Q225 488 277 470 L573 382 L593 365 L603 394 L592 405 L352 484 L563 530 L621 518 L623 551 L558 553 L263 510 L245 545 L328 555 L318 575 L290 570 L201 543',208,-4);
  rack.screw([597,384],7,.5,3);
  rack.screw([619,536],7,.5,3);
  rack.post(-4,11);
  rack.post(-4,7,[312,562]);
  const drum = layer('spring',-35,axes.barrel);
  drum.group.userData.drum = true;
  drum.plate(circle(axes.barrel,109),184,0,8,[circle(axes.barrel,99)],.9,'brass',axes.barrel);
  const spring = layer('spring',-35,axes.barrel,wind);
  spring.disc(axes.barrel,22,174,0,8);
  // Illustrative preloaded spring. The barrel wall remains fixed.
  const coil = layer('spring',-35,axes.barrel);
  coil.group.userData.coil = true;
  coil.coil(21,100,8,wind);
  const s = stage(drive[1],-45,220,5,wind,'spring');
  s.bearing(drive[1].at,14);

  // The hub 2 and pinion 1 are independent. Only a wedged roller 4
  // transfers torque from the hub to the hollow pinion (Figs. 105–107).
  const free = stage(first[1],-45,202,0,wind);
  free.post(-25,13);
  const hub = layer('governor',-25,axes.free,() => first[1].phase+first[1].ratio*wind());
  hub.plate([...arc(axes.free,20,.68,TAU-.68),[909,361],[907,374]],216);
  hub.bearing(axes.free,10);
  const pinion = layer('governor',-25,axes.free,() => second[0].ratio*run());
  pinion.plate(gear(second[0]),227,0,5,[circle(axes.free,24)],0,'brass',axes.free);
  const freeRoller = layer('governor',-25,axes.free,undefined,() => {
    const engaged = clamp(rep.speed/.13);
    const a = first[1].ratio*wind()+first[1].phase+.14-.4*engaged;
    return radial(axes.free,17+2*engaged,a);
  });
  freeRoller.disc(axes.free,5,234,0,6,'blued');
  hub.plate(strip('M881 380 Q908 393 914 375',2),222,4,2);
  const back = stage(second[1],-25,178,5);
  back.post(-5,9);
  const front = stage(third[0],-5,234,5);
  front.bearing(axes.second,18);
  const small = stage(third[1],-5,190);
  small.post(-16,6);
  small.bearing(intermediate,9);
  stage(fourth[0],-16,201,5);
  stage(fourth[1],-16,170).post(8,8);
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
    const wing = layer('governor',-12,pivot,
      () => flyAngle() + .16*clamp((rep.speed/rep.works.speed)**2),
      () => turn(pivot,axes.fly,flyAngle()));
    const shape = [...arc(axes.fly,89,-1.16,1.31),...arc([886,796],63,1.08,-1.4)];
    wing.plate(shape.map(p => turn(p,axes.fly,a)),237);
    wing.screw(pivot,13,a+1.38,13);
    wing.bearing(turn([883,846],axes.fly,a),15,6);
  }

  const pinionZ = layer('spring',15,axes.barrel,() => clutch[1].phase - rep.travel.minute*clutch[1].ratio);
  pinionZ.plate(gear(clutch[1]),231,0,5,[circle(axes.barrel,32)],0,'brass',axes.barrel);
  const driver = layer('spring',15,axes.barrel,wind);
  driver.plate([...arc(axes.barrel,28,.55,TAU-.52),[690,445],[691,455],[696,465]],178,0,6);
  driver.plate([[665,446],[685,446],[685,466],[665,466]],225,9,12,[],1,'blued');
  // The cage sits eccentrically until the roller climbs the flat of V.
  // Only once concentric does its 6-unit roller reach the 32-unit bore.
  const roll = () => wind()-.17+.41*rollerEngagement(rep);
  const roller = layer('spring',15,axes.barrel,roll,
    () => radial(axes.barrel,-4*(1-rollerEngagement(rep)),roll()));
  roller.disc([701,456],6,245,1,8,'brass');
  roller.plate(circle(axes.barrel,26),212,6,4,[circle(axes.barrel,17)],.75,'steel',axes.barrel);
  roller.disc([701,456],4,153,7,4,'blued');
  // W is screwed to the plate. Only the tip of its spring yields.
  const sync = layer('spring',25);
  sync.plate('M696 482 Q715 470 711 441 Q710 423 727 429 C746 439 722 490 775 504 Q797 510 797 491 Q822 473 834 499 L816 561 Q794 577 783 554 L794 538 Q719 536 704 506 L687 500',226);
  sync.screw([804,550],13,.75);
  sync.screw([819,499],13,.72);
  const leaf = layer('spring',28,[819,499],() => -.035*(1-rollerEngagement(rep)));
  leaf.plate(strip('M819 499 Q793 464 762 475 C722 483 787 393 711 419 Q686 433 705 462',3),218);
}
