import type { Texture } from 'three';
import type { Movement, Repeater } from '../mechanism';
import type { Channel, Tone } from '../snails';
import { clamp, TAU, type XY } from '../train';
import { buildDial } from './dial';
import { buildHammers } from './hammers';
import { arc, circle, strip, unit, workshop, xy, type Layer } from './plate';
import { buildTrain } from './train';
import {
  axes, counterAngle, follower, gearing, iwcWorks, lands, radial, readers, tip, turn,
} from './works';

const planes = { hour: -4, quarter: 0, minute: 22 };
export function probe(id: Channel, travel: number, spacing: number) {
  return [...xy(tip(id,travel)), (planes[id]*spacing+2.5)*unit] as const;
}

function buildReaders(layer: Layer, clock: Movement) {
  const r = clock.repeater;
  for (const id of ['hour','quarter'] as const) {
    const rack = readers[id];
    const at = rack.center;
    const cam = layer(id === 'hour' ? 'hourCam' : 'quarterCam',planes[id],at,() => clock.cams[id]);
    cam.post(id === 'hour' ? 30 : 40,8);
    cam.plate(rack.outline.map(([x,y]) => [x+at[0],y+at[1]]),158,0,5,[],0);
    const star = layer('hourIndex',id === 'hour' ? 13 : 34,at,() => clock.cams[id]);
    const source = id === 'hour' ? axes.quarter : axes.minute;
    const line = Math.atan2(source[1]-at[1],source[0]-at[0]);
    star.star(at,12,id === 'hour' ? 36 : 43,id === 'hour' ? 48 : 61,line-Math.PI/12,245);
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
  fingers('quarter','hour',3,6,13,36);
  fingers('minute','quarter',6,27,34,43);

  const lever = layer('slide',planes.hour,axes.wind,() => r.travel.hour);
  lever.plate('M256 327 Q268 335 271 350 Q277 375 300 361 C340 339 360 323 410 352 L335 421 Q313 467 365 511 L396 524 L375 590 Q370 628 312 626 Q209 594 201 528 Q185 406 237 346',206);
  lever.plate([[342,505],[389,508],[408,519],tip('hour',0),[355,521]],235,5,5,[],0);
  const link = layer('slide',-12,axes.wind,() => r.travel.hour*.34);
  link.plate(strip('M232 529 L273 722 Q280 750 304 748 L346 797 L318 776 L298 807 Q286 816 280 795 L248 711 L214 549',9),214);
  lever.screw([251,470],19,.78);
  link.screw([304,776],19,.5);
  lever.bearing(axes.wind,16);
  link.post(0,7);

  const count = layer('quarterRack',planes.quarter,axes.hand,() => -r.travel.quarter);
  count.plate('M582 182 L595 174 L591 223 Q591 235 604 224 L619 210 L685 300 Q702 344 661 346 L631 355 Q640 319 634 287 L582 281 Q558 280 564 254 Q570 235 608 240 Q637 242 608 212 L584 199',238);
  count.plate([[656,304],[660,334],[572,350],tip('quarter',0),[539,328]],229,5,5,[],0);
  count.screw([587,263],14,-1.3);
  count.disc(axes.hand,9,204,6);
  const bias = layer('quarterRack',13);
  bias.plate(strip('M703 315 L622 214 Q603 193 577 208 C544 234 540 274 485 291',4),209);
  bias.plate('M598 170 Q610 151 636 186 L620 200 L601 193',218);
  bias.screw([610,188],14,-1.25);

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
  drive.screw(axes.minute,16,0,5);
  const shaft = layer('cannon',-26,axes.minute);
  shaft.disc(axes.minute,19,178,0);
  shaft.post(43,10);

  const counter = layer('minuteCam',planes.minute,axes.counter,() => counterAngle(clock.cams.minute));
  const face = Array.from({ length: 61 },(_,i) => follower(i/4));
  const followerPlate = layer('minuteCam',39,axes.counter,() => counterAngle(clock.cams.minute));
  followerPlate.plate([[429,304],[476,295],[519,325],[570,368],...face,[510,372],[463,341]],228,0,5,[],0);
  counter.post(39,8);
  counter.plate([[446,310],...lands.flatMap(l => l.points),[415,506],[382,491],
    [358,460],[354,416],[368,379],[400,347]],201,0,5,[],0);
  counter.plate('M311 371 Q337 331 367 324 L478 273 Q493 267 474 294 Q467 304 482 305 L511 301 L572 336 L562 353 Q502 328 445 340 Q352 329 311 371',224,6);
  followerPlate.bearing(axes.counter,18);
  counter.screw([387,406],12,-.51,5);
  const jumper = layer('hourIndex',39);
  jumper.plate('M491 380 L512 399 L496 404 L515 437 L494 433 Q467 427 491 380',154);
  jumper.plate('M562 341 L574 333 L612 349 L617 361 L575 357',147);
  jumper.plate(strip('M554 376 Q405 321 318 372',3),221,3);
}

// The two hammer pallets have a common pivot per tone. Each contact is
// measured at the working radius of the corresponding rack.
export const pallets = {
  hour: { low: [711,357] },
  quarter: { low: [711,357], high: [783,406] },
  minute: { high: [786,441] },
} satisfies Record<Channel,Partial<Record<Tone,XY>>>;

export function combinedAngle(r: Repeater) {
  const { hour,quarter } = iwcWorks.racks;
  const span = Math.max(0,r.stops.quarter - quarter.clearance) * gearing.quarter;
  if (!r.rotations) return (r.travel.hour-r.slide*hour.clearance)*gearing.hour - span*(1-r.slide);
  if (r.phase === 'drop') return (r.stops.hour-hour.clearance)*gearing.hour;
  return Math.max(0,r.travel.hour-hour.clearance)*gearing.hour
    - Math.min(span,(r.stops.quarter-r.travel.quarter)*gearing.quarter);
}
function buildRacks(layer: Layer, clock: Movement) {
  const r = clock.repeater;
  const combined = layer('hourRack',-17,axes.barrel,() => combinedAngle(r));
  combined.plate(circle(axes.barrel,97),191,0,6,[circle(axes.barrel,37)]);
  combined.screw([747,495],10,.8);
  combined.screw([731,415],10,.5);
  const x = layer('minuteRack',-25,axes.minute,() => -r.travel.minute);
  x.plate('M433 334 Q375 344 351 410 Q320 488 384 567 L438 613 L448 634 Q490 647 520 647 L572 640 L590 636 L569 687 Q453 733 350 663 C296 613 273 479 316 393 Q356 318 433 334',205);
  x.plate('M347 660 Q418 604 462 565 Q491 530 518 468 C556 442 592 472 588 504 Q569 566 523 586 Q434 622 402 653 L466 664 L459 674 L367 693',233);
  const arm = layer('minuteRack',30,axes.minute,() => -r.travel.minute);
  x.post(30,7,[359,679]);
  arm.plate('M354 691 Q333 673 359 647 L445 565 Q498 590 527 570 Q442 623 401 649 Q392 670 461 663 L462 676',232);
  arm.screw([359,679],14,-1.18,5);
  arm.screw([392,638],8,-.65,5);
  // Rise above T on a separate plane. Keep the pin and the contact
  // surface together when the other layers spread apart.
  const blade = layer('minuteRack',planes.minute,axes.minute,() => -r.travel.minute);
  const shoulder = tip('minute',-.085);
  blade.plate([tip('minute',0),[shoulder[0]-4,shoulder[1]-5],[shoulder[0]+5,shoulder[1]+6]],242,5,5,[],0);
  blade.plate(strip([[405,340],[421,320],shoulder],10),218,11);
  x.post(planes.minute,6,[405,340]);
  blade.disc([405,340],6,146,5,15);
  blade.screw(shoulder,5,.77,15);
  x.plate('M539 500 Q588 415 656 370 L710 324 L732 334 L601 471 L567 499',221);
  x.plate([...arc(axes.minute,216,-.86,-.18),...arc(axes.minute,202,-.18,-.86)],214);
  x.plate('M340 666 Q420 695 494 669 L531 641 L550 609 Q510 608 476 619 L421 650',214);
  x.plate('M366 685 Q453 710 519 666 L543 640 L528 652 L516 649 L507 659 L486 652 L477 663 L449 654',202,8);
  x.plate('M562 480 Q597 531 690 517 Q768 517 756 598 L736 591 Q744 535 688 538 Q611 560 553 511',207);
  x.plate(strip([[405,340],[434,328]],11),219);

  for (const id of ['hour','quarter','minute'] as const) {
    const isMinute = id === 'minute';
    const at = isMinute ? axes.minute : axes.barrel;
    const body = isMinute ? x : combined;
    const rack = iwcWorks.racks[id];
    for (const [tone,point] of Object.entries(pallets[id])) {
      const dx = point[0]-at[0], dy = point[1]-at[1];
      const b = Math.atan2(dy,dx), radius = Math.hypot(dx,dy);
      const z = id === 'quarter' && tone === 'high' ? 6 : 0;
      const teeth = rack.trips.filter(t => t.tone === tone);
      const pitch = rack.pitch * gearing[id];
      const angles = teeth.map((t,i) => {
        if (id === 'minute') return b + t.travel;
        const remaining = (t.travel-rack.clearance)*gearing[id];
        // Quarter teeth count from the end of the hours, in reverse
        // order of remaining travel. The first pallet must be high.
        return b - remaining + (id === 'quarter' ? (2*i+1)*pitch : 0);
      });
      const start = Math.min(...angles) - .55*pitch, end = Math.max(...angles) + .55*pitch;
      body.plate([...arc(at,radius-10,start,end),...arc(at,radius-33,end,start)],217,z);
      for (const a of angles) {
        body.plate([radial(at,radius-12,a-.46*pitch),radial(at,radius,a),
          radial(at,radius-2,a+.15*pitch),radial(at,radius-12,a+.45*pitch)],210,z,5,[],0);
      }
      if (id === 'quarter' && tone === 'low') continue; // Q trips on both rows.
      const pivot = tone === 'high' ? axes.highPallet : axes.lowPallet;
      const dog = layer(tone as Tone,(isMinute ? -25 : -17)+z,pivot,
        () => r.hammers[tone as Tone].pallet * (tone === 'high' ? .19 : -.17));
      dog.plate([point,[pivot[0]-9,pivot[1]-7],[pivot[0]+11,pivot[1]+7]],190,0,5,[],0);
      dog.post(34,6);
    }
  }
  const plate = layer('case',-25);
  plate.plate('M415 568 C452 790 692 849 810 678 L826 696 C693 879 421 795 391 576',206);
  plate.plate('M627 644 L636 634 Q701 653 712 557 L727 564 L714 624 L724 635 L646 666 L649 651',211,20);
  plate.disc([691,627],7,117,25);
  const latch = layer('motion',7,[333,729],() => {
    const lifted = r.rotations ? (r.phase === 'lock' ? 1-clamp(r.phaseTime/.21) : 1) : clamp((r.slide-.86)/.14);
    return .13*lifted;
  });
  latch.plate('M305 728 Q311 704 352 677 L413 659 L452 695 L483 789 Q486 804 512 818 L391 860 Q378 862 388 849 Q412 842 436 800 C449 781 418 780 419 751 Q422 697 385 720 L347 750 Q309 765 305 728',210);
  latch.screw([333,729],14,.78);
  latch.screw([448,691],13,-1.24);
  latch.plate('M353 823 Q356 784 388 794 Q407 798 395 826 L384 851 Q380 866 390 866 L591 806 L597 807 L595 787 Q639 798 612 821 L396 889 Q384 900 395 907 L623 851 L624 854 L394 912 Q374 916 368 891',230,7);
  latch.screw([379,819],15,-.25,13);
  latch.screw([416,791],11,.45);
  latch.screw([511,800],14,-.7);
  latch.plate('M241 513 L276 472 L318 470 Q349 485 323 501 L304 512 L336 643 L356 642 Q332 671 316 651 L295 548 Q289 522 272 537 Q254 543 241 513',234,12);
  latch.screw([266,521],11,.49,18);
  latch.screw([318,489],11,-1.3,18);
  latch.plate(strip('M245 507 L222 526 L263 742 Q267 756 308 772',4),223,14);
  const bridge = layer('case',16);
  bridge.plate('M259 394 Q274 372 327 373 Q396 353 476 407 L479 433 L472 433 L468 413 L416 399 L406 411 L399 397 L364 400 L328 399 L292 420 Q262 434 259 394',240);
  bridge.plate('M362 403 L376 401 L393 448 L374 469 L344 441',221);
  bridge.plate(strip('M373 404 L388 401 Q397 396 399 405 Q406 414 418 406 L411 402 Q403 403 410 396',4),223,6);
  bridge.plate('M386 408 L417 414 L409 435 L392 439',218,3);
  bridge.plate('M449 552 L496 546 Q470 626 492 669 L434 650 Q462 604 449 552',234,5);
  bridge.screw([278,401],20,.94);
  bridge.plate('M712 556 L730 531 L774 542 L769 568 L798 578 Q769 591 764 614 L729 606 L750 577',224,-5);
  bridge.screw([732,559],14,1.04);
  bridge.screw([747,591],14,-1.27);
}

export function buildModule(clock: Movement, envMap?: Texture) {
  const { layer,finish } = workshop(envMap);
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
