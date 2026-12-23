import { useState } from "react";
import minimizeIcon from "../../assets/icons/ui/window-controls/Minimize.webp";
import maximizeIcon from "../../assets/icons/ui/window-controls/Maximize.webp";
import closeIcon from "../../assets/icons/ui/window-controls/Exit.webp";
import useWindowDrag from "./hooks/useWindowDrag";
import ResizeHandles from "./ResizeHandles";
import useWindowResize from "./hooks/useWindowResize";
import { centerWindow } from "./utils/centerWindow";

export default function Window({ app, active, focus, minimize, close, children }) {
  const [size, setSize] = useState({ width: 530, height: 440 });
  const [position, setPosition] = useState(() => centerWindow(size));
  const [maximized, setMaximized] = useState(false);
  const { startResize } = useWindowResize({
    size, position, setSize, setPosition, minWidth: 410, minHeight: 300,
    isMaximized: maximized, onFocus: focus,
  });
  const drag = useWindowDrag(position, setPosition, maximized);
  const toggle = () => setMaximized(value => !value);
  return (
    <section className={`window utility-window ${active ? "" : "is-inactive"} ${maximized ? "maximized" : ""}`}
      aria-label={app.title} onMouseDown={focus}
      style={{ ...size, left: position.x, top: position.y, zIndex: app.zIndex }}>
      <div className="window-header" onDoubleClick={toggle}
        onMouseDown={drag}>
        <div className="window-title"><img className="window-title-icon" src={app.icon} alt="" />{app.title}</div>
        <div className="window-buttons" onDoubleClick={event => event.stopPropagation()}>
          <button className="window-btn minimize" onClick={minimize}><img src={minimizeIcon} alt="Minimize" /></button>
          <button className="window-btn maximize" onClick={toggle}><img src={maximizeIcon} alt={maximized ? "Restore" : "Maximize"} /></button>
          <button className="window-btn close" onClick={close}><img src={closeIcon} alt="Close" /></button>
        </div>
      </div>
      <div className="utility-body">{children}</div>
      <ResizeHandles onResizeStart={startResize} disabled={maximized} />
    </section>
  );
}
