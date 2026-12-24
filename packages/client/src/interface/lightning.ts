type Point = [x: number, y: number];
export type Bolt = { points: Point[]; width: number }[];

/** A jagged line between two points: split it in half over and over, pushing the middle aside */
function jag(a: Point, b: Point, sway: number): Point[] {
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 9) return [a, b];
  const mid: Point = [(a[0] + b[0]) / 2 + (Math.random() - 0.5) * sway, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * sway * 0.4];
  return [...jag(a, mid, sway * 0.54), ...jag(mid, b, sway * 0.54).slice(1)];
}

/** One strike from the top edge to the ground, with a few arms branching off */
export function boltPaths(fromX: number, toX: number, ground: number): Bolt {
  const main = jag([fromX, -10], [toX, ground], ground * 0.42);
  const bolt: Bolt = [{ points: main, width: 3.2 }];
  const arms = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < arms; i++) {
    const at = main[Math.floor(main.length * (0.15 + Math.random() * 0.55))];
    const side = Math.random() < 0.5 ? -1 : 1;
    const reach = ground * (0.16 + Math.random() * 0.26);
    const arm = jag(at, [at[0] + side * reach * (0.5 + Math.random() * 0.6), at[1] + reach], reach * 0.45);
    bolt.push({ points: arm, width: 1.5 });
    if (Math.random() < 0.6) {
      const twig = arm[Math.floor(arm.length * 0.5)];
      bolt.push({ points: jag(twig, [twig[0] + side * reach * 0.5, twig[1] + reach * 0.35], reach * 0.25), width: 0.9 });
    }
  }
  return bolt;
}

/** `shown` is how far it has shot down, `power` how bright it burns; `rgb` is the light around the white core */
export function drawBolt(pen: CanvasRenderingContext2D, bolt: Bolt, shown: number, power: number, rgb: string) {
  pen.lineJoin = pen.lineCap = "round";
  for (const { points, width } of bolt) {
    const n = Math.max(2, Math.ceil(points.length * shown));
    const line = new Path2D();
    points.slice(0, n).forEach(([x, y], i) => (i ? line.lineTo(x, y) : line.moveTo(x, y)));
    for (const [grow, alpha] of [[9, 0.12], [5, 0.22], [2.4, 0.6]] as const) {
      pen.strokeStyle = `rgba(${rgb}, ${alpha * power})`;
      pen.lineWidth = width * grow;
      pen.stroke(line);
    }
    pen.strokeStyle = `rgba(255, 255, 255, ${Math.min(1, power * 1.1)})`;
    pen.lineWidth = width;
    pen.stroke(line);
  }
}
