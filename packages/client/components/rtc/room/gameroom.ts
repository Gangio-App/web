import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  SphereGeometry,
} from "three";

import type { RoomBuild } from "./rooms";

/**
 * The Gangio Game Room (unlocked via the Lounge door for Level 1+ boosted servers).
 * Features three interactive game stations:
 *  - Chess table (left)
 *  - 4-player Turkish Okey table (center-back)
 *  - Table Tennis / Ping-Pong table (right, with live 3D ball & paddles)
 * Plus a return door to walk back out to the Lounge.
 */
export function gameRoom(): RoomBuild {
  const group = new Group();
  const trash: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const mat = (color: string, roughness = 0.7, metalness = 0, emissive?: string, emissiveIntensity = 0) =>
    track(
      new MeshStandardMaterial({
        color,
        roughness,
        metalness,
        ...(emissive ? { emissive, emissiveIntensity } : {}),
      }),
    );

  // Lighting
  const hemi = new HemisphereLight("#f2eaff", "#3a2554", 1.55);
  const key = new DirectionalLight("#fff0dd", 1.55);
  key.position.set(3, 9, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
  key.shadow.bias = -0.0004;
  group.add(hemi, key);

  const neonL = new PointLight("#7c5cff", 4, 8, 1.5);
  neonL.position.set(-4.2, 2.2, -1.5);
  const neonR = new PointLight("#3fa7f5", 4, 8, 1.5);
  neonR.position.set(4.2, 2.2, -1.5);
  const warmC = new PointLight("#ffd27a", 3.5, 9, 1.4);
  warmC.position.set(0, 2.7, -1.5);
  group.add(neonL, neonR, warmC);

  // Floor (checkered wood + dark arcade rug)
  const floorTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#2b223d";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#322747" : "#281f39";
        ctx.fillRect(x * 64, y * 64, 64, 64);
      }
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.repeat.set(4, 3);
    return track(t);
  })();

  const floor = new Mesh(
    track(new PlaneGeometry(13.6, 10.6)),
    track(new MeshStandardMaterial({ map: floorTex, roughness: 0.78 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Center velvet rug under Okey table
  const rug = new Mesh(track(new BoxGeometry(4.2, 0.02, 3.6)), mat("#4c1d3d", 0.92));
  rug.position.set(0, 0.01, -1.8);
  rug.receiveShadow = true;
  group.add(rug);

  // Walls
  const wallMat = mat("#211933", 0.85);
  const trimMat = mat("#7c5cff", 0.3, 0.1, "#7c5cff", 0.65);
  const walls: NonNullable<RoomBuild["walls"]> = [];
  const addWall = (w: number, h: number, d: number, x: number, y: number, z: number, kind: "wall" | "ceil", normal: [number, number, number]) => {
    const m = new Mesh(track(new BoxGeometry(w, h, d)), wallMat);
    m.position.set(x, y, z);
    m.userData.centre = m.position.clone();
    group.add(m);
    walls.push({ mesh: m, kind, normal });
  };
  addWall(13.6, 3.2, 0.25, 0, 1.6, -5.3, "wall", [0, 0, 1]);
  addWall(13.6, 3.2, 0.25, 0, 1.6, 5.3, "wall", [0, 0, -1]);
  addWall(0.25, 3.2, 10.6, -6.8, 1.6, 0, "wall", [1, 0, 0]);
  addWall(0.25, 3.2, 10.6, 6.8, 1.6, 0, "wall", [-1, 0, 0]);

  // Neon wall strip
  const strip = new Mesh(track(new BoxGeometry(13.2, 0.08, 0.06)), trimMat);
  strip.position.set(0, 2.35, -5.15);
  group.add(strip);

  // Return Door to Lounge (front-left)
  const doorGroup = new Group();
  doorGroup.position.set(-4.6, 0, 4.95);
  const frame = new Mesh(track(new BoxGeometry(1.18, 2.1, 0.18)), mat("#4b2e26", 0.65));
  frame.position.y = 1.05;
  const leaf = new Mesh(track(new BoxGeometry(0.96, 1.95, 0.12)), mat("#6b3f31", 0.55));
  leaf.position.y = 0.98;
  const knob = new Mesh(track(new SphereGeometry(0.06, 12, 12)), mat("#ffd23f", 0.25, 0.85));
  knob.position.set(0.32, 0.95, -0.09);
  const signTex = (() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#191228";
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = "#7c5cff";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LOUNGE", 128, 33);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return track(t);
  })();
  const doorSign = new Mesh(
    track(new PlaneGeometry(0.9, 0.24)),
    track(new MeshBasicMaterial({ map: signTex, side: DoubleSide })),
  );
  doorSign.position.set(0, 2.28, -0.1);
  doorSign.rotation.y = Math.PI;
  doorGroup.add(frame, leaf, knob, doorSign);
  group.add(doorGroup);

  const obstacles: RoomBuild["obstacles"] = [];
  const seats: RoomBuild["seats"] = [];

  // 1. CHESS TABLE (left: x = -3.8, z = -1.6)
  const chessPos = { x: -3.8, z: -1.6 };
  {
    const g = new Group();
    g.position.set(chessPos.x, 0, chessPos.z);
    const leg = new Mesh(track(new CylinderGeometry(0.12, 0.18, 0.66, 16)), mat("#3b2318", 0.6));
    leg.position.y = 0.33;
    leg.castShadow = true;
    const top = new Mesh(track(new BoxGeometry(1.15, 0.08, 1.15)), mat("#5a3423", 0.5));
    top.position.y = 0.69;
    top.castShadow = true;
    top.receiveShadow = true;
    const board = new Mesh(track(new BoxGeometry(0.84, 0.03, 0.84)), mat("#f4e8d4", 0.45));
    board.position.y = 0.745;
    const darkSq = mat("#3b2c4a", 0.5);
    const sqGeo = track(new BoxGeometry(0.095, 0.01, 0.095));
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 1) {
          const sq = new Mesh(sqGeo, darkSq);
          sq.position.set((c - 3.5) * 0.095, 0.762, (r - 3.5) * 0.095);
          g.add(sq);
        }
      }
    }
    // Decorative chess pieces
    const wMat = mat("#fff7eb", 0.35);
    const bMat = mat("#231c2e", 0.35);
    const pGeo = track(new CylinderGeometry(0.02, 0.028, 0.09, 10));
    for (const [px, pz, m] of [
      [-0.14, -0.24, bMat], [0.05, -0.24, bMat], [0.24, -0.14, bMat],
      [-0.14, 0.24, wMat], [0.05, 0.14, wMat], [0.24, 0.24, wMat],
    ] as const) {
      const p = new Mesh(pGeo, m);
      p.position.set(px, 0.81, pz);
      g.add(p);
    }
    g.add(leg, top, board);
    group.add(g);
    obstacles.push({ x: chessPos.x, z: chessPos.z, r: 0.78 });

    // Two stools
    const stoolMat = mat("#6b46c1", 0.7);
    for (const [id, dz, yaw] of [["chess_s", 1.05, Math.PI], ["chess_n", -1.05, 0]] as const) {
      const st = new Mesh(track(new CylinderGeometry(0.24, 0.22, 0.34, 16)), stoolMat);
      st.position.set(chessPos.x, 0.17, chessPos.z + dz);
      st.castShadow = true;
      group.add(st);
      seats.push({ id, x: chessPos.x, z: chessPos.z + dz, y: 0.34, yaw });
      obstacles.push({ x: chessPos.x, z: chessPos.z + dz, r: 0.26 });
    }
  }

  // 2. OKEY TABLE (center-back: x = 0, z = -1.8)
  const okeyPos = { x: 0, z: -1.8 };
  {
    const g = new Group();
    g.position.set(okeyPos.x, 0, okeyPos.z);
    const leg = new Mesh(track(new CylinderGeometry(0.16, 0.24, 0.66, 16)), mat("#4a291a", 0.65));
    leg.position.y = 0.33;
    const rim = new Mesh(track(new BoxGeometry(1.56, 0.09, 1.56)), mat("#6e3d24", 0.5));
    rim.position.y = 0.69;
    rim.castShadow = true;
    const felt = new Mesh(track(new BoxGeometry(1.36, 0.02, 1.36)), mat("#176b48", 0.88));
    felt.position.y = 0.74;
    // 4 wooden tile racks (istaka)
    const rackGeo = track(new BoxGeometry(0.76, 0.045, 0.09));
    const rackMat = mat("#c68b59", 0.5);
    for (const [rx, rz, ry] of [
      [0, 0.56, 0], [0, -0.56, 0], [0.56, 0, Math.PI / 2], [-0.56, 0, Math.PI / 2],
    ]) {
      const r = new Mesh(rackGeo, rackMat);
      r.position.set(rx, 0.77, rz);
      r.rotation.y = ry;
      g.add(r);
    }
    // Center tile stacks
    const stackGeo = track(new BoxGeometry(0.06, 0.07, 0.04));
    const tileMat = mat("#fbf5e6", 0.3);
    for (let i = 0; i < 4; i++) {
      const st = new Mesh(stackGeo, tileMat);
      st.position.set((i - 1.5) * 0.09, 0.785, 0);
      g.add(st);
    }
    g.add(leg, rim, felt);
    group.add(g);
    obstacles.push({ x: okeyPos.x, z: okeyPos.z, r: 0.96 });

    const chairMat = mat("#e05688", 0.72);
    for (const [id, dx, dz, yaw] of [
      ["okey_s", 0, 1.25, Math.PI],
      ["okey_n", 0, -1.25, 0],
      ["okey_e", 1.25, 0, -Math.PI / 2],
      ["okey_w", -1.25, 0, Math.PI / 2],
    ] as const) {
      const ch = new Mesh(track(new CylinderGeometry(0.24, 0.22, 0.34, 16)), chairMat);
      ch.position.set(okeyPos.x + dx, 0.17, okeyPos.z + dz);
      ch.castShadow = true;
      group.add(ch);
      seats.push({ id, x: okeyPos.x + dx, z: okeyPos.z + dz, y: 0.34, yaw });
      obstacles.push({ x: okeyPos.x + dx, z: okeyPos.z + dz, r: 0.26 });
    }
  }

  // 3. TABLE TENNIS / PING-PONG TABLE (right: x = 3.9, z = -1.3)
  const ppPos = { x: 3.9, z: -1.3 };
  let ppBall!: Mesh;
  let padN!: Mesh;
  let padS!: Mesh;
  {
    const g = new Group();
    g.position.set(ppPos.x, 0, ppPos.z);
    const legMat = mat("#23273a", 0.5, 0.4);
    const legGeo = track(new CylinderGeometry(0.035, 0.035, 0.72, 10));
    for (const [lx, lz] of [[-0.6, -0.95], [0.6, -0.95], [-0.6, 0.95], [0.6, 0.95]]) {
      const l = new Mesh(legGeo, legMat);
      l.position.set(lx, 0.36, lz);
      g.add(l);
    }
    const top = new Mesh(track(new BoxGeometry(1.48, 0.06, 2.48)), mat("#1a5eb8", 0.42));
    top.position.y = 0.74;
    top.castShadow = true;
    top.receiveShadow = true;
    const lineMat = mat("#ffffff", 0.5);
    const midLine = new Mesh(track(new BoxGeometry(0.02, 0.005, 2.44)), lineMat);
    midLine.position.y = 0.773;
    const net = new Mesh(track(new BoxGeometry(1.56, 0.14, 0.02)), mat("#e9eef8", 0.8));
    net.position.y = 0.84;
    ppBall = new Mesh(track(new SphereGeometry(0.032, 12, 12)), mat("#ff9a2e", 0.25, 0, "#ff9a2e", 0.25));
    ppBall.position.set(0, 0.92, 0);
    const padGeo = track(new CylinderGeometry(0.11, 0.11, 0.02, 16));
    padN = new Mesh(padGeo, mat("#e5484d", 0.5));
    padN.rotation.x = Math.PI / 2;
    padN.position.set(0, 0.88, -1.16);
    padS = new Mesh(padGeo, mat("#222430", 0.5));
    padS.rotation.x = Math.PI / 2;
    padS.position.set(0, 0.88, 1.16);
    g.add(top, midLine, net, ppBall, padN, padS);
    group.add(g);
    obstacles.push({ x: ppPos.x, z: ppPos.z, r: 1.25 });
  }

  // Ambient ping-pong rally animation (or active play override)
  let ppActive = false;
  let ppState = { bx: 0, bz: 0, by: 0.92, pxN: 0, pxS: 0 };

  return {
    group,
    bounds: { minX: -6.2, maxX: 6.2, minZ: -4.7, maxZ: 4.7 },
    obstacles,
    seats,
    spawn: { x: -3.2, z: 3.6 },
    background: new Color("#191228"),
    walls,
    brightness: 1,
    door: { x: -4.6, z: 4.35, to: "lounge" },
    stations: {
      chess: { x: chessPos.x, z: chessPos.z, r: 1.75 },
      okey: { x: okeyPos.x, z: okeyPos.z, r: 1.95 },
      pingpong: { x: ppPos.x, z: ppPos.z, r: 2.15 },
    },
    setPingPong(active: boolean, bx: number, by: number, bz: number, pxN: number, pxS: number) {
      ppActive = active;
      ppState = { bx, by, bz, pxN, pxS };
    },
    update(_dt, time) {
      if (ppActive) {
        ppBall.position.set(ppState.bx, ppState.by, ppState.bz);
        padN.position.x = ppState.pxN;
        padS.position.x = ppState.pxS;
      } else {
        // Gentle idle rally preview on the table
        const u = (time * 1.4) % 2;
        const t = u < 1 ? u : 2 - u;
        const x = Math.sin(time * 1.9) * 0.42;
        const z = -1.02 + t * 2.04;
        const arc = Math.abs(Math.sin(t * Math.PI)) * 0.24;
        ppBall.position.set(x, 0.81 + arc, z);
        padN.position.x = Math.sin(time * 1.9 - 0.5) * 0.35;
        padS.position.x = Math.sin(time * 1.9 + 0.5) * 0.35;
      }
    },
    dispose() {
      trash.forEach((d) => d.dispose());
    },
  };
}
