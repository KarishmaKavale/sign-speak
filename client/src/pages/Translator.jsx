import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Webcam from "react-webcam";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DrawingUtils,
  FilesetResolver,
  GestureRecognizer,
} from "@mediapipe/tasks-vision";
import {
  FiCamera,
  FiCopy,
  FiCornerUpLeft,
  FiEye,
  FiEyeOff,
  FiMic,
  FiPlay,
  FiPlus,
  FiSearch,
  FiTrash2,
  FiVolume2,
  FiVolumeX,
} from "react-icons/fi";
import { speakText, stopSpeaking } from "../utils/speechUtils";
import { GestureEngine, Stabilizer } from "../utils/gestureEngine";
import { CustomGestures } from "../utils/customGestures";
import { CATEGORIES, GESTURES, GESTURE_BY_ID, TOTAL_GESTURES } from "../utils/gestureCatalog";

// Pinned to the installed @mediapipe/tasks-vision version so the WASM runtime
// and the JS API can never get out of sync.
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";

const RECORD_FRAMES = 30;
// A recognised gesture is only spoken / added to the sentence after it has been
// held this long – stops stray words while the hand moves between poses.
const COMMIT_MS = 350;

const SOURCE_LABEL = {
  rules: "hand-shape rules",
  motion: "motion tracking",
  "two-hand": "two-hand detection",
  mediapipe: "MediaPipe model",
  custom: "your custom gesture",
  none: "",
};

const TYPE_BADGE = {
  static: "Hold",
  dynamic: "Move",
  two: "2 hands",
};

const Translator = () => {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const recognizerRef = useRef(null);

  const [custom] = useState(() => new CustomGestures());
  const [engine] = useState(() => new GestureEngine(custom));
  const [stabilizer] = useState(() => new Stabilizer());

  const [gesture, setGesture] = useState("Loading...");
  const [status, setStatus] = useState("Initializing...");
  const [confidence, setConfidence] = useState(0);
  const [source, setSource] = useState("none");
  const [handsSeen, setHandsSeen] = useState(0);
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const [sentence, setSentence] = useState([]);
  const [muted, setMuted] = useState(false);
  const [autoAdd, setAutoAdd] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  const [customList, setCustomList] = useState(() => custom.summary());
  const [customName, setCustomName] = useState("");
  const [recording, setRecording] = useState("");

  // Values the animation loop needs without re-subscribing every render
  const mutedRef = useRef(false);
  const autoAddRef = useRef(true);
  const skeletonRef = useRef(true);
  const recordRef = useRef(null);
  const lastStableRef = useRef("");
  const stableRef = useRef({ label: "", since: 0 });
  const overlayRef = useRef({ du: null, ctx: null, drawn: false });
  const lastTimeRef = useRef(-1);
  const shownRef = useRef({ gesture: "", status: "", confidence: -1, source: "", hands: -1 });

  useEffect(() => {
    mutedRef.current = muted;
    if (muted) stopSpeaking();
  }, [muted]);
  useEffect(() => {
    autoAddRef.current = autoAdd;
  }, [autoAdd]);
  useEffect(() => {
    skeletonRef.current = showSkeleton;
  }, [showSkeleton]);

  // ── load MediaPipe ───────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        const create = (delegate) =>
          GestureRecognizer.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate },
            runningMode: "VIDEO",
            numHands: 2,
          });

        let recognizer;
        try {
          recognizer = await create("GPU");
        } catch {
          recognizer = await create("CPU");
        }

        if (cancelled) {
          recognizer.close();
          return;
        }
        recognizerRef.current = recognizer;
        setReady(true);
        setGesture("Show Gesture");
        setStatus("Ready");
      } catch (error) {
        console.error(error);
        if (!cancelled) setStatus("Initialization failed – check your internet connection");
      }
    };

    init();

    return () => {
      cancelled = true;
      if (recognizerRef.current) {
        recognizerRef.current.close();
        recognizerRef.current = null;
      }
    };
  }, []);

  // ── detection loop ───────────────────────────────────────────────────────
  useEffect(() => {
    let frameId;

    // Only touch React state when a value actually changed
    const show = (next) => {
      const s = shownRef.current;
      if (next.gesture !== undefined && next.gesture !== s.gesture) {
        s.gesture = next.gesture;
        setGesture(next.gesture);
      }
      if (next.status !== undefined && next.status !== s.status) {
        s.status = next.status;
        setStatus(next.status);
      }
      if (next.confidence !== undefined && next.confidence !== s.confidence) {
        s.confidence = next.confidence;
        setConfidence(next.confidence);
      }
      if (next.source !== undefined && next.source !== s.source) {
        s.source = next.source;
        setSource(next.source);
      }
      if (next.hands !== undefined && next.hands !== s.hands) {
        s.hands = next.hands;
        setHandsSeen(next.hands);
      }
    };

    const onStable = (label, now) => {
      if (!label) return;
      if (stableRef.current.label !== label) stableRef.current = { label, since: now };
      if (label === lastStableRef.current || now - stableRef.current.since < COMMIT_MS) return;
      lastStableRef.current = label;

      if (!mutedRef.current) speakText(label);
      if (autoAddRef.current) {
        setSentence((prev) => (prev[prev.length - 1] === label ? prev : [...prev, label]));
      }
    };

    const loop = () => {
      const video = webcamRef.current?.video;
      const recognizer = recognizerRef.current;

      if (video && recognizer && video.readyState === 4 && video.currentTime !== lastTimeRef.current) {
        lastTimeRef.current = video.currentTime;
        const now = performance.now();
        const aspect = video.videoWidth / video.videoHeight || 4 / 3;

        let results = null;
        try {
          results = recognizer.recognizeForVideo(video, now);
        } catch (e) {
          console.error(e);
        }

        // skeleton overlay – only touch the canvas when there is something to draw / clear
        const canvas = canvasRef.current;
        if (canvas) {
          const ov = overlayRef.current;
          const draw = skeletonRef.current && results?.landmarks?.length;
          if (draw || ov.drawn) {
            if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
            if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
            if (!ov.ctx || ov.canvas !== canvas) {
              ov.ctx = canvas.getContext("2d");
              ov.du = new DrawingUtils(ov.ctx);
              ov.canvas = canvas;
            }
            ov.ctx.clearRect(0, 0, canvas.width, canvas.height);
            ov.drawn = false;
            if (draw) {
              for (const lm of results.landmarks) {
                ov.du.drawConnectors(lm, GestureRecognizer.HAND_CONNECTIONS, {
                  color: "#d9b97a",
                  lineWidth: 3,
                });
                ov.du.drawLandmarks(lm, { color: "#f4f2ee", lineWidth: 1, radius: 3 });
              }
              ov.drawn = true;
            }
          }
        }

        engine.wantVectors = !!recordRef.current;
        const out = engine.processFrame(results, aspect, now);
        show({ hands: out.hands.length });

        const rec = recordRef.current;
        if (rec && out.hands.length > 0) {
          // custom-gesture recording
          const h = out.hands[0];
          custom.add(rec.label, h.handedness, h.vec);
          rec.remaining -= 1;
          show({
            gesture: rec.label,
            status: `Recording… ${RECORD_FRAMES - rec.remaining}/${RECORD_FRAMES}`,
            confidence: 100,
            source: "custom",
          });
          if (rec.remaining <= 0) {
            custom.save();
            recordRef.current = null;
            setCustomList(custom.summary());
            setRecording("");
            stabilizer.reset();
            lastStableRef.current = "";
            show({ status: "Saved – try your gesture!" });
          }
        } else if (out.hands.length === 0) {
          stabilizer.push("");
          // allow the same gesture to be added again once the hand has left the frame
          if (stabilizer.buf.every((l) => !l)) {
            lastStableRef.current = "";
            stableRef.current = { label: "", since: 0 };
          }
          if (!rec) show({ gesture: "Show Gesture", status: "Waiting...", confidence: 0, source: "none" });
        } else if (!rec) {
          const stable = stabilizer.push(out.label, out.confidence);
          if (stable) {
            onStable(stable, now);
            show({
              gesture: stable,
              status: "Recognized",
              confidence: Math.round(out.confidence * 100),
              source: out.source,
            });
          } else {
            show({
              gesture: "Detecting…",
              status: "Hold the pose steady",
              confidence: Math.round(out.confidence * 100),
              source: "none",
            });
          }
        }
      }

      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [engine, stabilizer, custom]);

  // ── sentence helpers ─────────────────────────────────────────────────────
  const speakSentence = () => speakText(sentence.join(" "));
  const copySentence = () => {
    if (navigator.clipboard) navigator.clipboard.writeText(sentence.join(" ")).catch(() => {});
  };

  // ── custom gesture helpers ───────────────────────────────────────────────
  const startRecording = () => {
    const name = customName.trim().toUpperCase();
    if (!name || !ready || recordRef.current) return;
    recordRef.current = { label: name, remaining: RECORD_FRAMES };
    setRecording(name);
  };
  const deleteCustom = (label) => {
    custom.remove(label);
    setCustomList(custom.summary());
  };
  const clearCustom = () => {
    custom.clear();
    setCustomList([]);
  };

  // ── gesture library filtering ────────────────────────────────────────────
  const visibleGestures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GESTURES.filter(
      (g) =>
        (category === "All" || g.category === category) &&
        (!q || g.id.toLowerCase().includes(q) || g.how.toLowerCase().includes(q))
    );
  }, [query, category]);

  const activeId = GESTURE_BY_ID[gesture] ? gesture : "";


  return (
    <>
      <Navbar />

      <main className="backdrop">
        <div className="container-x pb-8 pt-14">
          {/* Header */}
          <div className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="eyebrow">Translator</p>
              <h1 className="display mt-4 text-5xl sm:text-6xl">
                Sign it. <em className="text-accent">Hear it.</em>
              </h1>
              <p className="mt-4 max-w-xl text-muted">
                Real-time gesture translation across {TOTAL_GESTURES} gestures. Allow camera access,
                then hold a pose steady.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start rounded-full border border-edge bg-panel px-4 py-2 text-sm md:self-auto">
              <span
                className={`h-2 w-2 rounded-full ${ready ? "bg-ok" : "animate-pulse bg-accent"}`}
              />
              <span className="text-muted">{ready ? "Model ready" : "Loading model…"}</span>
            </div>
          </div>

          {/* Main */}
          <div className="grid gap-6 lg:grid-cols-5">
            {/* Camera */}
            <section className="card p-5 sm:p-6 lg:col-span-3">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2.5 text-lg font-medium">
                  <FiCamera className="text-accent" /> Live camera
                </h2>

                <div className="flex gap-2">
                  <button
                    onClick={() => setShowSkeleton((v) => !v)}
                    className="btn btn-ghost !px-4 !py-2"
                    title="Show / hide hand skeleton"
                  >
                    {showSkeleton ? <FiEye /> : <FiEyeOff />}
                    Skeleton
                  </button>
                  <button
                    onClick={() => setMuted((v) => !v)}
                    className="btn btn-ghost !px-4 !py-2"
                    title="Mute / unmute voice"
                  >
                    {muted ? <FiVolumeX /> : <FiVolume2 />}
                    {muted ? "Muted" : "Voice on"}
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-edge bg-black">
                <Webcam
                  ref={webcamRef}
                  audio={false}
                  mirrored={true}
                  videoConstraints={{ width: 640, height: 480, frameRate: { ideal: 30, max: 30 }, facingMode: "user" }}
                  onUserMedia={() => setCameraError("")}
                  onUserMediaError={() =>
                    setCameraError("Camera unavailable – allow camera access in your browser and reload.")
                  }
                  className="block w-full"
                />
                <canvas
                  ref={canvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  style={{ transform: "scaleX(-1)" }}
                />

                {/* live label */}
                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-xs text-white/80 backdrop-blur">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${handsSeen > 0 ? "bg-ok" : "bg-faint"}`}
                  />
                  {handsSeen === 0 ? "No hands detected" : `${handsSeen} hand${handsSeen > 1 ? "s" : ""} detected`}
                </div>
              </div>

              {cameraError && (
                <p className="mt-4 rounded-xl border border-bad/30 bg-bad/10 p-4 text-sm text-bad">
                  {cameraError}
                </p>
              )}
            </section>

            {/* Right column */}
            <div className="flex flex-col gap-6 lg:col-span-2">
              {/* Output */}
              <section className="card p-5 sm:p-6">
                <h2 className="mb-5 flex items-center gap-2.5 text-lg font-medium">
                  <FiMic className="text-accent" /> Translation
                </h2>

                <div className="rounded-2xl border border-edge bg-canvas px-6 py-8 text-center">
                  <div className="h-14 text-5xl">{GESTURE_BY_ID[gesture]?.emoji || ""}</div>
                  <h3 className="display mt-2 break-words text-5xl text-fg">{gesture}</h3>

                  <p className="mt-3 text-sm text-muted">{status}</p>
                  <p className="mt-1 h-4 text-xs text-accent">
                    {SOURCE_LABEL[source] ? `via ${SOURCE_LABEL[source]}` : ""}
                  </p>

                  <div className="mt-6 text-left">
                    <div className="mb-2 flex justify-between text-xs text-faint">
                      <span className="uppercase tracking-wider">Confidence</span>
                      <span className="tabular-nums text-muted">{confidence}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-edge">
                      <div
                        className="h-full rounded-full bg-accent transition-all duration-500"
                        style={{ width: `${confidence}%` }}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Sentence builder */}
              <section className="card p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-medium">Sentence</h2>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={autoAdd}
                      onChange={(e) => setAutoAdd(e.target.checked)}
                      className="h-4 w-4 accent-[#d9b97a]"
                    />
                    Auto-add recognised gestures
                  </label>
                </div>

                <div className="flex min-h-24 flex-wrap items-start gap-2 rounded-2xl border border-edge bg-canvas p-4">
                  {sentence.length === 0 ? (
                    <span className="text-sm text-faint">
                      Recognised gestures will build a sentence here…
                    </span>
                  ) : (
                    sentence.map((w, i) => (
                      <span
                        key={i}
                        className="rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-sm font-medium text-accent-soft"
                      >
                        {w}
                      </span>
                    ))
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={speakSentence} disabled={sentence.length === 0} className="btn btn-primary !px-4">
                    <FiPlay /> Speak
                  </button>
                  <button
                    onClick={() => setSentence((s) => s.slice(0, -1))}
                    disabled={sentence.length === 0}
                    className="btn btn-ghost !px-4"
                  >
                    <FiCornerUpLeft /> Undo
                  </button>
                  <button onClick={copySentence} disabled={sentence.length === 0} className="btn btn-ghost !px-4">
                    <FiCopy /> Copy
                  </button>
                  <button
                    onClick={() => setSentence([])}
                    disabled={sentence.length === 0}
                    className="btn btn-ghost !px-4"
                  >
                    <FiTrash2 /> Clear
                  </button>
                </div>
              </section>
            </div>
          </div>

          {/* Gesture library */}
          <section className="card mt-6 p-5 sm:p-8">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Library</p>
                <h2 className="display mt-3 text-4xl">Supported gestures</h2>
                <p className="mt-2 text-sm text-muted">
                  Tap a card to hear the word. The one you are making lights up.
                </p>
              </div>
              <span className="rounded-full border border-edge px-4 py-1.5 text-sm text-muted">
                {TOTAL_GESTURES} gestures
              </span>
            </div>

            <div className="relative mb-4">
              <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search gestures (e.g. water, thumb, pinky)…"
                className="input !pl-11"
              />
            </div>

            <div className="mb-7 flex flex-wrap gap-2">
              {["All", ...CATEGORIES].map((c) => (
                <button key={c} onClick={() => setCategory(c)} data-active={category === c} className="chip">
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {visibleGestures.map((g) => (
                <button
                  key={g.id}
                  onClick={() => speakText(g.id)}
                  className={`relative rounded-2xl border p-5 text-center transition duration-300 hover:-translate-y-0.5 ${
                    activeId === g.id
                      ? "border-accent bg-accent/10 shadow-[0_0_0_1px_var(--color-accent)]"
                      : "border-edge bg-canvas hover:border-accent/40 hover:bg-raised"
                  }`}
                >
                  <span className="absolute right-3 top-3 rounded-full border border-edge px-2 py-0.5 text-[10px] uppercase tracking-wider text-faint">
                    {TYPE_BADGE[g.type]}
                  </span>
                  <div className="mt-3 text-4xl">{g.emoji}</div>
                  <h3 className="mt-4 text-sm font-medium">{g.id}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-muted">{g.how}</p>
                </button>
              ))}
              {visibleGestures.length === 0 && (
                <p className="col-span-full py-10 text-center text-muted">No gestures match your search.</p>
              )}
            </div>

            <p className="mt-7 rounded-xl border border-edge bg-canvas p-4 text-center text-sm text-muted">
              Show your hand clearly, well lit, about an arm’s length from the camera. Hold still for a
              moment – or move, for wave / circle gestures.
            </p>
          </section>

          {/* Custom gesture trainer */}
          <section className="card mt-6 p-5 sm:p-8">
            <p className="eyebrow">Personalise</p>
            <h2 className="display mt-3 text-4xl">Teach SignSpeak your own gesture</h2>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
              Hand shapes differ from person to person. Record 30 quick samples of any pose and give it
              a word. Use the same name as a built-in gesture to calibrate it to your hand, or invent a
              brand-new one. Everything is stored only in your browser.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <input
                list="gesture-names"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Word for this gesture, e.g. MEDICINE"
                className="input min-w-64 flex-1"
              />
              <datalist id="gesture-names">
                {GESTURES.map((g) => (
                  <option key={g.id} value={g.id} />
                ))}
              </datalist>

              <button
                onClick={startRecording}
                disabled={!customName.trim() || !ready || !!recording}
                className="btn btn-primary btn-lg"
              >
                <FiPlus /> {recording ? `Recording ${recording}…` : "Record 30 samples"}
              </button>
            </div>

            <p className="mt-3 text-xs text-faint">
              Tip: hold the pose in front of the camera and tilt it slightly while recording.
            </p>

            {customList.length > 0 && (
              <div className="mt-6 border-t border-edge pt-6">
                <div className="flex flex-wrap gap-2">
                  {customList.map((c) => (
                    <span
                      key={c.label}
                      className="flex items-center gap-3 rounded-full border border-edge bg-canvas py-1.5 pl-4 pr-2"
                    >
                      <span className="text-sm font-medium">{c.label}</span>
                      <span className="text-xs text-faint">{c.count} samples</span>
                      <button
                        onClick={() => deleteCustom(c.label)}
                        className="grid h-7 w-7 place-items-center rounded-full text-muted transition hover:bg-raised hover:text-fg"
                        aria-label={`Delete ${c.label}`}
                      >
                        <FiTrash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <button
                  onClick={clearCustom}
                  className="mt-4 text-xs text-faint underline-offset-4 transition hover:text-fg hover:underline"
                >
                  Remove all custom gestures
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </>
  );
};

export default Translator;