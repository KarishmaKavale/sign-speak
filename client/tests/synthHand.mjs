// Synthetic hand generator shared by the unit tests and the accuracy benchmark.
// Produces MediaPipe-shaped landmarks (image + world) for a given finger pattern,
// with optional per-pose variation (bend / thumb / rotation) and per-frame noise.

const SEG = {
  i: [0.045, 0.025, 0.02],
  m: [0.05, 0.028, 0.02],
  r: [0.045, 0.026, 0.02],
  p: [0.035, 0.02, 0.018],
};
const MCP = { i: [-0.027, -0.09], m: [-0.005, -0.092], r: [0.016, -0.088], p: [0.036, -0.078] };
export const BEND = {
  E: [0, 0, 0],
  H: [35, 50, 35], // curved claw
  C: [85, 95, 70], // curled into palm
};
const rad = (d) => (d * Math.PI) / 180;

export const THUMB = {
  O: [[-0.025, -0.015, 0], [-0.045, -0.03, 0], [-0.075, -0.05, 0], [-0.1, -0.065, 0]],
  N: [[-0.025, -0.015, 0], [-0.04, -0.04, 0], [-0.042, -0.065, 0], [-0.04, -0.085, 0]],
  A: [[-0.025, -0.015, 0], [-0.03, -0.04, 0.01], [-0.005, -0.045, 0.02], [0.012, -0.06, 0.02]],
};

// Small seeded PRNG so benchmark runs are repeatable.
export const rng = (seed) => {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.gauss = () => {
    const u = Math.max(next(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  return next;
};

// spec: { fingers:"EECC", thumb:"N"|"A"|"O", touch:"i"|"m"|"r"|"p", vTight, vWide,
//         bendJitter: degrees, thumbMix: 0..1 toward a random other thumb pose, rand }
export const buildHand = ({ fingers, thumb = "N", touch = null, vTight = false, vWide = false, bendJitter = 0, thumbMix = 0, rand = null }) => {
  const P = new Array(21).fill(null);
  P[0] = [0, 0, 0];
  const keys = ["i", "m", "r", "p"];
  keys.forEach((k, idx) => {
    const base = 5 + idx * 4;
    let [x, y] = MCP[k];
    let z = 0;
    if (vTight && k === "m") x = MCP.i[0] + 0.004;
    P[base] = [x, y, z];
    const bend = BEND[fingers[idx]];
    let phi = 0;
    const dx = vWide && fingers[idx] === "E" ? (k === "i" ? -0.008 : k === "m" ? 0.008 : 0) : 0;
    for (let s = 0; s < 3; s++) {
      const jit = rand && bendJitter ? rand.range(-bendJitter, bendJitter) : 0;
      phi += rad(Math.max(0, bend[s] + (bend[s] === 0 ? Math.abs(jit) * 0.3 : jit)));
      x += dx;
      y += -Math.cos(phi) * SEG[k][s];
      z += Math.sin(phi) * SEG[k][s];
      P[base + 1 + s] = [x, y, z];
    }
  });
  let th = THUMB[thumb];
  if (thumbMix && rand) {
    const others = Object.keys(THUMB).filter((t) => t !== thumb);
    const o = THUMB[others[Math.floor(rand() * others.length)]];
    th = th.map((p, i) => p.map((v, j) => v + (o[i][j] - v) * thumbMix));
  }
  P[1] = th[0];
  P[2] = th[1];
  P[3] = th[2];
  P[4] = th[3];
  if (touch) {
    const tip = { i: 8, m: 12, r: 16, p: 20 }[touch];
    P[4] = [P[tip][0] + 0.004, P[tip][1] + 0.004, P[tip][2]];
    P[3] = [(P[2][0] + P[4][0]) / 2, (P[2][1] + P[4][1]) / 2, (P[2][2] + P[4][2]) / 2];
  }
  return P;
};

// Rotate to an orientation (+ optional extra in-plane rotation) and project to image space
export const place = (P, orient, extraRot = 0) => {
  const c = Math.cos(extraRot);
  const s = Math.sin(extraRot);
  const rot = P.map(([x0, y0, z0]) => {
    let x = x0, y = y0, z = z0;
    switch (orient) {
      case "d": [x, y, z] = [-x0, -y0, z0]; break;
      case "s": [x, y, z] = [-y0, x0, z0]; break; // fingers point right
      case "t": [x, y, z] = [x0, z0, y0]; break; // fingers point at the camera
      default: break;
    }
    return [x * c - y * s, x * s + y * c, z];
  });
  return rot;
};

// Landmarks for one video frame = clean pose + per-frame sensor noise
export const frameFromPose = (rot, { noiseW = 0, noiseI = 0, rand = null } = {}) => {
  const n = (sigma) => (rand && sigma ? rand.gauss() * sigma : 0);
  const world = rot.map(([x, y, z]) => ({ x: x + n(noiseW), y: y + n(noiseW), z: z + n(noiseW * 1.6) }));
  const image = rot.map(([x, y, z]) => ({ x: 0.5 + x * 3 + n(noiseI), y: 0.5 + y * 3 + n(noiseI), z: z * 3 + n(noiseI) }));
  return { world, image };
};

// Fake GestureRecognizer result for the engine
export const asResults = ({ image, world }, hand = "Right") => ({
  landmarks: [image],
  worldLandmarks: [world],
  handednesses: [[{ categoryName: hand, score: 0.99 }]],
  gestures: [[]],
});
