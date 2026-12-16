import { Link, NavLink } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";

const linkClass = ({ isActive }) =>
  `text-sm transition-colors ${isActive ? "text-fg" : "text-muted hover:text-fg"}`;

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2.5" aria-label="SignSpeak home">
    <span className="grid h-8 w-8 place-items-center rounded-full border border-accent/40 bg-accent/10">
      <svg viewBox="0 0 24 24" className="h-4 w-4 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M5 14c0-4 2-9 7-9s7 5 7 9" />
        <path d="M8 18c1.2 1.2 2.4 1.8 4 1.8s2.8-.6 4-1.8" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    </span>
    <span className="font-display text-2xl leading-none tracking-tight">SignSpeak</span>
  </Link>
);

const Navbar = () => {
  return (
    <header className="sticky top-0 z-50 border-b border-edge/70 bg-canvas/75 backdrop-blur-xl">
      <nav className="container-x flex h-16 items-center justify-between">
        <Logo />

        <div className="flex items-center gap-7">
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/translator" className={linkClass}>
            Translator
          </NavLink>
          <Link to="/translator" className="btn btn-primary hidden sm:inline-flex">
            Open translator <FiArrowRight />
          </Link>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;