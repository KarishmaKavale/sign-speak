// Detects MOVING gestures (wave, circle, finger-wag, fist-shake) from a short
// history of wrist positions. One tracker instance per hand.

const WINDOW_MS = 1700;
const HOLD_MS = 1300; // how long a detected motion gesture stays "active"
const MIN_SAMPLES = 12;

const reversals = (values, minSwing) => {
  // count direction changes where the swing between extremes exceeds minSwing
  let count = 0;
  let dir = 0;
  let extreme = values[0];
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (dir >= 0 && v > extreme) {
      extreme = v;
      dir = 1;
    } else if (dir <= 0 && v < extreme) {
      extreme = v;
      dir = -1;
    } else if (dir === 1 && extreme - v >= minSwing) {
      count++;
      dir = -1;
      extreme = v;
    } else if (dir === -1 && v - extreme >= minSwing) {
      count++;
      dir = 1;
      extreme = v;
    }
  }
  return count;
};

const range = (a) => Math.max(...a) - Math.min(...a);

export class MotionTracker {
  constructor() {
    this.samples = [];
    this.active = null; // { label, until }
  }

  reset() {
    this.samples = [];
    this.active = null;
  }

  // feat = output of extractFeatures()
  push(feat, now) {
    if (this.active && now < this.active.until) return this.active.label;
    this.active = null;

    this.samples.push({
      t: now,
      x: feat.wrist.x / feat.scale,
      y: feat.wrist.y / feat.scale,
      open: feat.allOpen,
      fist: feat.allFist,
      idx: feat.indexOnly,
    });
    while (this.samples.length && now - this.samples[0].t > WINDOW_MS) this.samples.shift();
    if (this.samples.length < MIN_SAMPLES) return null;

    const label = this.detect();
    if (label) {
      this.active = { label, until: now + HOLD_MS };
      this.samples = [];
    }
    return label;
  }

  detect() {
    const s = this.samples;
    const xs = s.map((p) => p.x);
    const ys = s.map((p) => p.y);
    const frac = (k) => s.filter((p) => p[k]).length / s.length;
    const rx = range(xs);
    const ry = range(ys);

    // ── circle (both axes move, path winds around its centre)
    if (rx > 0.55 && ry > 0.55 && Math.min(rx, ry) / Math.max(rx, ry) > 0.5) {
      const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
      let sweep = 0;
      let prev = Math.atan2(ys[0] - cy, xs[0] - cx);
      const radii = [];
      for (let i = 1; i < s.length; i++) {
        const a = Math.atan2(ys[i] - cy, xs[i] - cx);
        let da = a - prev;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        sweep += da;
        prev = a;
        radii.push(Math.hypot(xs[i] - cx, ys[i] - cy));
      }
      const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
      const sd = Math.sqrt(radii.reduce((a, b) => a + (b - mean) ** 2, 0) / radii.length);
      if (Math.abs(sweep) > 1.75 * Math.PI && mean > 0.25 && sd / mean < 0.6) {
        if (frac("fist") >= 0.6) return "SORRY";
        if (frac("open") >= 0.6) return "PLEASE";
      }
    }

    // ── side-to-side oscillation (wave / finger wag)
    if (rx > 0.7 && ry < rx * 0.6 && reversals(xs, 0.3) >= 3) {
      if (frac("open") >= 0.6) return "GOODBYE";
      if (frac("idx") >= 0.6) return "DON'T";
    }

    // ── up-and-down oscillation (fist shake)
    if (ry > 0.5 && rx < ry * 0.7 && reversals(ys, 0.22) >= 3 && frac("fist") >= 0.6) {
      return "UNDERSTAND";
    }

    return null;
  }
}
