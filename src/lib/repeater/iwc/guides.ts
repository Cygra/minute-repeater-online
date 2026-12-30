import type { Group } from 'three';
import type { Part } from '../parts';
import type { XY } from '../train';
import { train, unit } from './layout';
import { axes } from './works';

// Labels are specified on their own moving parts, in assembly coordinates.
// The viewer projects the corresponding mesh point after each animation step.
type Label = [name: string, id: Part, layer: number, at: XY, row: number, pivot?: XY];
type Guide = {
  title: string;
  frame: [x: number, y: number, radius: number];
  caption: string;
  visible?: Part[];
  left: Label[];
  right: Label[];
};

export const guides = {
  overview: {
    title: '整机', frame: [652,591,570],
    caption: '左侧读时，中间的齿条控制敲击次数，右侧的轮系控制节奏。',
    left: [
      ['六臂轮','cannon',39,axes.minute,.12],
      ['上弦杆','slide',-4,axes.wind,.46],
      ['止动钩','motion',15,[379,819],.84],
    ],
    right: [
      ['时锤','low',12,[800,193],.10,axes.low],
      ['分锤','high',12,[1046,426],.37,axes.high],
      ['调速器','governor',-5,axes.fly,.84,axes.fly],
    ],
  },
  reading: {
    title: '读时', frame: [501,451,262],
    caption: '六臂轮每 90 分钟转一圈，推动计数杆。刻星轮每刻跳一齿，每小时拨动一次时星轮。',
    visible: ['cannon','hourIndex','hourCam','quarterCam','minuteCam'],
    left: [
      ['计数杆','minuteCam',22,[382,403],.24],
      ['时星轮','hourIndex',9,axes.hour,.68,axes.hour],
    ],
    right: [
      ['刻星轮','hourIndex',33,axes.quarter,.19,axes.quarter],
      ['六臂轮','cannon',39,axes.minute,.55],
      ['分针轴','cannon',45,axes.gongs,.83],
    ],
  },
  winding: {
    title: '上弦', frame: [462,574,360],
    caption: '左侧扇齿带动发条轴。销钉抵住时蜗形轮，走足行程才会解锁分齿条。',
    visible: ['slide','hourCam','motion','spring'],
    left: [
      ['上弦扇齿','slide',-45,[557,391],.17],
      ['时蜗形轮','hourCam',-4,axes.hour,.42],
      ['止动钩','motion',15,[366,698],.78],
    ],
    right: [
      ['上弦小齿轮','spring',-45,axes.barrel,.28,axes.barrel],
      ['发条盒','spring',-35,[765,508],.68],
    ],
  },
  hour: {
    title: '报时', frame: [604,405,443],
    caption: '小时台阶限定上弦量。共用齿条回转，每过一个时齿，拨爪经传力杆提起时锤。',
    visible: ['slide','hourCam','spring','hourRack','low'],
    left: [
      ['时蜗形轮','hourCam',-4,axes.hour,.24],
      ['读时销','slide',-4,[411,586],.69],
      ['共用齿条','hourRack',-17,[711,524],.49],
    ],
    right: [
      ['时锤','low',12,[800,193],.08,axes.low],
      ['传力杆','low',35,[798,309],.32,axes.lowPallet],
      ['低音拨爪','low',-17,[718,351],.62],
    ],
  },
  quarter: {
    title: '报刻', frame: [743,405,373],
    caption: '计刻杆限定共用齿条的余程。两排齿错开，先提分锤，再提时锤，一对双音报一刻。',
    visible: ['quarterCam','quarterRack','hourRack','low','high'],
    left: [
      ['计刻杆','quarterRack',0,axes.hand,.15],
      ['刻蜗形轮','quarterCam',0,axes.quarter,.46],
      ['共用齿条','hourRack',-17,[711,524],.80],
    ],
    right: [
      ['时锤','low',12,[800,193],.08,axes.low],
      ['低音拨爪','low',-17,[718,351],.30],
      ['高音拨爪','high',-11,[789,409],.57],
      ['分锤','high',12,axes.high,.80,axes.high],
    ],
  },
  minute: {
    title: '报分', frame: [698,482,454],
    caption: '六臂轮推动计数杆。分齿条落到相应台阶，离合接通后顺时针回转，内齿逐个拨动分锤。',
    visible: ['minuteCam','minuteRack','cannon','spring','high'],
    left: [
      ['计数杆','minuteCam',22,[378,412],.18],
      ['六臂轮','cannon',39,axes.minute,.48],
      ['分齿条','minuteRack',15,[457,706],.84],
    ],
    right: [
      ['滚子离合','spring',15,axes.barrel,.13],
      ['高音拨爪','high',15,[815,423],.35],
      ['分锤','high',12,axes.high,.68,axes.high],
    ],
  },
  regulator: {
    title: '调速', frame: [820,553,365],
    caption: '上弦时空转轮与轴齿脱开。回程时滚子楔紧，轮系逐级增速，离心飞翼张开限速。',
    visible: ['spring','governor'],
    left: [
      ['第一轮','spring',-45,train[0][1].at,.22,train[0][1].at],
      ['发条轴','spring',-45,axes.barrel,.51,axes.barrel],
      ['末级轮','governor',8,axes.third,.80,axes.third],
    ],
    right: [
      ['空转轮','governor',-45,axes.free,.20],
      ['增速轮','governor',-5,axes.second,.46,axes.second],
      ['离心飞翼','governor',-5,axes.fly,.85,axes.fly],
    ],
  },
} satisfies Record<string,Guide>;

export type Route = keyof typeof guides;
export const routeIds = Object.keys(guides) as Route[];
export function routeLabels(route: Route) {
  const guide: Guide = guides[route];
  return [...guide.left,...guide.right].map(([name,id,z,at,row,pivot],i) =>
    ({name,id,z,at,row,pivot,left:i<guide.left.length}));
}

export function labelBody(parts: Group[], {id,z,pivot}: ReturnType<typeof routeLabels>[number]) {
  return parts.find(p => p.name === id && !p.userData.shaft &&
    Math.abs(p.userData.base-z*unit)<1e-6 && (!pivot || p.userData.pivot === pivot));
}

// The same arbor carries several independent components. Show the
// working level of that arbor, leaving the other levels in outline.
export function onRoute(part: Group, route: Route) {
  if (route === 'overview') return true;
  const visible: readonly Part[] = guides[route].visible;
  if (!visible.includes(part.name as Part)) return false;
  const z = Math.round(part.userData.base/unit);
  if (part.name === 'spring') {
    if (route === 'minute') return z >= 0;
    if (route === 'hour') return (z === -45 && part.userData.pivot === axes.barrel) || z === -7;
    if (route === 'winding') return (z === -45 && part.userData.pivot === axes.barrel) || part.userData.drum;
    return z === -45;
  }
  if (part.name === 'high' && (z === 15 || z === -11)) return (z === 15) === (route === 'minute');
  if (part.name === 'cannon') return route === 'reading' || z === 39;
  return true;
}
