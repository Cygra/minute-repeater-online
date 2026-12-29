import { jumperAngle, jumperArm, jumperPivot, pinBearing, pinOrbit, pinRadius, starOutline } from './indexing';
import { channels, probeTip, racks, type Rack } from './snails';
import { TAU, type XY } from './train';
import { arc, bar, disc, extrude, jewel, polar, ring, screw, sector, shape, wire, type Finish, type Palette, type Piece } from './workshop';
import type { Movement } from './mechanism';
import type { Assemble } from './model';

export const layers = { cannon: -.31, star: .15, hour: .48, quarter: .82, minute: 1.16, minuteHand: 2.334 };
export const rimHeight = .08;

export function buildReaders(assemble: Assemble, clock: Movement, m: Palette) {
  const rep = clock.repeater;
  const starPosition = racks.hour.center;
  const starRadius = .197, arborRadius = .138, tubeRadius = .252;
  function bored(points: XY[], bore: number) {
    const disk = shape(points);
    disk.holes.push(shape(arc(bore, 0, TAU, 48).slice(0, -1)));
    return disk;
  }

  // Keep each shaft continuous as the plates separate. The minute arbor
  // passes through the hour wheel. A concentric sleeve carries the latched
  // snails and the indexing finger while the hands can continue running.
  function shaft(key: 'cannon' | 'hourIndex', at: XY, bottom: number, top: number,
                 radius: number, inner: number, rotation: () => number) {
    const group = assemble(key, (bottom + top) / 2, at, g => {
      g.rotation.z = rotation();
      g.scale.z = clock.layerSpacing;
    });
    const height = top - bottom;
    if (inner) ring(group, m.gold, radius, radius - inner, 0, height);
    else disc(group, m.steel, radius, 0, height);
  }
  shaft('cannon', [0,0], layers.cannon, layers.minuteHand, arborRadius, 0, () => clock.driver);
  shaft('cannon', [0,0], layers.star, layers.minute, tubeRadius, .155, () => clock.cams.minute);
  shaft('hourIndex', starPosition, -.048, layers.hour, starRadius, 0, () => clock.cams.hour);

  const support = assemble('hourIndex', -.048);
  bar(support, m.bridge, starPosition, [5.15, 6.18], .54, 0, .131, .94);
  ring(support, m.gold, .358, .148, 0, .18, ...starPosition);
  screw(support, m, 4.86, 5.82, .069);

  const star = assemble('hourIndex', layers.star, starPosition, g => { g.rotation.z = clock.cams.hour; });
  extrude(star, bored(starOutline, starRadius), m.steel, 0, .113, 0);
  ring(star, m.gold, .372, .372 - starRadius, .063, .107);
  const jumper = assemble('hourIndex', layers.star, jumperPivot, g => {
    g.rotation.z = jumperAngle(clock.cams.hour);
  });
  bar(jumper, m.steel, [0,0], jumperArm, .253, .116, .085, .095);
  wire(jumper, m.steel, [[0,0],[.59,-.6],[1.44,-1.97],[1.49,-2.61]], .105, .061);
  jewel(jumper, m, 0, 0, .092, .186);
  disc(jumper, m.ruby, pinRadius, .05, .188, ...jumperArm);
  const finger = assemble('hourIndex', layers.star, [0,0], g => { g.rotation.z = clock.cams.minute; });
  ring(finger, m.brass, .349, .349 - arborRadius, -.034, .068);
  ring(finger, m.gold, .349, .349 - tubeRadius, .078, .156);
  bar(finger, m.gold, polar(.253, pinBearing), polar(pinOrbit, pinBearing), .22, .117, .084, .12);
  disc(finger, m.blue, pinRadius, .05, .20, ...polar(pinOrbit, pinBearing));

  // Sectors and feelers share the pivot and rotate as a single rigid body.
  function buildRack(g: Piece, rack: Rack, mat: Finish) {
    const { sign, trips, pitch } = rack;
    const end = probeTip(rack, 0);
    const bend = probeTip(rack, -.17);
    const shoulder = probeTip(rack, -.067);
    // The shank must clear the higher neighbouring steps. End the bevel
    // before the blade, which has a single contact vertex on the top rim.
    bar(g, mat, [0,0], bend, .34, .139, .078, .196);
    bar(g, mat, bend, shoulder, .196, .139, .078, .127);
    const dx = shoulder[0] - end[0], dy = shoulder[1] - end[1];
    const normal = .076 / Math.hypot(dx, dy);
    const blade = extrude(g, [end,
      [shoulder[0] + dy * normal, shoulder[1] - dx * normal],
      [shoulder[0] - dy * normal, shoulder[1] + dx * normal],
    ], m.champagne, rimHeight + .051, .102, 0);
    const vertices = blade.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      if (vertices.getZ(i) < 0 && Math.hypot(vertices.getX(i) - end[0], vertices.getY(i) - end[1]) > .001) {
        vertices.setZ(i, vertices.getZ(i) + .036);
      }
    }
    blade.geometry.computeVertexNormals();
    disc(g, m.gold, .113, .172, .05, ...bend);
    disc(g, m.ruby, .065, .198, .025, ...bend);
    for (const { tone } of rack.pallets) {
      const teeth = trips.filter(t => t.tone === tone);
      const { radius, angle: first } = teeth[0];
      const last = teeth[teeth.length - 1].angle;
      const a = first - sign * pitch * .59, b = last + sign * pitch * .59;
      const base = radius - .098;
      sector(g, mat, base, .28, a, b, 0, .11);
      for (const tooth of teeth) {
        const a = tooth.angle;
        extrude(g, [polar(base - .02, a - pitch * .43), polar(radius + .018, a - pitch * .15),
          polar(radius + .018, a + pitch * .14), polar(base - .02, a + pitch * .42)], mat, 0, .107, .003);
      }
      for (const ang of [a + sign * pitch * .24, b - sign * pitch * .24]) {
        bar(g, mat, [0,0], polar(base - .085, ang), .253, 0, .094, .129);
      }
      sector(g, m.champagne, base - .163, .028, a, b, .055, .016);
    }
    disc(g, mat, .422, .047, .238);
    jewel(g, m, 0, 0, .15);
  }
  for (const id of channels) {
    const rack = racks[id], z = layers[id];
    const cam = assemble(`${id}Cam`, z, rack.center, g => { g.rotation.z = clock.cams[id]; });
    const camMat = { hour: m.gold, quarter: m.steel, minute: m.gold }[id];
    // A bevel here would expand the active radius beyond the stop.
    const bore = id === 'hour' ? starRadius : tubeRadius;
    extrude(cam, bored(rack.outline, bore), camMat, 0, 2 * rimHeight, 0);
    ring(cam, m.brass, .6, .16, .084, .06);
    ring(cam, m.blue, .36, .36 - bore, .093, .082);
    if (id === 'hour') jewel(cam, m, 0, 0, .151);
    const lever = assemble(`${id}Rack`, z, rack.pivot, g => { g.rotation.z = -rack.sign * rep.travel[id]; });
    buildRack(lever, rack, id === 'quarter' ? m.bridge : m.steel);
    const spring = assemble(`${id}Rack`, z, rack.pivot);
    wire(spring, m.blue, arc(.553, .12, 4.7).concat([[-.008,-.64], [.12,-.94]]), .095, .034);
  }
}
