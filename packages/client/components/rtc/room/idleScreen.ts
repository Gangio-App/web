import { CanvasTexture, SRGBColorSpace } from "three";

/** What the TV shows with nothing on: it's having a nap */
export function idleScreen(ratio: number) {
  const h = 512;
  const w = Math.round(h * ratio);
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#3a2a86");
  sky.addColorStop(1, "#8a68e8");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // stars, always in the same places
  c.fillStyle = "#fff3c4";
  for (let i = 0; i < 26; i++) {
    const x = ((i * 0.618034) % 1) * w;
    const y = ((i * 0.7548777 + 0.11) % 1) * h * 0.62;
    c.globalAlpha = 0.45 + (i % 3) * 0.22;
    star(c, x, y, i % 5 === 0 ? 11 : 5);
  }
  c.globalAlpha = 1;

  // clouds along the bottom
  for (const [colour, base, size] of [["#a98cf5", 0.86, 0.17], ["#d9ccff", 1.0, 0.18]] as const) {
    c.fillStyle = colour;
    for (let i = 0; i <= 9; i++) {
      c.beginPath();
      c.arc((i / 9) * w, h * base, h * (size + 0.045 * Math.sin(i * 2.3 + base * 9)), 0, Math.PI * 2);
      c.fill();
    }
  }

  // the face
  const x = w / 2;
  const y = h * 0.47;
  c.lineCap = "round";
  c.lineWidth = 13;
  c.strokeStyle = "#fff4fb";
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(x + s * 92, y - 14, 36, Math.PI * 0.12, Math.PI * 0.88);
    c.stroke();
    c.fillStyle = "rgba(255,142,196,.75)";
    c.beginPath();
    c.ellipse(x + s * 146, y + 48, 31, 18, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.lineWidth = 11;
  c.beginPath();
  c.arc(x - 15, y + 44, 15, 0, Math.PI);
  c.stroke();
  c.beginPath();
  c.arc(x + 15, y + 44, 15, 0, Math.PI);
  c.stroke();

  c.strokeStyle = "#ffe07a";
  c.lineJoin = "round";
  for (const [dx, dy, s] of [[196, -96, 25], [246, -146, 36], [310, -190, 50]]) {
    c.lineWidth = s * 0.3;
    c.beginPath();
    c.moveTo(x + dx, y + dy);
    c.lineTo(x + dx + s, y + dy);
    c.lineTo(x + dx, y + dy + s);
    c.lineTo(x + dx + s, y + dy + s);
    c.stroke();
  }
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const k = i % 2 ? r * 0.5 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fill();
}
