import { T, SOFT, sig } from "./handFeatures.js";

// ─────────────────────────────────────────────────────────────────────────────
//  One-hand STATIC gesture rules
//
//  fingers : 4 chars for index, middle, ring, pinky
//            E = extended, H = hooked/curved, C = curled,
//            B = bent (H or C), * = don't care
//  thumb   : allowed thumb states, any of  O (out)  A (across palm)  N (alongside)
//            "*" = don't care
//  orient  : allowed hand directions, any of  u (up) d (down) s (sideways) t (toward camera)
//  touch   : fingertips (i m r p) that must touch the thumb tip
//  noTouch : fingertips that must NOT touch the thumb tip
//  strict  : use the stricter touch distance
//  thumbDir: direction the thumb points on screen (u / d / s) – thumbs up/down
//  v       : "wide" | "tight" spacing between index & middle tips
//  spread  : "wide" | "tight" average spacing between all fingertips
//
//  The matcher tries the MOST specific rule first, so a precise pose such as
//  "OK" always beats a loose pose such as "three fingers up".
// ─────────────────────────────────────────────────────────────────────────────

export const STATIC_RULES = [
  // ── open hand family 
  { id: "HELLO", fingers: "EEEE", thumb: "*", orient: "u" },
  { id: "WAIT", fingers: "EEEE", thumb: "*", orient: "s" },
  { id: "CALM DOWN", fingers: "EEEE", thumb: "*", orient: "d" },
  { id: "FOUR", fingers: "EEEE", thumb: "A", orient: "u" },
  { id: "WELCOME", fingers: "EEEE", thumb: "A", orient: "s" },
  { id: "SIT", fingers: "EEEE", thumb: "A", orient: "d" },

  // ── three fingers (W) 
  { id: "WATER", fingers: "EEEC", thumb: "AN", orient: "u" },
  { id: "DRINK", fingers: "EEEC", thumb: "AN", orient: "s" },
  { id: "THIRSTY", fingers: "EEEC", thumb: "AN", orient: "d" },
  { id: "BATHROOM", fingers: "EEEC", thumb: "O", orient: "u" },

  // ── number signs made with the thumb touching a fingertip 
  { id: "SEVEN", fingers: "EE*E", thumb: "*", orient: "ud", touch: ["r"], noTouch: ["i", "m", "p"] },
  { id: "EIGHT", fingers: "E*EE", thumb: "*", orient: "ud", touch: ["m"], noTouch: ["i", "r", "p"] },
  { id: "OK", fingers: "*EEE", thumb: "*", orient: "uds", touch: ["i"], noTouch: ["m", "r", "p"] },

  // ── bunched fingertips (flat-O). The thumb tip meets the fingertips out in front, so
  //    it is never across the palm – that is what tells this apart from a closed fist.
  { id: "EAT", fingers: "BBB*", thumb: "ON", orient: "u", touch: ["i", "m", "r"] },
  { id: "FOOD", fingers: "BBB*", thumb: "ON", orient: "d", touch: ["i", "m", "r"] },
  { id: "MORE", fingers: "BBB*", thumb: "ON", orient: "s", touch: ["i", "m", "r"] },

  // ── precision pinch 
  { id: "LITTLE", fingers: "*CCC", thumb: "N", orient: "uds", touch: ["i"], noTouch: ["r"], strict: true },

  // ── V / two fingers 
  { id: "THANK YOU", fingers: "EECC", thumb: "AN", orient: "u", v: "wide" },
  { id: "GOOD LUCK", fingers: "EECC", thumb: "AN", orient: "u", v: "tight" },
  { id: "LOOK", fingers: "EECC", thumb: "AN", orient: "s" },
  { id: "WALK", fingers: "EECC", thumb: "AN", orient: "d" },
  { id: "SEE", fingers: "EECC", thumb: "AN", orient: "t" },
  { id: "THREE", fingers: "EECC", thumb: "O", orient: "u" },

  // ── index finger only 
  { id: "HELP", fingers: "ECCC", thumb: "AN", orient: "u" },
  { id: "HERE", fingers: "ECCC", thumb: "AN", orient: "d" },
  { id: "YOU", fingers: "ECCC", thumb: "AN", orient: "s" },
  { id: "ME", fingers: "ECCC", thumb: "AN", orient: "t" },
  { id: "NEED", fingers: "ECCC", thumb: "O", orient: "u" },
  { id: "GO", fingers: "ECCC", thumb: "O", orient: "s" },
  { id: "QUESTION", fingers: "HCCC", thumb: "*", orient: "u" },
  { id: "COME", fingers: "HCCC", thumb: "*", orient: "s" },

  // ── index + pinky 
  { id: "I LOVE YOU", fingers: "ECCE", thumb: "O", orient: "*" },
  { id: "COOL", fingers: "ECCE", thumb: "AN", orient: "u" },
  { id: "BAD", fingers: "ECCE", thumb: "AN", orient: "d" },

  // ── pinky only / shaka 
  { id: "PROMISE", fingers: "CCCE", thumb: "AN", orient: "u" },
  { id: "RELAX", fingers: "CCCE", thumb: "O", orient: "u" },
  { id: "CALL ME", fingers: "CCCE", thumb: "O", orient: "s" },
  { id: "SLEEP", fingers: "CCCE", thumb: "O", orient: "d" },

  // ── fists 
  { id: "YES", fingers: "CCCC", thumb: "O", orient: "*", thumbDir: "u" },
  { id: "NO", fingers: "CCCC", thumb: "O", orient: "*", thumbDir: "d" },
  { id: "MAYBE", fingers: "CCCC", thumb: "O", orient: "*", thumbDir: "s" },
  { id: "STOP", fingers: "CCCC", thumb: "AN", orient: "ut" },
  { id: "STRONG", fingers: "CCCC", thumb: "AN", orient: "s" },
  { id: "TIRED", fingers: "CCCC", thumb: "AN", orient: "d" },

  // ── claw / cupped hand 
  { id: "ANGRY", fingers: "HHHH", thumb: "*", orient: "u", spread: "wide" },
  { id: "HUNGRY", fingers: "HHHH", thumb: "*", orient: "d", spread: "wide" },
  { id: "GIVE", fingers: "HHHH", thumb: "*", orient: "u", spread: "tight", noTouch: ["i", "m"] },
];

const has = (set, ch) => set === "*" || set.includes(ch);

const specificity = (r) =>
  r.fingers.split("").filter((c) => c !== "*").length +
  (r.thumb !== "*" ? 1 : 0) +
  (r.orient && r.orient !== "*" ? 1 : 0) +
  (r.touch ? r.touch.length : 0) +
  (r.noTouch ? r.noTouch.length : 0) +
  (r.thumbDir ? 1 : 0) +
  (r.v ? 1 : 0) +
  (r.spread ? 1 : 0);

const SORTED_RULES = [...STATIC_RULES].sort((a, b) => specificity(b) - specificity(a));

export const matchRule = (rule, feat) => {
  for (let i = 0; i < 4; i++) {
    const want = rule.fingers[i];
    if (want === "*") continue;
    if (want === "B") {
      if (feat.f[i] === "E") return false;
    } else if (want !== feat.f[i]) return false;
  }
  if (!has(rule.thumb, feat.thumb)) return false;
  if (rule.orient && !has(rule.orient, feat.orient)) return false;

  const thr = rule.strict ? T.touchStrict : T.touch;
  if (rule.touch) for (const k of rule.touch) if (!(feat.td[k] < thr)) return false;
  if (rule.noTouch) for (const k of rule.noTouch) if (feat.td[k] < T.touch) return false;

  if (rule.thumbDir && feat.thumbDir !== rule.thumbDir) return false;

  if (rule.v === "wide" && !(feat.vSpread > T.vWide)) return false;
  if (rule.v === "tight" && !(feat.vSpread < T.vTight)) return false;

  if (rule.spread === "wide" && !(feat.spread > T.clawWide)) return false;
  if (rule.spread === "tight" && !(feat.spread < T.cupTight)) return false;

  return true;
};

// ─────────────────────────────────────────────────────────────────────────────
//  Soft matching
//  Every constraint of a rule becomes a probability (0..1) from the soft features
//  produced by extractFeatures(). A rule's score is the geometric mean of its
//  constraint probabilities; any single constraint that is clearly violated
//  (< FLOOR) rejects the rule. The best-scoring rule wins and its confidence is
//  reduced when a different gesture scores almost as well (ambiguous pose).
// ─────────────────────────────────────────────────────────────────────────────

const FLOOR = 0.2; // a constraint below this rejects the rule outright
const ACCEPT = 0.55; // minimum rule score to report a gesture
// A rule that adds a constraint a looser rule ignores (thumb across the palm, a
// fingertip touch...) should win once that extra constraint is reasonably met.
// Without this, "open hand" (score 0.95) would always beat "four" (0.93).
const SPECIFICITY_BONUS = 0.05;
const rankWeight = (r) =>
  r.fingers.split("").filter((c) => c !== "*").length +
  (r.thumb !== "*" ? 1 : 0) +
  (r.orient && r.orient !== "*" ? 1 : 0) +
  (r.touch ? 2 : 0) + // one bonus however many fingertips touch
  (r.thumbDir ? 1 : 0) +
  (r.v ? 1 : 0) +
  (r.spread ? 1 : 0);

const oneHot = (key, set) => Object.fromEntries(set.map((k) => [k, k === key ? 1 : 0]));

// Soft features if present, otherwise derived from the discrete ones (keeps
// hand-built feature objects, e.g. in tests, working).
const softOf = (feat) => ({
  fp: feat.fp || feat.f.map((s) => oneHot(s, ["E", "H", "C"])),
  tp: feat.tp || oneHot(feat.thumb, ["O", "A", "N"]),
  op: feat.op || oneHot(feat.orient, ["u", "d", "s", "t"]),
  dp: feat.dp || oneHot(feat.thumbDir, ["u", "d", "s"]),
});

const sumOf = (probs, set) => {
  let p = 0;
  for (const ch of set) p += probs[ch] || 0;
  return Math.min(1, p);
};

export const scoreRule = (rule, feat, soft = softOf(feat)) => {
  let logSum = 0;
  let n = 0;
  const take = (p) => {
    if (p < FLOOR) return false;
    logSum += Math.log(p);
    n++;
    return true;
  };

  for (let i = 0; i < 4; i++) {
    const want = rule.fingers[i];
    if (want === "*") continue;
    const fp = soft.fp[i];
    if (!take(want === "B" ? 1 - fp.E : fp[want])) return 0;
  }
  if (rule.thumb !== "*" && !take(sumOf(soft.tp, rule.thumb))) return 0;
  if (rule.orient && rule.orient !== "*" && !take(sumOf(soft.op, rule.orient))) return 0;

  const thr = rule.strict ? T.touchStrict : T.touch;
  if (rule.touch) for (const k of rule.touch) if (!take(sig((thr - feat.td[k]) / SOFT.touch))) return 0;
  if (rule.noTouch) for (const k of rule.noTouch) if (!take(1 - sig((T.touch - feat.td[k]) / SOFT.touch))) return 0;

  if (rule.thumbDir && !take(soft.dp[rule.thumbDir] || 0)) return 0;

  if (rule.v) {
    const mid = (T.vWide + T.vTight) / 2;
    const wide = sig((feat.vSpread - mid) / SOFT.v);
    if (!take(rule.v === "wide" ? wide : 1 - wide)) return 0;
  }
  if (rule.spread) {
    const mid = (T.clawWide + T.cupTight) / 2;
    const wide = sig((feat.spread - mid) / SOFT.spread);
    if (!take(rule.spread === "wide" ? wide : 1 - wide)) return 0;
  }

  return n ? Math.exp(logSum / n) : 0;
};

// All rules that fit, best first: [{ id, score }]
export const rankStatic = (feat) => {
  if (!feat) return [];
  const soft = softOf(feat);
  const out = [];
  for (const rule of SORTED_RULES) {
    const score = scoreRule(rule, feat, soft);
    if (score > 0) out.push({ id: rule.id, score, rank: score + SPECIFICITY_BONUS * rankWeight(rule) });
  }
  return out.sort((a, b) => b.rank - a.rank);
};

const RULE_BY_ID = Object.fromEntries(STATIC_RULES.map((r) => [r.id, r]));

// true when `loose` accepts everything `tight` accepts (e.g. "open hand" ⊇ "four").
// Such a rule is not a rival of `tight`: both fitting is expected, not ambiguity.
const generalises = (loose, tight) => {
  for (let i = 0; i < 4; i++) {
    const a = loose.fingers[i];
    const b = tight.fingers[i];
    if (a !== "*" && a !== b && !(a === "B" && (b === "H" || b === "C"))) return false;
  }
  const subset = (a, b) => a === "*" || (b !== "*" && [...b].every((c) => a.includes(c)));
  if (!subset(loose.thumb, tight.thumb)) return false;
  if (!subset(loose.orient || "*", tight.orient || "*")) return false;
  if (loose.thumbDir && loose.thumbDir !== tight.thumbDir) return false;
  if (loose.v && loose.v !== tight.v) return false;
  if (loose.spread && loose.spread !== tight.spread) return false;
  for (const k of loose.touch || []) if (!(tight.touch || []).includes(k)) return false;
  return true;
};

// Returns { id, confidence, score } or null
export const matchStatic = (feat) => {
  const ranked = rankStatic(feat);
  const best = ranked[0];
  if (!best || best.score < ACCEPT) return null;
  const bestRule = RULE_BY_ID[best.id];
  const rival = ranked.find((r) => r.id !== best.id && !generalises(RULE_BY_ID[r.id], bestRule));
  const rivalScore = rival ? rival.score : 0;
  // 1.0 for a clean, unambiguous pose; falls toward ~0.5 when another gesture fits equally well
  const confidence = best.score * (1 - 0.5 * rivalScore);
  return { id: best.id, confidence: Math.round(confidence * 100) / 100, score: best.score };
};
