import { extractFeatures, toVector } from "./handFeatures.js";
import { matchStatic } from "./gestureRules.js";
import { matchTwoHands } from "./twoHandRules.js";
import { MotionTracker } from "./motionTracker.js";
import { LandmarkFilter } from "./landmarkFilter.js";

// MediaPipe's built-in recogniser is trained on thousands of real hands, so for
// the shapes where thumb position is subtle we trust it first (PRIORITY), and
// for the rest of the original seven gestures it is a safety net (FALLBACK)
// when our own rules don't produce a match.
const MEDIAPIPE_PRIORITY = {
  Thumb_Up: "YES",
  Thumb_Down: "NO",
  ILoveYou: "I LOVE YOU",
};

const MEDIAPIPE_FALLBACK = {
  Open_Palm: "HELLO",
  Closed_Fist: "STOP",
  Pointing_Up: "HELP",
  Thumb_Up: "YES",
  Thumb_Down: "NO",
  Victory: "THANK YOU",
  ILoveYou: "I LOVE YOU",
};

// Turns the noisy frame-by-frame label into a steady one:
//  - a label must win `needed` of the last `size` frames (confidence-weighted),
//  - once it is the current label it keeps its place (hysteresis) until another
//    label clearly out-scores it, so two similar poses can't flip back and forth.
export class Stabilizer {
  constructor(size = 12, needed = 6, keep = 4) {
    this.size = size;
    this.needed = needed;
    this.keep = keep;
    this.reset();
  }
  reset() {
    this.buf = []; // labels
    this.conf = []; // confidence of each label
    this.current = "";
  }
  push(label, confidence = 1) {
    this.buf.push(label || "");
    this.conf.push(label ? confidence : 0);
    if (this.buf.length > this.size) {
      this.buf.shift();
      this.conf.shift();
    }

    const count = new Map();
    const weight = new Map();
    for (let i = 0; i < this.buf.length; i++) {
      const l = this.buf[i];
      if (!l) continue;
      count.set(l, (count.get(l) || 0) + 1);
      weight.set(l, (weight.get(l) || 0) + this.conf[i]);
    }
    let best = "";
    let bestW = 0;
    for (const [l, w] of weight) if (w > bestW) [best, bestW] = [l, w];

    const cur = this.current;
    if (cur && (count.get(cur) || 0) >= this.keep && (weight.get(cur) || 0) >= 0.7 * bestW) return cur;

    this.current =
      best && count.get(best) >= this.needed && bestW / count.get(best) >= 0.4 ? best : "";
    return this.current;
  }
}

export class GestureEngine {
  constructor(custom) {
    this.custom = custom;
    this.motion = { Left: new MotionTracker(), Right: new MotionTracker() };
    this.filters = new Map(); // per-hand landmark smoothers
    this.wantVectors = false; // set while recording custom gestures
  }

  reset() {
    this.motion.Left.reset();
    this.motion.Right.reset();
    this.filters.clear();
  }

  // Smooth one hand's landmarks (image + world) over time
  smooth(key, landmarks, world, now) {
    let f = this.filters.get(key);
    if (!f) {
      f = { img: new LandmarkFilter(), world: new LandmarkFilter() };
      this.filters.set(key, f);
    }
    return {
      landmarks: f.img.filter(landmarks, now),
      world: world && world.length >= 21 ? f.world.filter(world, now) : world,
    };
  }

  // Classify a single hand (no motion, no two-hand logic)
  classifyHand(landmarks, world, handedness, mpGesture, aspect) {
    const feat = extractFeatures(landmarks, world, aspect);
    if (!feat) return null;
    // The 63-number vector is only needed for custom gestures – skip it otherwise
    const needVec = this.wantVectors || (this.custom && this.custom.samples.length > 0);
    const vec = needVec ? toVector(landmarks, world) : null;

    const custom = vec && this.custom ? this.custom.classify(vec, handedness) : null;
    if (custom) return { label: custom.id, confidence: custom.confidence, source: "custom", feat, vec };

    const mpName = mpGesture?.categoryName;
    if (MEDIAPIPE_PRIORITY[mpName] && mpGesture.score > 0.7) {
      return {
        label: MEDIAPIPE_PRIORITY[mpName],
        confidence: Math.round(mpGesture.score * 100) / 100,
        source: "mediapipe",
        feat,
        vec,
      };
    }

    const rule = matchStatic(feat);
    if (rule) return { label: rule.id, confidence: rule.confidence, source: "rules", feat, vec };

    if (mpGesture && MEDIAPIPE_FALLBACK[mpGesture.categoryName] && mpGesture.score > 0.7) {
      return {
        label: MEDIAPIPE_FALLBACK[mpGesture.categoryName],
        confidence: Math.round(mpGesture.score * 100) / 100,
        source: "mediapipe",
        feat,
        vec,
      };
    }
    return { label: "", confidence: 0, source: "none", feat, vec };
  }

  // results = GestureRecognizer result for one video frame
  processFrame(results, aspect, now) {
    const count = results?.landmarks?.length || 0;
    if (count === 0) {
      this.reset();
      return { label: "", confidence: 0, source: "none", hands: [] };
    }

    const hands = [];
    const seen = new Set();
    for (let i = 0; i < count; i++) {
      const handedness = results.handednesses?.[i]?.[0]?.categoryName || (i === 0 ? "Right" : "Left");
      const mp = results.gestures?.[i]?.[0];
      // two hands reported with the same label (it happens) still get separate filters
      const key = seen.has(handedness) ? `${handedness}#2` : handedness;
      seen.add(key);
      const sm = this.smooth(key, results.landmarks[i], results.worldLandmarks?.[i], now);
      const info = this.classifyHand(sm.landmarks, sm.world, handedness, mp, aspect);
      if (info) hands.push({ ...info, handedness });
    }
    for (const k of [...this.filters.keys()]) if (!seen.has(k)) this.filters.delete(k);
    if (hands.length === 0) return { label: "", confidence: 0, source: "none", hands: [] };

    // 1) two-hand gestures
    if (hands.length === 2) {
      const two = matchTwoHands(hands[0], hands[1]);
      if (two) {
        const conf = Math.min(hands[0].confidence, hands[1].confidence);
        return { label: two.id, confidence: conf, source: "two-hand", hands };
      }
    }

    // 2) moving gestures (checked on every visible hand)
    for (const h of hands) {
      const tracker = this.motion[h.handedness] || this.motion.Right;
      const moving = tracker.push(h.feat, now);
      if (moving) return { label: moving, confidence: 0.9, source: "motion", hands };
    }

    // 3) best single-hand static label
    const best = hands
      .filter((h) => h.label)
      .sort((a, b) => b.confidence - a.confidence)[0];
    if (best) return { label: best.label, confidence: best.confidence, source: best.source, hands };

    return { label: "", confidence: 0, source: "none", hands };
  }
}
