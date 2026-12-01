
import Navbar from "../components/Navbar";
import Webcam from "react-webcam";
import { useEffect, useRef, useState } from "react";
import {
  FilesetResolver,
  GestureRecognizer,
} from "@mediapipe/tasks-vision";

import {
  FaCamera,
  FaMicrophoneAlt,
  FaHandPaper,
  FaThumbsUp,
  FaThumbsDown,
  FaHandPointUp,
  FaStopCircle,
} from "react-icons/fa";

import { speakText } from "../utils/speechUtils";

const NEW_MODEL_URL =
  "https://teachablemachine.withgoogle.com/models/qL9kYQTfP/";



const customGestureMap = {
  sorry: "SORRY",
  goodmorning: "GOOD MORNING",
  eat: "EAT",
  mynameis: "MY NAME IS",
  howareyou: "HOW ARE YOU",
  good: "GOOD",
  bad: "BAD",
  
  fine: "FINE",
  ok: "OK",
};

const normalize = (name = "") =>
  name.toLowerCase().trim().replace(/[\s_-]/g, "");

const Translator = () => {
  const webcamRef = useRef(null);

  const recognizerRef = useRef(null);
  const newModelRef = useRef(null);
  const pleaseModelRef = useRef(null);

  // Shared output tracking
  const activeGestureRef = useRef("");
  const activeSourceRef = useRef("");
  const lastSpokenRef = useRef("");

  // MediaPipe tracking
  const mpCandidateRef = useRef("");
  const mpCountRef = useRef(0);
  const mpEmptyRef = useRef(0);
  const mpActiveRef = useRef(false);

  // New model tracking
  const customCandidateRef = useRef("");
  const customCountRef = useRef(0);
  const customEmptyRef = useRef(0);
  const customActiveRef = useRef(false);

  // PLEASE tracking
  const pleaseCountRef = useRef(0);
  const pleaseEmptyRef = useRef(0);
  const pleaseActiveRef = useRef(false);

  // Prevent overlapping model predictions
  const tmPredictingRef = useRef(false);

  const [gesture, setGesture] = useState("Loading...");
  const [status, setStatus] = useState("Initializing...");
  const [confidence, setConfidence] = useState(0);

  const mapMediaPipeGesture = (name) => {
    const map = {
      Open_Palm: "HELLO",
      Closed_Fist: "STOP",
      Pointing_Up: "HELP",
      Thumb_Up: "YES",
      Thumb_Down: "NO",
      Victory: "THANK YOU",
      ILoveYou: "I LOVE YOU",
    };

    return map[name] || "";
  };

  // MediaPipe has the highest priority.
  // PLEASE has priority over the new custom model.
  const sourcePriority = {
    custom: 1,
    please: 2,
    mediapipe: 3,
  };

  const activateGesture = (label, source, score) => {
    const currentSource = activeSourceRef.current;

    if (
      currentSource &&
      currentSource !== source &&
      sourcePriority[currentSource] > sourcePriority[source]
    ) {
      return;
    }

    if (
      activeGestureRef.current !== label ||
      activeSourceRef.current !== source
    ) {
      activeGestureRef.current = label;
      activeSourceRef.current = source;

      setGesture(label);
      setStatus(
        source === "mediapipe"
          ? "Recognized by MediaPipe"
          : source === "please"
            ? "Recognized by PLEASE model"
            : "Recognized by custom model"
      );

      setConfidence(Math.round(score * 100));

      if (lastSpokenRef.current !== label) {
        speakText(label);
        lastSpokenRef.current = label;
      }
    } else {
      setConfidence(Math.round(score * 100));
    }
  };

  const clearGestureSource = (source) => {
    if (activeSourceRef.current === source) {
      activeGestureRef.current = "";
      activeSourceRef.current = "";
      lastSpokenRef.current = "";

      setGesture("Show Gesture");
      setStatus("Waiting...");
      setConfidence(0);
    }
  };

  // -----------------------------------------
  // LOAD ALL THREE MODELS
  // -----------------------------------------
  useEffect(() => {
    let cancelled = false;

    const loadModels = async () => {
      // Load Teachable Machine models in parallel
      const loadTMModels = async () => {
        try {
          if (!window.tmImage) {
            throw new Error(
              "Teachable Machine library not found. Check index.html."
            );
          }

          const [newModel, pleaseModel] = await Promise.all([
            window.tmImage.load(
              NEW_MODEL_URL + "model.json",
              NEW_MODEL_URL + "metadata.json"
            ),
            window.tmImage.load(
              PLEASE_MODEL_URL + "model.json",
              PLEASE_MODEL_URL + "metadata.json"
            ),
          ]);

          if (cancelled) return;

          newModelRef.current = newModel;
          pleaseModelRef.current = pleaseModel;

          console.log(
            "New gesture model classes:",
            newModel.getClassLabels()
          );

          console.log(
            "PLEASE model classes:",
            pleaseModel.getClassLabels()
          );
        } catch (error) {
          console.error("Teachable Machine loading error:", error);
        }
      };

      // Load MediaPipe independently
      const loadMPModel = async () => {
        try {
          const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
          );

          const recognizer =
            await GestureRecognizer.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
              },
              runningMode: "VIDEO",
              numHands: 1,
            });

          if (cancelled) {
            recognizer.close();
            return;
          }

          recognizerRef.current = recognizer;

          setGesture("Show Gesture");
          setStatus("Ready");
        } catch (error) {
          console.error("MediaPipe loading error:", error);
          setStatus("MediaPipe Initialization Failed");
        }
      };

      await Promise.all([loadTMModels(), loadMPModel()]);
    };

    loadModels();

    return () => {
      cancelled = true;

      recognizerRef.current?.close();

      recognizerRef.current = null;
      newModelRef.current = null;
      pleaseModelRef.current = null;
    };
  }, []);

  // -----------------------------------------
  // MEDIAPIPE: ORIGINAL SEVEN GESTURES
  // -----------------------------------------
  useEffect(() => {
    let active = true;
    let animationFrameId;
    let lastDetectionTime = 0;

    const detect = () => {
      if (!active) return;

      const now = performance.now();

      if (
        now - lastDetectionTime >= 100 &&
        recognizerRef.current &&
        webcamRef.current?.video?.readyState >= 2
      ) {
        lastDetectionTime = now;

        try {
          const results =
            recognizerRef.current.recognizeForVideo(
              webcamRef.current.video,
              now
            );

          const hasGesture =
            results.gestures?.[0]?.length > 0;

          if (hasGesture) {
            const top = results.gestures[0][0];

            const detected = mapMediaPipeGesture(
              top.categoryName
            );

            if (detected && top.score >= 0.70) {
              mpEmptyRef.current = 0;

              if (mpCandidateRef.current === detected) {
                mpCountRef.current += 1;
              } else {
                mpCandidateRef.current = detected;
                mpCountRef.current = 1;
              }

              if (mpCountRef.current >= 3) {
                mpActiveRef.current = true;

                activateGesture(
                  detected,
                  "mediapipe",
                  top.score
                );
              }
            } else {
              mpCandidateRef.current = "";
              mpCountRef.current = 0;
              mpEmptyRef.current += 1;
            }
          } else {
            mpCandidateRef.current = "";
            mpCountRef.current = 0;
            mpEmptyRef.current += 1;
          }

          if (mpEmptyRef.current >= 5) {
            mpActiveRef.current = false;
            mpCandidateRef.current = "";
            mpCountRef.current = 0;

            clearGestureSource("mediapipe");
          }
        } catch (error) {
          console.error("MediaPipe detection error:", error);
        }
      }

      animationFrameId = requestAnimationFrame(detect);
    };

    detect();

    return () => {
      active = false;
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  // -----------------------------------------
  // TEACHABLE MACHINE: NEW NINE GESTURES
  // AND PLEASE MODEL
  // -----------------------------------------
  useEffect(() => {
    let active = true;

    const detectTeachableMachine = async () => {
      if (
        !active ||
        !newModelRef.current ||
        !pleaseModelRef.current ||
        !webcamRef.current?.video ||
        webcamRef.current.video.readyState < 2 ||
        tmPredictingRef.current
      ) {
        return;
      }

      tmPredictingRef.current = true;

      try {
        const video = webcamRef.current.video;

        // Run both models sequentially through one prediction loop.
        const customPredictions =
          await newModelRef.current.predict(video);

        if (!active) return;

        const pleasePredictions =
          await pleaseModelRef.current.predict(video);

        if (!active) return;

        // ---------------------------------
        // NEW CUSTOM GESTURE MODEL
        // ---------------------------------
        const sorted = [...customPredictions].sort(
          (a, b) => b.probability - a.probability
        );

        const top = sorted[0];
        const second = sorted[1];

        const customLabel = customGestureMap[
          normalize(top?.className)
        ];

        const customScore = top?.probability ?? 0;
        const secondScore = second?.probability ?? 0;

        // No no_gesture class exists, so use a
        // high threshold and a margin over runner-up.
        const validCustom =
          customLabel &&
          customScore >= 0.82 &&
          customScore - secondScore >= 0.20;

        if (validCustom) {
          customEmptyRef.current = 0;

          if (customCandidateRef.current === customLabel) {
            customCountRef.current += 1;
          } else {
            customCandidateRef.current = customLabel;
            customCountRef.current = 1;
          }

          if (customCountRef.current >= 3) {
            customActiveRef.current = true;

            activateGesture(
              customLabel,
              "custom",
              customScore
            );
          }
        } else {
          customEmptyRef.current += 1;
          customCandidateRef.current = "";
          customCountRef.current = 0;
        }

        // Clear custom detection after uncertain predictions.
        if (customEmptyRef.current >= 3) {
          customActiveRef.current = false;
          customCandidateRef.current = "";
          customCountRef.current = 0;

          clearGestureSource("custom");
        }

        // ---------------------------------
        // OLD PLEASE MODEL
        // ---------------------------------
        const pleasePrediction = pleasePredictions.find(
          (item) => normalize(item.className) === "please"
        );

        const noGesturePrediction = pleasePredictions.find(
          (item) => normalize(item.className) === "nogesture"
        );

        const pleaseScore =
          pleasePrediction?.probability ?? 0;

        const noGestureScore =
          noGesturePrediction?.probability ?? 0;

        const validPlease =
          pleaseScore >= 0.90 &&
          (
            noGesturePrediction
              ? pleaseScore - noGestureScore >= 0.20
              : true
          );

        const neutralPlease =
          noGesturePrediction &&
          noGestureScore >= 0.80 &&
          noGestureScore > pleaseScore;

        if (validPlease) {
          pleaseEmptyRef.current = 0;
          pleaseCountRef.current += 1;
        } else if (
          neutralPlease ||
          pleaseScore < 0.60
        ) {
          pleaseCountRef.current = 0;
          pleaseEmptyRef.current += 1;
        } else {
          pleaseCountRef.current = 0;
          pleaseEmptyRef.current = 0;
        }

        // Require three consistent PLEASE predictions.
        if (
          pleaseCountRef.current >= 3 &&
          !pleaseActiveRef.current
        ) {
          pleaseActiveRef.current = true;

          activateGesture(
            "PLEASE",
            "please",
            pleaseScore
          );
        }

        // Release PLEASE after stable neutral predictions.
        if (
          pleaseEmptyRef.current >= 3 &&
          pleaseActiveRef.current
        ) {
          pleaseActiveRef.current = false;
          pleaseCountRef.current = 0;

          clearGestureSource("please");
        }
      } catch (error) {
        console.error(
          "Teachable Machine detection error:",
          error
        );
      } finally {
        tmPredictingRef.current = false;
      }
    };

    const intervalId = window.setInterval(
      detectTeachableMachine,
      450
    );

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const gestures = [
    { icon: <FaHandPaper />, label: "HELLO" },
    { icon: <FaThumbsUp />, label: "YES" },
    { icon: <FaThumbsDown />, label: "NO" },
    { icon: <FaHandPointUp />, label: "HELP" },
    { icon: <FaStopCircle />, label: "STOP" },
    { icon: "✌️", label: "THANK YOU" },
    { icon: "🤟", label: "I LOVE YOU" },
    { icon: "🙏", label: "PLEASE" },
    { icon: "🙇", label: "SORRY" },
    { icon: "🌅", label: "GOOD MORNING" },
    { icon: "🍽️", label: "EAT" },
    { icon: "👤", label: "MY NAME IS" },
    { icon: "😊", label: "HOW ARE YOU" },
    { icon: "👍", label: "GOOD" },
    { icon: "👎", label: "BAD" },
    { icon: "👌", label: "FINE" },
    { icon: "👌", label: "OK" },
  ];

  return (
    <>
      <Navbar />

      <div className="min-h-screen relative overflow-hidden bg-slate-950 text-white px-6 py-10">
        <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500 rounded-full blur-3xl opacity-20 animate-pulse"></div>

        <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500 rounded-full blur-3xl opacity-20 animate-pulse"></div>

        <div className="relative z-10 max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-6xl font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
              SignSpeak Translator
            </h1>

            <p className="text-gray-300 mt-4 text-xl">
              AI-powered real-time gesture translation
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-10">
            {/* Camera */}
            <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
              <div className="flex items-center gap-4 mb-6">
                <FaCamera className="text-3xl text-cyan-400" />
                <h2 className="text-3xl font-bold">
                  Live Camera
                </h2>
              </div>

              <Webcam
                ref={webcamRef}
                audio={false}
                mirrored={true}
                className="w-full rounded-3xl border border-white/10"
              />
            </div>

            {/* Translation and gestures */}
            <div className="flex flex-col gap-8">
              <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
                <div className="flex items-center gap-4 mb-6">
                  <FaMicrophoneAlt className="text-3xl text-green-400" />
                  <h2 className="text-3xl font-bold">
                    Translation Output
                  </h2>
                </div>

                <div className="bg-gradient-to-br from-white/10 to-white/5 rounded-3xl p-10 text-center border border-white/10">
                  <h3 className="text-5xl font-bold">
                    {gesture}
                  </h3>

                  <p className="text-gray-300 mt-4">
                    {status}
                  </p>

                  <div className="mt-6">
                    <div className="flex justify-between text-sm text-gray-400 mb-2">
                      <span>Confidence</span>
                      <span>{confidence}%</span>
                    </div>

                    <div className="w-full h-4 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all duration-300"
                        style={{
                          width: `${confidence}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-8">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h2 className="text-3xl font-bold">
                      Supported Gestures
                    </h2>

                    <p className="text-gray-300 mt-2">
                      AI-recognized communication gestures
                    </p>
                  </div>

                  <div className="px-4 py-2 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 font-semibold">
                    17 Gestures
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                  {gestures.map((g, index) => (
                    <div
                      key={index}
                      className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-white/10 to-white/5 border border-white/10 p-6 hover:scale-105 hover:border-cyan-400/40 transition-all duration-300 shadow-xl"
                    >
                      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 to-purple-500/10 opacity-0 group-hover:opacity-100 transition"></div>

                      <div className="relative z-10 text-center">
                        <div className="text-5xl mb-4 group-hover:scale-110 transition">
                          {g.icon}
                        </div>

                        <h3 className="text-lg font-bold">
                          {g.label}
                        </h3>

                        <div className="mt-3 h-1 w-12 mx-auto rounded-full bg-gradient-to-r from-cyan-400 to-purple-400"></div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-8 rounded-2xl bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-white/10 p-5 text-center">
                  <p className="text-gray-300">
                    Show your hand clearly in front of the camera
                    for better recognition.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="text-center mt-14">
            <p className="text-2xl font-semibold text-gray-300">
              💙 Giving gestures a voice
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Translator;
