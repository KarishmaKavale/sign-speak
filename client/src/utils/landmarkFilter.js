// One-Euro filter for hand landmarks.
//
// Raw MediaPipe landmarks jitter by a few millimetres every frame. A pose that
// sits near a decision boundary (finger half-bent, thumb half-across…) therefore
// flips between two gestures from frame to frame. The One-Euro filter removes
// that jitter while the hand is still and automatically relaxes when the hand
// moves fast, so it adds almost no lag to real movement.
//   Casiez, Roussel & Vogel – "1€ Filter", CHI 2012.

const TWO_PI = 2 * Math.PI;
const alpha = (cutoff, dt) => {
  const tau = 1 / (TWO_PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class LandmarkFilter {
  // minCutoff: smoothing when still (Hz, lower = smoother)
  // beta:      how quickly smoothing relaxes with speed (higher = less lag)
  constructor({ minCutoff = 1.8, beta = 25, dCutoff = 1.0, maxGapMs = 250 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.maxGapMs = maxGapMs;
    this.reset();
  }

  reset() {
    this.t = null;
    this.x = null; // filtered values (flat xyz…)
    this.dx = null; // filtered speed
  }

  // pts: [{x,y,z}…]  -> new array of filtered points
  filter(pts, nowMs) {
    const n = pts.length * 3;
    if (!this.x || this.x.length !== n || this.t === null || nowMs - this.t > this.maxGapMs || nowMs <= this.t) {
      this.x = new Float64Array(n);
      this.dx = new Float64Array(n);
      for (let i = 0; i < pts.length; i++) {
        this.x[i * 3] = pts[i].x;
        this.x[i * 3 + 1] = pts[i].y;
        this.x[i * 3 + 2] = pts[i].z || 0;
      }
      this.t = nowMs;
      return pts.map((p) => ({ x: p.x, y: p.y, z: p.z || 0 }));
    }

    const dt = (nowMs - this.t) / 1000;
    this.t = nowMs;
    const aD = alpha(this.dCutoff, dt);
    const out = new Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      const raw = [pts[i].x, pts[i].y, pts[i].z || 0];
      const o = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        const speed = (raw[k] - this.x[j]) / dt;
        this.dx[j] = aD * speed + (1 - aD) * this.dx[j];
        const a = alpha(this.minCutoff + this.beta * Math.abs(this.dx[j]), dt);
        this.x[j] = a * raw[k] + (1 - a) * this.x[j];
        o[k] = this.x[j];
      }
      out[i] = { x: o[0], y: o[1], z: o[2] };
    }
    return out;
  }
}
