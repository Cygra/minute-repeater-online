import * as T from 'three';

// The lightness numbers in the assembly drawing still distinguish e.g.
// springs from bridges. The tint and direction of finishing are independent.
const tints = {
  steel: 0xc1ccdc,
  plate: 0x586271,
  copper: 0xff864f,
  brass: 0xffc16b,
  blued: 0x223861,
  jewel: 0xd11b42,
  dark: 0x66768d,
};
export type Tint = keyof typeof tints;

// Encode the brushing frame before batching. A screw on a bridge has its
// own centre of turning, even when both share one mesh and one draw call.
export function finishSurface(geo: T.BufferGeometry, grey: number, tint: Tint,
                              centre?: T.Vector2) {
  const pos = geo.getAttribute('position');
  const grain = new T.BufferAttribute(new Float32Array(pos.count * 3),3);
  const color = new T.BufferAttribute(new Float32Array(pos.count * 3),3);
  const albedo = new T.Color(tints[tint]).multiplyScalar((grey / 235) ** 2);
  const origin = centre ?? new T.Vector2();
  for (let i=0; i<pos.count; i++) {
    grain.setXYZ(i,pos.getX(i)-origin.x,pos.getY(i)-origin.y,tint === 'plate' ? 2 : centre ? 1 : 0);
    color.setXYZ(i,albedo.r,albedo.g,albedo.b);
  }
  geo.setAttribute('grain',grain);
  geo.setAttribute('color',color);
}

export function machinedMetal(envMap?: T.Texture) {
  const metal = new T.MeshStandardMaterial({
    vertexColors: true, metalness: .88, roughness: .31, envMap: envMap ?? null, envMapIntensity: .82,
  });
  metal.onBeforeCompile = shader => {
    const varyings = 'varying vec3 cut; varying vec3 tangentX; varying vec3 tangentY;\n';
    shader.vertexShader = 'attribute vec3 grain;\n' + varyings + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      cut = grain;
      tangentX = normalMatrix[0];
      tangentY = normalMatrix[1];`);
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <opaque_fragment>', `
      vec3 x = normalize(tangentX);
      vec3 y = normalize(tangentY);
      vec3 axis = normalize(cross(x,y));
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
      vec3 reflection = reflect(-view,axis);
      vec3 radial = normalize(cut.x*x + cut.y*y + vec3(.0001));
      float axial = pow(abs(dot(normal,axis)),6.);
      float band = dot(radial,normalize(vec3(-.69,.55,-.78)+reflection));
      float stripe = dot(radial,normalize(vec3(.52,.42,-.84)+reflection));
      float radius = length(cut.xy);
      float line = dot(cut.xy,vec2(.82,.57));
      float phase = line*.028 + dot(reflection,x-y)*2.1;
      float light = .22 + .58*smoothstep(.12,.65,abs(band))
                    + 1.7*pow(abs(stripe),20.) + 2.*pow(abs(band),10.);
      float satin = .16 + .82*smoothstep(-.91,.72,sin(phase))
                    + 2.3*pow(abs(cos(phase*1.13)),20.);
      float groove = mix(dot(cut.xy,vec2(-.57,.82)),radius,cut.z);
      float grain = fract(sin(floor(groove*1.52))*4375.23);
      float textureStrength = 1.-smoothstep(.4,2.,fwidth(groove));
      float finish = mix(satin,light,cut.z) * (1.+.55*(grain-.5)*textureStrength);
      // Overlapping engine-turned spots distinguish the fixed plate from
      // the straight-grained levers above it, even in a still photograph.
      if (cut.z > 1.5) {
        vec2 tile = cut.xy / 26.;
        float row = floor(tile.y/.62);
        vec2 d = vec2(fract(tile.x+.5*row)-.5, tile.y-.62*row-.37);
        if (length(d-vec2(0.,.62))<.6) {
          d.x = fract(d.x)-.5;
          d.y -= .62;
        }
        float turn = dot(normalize(d+vec2(.0001)),normalize(vec2(-.62,.7)+reflection.xy));
        finish = .51+.15*turn*turn+.082*cos(length(d)*70.)*textureStrength;
      }
      // The key light is nearly perpendicular to the paper for short shadows.
      // Limit its specular hotspot on the large, coplanar polished faces.
      vec3 base = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse
                + reflectedLight.indirectSpecular + .064*reflectedLight.directSpecular;
      vec3 lit = base * mix(1.,finish,axial);
      lit += diffuseColor.rgb * (.16*finish*axial + .085*(1.-axial));
      // Narrow studio strips catch the chamfers and the curved gongs.
      vec3 ray = reflect(-view,normal);
      float window = pow(abs(dot(ray,normalize(vec3(.55,.25,.8)))),24.)
                   + pow(abs(dot(ray,normalize(vec3(-.63,.74,.19)))),18.);
      lit += (1.-axial) * (diffuseColor.rgb+.16) * window * 4.8;
      lit *= mix(.30,1.,getShadowMask());
      lit *= mix(vec3(.66,.75,.88),vec3(1.),smoothstep(.18,1.,finish));
      outgoingLight = lit / (1.16 + lit*.86);
      #include <opaque_fragment>`);
  };
  return metal;
}
