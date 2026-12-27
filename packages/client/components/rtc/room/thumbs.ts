import { DirectionalLight, HemisphereLight, PerspectiveCamera, SRGBColorSpace, Scene, WebGLRenderer } from "three";

import { LONG, type RoomCharacter, loadChibi, makeCharacter } from "./chibi";
import { outfitKey } from "./outfit";
import type { Outfit } from "./types";

/** How each part is best seen: where the camera looks, how close, and turned how far */
const VIEWS: Partial<Record<keyof Outfit, [y: number, distance: number, yaw: number, x?: number]>> = {
  hair: [0.96, 2.5, 0.35],
  hat: [1.12, 2.9, 0.3],
  face: [0.9, 2.3, 0],
  eyewear: [0.9, 2.3, 0.2],
  top: [0.5, 2.1, 0.25],
  bottom: [0.27, 1.6, 0.3],
  shoes: [0.14, 1.15, 0.5],
  extra: [0.66, 3.0, 2.6],
  hand: [0.6, 1.95, 0.25, -0.3],
  beard: [0.82, 2.1, 0.3],
  neck: [0.62, 1.6, 0.15],
};
/** Balloons, wands and such reach far above the hand */
const LONG_VIEW: [number, number, number, number] = [0.72, 2.7, 0.25, -0.25];
/** The whole body with horns on top */
const TALL_VIEW: [number, number, number] = [0.86, 4.0, 0.3];
/** Only the eyes and the mouth, for a tiny picture */
const CLOSE_VIEW: [number, number, number] = [0.87, 1.6, 0];

/**
 * Little pictures of the wardrobe: your own character wearing each piece.
 * One small renderer draws them one after another while the panel is open.
 */
export class Thumbs {
  private renderer?: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(30, 1, 0.1, 20);
  private char?: RoomCharacter;
  private queue: Promise<unknown> = Promise.resolve();
  private done = new Map<string, string>();
  private dead = false;

  constructor(private size = 144) {
    this.scene.add(new HemisphereLight("#ffffff", "#e6c9ee", 2.2));
    const key = new DirectionalLight("#fff1e2", 1.9);
    key.position.set(-2, 4, 5);
    this.scene.add(key);
  }

  /** The outfit seen from where this part shows best; `whole` steps back to the full body, `close` goes right up to the eyes */
  get(outfit: Outfit, part: keyof Outfit, whole: boolean | "close" = false): Promise<string | undefined> {
    if (part === "extra" && outfit.extra === "genesis_wings") whole = true;
    const id = `${part}|${whole}|${outfitKey(outfit)}`;
    const hit = this.done.get(id);
    if (hit) return Promise.resolve(hit);
    const job = this.queue.then(async () => {
      // outside the room nothing else has loaded the model yet
      await loadChibi();
      if (this.dead) return;
      try {
        this.renderer ??= new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      } catch {
        return;
      }
      const r = this.renderer;
      r.setSize(this.size, this.size, false);
      r.outputColorSpace = SRGBColorSpace;
      if (this.char) this.char.setOutfit(outfit);
      else this.scene.add((this.char = makeCharacter(outfit)).root);
      const c = this.char;
      if (!c.ready) return; // the simple character has no such parts
      await c.ready;
      if (this.dead) return;
      for (let i = 0; i < 12; i++) c.update(0.1, "idle", 0);
      const far = part === "hand" && LONG.includes(outfit.hand as string);
      const [y, d, yaw, x = 0] = (whole === "close" ? CLOSE_VIEW : whole ? undefined : far ? LONG_VIEW : VIEWS[part]) ?? (["samurai", "viking"].includes(outfit.hat) ? TALL_VIEW : [0.72, 3.4, 0.3]);
      c.root.rotation.y = part === "extra" && outfit.extra === "genesis_wings" ? Math.PI : yaw;
      this.camera.position.set(x, y + 0.06, part === "extra" && outfit.extra === "genesis_wings" ? 4.75 : d);
      this.camera.lookAt(x, y, 0);
      r.render(this.scene, this.camera);
      const url = r.domElement.toDataURL("image/webp", 0.9);
      this.done.set(id, url);
      await new Promise((ok) => setTimeout(ok, 0)); // let the page breathe
      return url;
    });
    this.queue = job.catch(() => void 0);
    return job.catch(() => undefined);
  }

  dispose() {
    this.dead = true;
    this.char?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
  }
}
