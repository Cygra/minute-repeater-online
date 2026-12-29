import * as T from 'three';
import { add, bar, box, disc, extrude, jewel, polar, ring, screw, sector, type Palette, type Piece } from './workshop';
import { angle, going, motion, SLIDE_LENGTH, TAU, type XY } from './train';
import { layers } from './readers';
import type { Assemble } from './model';
import type { Movement } from './mechanism';

function chapterRing(g: Piece, radius: number, width: number, z: number, small = false) {
  // Geometry checks can build the complete movement without a canvas.
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  const n = canvas.width = canvas.height = small ? 512 : 2048;
  const c = canvas.getContext('2d')!;
  c.translate(n / 2, n / 2);
  c.fillStyle = '#10151c';
  c.fillRect(-n / 2, -n / 2, n, n);
  const k = n / 2 / radius;
  c.scale(k, k);
  c.fillStyle = '#f9d292';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const roman = ['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI'];
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    const w = width * (major ? .067 : .026);
    const length = width * (major ? .24 : .125);
    c.fillRect(-w/2, -radius + width * .045, w, length);
    if (major && (!small || i % 15 === 0)) {
      c.font = (small ? 'bold ' : '') + width * (small ? .54 : .72) + 'px "Times New Roman", serif';
      c.fillText(small ? String(i || 60) : roman[i/5], 0, -radius + width * .657);
    }
    c.rotate(TAU / 60);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const geo = new T.RingGeometry(radius - width, radius, 192);
  const mat = new T.MeshStandardMaterial({ map: texture, roughness: .84, metalness: .04, emissiveMap: texture, emissive: 0x878787 });
  add(g, geo, mat, 0, 0, z);
}

export function buildCase(part: Assemble, clock: Movement, m: Palette) {
  const body = part('case', 0);
  // An open case band, with alternating polished and satin surfaces.
  ring(body, m.dark, 9.86, .49, 0, 3.58, 0, 0, .145);
  ring(body, m.steel, 9.97, .38, .02, 2.98, 0, 0, .14);
  for (const side of [1,-1]) {
    ring(body, m.gold, 10.015, .24, side * 1.32, .126);
    ring(body, m.ink, 9.994, .18, side * 1.12, .1);
    ring(body, m.steel, 10.047, .28, side * 1.64, .23, 0, 0, .078);
  }
  // Openworked mainplate and rear bridges.
  const rear = part('case', -1.92);
  ring(rear, m.steel, 9.86, 1.29, -.074, .39, 0, 0, .131);
  ring(rear, m.gold, 9.36, .18, -.263, .088);
  ring(rear, m.dark, 9.14, .41, -.245, .11);
  ring(rear, m.champagne, 8.65, .118, -.226, .16);
  ring(rear, m.bridge, 8.53, .59, 0, .22);
  const positions: XY[] = [going.barrel.at, [0,0], going.third.at, going.fourth.at, going.escapePinion.at, [5.36,-1.62]];
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 + .125;
    disc(rear, m.gold, .18, -.306, .066, ...polar(8.942, a));
    box(rear, m.dark, .29, .059, .01, ...polar(8.942, a), -.346, a + .45);
  }
  for (const [i, xy] of positions.entries()) {
    const start = polar(8.28, [2.37, 1.12, 3.53, 4.48, 5.27, 6.24][i]);
    bar(rear, m.bridge, start, xy, 1.43, -.04, .27, .82);
    bar(rear, m.steel, start, xy, 1.23, -.176, .048, .58);
    disc(rear, m.bridge, .56, -.08, .217, ...xy);
    disc(rear, m.gold, .398, -.205, .11, ...xy);
    disc(rear, m.ruby, .243, -.277, .088, ...xy);
    disc(rear, m.steel, .088, -.345, .059, ...xy);
    const pin = part('case', -.97, xy);
    disc(pin, m.steel, .106, 0, 1.72);
  }
  bar(rear, m.bridge, positions[2], positions[3], .61, -.035, .201);
  bar(rear, m.bridge, positions[5], positions[4], .68, -.03, .21);

  const plate = part('case', -.57);
  ring(plate, m.brass, 9.42, 1.18, 0, .26);
  ring(plate, m.gold, 8.42, .28, .08, .168);
  for (const [a, b] of [[.05, 1.22],[1.67, 2.74],[3.51, 4.12],[5.08,5.82]]) {
    sector(plate, m.bridge, 8.24, 1.02, a, b, 0, .217);
    sector(plate, m.steel, 7.32, .071, a, b, .117, .041);
    for (const t of [a+.12, b-.12]) screw(plate, m, ...polar(7.676, t), .154, .18);
  }

  const top = part('case', 1.705);
  ring(top, m.gold, 8.55, .225, 0, .192);
  for (const [a, b] of [[.26, 1.16],[1.75,2.61],[3.37,3.93],[5.54,6.05]]) {
    sector(top, m.dark, 8.34, .803, a, b, 0, .21);
    sector(top, m.steel, 8.28, .685, a+.01,b-.01, .099, .085);
    sector(top, m.bridge, 8.192, .497, a+.02, b-.02, .142, .045);
    for (const t of [a+.075,b-.075]) screw(top, m, ...polar(7.95, t), .184, .203);
  }
  // Narrow bridges leave a view down to the governor and both spring barrels.
  for (const [a, x, y] of [[2.48,-4.65,3.19],[1.57,-.7725,5.4977],[.13,6.875,-.015],[3.48,-5.68,.27]]) {
    const start = polar(8.39, a);
    bar(top, m.steel, start, [x,y], .927, 0, .157, .64);
    bar(top, m.bridge, start, [x,y], .684, .078, .056, .41);
    disc(top, m.steel, .43, .04, .154, x, y);
    jewel(top, m, x,y,.135,.248);
  }

  const bezel = part('case', 1.988);
  ring(bezel, m.steel, 10.023, .67, 0, .477, 0, 0, .169);
  ring(bezel, m.champagne, 9.941, .112, .195, .073);
  ring(bezel, m.ink, 9.777, .04, .231, .013);
  ring(bezel, m.gold, 9.553, .167, .213, .111);
  const chapter = part('dial', 1.942);
  ring(chapter, m.ink, 9.53, 1.309, 0, .28);
  ring(chapter, m.champagne, 8.321, .104, .109, .146);
  chapterRing(chapter, 9.444, 1.154, .147);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    box(chapter, m.champagne, .17, .08, .066, ...polar(9.373, a), .183, a);
  }

  const crown = part('crown', 0, [11.22, 0], g => {
    g.rotation.order = 'YXZ';
    g.rotation.y = Math.PI / 2;
    g.rotation.z = clock.crown;
  });
  disc(crown, m.steel, .263, -2.19, 4.38);
  disc(crown, m.dark, .648, -.682, .49);
  disc(crown, m.brass, .978, 0, 1.18);
  for (let i = 0; i < 40; i++) {
    const a = i * TAU / 40;
    disc(crown, m.champagne, .057, 0, 1.105, ...polar(.98, a));
  }
  for (const s of [-1, 1]) ring(crown, m.gold, .992, .57, .564 * s, .144, 0, 0, .059);
  disc(crown, m.steel, .789, .634, .146);
  ring(crown, m.gold, .698, .123, .72, .12);
  add(crown, new T.SphereGeometry(.565, 32, 16), m.blue, 0, 0, .711).scale.z = .421;
  const rail = part('slide', .12);
  box(rail, m.dark, .32, 5.29, 1.41, -9.95, -.02, 0);
  box(rail, m.gold, .12, 5.153, .957, -10.076, -.02, 0);
  const slide = part('slide', .12, [-10.52, 0], g => { g.position.y = 1.55 - SLIDE_LENGTH * clock.repeater.slide; });
  box(slide, m.brass, .86, 2.06, 1.179, 0, 0, 0);
  box(slide, m.gold, .556, 1.991, 1.25, -.04, 0, 0);
  for (let i = -6; i <= 6; i++) box(slide, m.champagne, .681, .063, 1.302, -.05, i * .145, 0);
  for (const s of [-1,1]) box(slide, m.steel, .716, .141, 1.258, -.033, s * 1.014, 0);

  const small = part('fourth', 1.703, going.fourth.at);
  ring(small, m.gold, 1.776, .531, 0, .119);
  ring(small, m.champagne, 1.298, .049, .062, .054);
  chapterRing(small, 1.707, .419, .069, true);
  const needle = part('fourth', 1.88, going.fourth.at, g => { g.rotation.z = clock.trainAngle * going.fourth.ratio; });
  bar(needle, m.red, [0,-.41], [0,1.483], .106, 0, .064, .044);
  disc(needle, m.gold, .176, .036, .072);
  disc(needle, m.blue, .09, .087, .038);

  for (const hour of [true,false]) {
    const hand = part('dial', hour ? 2.147 : layers.minuteHand, [0,0], g => {
      g.rotation.z = hour ? angle(motion.hours, clock.driver) - motion.hours.phase : clock.driver;
    });
    const w = hour ? .34 : .24, l = hour ? 5.584 : 7.945;
    const outline: XY[] = [[-w*.54,-.94],[-w,1.66],[0,l],[w,1.66],[w*.54,-.94],[0,-1.157]];
    extrude(hand, outline, m.ink, 0, .114, .039);
    extrude(hand, outline, m.champagne, .061, .053);
    extrude(hand, [[-w*.62,1.57],[0,.41],[w*.62,1.57],[0,l-.823]], m.white, .096, .032, .006);
    disc(hand, m.gold, .407, .024, .14);
  }
  const arbor = part('dial', 2.51);
  disc(arbor, m.steel, .29, 0, .144);
  ring(arbor, m.champagne, .337, .136, .028, .113);
  disc(arbor, m.blue, .18, .078, .077);
}
