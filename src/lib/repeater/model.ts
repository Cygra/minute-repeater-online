import * as T from 'three';
import { angle, going, motion, pressure, SLIDE_LENGTH, strike, TAU, toothOutline, winding, type Wheel, type XY } from './train';
import { buildReaders, layers } from './readers';
import { arc, bar, batch, box, disc, extrude, finishes, jewel, piece, polar, ring, screw, sector, shape, spiral, wire, type Finish, type Piece } from './workshop';
import type { Movement } from './mechanism';
import type { Part } from './parts';
import { buildCase } from './case';

export type Assemble = (id: Part, z: number, xy?: XY, update?: (g: Piece) => void) => Piece;

export function buildWatch(clock: Movement) {
  const m = finishes();
  const root = new T.Group();
  const parts: Piece[] = [];
  const updates: (() => void)[] = [];
  const assemble: Assemble = (key, z, xy, update) => {
    const g = piece(key, z, xy);
    parts.push(g);
    root.add(g);
    if (update) updates.push(() => update(g));
    return g;
  };
  const rep = clock.repeater;
  const wheel = (key: Part, w: Wheel, z: number, driver: () => number, mat: Finish, spokes = 5) => {
    const g = assemble(key, z, w.at, p => { p.rotation.z = angle(w, driver()); });
    const r = w.radius, rim = r - w.module * 1.37;
    const s = shape(toothOutline(w));
    if (r > .95) {
      s.holes.push(new T.Path().absarc(0, 0, rim - .11, 0, TAU, true));
      ring(g, mat, rim, .135, 0, .116);
      ring(g, m.champagne, rim - .036, .02, .058, .014);
      for (let i = 0; i < spokes; i++) {
        const a = TAU * i / spokes;
        bar(g, mat, [0, 0], polar(rim - .064, a), r * .116, 0, .092, .093);
      }
      ring(g, mat, .255 * r, r * .092, 0, .12);
    }
    extrude(g, s, mat, 0, .098, .002);
    if (w === motion.hours) {
      ring(g, mat, .37, .208, 0, .136);
    } else {
      disc(g, mat, Math.min(r * .54, .37), 0, .136);
      disc(g, m.steel, .117, 0, .21);
    }
    return g;
  };

  const goingDrive = () => clock.trainAngle;
  const motionDrive = () => clock.driver;
  const strikeDrive = () => rep.governorAngle;
  const barrel = wheel('barrel', going.barrel, -1.6, goingDrive, m.gold, 6);
  ring(barrel, m.brass, 3.46, .14, 0, .3);
  const mainSpring = assemble('barrel', -1.714, going.barrel.at, g => {
    g.rotation.z = angle(going.barrel, clock.trainAngle);
    g.scale.setScalar(1 - .15 * clock.going.reserve / (8 * TAU));
  });
  spiral(mainSpring, m.bridge, 3.38, 15, 0, .058);
  ring(barrel, m.champagne, 3.38, .045, -.154, .03);
  wheel('center', going.barrelPinion, -1.6, goingDrive, m.steel);
  wheel('center', going.centerWheel, -1.34, goingDrive, m.gold);
  wheel('third', going.thirdPinion, -1.34, goingDrive, m.steel);
  wheel('third', going.third, -1.08, goingDrive, m.brass, 6);
  wheel('fourth', going.fourthPinion, -1.08, goingDrive, m.steel);
  wheel('fourth', going.fourth, -.82, goingDrive, m.gold, 5);
  wheel('balance', going.escapePinion, -.82, goingDrive, m.steel);

  const escape = assemble('balance', -.59, going.escapePinion.at, g => {
    g.rotation.z = going.escapePinion.ratio * clock.trainAngle;
  });
  ring(escape, m.gold, .88, .11, 0, .095);
  for (let i = 0; i < 20; i++) {
    const a = TAU * i / 20;
    extrude(escape, [polar(.854, a-.08), polar(1.14, a+.09), polar(1.14, a+.15), polar(.84, a+.034)], m.gold, 0, .094, .005);
    if (!(i % 4)) bar(escape, m.gold, [0,0], polar(.79, a), .13, 0);
  }
  const anchor = assemble('balance', -.59, [3.92, -3.13], g => {
    g.rotation.z = .12 * Math.tanh(7 * Math.sin(clock.running * Math.PI * 4));
  });
  bar(anchor, m.steel, [-.92, .07], [.12, -.98], .13, 0);
  bar(anchor, m.steel, [-.43, -.44], [.58, .59], .13, 0);
  for (const p of [[-.92, .07], [.12, -.98]] as XY[]) box(anchor, m.ruby, .19, .19, .14, ...p, 0);
  const balanceAt: XY = [5.36, -1.62];
  const balance = assemble('balance', -.584, balanceAt, g => {
    g.rotation.z = Math.cos(clock.running * Math.PI * 4) * 3.65;
  });
  ring(balance, m.gold, 2.14, .215, 0, .23);
  ring(balance, m.champagne, 2.07, .048, .114, .038);
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16;
    const pos = polar(1.99, a);
    disc(balance, m.brass, .108, .098, .082, ...pos);
    if (!(i % 4)) bar(balance, m.gold, [0,0], pos, .174, -.042, .109, .12);
  }
  const hair = assemble('balance', -.432, balanceAt, g => {
    g.scale.setScalar(1 + .057 * Math.cos(clock.running * Math.PI * 4));
  });
  spiral(hair, m.blue, 1.68, 10, 0, .038);
  jewel(hair, m, 0, 0, 0, .247);

  wheel('motion', motion.cannon, layers.cannon, motionDrive, m.steel);
  wheel('motion', motion.minuteWheel, layers.cannon, motionDrive, m.gold);
  wheel('crown', motion.setting, layers.cannon, motionDrive, m.steel);
  wheel('motion', motion.hourPinion, -.04, motionDrive, m.brass);
  wheel('motion', motion.hours, -.04, motionDrive, m.gold, 6);

  // The going train and the repeater have independent barrels.
  const chimeBarrel = wheel('spring', strike.spring, -.39, strikeDrive, m.gold, 6);
  ring(chimeBarrel, m.champagne, 2.24, .11, .12, .27);
  const coil = assemble('spring', -.17, strike.spring.at, g => {
    g.rotation.z = rep.wind * .5;
    g.scale.setScalar(1 - .135 * rep.energy);
  });
  spiral(coil, m.steel, 2.15, 10, 0, .059);
  wheel('governor', strike.fastPinion, -.39, strikeDrive, m.steel);
  wheel('governor', strike.fast, -.13, strikeDrive, m.gold);
  wheel('governor', strike.fasterPinion, -.13, strikeDrive, m.steel);
  wheel('governor', strike.faster, .12, strikeDrive, m.gold);
  wheel('governor', strike.governor, .12, strikeDrive, m.steel);
  const fly = assemble('governor', .37, strike.governor.at, g => { g.rotation.z = rep.governorAngle * strike.governor.ratio; });
  for (const a of [0, Math.PI]) {
    sector(fly, m.gold, 1.19, .33, a - .4, a + 1.24, 0, .21);
    bar(fly, m.steel, [0,0], polar(1, a), .32, 0, .14, .17);
    screw(fly, m, ...polar(1, a), .115, .107);
  }
  jewel(fly, m, 0, 0, .1, .207);

  const windPinion = wheel('spring', winding, .12, () => rep.slide * SLIDE_LENGTH / winding.radius, m.gold);
  jewel(windPinion, m, 0, 0, .092);
  const slide = assemble('slide', .12, [-5.68 - winding.radius, .27], g => {
    g.position.y = .27 - rep.slide * SLIDE_LENGTH;
  });
  const rackPitch = Math.PI * winding.module;
  const tip = winding.module * .94, rootDepth = winding.module * 1.2;
  const profile: XY[] = [[-.39, -.61]];
  for (let i = -2; i <= 11; i++) {
    const y = (i + .5) * rackPitch;
    const w1 = rackPitch * .235 + rootDepth * Math.tan(pressure);
    const w2 = rackPitch * .235 - tip * Math.tan(pressure);
    profile.push([-rootDepth, y - w1], [tip, y - w2], [tip, y + w2], [-rootDepth, y + w1]);
  }
  profile.push([-.39, 4.06]);
  extrude(slide, profile, m.steel, 0, .14, .004);
  bar(slide, m.bridge, [-.28, 1.28], [-3.56, 1.28], .49, 0, .14);
  screw(slide, m, -.255, 1.28, .085, .1);

  // A sprung detent catches the gathering assembly until the slide reaches
  // the bottom of the slot. Its ruby nose is lifted by the slide pin.
  disc(slide, m.gold, .12, .145, .32, -.23, .62);
  const lock = assemble('spring', .32, [-5.17, -2.67], g => {
    g.rotation.z = rep.locked && rep.phase !== 'return'
      ? .38 : Math.max(0, rep.slide - .86) * .38 / .14;
  });
  bar(lock, m.silver, [0,0], [-1.62,.43], .33, 0, .106, .18);
  bar(lock, m.silver, [0,0], [1.59,.96], .33, 0, .106, .134);
  disc(lock, m.ruby, .128, .026, .128, -1.6,.43);
  jewel(lock, m, 0,0,.065);
  const pawl = assemble('spring', .24, [-5.17, -2.67]);
  wire(pawl, m.blue, [[-1.15,-.86],[.21,-.79],[.72,-.51],[.72,.32]], 0,.041);

  buildReaders(assemble, clock, m);

  for (const tone of ['low','high'] as const) {
    const s = tone === 'low' ? 1 : -1;
    const radius = s === 1 ? 8.115 : 7.865;
    const gong = assemble(tone, 1.41, [0,0], g => {
      const t = rep.hammers[tone].sinceHit;
      g.scale.setScalar(1 + .005 * Math.sin(t * 143) * Math.exp(-10 * t));
    });
    const start = -Math.PI/2 + s * .054;
    wire(gong, s === 1 ? m.steel : m.gold, arc(radius, start, start + s * (s === 1 ? 6.03 : 5.15), 180), 0, .075);
    box(gong, m.bridge, .54, .39, .23, .46 * s, -7.98, 0);
    screw(gong, m, .46 * s, -7.98, .13, .109);
    const pivot: XY = [s * 4.97, -4.02];
    const arm = assemble(tone, 1.41, pivot, g => { g.rotation.z = -s * .26 * rep.hammers[tone].lift; });
    const head: XY = [s * -1.53, 4.02 - Math.sqrt((radius - .39) ** 2 - 3.44 ** 2)];
    bar(arm, m.steel, [0,0], head, .31, 0, .18, .52);
    const block = box(arm, m.bridge, 1.06, .66, .32, ...head, 0, s * .47);
    const shoe = box(arm, m.silver, .93, .52, .078, ...head, .171, block.rotation.z);
    shoe.position.z += .018;
    disc(arm, m.steel, .417, 0, .225);
    jewel(arm, m, 0, 0, .13);
    const pallet = assemble(tone, 1.065, pivot, g => { g.rotation.z = s * rep.hammers[tone].pallet * .112; });
    bar(pallet, m.gold, [0,0], [-s * 1.35,-.81], .33, 0, .13, .12);
    disc(pallet, m.blue, .092, -.203, .756, -s * 1.35, -.81);
    bar(pallet, m.gold, [-s * .8,-.46], [-s * .79,-1.38], .14, 0, .1);
  }

  buildCase(assemble, clock, m);
  for (const g of parts) {
    batch(g);
    g.userData.base = g.position.z;
  }
  function update() {
    for (const g of parts) g.position.z = g.userData.base * clock.layerSpacing;
    for (const update of updates) update();
  }
  update();
  return { root, parts, update };
}
