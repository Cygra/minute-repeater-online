import * as T from 'three';
import { buildModule, probe } from './iwc/model';
import { guides, labelBody, onRoute, routeLabels, type Route } from './iwc/guides';
import { unit, xy } from './iwc/plate';
import { leverTravel, iwcWorks } from './iwc/works';
import { buildWatch } from './model';
import { studio, type Finish } from './workshop';
import { readerChannel, related, type Part } from './parts';
import { probeTip, racks } from './snails';
import { layers, rimHeight } from './readers';
import { clamp, SLIDE_LENGTH } from './train';
import type { Movement } from './mechanism';

export type View = 'front' | 'back' | 'side' | 'reset';
interface Events {
  unlock: () => void;
  select: (key: Part | null) => void;
  changeView: (view: View | null) => void;
  drag: (part: Part | null) => void;
}

export function mount(canvas: HTMLCanvasElement, clock: Movement, events: Events) {
  const iwc = clock.repeater.works === iwcWorks;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(clamp(window.devicePixelRatio, 1.45, 2));
  renderer.toneMapping = iwc ? T.NoToneMapping : T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .81;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = iwc ? T.VSMShadowMap : T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = iwc ? new T.OrthographicCamera(-12,12,12,-12,.5,180) : new T.PerspectiveCamera(31, 1, .5, 180);
  const env = studio();
  if (!iwc) scene.environment = env;
  scene.environmentIntensity = .59;
  const key = new T.DirectionalLight(0xfff1db, 1.75);
  key.position.set(-18, 12, 17);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: .5, far: 62 });
  key.shadow.normalBias = .018;
  key.shadow.bias = -.0001;
  key.shadow.radius = 2;
  const fill = new T.DirectionalLight(0xc4d7ff, 1.48);
  fill.position.set(13,-7,-14);
  const paper = iwc ? new T.Mesh(new T.PlaneGeometry(90,90),new T.ShadowMaterial({opacity:.32})) : null;
  if (paper) {
    key.color.set(0xffffff);
    key.position.set(1.25,2.65,33);
    key.intensity = 2.05;
    key.shadow.radius = 8;
    key.shadow.bias = -.0003;
    key.shadow.normalBias = .012;
    fill.color.set(0xffffff);
    fill.intensity = 1.9;
    paper.receiveShadow = true;
    paper.position.z = -1.60;
    scene.add(key,fill,new T.AmbientLight(0xffffff,1.38),paper);
  } else scene.add(key, fill, new T.HemisphereLight(0xfff7e5, 0xd4e0ff, .63));
  const model = iwc ? buildModule(clock,env) : buildWatch(clock);
  const { root, parts } = model;
  scene.add(root);

  const zoom = { current: 1, target: 1 };
  let width = 1, height = 1, lastFrame = "";
  function resize() {
    lastFrame = "";
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    if (camera instanceof T.PerspectiveCamera) camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const target = new T.Quaternion();
  const origin = new T.Vector3();
  const pan = new T.Vector3();
  const presets = {
    reset: iwc ? new T.Euler() : new T.Euler(-.175, .248, -.045, 'YXZ'),
    front: new T.Euler(), back: new T.Euler(0, Math.PI, 0),
    side: new T.Euler(0, -Math.PI/2, 0),
  };
  const setView = (v: View) => {
    target.setFromEuler(presets[v]);
    pan.copy(origin);
    zoom.target = 1;
    events.changeView(v);
  };
  setView(iwc ? 'front' : 'reset');
  root.quaternion.copy(target);
  const expand = (amount: number) => {
    if (clock.explosion === 0 && amount > 0) {
      const normal = new T.Vector3(0,0,1).applyQuaternion(target);
      if (Math.abs(normal.z) > .82) {
        target.setFromEuler(new T.Euler(-.25, normal.z < 0 ? -2.14 : -1.03, 0, 'YXZ'));
        events.changeView(null);
      }
      pan.set(0,0,0);
      zoom.target = 1;
    }
    clock.explosion = amount;
  };
  const scale = (ratio: number, clientX?: number, clientY?: number) => {
    const next = clamp(zoom.target * ratio, .55, 5);
    if (clientX != null && clientY != null) {
      const bounds = canvas.getBoundingClientRect();
      const unit = camera instanceof T.OrthographicCamera ? 2*camera.top/height :
        camera.position.z * 2 * Math.tan(camera.fov * Math.PI / 360) / height;
      const focus = new T.Vector3(clientX - bounds.left - width / 2, height / 2 - clientY + bounds.top, 0);
      pan.addScaledVector(focus, unit * (zoom.target / next - 1));
    }
    if (next <= 1) pan.set(0,0,0);
    zoom.target = next;
  };

  let route: Route = 'overview', labelled = true;
  const showRoute = (id: Route, labels: boolean) => {
    route = id;
    labelled = labels;
    setView('front');
    lastFrame = '';
  };
  const ray = new T.Raycaster();
  const hiddenByGlass = (g: T.Object3D) =>
    (clock.transparent && (g.name === 'case' || g.name === 'dial')) ||
    (clock.explosion > .1 && g.name === 'case' && g.userData.base === 0);
  function pick(x: number, y: number): Part | null {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((x - rect.left) * 2 / width - 1, 1 - (y - rect.top) * 2 / height), camera);
    // Raycaster also intersects invisible meshes. Let a faded dial pass
    // clicks through to the train during a lesson.
    const targets = parts.filter(g => g.visible && !hiddenByGlass(g) &&
      !(iwc && (g.children[0] as T.Mesh).material === dim));
    return ray.intersectObjects(targets, true)[0]?.object.parent?.name as Part ?? null;
  }
  const pointers = new Map<number, T.Vector2>();
  let crownTravel = 0;
  let dragMode = '', picked: Part | null = null, moved = false;
  const start = new T.Vector2(), axis = new T.Vector2();
  const project = (x: number, y: number, z: number) => {
    const p = new T.Vector3(x, y, z).applyMatrix4(root.matrixWorld).project(camera);
    return new T.Vector2((1 + p.x) * width / 2, (1 - p.y) * height / 2);
  };
  function down(e: PointerEvent) {
    if (e.button > 2) return;
    canvas.setPointerCapture(e.pointerId);
    const p = new T.Vector2(e.clientX, e.clientY);
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      if (dragMode === 'slide') {
        clock.repeater.setSlide(0);
        clock.repeater.release(clock.driver);
      }
      events.drag(null);
      dragMode = 'pinch';
      moved = true;
      return;
    }
    moved = false;
    start.copy(p);
    picked = pick(p.x, p.y);
    dragMode = e.button || e.shiftKey ? 'pan' : 'orbit';
    if (dragMode === 'orbit' && !clock.repeater.busy && (picked === 'slide' || picked === 'crown')) {
      dragMode = picked;
      const local = project(0, -SLIDE_LENGTH, 0).sub(project(0, 0, 0));
      axis.copy(local.length() > 12 ? local : new T.Vector2(0, height * .14));
      if (picked === 'slide') events.unlock();
      else crownTravel = 0;
      events.drag(picked);
    }
    canvas.style.cursor = 'grabbing';
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = new T.Vector2(e.clientX, e.clientY);
    if (dragMode === 'pinch') {
      if (pointers.size === 2) {
        const other = [...pointers.values()].find(v => v !== prev)!;
        scale(p.distanceTo(other) / Math.max(1, prev.distanceTo(other)), (p.x+other.x)/2, (p.y+other.y)/2);
      }
      prev.copy(p);
      return;
    }
    const delta = p.clone().sub(prev), total = p.clone().sub(start);
    if (!moved && total.length() < 3) return;
    moved = true;
    prev.copy(p);
    switch (dragMode) {
      case 'slide':
        clock.repeater.setSlide(total.dot(axis) / axis.lengthSq(),clock.driver);
        break;
      case 'crown': {
        // Keep the seconds train running independently during hand-setting.
        crownTravel -= delta.dot(axis) / axis.length() * 15;
        const minutes = Math.trunc(crownTravel / 60);
        if (minutes) {
          clock.adjust(minutes * 60);
          crownTravel -= minutes * 60;
        }
        break;
      }
      case 'pan':
        pan.x += delta.x * .037 / zoom.current;
        pan.y -= delta.y * .037 / zoom.current;
        break;
      case 'orbit': {
        const turn = new T.Quaternion().setFromEuler(new T.Euler(delta.y * .009, delta.x * .009, 0, 'YXZ'));
        target.premultiply(turn).normalize();
        events.changeView(null);
        break;
      }
    }
  }
  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    if (e.type === 'pointercancel') {
      if (dragMode === 'slide') {
        clock.repeater.setSlide(0);
        clock.repeater.release(clock.driver);
      }
    } else if (!moved && clock.teaching) events.select(picked);
    else if (dragMode === 'slide') {
      if (!moved) clock.repeater.start();
      else clock.repeater.release(clock.driver);
    }
    events.drag(null);
    dragMode = '';
    canvas.style.cursor = '';
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    scale(Math.exp(-e.deltaY * (e.deltaMode ? .06 : .0016)), e.clientX, e.clientY);
  };
  const context = (e: Event) => e.preventDefault();
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  canvas.addEventListener('pointerdown', down, options);
  canvas.addEventListener('pointermove', move, options);
  canvas.addEventListener('pointerup', up, options);
  canvas.addEventListener('pointercancel', up, options);
  canvas.addEventListener('contextmenu', context, options);
  canvas.addEventListener('wheel', wheel, { ...options, passive: false });

  const dim = new T.MeshStandardMaterial({ color: 0x414856, roughness: .58, transparent: true, opacity: .132, depthWrite: false });
  const springCutaway = dim.clone();
  springCutaway.opacity = .34;
  const accent = new T.MeshStandardMaterial({ color: 0xff9f3e, emissive: 0x9c4203, metalness: .46, roughness: .33 });
  const focus = new T.MeshStandardMaterial({ color: 0x40d6d5, emissive: 0x138a86, metalness: .32, roughness: .32 });
  if (iwc) {
    dim.opacity = .045;
    accent.color.set(0xe6a145);
    accent.emissive.set(0x542000);
    focus.color.set(0x16bcb9);
    focus.emissive.set(0x004842);
    accent.metalness = focus.metalness = .15;
    accent.roughness = focus.roughness = .67;
  }
  let appearance = "";
  function highlight(id: Part | null) {
    if (iwc) dim.opacity = !id && !clock.dialVisible && route !== 'overview' ? .021 : .045;
    const channel = readerChannel(id,iwc);
    const linked = id ? related(id,iwc) : null;
    if (iwc && channel && linked) {
      // Expose the actual contact pair below the star and lever bridges.
      linked.clear();
      linked.add((channel+'Cam') as Part);
      linked.add(channel === 'hour' ? 'slide' : (channel+'Rack') as Part);
    }
    for (const part of parts) {
      for (const child of part.children) {
        const mesh = child as T.Mesh;
        const cutaway = !id && !clock.dialVisible && route === 'winding' && part.userData.coil;
        const mat = cutaway ? springCutaway : id === part.name ? focus : hiddenByGlass(part) ? dim :
          !id ? (clock.dialVisible || onRoute(part,route) ? mesh.userData.original : dim) : linked?.has(part.name as Part) ? accent : dim;
        mesh.castShadow = mat !== dim && !cutaway;
        // VSM shadow maps also include receivers in the shadow pass.
        if (iwc) mesh.receiveShadow = mesh.castShadow;
        mesh.material = mat;
      }
    }
  }
  const overlay = canvas.parentElement!.querySelector<SVGSVGElement>('.probe-overlay')!;
  const marker = overlay.querySelector('circle')!;
  const path = overlay.querySelector('path')!;
  function showProbe() {
    const id = readerChannel(clock.selected,iwc);
    overlay.style.display = id ? 'block' : 'none';
    if (!id) return;
    const r = clock.repeater;
    const from = iwc && id === 'hour' ? leverTravel(r) : r.travel[id], to = r.rotations ? r.stops[id] : r.works.readContacts(clock.cams)[id];
    const point = (travel: number) => {
      if (iwc) return project(...probe(id,travel,clock.layerSpacing));
      const rack = racks[id];
      const [x, y] = probeTip(rack, travel);
      return project(x + rack.pivot[0], y + rack.pivot[1], layers[id] * clock.layerSpacing + rimHeight);
    };
    const current = point(from);
    marker.setAttribute('cx', String(current.x));
    marker.setAttribute('cy', String(current.y));
    overlay.classList.toggle('seated', r.touching(id));
    let d = '';
    if (from < to) {
      for (let i = 0; i <= 16; i++) {
        const p = point(from + (to - from) * i / 16);
        d += (i === 0 ? 'M' : 'L') + p.x + ' ' + p.y;
      }
    }
    path.setAttribute('d', d);
  }
  const diagram = canvas.parentElement!.querySelector<SVGSVGElement>('.assembly-labels');
  const canLabel = () => labelled && !clock.selected && !clock.dialVisible && !clock.explosion;
  function showLabels() {
    if (!diagram) return;
    const visible = canLabel() && Math.abs(root.quaternion.w)>.9998 &&
      zoom.target === 1 && Math.abs(zoom.current-1)<.01 && root.position.length()<.01;
    diagram.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    const nodes = diagram.querySelectorAll('g');
    const fs = width < 540 ? 11 : 13;
    const margin = Math.max(7,(width-height)/2-80);
    routeLabels(route).forEach((label,i) => {
      const {at,left,row,name} = label;
      const node = nodes[i];
      const body = labelBody(parts,label);
      if (!body || !node) return;
      const [u,v] = body.userData.pivot;
      const point = new T.Vector3((at[0]-u)*unit,(v-at[1])*unit,0).applyMatrix4(body.matrixWorld).project(camera);
      const x = (1+point.x)*width/2, y = (1-point.y)*height/2;
      const sign = left ? 1 : -1, edge = left ? margin : width-margin;
      const baseline = row*height;
      const end = edge + sign*(fs*name.length + 8);
      const [line,dot,text] = node.children;
      const tone = label.id;
      if (tone === 'high' || tone === 'low') {
        const hammer = clock.repeater.hammers[tone];
        node.classList.toggle('striking',hammer.pallet > 0 || hammer.sinceHit < .12);
      }
      line.setAttribute('d',`M${edge} ${baseline}H${end}L${x} ${y}`);
      dot.setAttribute('cx',String(x));
      dot.setAttribute('cy',String(y));
      text.setAttribute('text-anchor',left ? 'start' : 'end');
      text.setAttribute('x',String(edge));
      text.setAttribute('y',String(baseline-6));
      text.setAttribute('font-size',String(fs));
    });
  }
  const slideLabel = canvas.parentElement!.querySelector<HTMLElement>('.slide-label')!;
  const crownLabel = canvas.parentElement!.querySelector<HTMLElement>('.crown-label')!;
  function draw(dt: number) {
    if (!width || !height) return;
    const key = [route,labelled,clock.selected, clock.transparent, clock.explosion > .1, clock.dialVisible].join('/');
    // The exposed repeater has no continuously oscillating balance. Between
    // beats, reuse the last frame as soon as the camera has settled.
    if (iwc) {
      const r = clock.repeater;
      const state = [key,clock.driver,clock.explosion,r.phase,r.elapsed,r.slide].join('/');
      if (lastFrame === state && root.quaternion.angleTo(target) < .00005 &&
          root.position.distanceToSquared(pan) < 1e-8 && Math.abs(zoom.target-zoom.current) < .00002) return;
      lastFrame = state;
    }
    model.update();
    if (appearance !== key) {
      appearance = key;
      highlight(clock.selected as Part | null);
    }
    const u = 1 - Math.exp(-Math.min(dt, .1) * 15);
    root.quaternion.slerp(target, u);
    root.position.lerp(pan, u);
    zoom.current += (zoom.target - zoom.current) * u;
    if (camera instanceof T.OrthographicCamera) {
      const aspect = width/height;
      const room = canLabel() ? Math.min(width*.21,148) : 0;
      const focusRoute = route !== 'overview' && !clock.selected && !clock.explosion && !clock.dialVisible;
      const [cx,cy,radius] = guides[route].frame;
      const [x,y] = xy([cx,cy]);
      const weight = focusRoute ? clamp((Math.abs(root.quaternion.w)-.94)/.06) : 0;
      const span = 10.97 + weight*(radius*unit-10.97);
      camera.position.set(x*weight,y*weight,40);
      const half = Math.max(span,(clock.dialVisible ? 12.35 : span)/aspect*width/(width-room)) *
        (1+(clock.dialVisible ? .36 : .16)*clock.explosion)/zoom.current;
      camera.top = half;
      camera.bottom = -half;
      camera.right = half*aspect;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      if (paper) paper.visible = !focusRoute && !clock.selected && !clock.explosion && root.quaternion.w > .9995;
    } else {
      const fit = Math.max(22.35, (width < 600 ? 25.8 : 27.5) / camera.aspect);
      camera.position.z = fit * (1 + .34 * clock.explosion) / (2 * Math.tan(camera.fov * Math.PI / 360) * zoom.current);
    }
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    showProbe();
    showLabels();
    const labels = !iwc && !clock.selected && clock.explosion < .01 && zoom.target < 1.16 && zoom.target > .85 &&
      root.quaternion.w > .95 && width > 610 && !clock.repeater.busy;
    for (const [el, x, y] of [[slideLabel, -10.61, 1.58], [crownLabel, 11.35, 0]] as const) {
      el.hidden = !labels;
      if (labels) {
        const pos = project(x, y, .64);
        el.style.transform = `translate(${pos.x}px,${pos.y}px)`;
      }
    }
  }
  function dispose() {
    listeners.abort();
    observer.disconnect();
    const materials = new Set<Finish>([dim, springCutaway, accent, focus]);
    root.traverse(object => {
      if (!(object instanceof T.Mesh)) return;
      object.geometry.dispose();
      materials.add(object.userData.original);
    });
    materials.forEach(mat => { mat.map?.dispose(); mat.dispose(); });
    paper?.geometry.dispose();
    paper?.material.dispose();
    env.dispose();
    key.shadow.dispose();
    // The next renderer reuses this canvas. Its 3D placeholder textures
    // require the default unpack state after the studio map was uploaded.
    const gl = renderer.getContext();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    renderer.dispose();
  }
  draw(.05);
  return { draw, dispose, setView, scale, expand, showRoute };
}
