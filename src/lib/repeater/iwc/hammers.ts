import type { Movement } from '../mechanism';
import type { Tone } from '../snails';
import { TAU, type XY } from '../train';
import { arc, strip, type Layer } from './plate';
import { axes, turn } from './works';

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
    if (Math.hypot(u-x,v-y) < r-9.5) a = mid;
    else b = mid;
  }
  return (a+b)/2;
}
export const strikeAngle = { low: impact('low'), high: impact('high') };
export function hammerAngle(tone: Tone, lift: number) {
  return strikeAngle[tone] - lift * (tone === 'low' ? .16 : .24);
}

export function buildHammers(layer: Layer, clock: Movement) {
  const { hammers } = clock.repeater;
  for (const tone of ['low','high'] as const) {
    const { r,start,end } = bells[tone];
    const line = arc(axes.gongs,r,start,end,270);
    const gong = layer(tone,12,line[0],() => {
      const t = hammers[tone].sinceHit;
      return .004*Math.sin(t*141)*Math.exp(-12*t);
    });
    gong.plate(strip(line,17.2),tone === 'low' ? 58 : 70,0,15);
    gong.plate(strip(arc(axes.gongs,r+1,start,end,270),1.4),159,7.6,.6,[],0);
    gong.disc(line[line.length-1],8.6,58,0,15);
  }
  const mount = layer('case',23);
  mount.plate('M939 152 Q1046 214 1109 335 L1101 339 Q1066 347 1114 371 L1117 386 Q1083 392 1064 370 C1038 337 974 356 985 411 Q975 389 957 390 Q939 388 925 403 Q909 416 881 402 L846 384 Q831 361 858 367 L897 388 Q911 395 928 379 L956 346 Q971 331 993 334 Q1022 335 1046 300 Q1056 280 1024 245 Q982 200 933 162',241);
  mount.screw([1067,303],19,.12);
  mount.screw([1099,352],14,-.77);
  mount.screw([973,362],12,.77);
  mount.disc([1043,279],11,151,4);
  mount.disc([1043,279],7,210,6);

  const low = layer('low',12,axes.low,() => hammerAngle('low',hammers.low.lift));
  low.plate('M818 130 L834 145 L840 188 Q857 190 862 180 Q878 177 892 208 L983 282 C1014 306 998 343 962 336 L902 316 Q876 313 857 326 Q845 335 839 320 Q847 291 893 297 L935 310 Q952 309 950 293 L931 280 Q925 263 938 263 L956 268 L875 223 Q862 222 848 242 Q837 264 810 250 C780 263 741 251 756 215 Q783 160 818 130',225,0,8);
  low.plate('M818 130 L834 145 L836 176 L786 161 Q800 143 818 130',250,5,3);
  low.plate(strip([[785,165],[836,179]],2),104,6,2);
  low.screw([801,193],13,-1.3,7);
  low.screw([779,233],13,-1.2,7);
  low.bearing(axes.low,15,8);
  const returnSpring = layer('low',21);
  returnSpring.plate('M728 304 Q759 245 806 228 Q847 209 845 177 Q848 147 884 159 L916 176 Q873 204 900 214 Q921 215 934 201 L943 219 Q927 237 901 236 Q874 236 851 261 Q835 276 819 261 Q804 253 798 265 Q788 284 824 280 L926 288 Q946 299 945 303 Q930 295 919 294 L798 286 Q779 283 775 276 Q756 280 741 306',193);
  returnSpring.screw([869,176],20,0);
  returnSpring.screw([912,196],14,-.55);
  returnSpring.screw([835,247],13,-.85);

  const high = layer('high',12,axes.high,() => hammerAngle('high',hammers.high.lift));
  high.plate('M1045 398 L1072 439 L1044 442 Q1012 445 1025 484 L1068 583 Q1072 570 1068 569 L1088 569 L1104 611 C1115 645 1073 661 1050 629 L961 521 L990 516 L1058 596 Q1076 605 1071 591 L1005 486 L992 422 Q998 407 1013 406',227,0,8);
  high.plate('M1045 398 L1072 439 L1046 441 L1021 404',250,5,3);
  high.plate(strip([[1016,405],[1041,442]],2),100,6,2);
  high.bearing(axes.high,20,8);
  const leaf = layer('high',20);
  leaf.plate(strip('M1061 588 Q1009 534 1000 495 L984 412 Q981 371 941 392',4),198);

  const q = layer('low',32,axes.lowPallet,() => -.17*hammers.low.pallet);
  q.plate('M699 330 Q707 306 738 305 L864 289 Q869 293 868 303 L762 325 Q736 325 749 348 L766 363 L745 366 L728 354 L711 359 L716 340',228);
  q.plate('M749 326 L792 359 Q798 368 813 361 Q839 355 850 366 L847 374 Q807 368 796 376 L798 397 L784 391',220,6);
  q.bearing(axes.lowPallet,12,10);
  const o = layer('high',33,axes.highPallet,() => .19*hammers.high.pallet);
  o.plate('M787 441 L783 407 Q782 382 806 395 L893 433 Q905 439 920 431 C955 419 982 439 982 466 L983 509 L972 508 L964 463 Q960 438 931 448 Q906 460 891 451 L827 413 Q816 406 812 418 L797 427 L793 446',235);
  o.bearing(axes.highPallet,12);
}
