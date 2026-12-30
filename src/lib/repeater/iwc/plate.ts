import * as T from 'three';
import { add, batch, piece, ring } from '../workshop';
import { TAU, type XY } from '../train';
import type { Part } from '../parts';
import { axes, radial } from './works';
import { finishSurface, machinedMetal, type Tint } from './metal';
import { unit } from './layout';
export { unit } from './layout';
export const xy = ([x,y]: XY): XY => [(x-axes.gongs[0])*unit, (axes.gongs[1]-y)*unit];

export function arc(center: XY, r: number, start: number, end: number, count = 36) {
  return Array.from({ length: count+1 }, (_, i) => radial(center,r,start + (end-start)*i/count));
}
export const circle = (at: XY, r: number) => arc(at,r,0,TAU,48).slice(0,-1);

// Absolute M, L, Q and C commands in the plan. Sample the curves before
// extrusion so the same tool can also accept calculated gear and cam profiles.
export function trace(d: string) {
  const path = new T.Path();
  const args = d.match(/[MLQC]|-?\d+(?:\.\d+)?/g)!;
  let i = 0;
  const next = () => Number(args[i++]);
  while (i < args.length) {
    switch (args[i++]) {
      case 'M': path.moveTo(next(),next()); break;
      case 'L': path.lineTo(next(),next()); break;
      case 'Q': path.quadraticCurveTo(next(),next(),next(),next()); break;
      case 'C': path.bezierCurveTo(next(),next(),next(),next(),next(),next()); break;
      default: throw new Error('Unexpected drawing command in ' + d);
    }
  }
  return path.getPoints(10).map(p => p.toArray() as XY);
}

type Outline = XY[] | string;
const points = (path: Outline) => typeof path === 'string' ? trace(path) : path;
export function strip(path: Outline, width: number) {
  const line = points(path);
  const side = (sign: number) => line.map(([x,y],i): XY => {
    const [a,b] = line[i-1] || line[i], [c,d] = line[i+1] || line[i];
    const k = sign * width / (2 * Math.hypot(c-a,d-b));
    return [x+(d-b)*k, y-(c-a)*k];
  });
  return side(1).concat(side(-1).reverse());
}

// A part is drawn in assembled coordinates, but all its vertices are local
// to its own arbor so the direction of the grain travels with the part.
export function workshop(envMap?: T.Texture) {
  const root = new T.Group();
  const metal = machinedMetal(envMap);
  const parts: T.Group[] = [];
  const updates: (() => void)[] = [];

  function layer(key: Part, height: number, pivot: XY = axes.gongs, rotation?: () => number, position?: () => XY) {
    const g = piece(key, height*unit, xy(pivot));
    g.userData.base = g.position.z;
    g.userData.pivot = pivot;
    root.add(g);
    parts.push(g);
    if (rotation) updates.push(() => { g.rotation.z = -rotation(); });
    if (position) updates.push(() => { g.position.set(...xy(position()),g.position.z); });
    const toLocal = ([x,y]: XY) => new T.Vector2(x-pivot[0],pivot[1]-y);
    const local = (path: Outline) => points(path).map(toLocal);
    // Thin ink on cut-outs and on the non-bevelled functional edges.
    // Keep the edge flat so it cannot alter tooth clearance or the cam stop.
    function line(path: T.Vector2[], z: number, width: number) {
      const n = path.length;
      const positions: number[] = [];
      for (let i=0; i<n; i++) {
        const a = path[i], b = path[(i+1)%n];
        const v = new T.Vector2(a.y-b.y,b.x-a.x).normalize().multiplyScalar(width/2);
        for (const [p,sign] of [[a,-1],[b,-1],[b,1],[a,-1],[b,1],[a,1]] as const)
          positions.push((p.x+sign*v.x)*unit,(p.y+sign*v.y)*unit,z*unit);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*12),2));
      finishSurface(geo,85,'dark');
      geo.computeVertexNormals();
      add(g,geo,metal);
    }
    function plate(path: Outline, grey = 224, z = 0, depth = 5, holes: Outline[] = [], bevel = .92,
                   tint: Tint = 'steel', centre?: XY) {
      const contour = local(path);
      const s = new T.Shape(contour);
      const faceZ = z + depth/2 + .035;
      if (depth >= 3 && bevel < .8) line(contour,faceZ,1.25);
      for (const hole of holes) {
        const inner = local(hole);
        s.holes.push(new T.Path(inner));
        line(inner,faceZ,1.45);
      }
      const b = Math.min(bevel, depth*.4);
      const geo = new T.ExtrudeGeometry(s, {
        depth: depth-2*b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 1,
      });
      finishSurface(geo,grey,tint,centre && toLocal(centre));
      geo.translate(0,0,b-depth/2).scale(unit,unit,unit);
      return add(g,geo,metal,0,0,z*unit);
    }
    function disc(at: XY, radius: number, grey: number, z: number, depth = 3, tint: Tint = 'steel') {
      return plate(circle(at,radius),grey,z,depth,[],.92,tint,at);
    }
    function lip(at: XY, radius: number, width: number, z: number, tint: Tint) {
      const { x,y } = toLocal(at);
      const rim = ring(g,metal,radius*unit,width*unit,z*unit,unit,x*unit,y*unit,.34*unit);
      finishSurface(rim.geometry,253,tint,new T.Vector2());
    }
    // The hammer touches the inside tangent of the round gong. Its width
    // in the drawing and the plane of impact stay fixed when rounding it.
    function gong(path: XY[], radius: number, grey: number) {
      const centres = local(path).map(p => new T.Vector3(p.x,p.y,0));
      const curve = new T.CatmullRomCurve3(centres);
      const wire = new T.TubeGeometry(curve,path.length-1,radius,20,false);
      const origin = toLocal(axes.gongs);
      finishSurface(wire,grey,'steel',origin);
      add(g,wire.scale(unit,unit,unit*7.5/radius),metal);
      for (const p of [centres[0],centres[centres.length-1]]) {
        const cap = new T.SphereGeometry(radius,20,12).translate(p.x,p.y,0);
        finishSurface(cap,grey,'steel',origin);
        add(g,cap.scale(unit,unit,unit*7.5/radius),metal);
      }
    }
    function screw(at: XY, radius = 14, angle = -.4, z = 5) {
      disc(at,radius+1,135,z,4);
      lip(at,radius+2,1.4,z+2,'steel');
      disc(at,radius,235,z+2,3,'blued');
      const slit = strip([radial(at,radius-.7,angle),radial(at,.7-radius,angle)],radius*.19);
      plate(slit,70,z+3.8,1.3,[],.3,'dark');
    }
    function bearing(at: XY, radius = 15, z = 5) {
      disc(at,radius,222,z,3,'brass');
      disc(at,radius*.79,91,z+1.8);
      disc(at,radius*.53,217,z+3.6,3,'jewel');
      disc(at,radius*.24,77,z+5.4);
      lip(at,radius*.30,1.4,z+6.8,'steel');
    }
    function post(top: number, r: number, at = pivot) {
      const h = (top-height)*unit;
      const p = piece(key, g.position.z+h/2, xy(pivot));
      p.userData.base = p.position.z;
      p.userData.shaft = true;
      const axis = disc(at,r,142,0,Math.abs(top-height));
      if (rotation) updates.push(() => { p.rotation.z = -rotation(); });
      if (position) updates.push(() => { p.position.set(...xy(position()),p.position.z); });
      p.add(axis);
      root.add(p);
      parts.push(p);
    }
    // A thin cantilever anchored at the layer pivot. Preserve the root
    // and displace the end by the actual motion of the tail pin.
    function leaf(path: Outline, tail: XY, position: () => XY) {
      plate(strip(path,4),208,0,4,[],.8);
      let rest: Float32Array | undefined;
      let dx = NaN, dy = NaN;
      updates.push(() => {
        const [x,y] = position();
        if (x-tail[0] === dx && y-tail[1] === dy) return;
        dx = x-tail[0];
        dy = y-tail[1];
        const mesh = g.children[0] as T.Mesh;
        const pos = mesh.geometry.getAttribute('position');
        rest ??= new Float32Array(pos.array);
        for (let i=0; i<pos.count; i++) {
          const t = Math.min(1,Math.max(0,-rest[i*3+1]/unit/(tail[1]-pivot[1])));
          const w = t*t*(3-2*t)*unit;
          pos.setXY(i,rest[i*3]+dx*w,rest[i*3+1]-dy*w);
        }
        pos.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      });
    }
    // Distribute the arbor angle along the preloaded spiral. The outer
    // hook remains fixed to the drum, the inner end follows the square.
    function coil(inner: number, outer: number, turns: number, drive: () => number) {
      const steps = turns*48;
      const line = Array.from({length:steps+1},(_,i) =>
        radial(pivot,inner+(outer-inner)*i/steps,-i*TAU/48));
      plate(strip(line,3.8),178,0,5,[],.86);
      let rest: Float32Array | undefined;
      let previous = NaN;
      updates.push(() => {
        const a = -drive();
        if (a === previous) return;
        previous = a;
        const mesh = g.children[0] as T.Mesh;
        const pos = mesh.geometry.getAttribute('position');
        rest ??= new Float32Array(pos.array);
        for (let i=0; i<pos.count; i++) {
          const x = rest[i*3], y = rest[i*3+1];
          const fraction = (outer-Math.hypot(x,y)/unit)/(outer-inner);
          const t = a*Math.min(1,Math.max(0,fraction));
          pos.setXY(i,x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t));
        }
        pos.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      });
    }
    function star(at: XY, n: number, r: number, tip: number, phase: number, grey: number, z = 0) {
      const shape = Array.from({ length: 2*n }, (_,i) => radial(at, i%2 ? r : tip, phase+i*Math.PI/n));
      plate(shape,grey,z,5,[],.92,'brass',at);
    }
    return { group:g, plate, disc, screw, bearing, post, star, lip, gong, coil, leaf };
  }

  function finish(spacing: () => number) {
    for (const g of parts) batch(g);
    function update() {
      const k = spacing();
      for (const g of parts) {
        g.position.z = g.userData.base*k;
        if (g.userData.shaft) g.scale.z = k;
      }
      for (const f of updates) f();
    }
    update();
    return { root, parts, update };
  }
  return { layer, finish };
}
export type Layer = ReturnType<typeof workshop>['layer'];

export function spokeWindows(at: XY, radius: number, spokes: number, phase: number) {
  return Array.from({ length: spokes }, (_,i) => {
    const a = phase+i*TAU/spokes, b = a+TAU/spokes;
    const r = radius*.82;
    return [...arc(at,r,a+.064,b-.064,24), ...arc(at,radius*.35,b-.17,a+.17,10)];
  });
}
