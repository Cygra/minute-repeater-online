import type { Texture } from 'three';
import type { Movement } from '../mechanism';
import type { Channel, Tone } from '../snails';
import { TAU, type XY } from '../train';
import { buildDial } from './dial';
import { buildHammers, rockerAngle } from './hammers';
import { arc, circle, strip, trace, unit, workshop, xy, type Layer } from './plate';
import { buildTrain, clutch, sector, train } from './train';
import {
  arbor, axes, comb, combinedAngle, counterAngle, follower, gatheringPin, gearing, interlock, iwcWorks, lands,
  leverTravel, quarterLead, radial, readers, tip, turn,
} from './works';

const planes = { hour: -4, quarter: 0, minute: 22 };
export { combinedAngle } from './works';
export function probe(id: Channel, travel: number, spacing: number) {
  return [...xy(tip(id,travel)), (planes[id]*spacing+2.5)*unit] as const;
}

function buildReaders(layer: Layer, clock: Movement) {
  const r = clock.repeater;
  for (const id of ['hour','quarter'] as const) {
    const rack = readers[id];
    const at = rack.center;
    const cam = layer(id === 'hour' ? 'hourCam' : 'quarterCam',planes[id],at,() => clock.cams[id]);
    cam.post(id === 'hour' ? 9 : 34,8);
    cam.plate(rack.outline.map(([x,y]) => [x+at[0],y+at[1]]),185,0,5,[],0,'brass',at);
    cam.disc(at,16,183,3,3,'blued');
    cam.disc(at,7,204,5);
    const star = layer('hourIndex',id === 'hour' ? 9 : 33,at,() => clock.cams[id]);
    const source = id === 'hour' ? axes.quarter : axes.minute;
    const line = Math.atan2(source[1]-at[1],source[0]-at[0]);
    star.star(at,12,id === 'hour' ? 45 : 37,id === 'hour' ? 59 : 50,line-Math.PI/12,245);
    if (id === 'hour') star.screw(at,22,.44);
    else star.bearing(at,12);
  }
  // The end pins occupy a valley immediately after each indexed jump.
  function fingers(source: 'minute' | 'quarter', target: 'hour' | 'quarter', count: number, z: number, top: number, root: number) {
    const at = axes[source], [x,y] = axes[target];
    const body = layer('hourIndex',z,at,() => clock.cams[source]);
    const distance = Math.hypot(y-at[1],x-at[0])-root-5;
    for (let i=0; i<count; i++) {
      const a = Math.atan2(y-at[1],x-at[0]) + i*TAU/count;
      const end = radial(at,distance,a);
      body.plate(strip([radial(at,12,a),end],10),190);
      body.post(top,4,end);
    }
    body.disc(at,20,196,0,5);
  }
  fingers('quarter','hour',3,3,9,45);
  fingers('minute','quarter',6,27,33,37);

  // C swings below the train. Only its feeler comes up to the hour
  // snail. Its return is driven throughout striking, including the minutes.
  const lever = layer('slide',planes.hour,axes.wind,() => -leverTravel(r));
  lever.plate('M209 547 Q184 519 208 456 L260 395 L286 414 L244 496 L275 535 L381 570 L407 596 L374 612 L245 567',217);
  lever.plate([[370,575],tip('hour',0),[407,603],[379,605]],234,5,5,[],0);
  lever.bearing(axes.wind,18);
  lever.screw([267,424],13,.81);
  lever.screw([312,562],11,.5);

  // The upper end is a comb, not a second quarter strike rack. Its four
  // positions limit the return of the loose rack on the barrel arbor.
  const count = layer('quarterRack',planes.quarter,axes.hand,() => -r.travel.quarter);
  count.plate('M548 251 Q565 229 588 251 L657 376 L623 400 L580 287 Q523 280 491 382 L474 377 Q488 297 548 251',230);
  const { first, step, inner, outer, halfGap } = comb;
  const slots = Array.from({length:4},(_,i) => {
    const a = first+i*step;
    return [radial(axes.hand,outer,a-halfGap),...arc(axes.hand,inner,a-halfGap,a+halfGap,6),
      radial(axes.hand,outer,a+halfGap)];
  });
  count.plate([radial(axes.hand,outer,first-step*.6),...slots.flat(),
    radial(axes.hand,outer,first+step*3.6),...arc(axes.hand,133,first+step*3.6,first-step*.6)],
    226,.1,5,[],0);
  count.plate([[474,370],[490,366],tip('quarter',0),[474,390]],229,5,5,[],0);
  count.bearing(axes.hand,15);
  const bias = layer('quarterRack',8);
  bias.plate(strip('M613 194 Q529 172 511 259 L526 291',4),201);
  bias.plate('M587 175 L615 168 Q645 184 612 207 L589 198',211);
  bias.screw([610,188],13,-1.25);
  bias.disc([552,306],8,118,0,8);
  bias.post(-65,6,[552,306]);

  const drive = layer('cannon',39,axes.minute,() => clock.cams.minute);
  for (let i=0; i<6; i++) {
    const a = i*TAU/6;
    // Elliptical, swept blades, each ending at the calculated contact tip.
    const edge: XY[] = [];
    for (let j=0;j<=30;j++) {
      const t = j/30;
      const x = 551+16*t-13*Math.sin(t*Math.PI), y = 489-90*t;
      const w = 9*Math.sqrt(1-t);
      edge.unshift([x-w,y]); if (w) edge.push([x+w,y]);
    }
    drive.plate(edge.map(p => turn(p,axes.minute,a)),250,0,5,[],0,'steel',axes.minute);
  }
  drive.disc(axes.minute,21,215,0,5);
  drive.screw(axes.minute,14,0,5);
  const counter = layer('minuteCam',planes.minute,axes.counter,() => counterAngle(clock.cams.minute));
  const face = Array.from({ length: 61 },(_,i) => follower(i/4));
  const followerPlate = layer('minuteCam',39,axes.counter,() => counterAngle(clock.cams.minute));
  followerPlate.plate([[439,302],[472,296],[505,329],[575,368],...face,[500,368],[446,334]],228,0,5,[],0);
  counter.post(39,8);
  counter.plate([[446,310],...lands.flatMap(l => l.points),[415,506],[382,491],
    [358,460],[354,416],[368,379],[400,347]],201,0,5,[],0);
  counter.plate(strip('M456 314 L422 308 Q378 300 350 347',5),226,6);
  followerPlate.bearing(axes.counter,16);
  counter.screw([382,403],10,-.51,5);
  const jumper = layer('hourIndex',10);
  jumper.plate(strip('M267 468 Q280 399 352 412 L383 455',4),191);
  jumper.plate([[368,448],[381,461],[387,442]],223);
  jumper.screw([267,468],12);
  const detent = layer('hourIndex',33);
  detent.plate(strip('M629 294 Q651 348 599 377',4),184);
  detent.plate([[611,365],[592,385],[615,380]],226);
  detent.screw([629,294],10,.65);
}

// Q is common to hours and low quarters. The two O hooks are keyed
// to one staff, on opposite sides of the minute-driver (Figs. 115–117).
export const pallets = {
  hour: { low: [711,357] },
  quarter: { low: [711,357], high: [783,406] },
  minute: { high: [826,432] },
} satisfies Record<Channel,Partial<Record<Tone,XY>>>;

export const strikePlanes = { hour:-17, quarter:-17, minute:15 };
function buildRacks(layer: Layer, clock: Movement) {
  const r = clock.repeater;
  const b = axes.barrel, m = axes.minute;
  const combined = layer('hourRack',strikePlanes.hour,b,() => combinedAngle(r));
  combined.plate(circle(b,92),206,0,5,[circle(b,33),...Array.from({length:3},(_,i) => {
    const a = i*TAU/3;
    return [...arc(b,72,a,a+1.6),...arc(b,48,a+1.46,a+.14)];
  })],.9,'steel',b);
  combined.screw([747,495],8,.8);
  combined.screw([731,415],8,.5);
  const x = layer('minuteRack',strikePlanes.minute,m,() => -r.travel.minute);

  // The short drive sector and the long inward striking teeth are
  // rigidly joined on one sleeve, but only the former meshes with z'.
  x.plate(sector(clutch[0],-.58,.6,22),202,-.2,5,[],0,'copper',m);
  x.disc(m,27,194,0,6,'copper');

  for (const id of ['hour','quarter','minute'] as const) {
    const isMinute = id === 'minute';
    const at = isMinute ? m : b;
    const rack = iwcWorks.racks[id];
    for (const [tone,point] of Object.entries(pallets[id]) as [Tone,XY][]) {
      const dx = point[0]-at[0], dy = point[1]-at[1];
      const bearing = Math.atan2(dy,dx), radius = Math.hypot(dx,dy);
      const z = id === 'quarter' && tone === 'high' ? 6 : 0;
      const pitch = rack.pitch*gearing[id];
      const angles = rack.trips.filter(t => t.tone === tone).map((t,i) => {
        if (isMinute) return bearing + t.travel;
        const remaining = (t.travel-rack.clearance)*gearing[id];
        return bearing - remaining + (id === 'quarter' ? quarterLead+(2*i+1)*pitch : 0);
      }).sort((a,b) => a-b);
      const start = angles[0]-.5*pitch, end = angles[angles.length-1]+.5*pitch;
      const root = radius + (isMinute ? 12 : -13);
      const teeth = angles.flatMap(a => [
        radial(at,root,a-.5*pitch),radial(at,radius,a),
        radial(at,(radius+root)/2,a+.16*pitch),radial(at,root,a+.28*pitch),
      ]);
      if (isMinute) {
        // One closed outline. From the upper banking edge trace all 14
        // internal teeth, the lower bow, catch K, then return to the hub.
        x.plate([[572,487],[699,331],[720,324],[743,338],[774,366],[808,377],
          ...arc(m,root,-.36,start,7),...teeth,...arc(m,root,end,.66),
          ...trace('M778 689 C745 727 724 716 699 704 Q672 687 645 698'),
          ...arc(m,217,1.16,2.28),[393,665],[375,683],[361,663],
          ...arc(m,228,2.46,3.88),[409,332],[414,316],[397,309],
          ...arc(m,250,4.02,2.44),...arc(m,242,2.42,1.15),
          ...trace('M661 719 Q677 713 697 728 C739 755 768 731 792 704'),
          ...arc(m,radius+32,.7,-.41),[811,360],[740,295],
          [695,299],[549,481]],231,0,5,[],0,'steel');
      } else {
        combined.plate([...teeth,radial(b,root,end),...arc(b,80,end,start)],230,z,5,[],0,'brass',b);
        if (z) {
          for (const a of [start+.07,end-.07]) combined.disc(radial(b,86,a),4,196,4,10,'blued');
        }
      }
      if (id === 'quarter' && tone === 'low') continue;
      const pivot = tone === 'high' ? axes.highPallet : axes.lowPallet;
      const dog = layer(tone,strikePlanes[id]+z,pivot,() => rockerAngle(tone,r.hammers[tone].pallet));
      dog.plate([point,radial(pivot,11,bearing+.85),radial(pivot,12,bearing+2.9),
        radial(pivot,11,bearing+4.5)],202,0,5,[],0);
      dog.disc(pivot,11,203,0,6,'blued');
      if (!isMinute) dog.post(35,6);
    }
  }

  // The step feeler and sector belong to X, which turns freely on M.
  x.plate(strip([[408,333],[421,320],[448,325]],12),218,1);
  const blade = layer('minuteRack',planes.minute,m,() => -r.travel.minute);
  const shoulder = tip('minute',-.085);
  blade.plate([tip('minute',0),[shoulder[0]-4,shoulder[1]-5],[shoulder[0]+5,shoulder[1]+6]],242,5,5,[],0);
  x.post(planes.minute+5,5,shoulder);
  blade.screw(shoulder,6,.77,10);
  x.screw([405,332],10,.34);
  x.screw([374,664],10,-.5);

  // r is fixed to the arbor, r' pivots ON G. When the comb reaches
  // the stop, r' rides up the edge of r and the arbor can run on.
  const driver = layer('spring',-7,b,() => arbor(r)-readers.hour.clearance*gearing.hour);
  driver.plate([...arc(b,50,-1.54,TAU-1.86),[666,426],[676,426]],174,0,6,[circle(b,14)],.65,'brass',b);
  const hinge: XY = [682,389];
  const gather = layer('hourRack',-7,hinge,() => {
    const slip = combinedAngle(r)-arbor(r)+readers.hour.clearance*gearing.hour;
    return combinedAngle(r)+.27*Math.min(1,Math.max(0,slip/.08));
  },() => turn(hinge,b,combinedAngle(r)));
  gather.plate('M672 382 Q686 373 693 387 L682 404 L676 422 L667 422 L659 401',218);
  gather.screw(hinge,9,.61);
  gather.post(-17,6);
  gather.post(0,comb.pinRadius,gatheringPin);
  gather.disc(gatheringPin,comb.pinRadius,228,7,5,'blued');
  combined.plate(strip('M747 495 Q781 415 704 379 L686 373',4),189,9);
}

function buildSafety(layer: Layer, clock: Movement) {
  const lifted = () => interlock(clock.repeater);
  // Two independent pivots I and I'. Only the end of the stroke rocks
  // the carrier against the detent. K banks the lower lug of X.
  const carrier = layer('motion',-12,[333,729],() => .048*lifted());
  carrier.plate('M316 712 L343 600 Q349 505 396 474 Q439 452 450 496 Q443 529 401 527 L368 607 L353 701 L370 778 L399 797 L388 820 Q321 796 316 712',194);
  carrier.bearing([333,729],16);
  const latch = layer('motion',15,[379,819],() => -.28*lifted());
  latch.plate('M360 666 L375 683 L362 709 L364 790 Q365 817 387 800 L543 770 L549 786 L396 834 Q343 851 343 805 L343 708',221);
  latch.plate(strip('M354 798 Q349 867 397 854 L592 811',5),212);
  latch.screw([379,819],15,-.25);
  latch.post(-12,7,[364,797]);
  const stop = layer('case',24);
  stop.screw([592,811],12);
  stop.post(-62,8,[592,811]);
}

function buildPlate(layer: Layer) {
  // The website illustration omits the supporting mainplate. Leave
  // openings under each train so the reverse still exposes the winding rack.
  const base = layer('case',-65);
  const centre = axes.gongs;
  const windows = [
    'M328 360 Q402 254 521 231 Q556 224 528 266 L484 291 Q448 272 429 315 L372 368 Q328 404 328 360',
    'M271 578 Q285 546 313 576 L372 625 Q386 648 348 671 Q312 695 293 673',
    'M462 579 Q488 520 545 559 L596 607 Q622 659 575 680 Q458 684 462 579',
    'M680 260 Q786 211 856 295 Q872 316 833 331 L789 321 Q770 293 729 311 L694 295 Q675 287 680 260',
    'M755 590 Q772 570 807 575 Q869 562 885 587 Q867 634 806 633 Q748 632 755 590',
    'M970 605 Q992 560 1027 592 Q1061 656 994 755 Q938 773 934 724 L940 670',
    'M436 850 Q480 814 535 838 Q589 868 659 836 C764 788 817 816 855 880 C887 944 514 1028 436 850',
  ];
  base.plate(circle(centre,448),185,0,9,windows,1.4,'plate',centre);
  base.lip(centre,442,3,5,'steel');
  base.lip(centre,436,1.5,5,'dark');
  for (const point of [[309,389],[599,193],[1022,421],[411,902],[805,968],[261,694]] as XY[]) {
    base.screw(point,12,.55,7);
  }
  // The gong block and the roots of the upper springs overhang the rim.
  base.plate('M778 231 L837 167 Q864 141 892 166 L993 267 L1076 280 Q1103 309 1072 333 L1002 350 L905 297 L824 296',195,1,9);
  base.plate('M983 505 Q1022 458 1046 507 L1101 606 Q1112 651 1066 642 L1011 621',196,1,9);
  base.plate('M199 495 Q225 465 272 489 L267 566 Q219 580 202 548',195,1,9);
  for (const [p,z] of [
    [axes.wind,-45],[axes.hour,-4],[axes.counter,22],[axes.hand,0],[axes.quarter,0],
    [axes.minute,-55],[centre,-55],[axes.barrel,-45],[axes.free,-45],[axes.second,-25],
    [axes.third,-16],[axes.fly,-5],[axes.low,12],[axes.high,12],[train[0][1].at,-45],
    [train[3][1].at,-16],[[333,729],-12],[[379,819],15],[axes.lowPallet,-17],[axes.highPallet,-11],
    [[610,188],8],[[267,468],10],[[629,294],33],[[804,550],25],[[819,499],25],
  ] as [XY,number][]) {
    base.post(z,8,p);
    base.disc(p,18,176,5,5,'brass');
    base.disc(p,12,151,-6,4,'blued');
  }
}

export function buildModule(clock: Movement, envMap?: Texture) {
  const { layer,finish } = workshop(envMap);
  buildPlate(layer);
  buildSafety(layer,clock);
  buildTrain(layer,clock);
  buildReaders(layer,clock);
  buildRacks(layer,clock);
  buildHammers(layer,clock);
  const movement = finish(() => clock.layerSpacing);
  const { root } = movement;
  const parts = [...movement.parts];
  let dial: ReturnType<typeof buildDial> | undefined;
  function update() {
    movement.update();
    if (clock.dialVisible && !dial) {
      dial = buildDial(clock);
      root.add(...dial.parts);
      parts.push(...dial.parts);
    }
    dial?.update();
  }
  update();
  return { root, parts, update };
}
