import * as T from 'three';
import { seeded } from './particles';
import { ribbonGLSL } from './spiral';

export function spiralLights() {
  const random = seeded(1225);
  const count = 5200;
  const seeds = new Float32Array(count * 3);
  const lane = new Float32Array(count);
  const effect = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Interleave the four layers so a shorter draw range retains the whole composition.
    seeds.set([i < 2 ? 0 : random(), random(), random()], i * 3);
    lane[i] = i < 2 ? i * 2 : i % 3 === 0 ? 2 : 0;
    const group = i % 10;
    effect[i] = group < 5 ? 0 : group < 8 ? 1 : group === 8 ? 2 : 3;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3));
  geometry.setAttribute('lane', new T.BufferAttribute(lane, 1));
  geometry.setAttribute('effect', new T.BufferAttribute(effect, 1));
  const material = new T.ShaderMaterial({
    uniforms: { head: { value: 0 }, progress: { value: 0 }, pixels: { value: 700 }, opacity: { value: 1 } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float head,progress,pixels,opacity;
      attribute float lane,effect;
      varying vec3 tint;
      varying float gain,tip;
      ${ribbonGLSL}
      void main(){
        const float tau=6.283185;
        float blue=step(1.,lane),s=position.x,seed=position.y,grain=position.z;
        tint=mix(vec3(1.26,.58,.17),vec3(.19,.76,1.22),blue);
        tip=0.;
        float size;
        vec3 p;
        if(effect<1.5){
          // A fine bright core wrapped in distinct filaments and loose sparks.
          float wake=step(.5,effect);
          float tail=s*mix(.24,.17,blue)*(1.+.15*wake);
          float u=head-blue*.058*(1.-smoothstep(.74,1.,head))-tail;
          p=orbit(clamp(u,0.,1.),lane);
          vec2 radial=normalize(p.xz);
          tip=1.-step(.00001,s);
          float strand=floor(seed*3.)/3.;
          float twist=(strand+u*2.2)*tau;
          float width=mix(.015+.014*s,.035+.19*s,wake);
          p.xz+=radial*width*(cos(twist)+wake*(grain-.25))*(1.-tip);
          p.y+=width*(sin(twist)+wake*(seed-.5)*1.6)*(1.-tip);
          float ember=step(.95,grain);
          size=mix(.023,.052,seed)+ember*.068+tip*mix(.48,.32,blue);
          gain=step(0.,u)*(1.-smoothstep(.995,1.012,u))*(.14+.78*pow(1.-s,1.4))
            *(.57+.43*seed+tip+ember*.62)*mix(1.,.73,wake);
          tint=mix(tint,vec3(1.2,1.04,.79),tip*.72+ember*.19);
        }else if(effect<2.5){
          // The sweep of the ground ring lifts a short curtain of champagne sparks.
          float age=(progress-.285*s)/.32;
          float life=clamp(age,0.,1.);
          float a=(.52-s)*tau-.11*life;
          float r=2.14+.24*(seed-.5)+.17*life;
          p=vec3(r*cos(a),-2.47+life*(.12+.67*grain),r*sin(a));
          tint=vec3(1.2,.76,.36);
          size=.029+.049*grain;
          gain=smoothstep(0.,.12,age)*(1.-smoothstep(.22,1.,age))*(.4+.6*seed);
        }else{
          // Directional rays start at the star and dissolve at staggered distances.
          float age=(progress-.715-.065*grain)/.214;
          float life=clamp(age,0.,1.),reach=1.-(1.-life)*(1.-life);
          float a=floor(seed*8.)*tau/8.+.19+(fract(seed*8.)-.5)*.09;
          float distance=(.05+.68*s)*reach;
          p=vec3(cos(a)*distance,2.68+sin(a)*distance-.055*life*life,
                 distance*(grain-.5)*.8);
          tint=mix(vec3(1.15,.71,.32),vec3(.87,1.03,1.16),grain*.55);
          size=.025+.035*grain;
          gain=smoothstep(0.,.13,age)*(1.-smoothstep(.3,1.,age))*(.45+.55*grain);
        }
        gain*=opacity;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=gain>.004 ? projectionMatrix*mv : vec4(2.,2.,2.,1.);
        gl_PointSize=clamp(size*pixels/-mv.z,1.,130.);
      }`,
    fragmentShader: `
      varying vec3 tint;varying float gain,tip;
      void main(){
        vec2 xy=gl_PointCoord*2.-1.;float r=dot(xy,xy);
        if(r>1.||gain<.005)discard;
        float energy=exp(-r*7.)+.16*exp(-r*2.4);
        if(tip>.5){
          float ray=exp(-min(abs(xy.x),abs(xy.y))*40.)*pow(1.-sqrt(r),1.35);
          energy=exp(-r*18.)+.72*ray+.09*exp(-r*4.);
        }
        gl_FragColor=vec4(tint*energy,gain*(1.-smoothstep(.60,1.,r)));
        #include <colorspace_fragment>
      }`,
  });
  const cloud = new T.Points(geometry, material);
  cloud.frustumCulled = false;
  return cloud;
}
