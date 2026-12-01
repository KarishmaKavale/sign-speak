// Turns 21 MediaPipe hand landmarks into a small, rotation-tolerant feature set
// that the rule engine can reason about.
//
//  - Finger bend / thumb position / fingertip touches use WORLD landmarks
//    (metric 3-D, so they don't change when the hand is rotated or moves
//    closer to the camera).
//  - Hand direction (up / down / sideways / toward camera) uses IMAGE
//    landmarks, because that is what the user actually sees on screen.

const FINGERS = [
  { key: "i", mcp: 5, pip: 6, dip: 7, tip: 8 },
  { key: "m", mcp: 9, pip: 10, dip: 11, tip: 12 },
  { key: "r", mcp: 13, pip: 14, dip: 15, tip: 16 },
  { key: "p", mcp: 17, pip: 18, dip: 19, tip: 20 },
];

// Thresholds (tuned for MediaPipe hand landmarker output)
export const T = {
  extended: 0.88, // straightness ratio above this  -> E (extended)
  hooked: 0.55, //   between hooked and extended    -> H (hooked / curved)
  thumbOut: 0.55, // thumb tip distance from index knuckle / palm size
  thumbAcross: 0.5, // thumb tip distance from ring knuckle / palm size (an alongside thumb sits ≈0.6, an across thumb ≈0.4)
  touch: 0.38, //    fingertip-to-thumb distance / palm size => "touching"
  touchStrict: 0.28,
  vWide: 0.3,
  vTight: 0.2,
  clawWide: 0.5,
  cupTight: 0.4,
};

// Softness (transition width) of each decision. Instead of a hard cut-off, every
// measurement becomes a probability that rises smoothly across its threshold, so a
// pose that is only *almost* there still scores well and noise can't flip it.
const SF = {
  finger: 0.045, // straightness-ratio units
  thumbAcross: 0.07, // palm-size units
  thumbOut: 0.09,
  thumbStraight: 0.06,
  angle: 8, // degrees, around the 45° boundary between up / sideways / down
  facing: 0.08, // foreshortening ratio for "pointing at the camera"
  touch: 0.06, // palm-size units
  v: 0.04,
  spread: 0.05,
};
export const SOFT = SF;

export const sig = (x) => 1 / (1 + Math.exp(-x));

const d3 = (a, b) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z || 0) - (b.z || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Direction of an on-screen vector: "u" (up), "d" (down) or "s" (sideways)
export const dirOf = (dx, dy) => {
  const ang = (Math.atan2(-dy, dx) * 180) / Math.PI;
  if (ang >= 45 && ang <= 135) return "u";
  if (ang <= -45 && ang >= -135) return "d";
  return "s";
};

// Soft version of dirOf: probabilities for up / down / sideways that sum to 1
export const dirProbs = (dx, dy) => {
  const ang = (Math.atan2(-dy, dx) * 180) / Math.PI; // -180..180, 90 = up
  const away = (c) => {
    let d = Math.abs(ang - c);
    if (d > 180) d = 360 - d;
    return d;
  };
  const u = sig((45 - away(90)) / SF.angle);
  const d = sig((45 - away(-90)) / SF.angle);
  const s = sig((45 - Math.min(away(0), away(180))) / SF.angle);
  const sum = u + d + s || 1;
  return { u: u / sum, d: d / sum, s: s / sum };
};

export const fingerProbsFromRatio = (r) => {
  const E = sig((r - T.extended) / SF.finger);
  const C = sig((T.hooked - r) / SF.finger);
  return { E, H: Math.max(0, 1 - E - C), C };
};

export const fingerStateFromRatio = (r) =>
  r > T.extended ? "E" : r > T.hooked ? "H" : "C";

export const extractFeatures = (landmarks, worldLandmarks, aspect = 4 / 3) => {
  if (!landmarks || landmarks.length < 21) return null;

  const W = worldLandmarks && worldLandmarks.length >= 21 ? worldLandmarks : landmarks;
  const L = landmarks;

  const palm = d3(W[0], W[9]) || 1e-6;

  // ── fingers 
  const ratios = [];
  const states = [];
  const margins = [];
  const fp = [];
  for (const f of FINGERS) {
    const seg =
      d3(W[f.mcp], W[f.pip]) + d3(W[f.pip], W[f.dip]) + d3(W[f.dip], W[f.tip]);
    const r = d3(W[f.mcp], W[f.tip]) / (seg || 1e-6);
    ratios.push(r);
    fp.push(fingerProbsFromRatio(r));
    const s = fingerStateFromRatio(r);
    states.push(s);
    // how confidently inside its band (0..1) – feeds the confidence score
    if (s === "E") margins.push(clamp01((r - T.extended) / 0.1));
    else if (s === "C") margins.push(clamp01((T.hooked - r) / 0.2));
    else margins.push(clamp01(Math.min(r - T.hooked, T.extended - r) / 0.12));
  }

  // ── thumb 
  const thumbSeg = d3(W[2], W[3]) + d3(W[3], W[4]);
  const thumbStraight = d3(W[2], W[4]) / (thumbSeg || 1e-6);
  const dIdx = d3(W[4], W[5]) / palm;
  const dRing = d3(W[4], W[13]) / palm;
  let thumb = "N"; // N = alongside the index finger
  if (dRing < T.thumbAcross) thumb = "A"; // A = across the palm (checked first)
  else if (thumbStraight > 0.8 && dIdx > T.thumbOut) thumb = "O"; // O = stretched out

  const pA = sig((T.thumbAcross - dRing) / SF.thumbAcross);
  const pOut = sig((thumbStraight - 0.8) / SF.thumbStraight) * sig((dIdx - T.thumbOut) / SF.thumbOut);
  const tp = { A: pA, O: (1 - pA) * pOut, N: (1 - pA) * (1 - pOut) };

  // ── fingertip ↔ thumb-tip touches
  const td = {
    i: d3(W[4], W[8]) / palm,
    m: d3(W[4], W[12]) / palm,
    r: d3(W[4], W[16]) / palm,
    p: d3(W[4], W[20]) / palm,
  };

  // ── spread between fingertips
  const vSpread = d3(W[8], W[12]) / palm;
  const spread =
    (d3(W[8], W[12]) + d3(W[12], W[16]) + d3(W[16], W[20])) / 3 / palm;

  // ── hand direction on screen
  const vx = (L[9].x - L[0].x) * aspect;
  const vy = L[9].y - L[0].y;
  const len2d = Math.hypot(vx, vy);
  const palmWidth2d = Math.hypot((L[5].x - L[17].x) * aspect, L[5].y - L[17].y) || 1e-6;
  let orient = dirOf(vx, vy);
  if (len2d / palmWidth2d < 0.55) orient = "t"; // fingers pointing at the camera
  const pT = sig((0.55 - len2d / palmWidth2d) / SF.facing);
  const dp0 = dirProbs(vx, vy);
  const op = { u: dp0.u * (1 - pT), d: dp0.d * (1 - pT), s: dp0.s * (1 - pT), t: pT };

  // ── thumb direction on screen (for thumbs up / down / sideways)
  const thumbDir = dirOf((L[4].x - L[2].x) * aspect, L[4].y - L[2].y);
  const dp = dirProbs((L[4].x - L[2].x) * aspect, L[4].y - L[2].y);

  // ── size & position (used by motion + two-hand logic)
  const scale = Math.max(len2d, palmWidth2d * 1.1);

  return {
    f: states, // ["E","C","C","C"] for index, middle, ring, pinky
    fp, // per-finger probabilities { E, H, C }
    tp, // thumb probabilities { O, A, N }
    op, // orientation probabilities { u, d, s, t }
    dp, // thumb-direction probabilities { u, d, s }
    ratios,
    margin: margins.reduce((a, b) => a + b, 0) / margins.length,
    thumb,
    thumbStraight,
    td,
    vSpread,
    spread,
    orient,
    thumbDir,
    scale,
    wrist: { x: L[0].x * aspect, y: L[0].y },
    allOpen: states.every((s) => s === "E"),
    allFist: states.every((s) => s === "C"),
    indexOnly: states[0] === "E" && states[1] === "C" && states[2] === "C" && states[3] === "C",
  };
};

// Flattened, wrist-relative, size-normalised vector (used by the custom-gesture
// trainer). 63 numbers + handedness flag.
export const toVector = (landmarks, worldLandmarks) => {
  const W = worldLandmarks && worldLandmarks.length >= 21 ? worldLandmarks : landmarks;
  if (!W || W.length < 21) return null;
  const palm = d3(W[0], W[9]) || 1e-6;
  const out = new Array(63);
  for (let i = 0; i < 21; i++) {
    out[i * 3] = (W[i].x - W[0].x) / palm;
    out[i * 3 + 1] = (W[i].y - W[0].y) / palm;
    out[i * 3 + 2] = ((W[i].z || 0) - (W[0].z || 0)) / palm;
  }
  return out;
};
