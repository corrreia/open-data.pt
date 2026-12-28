import * as THREE from "three";
import { clamp, mix, R, smooth, windows } from "./parts.ts";

interface Light {
  /** 0 at sunrise, 1 at sunset. */
  at: number;
  high: number;
  low: number;
  sun: number;
  sunlight: number;
  daylight: number;
}
const LIGHTS: readonly Light[] = [
  { at: -0.12, high: 0x1c2a5a, low: 0x6b5b95, sun: 0x9db4ff, sunlight: 0.7, daylight: 0.75 },
  { at: 0, high: 0x8fa8dc, low: 0xffc9a8, sun: 0xffd0a0, sunlight: 1.7, daylight: 1.15 },
  { at: 0.16, high: 0x7cc4ea, low: 0xfdebc8, sun: 0xfff0d0, sunlight: 2.4, daylight: 1.45 },
  { at: 0.5, high: 0x5fbdee, low: 0xd9f2f3, sun: 0xffffff, sunlight: 2.6, daylight: 1.55 },
  { at: 0.8, high: 0x78bce4, low: 0xffe7b8, sun: 0xffe9bf, sunlight: 2.5, daylight: 1.4 },
  { at: 0.96, high: 0xf39a86, low: 0xffd27a, sun: 0xffb067, sunlight: 2.3, daylight: 1.15 },
  { at: 1.03, high: 0xb7699b, low: 0xff9f6b, sun: 0xff8d5c, sunlight: 1.5, daylight: 1.05 },
  { at: 1.14, high: 0x1e2b62, low: 0x7a5c9a, sun: 0x9db4ff, sunlight: 0.8, daylight: 0.85 },
  { at: 1.3, high: 0x101b46, low: 0x34457f, sun: 0xaec2ff, sunlight: 0.9, daylight: 0.8 },
];

const colour = (from: number, to: number, t: number): THREE.Color => new THREE.Color(from).lerp(new THREE.Color(to), t);

/** The sky behind the planet, the sun or moon in it, and the light they give. */
export class Sky {
  readonly parts: THREE.Object3D[];
  /** How much of night it is, from 0 to 1. */
  night = 0;
  private horizon = 0;
  private readonly uniforms = {
    a: { value: new THREE.Color() },
    b: { value: new THREE.Color() },
    sunC: { value: new THREE.Color() },
    sun: { value: new THREE.Vector2() },
    asp: { value: 1 },
    night: { value: 0 },
    grey: { value: 0 },
    hor: { value: 0 },
    size: { value: 0.12 },
  };
  private readonly hemisphere = new THREE.HemisphereLight(0xffffff, 0x9db27a, 1.5);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.4);

  constructor() {
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
    sun.target.position.set(0, R - 1, -1);
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: "varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,1.,1.);}",
        fragmentShader: `
          varying vec2 v;
          uniform vec3 a,b,sunC;
          uniform vec2 sun;
          uniform float asp,night,grey,hor,size;
          float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
          void main(){
            float y=smoothstep(hor-.15,1.,v.y);
            vec3 c=mix(b,a,y);
            vec2 q=vec2(v.x*asp,v.y);
            float d=length(q-vec2(sun.x*asp,sun.y));
            c=mix(c,sunC,(1.-grey)*(.55*exp(-d*3.2)));
            c=mix(c,mix(sunC,vec3(1.),.45),(1.-grey*.9)*(1.-smoothstep(size,size+.006,d)));
            // Stars.
            vec2 g=floor(q*42.);
            vec2 o=fract(q*42.)-.5-(vec2(h(g+3.),h(g+7.))-.5)*.6;
            c+=night*(1.-grey)*step(.955,h(g))*(1.-smoothstep(.04,.11,length(o)))*.9;
            // A little noise, so that the sky does not band.
            c+=(h(gl_FragCoord.xy)-.5)*.018;
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    back.frustumCulled = false;
    back.renderOrder = -1;
    this.parts = [this.hemisphere, sun, sun.target, back];
  }

  /** `middle` is where on the screen the planet's middle is, from -1 at the foot to 1 at the top. */
  resize(aspect: number, middle: number): void {
    this.horizon = middle;
    this.uniforms.asp.value = aspect;
    this.uniforms.size.value = clamp(0.085 * Math.max(1, aspect * 0.8), 0.07, 0.13);
    this.uniforms.hor.value = middle - 0.1;
  }

  /** `at` is 0 at sunrise and 1 at sunset, and night on either side. `grey` goes to 1 under rain. */
  light(at: number, grey: number): void {
    const { uniforms: u, horizon, sun } = this;
    let i = 0;
    while (i < LIGHTS.length - 2 && at > LIGHTS[i + 1].at) i++;
    const from = LIGHTS[i],
      to = LIGHTS[i + 1],
      t = clamp((at - from.at) / (to.at - from.at)),
      sunlight = colour(from.sun, to.sun, t);
    u.a.value.copy(colour(from.high, to.high, t)).lerp(new THREE.Color(0x8b9bb0), grey * 0.8);
    u.b.value.copy(colour(from.low, to.low, t)).lerp(new THREE.Color(0xd3dae0), grey * 0.75);
    u.sunC.value.copy(sunlight);
    u.grey.value = grey;
    this.night = smooth(1.06, 1.2, at) + smooth(-0.05, -0.12, at);
    u.night.value = this.night;
    if (at > 1.09) u.sun.value.set(-0.45, horizon + (0.95 - horizon) * 0.42);
    else u.sun.value.set(mix(-0.72, 0.42, clamp(at, -0.1, 1.09)), horizon - 0.02 + Math.sin(clamp(at, -0.1, 1.1) * Math.PI) * (0.9 - horizon) * 0.62);
    sun.color.copy(sunlight);
    sun.intensity = mix(from.sunlight, to.sunlight, t) * (1 - grey * 0.55);
    this.hemisphere.intensity = mix(from.daylight, to.daylight, t) + grey * 0.25;
    sun.position.set(mix(-11, 9, clamp(at)), R + 5 + clamp(Math.sin(clamp(at) * Math.PI), 0.3, 1) * 9, 9);
    windows.color.copy(colour(0x31506e, 0xffd36b, smooth(0.93, 1.06, at)));
  }
}
