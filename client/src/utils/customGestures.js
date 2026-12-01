// "Teach SignSpeak your own gesture" – a tiny k-nearest-neighbour classifier
// over wrist-relative hand landmarks. Samples live in localStorage so they
// survive page reloads. A custom label with the same name as a built-in
// gesture overrides the built-in rule (handy for calibrating to your hand).

const KEY = "signspeak.custom.v1";
const MAX_PER_LABEL = 120;
const K = 5;
const MAX_MEAN = 0.3; // mean per-landmark distance of the K nearest samples; lower = stricter

const dist = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s / (a.length / 3)); // per-landmark RMS distance
};

export class CustomGestures {
  constructor() {
    this.samples = []; // { label, hand, vec }
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      this.samples = raw ? JSON.parse(raw) : [];
    } catch {
      this.samples = [];
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.samples));
    } catch {
      /* storage full or blocked – keep working in memory */
    }
  }

  add(label, hand, vec) {
    const name = label.trim().toUpperCase();
    if (!name || !vec) return;
    const rounded = vec.map((v) => Math.round(v * 1000) / 1000);
    this.samples.push({ label: name, hand, vec: rounded });
    const same = this.samples.filter((s) => s.label === name);
    if (same.length > MAX_PER_LABEL) {
      const drop = same[0];
      this.samples.splice(this.samples.indexOf(drop), 1);
    }
  }

  remove(label) {
    this.samples = this.samples.filter((s) => s.label !== label);
    this.save();
  }

  clear() {
    this.samples = [];
    this.save();
  }

  summary() {
    const map = new Map();
    for (const s of this.samples) map.set(s.label, (map.get(s.label) || 0) + 1);
    return [...map.entries()].map(([label, count]) => ({ label, count }));
  }

  classify(vec, hand) {
    if (!vec || this.samples.length === 0) return null;
    // Keep only the K nearest samples (small insertion list) instead of sorting them all
    const top = [];
    let seen = 0;
    for (const s of this.samples) {
      if (s.hand !== hand) continue;
      seen++;
      const d = dist(vec, s.vec);
      if (top.length < K || d < top[top.length - 1].d) {
        let i = top.length;
        while (i > 0 && top[i - 1].d > d) i--;
        top.splice(i, 0, { label: s.label, d });
        if (top.length > K) top.pop();
      }
    }
    if (seen < 3) return null;

    const votes = new Map();
    for (const t of top) votes.set(t.label, (votes.get(t.label) || 0) + 1);
    let best = null;
    for (const [label, n] of votes) if (!best || n > best.n) best = { label, n };
    if (best.n < Math.ceil(top.length / 2)) return null;

    const mine = top.filter((t) => t.label === best.label);
    const mean = mine.reduce((a, t) => a + t.d, 0) / mine.length;
    if (mean > MAX_MEAN) return null;

    const confidence = Math.max(0, Math.min(1, 1 - mean / MAX_MEAN));
    return { id: best.label, confidence: Math.round((0.6 + 0.4 * confidence) * 100) / 100 };
  }
}
