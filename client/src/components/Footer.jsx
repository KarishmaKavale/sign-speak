import React from "react";

const Footer = () => {
  return (
    <footer className="border-t border-edge bg-panel">
      <div className="container-x flex flex-col items-center justify-between gap-3 py-6 text-center sm:flex-row sm:text-left">
        <p className="text-sm text-muted">© {new Date().getFullYear()} SignSpeak. All rights reserved.</p>
        <p className="text-sm text-muted">Giving gestures a voice.</p>
      </div>
    </footer>
  );
};

export default Footer;