import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, type XY } from './train';
import type { Part } from './parts';

export type Finish = T.MeshStandardMaterial;
export type Piece = T.Group;
export const polar = (r: number, a: number): XY => [r * Math.cos(a), r * Math.sin(a)];

// Equirectangular studio reflection map. The narrow strips light polished
// bevels, broad windows illuminate the flat brushed faces at oblique angles.
export function studio() {
  const w = 512, h = 256, data = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const a = i / w * TAU, b = j / h;
      const box = (x: number, y: number, dx: number, dy: number) =>
        Math.exp(-((Math.abs(a - x) / dx) ** 8) - (Math.abs(b - y) / dy) ** 8);
      const warm = box(.78, .58, .11, .31) * 4 + box(4.9, .7, .46, .19) * 3.2 + box(2.8, .32, .06, .16) * 6;
      const cold = box(2.4, .74, .27, .16) * 4 + box(5.62, .35, .23, .22) * 3 +
        box(3.95, .49, .09, .33) * 5 + box(1.26, .33, .23, .08) * 4;
      const light = .018 + .076 * b + box(1.76, .53, .055, .26) * 2.5 +
        box(4.32, .41, .11, .29) * 3 + box(3.4, .86, .25, .08) * 4;
      data.set([light + warm + cold * .84, light + warm * .89 + cold * .93, light + warm * .73 + cold * 1.08, 1], (j * w + i) * 4);
    }
  }
  const map = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}

export function finishes() {
  // Radial brushing follows each moving part. Anisotropic light streaks
  // move with the view, fine turning marks stay on the machined surface.
  const metal = (color: string, roughness = .26, metalness = .86) => {
    const material = new T.MeshStandardMaterial({ color, roughness, metalness });
    material.onBeforeCompile = shader => {
      const varyings = 'varying vec3 brushPos; varying vec3 brushDir; varying vec3 brushAxis;\n';
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        brushPos = position;
        brushDir = normalMatrix * vec3(position.xy, 0.);
        brushAxis = normalMatrix * vec3(0., 0., 1.);
      `);
      shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 radial = normalize(brushDir + vec3(1e-6));
        vec3 axis = normalize(brushAxis);
        vec3 reflection = reflect(-normalize(vViewPosition), axis);
        float band = dot(radial, normalize(vec3(-.64, .6, .6) + reflection));
        float strip = dot(radial, normalize(vec3(.48, .32, .48) + reflection));
        float glint = pow(abs(band), 10.) * 1.85 + pow(abs(strip), 16.) * 1.2;
        float radius = length(brushPos.xy);
        float grain = fract(sin(floor(radius * 73.)) * 4375.23);
        float satin = mix(.78, 1.18, grain);
        float axial = pow(abs(dot(normal, axis)), 4.);
        float streaks = .25 + 1.45 * smoothstep(.04, .48, abs(band)) + 2.4 * glint;
        float shine = .32 + 1.7 * pow(max(dot(radial, normalize(vec3(.25, .71, .21))), 0.), 18.);
        float edge = smoothstep(.08, .95, abs(dot(normal, axis)));
        float contrast = mix(1., streaks * satin, smoothstep(.5, .88, metalness) * axial);
        outgoingLight *= contrast;
        outgoingLight += diffuse * metalness * (.11 * shine * (1.-edge) + .17 * glint * axial);
        #include <opaque_fragment>
      `);
    };
    return material;
  };
  return {
    gold: metal('#e7a74f'), brass: metal('#b8702e', .35, .8), champagne: metal('#ffe2a2', .21),
    steel: metal('#c2c9d1', .22), silver: metal('#f2f1ea', .32, .73), dark: metal('#414856', .32),
    blue: metal('#285284', .22), bridge: metal('#656e79', .35, .78), ink: metal('#121720', .31, .49),
    ruby: metal('#9f0624', .17, .39), red: metal('#ff5231', .3, .26), white: metal('#fff7dc', .38, .24),
  };
}
export type Palette = ReturnType<typeof finishes>;

export function piece(key: Part, z: number, xy: XY = [0, 0]) {
  const g = new T.Group();
  g.name = key;
  g.position.set(...xy, z);
  return g;
}
export function add(g: Piece, geo: T.BufferGeometry, mat: Finish, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

export function shape(points: XY[]) {
  return new T.Shape(points.map(p => new T.Vector2(...p)));
}
export function extrude(g: Piece, s: T.Shape | XY[], mat: Finish, z: number, thickness: number, bevel = .014) {
  const geo = new T.ExtrudeGeometry(Array.isArray(s) ? shape(s) : s, {
    depth: thickness - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 1, curveSegments: 20,
  });
  geo.translate(0, 0, bevel - thickness / 2);
  return add(g, geo, mat, 0, 0, z);
}
export function arc(r: number, start: number, end: number, segments = 36): XY[] {
  return Array.from({ length: segments + 1 }, (_, i) => polar(r, start + (end - start) * i / segments));
}
export function sector(g: Piece, mat: Finish, r: number, w: number, a: number, b: number, z: number, h: number) {
  return extrude(g, arc(r, a, b).concat(arc(r - w, b, a)), mat, z, h, .008);
}
export function ring(g: Piece, mat: Finish, r: number, width: number, z: number, h: number, x = 0, y = 0, bevel = .025) {
  const b = Math.min(bevel, width * .39, h * .43);
  const u = r - width, t = h / 2;
  const outline: XY[] = [[u + b,-t], [r-b,-t], [r,-t+b], [r,t-b], [r-b,t], [u+b,t], [u,t-b], [u,-t+b], [u+b,-t]];
  const geo = new T.LatheGeometry(outline.map(p => new T.Vector2(...p)), r > 7 ? 192 : r > 1 ? 80 : 32);
  return add(g, geo.rotateX(Math.PI / 2), mat, x, y, z);
}
export function disc(g: Piece, mat: Finish, r: number, z: number, h: number, x = 0, y = 0) {
  const geo = new T.CylinderGeometry(r, r, h, r > 1 ? 80 : 28);
  return add(g, geo.rotateX(Math.PI / 2), mat, x, y, z);
}
export function box(g: Piece, mat: Finish, w: number, d: number, h: number, x: number, y: number, z: number, a = 0) {
  return add(g, new T.BoxGeometry(w, d, h), mat, x, y, z).rotateZ(a);
}
export function bar(g: Piece, mat: Finish, from: XY, to: XY, w: number, z: number, h = .08, endW = w) {
  const [x, y] = from, dx = to[0] - x, dy = to[1] - y, len = Math.hypot(dx, dy);
  const beam = extrude(g, [[0, w/2], [len, endW/2], [len, -endW/2], [0, -w/2]], mat, z, h, Math.min(.016, h / 4));
  beam.position.set(x, y, z);
  return beam.rotateZ(Math.atan2(dy, dx));
}
export function wire(g: Piece, mat: Finish, points: XY[], z: number, radius: number) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p, z)));
  return add(g, new T.TubeGeometry(curve, Math.max(24, points.length), radius, 8, false), mat);
}
export function spiral(g: Piece, mat: Finish, r: number, turns: number, z: number, width: number) {
  const n = Math.ceil(turns * 36);
  wire(g, mat, Array.from({ length: n + 1 }, (_, i) => polar(r * (.11 + .85 * i/n), TAU * turns * i/n)), z, width);
}
export function screw(g: Piece, m: Palette, x: number, y: number, z: number, r = .18) {
  ring(g, m.ink, r * 1.32, r * .44, z, .04, x, y);
  ring(g, m.steel, r * 1.19, r * .21, z + .018, .032, x, y);
  disc(g, m.blue, r, z + .033, .058, x, y);
  box(g, m.ink, r * 1.9, r * .25, .014, x, y, z + .064, x * 3.1 + y * .8);
}
export function jewel(g: Piece, m: Palette, x: number, y: number, z: number, r = .23) {
  disc(g, m.ink, r * 1.37, z, .05, x, y);
  ring(g, m.gold, r * 1.23, r * .56, z + .046, .084, x, y);
  add(g, new T.SphereGeometry(r * .8, 20, 10), m.ruby, x, y, z + .064).scale.z = .48;
  disc(g, m.steel, .25 * r, z + .064 + r * .33, .045, x, y);
}

// Batch static details per finish within each moving part. Picking retains the
// assembly name while e.g. all sixty divisions cost a single draw call.
export function batch(g: Piece) {
  const buckets = new Map<Finish, T.BufferGeometry[]>();
  for (const child of g.children) {
    const mesh = child as T.Mesh<T.BufferGeometry, Finish>;
    mesh.updateMatrix();
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    geo.applyMatrix4(mesh.matrix);
    if (!buckets.has(mesh.material)) buckets.set(mesh.material, []);
    buckets.get(mesh.material)!.push(geo);
  }
  g.clear();
  buckets.forEach((list, mat) => {
    const mesh = add(g, list.length === 1 ? list[0] : mergeGeometries(list), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.original = mat;
  });
}
