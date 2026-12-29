import * as T from 'three';
import { add, batch, piece } from '../workshop';
import { TAU, type XY } from '../train';
import type { Part } from '../parts';
import { axes, radial } from './works';

export const unit = 1 / 52;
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
// to its own arbor. Upper and lower bevels carry the dark engraved rim.
export function workshop() {
  const root = new T.Group();
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
  const parts: T.Group[] = [];
  const updates: (() => void)[] = [];

  function layer(key: Part, height: number, pivot: XY = axes.gongs, rotation?: () => number, position?: () => XY) {
    const g = piece(key, height*unit, xy(pivot));
    g.userData.base = g.position.z;
    root.add(g);
    parts.push(g);
    if (rotation) updates.push(() => { g.rotation.z = -rotation(); });
    if (position) updates.push(() => { g.position.set(...xy(position()),g.position.z); });
    function local(path: Outline) {
      return points(path).map(([x,y]) => new T.Vector2(x-pivot[0],pivot[1]-y));
    }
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
      geo.setAttribute('color',new T.BufferAttribute(new Float32Array(n*18).fill(.027),3));
      geo.computeVertexNormals();
      add(g,geo,metal);
    }
    function plate(path: Outline, grey = 224, z = 0, depth = 5, holes: Outline[] = [], bevel = .92) {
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
      const pos = geo.getAttribute('position'), normals = geo.getAttribute('normal');
      geo.computeBoundingBox();
      const bounds = geo.boundingBox!;
      const center = bounds.getCenter(new T.Vector3());
      const size = bounds.getSize(new T.Vector3());
      const colors = new Float32Array(pos.count*3);
      for (let i=0; i<pos.count; i++) {
        const x = (pos.getX(i)-center.x)/size.x, y = (pos.getY(i)-center.y)/size.y;
        const face = Math.abs(normals.getZ(i));
        const light = .915 + .13*y - .075*x + .124*Math.cos(5*x+3*y);
        const shade = face > .99 ? grey*light : face < .01 ? grey*.66 : 46;
        colors.fill((Math.min(255,shade)/255)**2.2, 3*i, 3*i+3);
      }
      geo.setAttribute('color', new T.BufferAttribute(colors,3));
      geo.translate(0,0,b-depth/2).scale(unit,unit,unit);
      return add(g,geo,metal,0,0,z*unit);
    }
    function disc(at: XY, radius: number, grey: number, z: number, depth = 3) {
      return plate(circle(at,radius),grey,z,depth);
    }
    function screw(at: XY, radius = 14, angle = -.4, z = 5) {
      disc(at,radius+1,95,z,4);
      disc(at,radius,247,z+2);
      const slit = strip([radial(at,radius-.7,angle),radial(at,.7-radius,angle)],radius*.19);
      plate(slit,99,z+3.8,1.3);
    }
    function bearing(at: XY, radius = 15, z = 5) {
      disc(at,radius,205,z);
      disc(at,radius*.79,91,z+1.8);
      disc(at,radius*.53,132,z+3.6);
      disc(at,radius*.31,43,z+5.4);
    }
    function post(top: number, r: number, at = pivot) {
      const h = (top-height)*unit;
      const p = piece(key, g.position.z+h/2, xy(pivot));
      p.userData.base = p.position.z;
      p.userData.shaft = true;
      const axis = disc(at,r,142,0,Math.abs(top-height));
      if (rotation) updates.push(() => { p.rotation.z = -rotation(); });
      p.add(axis);
      root.add(p);
      parts.push(p);
    }
    function star(at: XY, n: number, r: number, tip: number, phase: number, grey: number, z = 0) {
      const shape = Array.from({ length: 2*n }, (_,i) => radial(at, i%2 ? r : tip, phase+i*Math.PI/n));
      plate(shape,grey,z);
    }
    return { plate, disc, screw, bearing, post, star };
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
