import { DirectionalLight, HemisphereLight, PerspectiveCamera, SRGBColorSpace, Scene, WebGLRenderer } from "three";

import { loadChibi, makeHead } from "./chibi";
import type { Outfit } from "./types";

/** Backgrounds for a character's picture: bottom left to top right */
export const BACKDROPS = {
  gangio: ["#7c5cff", "#3b22a6", "#12023f"],
  candy: ["#ffb3d1", "#b691ff", "#5b7bff"],
  berry: ["#ff7eb0", "#c22f78", "#3d0a33"],
  peach: ["#ffd48f", "#ff7f4d", "#8c2347"],
  lime: ["#b8f58a", "#23b07a", "#063a3a"],
  ocean: ["#7be0ff", "#2f74e8", "#0a1f5c"],
  night: ["#4b5078", "#1e2140", "#080914"],
  cream: ["#fff3df", "#ffdcec", "#cfc4ff"],
} as const;
export type Backdrop = keyof typeof BACKDROPS;

/** The same colours for a swatch on the page */
export const backdropCss = (b: Backdrop) => `linear-gradient(45deg, ${BACKDROPS[b].join(", ")})`;

/** Size of the picture that gets saved */
const SIZE = 768;
/** How much of the picture the head may fill, so hats and ears stay inside the round frame */
const FILL = 0.74;

/** Draws a character's head on a coloured background, for profile pictures */
export class Portrait {
  readonly canvas = document.createElement("canvas");
  private gl: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(20, 1, 0.1, 40);
  private head?: NonNullable<ReturnType<typeof makeHead>>;
  private size = { low: 0, high: 1, out: 0.5 };
  private dead = false;

  /** Throws when the browser can't do WebGL */
  constructor() {
    this.canvas.width = this.canvas.height = SIZE;
    this.gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.gl.setPixelRatio(1);
    this.gl.setSize(SIZE, SIZE, false);
    this.gl.outputColorSpace = SRGBColorSpace;
    this.scene.add(new HemisphereLight("#ffffff", "#c9b3f2", 1.9));
    const key = new DirectionalLight("#fff1e2", 2.1);
    key.position.set(-2.4, 3, 5);
    const rim = new DirectionalLight("#cbb8ff", 1.6);
    rim.position.set(3, 2.4, -3);
    this.scene.add(key, rim);
  }

  /** Put this character in the picture; false when the model couldn't load */
  async wear(outfit: Outfit) {
    await loadChibi();
    if (this.dead) return false;
    if (this.head) this.head.setOutfit(outfit);
    else {
      this.head = makeHead(outfit);
      if (!this.head) return false;
      this.scene.add(this.head.root);
    }
    this.size = this.head.size;
    await this.head.ready;
    return !this.dead;
  }

  draw(backdrop: Backdrop, yaw: number, pitch: number) {
    const c = this.canvas.getContext("2d")!;
    const fill = c.createLinearGradient(0, SIZE, SIZE, 0);
    BACKDROPS[backdrop].forEach((x, i) => fill.addColorStop(i / 2, x));
    c.fillStyle = fill;
    c.fillRect(0, 0, SIZE, SIZE);
    if (!this.head) return;

    // walk the camera around the head, far enough to fit it whole
    const { low, high, out } = this.size;
    const reach = Math.max((high - low) / 2, out);
    const d = reach / FILL / Math.tan((this.camera.fov * Math.PI) / 360);
    const mid = (low + high) / 2;
    this.head.root.rotation.y = yaw;
    this.camera.position.set(0, mid + Math.sin(pitch) * d, Math.cos(pitch) * d);
    this.camera.lookAt(0, mid, 0);
    this.gl.render(this.scene, this.camera);
    c.drawImage(this.gl.domElement, 0, 0);
  }

  /** The picture as a file, ready to upload */
  async file() {
    const blob = await new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("Could not make the picture");
    return new File([blob], "character.png", { type: "image/png" });
  }

  dispose() {
    this.dead = true;
    this.head?.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
