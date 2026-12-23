import { useEffect, useState } from "react";
import { getDesktopPoint } from "../utils/desktopTransform";

export default function useWindowDrag(position, setPosition, maximized) {
  const [offset, setOffset] = useState(null);

  useEffect(() => {
    if (!offset) return;
    const move = event => {
      const point = getDesktopPoint(event);
      setPosition({
        x: Math.max(0, Math.min(window.innerWidth - 120, point.x - offset.x)),
        y: Math.max(0, Math.min(window.innerHeight - 60, point.y - offset.y)),
      });
    };
    const stop = () => setOffset(null);
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", stop);
    window.addEventListener("blur", stop);
    return () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", stop);
      window.removeEventListener("blur", stop);
    };
  }, [offset, setPosition]);

  return event => {
    if (maximized || event.button || event.target.closest("button")) return;
    event.preventDefault();
    const point = getDesktopPoint(event);
    setOffset({ x: point.x - position.x, y: point.y - position.y });
  };
}
