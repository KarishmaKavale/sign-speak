import { useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { CATEGORIES, GESTURES, TOTAL_GESTURES } from "../utils/gestureCatalog";

const TYPE_BADGE = { static: "Hold", dynamic: "Move", two: "2 hands" };

const Home = () => {
  const [category, setCategory] = useState("All");

  const visible = GESTURES.filter((g) => category === "All" || g.category === category);

  return (
    <>
      <Navbar />

      <div className="min-h-screen relative overflow-hidden bg-slate-950 text-white px-6 py-12">
        {/* Animated Background */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500 rounded-full blur-3xl opacity-20 animate-pulse"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500 rounded-full blur-3xl opacity-20 animate-pulse"></div>

        <div className="relative z-10">
          <div className="max-w-6xl mx-auto text-center">
            <h1 className="text-6xl font-extrabold">
              Welcome to{" "}
              <span className="bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
                SignSpeak
              </span>
            </h1>

            <p className="text-xl text-gray-300 mt-6 max-w-3xl mx-auto leading-9">
              Empowering communication for non-verbal individuals
              through real-time AI-powered hand gesture recognition.
            </p>

            <Link
              to="/translator"
              className="inline-block mt-10 px-10 py-4 rounded-full text-xl font-bold bg-gradient-to-r from-cyan-500 to-purple-500 hover:scale-105 transition shadow-2xl"
            >
              Start Translating →
            </Link>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-16 max-w-4xl mx-auto">
              {[
                [`${TOTAL_GESTURES}`, "Gestures"],
                ["2", "Hands supported"],
                ["Live", "Voice output"],
                ["Custom", "Train your own"],
              ].map(([big, small]) => (
                <div
                  key={small}
                  className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl p-6"
                >
                  <div className="text-4xl font-extrabold text-cyan-300">{big}</div>
                  <div className="text-gray-300 mt-1">{small}</div>
                </div>
              ))}
            </div>

            <h2 className="text-4xl font-bold mt-20 mb-8">Supported Gestures</h2>

            <div className="flex flex-wrap gap-2 justify-center mb-10">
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

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {visible.map((gesture) => (
                <div
                  key={gesture.id}
                  className="relative bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl p-6 hover:scale-105 transition duration-300"
                >
                  <span className="absolute top-3 right-3 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200">
                    {TYPE_BADGE[gesture.type]}
                  </span>
                  <div className="text-6xl mb-3 mt-2">{gesture.emoji}</div>

                  <h3 className="text-xl font-bold">{gesture.id}</h3>
                  <p className="text-sm text-gray-400 mt-2">{gesture.how}</p>
                </div>
              ))}
            </div>

            <div className="mt-20">
              <p className="text-2xl font-semibold text-gray-300">
                💙 Breaking communication barriers with technology
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Home;
