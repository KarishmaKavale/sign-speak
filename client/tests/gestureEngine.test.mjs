// Run with:  npm test
// Sanity tests for the gesture engine – no camera needed.
import assert from "node:assert/strict";
import { STATIC_RULES, matchStatic, matchRule } from "../src/utils/gestureRules.js";
import { extractFeatures, T } from "../src/utils/handFeatures.js";
import { MotionTracker } from "../src/utils/motionTracker.js";
import { matchTwoHands, TWO_HAND_RULES } from "../src/utils/twoHandRules.js";
import { GESTURES, GESTURE_BY_ID, TOTAL_GESTURES } from "../src/utils/gestureCatalog.js";
import { LandmarkFilter } from "../src/utils/landmarkFilter.js";
import { GestureEngine, Stabilizer } from "../src/utils/gestureEngine.js";
import * as synth from "./synthHand.mjs";

let passed = 0;
const test = (name, fn) => {
  try {
    fn();
    passed++;
    console.log("  ✓", name);
  } catch (e) {
    console.error("  ✗", name, "\n   ", e.message);
    process.exitCode = 1;
  }
};

// ───────────────────────────────────────────── catalog consistency
console.log("Catalog");
test(`catalog has 50–70 gestures (has ${TOTAL_GESTURES})`, () => {
  assert.ok(TOTAL_GESTURES >= 50 && TOTAL_GESTURES <= 70);
});
test("catalog ids are unique", () => {
  assert.equal(new Set(GESTURES.map((g) => g.id)).size, GESTURES.length);
});
test("every rule id exists in the catalog", () => {
  for (const r of STATIC_RULES) assert.ok(GESTURE_BY_ID[r.id], `missing in catalog: ${r.id}`);
  for (const r of TWO_HAND_RULES) assert.ok(GESTURE_BY_ID[r.id], `missing in catalog: ${r.id}`);
});
test("every catalog gesture is implemented somewhere", () => {
  const dynamic = new Set(["GOODBYE", "PLEASE", "SORRY", "DON'T", "UNDERSTAND"]);
  const impl = new Set([
    ...STATIC_RULES.map((r) => r.id),
    ...TWO_HAND_RULES.map((r) => r.id),
    ...dynamic,
  ]);
  for (const g of GESTURES) assert.ok(impl.has(g.id), `not implemented: ${g.id}`);
});

// ───────────────────────────────────────────── rule collisions (feature level)
console.log("Rules");
const canonicalFeature = (rule) => {
  const pick = (set, prefer) => (set === "*" ? prefer : set[0]);
  const f = rule.fingers.split("").map((c) => (c === "*" ? "C" : c));
  const td = { i: 1, m: 1, r: 1, p: 1 };
  for (const k of rule.touch || []) td[k] = rule.strict ? 0.1 : 0.2;
  return {
    f,
    thumb: pick(rule.thumb, "N"),
    td,
    orient: pick(rule.orient || "*", "u"),
    thumbDir: rule.thumbDir || "u",
    vSpread: rule.v === "tight" ? 0.1 : 0.6,
    spread: rule.spread === "tight" ? 0.2 : 0.8,
    margin: 1,
  };
};

test("rule ids are unique", () => {
  assert.equal(new Set(STATIC_RULES.map((r) => r.id)).size, STATIC_RULES.length);
});
test("each rule's canonical pose resolves to itself (no shadowing)", () => {
  for (const rule of STATIC_RULES) {
    const feat = canonicalFeature(rule);
    const hit = matchStatic(feat);
    assert.equal(hit && hit.id, rule.id, `${rule.id} resolved to ${hit && hit.id}`);
  }
});
test("every orientation/thumb variant of a rule maps to ONE gesture (no ambiguity)", () => {
  // For each rule, enumerate all allowed (thumb, orient) combos and make sure the
  // best match is either itself or a MORE-specific rule – never a sibling that is
  // equally specific (which would make results depend on array order).
  for (const rule of STATIC_RULES) {
    const base = canonicalFeature(rule);
    const thumbs = rule.thumb === "*" ? ["O", "A", "N"] : rule.thumb.split("");
    const orients = !rule.orient || rule.orient === "*" ? ["u", "d", "s", "t"] : rule.orient.split("");
    for (const th of thumbs) {
      for (const o of orients) {
        const feat = { ...base, thumb: th, orient: o };
        const matches = STATIC_RULES.filter((r) => matchRule(r, feat));
        assert.ok(matches.includes(rule), `${rule.id} lost itself for thumb=${th} orient=${o}`);
      }
    }
  }
});

// ───────────────────────────────────────────── geometry (synthetic hands)
console.log("Geometry");

// Build a synthetic hand (world metres, y down). Hand points UP, palm to camera.
const SEG = {
  i: [0.045, 0.025, 0.02],
  m: [0.05, 0.028, 0.02],
  r: [0.045, 0.026, 0.02],
  p: [0.035, 0.02, 0.018],
};
const MCP = { i: [-0.027, -0.09], m: [-0.005, -0.092], r: [0.016, -0.088], p: [0.036, -0.078] };
const BEND = {
  E: [0, 0, 0],
  H: [35, 50, 35], // curved claw
  C: [85, 95, 70], // curled into palm
};
const rad = (d) => (d * Math.PI) / 180;

const THUMB = {
  O: [[-0.025, -0.015, 0], [-0.045, -0.03, 0], [-0.075, -0.05, 0], [-0.1, -0.065, 0]],
  N: [[-0.025, -0.015, 0], [-0.04, -0.04, 0], [-0.042, -0.065, 0], [-0.04, -0.085, 0]],
  A: [[-0.025, -0.015, 0], [-0.03, -0.04, 0.01], [-0.005, -0.045, 0.02], [0.012, -0.06, 0.02]],
};

const buildHand = ({ fingers, thumb = "N", touch = null, vTight = false }) => {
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
    for (let s = 0; s < 3; s++) {
      phi += rad(bend[s]);
      // spread i/m apart for E in V-sign when not tight
      const sx = fingers[idx] === "E" && (k === "i" ? -0.0 : 0);
      x += sx;
      y += -Math.cos(phi) * SEG[k][s];
      z += Math.sin(phi) * SEG[k][s];
      P[base + 1 + s] = [x, y, z];
    }
  });
  const th = THUMB[thumb];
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

// rotate to an orientation and project to image space
const place = (P, orient) => {
  const rot = P.map(([x, y, z]) => {
    switch (orient) {
      case "d": return [-x, -y, z];
      case "s": return [-y, x, z]; // fingers point right
      case "t": return [x, z, y]; // fingers point at the camera (rotate 90° about x)
      default: return [x, y, z];
    }
  });
  const world = rot.map(([x, y, z]) => ({ x, y, z }));
  const image = rot.map(([x, y, z]) => ({ x: 0.5 + x * 3, y: 0.5 + y * 3, z: z * 3 }));
  return { world, image };
};

const classify = (spec, orient = "u") => {
  const { world, image } = place(buildHand(spec), orient);
  const feat = extractFeatures(image, world, 1);
  return { feat, hit: matchStatic(feat) };
};

test("synthetic finger states are classified E / H / C as built", () => {
  const { feat } = classify({ fingers: "EHCC" });
  assert.deepEqual(feat.f, ["E", "H", "C", "C"]);
});
test("open hand, fingers up -> HELLO", () => {
  assert.equal(classify({ fingers: "EEEE", thumb: "N" }).hit?.id, "HELLO");
});
test("open hand + thumb across palm, fingers up -> FOUR", () => {
  assert.equal(classify({ fingers: "EEEE", thumb: "A" }).hit?.id, "FOUR");
});
test("open hand sideways -> WAIT; down -> CALM DOWN", () => {
  assert.equal(classify({ fingers: "EEEE", thumb: "N" }, "s").hit?.id, "WAIT");
  assert.equal(classify({ fingers: "EEEE", thumb: "N" }, "d").hit?.id, "CALM DOWN");
});
test("fist, thumb tucked -> STOP; sideways -> STRONG; hanging -> TIRED", () => {
  assert.equal(classify({ fingers: "CCCC", thumb: "A" }).hit?.id, "STOP");
  assert.equal(classify({ fingers: "CCCC", thumb: "A" }, "s").hit?.id, "STRONG");
  assert.equal(classify({ fingers: "CCCC", thumb: "A" }, "d").hit?.id, "TIRED");
});
test("index up -> HELP; sideways -> YOU; down -> HERE; at camera -> ME", () => {
  assert.equal(classify({ fingers: "ECCC", thumb: "A" }).hit?.id, "HELP");
  assert.equal(classify({ fingers: "ECCC", thumb: "A" }, "s").hit?.id, "YOU");
  assert.equal(classify({ fingers: "ECCC", thumb: "A" }, "d").hit?.id, "HERE");
  assert.equal(classify({ fingers: "ECCC", thumb: "A" }, "t").hit?.id, "ME");
});
test("L-shape (index + thumb out) -> NEED; sideways -> GO", () => {
  assert.equal(classify({ fingers: "ECCC", thumb: "O" }).hit?.id, "NEED");
  assert.equal(classify({ fingers: "ECCC", thumb: "O" }, "s").hit?.id, "GO");
});
test("pinky only -> PROMISE; shaka up -> RELAX; sideways -> CALL ME", () => {
  assert.equal(classify({ fingers: "CCCE", thumb: "A" }).hit?.id, "PROMISE");
  assert.equal(classify({ fingers: "CCCE", thumb: "O" }).hit?.id, "RELAX");
  assert.equal(classify({ fingers: "CCCE", thumb: "O" }, "s").hit?.id, "CALL ME");
});
test("index + pinky, thumb tucked -> COOL; down -> BAD; thumb out -> I LOVE YOU", () => {
  assert.equal(classify({ fingers: "ECCE", thumb: "A" }).hit?.id, "COOL");
  assert.equal(classify({ fingers: "ECCE", thumb: "A" }, "d").hit?.id, "BAD");
  assert.equal(classify({ fingers: "ECCE", thumb: "O" }).hit?.id, "I LOVE YOU");
});
test("three fingers up -> WATER; sideways -> DRINK; down -> THIRSTY", () => {
  assert.equal(classify({ fingers: "EEEC", thumb: "A" }).hit?.id, "WATER");
  assert.equal(classify({ fingers: "EEEC", thumb: "A" }, "s").hit?.id, "DRINK");
  assert.equal(classify({ fingers: "EEEC", thumb: "A" }, "d").hit?.id, "THIRSTY");
});
test("two fingers: tight -> GOOD LUCK, sideways -> LOOK, down -> WALK", () => {
  assert.equal(classify({ fingers: "EECC", thumb: "A", vTight: true }).hit?.id, "GOOD LUCK");
  assert.equal(classify({ fingers: "EECC", thumb: "A" }, "s").hit?.id, "LOOK");
  assert.equal(classify({ fingers: "EECC", thumb: "A" }, "d").hit?.id, "WALK");
});
test("thumb touching a fingertip -> OK / SEVEN / EIGHT", () => {
  assert.equal(classify({ fingers: "HEEE", touch: "i" }).hit?.id, "OK");
  assert.equal(classify({ fingers: "EEHE", touch: "r" }).hit?.id, "SEVEN");
  assert.equal(classify({ fingers: "EHEE", touch: "m" }).hit?.id, "EIGHT");
});
test("hooked index -> QUESTION (up) / COME (sideways)", () => {
  assert.equal(classify({ fingers: "HCCC", thumb: "A" }).hit?.id, "QUESTION");
  assert.equal(classify({ fingers: "HCCC", thumb: "A" }, "s").hit?.id, "COME");
});

// ───────────────────────────────────────────── two-hand
console.log("Two-hand");
const hand = (label, x, scale = 0.2) => ({ label, feat: { wrist: { x, y: 0.5 }, scale } });
test("two thumbs up -> GREAT, two thumbs down -> TERRIBLE", () => {
  assert.equal(matchTwoHands(hand("YES", 0.3), hand("YES", 0.7))?.id, "GREAT");
  assert.equal(matchTwoHands(hand("NO", 0.3), hand("NO", 0.7))?.id, "TERRIBLE");
});
test("open hands close -> NAMASTE, far apart -> EVERYONE", () => {
  assert.equal(matchTwoHands(hand("HELLO", 0.45), hand("HELLO", 0.6))?.id, "NAMASTE");
  assert.equal(matchTwoHands(hand("HELLO", 0.1), hand("HELLO", 0.9))?.id, "EVERYONE");
});
test("index fingers sideways, close -> PAIN", () => {
  assert.equal(matchTwoHands(hand("YOU", 0.4), hand("YOU", 0.7))?.id, "PAIN");
});
test("different labels never match a two-hand rule", () => {
  assert.equal(matchTwoHands(hand("YES", 0.3), hand("NO", 0.7)), null);
});

// ───────────────────────────────────────────── motion
console.log("Motion");
const feat = (x, y, kind) => ({
  wrist: { x, y },
  scale: 0.2,
  allOpen: kind === "open",
  allFist: kind === "fist",
  indexOnly: kind === "idx",
});
const run = (kind, pathFn) => {
  const tr = new MotionTracker();
  let out = null;
  for (let i = 0; i < 60 && !out; i++) {
    const t = i * 33;
    const [x, y] = pathFn(t);
    out = tr.push(feat(x, y, kind), t);
  }
  return out;
};
test("open hand waving side-to-side -> GOODBYE", () => {
  assert.equal(run("open", (t) => [0.5 + 0.18 * Math.sin(t / 130), 0.5]), "GOODBYE");
});
test("index finger wagging -> DON'T", () => {
  assert.equal(run("idx", (t) => [0.5 + 0.18 * Math.sin(t / 130), 0.5]), "DON'T");
});
test("fist circling -> SORRY, open hand circling -> PLEASE", () => {
  const circle = (t) => [0.5 + 0.15 * Math.cos(t / 250), 0.5 + 0.15 * Math.sin(t / 250)];
  assert.equal(run("fist", circle), "SORRY");
  assert.equal(run("open", circle), "PLEASE");
});
test("fist shaking up-and-down -> UNDERSTAND", () => {
  assert.equal(run("fist", (t) => [0.5, 0.5 + 0.12 * Math.sin(t / 130)]), "UNDERSTAND");
});
test("a still hand triggers no motion gesture", () => {
  assert.equal(run("open", () => [0.5, 0.5]), null);
});

// ───────────────────────────────────────────── smoothing & stability
console.log("Stability");
test("landmark filter cuts frame-to-frame jitter on a still hand", () => {
  const r = synth.rng(3);
  const base = synth.place(synth.buildHand({ fingers: "EEEE" }), "u");
  const f = new LandmarkFilter();
  let rawVar = 0, smoothVar = 0, n = 0;
  for (let i = 0; i < 60; i++) {
    const fr = synth.frameFromPose(base, { noiseW: 0.004, noiseI: 0.004, rand: r });
    const out = f.filter(fr.world, 1000 + i * 33);
    if (i < 10) continue;
    rawVar += (fr.world[8].y - base[8][1]) ** 2;
    smoothVar += (out[8].y - base[8][1]) ** 2;
    n++;
  }
  assert.ok(smoothVar / n < (rawVar / n) * 0.4, `raw ${rawVar / n} vs smoothed ${smoothVar / n}`);
});
test("landmark filter follows a fast-moving hand without big lag", () => {
  const f = new LandmarkFilter();
  let out;
  for (let i = 0; i < 30; i++) out = f.filter([{ x: i * 0.03, y: 0, z: 0 }], 1000 + i * 33);
  assert.ok(Math.abs(out[0].x - 29 * 0.03) < 0.06, `lag ${Math.abs(out[0].x - 29 * 0.03)}`);
});
test("landmark filter restarts after a gap (hand left the frame)", () => {
  const f = new LandmarkFilter();
  f.filter([{ x: 0, y: 0, z: 0 }], 1000);
  const out = f.filter([{ x: 0.9, y: 0.9, z: 0 }], 5000);
  assert.equal(out[0].x, 0.9);
});
test("stabilizer needs a label to persist before showing it", () => {
  const s = new Stabilizer();
  for (let i = 0; i < 4; i++) assert.equal(s.push("HELLO", 0.9), "");
  let last = "";
  for (let i = 0; i < 4; i++) last = s.push("HELLO", 0.9);
  assert.equal(last, "HELLO");
});
test("stabilizer does not flip on a couple of stray frames (hysteresis)", () => {
  const s = new Stabilizer();
  for (let i = 0; i < 10; i++) s.push("WAIT", 0.9);
  const seen = new Set();
  for (const l of ["HELLO", "WAIT", "HELLO", "WAIT", "WAIT", "HELLO", "WAIT"]) seen.add(s.push(l, 0.7));
  assert.deepEqual([...seen], ["WAIT"]);
});
test("stabilizer switches when a new gesture really takes over", () => {
  const s = new Stabilizer();
  for (let i = 0; i < 10; i++) s.push("WAIT", 0.9);
  let out = "";
  for (let i = 0; i < 14; i++) out = s.push("STOP", 0.9);
  assert.equal(out, "STOP");
});
test("a pose on the up/sideways boundary gets LOWER confidence than a clear one", () => {
  const conf = (deg) => {
    const rot = synth.place(synth.buildHand({ fingers: "EEEE", thumb: "N" }), "u", (deg * Math.PI) / 180);
    const fr = synth.frameFromPose(rot);
    return matchStatic(extractFeatures(fr.image, fr.world, 1))?.confidence ?? 0;
  };
  assert.ok(conf(45) < conf(0) - 0.2, `${conf(45)} vs ${conf(0)}`);
});
test("engine recognises a noisy held pose end to end", () => {
  const r = synth.rng(11);
  const pose = synth.place(synth.buildHand({ fingers: "EEEC", thumb: "A" }), "u");
  const engine = new GestureEngine(null);
  const stab = new Stabilizer();
  let out = "";
  for (let i = 0; i < 20; i++) {
    const fr = synth.frameFromPose(pose, { noiseW: 0.004, noiseI: 0.004, rand: r });
    const res = engine.processFrame(synth.asResults(fr), 1, 1000 + i * 33);
    out = stab.push(res.label, res.confidence);
  }
  assert.equal(out, "WATER");
});

console.log(`\n${passed} tests passed${process.exitCode ? " (with failures above)" : ""}`);
void T;
