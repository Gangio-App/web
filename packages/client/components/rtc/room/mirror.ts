import { DirectionalLight, HemisphereLight, PerspectiveCamera, SRGBColorSpace, Scene, WebGLRenderer } from "three";

import { LONG, type RoomCharacter, makeCharacter } from "./chibi";
import type { Anim, Outfit } from "./types";

/** Hats that stand far above the head */
const TALL = ["bunny", "witch", "party", "astro", "halo", "crown", "samurai", "viking"];
/** Where the camera looks and how far it stands back, so all of it fits */
const NORMAL = { y: 0.76, z: 3.75 };
const ROOMY = { y: 0.88, z: 4.5 };

/**
 * One character in front of you, full length. It sways a little so the face
 * stays in view, and turns when you drag it. Load the model first (`loadChibi`),
 * or it shows the simple stand-in.
 */
export class Mirror {
  private gl: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(28, 1, 0.1, 50);
  private char: RoomCharacter;
  private resize: ResizeObserver;
  private frame = 0;
  private view = { ...NORMAL };
  private anim: Anim = "idle";
  /** Seconds left of what it is doing */
  private left = 0;
  private spin = 0.35;
  private sway = 0;
  private dragX?: number;

  /** Throws when the browser can't do WebGL */
  constructor(private host: HTMLElement, outfit: Outfit) {
    this.gl = new WebGLRenderer({ antialias: true, alpha: true });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.outputColorSpace = SRGBColorSpace;
    this.scene.add(new HemisphereLight("#ffffff", "#e6c9ee", 2.1));
    const key = new DirectionalLight("#fff1e2", 1.9);
    key.position.set(-2, 4, 5);
    this.scene.add(key);
    this.char = makeCharacter(outfit);
    this.scene.add(this.char.root);
    this.view = { ...this.goal() };

    const el = this.gl.domElement;
    el.style.width = el.style.height = "100%";
    host.appendChild(el);
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();

    host.onpointerdown = (e) => {
      this.dragX = e.clientX;
      host.setPointerCapture(e.pointerId);
    };
    host.onpointermove = (e) => {
      if (this.dragX === undefined) return;
      this.turn((e.clientX - this.dragX) * 0.012);
      this.dragX = e.clientX;
    };
    host.onpointerup = host.onpointercancel = () => (this.dragX = undefined);
    this.run();
  }

  setOutfit(o: Outfit) {
    this.char.setOutfit(o);
  }

  /** Do something for a while, then stand again */
  play(anim: Anim, seconds: number) {
    this.anim = anim;
    this.left = seconds;
  }

  turn(by: number) {
    this.spin += by;
    this.sway = 0;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.host.onpointerdown = this.host.onpointermove = this.host.onpointerup = this.host.onpointercancel = null;
    this.char.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    this.gl.domElement.remove();
  }

  private goal() {
    const o = this.char.outfit;
    if (o.extra === "genesis_wings") return { y: .8, z: Math.max(4.5, 4.65 / Math.max(.5, this.camera.aspect)) };
    return TALL.includes(o.hat) || LONG.includes(o.hand) ? ROOMY : NORMAL;
  }

  private fit() {
    const w = this.host.clientWidth;
    const h = Math.max(1, this.host.clientHeight);
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private run() {
    let last = performance.now();
    const loop = () => {
      this.frame = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.sway = this.dragX === undefined ? this.sway + dt : 0;
      this.char.root.rotation.y = this.spin + Math.sin(this.sway * 0.7) * 0.35;
      this.left = Math.max(0, this.left - dt);
      this.char.update(dt, this.left ? this.anim : "idle", 0);

      const goal = this.goal();
      const k = 1 - Math.exp(-dt * 6);
      this.view.y += (goal.y - this.view.y) * k;
      this.view.z += (goal.z - this.view.z) * k;
      this.camera.position.set(0, this.view.y + 0.24, this.view.z);
      this.camera.lookAt(0, this.view.y, 0);
      this.gl.render(this.scene, this.camera);
    };
    loop();
  }
}
