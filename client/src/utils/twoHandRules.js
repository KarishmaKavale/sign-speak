// Gestures that need BOTH hands. Each hand is first classified on its own
// (e.g. "YES", "HELLO"); the pair of labels plus the distance between the
// wrists decides the two-hand meaning.
//
// `near`/`far` are wrist distances measured in "hand lengths".

export const TWO_HAND_RULES = [
  { id: "NAMASTE", labels: ["HELLO", "FOUR"], maxDist: 1.7 },
  { id: "EVERYONE", labels: ["HELLO", "FOUR"], minDist: 3.2 },
  { id: "TIME OUT", labels: ["WAIT", "WELCOME"], maxDist: 2.4 },
  { id: "TOGETHER", labels: ["STOP"], maxDist: 2.4 },
  { id: "GREAT", labels: ["YES"] },
  { id: "TERRIBLE", labels: ["NO"] },
  { id: "US", labels: ["HELP"], maxDist: 3.5 },
  { id: "PAIN", labels: ["YOU"], maxDist: 4.0 },
  { id: "FAMILY", labels: ["I LOVE YOU"] },
  { id: "PEACE", labels: ["THANK YOU"] },
  { id: "PERFECT", labels: ["OK"] },
];

// a, b = { label, feat }
export const matchTwoHands = (a, b) => {
  if (!a || !b || !a.label || !b.label) return null;
  const dx = a.feat.wrist.x - b.feat.wrist.x;
  const dy = a.feat.wrist.y - b.feat.wrist.y;
  const handLen = (a.feat.scale + b.feat.scale) / 2;
  const dist = Math.hypot(dx, dy) / handLen;

  for (const rule of TWO_HAND_RULES) {
    if (!rule.labels.includes(a.label) || !rule.labels.includes(b.label)) continue;
    if (rule.maxDist !== undefined && dist > rule.maxDist) continue;
    if (rule.minDist !== undefined && dist < rule.minDist) continue;
    return { id: rule.id, dist };
  }
  return null;
};
