/**
 * Profile effects: one-shot animations played over a profile card when it opens.
 * Each effect draws into a canvas that is 1.5 cards wide and reaches 114px above
 * and below the card, with the origin on the card's top-left corner.
 */

const { sin, cos, abs, exp, PI } = Math;
const T = 2 * PI;

export interface EffectEnv {
  /** card size */
  w: number;
  h: number;
  /** avatar centre and radius, in card coordinates */
  ax: number;
  ay: number;
  ar: number;
}

export interface Effect {
  /** seconds until the animation is over */
  duration: number;
  /** fetch what the animation draws with (frames), if anything */
  load?: (url: string) => Promise<unknown>;
  draw: (g: CanvasRenderingContext2D, env: EffectEnv, t: number, assets: unknown) => void;
}

function ease(a: number, b: number, x: number) {
  x = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** the same pseudo-random points every time, so the animation never changes */
function points(seed: number, n: number) {
  const next = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: n }, () => [next(), next(), next(), next()]);
}

function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  const z = g.createRadialGradient(x, y, 0, x, y, r);
  z.addColorStop(0, col);
  z.addColorStop(1, col.slice(0, 7) + "00");
  g.fillStyle = z;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function line(g: CanvasRenderingContext2D, coords: number[], color: string, width = 1) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (let j = 0; j < coords.length; j += 2) g.lineTo(coords[j], coords[j + 1]);
  g.stroke();
}

function star4(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  if (r < 0.05) return;
  glow(g, x, y, r * 2, col);
  g.fillStyle = "#fffbfa";
  g.beginPath();
  for (let j = 0; j < 8; j++) {
    const v = j % 2 ? r * 0.19 : r;
    g.lineTo(x + v * cos((j * PI) / 4), y + v * 1.3 * sin((j * PI) / 4));
  }
  g.fill();
}

/** the 72 frames of a Blender-rendered animation, 24 a second */
const loadFrames = (url: string) =>
  Promise.all(
    Array.from({ length: 72 }, (_, i) => {
      const img = new Image();
      img.src = `${url}/${String(i + 1).padStart(4, "0")}.webp`;
      return img.decode().then(
        () => img,
        () => img,
      );
    }),
  );

function drawFrame(g: CanvasRenderingContext2D, assets: unknown, t: number, x: number, y: number, size: number) {
  const im = (assets as HTMLImageElement[] | undefined)?.[Math.min(71, Math.floor(t * 24))];
  if (im?.complete && im.naturalWidth) g.drawImage(im, x - size / 2, y - size / 2, size, size);
}

/* ---------- Porcelain Bloom: a Blender-rendered flower opens in lightning ---------- */

const bloomCloud = points(7722, 105);

function flowerEffect(cyber: boolean): Effect {
  return {
  duration: 3.7,
  load: loadFrames,
  draw(g, { w, h, ax, ay, ar }, t, assets) {
    if (t >= 3.65) return;
    const frames = assets as HTMLImageElement[];
    const c = w / 2;
    const y = h * 0.42;
    const a = ease(0, 0.52, t) * (1 - ease(2.2, 2.95, t));

    g.save();
    g.beginPath();
    g.roundRect(2, 2, w - 4, h - 4, 22);
    g.clip();
    g.globalAlpha = a * 0.91;
    g.fillStyle = cyber ? "#090520" : "#061126";
    g.fillRect(0, 0, w, h);
    g.globalAlpha = a;
    glow(g, c, y, w * 0.67, cyber ? "#751093" : "#2958a0");

    if (cyber) {
      for (const [b,l,v,q] of bloomCloud.slice(0,54)) {
        const yy = (l*580+165*t)%580-110;
        line(g,[b*w,yy,b*w,yy+40*v],"#59e5ff55",q*1.6);
      }
      for(let j=0;j<16;j++){
        const b=y+94+Math.pow((j/16+t*.31)%1,2.4)*h;
        line(g,[0,b,w,b],"#ff5cee80");
        line(g,[c,y+84,(j-6)*104,h],"#60eeff77");
      }
      g.save();
      g.translate(c,y+27);
      g.scale(w/245,w/245);
      g.shadowColor="#ef22a7";
      g.shadowBlur=10;
      for(const sign of [-1,1]) line(g,[sign*57,-52,sign*68,49],"#fc469c",10);
      line(g,[-90,-28,90,-28],"#66f8ff",4);
      line(g,[-103,-72,-58,-58,58,-58,103,-72],"#ff5db4",10);
      line(g,[-103,-78,-58,-64,58,-64,103,-78],"#ffeafd",2);
      line(g,[0,-56,0,-29],"#f842ba",9);
      g.restore();
    }
    // gold lightning
    if (!cyber) for (let j = 0; j < 12; j++) {
      const ang = (T * j) / 12 + 0.15 * sin(j * 17);
      const p = ease(0.03 + (j % 4) * 0.11, 1.08 + (j % 3) * 0.13, t);
      g.save();
      g.translate(c, y);
      g.rotate(ang);
      const coords = [0, 0];
      for (let k = 1; k <= Math.floor(20 * p); k++) {
        const b = bloomCloud[k + j][1] * 22 - 11;
        coords.push(k * 13, b);
        if (k % 4 === 0) line(g, [13 * k, b, 13 * k + 14, b + 14, 13 * k + 28, b + 15, 13 * k + 35, b + 26], "#ffc967", 0.75);
      }
      g.shadowColor = "#ffad35";
      g.shadowBlur = 8;
      line(g, coords, "#ffdd9b", 1.45);
      star4(g, 258 * p, 0, 3 * sin(p * PI), "#ffedaa");
      g.restore();
    }

    // light rays
    g.globalCompositeOperation = "screen";
    for (let j = 0; j < 8; j++) {
      const b = (T * j) / 8 + t * 0.23;
      g.save();
      g.translate(c, y);
      g.rotate(b);
      const l = g.createLinearGradient(0, 0, 0, -234);
      l.addColorStop(0, "#b8e3ff55");
      l.addColorStop(1, "#00000000");
      g.fillStyle = l;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-14, -239);
      g.lineTo(19, -239);
      g.fill();
      g.restore();
    }
    g.globalCompositeOperation = "source-over";

    // the Blender flower
    const im = frames?.[Math.min(71, Math.floor(t * 24))];
    const size = w * 1.04;
    g.save();
    g.globalAlpha *= 1 - ease(2.48, 2.85, t);
    g.shadowColor = cyber ? "#fc42ef" : "#040b1e";
    g.shadowBlur = 14;
    g.shadowOffsetY = 8;
    if (im?.complete && im.naturalWidth) g.drawImage(im, c - size / 2, y - size / 2, size, size);
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.restore();

    g.globalCompositeOperation = "lighter";
    const shine = exp(-(((t - 1.6) * 6) ** 2));
    glow(g, c, y, 66 * shine + 0.01, cyber ? "#ff3e99" : "#51bdff");
    star4(g, c - 6, y - 9, shine * 15, cyber ? "#ff8fd8" : "#ffe6b7");
    g.restore();

    // a spark flies to the avatar and rings it
    if (t > 2.32 && t < 3.6) {
      g.save();
      g.globalCompositeOperation = "lighter";
      const col = "#ffce77";
      const sx = c - 10;
      const sy = y - 22;
      const ex = ax + 45;
      const ey = ay - 17;
      for (let k = 26; k >= 0; k--) {
        const z = t - k * 0.007;
        const p = ease(2.4, 3.09, z);
        const s = ease(2.32, 2.54, z) * (1 - ease(3.05, 3.37, z)) * (1 - k / 27);
        const X = sx + (ex - sx) * p + 38 * sin(PI * p);
        const Y = sy + (ey - sy) * p - 67 * sin(PI * p);
        g.globalAlpha = s;
        if (k === 0) {
          glow(g, X, Y, 29, col);
          star4(g, X, Y, 12, col);
        } else glow(g, X, Y, 5 * s + 0.1, col);
      }
      const wrap = ease(2.98, 3.58, t);
      g.globalAlpha = sin(PI * wrap);
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.shadowColor = col;
      g.shadowBlur = 10;
      g.beginPath();
      g.arc(ax, ay, ar + 6, -0.35, -0.35 + wrap * T);
      g.stroke();
      g.restore();
    }

    // drifting petals and sparkles
    for (const [b, l, v, q] of bloomCloud) {
      const u = ease(0.14 + v * 0.63, 2.6 + l * 1.03, t);
      const f = sin(PI * u);
      if (f < 0.001) continue;
      const ang = T * b + u * 1.14;
      const rad = 38 + u * (118 + 94 * v);
      const xx = c + cos(ang) * rad;
      const yy = y + sin(ang) * rad + (u - 0.6) * 48;
      g.save();
      g.globalAlpha = f * ease(-33, 0, xx) * (1 - ease(w, w + 33, xx));
      if (q > 0.84) {
        g.translate(xx, yy);
        g.rotate(ang + u * 6);
        g.scale(sin(b * 7 + u * 8), 1);
        const l2 = g.createLinearGradient(-5, -10, 5, 9);
        l2.addColorStop(0, "#ffffff");
        l2.addColorStop(0.6, cyber ? "#ff94da" : "#bbd6ff");
        l2.addColorStop(1, cyber ? "#ff1988" : "#315eb2");
        g.fillStyle = l2;
        g.beginPath();
        g.moveTo(0, 10);
        g.bezierCurveTo(-16, -4, -1, -17, 4, -7);
        g.quadraticCurveTo(8, 0, 0, 10);
        g.fill();
      } else star4(g, xx, yy, (0.75 + q * 3.1) * f, cyber ? "#7fffff" : "#ffd584");
      g.restore();
    }
  },
};

}

/* ---------- Genesis Eclipse: a violet eclipse crosses the card and lands on the avatar ---------- */

const eclipsePts = points(7383, 165).map(([a, z, v, j]) => [a * T, z, v, j]);

const genesisEclipse: Effect = {
  duration: 3.8,
  draw(g, { w, h, ax, ay }, t) {
    const light = (x: number, y: number, r: number, color: string) => {
      const l = g.createRadialGradient(x, y, 0, x, y, r);
      l.addColorStop(0, color);
      l.addColorStop(1, "#7745ff00");
      g.fillStyle = l;
      g.beginPath();
      g.arc(x, y, r, 0, T);
      g.fill();
    };
    const disk = (x: number, y: number, r: number, color: string | CanvasGradient) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, T);
      g.fill();
    };
    const star = (x: number, y: number, r: number) => {
      light(x, y, r * 3, "#f8bcffb0");
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const d = i % 2 ? r * 0.17 : r;
        g.lineTo(x + cos((i * PI) / 4) * d, y + sin((i * PI) / 4) * d * 1.35);
      }
      g.fillStyle = "#fffbec";
      g.fill();
    };
    const arc = (r: number, ry: number, a: number, b: number, width: number, color: string | CanvasGradient) => {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.beginPath();
      g.ellipse(0, 0, r, ry, 0, a, b);
      g.stroke();
    };

    const startY = ay - 38;
    const drop = ease(1.62, 2.83, t);
    const open = ease(0, 0.61, t);
    const fade = 1 - ease(2.38, 2.94, t);
    const a = open * fade;
    const x = w / 2 + (ax - w / 2) * drop;
    const y = startY + 38 * drop - 24 * sin(drop * PI);
    const r = (48 + Math.min(w * 0.104, 40) * (1 - drop)) * (0.38 + 0.62 * open);

    g.save();
    g.beginPath();
    g.roundRect(2, 2, w - 4, h - 4, 22);
    g.clip();
    g.globalAlpha = 0.56 * a;
    g.fillStyle = "#09051c";
    g.fillRect(0, 0, w, Math.max(400, h));
    g.globalAlpha = a;
    light(x, y, 236, "#894cfaaa");
    g.restore();

    for (const [ang, z, v, j] of eclipsePts) {
      const p = ease(0.03 + v * 0.39, 1.08 + v * 0.32, t);
      const burst = ease(1.27, 2.9 + v * 0.52, t);
      const dist = r + 9 + j * 44 + (1 - p) * 170 + burst * (75 + z * 181);
      const b = ang + t * (0.16 + v * 0.36) + p * 0.52;
      const xx = x + dist * cos(b);
      const yy = y + dist * sin(b);
      g.globalAlpha = ease(0, 0.48, t) * (1 - burst) * (0.25 + 0.75 * j) * ease(0, 32, Math.min(xx + 24, w + 24 - xx));
      if (z > 0.9) star(xx, yy, 1.3 + 2 * (1 + sin(t * 5 + ang)));
      else disk(xx, yy, 0.35 + 1.15 * v, z > 0.55 ? "#ffe5ac" : "#dfceff");
    }

    if (a > 0) {
      g.save();
      g.globalAlpha = a;
      g.translate(x, y);
      g.rotate(-0.43 - 0.13 * sin(t * 2));
      g.scale(r / 88, r / 88);
      const ring = g.createLinearGradient(-153, 0, 153, 0);
      ["#9460ff", "#ffe2d7", "#ae80ff", "#fff", "#f9a2ff", "#9570ff", "#ffeded"].forEach((c, i) => ring.addColorStop(i / 6, c));
      arc(154, 35, PI, T, 2, ring);
      arc(166, 39, PI, T, 0.8, ring);
      g.globalCompositeOperation = "lighter";
      light(0, 0, 155, "#8743ff99");
      for (let i = 0; i < 180; i++) {
        const hh = (i * T) / 180;
        g.rotate(T / 180);
        const f = sin(hh * 8 - t * 3) + cos(hh * 19 + t * 4) + sin(hh * 43 - t * 7);
        g.fillStyle = "#ae75ff38";
        g.fillRect(86, -1, 12 + f * 4, 2);
      }
      g.shadowBlur = 23;
      g.shadowColor = "#ad5cff";
      arc(88, 88, 0, T, 8, "#a15aff");
      g.shadowBlur = 0;
      g.globalCompositeOperation = "source-over";
      const moon = g.createRadialGradient(-22, 24, 7, 0, 0, 89);
      moon.addColorStop(0, "#09051b");
      moon.addColorStop(0.79, "#160d31");
      moon.addColorStop(0.97, "#583284");
      moon.addColorStop(1, "#ffc6fa");
      disk(0, 0, 88, moon);
      arc(88, 88, 0, T, 1.7, ring);
      for (let i = 0; i < 3; i++) {
        g.save();
        g.rotate(i * 2.15 + t * 1.7);
        arc(89, 89, 0, 0.7, 1.6, "#ffe8cd");
        g.restore();
      }
      arc(154, 35, 0, PI, 2.6, ring);
      arc(166, 39, 0, PI, 0.8, ring);
      const m = 2.95 - t * 1.73;
      const u = 154 * cos(m);
      const v = 35 * sin(m);
      if (sin(m) > 0 || abs(u) > 84) {
        const orb = g.createRadialGradient(u - 4, v - 5, 0, u, v, 12);
        orb.addColorStop(0, "#fff");
        orb.addColorStop(0.36, "#d7baff");
        orb.addColorStop(0.8, "#6237b2");
        orb.addColorStop(1, "#ffaddf");
        disk(u, v, 11, orb);
      }
      const hr = -3.26 + ease(0.34, 1.94, t) * 3.16;
      const fx = 88 * cos(hr);
      const fy = 88 * sin(hr);
      const flare = exp(-((t - 1.28) ** 2) / 0.048);
      g.globalCompositeOperation = "lighter";
      light(fx, fy, 43 + 40 * flare, "#ffb49a");
      star(fx, fy, 10 + 19 * flare);
      g.save();
      g.translate(fx, fy);
      g.scale(1, 0.04);
      light(0, 0, 67 + 95 * flare, "#ffeac9");
      g.restore();
      g.restore();
    }

    // sparkles settle on the avatar and the frame corners
    g.globalAlpha = 1;
    const spots = [
      [ax + 37, ay - 29],
      [ax, ay + 47],
      [ax - 44, ay + 14],
      [9, 10],
      [w / 2, -29],
      [w - 6, 7],
    ];
    for (let i = 0; i < 6; i++) {
      const f = Math.max(0, 1 - abs(t - 2.65 - i * 0.122) / 0.34);
      if (f) star(spots[i][0], spots[i][1], f * 10);
    }
  },
};

/* ---------- Heartstrings: a bunch of foil heart balloons, tied with a bow ---------- */

function heartShape(g: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, col: string) {
  if (r < 0.1) return;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(r, r);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, 0.95);
  g.bezierCurveTo(-1.5, -0.1, -0.85, -1.15, 0, -0.45);
  g.bezierCurveTo(0.85, -1.15, 1.5, -0.1, 0, 0.95);
  g.fill();
  g.restore();
}

const heartDrift = points(4153, 30);
const HEART_COLOURS = ["#ff6f9f", "#ffb3cb", "#e3274f", "#ffe3ea"];

const heartstrings: Effect = {
  duration: 3.8,
  load: loadFrames,
  draw(g, { w, h, ax, ay, ar }, t, assets) {
    const c = w / 2;
    const y = h * 0.42;
    const a = ease(0, 0.45, t) * (1 - ease(2.55, 3.1, t));
    // the big balloon beats at these moments, and the light with it
    const pulse = [1.38, 1.54, 1.83, 2].reduce((sum, at, i) => sum + (i % 2 ? 0.5 : 1) * exp(-(((t - at) * 13) ** 2)), 0);

    g.save();
    g.beginPath();
    g.roundRect(2, 2, w - 4, h - 4, 22);
    g.clip();
    g.globalAlpha = a * 0.86;
    g.fillStyle = "#2a0817";
    g.fillRect(0, 0, w, h);
    g.globalAlpha = a;
    glow(g, c, y, w * (0.62 + 0.07 * pulse), "#b8305f");
    // little hearts float up behind the balloons
    for (const [b, l, v, q] of heartDrift) {
      const yy = h + 20 - ((l * 1.2 + t * (0.2 + 0.22 * v)) % 1.2) * (h + 60);
      g.globalAlpha = a * (0.25 + 0.5 * q);
      heartShape(g, b * w + 9 * sin(t * 2 + l * 20), yy, 2.5 + 5 * v, 0.4 * sin(t * 1.7 + b * 30), HEART_COLOURS[Math.floor(q * 4)]);
    }
    g.restore();

    drawFrame(g, assets, t, c, y, w * 1.16);

    // hearts left over from the pops fly to the avatar and ring it for one last beat
    if (t > 2.45) {
      const last = 1 + 0.22 * exp(-(((t - 3.32) * 11) ** 2));
      for (let i = 0; i < 12; i++) {
        const p = ease(2.45 + i * 0.018, 3.12 + i * 0.012, t);
        const ang = (T * i) / 12 + (1 - p) * 1.5 + 0.35 * t;
        const from = (T * i) / 12;
        const X0 = c + cos(from) * w * 0.42;
        const Y0 = y + sin(from) * w * 0.4;
        const R = (ar + 9) * last;
        const X = X0 + (ax + cos(ang) * R - X0) * p;
        const Y = Y0 + (ay + sin(ang) * R - Y0) * p - 34 * sin(PI * p);
        g.globalAlpha = ease(2.45, 2.65, t) * (1 - ease(3.42, 3.76, t));
        heartShape(g, X, Y, (3.2 + (i % 3)) * last, ang + PI / 2, HEART_COLOURS[i % 4]);
      }
      g.globalAlpha = 1;
    }
  },
};

/* ---------- Ravenna: crows break out of a pale moon ---------- */

const ashFall = points(911, 70);

const ravenna: Effect = {
  duration: 3.6,
  load: loadFrames,
  draw(g, { w, h }, t, assets) {
    const a = ease(0, 0.4, t) * (1 - ease(2.5, 3.3, t));
    g.save();
    g.beginPath();
    g.roundRect(2, 2, w - 4, h - 4, 22);
    g.clip();
    g.globalAlpha = a * 0.88;
    g.fillStyle = "#08080a";
    g.fillRect(0, 0, w, h);
    g.globalAlpha = a;
    glow(g, w / 2, h * 0.42, w * 0.75, "#55565c");
    // ash on the wind, streaked along the way it blows
    for (const [b, l, v, q] of ashFall) {
      const speed = 0.35 + 0.75 * v;
      const x = ((b + t * speed * 0.55) % 1.15) * w - 14;
      const yy = ((l + t * speed * 0.3) % 1.1) * h - 10;
      g.globalAlpha = a * (0.15 + 0.5 * q);
      line(g, [x, yy, x - 11 * speed, yy - 5 * speed], "#d8d8dc", 0.5 + 1.1 * q);
    }
    g.restore();
    drawFrame(g, assets, t, w / 2, h * 0.42, w * 1.32);
  },
};

export const EFFECTS: Record<string, Effect> = {
  heartstrings,
  ravenna,
  "porcelain-bloom": flowerEffect(false),
  "cyber-sakura": flowerEffect(true),
  "genesis-eclipse": genesisEclipse,
};
