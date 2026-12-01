// Accuracy benchmark on SYNTHETIC hands (no camera needed).
//   node tests/benchmark.mjs [utilsDir] [--verbose]
// Each trial holds one pose for 24 frames with per-frame landmark noise and
// per-trial pose variation (finger bend, thumb position, hand rotation), then
// asks the full pipeline (engine + stabilizer) what it saw.
// This is a regression guard, not a substitute for testing on a real camera.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { rng, buildHand, place, frameFromPose, asResults, THUMB } from "./synthHand.mjs";

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const dir = path.resolve(args.find((a) => !a.startsWith("--")) || "src/utils");
const load = (f) => import(pathToFileURL(path.join(dir, f)).href);
const { GestureEngine, Stabilizer } = await load("gestureEngine.js");
const { STATIC_RULES } = await load("gestureRules.js");

// Poses the synthetic model cannot build (multi-fingertip touch, claw spread)
const SKIP = new Set(["EAT", "FOOD", "MORE", "LITTLE", "ANGRY", "HUNGRY", "GIVE"]);

const SCENARIOS = {
  clean: { noiseW: 0.002, noiseI: 0.002, bendJit: 0, thumbMix: 0, rotJit: 0 },
  realistic: { noiseW: 0.004, noiseI: 0.004, bendJit: 10, thumbMix: 0.2, rotJit: 10 },
  hard: { noiseW: 0.006, noiseI: 0.006, bendJit: 16, thumbMix: 0.35, rotJit: 18 },
};
const TRIALS = 40;
const FRAMES = 24;
const WARM = 8;
const pick = (r, s) => s[Math.floor(r() * s.length)];

const trial = (rule, sc, seed) => {
  const r = rng(seed);
  const touch = rule.touch && rule.touch.length === 1 ? rule.touch[0] : null;
  const fingers = rule.fingers.replace(/\*/g, touch ? "H" : "C").replace(/B/g, "H");
  const thumb = rule.thumb === "*" ? pick(r, ["N", "O"]) : pick(r, rule.thumb.split(""));
  const orient = !rule.orient || rule.orient === "*" ? "u" : pick(r, rule.orient.split(""));
  const rand = r;
  const P = buildHand({ fingers, thumb, touch, vTight: rule.v === "tight", vWide: rule.v === "wide", bendJitter: sc.bendJit, thumbMix: sc.thumbMix, rand });

  let extra = rand.range(-sc.rotJit, sc.rotJit) * (Math.PI / 180);
  if (rule.thumbDir) {
    const v = [P[4][0] - P[2][0], P[4][1] - P[2][1]];
    const ang = (Math.atan2(-v[1], v[0]) * 180) / Math.PI;
    const target = { u: 90, d: -90, s: 180 }[rule.thumbDir];
    extra += ((ang - target) * Math.PI) / 180;
  }
  const pose = place(P, rule.thumbDir ? "u" : orient, extra);

  const engine = new GestureEngine(null);
  const stab = new Stabilizer();
  let stable = "";
  const stableSeq = [];
  let frameOk = 0;
  let frameN = 0;
  for (let i = 0; i < FRAMES; i++) {
    const fr = frameFromPose(pose, { noiseW: sc.noiseW, noiseI: sc.noiseI, rand });
    const out = engine.processFrame(asResults(fr), 1, 1000 + i * 33);
    stable = stab.push(out.label, out.confidence);
    stableSeq.push(stable);
    if (i >= WARM) {
      frameN++;
      if (out.label === rule.id) frameOk++;
    }
  }
  const changes = stableSeq.slice(WARM).filter((l, i, a) => i > 0 && l !== a[i - 1]).length;
  return { ok: stable === rule.id, wrong: stable && stable !== rule.id ? stable : "", frameAcc: frameOk / frameN, changes };
};

const rules = STATIC_RULES.filter((r) => !SKIP.has(r.id));
const summary = {};
for (const [name, sc] of Object.entries(SCENARIOS)) {
  let ok = 0, wrong = 0, n = 0, fa = 0, ch = 0;
  const perRule = [];
  rules.forEach((rule, ri) => {
    let rOk = 0;
    const confusions = {};
    for (let t = 0; t < TRIALS; t++) {
      const res = trial(rule, sc, 1000 * ri + t + 7);
      n++;
      if (res.ok) { ok++; rOk++; }
      else if (res.wrong) { wrong++; confusions[res.wrong] = (confusions[res.wrong] || 0) + 1; }
      fa += res.frameAcc;
      ch += res.changes;
    }
    perRule.push({ id: rule.id, acc: rOk / TRIALS, confusions });
  });
  summary[name] = { acc: ok / n, wrong: wrong / n, frameAcc: fa / n, flicker: ch / n };
  console.log(
    `${name.padEnd(10)} final-label accuracy ${(100 * ok / n).toFixed(1)}%   wrong word ${(100 * wrong / n).toFixed(1)}%   per-frame ${(100 * fa / n).toFixed(1)}%   label flips/trial ${(ch / n).toFixed(2)}`
  );
  if (verbose) {
    for (const p of perRule.filter((p) => p.acc < 0.9).sort((a, b) => a.acc - b.acc))
      console.log(`    ${p.id.padEnd(10)} ${(100 * p.acc).toFixed(0).padStart(3)}%  ${Object.entries(p.confusions).map(([k, v]) => `${k}×${v}`).join(" ")}`);
  }
}
void THUMB;
