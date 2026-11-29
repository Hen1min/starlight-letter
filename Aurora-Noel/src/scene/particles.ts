import * as T from 'three';
import { branchGrowthGLSL, ribbonGLSL } from './spiral';
import { firWindGLSL } from './motion';

// A stationary studio light reveals the round canopy as each branch turns past it.
export const firLightGLSL = `
  float firLight(vec3 p){
    vec3 radial=mat3(modelViewMatrix)*vec3(p.x,0.,p.z);
    float facing=dot(radial,vec3(-.52,0.,.85))*inversesqrt(max(dot(radial,radial),.006));
    return .96+.21*facing;
  }`;

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export type Dot = [number, number, number, T.Color, number];
type Style = 'stars' | 'snow' | 'glint' | 'frost' | 'trail';

export function cloud(dots: Dot[], random: () => number, style: Style) {
  const positions = [],
    colors = [],
    attrs = [],
    scatter = [];
  for (const [x, y, z, color, size] of dots) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    attrs.push(size, random() * Math.PI * 2, 0.55 + random());
    // Loose spiral arms and a low-density halo give the open-hand state depth.
    const arm = Math.floor(random() * 4),
      radial = Math.sqrt(random());
    const radius = 0.25 + radial * 6.15,
      a = arm * Math.PI * 0.5 + radial * 3.45 + (random() - 0.5) * (0.38 + radial * 0.72);
    const axial = (random() + random() + random() - 1.5) * (0.72 + radial * 0.78);
    const xArm = Math.cos(a) * radius,
      yArm = Math.sin(a) * radius;
    scatter.push(
      xArm * 0.96 - yArm * 0.13,
      axial * 0.8 + yArm * 0.34 + xArm * 0.24,
      yArm * 0.64 - axial * 0.45,
    );
  }
  const geo = new T.BufferGeometry();
  for (const [name, data] of Object.entries({
    position: positions,
    color: colors,
    motion: attrs,
    scattered: scatter,
  }))
    geo.setAttribute(name, new T.Float32BufferAttribute(data, 3));

  const mat = new T.ShaderMaterial({
    defines: { ['STYLE_' + style.toUpperCase()]: 1 },
    uniforms: {
      time: { value: 0 },
      mixFactor: { value: 0 },
      pixels: { value: 700 },
      pixelRatio: { value: 1 },
      alpha: { value: 1 },
      travel: { value: 1 },
      entrance: { value: 1 },
      head: { value: 1.30 },
      flare: { value: 0 },
    },
    vertexShader: `
      attribute vec3 color,motion,scattered;
      uniform float time,mixFactor,pixels,pixelRatio,travel,entrance,head,flare;
      ${firWindGLSL}
      ${firLightGLSL}
      ${branchGrowthGLSL}
      varying vec3 tint;
      varying float twist;
      #ifdef STYLE_TRAIL
        attribute vec3 stream;
        ${ribbonGLSL}
      #endif
      void main(){
        #ifdef STYLE_SNOW
          // Seed across the viewport, but keep real camera depth for occlusion,
          // apparent size and fall speed. Wrap beyond the edges of the screen.
          vec4 eye=modelViewMatrix*vec4(0.,0.,position.z,1.);
          float invDepth=1./max(1.,-eye.z);
          float wind=(.14*time+.19*sin(time*.69+motion.y)+.09*sin(time*1.1+2.*motion.y))*invDepth;
          float fall=(.26+.29*motion.z)*invDepth;
          float aspectScale=projectionMatrix[0][0]/projectionMatrix[1][1];
          vec2 uv=fract(position.xy+vec2(wind*aspectScale,-time*fall));
          gl_Position=projectionMatrix*eye;
          gl_Position.xy=(2.*uv-1.)*1.045*gl_Position.w;
          gl_PointSize=clamp(motion.x*pixels*invDepth,1.3*pixelRatio,9.*pixelRatio);
          tint=color*(.94+.06*sin(time*.8+motion.y));
          twist=0.;
        #else
        vec3 rest=position;
        #if defined(STYLE_FROST) || defined(STYLE_GLINT)
          if(entrance<1. && head<clamp((position.y+2.36)/5.,0.,1.)+.025){
            gl_Position=vec4(2.,2.,2.,1.);
            gl_PointSize=1.;
            return;
          }
          rest+=firWind(position,time);
        #endif
        float shimmer=.91+.09*sin(time*motion.z+motion.y);
        #ifdef STYLE_TRAIL
          if(stream.y>=0.){
            float u=fract(stream.x+time*stream.z);
            rest+=orbit(u,stream.y)-orbit(stream.x,stream.y);
            float pulse=pow(max(0.,cos(u*35.-time*.82+stream.y*.63)),9.);
            shimmer=(.78+.55*pulse)*(.48+.52*smoothstep(0.,.045,min(u,1.-u)));
          }else if(stream.y < -1.5){
            float a=(stream.x+time*stream.z)*6.283185;
            float r=2.69+.44*sin(a-.25)+.20*cos(2.*a);
            rest+=vec3(cos(a)*r,-.76+.88*cos(a)+1.18*sin(a),sin(a)*r*.72);
            float feather=.5+.5*cos(2.*a-.84);
            shimmer=.15+1.26*pow(feather,3.);
          }else{
            float a=time*stream.z;
            rest.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*rest.xz;
          }
        #endif
        #ifdef STYLE_GLINT
          shimmer=.63+.54*pow(.5+.5*sin(time*motion.z*1.8+motion.y),5.);
        #endif
        float height=clamp((position.y+2.36)/5.,0.,1.);
        float delay=travel*(.115*height+.055*motion.y/6.283185);
        float t=smoothstep(0.,1.,clamp(mixFactor*(1.+.17*travel)-delay,0.,1.));
        vec3 dest=scattered;
        float spin=.10*sin(time*.16+motion.y*.1)+.48*(1.-t);
        dest.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*dest.xz;
        float lift=sin(3.14159265*t)*travel;
        float sweep=lift*(.52+.38*height);
        rest.xz=mat2(cos(sweep),-sin(sweep),sin(sweep),cos(sweep))*rest.xz;
        vec3 p=mix(rest,dest,t);
        p.y+=lift*(.22+.28*height)*(.55+.45*sin(motion.y))+t*.09*sin(time*.55+motion.y);
        tint=color*shimmer*(1.+.32*lift);twist=.16*sin(motion.y);
        #ifdef STYLE_FROST
          tint*=mix(firLight(position),1.,t);
        #endif
        #if defined(STYLE_FROST) || defined(STYLE_GLINT)
          if(entrance<1.){
            float grow=branchGrowth(head,height,position.xz);
            p.xz*=.12+.88*grow;
            p.y-=.12*(1.-grow);
            // The needles emerge beneath the orbit, with just a few embers on the new tips.
            float ember=smoothstep(.88,1.,motion.y/6.283185)*sin(grow*3.14159);
            tint=mix(tint,vec3(1.13,.68,.25),.6*ember)*smoothstep(.005,.09,grow);
            #ifdef STYLE_GLINT
              tint*=.42+.58*smoothstep(.69,.79,entrance)+.9*flare;
            #else
              tint*=.85+.15*grow+.22*flare;
            #endif
          }
        #elif defined(STYLE_TRAIL)
          if(entrance<1.){
            if(stream.y>=0.){
              float level=fract(stream.x+time*stream.z);
              float front=head-step(1.5,stream.y)*.058*(1.-smoothstep(.74,1.,head));
              tint*=smoothstep(-.003,.03,front-level)*(.48+.52*smoothstep(.66,.84,entrance)+.5*flare);
            }else if(stream.y < -1.5){
              tint*=smoothstep(.68,.84,entrance);
            }else{
              tint*=smoothstep(0.,.18,entrance);
            }
          }
        #endif
        #ifdef STYLE_STARS
          gl_Position=vec4(p.xy,.999,1.);
          gl_PointSize=clamp(motion.x*pixels/700.,1.,18.*pixelRatio);
        #else
          vec4 mv=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          float size=motion.x*pixels*length(modelMatrix[0].xyz)/-mv.z;
          gl_PointSize=clamp(size,1.45,75.*pixelRatio);
        #endif
        #endif
      }`,
    fragmentShader: `
      varying vec3 tint; varying float twist; uniform float alpha;
      void main(){
        vec2 u=(gl_PointCoord-.5)*2.; float r=length(u); if(r>1.)discard;
        float energy;
        #ifdef STYLE_GLINT
          vec2 q=mat2(cos(twist),-sin(twist),sin(twist),cos(twist))*u;
          float ray=exp(-min(abs(q.x),abs(q.y))*36.)*pow(1.-r,2.);
          energy=2.0*exp(-r*r*24.)+.68*ray+.10*exp(-r*r*4.);
        #elif defined(STYLE_SNOW)
          energy=.82*exp(-r*r*4.8)+.18*(1.-smoothstep(.24,.52,r));
        #else
          // Analytic core remains defined at high DPI; only a small luminous skirt.
          float edge=clamp(fwidth(r)*.55,.07,.40);
          float core=1.-smoothstep(.40-edge,.40+edge,r);
          energy=core*1.04+.12*exp(-r*r*4.);
        #endif
        gl_FragColor=vec4(tint*energy,alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: style !== 'stars',
    blending: T.AdditiveBlending,
  });
  const obj = new T.Points(geo, mat);
  obj.frustumCulled = false;
  return obj;
}

export function northStar(radius: number) {
  const vertices: number[] = [],
    colors: number[] = [];
  const facets = ['#ffedb8', '#b27637', '#fff4cf', '#dfa359'].map((c) => new T.Color(c));
  const point = (j: number, inner: boolean) => {
    const a = (j * Math.PI) / 8,
      r = radius * (inner ? (j % 2 ? 0.14 : 0.27) : j % 2 ? 0.23 : j % 4 ? 0.64 : 1);
    return [Math.sin(a) * r, Math.cos(a) * r, inner ? radius * (j % 2 ? 0.08 : 0.22) : 0];
  };
  const facet = (a: number[], b: number[], c: number[], shade: T.Color, intensity: number) => {
    vertices.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++)
      colors.push(shade.r * intensity, shade.g * intensity, shade.b * intensity);
  };
  for (let i = 0; i < 16; i++) {
    const outside = point(i, false),
      next = point(i + 1, false),
      rim = point(i, true),
      nextRim = point(i + 1, true);
    const shade = facets[i % 4];
    facet([0, 0, radius * 0.33], nextRim, rim, facets[(i + 2) % 4], 1.18);
    facet(rim, nextRim, next, shade, 0.78);
    facet(rim, next, outside, shade, 1.23);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
}
