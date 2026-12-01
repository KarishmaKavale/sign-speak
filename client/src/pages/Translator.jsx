import Navbar from "../components/Navbar";
import Webcam from "react-webcam";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DrawingUtils,
  FilesetResolver,
  GestureRecognizer,
} from "@mediapipe/tasks-vision";
import {
  FaBackspace,
  FaCamera,
  FaCopy,
  FaEye,
  FaEyeSlash,
  FaMicrophoneAlt,
  FaPlay,
  FaPlus,
  FaSearch,
  FaTrash,
  FaVolumeMute,
  FaVolumeUp,
} from "react-icons/fa";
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
                  color: "#22d3ee",
                  lineWidth: 3,
                });
                ov.du.drawLandmarks(lm, { color: "#c084fc", lineWidth: 1, radius: 3 });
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

      <div className="min-h-screen relative overflow-hidden bg-slate-950 text-white px-6 py-10">
        {/* Background */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500 rounded-full blur-3xl opacity-20"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500 rounded-full blur-3xl opacity-20"></div>

        <div className="relative z-10 max-w-7xl mx-auto">
          {/* Header */}
          <div className="text-center mb-12">
            <h1 className="text-6xl font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
              SignSpeak Translator
            </h1>

            <p className="text-gray-300 mt-4 text-xl">
              AI-powered real-time gesture translation · {TOTAL_GESTURES} gestures
            </p>
          </div>

          {/* Main */}
          <div className="grid lg:grid-cols-2 gap-10">
            {/* Camera */}
            <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
              <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
                <div className="flex items-center gap-4">
                  <FaCamera className="text-3xl text-cyan-400" />
                  <h2 className="text-3xl font-bold">Live Camera</h2>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setShowSkeleton((v) => !v)}
                    className="px-4 py-2 rounded-full bg-white/10 border border-white/20 hover:border-cyan-400/50 transition flex items-center gap-2 text-sm"
                    title="Show / hide hand skeleton"
                  >
                    {showSkeleton ? <FaEye /> : <FaEyeSlash />}
                    Skeleton
                  </button>
                  <button
                    onClick={() => setMuted((v) => !v)}
                    className="px-4 py-2 rounded-full bg-white/10 border border-white/20 hover:border-cyan-400/50 transition flex items-center gap-2 text-sm"
                    title="Mute / unmute voice"
                  >
                    {muted ? <FaVolumeMute /> : <FaVolumeUp />}
                    {muted ? "Muted" : "Voice on"}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Webcam
                  ref={webcamRef}
                  audio={false}
                  mirrored={true}
                  videoConstraints={{ width: 640, height: 480, frameRate: { ideal: 30, max: 30 }, facingMode: "user" }}
                  onUserMedia={() => setCameraError("")}
                  onUserMediaError={() =>
                    setCameraError("Camera unavailable – allow camera access in your browser and reload.")
                  }
                  className="w-full rounded-3xl border border-white/10"
                />
                <canvas
                  ref={canvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none rounded-3xl"
                  style={{ transform: "scaleX(-1)" }}
                />
              </div>

              {cameraError && (
                <p className="mt-4 text-red-300 bg-red-500/10 border border-red-400/30 rounded-2xl p-4">
                  {cameraError}
                </p>
              )}

              <div className="mt-4 flex justify-between text-sm text-gray-400">
                <span>
                  {handsSeen === 0 ? "No hands detected" : `${handsSeen} hand${handsSeen > 1 ? "s" : ""} detected`}
                </span>
                <span>{ready ? "Model ready" : "Loading model…"}</span>
              </div>
            </div>

            {/* Right */}
            <div className="flex flex-col gap-8">
              {/* Output */}
              <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
                <div className="flex items-center gap-4 mb-6">
                  <FaMicrophoneAlt className="text-3xl text-green-400" />
                  <h2 className="text-3xl font-bold">Translation Output</h2>
                </div>

                <div className="bg-gradient-to-br from-white/10 to-white/5 rounded-3xl p-10 text-center border border-white/10">
                  <div className="text-6xl mb-2 h-16">{GESTURE_BY_ID[gesture]?.emoji || ""}</div>
                  <h3 className="text-5xl font-bold">{gesture}</h3>

                  <p className="text-gray-300 mt-4">{status}</p>
                  {SOURCE_LABEL[source] && (
                    <p className="text-xs text-cyan-300 mt-1">via {SOURCE_LABEL[source]}</p>
                  )}

                  <div className="mt-6">
                    <div className="flex justify-between text-sm text-gray-400 mb-2">
                      <span>Confidence</span>
                      <span>{confidence}%</span>
                    </div>

                    <div className="w-full h-4 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all duration-500"
                        style={{ width: `${confidence}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Sentence builder */}
              <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                  <h2 className="text-3xl font-bold">Sentence</h2>
                  <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAdd}
                      onChange={(e) => setAutoAdd(e.target.checked)}
                      className="accent-cyan-400"
                    />
                    Auto-add recognized gestures
                  </label>
                </div>

                <div className="min-h-20 rounded-2xl bg-slate-900/60 border border-white/10 p-4 flex flex-wrap gap-2 items-start">
                  {sentence.length === 0 ? (
                    <span className="text-gray-500">
                      Recognized gestures will build a sentence here…
                    </span>
                  ) : (
                    sentence.map((w, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 font-semibold"
                      >
                        {w}
                      </span>
                    ))
                  )}
                </div>

                <div className="flex gap-3 mt-4 flex-wrap">
                  <button
                    onClick={speakSentence}
                    disabled={sentence.length === 0}
                    className="px-5 py-2 rounded-full bg-gradient-to-r from-cyan-500 to-purple-500 font-semibold flex items-center gap-2 disabled:opacity-40"
                  >
                    <FaPlay /> Speak
                  </button>
                  <button
                    onClick={() => setSentence((s) => s.slice(0, -1))}
                    disabled={sentence.length === 0}
                    className="px-5 py-2 rounded-full bg-white/10 border border-white/20 flex items-center gap-2 disabled:opacity-40"
                  >
                    <FaBackspace /> Undo
                  </button>
                  <button
                    onClick={copySentence}
                    disabled={sentence.length === 0}
                    className="px-5 py-2 rounded-full bg-white/10 border border-white/20 flex items-center gap-2 disabled:opacity-40"
                  >
                    <FaCopy /> Copy
                  </button>
                  <button
                    onClick={() => setSentence([])}
                    disabled={sentence.length === 0}
                    className="px-5 py-2 rounded-full bg-white/10 border border-white/20 flex items-center gap-2 disabled:opacity-40"
                  >
                    <FaTrash /> Clear
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Gesture library */}
          <div className="mt-10 bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
            <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
              <div>
                <h2 className="text-3xl font-bold">Supported Gestures</h2>
                <p className="text-gray-300 mt-2">
                  Tap a card to hear the word. The one you are making lights up.
                </p>
              </div>

              <div className="px-4 py-2 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 font-semibold">
                {TOTAL_GESTURES} Gestures
              </div>
            </div>

            <div className="relative mb-5">
              <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search gestures (e.g. water, thumb, pinky)…"
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-900/60 border border-white/10 focus:border-cyan-400/60 outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2 mb-8">
              {["All", ...CATEGORIES].map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`px-4 py-1.5 rounded-full text-sm border transition ${
                    category === c
                      ? "bg-cyan-500/30 border-cyan-400/60 text-cyan-200"
                      : "bg-white/5 border-white/15 text-gray-300 hover:border-cyan-400/40"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
              {visibleGestures.map((g) => (
                <button
                  key={g.id}
                  onClick={() => speakText(g.id)}
                  className={`group relative overflow-hidden rounded-3xl bg-gradient-to-br from-white/10 to-white/5 border p-5 text-center hover:scale-105 transition-all duration-300 shadow-xl ${
                    activeId === g.id
                      ? "border-cyan-400 ring-2 ring-cyan-400/60 scale-105"
                      : "border-white/10 hover:border-cyan-400/40"
                  }`}
                >
                  <span className="absolute top-3 right-3 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200">
                    {TYPE_BADGE[g.type]}
                  </span>
                  <div className="text-5xl mb-3 mt-2">{g.emoji}</div>
                  <h3 className="text-lg font-bold">{g.id}</h3>
                  <p className="text-xs text-gray-400 mt-2 leading-5">{g.how}</p>
                  <div className="mt-3 h-1 w-12 mx-auto rounded-full bg-gradient-to-r from-cyan-400 to-purple-400"></div>
                </button>
              ))}
              {visibleGestures.length === 0 && (
                <p className="col-span-full text-center text-gray-400 py-10">
                  No gestures match your search.
                </p>
              )}
            </div>

            <div className="mt-8 rounded-2xl bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-white/10 p-5 text-center">
              <p className="text-gray-300">
                Show your hand clearly, well lit, about an arm’s length from the camera.
                Hold still for a moment – or move, for wave / circle gestures.
              </p>
            </div>
          </div>

          {/* Custom gesture trainer */}
          <div className="mt-10 bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
            <h2 className="text-3xl font-bold">Teach SignSpeak Your Own Gesture</h2>
            <p className="text-gray-300 mt-2 max-w-3xl">
              Hand shapes differ from person to person. Record 30 quick samples of any pose and
              give it a word. Use the same name as a built-in gesture to calibrate it to your hand,
              or invent a brand-new one. Everything is stored only in your browser.
            </p>

            <div className="flex flex-wrap gap-3 mt-6">
              <input
                list="gesture-names"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Word for this gesture, e.g. MEDICINE"
                className="flex-1 min-w-64 px-4 py-3 rounded-2xl bg-slate-900/60 border border-white/10 focus:border-cyan-400/60 outline-none"
              />
              <datalist id="gesture-names">
                {GESTURES.map((g) => (
                  <option key={g.id} value={g.id} />
                ))}
              </datalist>

              <button
                onClick={startRecording}
                disabled={!customName.trim() || !ready || !!recording}
                className="px-6 py-3 rounded-full bg-gradient-to-r from-cyan-500 to-purple-500 font-semibold flex items-center gap-2 disabled:opacity-40"
              >
                <FaPlus /> {recording ? `Recording ${recording}…` : "Record 30 samples"}
              </button>
            </div>

            <p className="text-sm text-gray-400 mt-3">
              Tip: hold the pose in front of the camera and tilt it slightly while recording.
            </p>

            {customList.length > 0 && (
              <div className="mt-6">
                <div className="flex flex-wrap gap-3">
                  {customList.map((c) => (
                    <span
                      key={c.label}
                      className="px-4 py-2 rounded-full bg-purple-500/20 border border-purple-400/30 flex items-center gap-3"
                    >
                      <span className="font-semibold">{c.label}</span>
                      <span className="text-xs text-purple-200">{c.count} samples</span>
                      <button
                        onClick={() => deleteCustom(c.label)}
                        className="text-purple-200 hover:text-white"
                        aria-label={`Delete ${c.label}`}
                      >
                        <FaTrash />
                      </button>
                    </span>
                  ))}
                </div>
                <button onClick={clearCustom} className="mt-4 text-sm text-gray-400 underline">
                  Remove all custom gestures
                </button>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="text-center mt-14">
            <p className="text-2xl font-semibold text-gray-300">💙 Giving gestures a voice</p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Translator;
