import { useEffect } from "react";
import logo from "../../assets/logos/xp-logo.webp";

export default function ScreenOverlay({ mode, setMode, minutes }) {
  useEffect(() => {
    if (!minutes || mode) return;
    let timer;
    function reset() {
      clearTimeout(timer);
      timer = setTimeout(() => setMode("saver"), minutes * 60000);
    }
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];
    reset();
    events.forEach(name => window.addEventListener(name, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach(name => window.removeEventListener(name, reset));
    };
  }, [minutes, mode, setMode]);

  useEffect(() => {
    if (!mode) return;
    const dismiss = e => {
      if (e.type === "keydown") {
        e.preventDefault();
        e.stopPropagation();
      }
      setMode(null);
    };
    window.addEventListener("keydown", dismiss, true);
    if (mode === "saver") window.addEventListener("mousemove", dismiss);
    return () => {
      window.removeEventListener("keydown", dismiss, true);
      window.removeEventListener("mousemove", dismiss);
    };
  }, [mode, setMode]);

  if (!mode) return null;
  return <button className={`screen-overlay ${mode}`} onClick={() => setMode(null)} aria-label="Return to desktop">
    {mode === "saver" ? <span><b><img src={logo} alt="" />AngeloLucaci<sup>xp</sup></b></span> :
      <span>*** STOP 0x0000CAFE<br /><br />COFFEE_SUPPLY_EXHAUSTED<br /><br />
        A problem has been detected. The developer attempted to center a div before breakfast.
        <br /><br />Your desktop is safe. Press any key or tap to resume.</span>}
  </button>;
}
