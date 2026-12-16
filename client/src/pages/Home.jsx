import { useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { CATEGORIES, GESTURES, TOTAL_GESTURES } from "../utils/gestureCatalog";
import {
  FiArrowRight,
  FiCamera,
  FiMic,
  FiUsers,
  FiZap,
} from "react-icons/fi";

const TYPE_BADGE = {
  static: "Hold",
  dynamic: "Move",
  two: "2 hands",
};

const Home = () => {
  const [category, setCategory] = useState("All");

  const visible = GESTURES.filter(
    (g) => category === "All" || g.category === category
  );

  const stats = [
    { value: TOTAL_GESTURES, label: "Gestures", icon: FiZap },
    { value: "2", label: "Hands supported", icon: FiUsers },
    { value: "Live", label: "Voice output", icon: FiMic },
    { value: "Custom", label: "Train your own", icon: FiCamera },
  ];

  return (
    <>
      <Navbar />

      <main className="backdrop min-h-screen">
        <div className="container-x pb-16 pt-16">

          {/* Hero */}
          <section className="py-12 text-center">
            <p className="eyebrow">Communication without barriers</p>

            <h1 className="display mt-5 text-5xl sm:text-7xl">
              Every gesture.
              <br />
              <em className="text-accent">A voice of its own.</em>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-muted">
              SignSpeak transforms hand gestures into meaningful text and
              speech using real-time AI-powered recognition.
            </p>

            <div className="mt-9 flex flex-wrap justify-center gap-4">
              <Link to="/translator" className="btn btn-primary btn-lg">
                Start translating <FiArrowRight />
              </Link>

              <a href="#gestures" className="btn btn-ghost btn-lg">
                Explore gestures
              </a>
            </div>
          </section>

          {/* Stats */}
          <section className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map(({ value, label, icon: Icon }) => (
              <div key={label} className="card p-6">
                <Icon className="mb-5 text-2xl text-accent" />
                <h2 className="display text-3xl text-fg">{value}</h2>
                <p className="mt-2 text-sm text-muted">{label}</p>
              </div>
            ))}
          </section>

          {/* Gesture library */}
          <section id="gestures" className="mt-24 scroll-mt-24">
            <div className="mb-9 text-center">
              <p className="eyebrow">Gesture library</p>
              <h2 className="display mt-3 text-4xl sm:text-5xl">
                Learn the language of <em className="text-accent">gestures.</em>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-muted">
                Explore the gestures supported by SignSpeak and discover how
                each movement communicates a message.
              </p>
            </div>

            {/* Categories */}
            <div className="mb-9 flex flex-wrap justify-center gap-2">
              {["All", ...CATEGORIES].map((item) => (
                <button
                  key={item}
                  onClick={() => setCategory(item)}
                  className={`chip ${
                    category === item ? "chip-active" : ""
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            {/* Gesture cards */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {visible.map((gesture) => (
                <article
                  key={gesture.id}
                  className="card group relative p-5 transition duration-300 hover:-translate-y-1"
                >
                  <span className="absolute right-4 top-4 rounded-full border border-edge px-2.5 py-1 text-[10px] uppercase tracking-wider text-accent">
                    {TYPE_BADGE[gesture.type]}
                  </span>

                  <div className="mb-5 mt-5 text-5xl">
                    {gesture.emoji}
                  </div>

                  <h3 className="text-lg font-semibold text-fg">
                    {gesture.id}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-muted">
                    {gesture.how}
                  </p>
                </article>
              ))}
            </div>

            {visible.length === 0 && (
              <p className="py-12 text-center text-muted">
                No gestures found in this category.
              </p>
            )}
          </section>

          {/* CTA */}
          <section className="card mt-24 px-6 py-14 text-center sm:px-12">
            <p className="eyebrow">Experience SignSpeak</p>
            <h2 className="display mt-4 text-4xl sm:text-5xl">
              Give your gestures <em className="text-accent">a voice.</em>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-muted">
              Open the camera, make a gesture, and let SignSpeak translate
              your movements into communication.
            </p>

            <Link
              to="/translator"
              className="btn btn-primary btn-lg mt-8"
            >
              Try the translator <FiArrowRight />
            </Link>
          </section>
        </div>
      </main>

      <Footer />
    </>
  );
};

export default Home;