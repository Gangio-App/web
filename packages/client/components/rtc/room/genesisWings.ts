import {
  type Bone,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  ShaderMaterial,
} from "three";
import { loadPack } from "./pack";

let shape: Promise<BufferGeometry> | undefined;
async function loadWing() {
  const pack = await loadPack("/rooms/genesis-wings.bin");
  const geo = new BufferGeometry();
  geo.setAttribute(
    "position",
    new BufferAttribute(
      Float32Array.from(pack.array("position"), (v) => v / 30000),
      3,
    ),
  );
  geo.setAttribute(
    "normal",
    new BufferAttribute(pack.array("normal"), 3, true),
  );
  geo.setAttribute("phase", new BufferAttribute(pack.array("phase"), 1));
  geo.setIndex(new BufferAttribute(pack.array("index"), 1));
  return geo;
}

// Both sides share one Blender mesh. The flow is in local space, so highlights
// travel along the feathers even when the avatar turns or sits down.
export class GenesisWings {
  private time = { value: 0 };
  private material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { seconds: this.time },
    vertexShader: `
      uniform float seconds;
      attribute float phase;
      varying vec3 vN, vP, vView;
      varying float part;
      void main() {
        vec3 p = position;
        part = phase;
        float beat = seconds * 2.15 - p.x * 2.3 - min(phase, 3.) * .25;
        float sway = sin(beat) + .21 * sin(2.*beat - .8);
        p.y += p.x * (.092 * sway + .012 * sin(seconds * 4. - p.x * 9.));
        p.z += p.x * p.x * .105 * sin(beat - .85);
        if (phase > 4.5) p.y += .023 * sin(seconds * 2.8 + phase * 3.);
        vec3 n = normal;
        n.x -= n.y * .092 * (sway - 2.3 * p.x * cos(beat));
        vN = normalMatrix * n;
        vP = p;
        vec4 mv = modelViewMatrix * vec4(p,1.);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float seconds;
      varying vec3 vN, vP, vView;
      varying float part;
      void main() {
        vec3 V = normalize(vView), N = normalize(vN);
        if(dot(N,V)<0.) N = -N;
        vec3 R = reflect(-V,N);
        float edge = pow(1.-clamp(dot(N,V),0.,1.), 2.);
        float flow = 10.*vP.x - seconds*1.65 + part*.8 + 4.*vP.y;
        float band = R.y + .22*sin(flow + 2.*R.x);
        vec3 c = mix(vec3(.045,.004,.23), vec3(.32,.048,.96), smoothstep(-.4,.65,band));
        c += vec3(.43,.025,.31)*pow(max(0.,-band*.85),3.);
        c += vec3(.36,.19,.56)*smoothstep(.59,.87,band);
        c += vec3(.42,.64,1.)*pow(max(0.,1.-abs(band-.53)),18.);
        c += vec3(.95,.75,1.)*pow(max(0.,dot(R,normalize(vec3(-.44,.55,.72)))),15.);
        c += vec3(.68,.28,.84)*edge + vec3(.38,.09,.38)*pow(max(0.,cos(flow)),12.);
        float ripple = sin(flow * 1.3 + R.x * 3. + .8 * sin(seconds * 2.));
        c += vec3(.09,.26,.56)*smoothstep(.88,1.,ripple)*(.28+edge);
        c += vec3(.84,.72,1.)*pow(max(0.,cos(flow-1.6)),32.)*smoothstep(.35,.76,band);
        if (part > 9.5) c = mix(vec3(.64,.23,1.),vec3(1.,.91,1.),.67+.33*sin(seconds*3.+part));
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  private sides: Mesh[] = [];
  private dead = false;
  private reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  readonly ready: Promise<void>;

  constructor(chest: Bone) {
    this.ready = (shape ??= loadWing())
      .then((geo) => {
        if (this.dead) return;
        for (const sign of [-1, 1]) {
          const mesh = new Mesh(geo, this.material);
          mesh.scale.x = sign;
          chest.add(mesh);
          this.sides.push(mesh);
        }
      })
      .catch((error) => {
        shape = undefined;
        console.warn("Could not load Genesis wings", error);
      });
  }

  update(dt: number) {
    if (this.reduced) return;
    this.time.value += dt;
    const flap = 0.13 + 0.15 * Math.sin(this.time.value * 2.15);
    for (const side of this.sides) side.rotation.y = side.scale.x * flap;
  }

  dispose() {
    this.dead = true;
    for (const side of this.sides) side.removeFromParent();
    this.material.dispose();
  }
}
