import { NavLink } from "react-router-dom";

const linkClass = ({ isActive }) =>
  `transition hover:text-cyan-300 ${isActive ? "text-cyan-400 font-semibold" : ""}`;

const Navbar = () => {
  return (
    <nav className="bg-gray-900 text-white px-8 py-4 flex justify-between items-center">
      <h1 className="text-2xl font-bold">SignSpeak</h1>

      <div className="flex gap-6">
        <NavLink to="/" end className={linkClass}>
          Home
        </NavLink>
        <NavLink to="/translator" className={linkClass}>
          Translator
        </NavLink>
        <NavLink to="/about" className={linkClass}>
          About
        </NavLink>
      </div>
    </nav>
  );
};

export default Navbar;
