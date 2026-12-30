import type { Movement } from '../mechanism';
import type { Tone } from '../snails';
import { clamp, TAU, type XY } from '../train';
import { arc, strip, type Layer } from './plate';
import { axes, radial, turn } from './works';

export const gongRadius = 9.5;
export const bells = {
  low: { r: 507, start: -.581, end: TAU-.75, shoe: [818,130] as XY },
  high: { r: 465, start: -.842, end: TAU-1.311, shoe: [1072,439] as XY },
};

// Rotate the entire hammer about its bearing until the outer corner of
// the shoe reaches the inner edge of its gong. Positive lift withdraws it.
function impact(tone: Tone) {
  const { r, shoe } = bells[tone];
  const [x,y] = axes.gongs;
  let a = 0, b = .25;
  for (let i=0; i<40; i++) {
    const mid = (a+b)/2;
    const [u,v] = turn(shoe,axes[tone],mid);
    if (Math.hypot(u-x,v-y) < r-gongRadius) a = mid;
    else b = mid;
  }
  return (a+b)/2;
}
export const strikeAngle = { low: impact('low'), high: impact('high') };
export function hammerAngle(tone: Tone, lift: number) {
  return strikeAngle[tone] - lift * (tone === 'low' ? .16 : .24);
}

// Pins on the actual tails. Each rocker is tangent to its pin, with
// a little lost motion at rest so the hammer can fly and rebound freely.
export const tails = { low: [852,306], high: [972,523] } satisfies Record<Tone,XY>;
const pivots = { low: axes.lowPallet, high: axes.highPallet };
export const tailRadius = 7;
function tangent(tone: Tone, lift: number) {
  const [x,y] = turn(tails[tone],axes[tone],hammerAngle(tone,lift));
  const [u,v] = pivots[tone];
  return Math.atan2(y-v,x-u)-Math.asin(tailRadius/Math.hypot(x-u,y-v));
}
export function rockerAngle(tone: Tone, tension: number) {
  return tangent(tone,.18*clamp(tension/.1)+.82*tension)-tangent(tone,0);
}

export function buildHammers(layer: Layer, clock: Movement) {
  const repeater = clock.repeater;
  for (const tone of ['low','high'] as const) {
    const { r,start,end } = bells[tone];
    const line = arc(axes.gongs,r,start,end,270);
    const wire = layer(tone,12,line[0],() => {
      const t = repeater.hammers[tone].sinceHit;
      return .004*Math.sin(t*141)*Math.exp(-12*t);
    });
    wire.gong(line,gongRadius,tone === 'low' ? 139 : 159);
  }
  const mount = layer('case',23);
  mount.plate('M939 152 Q1046 214 1109 335 L1101 339 Q1066 347 1114 371 L1117 386 Q1083 392 1064 370 C1038 337 974 356 985 411 Q975 389 957 390 Q939 388 925 403 Q909 416 881 402 L846 384 Q831 361 858 367 L897 388 Q911 395 928 379 L956 346 Q971 331 993 334 Q1022 335 1046 300 Q1056 280 1024 245 Q982 200 933 162',241);
  mount.screw([1067,303],19,.12);
  mount.screw([1099,352],14,-.77);
  mount.disc([973,362],14,173,2);
  mount.disc([1043,279],11,151,4);
  mount.disc([1043,279],7,210,6);

  for (const tone of ['low','high'] as const) {
    const foot = radial(axes.gongs,bells[tone].r,bells[tone].start);
    const anchor: XY = tone === 'low' ? [1067,303] : [1005,232];
    mount.plate(strip([foot,anchor],22),189,-1,7);
    mount.post(12,10,foot);
    mount.screw(foot,9,.9);
  }
  mount.post(-65,10,[1067,303]);

  const low = layer('low',12,axes.low,() => hammerAngle('low',repeater.hammers.low.lift));
  low.plate('M818 130 L834 145 L840 188 Q857 190 862 180 Q878 177 892 208 L983 282 C1014 306 998 343 962 336 L902 316 Q876 313 857 326 Q845 335 839 320 Q847 291 893 297 L935 310 Q952 309 950 293 L931 280 Q925 263 938 263 L956 268 L875 223 Q862 222 848 242 Q837 264 810 250 C780 263 741 251 756 215 Q783 160 818 130',225,0,8);
  low.plate('M818 130 L834 145 L836 176 L786 161 Q800 143 818 130',250,5,3);
  low.plate(strip([[785,165],[836,179]],2),104,6,2);
  low.screw([801,193],13,-1.3,7);
  low.screw([779,233],13,-1.2,7);
  low.bearing(axes.low,15,8);
  const high = layer('high',12,axes.high,() => hammerAngle('high',repeater.hammers.high.lift));
  high.plate('M1045 398 L1072 439 L1044 442 Q1012 445 1025 484 L1068 583 Q1072 570 1068 569 L1088 569 L1104 611 C1115 645 1073 661 1050 629 L961 521 L990 516 L1058 596 Q1076 605 1071 591 L1005 486 L992 422 Q998 407 1013 406',227,0,8);
  high.plate('M1045 398 L1072 439 L1046 441 L1021 404',250,5,3);
  high.plate(strip([[1016,405],[1041,442]],2),100,6,2);
  high.bearing(axes.high,20,8);
  for (const tone of ['low','high'] as const) {
    const hammer = tone === 'low' ? low : high;
    const pin = tails[tone], pivot = pivots[tone];
    hammer.disc(pin,11,222,0,8);
    hammer.post(35,tailRadius,pin);
    const end = layer(tone,35,axes[tone],() => hammerAngle(tone,repeater.hammers[tone].lift));
    end.disc(pin,tailRadius,219,0,6,'brass');
    end.disc(pin,4,149,4,3,'blued');
    const arm = layer(tone,35,pivot,() => rockerAngle(tone,repeater.hammers[tone].pallet));
    const a = tangent(tone,0), length = tone === 'low' ? 140 : 215;
    const point = (along: number, across: number) =>
      turn([pivot[0]+along,pivot[1]+across],pivot,a);
    arm.plate([point(-14,0),point(8,7),point(40,-4),point(length-45,0),
      point(length,0),point(length,-10),point(length-42,-15),
      point(48,-17),point(17,-27),point(-8,-20)],234,0,6,[],0);
    arm.bearing(pivot,13);
    // The rocker lifts from above. The blade bears on the opposite
    // side of the tail pin and returns it when the tooth clears.
    const root: XY = tone === 'low' ? [875,181] : [973,362];
    const seat = layer(tone,24,root);
    seat.disc(root,18,215,0,5);
    seat.screw(root,13,.62);
    if (tone === 'low') seat.post(-65,8);
    const blade = layer(tone,24,root);
    const rest = turn(pin,axes[tone],hammerAngle(tone,0));
    const y = rest[1]+tailRadius+2;
    const path = tone === 'low' ?
      `M875 181 C880 235 787 233 799 290 Q803 ${y} 827 ${y} L860 ${y}` :
      `M973 362 Q1016 374 1018 440 L1019 493 Q1019 ${y} 995 ${y} L969 ${y}`;
    blade.leaf(path,rest,() => turn(pin,axes[tone],hammerAngle(tone,repeater.hammers[tone].lift)));
  }
}
