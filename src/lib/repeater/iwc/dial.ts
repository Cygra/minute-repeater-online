import * as T from 'three';
import type { Movement } from '../mechanism';
import { TAU, type XY } from '../train';
import { add, batch, box, disc, extrude, piece, polar, ring, sector, type Piece } from '../workshop';
import { numeral } from './numerals';

// Proportions from the frontal view on p. 93 of the 2011–12 catalogue.
// The centre of the dial is the centre of the gongs, not the six-arm wheel.
const secondsY = -5.11;
const level = 1.37;
const subRadius = 2.62;

function surface(color: number, shader: string, roughness = .65) {
  const mat = new T.MeshStandardMaterial({ color, roughness });
  mat.customProgramCacheKey = () => shader;
  mat.onBeforeCompile = program => {
    program.vertexShader = 'varying vec3 facePos;\n' + program.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfacePos = position;');
    program.fragmentShader = 'varying vec3 facePos;\n' + program.fragmentShader.replace(
      '#include <opaque_fragment>', shader + '\n#include <opaque_fragment>');
  };
  return mat;
}

function dialFinishes() {
  const silver = surface(0xedeae7, `
    float r = length(facePos.xy);
    float grain = fract(sin(dot(floor(facePos.xy*96.),vec2(25.83,74.12)))*24913.);
    float falloff = smoothstep(7.95,8.87,r);
    outgoingLight *= .90 + .06*facePos.y/8.8 - .032*facePos.x/8.8 + .046*grain - .24*falloff;
  `);
  const turned = surface(0xe1e1e0, `
    vec2 p = facePos.xy - vec2(0.,${secondsY});
    float r = length(p);
    float band = dot(normalize(p+vec2(.0001)),normalize(vec2(.18,1.)+normal.xy));
    float grooves = cos(r*178.) * (1.-smoothstep(.006,.025,fwidth(r)));
    outgoingLight *= .75+.45*pow(abs(band),3.)+.068*grooves-.26*smoothstep(2.44,2.62,r);
  `);
  // Broad studio windows reflected across the rounded bezel and the
  // narrow, polished facets of the applied indices and feuille hands.
  const bright = surface(0xdddddf, `
    vec2 radial = normalize(facePos.xy + vec2(.00001));
    float a = atan(radial.y,radial.x) + normal.z*1.75;
    float u = dot(normal.xy,vec2(.53,-.84));
    float band = sin(a*3.+u*3.)*.55 + cos(a*5.-u*4.)*.29 + .16*cos(a*11.);
    float strip = smoothstep(.25,.55,cos(a*4.+u*2.));
    float window = .07 + .85*smoothstep(-.57,.74,band) + .38*strip;
    outgoingLight = min(outgoingLight * window, vec3(.96));
  `,.37);
  const polished = surface(0xc2bdba, `
    float slope = dot(normal.xy,vec2(-.83,.56));
    float reflection = sin(facePos.x*1.71+facePos.y*2.40+9.*slope);
    float edge = 1.-smoothstep(.8,.99,abs(normal.z));
    float shine = mix(.089+.32*smoothstep(-.35,1.,reflection),.12+1.65*smoothstep(-.3,.6,slope),edge);
    outgoingLight *= shine;
  `,.43);
  const blade = surface(0xbcb9b7, `
    float flank = dot(normal.xy,vec2(.8,.6));
    float glint = .49+.25*sin(facePos.y*1.28+flank*3.);
    float mirror = mix(.056,glint,smoothstep(-.09,.14,flank));
    outgoingLight *= mirror;
  `,.34);
  const ink = new T.MeshStandardMaterial({ color:0x252326,roughness:.83 });
  return { silver,turned,bright,polished,blade,ink };
}
type DialFinishes = ReturnType<typeof dialFinishes>;

function plate(g: Piece, m: DialFinishes) {
  const blank = new T.Shape();
  blank.absarc(0,0,8.93,0,TAU,false);
  blank.holes.push(new T.Path().absarc(0,secondsY,subRadius,0,TAU,true));
  const face = new T.ExtrudeGeometry(blank,{depth:.19,bevelEnabled:false,curveSegments:128});
  add(g,face.translate(0,0,-.19),m.silver);
  disc(g,m.turned,subRadius+.003,-.145,.121,0,secondsY);
  ring(g,m.polished,subRadius+.032,.044,-.038,.084,0,secondsY,.01);
  for (const radius of [2.44,2.53]) ring(g,m.ink,radius,.018,-.077,.01,0,secondsY,0);

  for (const radius of [8.05,8.45]) ring(g,m.ink,radius,.032,.008,.012,0,0,0);
  for (let i=0; i<60; i++) {
    const a = Math.PI/2-i*TAU/60;
    if (i%5 === 0) {
      box(g,m.polished,.48,.30,.081,...polar(8.24,a),.044,a);
    } else {
      box(g,m.ink,.4,.048,.014,...polar(8.24,a),.009,a);
    }
    const length = i%10 === 0 ? .16 : i%5 === 0 ? .385 : .087;
    const [x,y] = polar(2.52-length/2,a);
    box(g,m.ink,length,i%10 === 0 ? .115 : i%5 === 0 ? .043 : .019,.011,x,secondsY+y,-.076,a);
  }
  for (let i=1; i<=12; i++) {
    const a = Math.PI/2-i*TAU/12;
    if (i!==6) numeral(g,m.polished,i,...polar(i===10 ? 6.85 : 7.02,a),.062,1.10,true);
    if (i%2 === 0) {
      const [x,y] = polar(2.022,a);
      numeral(g,m.ink,i*5,x,secondsY+y,-.075,.282,false);
    }
  }
}

// Revolved stepped bezel with an inner lip and a thin dark separating line.
function bezel(g: Piece, m: DialFinishes) {
  const profile: XY[] = [[8.72,-.2],[10.37,-.2],[10.39,-.09],[10.38,.04],
    [10.34,.13],[10.22,.22],[10.02,.31],[9.83,.348],[9.70,.355],[9.61,.34],
    [9.55,.30],[9.52,.268],[9.43,.286],[9.29,.32],[9.09,.365],[8.97,.365],
    [8.93,.34],[8.89,.247],[8.83,.141],[8.76,.056],[8.72,.018],[8.72,-.2]];
  const geo = new T.LatheGeometry(profile.map(p => new T.Vector2(...p)),320);
  add(g,geo.rotateX(Math.PI/2),m.bright);
  ring(g,m.ink,9.546,.043,.285,.022);
  ring(g,m.polished,8.77,.06,.026,.05);
}

// A curved edge on each side of a raised spine catches a different strip
// of light. Both halves are solid and turn about the same central bushing.
function leaf(g: Piece, m: DialFinishes, length: number, halfWidth: number) {
  for (const sign of [-1,1]) {
    const side = new T.Shape();
    side.moveTo(0,-.16);
    side.bezierCurveTo(sign*halfWidth*.45,-.12,sign*halfWidth*.41,.60,sign*halfWidth*.59,length*.17);
    side.bezierCurveTo(sign*halfWidth*1.50,length*.49,sign*halfWidth*.85,length*.61,0,length);
    side.closePath();
    const half = extrude(g,side,m.blade,0,.062,.009);
    half.geometry.rotateY(sign*.27);
  }
  disc(g,m.bright,.657,0,.125);
  ring(g,m.polished,.667,.069,.051,.046);
}

function windingSlide(g: Piece, m: DialFinishes) {
  sector(g,m.polished,10.91,.67,Math.PI-.29,Math.PI+.29,0,.43);
  sector(g,m.blade,10.90,.46,Math.PI-.282,Math.PI+.282,.213,.119);
  sector(g,m.bright,10.82,.31,Math.PI-.264,Math.PI+.264,.282,.085);
  sector(g,m.bright,10.94,.07,Math.PI-.281,Math.PI+.281,.164,.121);
}

function crown(g: Piece, m: DialFinishes) {
  disc(g,m.polished,.44,-.55,.88);
  disc(g,m.bright,1.052,0,1.14);
  for (let i=0; i<52; i++) disc(g,m.polished,.052,0,1.07,...polar(1.05,TAU*i/52));
  for (const end of [-1,1]) ring(g,m.bright,1.08,.31,end*.534,.097);
  disc(g,m.bright,.96,.58,.08);
}

export function buildDial(clock: Movement) {
  const m = dialFinishes();
  const dial = piece('dial',level);
  plate(dial,m);
  bezel(dial,m);
  const hour = piece('dial',level+.30), minute = piece('dial',level+.46);
  leaf(hour,m,6.11,.19);
  leaf(minute,m,7.95,.137);
  ring(minute,m.bright,.583,.19,.064,.095);
  disc(minute,m.polished,.396,.079,.101);
  ring(minute,m.bright,.328,.172,.14,.047);
  disc(minute,m.ink,.163,.15,.036);
  const seconds = piece('dial',level+.036,[0,secondsY]);
  extrude(seconds,[[0,2.44],[.042,.27],[.038,-.18],[.071,-.60],[0,-1.13],
    [-.071,-.60],[-.038,-.18],[-.042,.27]],m.ink,0,.03,.004);
  disc(seconds,m.polished,.148,.019,.075);
  disc(seconds,m.bright,.088,.059,.023);
  const slide = piece('slide',0), knob = piece('crown',0,[10.98,0]);
  windingSlide(slide,m);
  crown(knob,m);
  const middle = piece('case',0);
  ring(middle,m.bright,10.36,.34,0,2.36,0,0,.084);
  ring(middle,m.polished,10.365,.103,.96,.048);
  ring(middle,m.polished,10.365,.103,-.96,.048);
  const parts = [dial,hour,minute,seconds,slide,knob,middle];
  for (const g of parts) {
    g.userData.base = g.position.z;
    batch(g);
  }

  function update() {
    for (const g of parts) {
      g.visible = clock.dialVisible;
      g.position.z = g.userData.base*clock.layerSpacing;
    }
    // Display train keeps advancing even while the repeater holds its reading.
    hour.rotation.z = clock.driver / 12;
    minute.rotation.z = clock.driver;
    seconds.rotation.z = clock.trainAngle * 60;
    slide.rotation.z = clock.repeater.slide*.294;
    knob.rotation.set(0,Math.PI/2,clock.crown,'YXZ');
  }
  update();
  return { parts,update };
}
