import type { Wheel, XY } from '../train';
import { axes, radial } from './works';

export const unit = 1 / 52;

// Each pinion inherits the phase and velocity of its arbor. Angles use
// the clockwise-positive plan, not the renderer's coordinate system.
function pair(a: XY, b: XY, n: number, m: number, ratio = 1, offset = 0): [Wheel,Wheel] {
  const dx = b[0]-a[0], dy = b[1]-a[1], theta = Math.atan2(dy,dx);
  const moduleSize = 2*Math.hypot(dx,dy)/(n+m);
  const phase = theta+Math.PI-(Math.PI-(theta-offset)*n)/m;
  return [
    { at:a, teeth:n, radius:moduleSize*n/2, module:moduleSize, phase:offset, ratio },
    { at:b, teeth:m, radius:moduleSize*m/2, module:moduleSize, phase, ratio:-ratio*n/m },
  ];
}

// Fig. 106. The winding sector C and the first wheel s BOTH mesh with z.
// Locate s at the intersection of the two pitch circles about z and 2.
export const winding = pair(axes.barrel,axes.wind,20,200);
function firstCentre() {
  const [x,y] = axes.barrel, dx = axes.free[0]-x, dy = axes.free[1]-y;
  const d = Math.hypot(dx,dy), m = winding[0].module;
  const a = m*(20+46)/2, b = m*(46+24)/2;
  return radial(axes.barrel,a,Math.atan2(dy,dx)-Math.acos((a*a+d*d-b*b)/(2*a*d)));
}
const intermediate: XY = [947,595];
const drive = pair(axes.barrel,firstCentre(),20,46);
const first = pair(drive[1].at,axes.free,46,24,drive[1].ratio,drive[1].phase);
const second = pair(axes.free,axes.second,22,60,first[1].ratio);
const third = pair(axes.second,intermediate,62,10,second[1].ratio);
const fourth = pair(intermediate,axes.third,76,10,third[1].ratio);
const last = pair(axes.third,axes.fly,76,10,fourth[1].ratio);
export const train = [drive,first,second,third,fourth,last];
export const clutch = pair(axes.minute,axes.barrel,56,28);
export const display = pair(axes.minute,axes.gongs,60,40);
